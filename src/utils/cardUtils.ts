import ExcelJS from 'exceljs';
import {
  DEFAULT_CARD_PRICE,
  PaymentMethod,
  PaymentStatus,
  SerialBatch,
  SettlementMode,
  WilayaRecord,
  WilayaRecordDraft,
} from '../types';

export type ImportedWilayaRow = WilayaRecordDraft & { id?: string };

export function formatDzd(amount: number): string {
  return new Intl.NumberFormat('fr-DZ').format(Math.round(amount || 0)) + ' دج';
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('fr-DZ').format(Math.round(value || 0));
}

export function formatSerial(num: number, prefix = '', padLength = 4): string {
  if (!num || num <= 0) return '—';
  const padded = String(Math.floor(num)).padStart(padLength, '0');
  return prefix ? `${prefix}${padded}` : padded;
}

export function calcCardsFromRange(start: number, end: number): number {
  if (!start || !end || start <= 0 || end < start) return 0;
  return Math.floor(end) - Math.floor(start) + 1;
}

export function getRecordRanges(
  record: Pick<WilayaRecord, 'serialStart' | 'serialEnd' | 'serialRanges' | 'cardsCount'>
): SerialBatch[] {
  if (Array.isArray(record.serialRanges) && record.serialRanges.length > 0) {
    const valid = record.serialRanges.filter((b) => b.serialStart > 0 && b.serialEnd >= b.serialStart);
    if (valid.length > 0) return valid;
  }
  if (record.serialStart > 0 && record.serialEnd >= record.serialStart) {
    return [
      {
        serialStart: record.serialStart,
        serialEnd: record.serialEnd,
        cardsCount: record.cardsCount > 0 ? record.cardsCount : calcCardsFromRange(record.serialStart, record.serialEnd),
      },
    ];
  }
  return [];
}

export function formatSerialRangesText(
  record: Pick<WilayaRecord, 'serialStart' | 'serialEnd' | 'serialRanges' | 'serialPrefix' | 'cardsCount'>
): string {
  const ranges = getRecordRanges(record);
  if (ranges.length === 0) return '';
  return ranges
    .map((b) => `${formatSerial(b.serialStart, record.serialPrefix)}-${formatSerial(b.serialEnd, record.serialPrefix)}`)
    .join(' | ');
}

export function parseSerialRangesText(raw: string): SerialBatch[] {
  if (!raw || !raw.trim()) return [];
  const parts = raw.split(/[|،;\n]+/).map((p) => p.trim()).filter(Boolean);
  const batches: SerialBatch[] = [];
  for (const part of parts) {
    const nums = part.match(/\d+/g);
    if (nums && nums.length >= 2) {
      const start = parseInt(nums[nums.length - 2], 10);
      const end = parseInt(nums[nums.length - 1], 10);
      if (start > 0 && end >= start) {
        batches.push({
          serialStart: start,
          serialEnd: end,
          cardsCount: calcCardsFromRange(start, end),
        });
      }
    }
  }
  return batches;
}

export function getEffectiveCardsCount(
  record: Pick<WilayaRecord, 'serialStart' | 'serialEnd' | 'serialRanges' | 'cardsCount'>
): number {
  const ranges = getRecordRanges(record);
  const manual = Math.max(0, Math.floor(record.cardsCount || 0));
  if (ranges.length > 0) {
    const rangeSum = ranges.reduce(
      (sum, b) => sum + (b.cardsCount && b.cardsCount > 0 ? b.cardsCount : calcCardsFromRange(b.serialStart, b.serialEnd)),
      0
    );
    return Math.max(rangeSum, manual);
  }
  return manual;
}

export function getExpectedValueDzd(
  record: Pick<WilayaRecord, 'serialStart' | 'serialEnd' | 'serialRanges' | 'cardsCount' | 'cardUnitPrice'>
): number {
  const count = getEffectiveCardsCount(record);
  const price = record.cardUnitPrice > 0 ? record.cardUnitPrice : DEFAULT_CARD_PRICE;
  return count * price;
}

