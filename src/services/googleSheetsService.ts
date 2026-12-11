import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { WILAYA_NAME_ALIASES } from '../data/embeddedSheet';
import { DEFAULT_CARD_PRICE, WilayaRecord } from '../types';
import { ImportedWilayaRow, getEffectiveCardsCount, parseWilayasCsv } from '../utils/cardUtils';

export const DEFAULT_SPREADSHEET_ID = '1pelaXgMcMGWK5RAK9PE-Afg3muM-uEZGH1x5FavwLLA';
export const PREFERRED_SHEET_NAME = 'متابعة بيانات بطاقات الانخراط';
export const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function initGoogleAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('تعذر الحصول على تصريح الوصول إلى Google Sheets.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function googleSignOut(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return DEFAULT_SPREADSHEET_ID;
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  return trimmed;
}

function normalizeWilayaKey(name: string): string {
  const trimmed = (name || '').replace(/\s+/g, ' ').trim();
  return WILAYA_NAME_ALIASES[trimmed] || trimmed;
}

function escapeSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

async function sheetsApiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getGoogleAccessToken();
  if (!token) {
    throw new Error('AUTH_REQUIRED');
  }

  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...((options.headers as Record<string, string>) || {}),
    },
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('AUTH_REQUIRED');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMsg = data?.error?.message || `خطأ في Google Sheets (${res.status})`;
    if (res.status === 403) {
      throw new Error(
        'لا يملك حساب Google صلاحية التعديل على هذا الجدول. تأكد من فتح صلاحية التعديل (Editor) للحساب أو استخدم حساب المالك.'
      );
    }
    throw new Error(apiMsg);
  }
  return data as T;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  sheets: Array<{ sheetId: number; title: string }>;
}

export async function fetchSpreadsheetMetadata(
  spreadsheetIdOrUrl: string
): Promise<SpreadsheetMetadata> {
  const spreadsheetId = extractSpreadsheetId(spreadsheetIdOrUrl);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=properties.title,sheets(properties(sheetId,title))`;

  const data = await sheetsApiFetch<{
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(url);

  const sheets = (data.sheets || [])
    .map((s) => ({
      sheetId: Number(s.properties?.sheetId || 0),
      title: String(s.properties?.title || ''),
    }))
    .filter((s) => s.title.length > 0);

  return {
    spreadsheetId,
    title: String(data.properties?.title || 'جدول البيانات'),
    sheets,
  };
}

export interface SheetRowUpdatePlan {
  rowNumber: number;
  wilaya: string;
  coordinator: string;
  paymentStatus: string;
  cardsAmount: number;
  values: string[];
}

export interface SheetRowAppendPlan {
  wilaya: string;
  coordinator: string;
  paymentStatus: string;
  cardsAmount: number;
  values: string[];
}

export interface GoogleSheetSavePlan {
  spreadsheetId: string;
  sheetTitle: string;
  updates: SheetRowUpdatePlan[];
  appends: SheetRowAppendPlan[];
  unchangedCount: number;
}

function recordToSheetRow(
  r: WilayaRecord,
  existingRow: string[] = []
): string[] {
  const cardsCount = getEffectiveCardsCount(r);
  const cardsAmount =
    r.cardsAmount > 0 ? r.cardsAmount : cardsCount * (r.cardUnitPrice || DEFAULT_CARD_PRICE);
  const paidDate = r.paymentDate || r.baridimobReceiptDate || existingRow[10] || '';
  const paidReceipt = r.paymentReceiptNo || r.baridimobReceiptNo || existingRow[11] || '';
  const localBaridimobFullUrl =
    r.baridimobReceiptImage && r.baridimobReceiptImage.startsWith('/')
      ? `${window.location.origin}${r.baridimobReceiptImage}`
      : r.baridimobReceiptImage || '';
  const paidLink = r.paymentReceiptLink || localBaridimobFullUrl || existingRow[12] || '';

  const status =
    r.paymentStatus === 'غير مسدد' &&
    !r.fullName &&
    !r.advanceAmount &&
    !(existingRow[9] || '').trim()
      ? ''
      : r.paymentStatus || 'غير مسدد';

  return [
    r.coordinator || existingRow[0] || '',
    r.wilaya || existingRow[1] || '',
    r.fullName || existingRow[2] || '',
    r.advanceAmount > 0 ? String(r.advanceAmount) : existingRow[3] || '',
    r.receiptDate || existingRow[4] || '',
    r.receiptNumber || existingRow[5] || '',
    r.receiptLink || existingRow[6] || '',
    r.phone || existingRow[7] || '',
    cardsAmount > 0 ? String(cardsAmount) : existingRow[8] || '',
    status,
    paidDate,
    paidReceipt,
    paidLink,
  ];
}

export async function previewSaveToGoogleSheet(
  spreadsheetIdOrUrl: string,
  sheetTitle: string,
  records: WilayaRecord[]
): Promise<GoogleSheetSavePlan> {
  const spreadsheetId = extractSpreadsheetId(spreadsheetIdOrUrl);
  const range = `${escapeSheetTitle(sheetTitle)}!A1:M250`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}`;

  const data = await sheetsApiFetch<{ values?: string[][] }>(url);
  const rows = data.values || [];

  const rowMapByWilaya = new Map<string, { rowNumber: number; rowValues: string[] }>();
  for (let i = 1; i < rows.length; i++) {
    const rowVals = rows[i] || [];
    const wilayaCell = normalizeWilayaKey(String(rowVals[1] || ''));
    if (wilayaCell && !rowMapByWilaya.has(wilayaCell)) {
      rowMapByWilaya.set(wilayaCell, { rowNumber: i + 1, rowValues: rowVals.map((v) => String(v ?? '')) });
    }
  }

  const eligibleRecords = records.filter(
    (r) =>
      r.wilayaCode !== 'STOCK' &&
      !r.wilaya.includes('المخزن') &&
      r.id !== 'receipt_97_southwest_extra'
  );

  const updates: SheetRowUpdatePlan[] = [];
  const appends: SheetRowAppendPlan[] = [];
  let unchangedCount = 0;

  for (const r of eligibleRecords) {
    const key = normalizeWilayaKey(r.wilaya);
    if (!key) continue;
    const match = rowMapByWilaya.get(key);
    const cardsAmount =
      r.cardsAmount > 0
        ? r.cardsAmount
        : getEffectiveCardsCount(r) * (r.cardUnitPrice || DEFAULT_CARD_PRICE);

    if (match) {
      const nextValues = recordToSheetRow(r, match.rowValues);
      const isDifferent = nextValues.some(
        (val, idx) => val.trim() !== String(match.rowValues[idx] ?? '').trim()
      );
      if (isDifferent) {
        updates.push({
          rowNumber: match.rowNumber,
          wilaya: r.wilaya,
          coordinator: r.coordinator,
          paymentStatus: r.paymentStatus || 'غير مسدد',
          cardsAmount,
          values: nextValues,
        });
      } else {
        unchangedCount++;
      }
    } else {
      const nextValues = recordToSheetRow(r, []);
      appends.push({
        wilaya: r.wilaya,
        coordinator: r.coordinator,
        paymentStatus: r.paymentStatus || 'غير مسدد',
        cardsAmount,
        values: nextValues,
      });
    }
  }

  return {
    spreadsheetId,
    sheetTitle,
    updates,
    appends,
    unchangedCount,
  };
}

