import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  EMBEDDED_ALLOCATIONS_TSV,
  EMBEDDED_SHEET_CSV,
  WILAYA_NAME_ALIASES,
} from './src/data/embeddedSheet.ts';
import { EMBEDDED_RECEIPT_UPDATES, WILAYA_AUDIT_ENRICHMENTS } from './src/data/deliveryReceipts.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads', 'baridimob');
const RECORDS_FILE = path.resolve(DATA_DIR, 'records.json');
const SETTINGS_FILE = path.resolve(DATA_DIR, 'settings.json');
const SHEET_PATH = path.resolve(__dirname, 'public/assets/aistudio/_______________________514812cb');

type UserRole = 'national' | 'coordinator';
type PaymentStatus = 'مسدد' | 'غير مسدد' | 'جزئي' | '';
type SettlementMode = 'half' | 'full';
type PaymentMethod = 'baridimob' | 'ccp_cash' | '';

interface AccountEntry {
  username: string;
  role: UserRole;
  regionLabel: string;
  passwordHash: string;
}

interface AuthSessionUser {
  username: string;
  role: UserRole;
  regionLabel: string;
}

interface SerialBatch {
  serialStart: number;
  serialEnd: number;
  cardsCount?: number;
}

interface WilayaRecord {
  id: string;
  ownerId: string;
  wilayaCode: string;
  wilaya: string;
  coordinator: string;
  region?: string;
  fullName: string;
  phone: string;
  advanceAmount: number;
  extraPaymentAmount: number;
  settlementMode: SettlementMode;
  paymentMethod?: PaymentMethod;
  baridimobReceiptNo?: string;
  baridimobReceiptDate?: string;
  baridimobReceiptImage?: string;
  cardsReceivedDate: string;
  paymentDeadlineDate: string;
  deliveryReceiptNo?: string;
  receiptDate: string;
  receiptNumber: string;
  receiptLink: string;
  serialPrefix: string;
  serialStart: number;
  serialEnd: number;
  serialRanges?: SerialBatch[];
  cardsCount: number;
  cardUnitPrice: number;
  cardsAmount: number;
  soldCardsCount: number;
  paymentStatus: PaymentStatus;
  paymentDate: string;
  paymentReceiptNo: string;
  paymentReceiptLink: string;
  notes: string;
  updatedAt: string;
}

interface AppSettings {
  cardUnitPrice: number;
  seasonYear: string;
  serialPrefix: string;
  lastSyncedAt: string;
  lastSheetMtimeMs: number;
  allocationsVersion?: number;
}

interface AuthenticatedRequest extends Request {
  user?: AuthSessionUser;
}