export function getNationalShareDzd(
  record: Pick<WilayaRecord, 'serialStart' | 'serialEnd' | 'cardsCount' | 'cardUnitPrice'>
): number {
  return Math.round(getExpectedValueDzd(record) * 0.5);
}

export function getWilayaShareDzd(
  record: Pick<WilayaRecord, 'serialStart' | 'serialEnd' | 'cardsCount' | 'cardUnitPrice'>
): number {
  return Math.round(getExpectedValueDzd(record) * 0.5);
}

export function getTargetDueDzd(
  record: Pick<
    WilayaRecord,
    'serialStart' | 'serialEnd' | 'cardsCount' | 'cardUnitPrice' | 'settlementMode'
  >
): number {
  return record.settlementMode === 'full'
    ? getExpectedValueDzd(record)
    : getNationalShareDzd(record);
}

export function getTotalPaidDzd(
  record: Pick<WilayaRecord, 'advanceAmount' | 'extraPaymentAmount'>
): number {
  return (record.advanceAmount || 0) + (record.extraPaymentAmount || 0);
}

export function getRemainingDueDzd(
  record: Pick<
    WilayaRecord,
    | 'serialStart'
    | 'serialEnd'
    | 'cardsCount'
    | 'cardUnitPrice'
    | 'settlementMode'
    | 'advanceAmount'
    | 'extraPaymentAmount'
  >
): number {
  return Math.max(0, getTargetDueDzd(record) - getTotalPaidDzd(record));
}

export function addDaysToIsoDate(isoDate: string, days = 45): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export interface DeadlineInfo {
  state: 'none' | 'settled' | 'overdue' | 'due_soon' | 'on_track';
  daysRemaining: number | null;
  label: string;
}

export function getDeadlineInfo(
  record: Pick<WilayaRecord, 'paymentDeadlineDate' | 'paymentStatus'>
): DeadlineInfo {
  const deadline = (record.paymentDeadlineDate || '').trim();
  if (!deadline || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
    return { state: 'none', daysRemaining: null, label: 'غير محدد' };
  }
  if (record.paymentStatus === 'مسدد') {
    return { state: 'settled', daysRemaining: 0, label: 'مسدد ضمن الأجل' };
  }

  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const [y, m, d] = deadline.split('-').map(Number);
  const deadlineUtc = Date.UTC(y, m - 1, d);
  const diffDays = Math.round((deadlineUtc - todayUtc) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return {
      state: 'overdue',
      daysRemaining: diffDays,
      label: `متأخر بـ ${Math.abs(diffDays)} يوم`,
    };
  }
  if (diffDays <= 10) {
    return {
      state: 'due_soon',
      daysRemaining: diffDays,
      label: diffDays === 0 ? 'آخر يوم للأجل' : `متبقي ${diffDays} يوم`,
    };
  }
  return {
    state: 'on_track',
    daysRemaining: diffDays,
    label: `متبقي ${diffDays} يوم`,
  };
}

export function getNextAvailableSerial(records: WilayaRecord[]): number {
  let maxEnd = 0;
  for (const r of records) {
    for (const b of getRecordRanges(r)) {
      if (b.serialEnd > maxEnd) maxEnd = b.serialEnd;
    }
  }
  return maxEnd + 1;
}

export function checkRangeOverlap(
  start: number,
  end: number,
  records: WilayaRecord[],
  excludeRecordId?: string
): WilayaRecord | null {
  if (!start || !end || start <= 0 || end < start) return null;
  for (const rec of records) {
    if (excludeRecordId && rec.id === excludeRecordId) continue;
    for (const b of getRecordRanges(rec)) {
      if (start <= b.serialEnd && end >= b.serialStart) {
        return rec;
      }
    }
  }
  return null;
}

