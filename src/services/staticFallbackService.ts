import {
  EMBEDDED_ALLOCATIONS_TSV,
  EMBEDDED_SHEET_CSV,
  WILAYA_NAME_ALIASES,
} from '../data/embeddedSheet';
import { EMBEDDED_RECEIPT_UPDATES, WILAYA_AUDIT_ENRICHMENTS } from '../data/deliveryReceipts';
import {
  AppSettings,
  AuthUser,
  DEFAULT_CARD_PRICE,
  PaymentMethod,
  PaymentStatus,
  SerialBatch,
  SettlementMode,
  UserRole,
  WilayaRecord,
  WilayaRecordDraft,
} from '../types';
import { addDaysToIsoDate } from '../utils/cardUtils';

interface StaticAccountEntry {
  username: string;
  role: UserRole;
  regionLabel: string;
  salt: string;
  sha256: string;
}

const STATIC_ACCOUNTS: StaticAccountEntry[] = [
  {
    username: 'باي فؤاد',
    role: 'coordinator',
    regionLabel: 'منسق الجنوب — ولايات الجنوب الشرقي',
    salt: '0daf01be4bbf3f6d',
    sha256: '501a83b26a2b7173dce9b34c23c22242646e160d4bb4fd98f454daf58837a069',
  },
  {
    username: 'بن يحي مصطفى',
    role: 'coordinator',
    regionLabel: 'منسق ولايات الجنوب الغربي',
    salt: '8f7ad18ad52a6795',
    sha256: '6e243b4952c8e314e728892f6f02b2595321d6ba1593ba295d36a2c4ce6e41ee',
  },
  {
    username: 'جعفري عبد الرحمان',
    role: 'coordinator',
    regionLabel: 'منسق ولايات الشرق',
    salt: '4b2fd2e80e29c794',
    sha256: '248b1b1f9b3a230619ccc0bf3fa629657bad26066dafdb80459c1520bfc24e7f',
  },
  {
    username: 'حجلاوي أحمد',
    role: 'coordinator',
    regionLabel: 'منسق ولايات الوسط 01',
    salt: '7133f11c11b483b5',
    sha256: '464ce637afda7eeec39b30671c34dfabafb7c30c32b0343990821695e77150ff',
  },
  {
    username: 'حسان بن شعيب',
    role: 'coordinator',
    regionLabel: 'منسق ولايات الوسط 02',
    salt: 'b683baddfbb03773',
    sha256: '73917a6757be64ecc77f78d728979b83da161051b1578c8b6aa9660f1c8ede8b',
  },
  {
    username: 'راشدي الهواري',
    role: 'coordinator',
    regionLabel: 'منسق ولايات الغرب',
    salt: '6f0f90765e55cf5a',
    sha256: 'b8845e1317c575bf71641b49d7d81659c1528eff1e17e0e6e5d7f0ec554fa91c',
  },
  {
    username: 'قزيم أحمد',
    role: 'coordinator',
    regionLabel: 'منسق ولايات وسط الجنوب',
    salt: '4f757887446b8c08',
    sha256: '305900c4a58e913b7a52d9a5924ee827a571cc97dc42263dc62d1c8d433f59ef',
  },
  {
    username: 'وطني',
    role: 'national',
    regionLabel: 'دخول وطني — صلاحيات شاملة',
    salt: '2bdfeeb408d6a399',
    sha256: '6b639fd2357e78f9d78e74bbd5bce143e9f2468c78fcfacc3644093455cff353',
  },
];

const WILAYA_CODES: Record<string, string> = {
  أدرار: '01',
  الشلف: '02',
  الأغواط: '03',
  'أم البواقي': '04',
  باتنة: '05',
  بجاية: '06',
  بسكرة: '07',
  بشار: '08',
  البليدة: '09',
  البويرة: '10',
  تمنراست: '11',
  تبسة: '12',
  تلمسان: '13',
  تيارت: '14',
  'تيزي وزو': '15',
  'الجزائر وسط': '16-C',
  'الجزائر شرق': '16-E',
  'الجزائر غرب': '16-W',
  الجلفة: '17',
  جيجل: '18',
  سطيف: '19',
  سعيدة: '20',
  'سيدي بلعباس': '22',
  سكيكدة: '21',
  عنابة: '23',
  قالمة: '24',
  قسنطينة: '25',
  المدية: '26',
  مستغانم: '27',
  المسيلة: '28',
  معسكر: '29',
  ورقلة: '30',
  وهران: '31',
  البيض: '32',
  إليزي: '33',
  'برج بوعريريج': '34',
  بومرداس: '35',
  الطارف: '36',
  تندوف: '37',
  تسمسيلت: '38',
  الوادي: '39',
  خنشلة: '40',
  'سوق أهراس': '41',
  تيبازة: '42',
  ميلة: '43',
  'عين الدفلى': '44',
  النعامة: '45',
  'عين تيموشنت': '46',
  غرداية: '47',
  غليزان: '48',
  تيميمون: '49',
  'برج باجي مختار': '50',
  'أولاد جلال': '51',
  'بني عباس': '52',
  'عين صالح': '53',
  'عين قزام': '54',
  تقرت: '55',
  جانت: '56',
  المغير: '57',
  المنيعة: '58',
  أفلو: '59',
  بريكة: '60',
  القنطرة: '61',
  'بئر العاتر': '62',
  العريشة: '63',
  'قصر الشلالة': '64',
  'عين وسارة': '65',
  مسعد: '66',
  'قصر البخاري': '67',
  بوسعادة: '68',
  'الأبيض سيدي الشيخ': '69',
};