const ACCOUNTS: AccountEntry[] = [
  {
    username: 'باي فؤاد',
    role: 'coordinator',
    regionLabel: 'منسق الجنوب — ولايات الجنوب الشرقي',
    passwordHash:
      '1642a0bb03cc1646b405b855b9d7bf8d:cab184843411c0e005d860cf2e0f18bca4d5b8511c0370f55c074d41d0fd8c5abdd2d86cb6d494fc0fb290bbd0d95b476b4e8611ef4b99aad3719ed84c659ec8',
  },
  {
    username: 'بن يحي مصطفى',
    role: 'coordinator',
    regionLabel: 'منسق ولايات الجنوب الغربي',
    passwordHash:
      'a00c664f56314fe52cc6f72fb513cbb1:f881df6ade24adc64d7b935d9a8859c548ab5087fb6139cf0ef245429ef252b2af20b46b53af1cbe0688872c0c96c282c70b27e8a915176be26c03421aee8915',
  },
  {
    username: 'جعفري عبد الرحمان',
    role: 'coordinator',
    regionLabel: 'منسق ولايات الشرق',
    passwordHash:
      'a0e23036607162f4295f64a1b3f397a7:5153c188afacbab744d0465b562eaad16e7b4da9eedd07a02def43f2c47d0420b4a786a563952670f86bf817e434e4ca642404c5b28a581113248341181b354c',
  },
  {
    username: 'حجلاوي أحمد',
    role: 'coordinator',
    regionLabel: 'منسق ولايات الوسط 01',
    passwordHash:
      '85b48460078fb6691fcd94cf81ed7898:48d5d1bf014abc722e0b67ae4c094bfb0b9b3930b6d39f91141b99d23ffca5791ef125ebe1341ce51376405ad7b59281bd3fc3aa4c981f844a8c1e537d6c2ecd',
  },
  {
    username: 'حسان بن شعيب',
    role: 'coordinator',
    regionLabel: 'منسق ولايات الوسط 02',
    passwordHash:
      'c8dd1f7f53b98acc1d69f0c0f4a1486d:de6faa1dbb45180388c1b1a20a6765f681b9918bf3220464fe3d9e5e7240721ac07a86d1cb5dd8a905abfcadd21e866c8fbde6fb4397034085be6f923497f1e5',
  },
  {
    username: 'راشدي الهواري',
    role: 'coordinator',
    regionLabel: 'منسق ولايات الغرب',
    passwordHash:
      '5b9a5a7f20866de2de62f2b0f366c649:3f916b1130334aa270e9d96d7301439a89d60e222f6e7c5a9d23d49445451a6946068b7b515120e8c2f24acf9f816c424e339a073e96187e982459ea2de0f7b6',
  },
  {
    username: 'قزيم أحمد',
    role: 'coordinator',
    regionLabel: 'منسق ولايات وسط الجنوب',
    passwordHash:
      '8cc9d2f4e52b7f63f02a63fbe5588eff:de86f82890e8a54cd0af2ab822a8a670fc7664c31c607d18c45f084eb886708916c1660f4480045ae05ef2a3ff1704ce5c5ff89bfbac563953c4282d96d3a066',
  },
  {
    username: 'وطني',
    role: 'national',
    regionLabel: 'دخول وطني — صلاحيات شاملة',
    passwordHash:
      '881be2f3ca8d9c116240cd92cf79eef3:21fb88777c1f611bcca572e54c8ca8f19f25f6e852bd6324ebd24ea37bce6d1887ccfdd1f01b2bff335088d9077a0599dd17935331adfe9327f5759d8d7c3326',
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

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signToken(user: AuthSessionUser): string {
  const payload = {
    username: user.username,
    role: user.role,
    regionLabel: user.regionLabel,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifyToken(token: string): AuthSessionUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    if (typeof parsed.username !== 'string' || (parsed.role !== 'national' && parsed.role !== 'coordinator')) {
      return null;
    }
    return {
      username: parsed.username,
      role: parsed.role,
      regionLabel: String(parsed.regionLabel || ''),
    };
  } catch {
    return null;
  }
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول للمتابعة.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const user = verifyToken(token);
  if (!user) {
    res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى إعادة تسجيل الدخول.' });
    return;
  }
  req.user = user;
  next();
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function ensureUploadsDir(): void {
  ensureDataDir();
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function trimStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function safeUrl(val: unknown, maxLen = 500): string {
  const s = trimStr(val, maxLen);
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s : '';
}

function safeReceiptImageUrl(val: unknown, maxLen = 500): string {
  const s = trimStr(val, maxLen);
  if (!s) return '';
  if (/^\/api\/uploads\/baridimob\/[a-zA-Z0-9_-]+\.(png|jpe?g|webp)$/.test(s)) {
    return s;
  }
  return /^https?:\/\//i.test(s) ? s : '';
}

function detectImageFormat(buf: Buffer): { ext: 'png' | 'jpg' | 'webp'; mime: string } | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

const pendingUploadOwners = new Map<string, string>();

function clampNum(val: unknown, maxVal: number): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.floor(n), maxVal);
}

function normalizeStatus(val: unknown): PaymentStatus {
  const s = String(val ?? '').trim();
  if (s === 'مسدد' || s === 'جزئي' || s === 'غير مسدد') return s;
  return 'غير مسدد';
}

function normalizeSettlementMode(val: unknown): SettlementMode {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'full' || s === 'كامل' || s === 'المبلغ الكامل' || s === '100%') return 'full';
  return 'half';
}

function normalizePaymentMethod(val: unknown): PaymentMethod {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'baridimob' || s.includes('بريدي موب') || s.includes('baridimob')) return 'baridimob';
  if (s === 'ccp_cash' || s.includes('نقدي') || s.includes('صك')) return 'ccp_cash';
  return '';
}

function addDaysIso(dateStr: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function normalizeSerialRanges(rawRanges: unknown, fallbackStart: number, fallbackEnd: number, fallbackCount: number): SerialBatch[] {
  const result: SerialBatch[] = [];
  if (Array.isArray(rawRanges)) {
    for (const item of rawRanges) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const s = clampNum(rec.serialStart, 10000000);
      const e = clampNum(rec.serialEnd, 10000000);
      if (s > 0 && e >= s) {
        const c = clampNum(rec.cardsCount, 1000000) || e - s + 1;
        result.push({ serialStart: s, serialEnd: e, cardsCount: c });
      }
    }
  }
  if (result.length === 0 && fallbackStart > 0 && fallbackEnd >= fallbackStart) {
    result.push({
      serialStart: fallbackStart,
      serialEnd: fallbackEnd,
      cardsCount: fallbackCount > 0 ? fallbackCount : fallbackEnd - fallbackStart + 1,
    });
  }
  return result;
}