export function findAllOverlaps(
  records: WilayaRecord[]
): Array<{ a: WilayaRecord; aBatch: SerialBatch; b: WilayaRecord; bBatch: SerialBatch }> {
  const entries: Array<{ rec: WilayaRecord; batch: SerialBatch }> = [];
  for (const rec of records) {
    for (const batch of getRecordRanges(rec)) {
      entries.push({ rec, batch });
    }
  }
  entries.sort((x, y) => x.batch.serialStart - y.batch.serialStart);

  const overlaps: Array<{ a: WilayaRecord; aBatch: SerialBatch; b: WilayaRecord; bBatch: SerialBatch }> = [];
  for (let i = 0; i < entries.length - 1; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      if (entries[j].batch.serialStart <= entries[i].batch.serialEnd) {
        overlaps.push({
          a: entries[i].rec,
          aBatch: entries[i].batch,
          b: entries[j].rec,
          bBatch: entries[j].batch,
        });
      } else {
        break;
      }
    }
  }
  return overlaps;
}

export function lookupCardBySerial(records: WilayaRecord[], serialInput: number): WilayaRecord | null {
  if (!serialInput || serialInput <= 0) return null;
  return (
    records.find((r) =>
      getRecordRanges(r).some((b) => serialInput >= b.serialStart && serialInput <= b.serialEnd)
    ) || null
  );
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function cleanNumber(val: unknown): number {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') return Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
  const num = parseFloat(String(val).replace(/[^0-9.-]+/g, ''));
  return Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0;
}

function normalizeStatus(raw: unknown): PaymentStatus {
  const v = String(raw ?? '').trim();
  if (v === 'مسدد') return 'مسدد';
  if (v === 'جزئي') return 'جزئي';
  if (v === 'غير مسدد') return 'غير مسدد';
  return 'غير مسدد';
}

function normalizeSettlementMode(raw: unknown): SettlementMode {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v === 'full' || v.includes('كامل') || v.includes('100')) return 'full';
  return 'half';
}

function normalizePaymentMethod(raw: unknown): PaymentMethod {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v === 'baridimob' || v.includes('بريدي موب') || v.includes('baridimob')) return 'baridimob';
  if (v === 'ccp_cash' || v.includes('نقدي') || v.includes('صك')) return 'ccp_cash';
  return '';
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'object' && val !== null && 'text' in val) {
    return String((val as { text: unknown }).text || '').trim();
  }
  if (typeof val === 'object' && val !== null && 'result' in val) {
    return String((val as { result: unknown }).result || '').trim();
  }
  return String(val).trim();
}