const RECORDS_STORAGE_KEY = 'snte_static_records_v1';
const SETTINGS_STORAGE_KEY = 'snte_static_settings_v1';
const CURRENT_ALLOCATIONS_VERSION = 6;
const STATIC_TOKEN_PREFIX = 'static:';

function trimStr(value: unknown, maxLen = 300): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function clampNum(value: unknown, max = 100000000): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.floor(n), max);
}

function safeUrl(value: unknown, maxLen = 500): string {
  const s = trimStr(value, maxLen);
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return '';
}

function safeReceiptImageUrl(value: unknown, maxLen = 6000000): string {
  const s = trimStr(value, maxLen);
  if (!s) return '';
  if (/^data:image\/(png|jpeg|webp);base64,/i.test(s)) return s;
  if (/^https?:\/\//i.test(s)) return s;
  return '';
}

function normalizeStatus(value: unknown): PaymentStatus {
  const s = trimStr(value, 30);
  if (s === 'مسدد' || s === 'غير مسدد' || s === 'جزئي') return s;
  return 'غير مسدد';
}

function normalizeSettlementMode(value: unknown): SettlementMode {
  return value === 'full' ? 'full' : 'half';
}

function normalizePaymentMethod(value: unknown): PaymentMethod {
  if (value === 'baridimob' || value === 'ccp_cash') return value;
  return '';
}

function normalizeSerialRanges(
  rawRanges: unknown,
  fallbackStart: number,
  fallbackEnd: number,
  fallbackCount: number
): SerialBatch[] {
  if (Array.isArray(rawRanges) && rawRanges.length > 0) {
    const valid = rawRanges
      .map((item) => {
        const b = (item || {}) as Record<string, unknown>;
        const serialStart = clampNum(b.serialStart, 10000000);
        const serialEnd = clampNum(b.serialEnd, 10000000);
        if (serialStart <= 0 || serialEnd < serialStart) return null;
        const count = clampNum(b.cardsCount, 1000000) || serialEnd - serialStart + 1;
        return { serialStart, serialEnd, cardsCount: count };
      })
      .filter((x): x is { serialStart: number; serialEnd: number; cardsCount: number } => x !== null);
    if (valid.length > 0) return valid;
  }
  if (fallbackStart > 0 && fallbackEnd >= fallbackStart) {
    return [
      {
        serialStart: fallbackStart,
        serialEnd: fallbackEnd,
        cardsCount: fallbackCount > 0 ? fallbackCount : fallbackEnd - fallbackStart + 1,
      },
    ];
  }
  return [];
}

function normalizeRecord(raw: Record<string, unknown>, unitPriceFallback = DEFAULT_CARD_PRICE): WilayaRecord {
  const cardUnitPrice = clampNum(raw.cardUnitPrice, 100000) || unitPriceFallback;
  const serialStart = clampNum(raw.serialStart, 10000000);
  const serialEnd = clampNum(raw.serialEnd, 10000000);
  const rawCardsCount = clampNum(raw.cardsCount, 1000000);
  const serialRanges = normalizeSerialRanges(raw.serialRanges, serialStart, serialEnd, rawCardsCount);

  const rangeCards = serialRanges.reduce((sum, b) => sum + (b.cardsCount || b.serialEnd - b.serialStart + 1), 0);
  const finalStart = serialRanges[0]?.serialStart || serialStart;
  const finalEnd = serialRanges[0]?.serialEnd || serialEnd;
  const cardsCount = rangeCards > 0 ? Math.max(rangeCards, rawCardsCount) : rawCardsCount;
  const rawAmount = clampNum(raw.cardsAmount, 100000000);
  const cardsAmount = cardsCount > 0 ? cardsCount * cardUnitPrice : rawAmount;
  const cardsReceivedDate = trimStr(raw.cardsReceivedDate, 30);
  const paymentDeadlineDate =
    trimStr(raw.paymentDeadlineDate, 30) || (cardsReceivedDate ? addDaysToIsoDate(cardsReceivedDate, 45) : '');

  return {
    id: trimStr(raw.id, 128) || `rec_${Math.random().toString(36).slice(2, 10)}`,
    ownerId: trimStr(raw.ownerId, 100) || trimStr(raw.coordinator, 100) || 'وطني',
    wilayaCode: trimStr(raw.wilayaCode, 20),
    wilaya: trimStr(raw.wilaya, 100) || 'ولاية غير مسماة',
    coordinator: trimStr(raw.coordinator, 100),
    region: trimStr(raw.region, 80),
    fullName: trimStr(raw.fullName, 120),
    phone: trimStr(raw.phone, 40),
    advanceAmount: clampNum(raw.advanceAmount, 100000000),
    extraPaymentAmount: clampNum(raw.extraPaymentAmount, 100000000),
    settlementMode: normalizeSettlementMode(raw.settlementMode),
    paymentMethod: normalizePaymentMethod(raw.paymentMethod),
    baridimobReceiptNo: trimStr(raw.baridimobReceiptNo, 80),
    baridimobReceiptDate: trimStr(raw.baridimobReceiptDate, 30),
    baridimobReceiptImage: safeReceiptImageUrl(raw.baridimobReceiptImage),
    cardsReceivedDate,
    paymentDeadlineDate,
    deliveryReceiptNo: trimStr(raw.deliveryReceiptNo, 80),
    receiptDate: trimStr(raw.receiptDate, 30),
    receiptNumber: trimStr(raw.receiptNumber, 80),
    receiptLink: safeUrl(raw.receiptLink, 500),
    serialPrefix: trimStr(raw.serialPrefix, 30),
    serialStart: finalStart,
    serialEnd: finalEnd,
    serialRanges,
    cardsCount,
    cardUnitPrice,
    cardsAmount,
    soldCardsCount: clampNum(raw.soldCardsCount, 1000000),
    paymentStatus: normalizeStatus(raw.paymentStatus),
    paymentDate: trimStr(raw.paymentDate, 30),
    paymentReceiptNo: trimStr(raw.paymentReceiptNo, 80),
    paymentReceiptLink: safeUrl(raw.paymentReceiptLink, 500),
    notes: trimStr(raw.notes, 500),
    updatedAt: trimStr(raw.updatedAt, 40) || new Date().toISOString(),
  };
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

function cleanNumberStr(val: string | undefined): number {
  if (!val) return 0;
  const num = parseFloat(val.replace(/[^0-9.-]+/g, ''));
  return Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0;
}

function parseEmbeddedAllocations() {
  const map = new Map<
    string,
    { wilaya: string; coordinator: string; region: string; batches: SerialBatch[]; totalCards: number }
  >();
  const lines = EMBEDDED_ALLOCATIONS_TSV.split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  for (const line of lines) {
    const cols = line.split('\t');
    const rawWilaya = trimStr(cols[0], 100);
    if (!rawWilaya) continue;
    const canonicalWilaya = WILAYA_NAME_ALIASES[rawWilaya] || rawWilaya;
    const coordinator = trimStr(cols[1], 100);
    const region = trimStr(cols[2], 80);
    const cardsCount = clampNum(cleanNumberStr(cols[3]), 1000000);
    const serialStart = clampNum(cleanNumberStr(cols[4]), 10000000);
    const serialEnd = clampNum(cleanNumberStr(cols[5]), 10000000);
    if (serialStart <= 0 || serialEnd < serialStart) continue;

    const batchCount = cardsCount > 0 ? cardsCount : serialEnd - serialStart + 1;
    const existing = map.get(canonicalWilaya);
    if (existing) {
      existing.batches.push({ serialStart, serialEnd, cardsCount: batchCount });
      existing.totalCards += batchCount;
      if (!existing.coordinator && coordinator) existing.coordinator = coordinator;
      if (!existing.region && region) existing.region = region;
    } else {
      map.set(canonicalWilaya, {
        wilaya: canonicalWilaya,
        coordinator,
        region,
        batches: [{ serialStart, serialEnd, cardsCount: batchCount }],
        totalCards: batchCount,
      });
    }
  }
  return map;
}

function stableIdSlug(prefix: string, label: string): string {
  const bytes = new TextEncoder().encode(label);
  const hex = Array.from(bytes)
    .slice(0, 6)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${hex}`;
}

function buildEmbeddedRecords(unitPrice: number, prefix: string): WilayaRecord[] {
  const lines = EMBEDDED_SHEET_CSV.replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const allocationsMap = parseEmbeddedAllocations();
  const receiptUpdatesMap = new Map(
    EMBEDDED_RECEIPT_UPDATES.map((u) => [WILAYA_NAME_ALIASES[u.wilaya] || u.wilaya, u])
  );
  const matchedAllocationKeys = new Set<string>();
  const records: WilayaRecord[] = [];
  const now = new Date().toISOString();

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const rawCoordinator = trimStr(cols[0], 100);
    let wilaya = trimStr(cols[1], 100);
    const fullName = trimStr(cols[2], 120);
    const advanceAmount = clampNum(cleanNumberStr(cols[3]), 100000000);
    const receiptDate = trimStr(cols[4], 30);
    const receiptNumber = trimStr(cols[5], 80);
    const receiptLink = safeUrl(cols[6], 500);
    const rawPhone = trimStr(cols[7], 40);
    const cardsAmountRaw = clampNum(cleanNumberStr(cols[8]), 100000000);
    const paymentStatus = normalizeStatus(cols[9]);
    const paymentDate = trimStr(cols[10], 30);
    const paymentReceiptNo = trimStr(cols[11], 80);
    const paymentReceiptLink = safeUrl(cols[12], 500);

    if (!wilaya && !fullName && rawCoordinator === 'قزيم أحمد' && paymentStatus === 'مسدد') {
      wilaya = 'أفلو';
    }
    if (!wilaya && !fullName) continue;

    const auditEnrich = WILAYA_AUDIT_ENRICHMENTS[wilaya];
    const coordinator = rawCoordinator || auditEnrich?.coordinator || '';
    const phone = rawPhone || auditEnrich?.phone || '';
    const wilayaCode = WILAYA_CODES[wilaya] || String(records.length + 1).padStart(2, '0');
    const id = stableIdSlug(`wilaya_${i}`, wilaya || fullName);

    const alloc = allocationsMap.get(wilaya.trim());
    if (alloc) matchedAllocationKeys.add(wilaya.trim());

    const receiptUpdate = receiptUpdatesMap.get(wilaya.trim());
    const serialRanges = alloc ? alloc.batches : [];
    const serialStart = serialRanges[0]?.serialStart || 0;
    const serialEnd = serialRanges[0]?.serialEnd || 0;
    const cardsCount = alloc ? alloc.totalCards : 0;
    const cardsAmount = cardsCount > 0 ? cardsCount * unitPrice : cardsAmountRaw;
    const finalCoordinator = coordinator || alloc?.coordinator || '';
    const noteParts: string[] = [];
    if (Number(wilayaCode) >= 59) noteParts.push('مقاطعة منتدبة');
    if (auditEnrich?.noteAppend) noteParts.push(auditEnrich.noteAppend);

    records.push({
      id,
      ownerId: finalCoordinator || 'وطني',
      wilayaCode,
      wilaya,
      coordinator: finalCoordinator,
      region: alloc?.region || auditEnrich?.region || '',
      fullName,
      phone,
      advanceAmount,
      extraPaymentAmount: 0,
      settlementMode: 'half',
      cardsReceivedDate: receiptUpdate?.cardsReceivedDate || '',
      paymentDeadlineDate: receiptUpdate?.paymentDeadlineDate || '',
      deliveryReceiptNo: receiptUpdate?.deliveryReceiptNo || '',
      receiptDate,
      receiptNumber,
      receiptLink,
      serialPrefix: prefix,
      serialStart,
      serialEnd,
      serialRanges,
      cardsCount,
      cardUnitPrice: unitPrice,
      cardsAmount,
      soldCardsCount: 0,
      paymentStatus,
      paymentDate,
      paymentReceiptNo,
      paymentReceiptLink,
      notes: noteParts.join(' · '),
      updatedAt: now,
    });
  }

  for (const [key, alloc] of allocationsMap.entries()) {
    if (matchedAllocationKeys.has(key)) continue;
    const isStock = key.includes('المخزن');
    const receiptUpdate = receiptUpdatesMap.get(key);
    records.push({
      id: stableIdSlug('alloc', key),
      ownerId: alloc.coordinator || 'وطني',
      wilayaCode: isStock ? 'STOCK' : WILAYA_CODES[key] || String(records.length + 1).padStart(2, '0'),
      wilaya: key,
      coordinator: alloc.coordinator,
      region: alloc.region,
      fullName: isStock ? 'المخزون الاحتياطي الوطني' : '',
      phone: '',
      advanceAmount: 0,
      extraPaymentAmount: 0,
      settlementMode: 'half',
      cardsReceivedDate: receiptUpdate?.cardsReceivedDate || '',
      paymentDeadlineDate: receiptUpdate?.paymentDeadlineDate || '',
      deliveryReceiptNo: receiptUpdate?.deliveryReceiptNo || '',
      receiptDate: '',
      receiptNumber: '',
      receiptLink: '',
      serialPrefix: prefix,
      serialStart: alloc.batches[0]?.serialStart || 0,
      serialEnd: alloc.batches[0]?.serialEnd || 0,
      serialRanges: alloc.batches,
      cardsCount: alloc.totalCards,
      cardUnitPrice: unitPrice,
      cardsAmount: alloc.totalCards * unitPrice,
      soldCardsCount: 0,
      paymentStatus: 'غير مسدد',
      paymentDate: '',
      paymentReceiptNo: '',
      paymentReceiptLink: '',
      notes: isStock ? 'مخزون قديم بالمقر الوطني' : '',
      updatedAt: now,
    });
  }

  records.push({
    id: 'receipt_97_southwest_extra',
    ownerId: 'بن يحي مصطفى',
    wilayaCode: '97-SW',
    wilaya: 'دفعة إضافية - الجنوب الغربي (وصل 97)',
    coordinator: 'بن يحي مصطفى',
    region: 'الجنوب الغربي',
    fullName: 'بن يحي مصطفى (رئيس مكتب التنسيق الجهوي)',
    phone: '',
    advanceAmount: 0,
    extraPaymentAmount: 0,
    settlementMode: 'half',
    cardsReceivedDate: '2026-11-12',
    paymentDeadlineDate: '2026-12-27',
    deliveryReceiptNo: '97 / ن و ع ت / أ و / 2026',
    receiptDate: '12/11/2026',
    receiptNumber: '97 / ن و ع ت / أ و / 2026',
    receiptLink: '',
    serialPrefix: prefix,
    serialStart: 31501,
    serialEnd: 32000,
    serialRanges: [{ serialStart: 31501, serialEnd: 32000, cardsCount: 500 }],
    cardsCount: 1000,
    cardUnitPrice: unitPrice,
    cardsAmount: 1000 * unitPrice,
    soldCardsCount: 0,
    paymentStatus: 'غير مسدد',
    paymentDate: '',
    paymentReceiptNo: '',
    paymentReceiptLink: '',
    notes: 'وصل 97 (ب.ت.و 411339491): دفعة 500 (31501-32000) + دفعة 500 مطبوعة خطأ (35001-32000)',
    updatedAt: now,
  });

  return records;
}

function sha256HexPure(message: string): string {
  const utf8 = new TextEncoder().encode(message);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const l = utf8.length;
  const bitLen = l * 8;
  const paddedLen = Math.ceil((l + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(utf8);
  padded[l] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }
  return Array.from(H)
    .map((x) => x.toString(16).padStart(8, '0'))
    .join('');
}

async function computeSha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return sha256HexPure(input);
    }
  }
  return sha256HexPure(input);
}

function encodeStaticToken(user: AuthUser): string {
  const bytes = new TextEncoder().encode(JSON.stringify(user));
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return STATIC_TOKEN_PREFIX + btoa(bin);
}

function decodeStaticToken(token: string): AuthUser {
  if (!token.startsWith(STATIC_TOKEN_PREFIX)) {
    throw new Error('انتهت صلاحية الجلسة، يرجى إعادة تسجيل الدخول.');
  }
  try {
    const bin = atob(token.slice(STATIC_TOKEN_PREFIX.length));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as AuthUser;
    const match = STATIC_ACCOUNTS.find((a) => a.username === parsed.username);
    if (!match) throw new Error('حساب غير معروف.');
    return {
      username: match.username,
      role: match.role,
      regionLabel: match.regionLabel,
    };
  } catch {
    throw new Error('انتهت صلاحية الجلسة، يرجى إعادة تسجيل الدخول.');
  }
}

function readSettingsFromStorage(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppSettings;
      return {
        cardUnitPrice: clampNum(parsed.cardUnitPrice, 100000) || DEFAULT_CARD_PRICE,
        seasonYear: trimStr(parsed.seasonYear, 20) || '2026',
        serialPrefix: trimStr(parsed.serialPrefix, 30),
        lastSyncedAt: String(parsed.lastSyncedAt || ''),
        allocationsVersion: Number(parsed.allocationsVersion || 0),
      };
    }
  } catch {
    // fallback
  }
  return {
    cardUnitPrice: DEFAULT_CARD_PRICE,
    seasonYear: '2026',
    serialPrefix: '',
    lastSyncedAt: '',
    allocationsVersion: 0,
  };
}

function writeSettingsToStorage(settings: AppSettings): void {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

function readRecordsFromStorage(unitPrice: number): WilayaRecord[] {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((r) => normalizeRecord(r as Record<string, unknown>, unitPrice));
      }
    }
  } catch {
    // fallback
  }
  return [];
}

function writeRecordsToStorage(records: WilayaRecord[]): void {
  localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
}

function sortRecords(records: WilayaRecord[]): WilayaRecord[] {
  return [...records].sort((a, b) => {
    const isStockA = a.wilayaCode === 'STOCK';
    const isStockB = b.wilayaCode === 'STOCK';
    if (isStockA && !isStockB) return 1;
    if (!isStockA && isStockB) return -1;
    const numA = parseInt(a.wilayaCode.replace(/\D/g, ''), 10) || 999;
    const numB = parseInt(b.wilayaCode.replace(/\D/g, ''), 10) || 999;
    if (numA !== numB) return numA - numB;
    return a.wilaya.localeCompare(b.wilaya, 'ar');
  });
}

function ensureStaticStoreSynced(forceReset = false): {
  records: WilayaRecord[];
  settings: AppSettings;
  added: number;
} {
  const settings = readSettingsFromStorage();
  let existing = readRecordsFromStorage(settings.cardUnitPrice);

  if (forceReset || existing.length === 0) {
    const fresh = buildEmbeddedRecords(settings.cardUnitPrice, settings.serialPrefix);
    writeRecordsToStorage(fresh);
    const nextSettings: AppSettings = {
      ...settings,
      lastSyncedAt: new Date().toISOString(),
      allocationsVersion: CURRENT_ALLOCATIONS_VERSION,
    };
    writeSettingsToStorage(nextSettings);
    return { records: fresh, settings: nextSettings, added: fresh.length };
  }

  const embeddedRows = buildEmbeddedRecords(settings.cardUnitPrice, settings.serialPrefix);
  const existingByWilaya = new Map(existing.map((r) => [r.wilaya.trim(), r]));
  const needsUpgrade = (settings.allocationsVersion || 0) < CURRENT_ALLOCATIONS_VERSION;
  const hasMissing = embeddedRows.some((r) => !existingByWilaya.has(r.wilaya.trim()));

  if (!needsUpgrade && !hasMissing) {
    return { records: existing, settings, added: 0 };
  }

  let added = 0;
  for (const row of embeddedRows) {
    const prev = existingByWilaya.get(row.wilaya.trim());
    if (!prev) {
      existing.push(row);
      added++;
    } else if (needsUpgrade) {
      prev.coordinator = prev.coordinator || row.coordinator;
      prev.ownerId = prev.coordinator || prev.ownerId;
      prev.region = prev.region || row.region;
      prev.phone = prev.phone || row.phone;
      if (row.wilayaCode) prev.wilayaCode = row.wilayaCode;
      if (row.cardsReceivedDate && !prev.cardsReceivedDate) prev.cardsReceivedDate = row.cardsReceivedDate;
      if (row.paymentDeadlineDate && !prev.paymentDeadlineDate) prev.paymentDeadlineDate = row.paymentDeadlineDate;
      if (row.deliveryReceiptNo && !prev.deliveryReceiptNo) prev.deliveryReceiptNo = row.deliveryReceiptNo;
      if (row.serialRanges && row.serialRanges.length > 0 && (!prev.serialRanges || prev.serialRanges.length === 0)) {
        prev.serialPrefix = row.serialPrefix;
        prev.serialRanges = row.serialRanges;
        prev.serialStart = row.serialStart;
        prev.serialEnd = row.serialEnd;
        prev.cardsCount = row.cardsCount;
        prev.cardsAmount = row.cardsCount * (prev.cardUnitPrice || settings.cardUnitPrice);
      }
    }
  }

  writeRecordsToStorage(existing);
  const nextSettings: AppSettings = {
    ...settings,
    lastSyncedAt: new Date().toISOString(),
    allocationsVersion: CURRENT_ALLOCATIONS_VERSION,
  };
  writeSettingsToStorage(nextSettings);
  return { records: existing, settings: nextSettings, added };
}

export function isStaticToken(token?: string | null): boolean {
  return Boolean(token && token.startsWith(STATIC_TOKEN_PREFIX));
}

export function staticFetchAuthAccounts(): AuthUser[] {
  return STATIC_ACCOUNTS.map((a) => ({
    username: a.username,
    role: a.role,
    regionLabel: a.regionLabel,
  }));
}

export async function staticLoginWithCredentials(
  username: string,
  password: string
): Promise<{ token: string; user: AuthUser }> {
  const cleanUser = trimStr(username, 100);
  const cleanPass = String(password ?? '').trim();
  if (!cleanUser || !cleanPass) {
    throw new Error('يرجى إدخال اسم المستخدم والرقم السري.');
  }
  const account = STATIC_ACCOUNTS.find((a) => a.username === cleanUser);
  if (!account) {
    throw new Error('اسم المستخدم أو الرقم السري غير صحيح.');
  }
  const digest = await computeSha256Hex(`${account.salt}:${cleanPass}`);
  if (digest !== account.sha256) {
    throw new Error('اسم المستخدم أو الرقم السري غير صحيح.');
  }
  const user: AuthUser = {
    username: account.username,
    role: account.role,
    regionLabel: account.regionLabel,
  };
  return {
    token: encodeStaticToken(user),
    user,
  };
}

export function staticFetchRecordsAndSettings(token: string): {
  records: WilayaRecord[];
  settings: AppSettings;
} {
  const user = decodeStaticToken(token);
  const { records, settings } = ensureStaticStoreSynced(false);
  const scoped =
    user.role === 'national'
      ? records
      : records.filter((r) => r.coordinator.trim() === user.username);
  return {
    records: sortRecords(scoped),
    settings,
  };
}

export function staticCreateWilayaRecord(token: string, draft: WilayaRecordDraft): WilayaRecord {
  const user = decodeStaticToken(token);
  const { records, settings } = ensureStaticStoreSynced(false);
  const clean = normalizeRecord(draft as unknown as Record<string, unknown>, settings.cardUnitPrice);
  if (user.role === 'coordinator') {
    clean.coordinator = user.username;
  }
  const newRecord: WilayaRecord = {
    ...clean,
    id: `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    ownerId: clean.coordinator || user.username,
    updatedAt: new Date().toISOString(),
  };
  records.push(newRecord);
  writeRecordsToStorage(records);
  return newRecord;
}

export function staticUpdateWilayaRecord(
  token: string,
  recordId: string,
  draft: WilayaRecordDraft
): WilayaRecord {
  const user = decodeStaticToken(token);
  const { records, settings } = ensureStaticStoreSynced(false);
  const idx = records.findIndex((r) => r.id === recordId);
  if (idx === -1) throw new Error('السجل غير موجود.');
  const existing = records[idx];
  if (user.role !== 'national' && existing.coordinator.trim() !== user.username) {
    throw new Error('غير مصرح لك بتعديل ولاية تابعة لمنسق آخر.');
  }
  const clean = normalizeRecord(draft as unknown as Record<string, unknown>, settings.cardUnitPrice);
  const updated: WilayaRecord = {
    ...existing,
    ...clean,
    id: existing.id,
    coordinator: user.role === 'coordinator' ? existing.coordinator : clean.coordinator,
    ownerId: (user.role === 'coordinator' ? existing.coordinator : clean.coordinator) || existing.ownerId,
    updatedAt: new Date().toISOString(),
  };
  records[idx] = updated;
  writeRecordsToStorage(records);
  return updated;
}

export function staticDeleteWilayaRecord(token: string, recordId: string): void {
  const user = decodeStaticToken(token);
  const { records } = ensureStaticStoreSynced(false);
  const idx = records.findIndex((r) => r.id === recordId);
  if (idx === -1) throw new Error('السجل غير موجود.');
  if (user.role !== 'national' && records[idx].coordinator.trim() !== user.username) {
    throw new Error('غير مصرح لك بحذف هذا السجل.');
  }
  records.splice(idx, 1);
  writeRecordsToStorage(records);
}

export function staticBatchImportWilayas(
  token: string,
  rows: Array<WilayaRecordDraft & { id?: string }>
): { added: number; updated: number } {
  const user = decodeStaticToken(token);
  const { records, settings } = ensureStaticStoreSynced(false);
  const now = new Date().toISOString();
  let added = 0;
  let updated = 0;

  for (const row of rows) {
    const clean = normalizeRecord(row as unknown as Record<string, unknown>, settings.cardUnitPrice);
    if (user.role === 'coordinator') {
      clean.coordinator = user.username;
    }
    let idx = row.id ? records.findIndex((r) => r.id === row.id) : -1;
    if (idx === -1 && clean.wilaya) {
      idx = records.findIndex(
        (r) =>
          r.wilaya.trim() === clean.wilaya.trim() &&
          (user.role === 'national' || r.coordinator.trim() === user.username)
      );
    }
    if (idx !== -1) {
      const existing = records[idx];
      if (user.role !== 'national' && existing.coordinator.trim() !== user.username) continue;
      records[idx] = {
        ...existing,
        ...clean,
        id: existing.id,
        coordinator: user.role === 'coordinator' ? existing.coordinator : clean.coordinator || existing.coordinator,
        ownerId: clean.coordinator || existing.ownerId,
        updatedAt: now,
      };
      updated++;
    } else {
      records.push({
        ...clean,
        id: `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
        ownerId: clean.coordinator || user.username,
        updatedAt: now,
      });
      added++;
    }
  }

  writeRecordsToStorage(records);
  return { added, updated };
}

export function staticBatchUpdateSerialRanges(
  token: string,
  updates: Array<{
    id: string;
    serialStart: number;
    serialEnd: number;
    cardsCount: number;
    cardsAmount: number;
    serialPrefix: string;
  }>
): number {
  const user = decodeStaticToken(token);
  const { records } = ensureStaticStoreSynced(false);
  const byId = new Map<string, number>();
  records.forEach((r, i) => byId.set(r.id, i));
  const now = new Date().toISOString();
  let updatedCount = 0;

  for (const item of updates) {
    const idx = byId.get(item.id);
    if (idx === undefined) continue;
    const existing = records[idx];
    if (user.role !== 'national' && existing.coordinator.trim() !== user.username) {
      throw new Error('غير مصرح لك بترقيم ولاية خارج نطاقك.');
    }
    const serialStart = clampNum(item.serialStart, 10000000);
    const serialEnd = clampNum(item.serialEnd, 10000000);
    if (serialEnd < serialStart || serialStart <= 0) continue;
    const cardsCount = serialEnd - serialStart + 1;
    const cardsAmount = clampNum(item.cardsAmount, 100000000) || cardsCount * existing.cardUnitPrice;

    records[idx] = {
      ...existing,
      serialStart,
      serialEnd,
      serialRanges: [{ serialStart, serialEnd, cardsCount }],
      cardsCount,
      cardsAmount,
      serialPrefix: trimStr(item.serialPrefix, 30),
      updatedAt: now,
    };
    updatedCount++;
  }

  writeRecordsToStorage(records);
  return updatedCount;
}

export function staticSyncWithSheetNow(
  token: string,
  reset = false
): { records: WilayaRecord[]; settings: AppSettings; added: number } {
  const user = decodeStaticToken(token);
  if (user.role !== 'national') {
    throw new Error('صلاحية إعادة مزامنة الشيت متاحة للدخول الوطني فقط.');
  }
  const result = ensureStaticStoreSynced(reset);
  return {
    records: sortRecords(result.records),
    settings: result.settings,
    added: result.added,
  };
}

export function staticSaveToAttachedSheetNow(token: string): {
  savedCount: number;
  lastSavedAt: string;
} {
  const user = decodeStaticToken(token);
  const { records, settings } = ensureStaticStoreSynced(false);
  const now = new Date().toISOString();
  writeRecordsToStorage(records);
  writeSettingsToStorage({ ...settings, lastSyncedAt: now });
  const visible = records.filter(
    (r) =>
      r.id !== 'receipt_97_southwest_extra' &&
      r.wilayaCode !== 'STOCK' &&
      !r.wilaya.includes('المخزن') &&
      (user.role === 'national' || r.coordinator.trim() === user.username)
  );
  return { savedCount: visible.length, lastSavedAt: now };
}

export function staticUpdateAppSettings(
  token: string,
  next: { cardUnitPrice: number; seasonYear: string; serialPrefix: string }
): AppSettings {
  const user = decodeStaticToken(token);
  if (user.role !== 'national') {
    throw new Error('تعديل التسعيرة وإعدادات الترقيم متاح للدخول الوطني فقط.');
  }
  const { records, settings } = ensureStaticStoreSynced(false);
  const updated: AppSettings = {
    ...settings,
    cardUnitPrice: clampNum(next.cardUnitPrice, 100000) || DEFAULT_CARD_PRICE,
    seasonYear: trimStr(next.seasonYear, 20) || '2026',
    serialPrefix: trimStr(next.serialPrefix, 30),
    lastSyncedAt: new Date().toISOString(),
  };
  const updatedRecords = records.map((r) => ({
    ...r,
    cardUnitPrice: updated.cardUnitPrice,
    cardsAmount: r.cardsCount > 0 ? r.cardsCount * updated.cardUnitPrice : r.cardsAmount,
    serialPrefix: updated.serialPrefix || r.serialPrefix,
  }));
  writeRecordsToStorage(updatedRecords);
  writeSettingsToStorage(updated);
  return updated;
}

export async function staticUploadBaridimobReceiptImage(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('يُسمح فقط برفع صور بصيغة PNG أو JPG أو WebP.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('حجم صورة الوصل يجب أن يكون أقل من 5 ميغابايت.');
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.readAsDataURL(file);
  });
}