export async function executeSaveToGoogleSheet(
  plan: GoogleSheetSavePlan
): Promise<{ updatedRows: number; appendedRows: number }> {
  let updatedRows = 0;
  let appendedRows = 0;
  const escapedTab = escapeSheetTitle(plan.sheetTitle);

  if (plan.updates.length > 0) {
    const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      plan.spreadsheetId
    )}/values:batchUpdate`;

    const data = plan.updates.map((u) => ({
      range: `${escapedTab}!A${u.rowNumber}:M${u.rowNumber}`,
      majorDimension: 'ROWS',
      values: [u.values],
    }));

    const res = await sheetsApiFetch<{ totalUpdatedRows?: number }>(batchUrl, {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data,
      }),
    });
    updatedRows = res.totalUpdatedRows ?? plan.updates.length;
  }

  if (plan.appends.length > 0) {
    const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      plan.spreadsheetId
    )}/values/${encodeURIComponent(`${escapedTab}!A:M`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

    await sheetsApiFetch(appendUrl, {
      method: 'POST',
      body: JSON.stringify({
        values: plan.appends.map((a) => a.values),
      }),
    });
    appendedRows = plan.appends.length;
  }

  return { updatedRows, appendedRows };
}

export async function pullRecordsFromGoogleSheet(
  spreadsheetIdOrUrl: string,
  sheetTitle: string,
  defaultUnitPrice = DEFAULT_CARD_PRICE
): Promise<ImportedWilayaRow[]> {
  const spreadsheetId = extractSpreadsheetId(spreadsheetIdOrUrl);
  const range = `${escapeSheetTitle(sheetTitle)}!A1:M250`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}`;

  const data = await sheetsApiFetch<{ values?: string[][] }>(url);
  const rows = data.values || [];
  if (rows.length < 2) return [];

  const csvText = rows
    .map((row) =>
      row
        .map((cell) => {
          const s = String(cell ?? '');
          return s.includes(',') || s.includes('"') || s.includes('\n')
            ? `"${s.replace(/"/g, '""')}"`
            : s;
        })
        .join(',')
    )
    .join('\n');

  return parseWilayasCsv(csvText, defaultUnitPrice);
}