function mapRowsByHeaders(
  headers: string[],
  rows: unknown[][],
  defaultUnitPrice: number
): ImportedWilayaRow[] {
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
  const findCol = (keywords: string[], fallbackIdx?: number): number => {
    const idx = headers.findIndex((h) => {
      const clean = norm(h);
      return keywords.some((kw) => clean.includes(kw));
    });
    if (idx !== -1) return idx;
    return fallbackIdx !== undefined ? fallbackIdx : -1;
  };

  // Detect original 13-col Google Sheet vs rich exported Excel
  const isOriginalCsv =
    headers.length >= 10 &&
    norm(headers[0]).includes('المنسق') &&
    norm(headers[1]).includes('الولاية');

  const idxId = findCol(['المعرف', 'id']);
  const idxCode = findCol(['الرمز']);
  const idxCoord = findCol(['المنسق'], isOriginalCsv ? 0 : undefined);
  const idxRegion = findCol(['الجهة']);
  const idxWilaya = findCol(['الولاية'], isOriginalCsv ? 1 : undefined);
  const idxFullName = findCol(['الاسم الكامل', 'المسؤول'], isOriginalCsv ? 2 : undefined);
  const idxAdvance = findCol(['التسبيق', 'التسبيقة'], isOriginalCsv ? 3 : undefined);
  const idxReceiptDate = findCol(['تاريخ إنجاز', 'تاريج انجاز'], isOriginalCsv ? 4 : undefined);
  const idxReceiptNo = findCol(['رقم إيصال', 'رقم ايصال'], isOriginalCsv ? 5 : undefined);
  const idxReceiptLink = findCol(['رابط إيصال', 'رابط ايصال'], isOriginalCsv ? 6 : undefined);
  const idxPhone = findCol(['الهاتف'], isOriginalCsv ? 7 : undefined);
  const idxCardsAmount = findCol(['إجمالي قيمة البطاقات', 'مبلغ البطاقات'], isOriginalCsv ? 8 : undefined);
  const idxStatus = findCol(['حالة الدفع'], isOriginalCsv ? 9 : undefined);
  const idxPaymentDate = findCol(['تاريخ التسديد'], isOriginalCsv ? 10 : undefined);
  const idxPaymentReceiptNo = findCol(['رقم وصل الدفع'], isOriginalCsv ? 11 : undefined);
  const idxPaymentReceiptLink = findCol(['رابط وصل'], isOriginalCsv ? 12 : undefined);
  const idxReceivedDate = findCol(['تاريخ استلام البطاقات', 'تاريخ الاستلام']);
  const idxDeadlineDate = findCol(['أجل التسديد', 'تاريخ الأجل', '45 يوم']);
  const idxDeliveryReceiptNo = findCol(['محضر التسليم', 'رقم محضر', 'وصل تسليم البطاقات']);
  const idxSerialPrefix = findCol(['بادئة الترقيم', 'البادئة']);
  const idxSerialRanges = findCol(['نطاقات الترقيم', 'دفعات الترقيم']);
  const idxSerialStart = findCol(['من رقم', 'بداية الترقيم'], isOriginalCsv ? 13 : undefined);
  const idxSerialEnd = findCol(['إلى رقم', 'نهاية الترقيم'], isOriginalCsv ? 14 : undefined);
  const idxCardsCount = findCol(['عدد البطاقات', 'العدد'], isOriginalCsv ? 15 : undefined);
  const idxUnitPrice = findCol(['ثمن البطاقة', 'سعر البطاقة']);
  const idxMode = findCol(['آلية التسديد', 'نظام التسديد', 'خيار التسديد']);
  const idxPayMethod = findCol(['طريقة الدفع', 'وسيلة الدفع']);
  const idxBaridimobNo = findCol(['رقم إيصال بريدي موب', 'رقم وصل بريدي موب']);
  const idxBaridimobDate = findCol(['تاريخ وصل بريدي موب', 'تاريخ بريدي موب']);
  const idxBaridimobImg = findCol(['صورة وصل بريدي موب', 'رابط صورة بريدي موب']);
  const idxExtraPaid = findCol(['دفعة تكميلية', 'تسديد إضافي']);
  const idxSold = findCol(['البطاقات الموزعة', 'الموزعة']);
  const idxNotes = findCol(['ملاحظات']);

  const parsed: ImportedWilayaRow[] = [];

  for (const row of rows) {
    const get = (idx: number) => (idx >= 0 && idx < row.length ? cellToString(row[idx]) : '');
    const wilaya = get(idxWilaya);
    const fullName = get(idxFullName);
    if (!wilaya && !fullName) continue;

    const multiBatches = parseSerialRangesText(get(idxSerialRanges));
    const singleStart = cleanNumber(get(idxSerialStart));
    const singleEnd = cleanNumber(get(idxSerialEnd));
    const serialRanges: SerialBatch[] =
      multiBatches.length > 0
        ? multiBatches
        : singleStart > 0 && singleEnd >= singleStart
          ? [{ serialStart: singleStart, serialEnd: singleEnd, cardsCount: calcCardsFromRange(singleStart, singleEnd) }]
          : [];

    const serialStart = serialRanges[0]?.serialStart || singleStart;
    const serialEnd = serialRanges[0]?.serialEnd || singleEnd;
    const cardsCountRaw = cleanNumber(get(idxCardsCount));
    const unitPrice = cleanNumber(get(idxUnitPrice)) || defaultUnitPrice;
    const cardsAmountRaw = cleanNumber(get(idxCardsAmount));

    const rangeSum = serialRanges.reduce(
      (sum, b) => sum + (b.cardsCount || calcCardsFromRange(b.serialStart, b.serialEnd)),
      0
    );
    const cardsCount =
      cardsCountRaw > 0
        ? cardsCountRaw
        : rangeSum > 0
          ? rangeSum
          : cardsAmountRaw > 0
            ? Math.round(cardsAmountRaw / unitPrice)
            : 0;

    const cardsReceivedDate = get(idxReceivedDate);
    const rawDeadline = get(idxDeadlineDate);
    const paymentDeadlineDate =
      rawDeadline || (cardsReceivedDate ? addDaysToIsoDate(cardsReceivedDate, 45) : '');

    parsed.push({
      id: get(idxId) || undefined,
      wilayaCode: get(idxCode) || String(parsed.length + 1).padStart(2, '0'),
      wilaya: wilaya || fullName,
      coordinator: get(idxCoord),
      region: get(idxRegion),
      fullName,
      phone: get(idxPhone),
      advanceAmount: cleanNumber(get(idxAdvance)),
      extraPaymentAmount: cleanNumber(get(idxExtraPaid)),
      settlementMode: normalizeSettlementMode(get(idxMode)),
      paymentMethod: normalizePaymentMethod(get(idxPayMethod)),
      baridimobReceiptNo: get(idxBaridimobNo),
      baridimobReceiptDate: get(idxBaridimobDate),
      baridimobReceiptImage: get(idxBaridimobImg),
      cardsReceivedDate,
      paymentDeadlineDate,
      deliveryReceiptNo: get(idxDeliveryReceiptNo),
      receiptDate: get(idxReceiptDate),
      receiptNumber: get(idxReceiptNo),
      receiptLink: get(idxReceiptLink),
      serialPrefix: get(idxSerialPrefix),
      serialStart,
      serialEnd,
      serialRanges,
      cardsCount,
      cardUnitPrice: unitPrice,
      cardsAmount: cardsAmountRaw > 0 ? cardsAmountRaw : cardsCount * unitPrice,
      soldCardsCount: cleanNumber(get(idxSold)),
      paymentStatus: normalizeStatus(get(idxStatus)),
      paymentDate: get(idxPaymentDate),
      paymentReceiptNo: get(idxPaymentReceiptNo),
      paymentReceiptLink: get(idxPaymentReceiptLink),
      notes: get(idxNotes),
    });
  }

  return parsed;
}