function normalizeRecord(raw: Record<string, unknown>, unitPriceFallback = 100): WilayaRecord {
  const cardsReceivedDate = trimStr(raw.cardsReceivedDate, 30);
  let paymentDeadlineDate = trimStr(raw.paymentDeadlineDate, 30);
  if (cardsReceivedDate && !paymentDeadlineDate) {
    paymentDeadlineDate = addDaysIso(cardsReceivedDate, 45);
  }
  const serialStart = clampNum(raw.serialStart, 10000000);
  const rawEnd = clampNum(raw.serialEnd, 10000000);
  const serialEnd = rawEnd > 0 && rawEnd >= serialStart && serialStart > 0 ? rawEnd : 0;
  const effectiveStart = serialEnd > 0 ? serialStart : 0;
  const rawCardsCount = clampNum(raw.cardsCount, 1000000);
  const serialRanges = normalizeSerialRanges(raw.serialRanges, effectiveStart, serialEnd, rawCardsCount);
  const firstBatch = serialRanges[0];
  const finalStart = firstBatch ? firstBatch.serialStart : effectiveStart;
  const finalEnd = firstBatch ? firstBatch.serialEnd : serialEnd;
  const rangeSum = serialRanges.reduce(
    (sum, b) => sum + (b.cardsCount && b.cardsCount > 0 ? b.cardsCount : b.serialEnd - b.serialStart + 1),
    0
  );
  const cardsCount = Math.max(rangeSum, rawCardsCount);
  const cardUnitPrice = clampNum(raw.cardUnitPrice, 100000) || unitPriceFallback || 100;
  const cardsAmount = cardsCount > 0 ? cardsCount * cardUnitPrice : clampNum(raw.cardsAmount, 100000000);

  return {
    id: trimStr(raw.id, 128) || `rec_${crypto.randomBytes(8).toString('hex')}`,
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
    baridimobReceiptImage: safeReceiptImageUrl(raw.baridimobReceiptImage, 500),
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

const CURRENT_ALLOCATIONS_VERSION = 6;

interface ParsedAllocationGroup {
  wilaya: string;
  coordinator: string;
  region: string;
  batches: SerialBatch[];
  totalCards: number;
}

function parseEmbeddedAllocations(): Map<string, ParsedAllocationGroup> {
  const map = new Map<string, ParsedAllocationGroup>();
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

function parseAttachedSheet(unitPrice: number, prefix: string): WilayaRecord[] {
  const rawSource = fs.existsSync(SHEET_PATH)
    ? fs.readFileSync(SHEET_PATH, 'utf8')
    : EMBEDDED_SHEET_CSV;
  const raw = rawSource.replace(/^\uFEFF/, '');
  const lines = raw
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

    // Row 62 in the original Google Sheet belongs to أفلو (قزيم أحمد, #59) whose name cell was left blank
    if (!wilaya && !fullName && rawCoordinator === 'قزيم أحمد' && paymentStatus === 'مسدد') {
      wilaya = 'أفلو';
    }
    if (!wilaya && !fullName) continue;

    const auditEnrich = WILAYA_AUDIT_ENRICHMENTS[wilaya];
    const coordinator = rawCoordinator || auditEnrich?.coordinator || '';
    const phone = rawPhone || auditEnrich?.phone || '';

    const wilayaCode = WILAYA_CODES[wilaya] || String(records.length + 1).padStart(2, '0');
    const id = `wilaya_${i}_${Buffer.from(wilaya || fullName).toString('hex').slice(0, 12)}`;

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
      id: `alloc_${Buffer.from(key).toString('hex').slice(0, 12)}`,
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

  // Receipt 97 (2026-11-12): 1,000 supplementary cards for الجنوب الغربي (بن يحي مصطفى)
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

function readSettings(): AppSettings {
  ensureDataDir();
  if (fs.existsSync(SETTINGS_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
      const allocVer = Number(parsed.allocationsVersion || 0);
      return {
        cardUnitPrice: clampNum(parsed.cardUnitPrice, 100000) || 100,
        seasonYear: trimStr(parsed.seasonYear, 20) || '2026',
        serialPrefix: allocVer < CURRENT_ALLOCATIONS_VERSION && parsed.serialPrefix === '2026-'
          ? ''
          : trimStr(parsed.serialPrefix, 30),
        lastSyncedAt: String(parsed.lastSyncedAt || ''),
        lastSheetMtimeMs: Number(parsed.lastSheetMtimeMs || 0),
        allocationsVersion: allocVer,
      };
    } catch {
      // Fallback
    }
  }
  return {
    cardUnitPrice: 100,
    seasonYear: '2026',
    serialPrefix: '',
    lastSyncedAt: '',
    lastSheetMtimeMs: 0,
    allocationsVersion: 0,
  };
}

function writeSettings(settings: AppSettings): void {
  ensureDataDir();
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf8');
}

function readRecordsFromDisk(): WilayaRecord[] {
  ensureDataDir();
  if (!fs.existsSync(RECORDS_FILE)) return [];
  try {
    const data = JSON.parse(fs.readFileSync(RECORDS_FILE, 'utf8'));
    if (!Array.isArray(data)) return [];
    return data.map((r) => normalizeRecord(r as Record<string, unknown>));
  } catch {
    return [];
  }
}

function writeRecordsToDisk(records: WilayaRecord[]): void {
  ensureDataDir();
  fs.writeFileSync(RECORDS_FILE, JSON.stringify(records, null, 2), 'utf8');
}

function csvEscapeCell(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function writeRecordsToAttachedSheet(records: WilayaRecord[]): number {
  const header =
    'المنسق,الولاية,الاسم الكامل,قيمة مبلغ التسبيق دج,تاريج انجاز ايصال 20000دج,رقم ايصال التسبيق,رابط ايصال التسديد,رقم الهاتف ,مبلغ البطاقات,حالة الدفع,تاريخ التسديد,رقم وصل الدفع,رابط وصل التسديد';

  const sheetRows = records.filter(
    (r) => r.id !== 'receipt_97_southwest_extra' && r.wilayaCode !== 'STOCK' && !r.wilaya.includes('المخزن')
  );

  const lines = [
    header,
    ...sheetRows.map((r) => {
      const cardsVal = r.cardsAmount > 0 ? String(r.cardsAmount) : '';
      const paidDate = r.paymentDate || r.baridimobReceiptDate || '';
      const paidReceipt = r.paymentReceiptNo || r.baridimobReceiptNo || '';
      const paidLink = r.paymentReceiptLink || (r.baridimobReceiptImage?.startsWith('http') ? r.baridimobReceiptImage : '');
      const status = r.paymentStatus === 'غير مسدد' && !r.fullName && !r.advanceAmount ? '' : r.paymentStatus;
      return [
        r.coordinator,
        r.wilaya,
        r.fullName,
        r.advanceAmount > 0 ? String(r.advanceAmount) : '',
        r.receiptDate,
        r.receiptNumber,
        r.receiptLink,
        r.phone,
        cardsVal,
        status,
        paidDate,
        paidReceipt,
        paidLink,
      ]
        .map(csvEscapeCell)
        .join(',');
    }),
  ];

  const dir = path.dirname(SHEET_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(SHEET_PATH, '\uFEFF' + lines.join('\r\n') + '\r\n', 'utf8');
  const mtimeMs = fs.statSync(SHEET_PATH).mtimeMs;
  const currentSettings = readSettings();
  writeSettings({
    ...currentSettings,
    lastSyncedAt: new Date().toISOString(),
    lastSheetMtimeMs: mtimeMs,
  });
  return sheetRows.length;
}

function syncWithAttachedSheet(forceReset = false): { records: WilayaRecord[]; settings: AppSettings; added: number } {
  const settings = readSettings();
  const sheetExists = fs.existsSync(SHEET_PATH);
  const sheetStat = sheetExists ? fs.statSync(SHEET_PATH) : null;
  const sheetMtime = sheetStat ? sheetStat.mtimeMs : 0;

  let existing = readRecordsFromDisk();

  if (forceReset || existing.length === 0) {
    const fresh = parseAttachedSheet(settings.cardUnitPrice, settings.serialPrefix);
    writeRecordsToDisk(fresh);
    const updatedSettings: AppSettings = {
      ...settings,
      lastSyncedAt: new Date().toISOString(),
      lastSheetMtimeMs: sheetMtime,
      allocationsVersion: CURRENT_ALLOCATIONS_VERSION,
    };
    writeSettings(updatedSettings);
    return { records: fresh, settings: updatedSettings, added: fresh.length };
  }

  let added = 0;
  const embeddedRows = parseAttachedSheet(settings.cardUnitPrice, settings.serialPrefix);
  const existingByWilaya = new Map<string, WilayaRecord>();
  for (const r of existing) {
    existingByWilaya.set(r.wilaya.trim(), r);
  }
  const hasMissingEmbedded = embeddedRows.some((row) => !existingByWilaya.has(row.wilaya.trim()));
  const needsAllocationUpgrade = (settings.allocationsVersion || 0) < CURRENT_ALLOCATIONS_VERSION;
  const hasUnpopulatedEmbeddedFields = embeddedRows.some((row) => {
    const prev = existingByWilaya.get(row.wilaya.trim());
    if (!prev) return true;
    if (row.serialRanges && row.serialRanges.length > 0 && (!prev.serialRanges || prev.serialRanges.length === 0)) {
      return true;
    }
    if (row.cardsReceivedDate && !prev.cardsReceivedDate) {
      return true;
    }
    if (row.deliveryReceiptNo && !prev.deliveryReceiptNo) {
      return true;
    }
    if (row.phone && !prev.phone) {
      return true;
    }
    if (row.wilayaCode && prev.wilayaCode !== row.wilayaCode && prev.wilayaCode !== 'STOCK' && prev.wilayaCode !== '97-SW') {
      return true;
    }
    if (row.coordinator && !prev.coordinator) {
      return true;
    }
    if (prev.serialPrefix === '2026-' && row.serialPrefix === '') {
      return true;
    }
    return false;
  });
  const shouldApplyEmbeddedUpgrades = needsAllocationUpgrade || hasUnpopulatedEmbeddedFields;

  if (sheetMtime > settings.lastSheetMtimeMs || hasMissingEmbedded || shouldApplyEmbeddedUpgrades) {
    const sheetRows = embeddedRows;
    if (shouldApplyEmbeddedUpgrades) {
      const hasIllizi = existing.some((r) => r.wilaya.trim() === 'إليزي');
      if (hasIllizi) {
        existing = existing.filter((r) => !(r.wilaya.trim() === 'إيليزي' && r.id.startsWith('alloc_')));
      }
    }
    const byWilaya = new Map<string, WilayaRecord>();
    for (const r of existing) {
      byWilaya.set(r.wilaya.trim(), r);
    }

    for (const row of sheetRows) {
      const key = row.wilaya.trim();
      const prev = byWilaya.get(key);
      if (!prev) {
        existing.push(row);
        added++;
      } else {
        prev.coordinator = prev.coordinator || row.coordinator;
        prev.ownerId = prev.coordinator || prev.ownerId;
        prev.region = prev.region || row.region;
        prev.fullName = prev.fullName || row.fullName;
        prev.phone = prev.phone || row.phone;
        prev.advanceAmount = prev.advanceAmount || row.advanceAmount;
        prev.receiptDate = prev.receiptDate || row.receiptDate;
        prev.receiptNumber = prev.receiptNumber || row.receiptNumber;
        prev.receiptLink = prev.receiptLink || row.receiptLink;
        if (shouldApplyEmbeddedUpgrades) {
          if (row.wilayaCode) {
            prev.wilayaCode = row.wilayaCode;
          }
          if (prev.serialPrefix === '2026-' && row.serialPrefix === '') {
            prev.serialPrefix = '';
          }
          const isPlaceholderReceipt =
            !prev.deliveryReceiptNo ||
            prev.deliveryReceiptNo === '42 / ن و ع ت / أ و / 2026' ||
            prev.deliveryReceiptNo === '44 / ن و ع ت / أ و / 2026';
          if (row.cardsReceivedDate && (!prev.cardsReceivedDate || isPlaceholderReceipt)) {
            prev.cardsReceivedDate = row.cardsReceivedDate;
          }
          if (row.paymentDeadlineDate && (!prev.paymentDeadlineDate || isPlaceholderReceipt)) {
            prev.paymentDeadlineDate = row.paymentDeadlineDate;
          }
          if (row.deliveryReceiptNo && (!prev.deliveryReceiptNo || isPlaceholderReceipt)) {
            prev.deliveryReceiptNo = row.deliveryReceiptNo;
          }
          if (row.notes && !prev.notes) {
            prev.notes = row.notes;
          } else if (row.notes && !prev.notes.includes(row.notes)) {
            const audit = WILAYA_AUDIT_ENRICHMENTS[key];
            if (audit?.noteAppend && !prev.notes.includes(audit.noteAppend)) {
              prev.notes = prev.notes ? `${prev.notes} · ${audit.noteAppend}` : audit.noteAppend;
            }
          }
        }
        if (prev.paymentStatus === 'غير مسدد' && row.paymentStatus === 'مسدد') {
          prev.paymentStatus = 'مسدد';
        }
        if (shouldApplyEmbeddedUpgrades && row.serialRanges && row.serialRanges.length > 0 && (!prev.serialRanges || prev.serialRanges.length === 0)) {
          prev.serialPrefix = row.serialPrefix;
          prev.serialRanges = row.serialRanges;
          prev.serialStart = row.serialStart;
          prev.serialEnd = row.serialEnd;
          prev.cardsCount = row.cardsCount;
          prev.cardsAmount = row.cardsCount * (prev.cardUnitPrice || settings.cardUnitPrice);
        }
      }
    }

    writeRecordsToDisk(existing);
    const updatedSettings: AppSettings = {
      ...settings,
      serialPrefix: shouldApplyEmbeddedUpgrades && settings.serialPrefix === '2026-' ? '' : settings.serialPrefix,
      lastSyncedAt: new Date().toISOString(),
      lastSheetMtimeMs: sheetMtime,
      allocationsVersion: CURRENT_ALLOCATIONS_VERSION,
    };
    writeSettings(updatedSettings);
    if (shouldApplyEmbeddedUpgrades) {
      writeRecordsToAttachedSheet(existing);
      return { records: existing, settings: readSettings(), added };
    }
    return { records: existing, settings: updatedSettings, added };
  }

  return { records: existing, settings, added: 0 };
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

function sanitizePayload(
  body: Record<string, unknown>,
  unitPriceFallback: number
): Omit<WilayaRecord, 'id' | 'ownerId' | 'updatedAt'> {
  const norm = normalizeRecord(body, unitPriceFallback);
  return {
    wilayaCode: norm.wilayaCode,
    wilaya: norm.wilaya,
    coordinator: norm.coordinator,
    region: norm.region,
    fullName: norm.fullName,
    phone: norm.phone,
    advanceAmount: norm.advanceAmount,
    extraPaymentAmount: norm.extraPaymentAmount,
    settlementMode: norm.settlementMode,
    paymentMethod: norm.paymentMethod,
    baridimobReceiptNo: norm.baridimobReceiptNo,
    baridimobReceiptDate: norm.baridimobReceiptDate,
    baridimobReceiptImage: norm.baridimobReceiptImage,
    cardsReceivedDate: norm.cardsReceivedDate,
    paymentDeadlineDate: norm.paymentDeadlineDate,
    deliveryReceiptNo: norm.deliveryReceiptNo,
    receiptDate: norm.receiptDate,
    receiptNumber: norm.receiptNumber,
    receiptLink: norm.receiptLink,
    serialPrefix: norm.serialPrefix,
    serialStart: norm.serialStart,
    serialEnd: norm.serialEnd,
    serialRanges: norm.serialRanges,
    cardsCount: norm.cardsCount,
    cardUnitPrice: norm.cardUnitPrice,
    cardsAmount: norm.cardsAmount,
    soldCardsCount: norm.soldCardsCount,
    paymentStatus: norm.paymentStatus,
    paymentDate: norm.paymentDate,
    paymentReceiptNo: norm.paymentReceiptNo,
    paymentReceiptLink: norm.paymentReceiptLink,
    notes: norm.notes,
  };
}

async function startServer() {
  ensureUploadsDir();
  const initialSync = syncWithAttachedSheet(false);
  console.log(`Sheet auto-sync ready: ${initialSync.records.length} records loaded.`);

  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/auth/accounts', (_req: Request, res: Response) => {
    res.json({
      accounts: ACCOUNTS.map((a) => ({
        username: a.username,
        role: a.role,
        regionLabel: a.regionLabel,
      })),
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const username = trimStr(req.body?.username, 100);
    const password = String(req.body?.password ?? '').trim();
    if (!username || !password) {
      res.status(400).json({ error: 'يرجى إدخال اسم المستخدم والرقم السري.' });
      return;
    }

    const account = ACCOUNTS.find((a) => a.username === username);
    if (!account || !verifyPassword(password, account.passwordHash)) {
      res.status(401).json({ error: 'اسم المستخدم أو الرقم السري غير صحيح.' });
      return;
    }

    const sessionUser: AuthSessionUser = {
      username: account.username,
      role: account.role,
      regionLabel: account.regionLabel,
    };
    const token = signToken(sessionUser);
    res.json({ token, user: sessionUser });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.user });
  });

  app.get('/api/records', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const { records, settings } = syncWithAttachedSheet(false);
    const scoped =
      user.role === 'national'
        ? records
        : records.filter((r) => r.coordinator.trim() === user.username);

    res.json({
      records: sortRecords(scoped),
      settings,
    });
  });

  app.post('/api/records', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const settings = readSettings();
    const records = readRecordsFromDisk();
    const clean = sanitizePayload((req.body || {}) as Record<string, unknown>, settings.cardUnitPrice);

    if (user.role === 'coordinator') {
      clean.coordinator = user.username;
    }

    const newRecord: WilayaRecord = {
      id: `rec_${crypto.randomBytes(8).toString('hex')}`,
      ownerId: clean.coordinator || user.username,
      ...clean,
      updatedAt: new Date().toISOString(),
    };

    records.push(newRecord);
    writeRecordsToDisk(records);
    writeRecordsToAttachedSheet(records);
    res.status(201).json({ record: newRecord });
  });

  app.put('/api/records/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const recordId = trimStr(req.params.id, 128);
    const records = readRecordsFromDisk();
    const idx = records.findIndex((r) => r.id === recordId);

    if (idx === -1) {
      res.status(404).json({ error: 'السجل غير موجود.' });
      return;
    }

    const existing = records[idx];
    if (user.role !== 'national' && existing.coordinator.trim() !== user.username) {
      res.status(403).json({ error: 'غير مصرح لك بتعديل ولاية تابعة لمنسق آخر.' });
      return;
    }

    const settings = readSettings();
    const clean = sanitizePayload((req.body || {}) as Record<string, unknown>, settings.cardUnitPrice);
    if (user.role === 'coordinator') {
      clean.coordinator = existing.coordinator;
    }

    const updated: WilayaRecord = {
      ...existing,
      ...clean,
      ownerId: clean.coordinator || existing.ownerId,
      updatedAt: new Date().toISOString(),
    };

    records[idx] = updated;
    writeRecordsToDisk(records);
    writeRecordsToAttachedSheet(records);
    res.json({ record: updated });
  });

  app.delete('/api/records/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const recordId = trimStr(req.params.id, 128);
    const records = readRecordsFromDisk();
    const idx = records.findIndex((r) => r.id === recordId);

    if (idx === -1) {
      res.status(404).json({ error: 'السجل غير موجود.' });
      return;
    }

    const existing = records[idx];
    if (user.role !== 'national' && existing.coordinator.trim() !== user.username) {
      res.status(403).json({ error: 'غير مصرح لك بحذف هذا السجل.' });
      return;
    }

    records.splice(idx, 1);
    writeRecordsToDisk(records);
    writeRecordsToAttachedSheet(records);
    res.json({ success: true });
  });

  app.post('/api/records/batch-serials', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
    if (updates.length === 0 || updates.length > 250) {
      res.status(400).json({ error: 'قائمة الترقيم غير صالحة.' });
      return;
    }

    const records = readRecordsFromDisk();
    const byId = new Map<string, number>();
    records.forEach((r, i) => byId.set(r.id, i));

    const now = new Date().toISOString();
    let updatedCount = 0;

    for (const item of updates) {
      const id = trimStr(item?.id, 128);
      const idx = byId.get(id);
      if (idx === undefined) continue;

      const existing = records[idx];
      if (user.role !== 'national' && existing.coordinator.trim() !== user.username) {
        res.status(403).json({ error: 'غير مصرح لك بترقيم ولاية خارج نطاقك.' });
        return;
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

    writeRecordsToDisk(records);
    writeRecordsToAttachedSheet(records);
    res.json({ updatedCount });
  });

  // Smart Excel/CSV Import & Restore (Upserts existing wilayas within user scope, adds new ones)
  app.post('/api/records/import', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const rows = Array.isArray(req.body?.records) ? req.body.records : [];
    if (rows.length === 0 || rows.length > 350) {
      res.status(400).json({ error: 'لا توجد سجلات صالحة للاستيراد أو الاسترداد.' });
      return;
    }

    const settings = readSettings();
    const records = readRecordsFromDisk();
    const now = new Date().toISOString();

    let added = 0;
    let updated = 0;

    for (const row of rows) {
      const raw = (row || {}) as Record<string, unknown>;
      const clean = sanitizePayload(raw, settings.cardUnitPrice);
      if (user.role === 'coordinator') {
        clean.coordinator = user.username;
      }

      const incomingId = trimStr(raw.id, 128);
      let existingIdx = incomingId ? records.findIndex((r) => r.id === incomingId) : -1;
      if (existingIdx === -1 && clean.wilaya) {
        existingIdx = records.findIndex(
          (r) =>
            r.wilaya.trim() === clean.wilaya.trim() &&
            (user.role === 'national' || r.coordinator.trim() === user.username)
        );
      }

      if (existingIdx !== -1) {
        const existing = records[existingIdx];
        if (user.role !== 'national' && existing.coordinator.trim() !== user.username) {
          continue; // Skip unauthorized rows outside coordinator's region
        }
        records[existingIdx] = {
          ...existing,
          ...clean,
          coordinator: user.role === 'coordinator' ? existing.coordinator : clean.coordinator || existing.coordinator,
          ownerId: clean.coordinator || existing.ownerId,
          updatedAt: now,
        };
        updated++;
      } else {
        records.push({
          id: `rec_${crypto.randomBytes(8).toString('hex')}`,
          ownerId: clean.coordinator || user.username,
          ...clean,
          updatedAt: now,
        });
        added++;
      }
    }

    writeRecordsToDisk(records);
    writeRecordsToAttachedSheet(records);
    res.json({ added, updated });
  });

  app.post('/api/records/save-sheet', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const records = readRecordsFromDisk();
    const totalSaved = writeRecordsToAttachedSheet(records);
    const savedCount =
      user.role === 'national'
        ? totalSaved
        : records.filter((r) => r.coordinator.trim() === user.username).length;
    res.json({ savedCount, lastSavedAt: new Date().toISOString() });
  });

  app.post('/api/records/sync-sheet', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    if (user.role !== 'national') {
      res.status(403).json({ error: 'صلاحية إعادة مزامنة الشيت متاحة للدخول الوطني فقط.' });
      return;
    }

    const reset = Boolean(req.body?.reset);
    if (!reset) {
      const s = readSettings();
      writeSettings({ ...s, lastSheetMtimeMs: 0 });
    }
    const result = syncWithAttachedSheet(reset);
    res.json({
      records: sortRecords(result.records),
      settings: result.settings,
      added: result.added,
    });
  });

  app.post('/api/uploads/baridimob', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const rawBase64 = typeof req.body?.base64Data === 'string' ? req.body.base64Data.trim() : '';
    if (!rawBase64) {
      res.status(400).json({ error: 'لم يتم إرسال صورة الوصل.' });
      return;
    }

    const cleanedBase64 = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    let buffer: Buffer;
    try {
      buffer = Buffer.from(cleanedBase64, 'base64');
    } catch {
      res.status(400).json({ error: 'صيغة الصورة غير صالحة.' });
      return;
    }

    const MAX_BYTES = 5 * 1024 * 1024;
    if (buffer.length === 0 || buffer.length > MAX_BYTES) {
      res.status(400).json({ error: 'حجم صورة الوصل يجب أن يكون أقل من 5 ميغابايت.' });
      return;
    }

    const detected = detectImageFormat(buffer);
    if (!detected) {
      res.status(400).json({ error: 'يُسمح فقط برفع صور بصيغة PNG أو JPG أو WebP.' });
      return;
    }

    ensureUploadsDir();
    const safeFilename = `bm_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${detected.ext}`;
    const resolvedPath = path.resolve(UPLOADS_DIR, safeFilename);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'اسم ملف غير صالح.' });
      return;
    }

    fs.writeFileSync(resolvedPath, buffer);
    pendingUploadOwners.set(safeFilename, user.username);
    res.status(201).json({ imageUrl: `/api/uploads/baridimob/${safeFilename}` });
  });

  app.get('/api/uploads/baridimob/:filename', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const filename = trimStr(req.params.filename, 120);
    if (!/^[a-zA-Z0-9_-]+\.(png|jpe?g|webp)$/.test(filename)) {
      res.status(400).json({ error: 'اسم الملف غير صالح.' });
      return;
    }

    const resolvedPath = path.resolve(UPLOADS_DIR, filename);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'صورة الوصل غير موجودة.' });
      return;
    }

    const imageUrl = `/api/uploads/baridimob/${filename}`;
    if (user.role !== 'national') {
      const uploadedByMe = pendingUploadOwners.get(filename) === user.username;
      const ownedInRecords =
        uploadedByMe ||
        readRecordsFromDisk().some(
          (r) => r.coordinator.trim() === user.username && r.baridimobReceiptImage === imageUrl
        );
      if (!ownedInRecords) {
        res.status(403).json({ error: 'غير مصرح لك بالاطلاع على وصل جهة أخرى.' });
        return;
      }
    }

    const ext = path.extname(filename).toLowerCase();
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(resolvedPath);
  });

  app.put('/api/settings', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    if (user.role !== 'national') {
      res.status(403).json({ error: 'تعديل الإعدادات العامة متاح للدخول الوطني فقط.' });
      return;
    }

    const current = readSettings();
    const nextSettings: AppSettings = {
      ...current,
      cardUnitPrice: clampNum(req.body?.cardUnitPrice, 100000) || 100,
      seasonYear: trimStr(req.body?.seasonYear, 20) || '2026',
      serialPrefix: trimStr(req.body?.serialPrefix, 30),
    };
    writeSettings(nextSettings);
    res.json({ settings: nextSettings });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