export function parseWilayasCsv(
  csvText: string,
  defaultUnitPrice = DEFAULT_CARD_PRICE
): ImportedWilayaRow[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]);
  const rows = lines.slice(1).map((line) => parseCsvLine(line));
  return mapRowsByHeaders(headers, rows, defaultUnitPrice);
}

export async function parseSpreadsheetFile(
  file: File,
  defaultUnitPrice = DEFAULT_CARD_PRICE
): Promise<ImportedWilayaRow[]> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || file.type.includes('csv')) {
    const text = await file.text();
    return parseWilayasCsv(text, defaultUnitPrice);
  }

  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 2) return [];

  const headers: string[] = [];
  const headerRow = sheet.getRow(1);
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber - 1] = cellToString(cell.value);
  });

  const rows: unknown[][] = [];
  for (let r = 2; r <= sheet.rowCount; r++) {
    const rowObj = sheet.getRow(r);
    const arr: unknown[] = [];
    for (let c = 1; c <= headers.length; c++) {
      arr.push(rowObj.getCell(c).value);
    }
    rows.push(arr);
  }

  return mapRowsByHeaders(headers, rows, defaultUnitPrice);
}

export async function exportWilayasToExcel(records: WilayaRecord[]): Promise<Blob> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'نظام متابعة بطاقات الانخراط';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('متابعة بطاقات الانخراط', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = [
    { header: 'الرمز', key: 'wilayaCode', width: 10 },
    { header: 'المنسق', key: 'coordinator', width: 22 },
    { header: 'الجهة', key: 'region', width: 18 },
    { header: 'الولاية', key: 'wilaya', width: 20 },
    { header: 'الاسم الكامل للمسؤول', key: 'fullName', width: 26 },
    { header: 'رقم الهاتف', key: 'phone', width: 16 },
    { header: 'تاريخ استلام البطاقات', key: 'cardsReceivedDate', width: 18 },
    { header: 'أجل التسديد (45 يوم)', key: 'paymentDeadlineDate', width: 18 },
    { header: 'رقم محضر التسليم', key: 'deliveryReceiptNo', width: 24 },
    { header: 'بادئة الترقيم', key: 'serialPrefix', width: 12 },
    { header: 'نطاقات الترقيم', key: 'serialRangesText', width: 28 },
    { header: 'من رقم', key: 'serialStart', width: 12 },
    { header: 'إلى رقم', key: 'serialEnd', width: 12 },
    { header: 'عدد البطاقات', key: 'cardsCount', width: 14 },
    { header: 'ثمن البطاقة (دج)', key: 'cardUnitPrice', width: 14 },
    { header: 'إجمالي قيمة البطاقات (دج)', key: 'totalValue', width: 20 },
    { header: 'آلية التسديد', key: 'settlementModeLabel', width: 24 },
    { header: 'حصة الأمانة الوطنية 50% (دج)', key: 'nationalShare', width: 22 },
    { header: 'حصة الأمانة الولائية 50% (دج)', key: 'wilayaShare', width: 22 },
    { header: 'التسبيقة المدفوعة (دج)', key: 'advanceAmount', width: 18 },
    { header: 'دفعة تكميلية (دج)', key: 'extraPaymentAmount', width: 16 },
    { header: 'المتبقي للتسديد (دج)', key: 'remainingDue', width: 18 },
    { header: 'حالة الدفع', key: 'paymentStatus', width: 14 },
    { header: 'تاريخ التسديد', key: 'paymentDate', width: 15 },
    { header: 'رقم إيصال التسبيق', key: 'receiptNumber', width: 22 },
    { header: 'تاريخ إنجاز الإيصال', key: 'receiptDate', width: 16 },
    { header: 'رابط إيصال التسبيق', key: 'receiptLink', width: 32 },
    { header: 'رقم وصل الدفع', key: 'paymentReceiptNo', width: 18 },
    { header: 'رابط وصل الدفع', key: 'paymentReceiptLink', width: 32 },
    { header: 'طريقة الدفع', key: 'paymentMethodLabel', width: 20 },
    { header: 'رقم إيصال بريدي موب', key: 'baridimobReceiptNo', width: 22 },
    { header: 'تاريخ وصل بريدي موب', key: 'baridimobReceiptDate', width: 18 },
    { header: 'صورة وصل بريدي موب', key: 'baridimobReceiptImage', width: 32 },
    { header: 'البطاقات الموزعة', key: 'soldCardsCount', width: 16 },
    { header: 'ملاحظات', key: 'notes', width: 24 },
    { header: 'المعرف', key: 'id', width: 24 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF14532D' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  for (const r of records) {
    const count = getEffectiveCardsCount(r);
    const totalVal = getExpectedValueDzd(r);
    const natShare = getNationalShareDzd(r);
    const wilShare = getWilayaShareDzd(r);
    const remaining = getRemainingDueDzd(r);

    sheet.addRow({
      wilayaCode: r.wilayaCode,
      coordinator: r.coordinator,
      region: r.region || '',
      wilaya: r.wilaya,
      fullName: r.fullName,
      phone: r.phone,
      cardsReceivedDate: r.cardsReceivedDate || '',
      paymentDeadlineDate: r.paymentDeadlineDate || '',
      deliveryReceiptNo: r.deliveryReceiptNo || '',
      serialPrefix: r.serialPrefix || '',
      serialRangesText: formatSerialRangesText(r),
      serialStart: r.serialStart || '',
      serialEnd: r.serialEnd || '',
      cardsCount: count,
      cardUnitPrice: r.cardUnitPrice || DEFAULT_CARD_PRICE,
      totalValue: totalVal,
      settlementModeLabel:
        r.settlementMode === 'full' ? 'المبلغ الكامل (100%)' : 'النصف للأمانة الوطنية (50%)',
      nationalShare: natShare,
      wilayaShare: wilShare,
      advanceAmount: r.advanceAmount || 0,
      extraPaymentAmount: r.extraPaymentAmount || 0,
      remainingDue: remaining,
      paymentStatus: r.paymentStatus || 'غير مسدد',
      paymentDate: r.paymentDate || '',
      receiptNumber: r.receiptNumber || '',
      receiptDate: r.receiptDate || '',
      receiptLink: r.receiptLink || '',
      paymentReceiptNo: r.paymentReceiptNo || '',
      paymentReceiptLink: r.paymentReceiptLink || '',
      paymentMethodLabel:
        r.paymentMethod === 'baridimob'
          ? 'بريدي موب (BaridiMob)'
          : r.paymentMethod === 'ccp_cash'
            ? 'نقدي / صك بريدي'
            : '',
      baridimobReceiptNo: r.baridimobReceiptNo || '',
      baridimobReceiptDate: r.baridimobReceiptDate || '',
      baridimobReceiptImage: r.baridimobReceiptImage || '',
      soldCardsCount: r.soldCardsCount || 0,
      notes: r.notes || '',
      id: r.id,
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function exportWilayasToCsv(records: WilayaRecord[]): string {
  const headers = [
    'الرمز',
    'المنسق',
    'الجهة',
    'الولاية',
    'الاسم الكامل للمسؤول',
    'رقم الهاتف',
    'تاريخ استلام البطاقات',
    'أجل التسديد (45 يوم)',
    'رقم محضر التسليم',
    'بادئة الترقيم',
    'نطاقات الترقيم',
    'من رقم',
    'إلى رقم',
    'عدد البطاقات',
    'ثمن البطاقة (دج)',
    'إجمالي قيمة البطاقات (دج)',
    'آلية التسديد',
    'حصة الأمانة الوطنية 50% (دج)',
    'حصة الأمانة الولائية 50% (دج)',
    'التسبيقة المدفوعة (دج)',
    'دفعة تكميلية (دج)',
    'المتبقي للتسديد (دج)',
    'حالة الدفع',
    'تاريخ التسديد',
    'رقم إيصال التسبيق',
    'تاريخ إنجاز الإيصال',
    'رابط إيصال التسبيق',
    'رقم وصل الدفع',
    'رابط وصل الدفع',
    'طريقة الدفع',
    'رقم إيصال بريدي موب',
    'تاريخ وصل بريدي موب',
    'صورة وصل بريدي موب',
    'البطاقات الموزعة',
    'ملاحظات',
    'المعرف',
  ];

  const escapeCell = (val: unknown) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = records.map((r) => [
    r.wilayaCode,
    r.coordinator,
    r.region || '',
    r.wilaya,
    r.fullName,
    r.phone,
    r.cardsReceivedDate || '',
    r.paymentDeadlineDate || '',
    r.deliveryReceiptNo || '',
    r.serialPrefix || '',
    formatSerialRangesText(r),
    r.serialStart || '',
    r.serialEnd || '',
    getEffectiveCardsCount(r),
    r.cardUnitPrice || DEFAULT_CARD_PRICE,
    getExpectedValueDzd(r),
    r.settlementMode === 'full' ? 'المبلغ الكامل (100%)' : 'النصف للأمانة الوطنية (50%)',
    getNationalShareDzd(r),
    getWilayaShareDzd(r),
    r.advanceAmount || 0,
    r.extraPaymentAmount || 0,
    getRemainingDueDzd(r),
    r.paymentStatus || 'غير مسدد',
    r.paymentDate || '',
    r.receiptNumber || '',
    r.receiptDate || '',
    r.receiptLink || '',
    r.paymentReceiptNo || '',
    r.paymentReceiptLink || '',
    r.paymentMethod === 'baridimob'
      ? 'بريدي موب (BaridiMob)'
      : r.paymentMethod === 'ccp_cash'
        ? 'نقدي / صك بريدي'
        : '',
    r.baridimobReceiptNo || '',
    r.baridimobReceiptDate || '',
    r.baridimobReceiptImage || '',
    r.soldCardsCount || 0,
    r.notes || '',
    r.id,
  ]);

  return '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
}
