import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  FileSpreadsheet,
  LogOut,
  RefreshCw,
  Save,
  X,
} from 'lucide-react';
import {
  DEFAULT_SPREADSHEET_ID,
  GoogleSheetSavePlan,
  PREFERRED_SHEET_NAME,
  SpreadsheetMetadata,
  executeSaveToGoogleSheet,
  extractSpreadsheetId,
  fetchSpreadsheetMetadata,
  getGoogleAccessToken,
  googleSignIn,
  googleSignOut,
  initGoogleAuth,
  previewSaveToGoogleSheet,
  pullRecordsFromGoogleSheet,
} from '../services/googleSheetsService';
import { saveToAttachedSheetNow } from '../services/wilayaService';
import { WilayaRecord } from '../types';
import { ImportedWilayaRow, formatDzd } from '../utils/cardUtils';

interface GoogleSheetsModalProps {
  isOpen: boolean;
  isNational: boolean;
  authToken: string;
  records: WilayaRecord[];
  cardUnitPrice: number;
  onClose: () => void;
  onImportFromSheet: (rows: ImportedWilayaRow[]) => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export const GoogleSheetsModal: React.FC<GoogleSheetsModalProps> = ({
  isOpen,
  isNational,
  authToken,
  records,
  cardUnitPrice,
  onClose,
  onImportFromSheet,
  onNotify,
}) => {
  const [needsAuth, setNeedsAuth] = useState(true);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [spreadsheetInput, setSpreadsheetInput] = useState(DEFAULT_SPREADSHEET_ID);
  const [metadata, setMetadata] = useState<SpreadsheetMetadata | null>(null);
  const [selectedSheetTitle, setSelectedSheetTitle] = useState(PREFERRED_SHEET_NAME);
  const [loadingMeta, setLoadingMeta] = useState(false);

  const [savePlan, setSavePlan] = useState<GoogleSheetSavePlan | null>(null);
  const [previewingSave, setPreviewingSave] = useState(false);
  const [executingSave, setExecutingSave] = useState(false);
  const [pullingSheet, setPullingSheet] = useState(false);
  const [savingLocal, setSavingLocal] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const unsub = initGoogleAuth(
      (u) => {
        setGoogleUser(u);
        setNeedsAuth(false);
      },
      () => {
        setGoogleUser(null);
        setNeedsAuth(true);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setSavePlan(null);
    const hasToken = Boolean(getGoogleAccessToken());
    setNeedsAuth(!hasToken);
  }, [isOpen]);

  const loadMetadata = async (idOrUrl = spreadsheetInput) => {
    setErrorMsg('');
    setLoadingMeta(true);
    setSavePlan(null);
    try {
      const meta = await fetchSpreadsheetMetadata(idOrUrl);
      setMetadata(meta);
      const preferred =
        meta.sheets.find((s) => s.title === PREFERRED_SHEET_NAME)?.title ||
        meta.sheets[0]?.title ||
        '';
      if (preferred) {
        setSelectedSheetTitle(preferred);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر الاتصال بجدول Google Sheets.';
      if (msg === 'AUTH_REQUIRED') {
        setNeedsAuth(true);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoadingMeta(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setSigningIn(true);
    try {
      const res = await googleSignIn();
      setGoogleUser(res.user);
      setNeedsAuth(false);
      if (isNational) {
        await loadMetadata(spreadsheetInput);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تسجيل الدخول عبر Google.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await googleSignOut();
    setGoogleUser(null);
    setNeedsAuth(true);
    setMetadata(null);
    setSavePlan(null);
  };

  const handlePreviewSave = async () => {
    if (!selectedSheetTitle) {
      setErrorMsg('يرجى اختيار الورقة المستهدفة أولاً.');
      return;
    }
    setErrorMsg('');
    setPreviewingSave(true);
    setSavePlan(null);
    try {
      const plan = await previewSaveToGoogleSheet(spreadsheetInput, selectedSheetTitle, records);
      setSavePlan(plan);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر فحص الجدول قبل الحفظ.';
      if (msg === 'AUTH_REQUIRED') {
        setNeedsAuth(true);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setPreviewingSave(false);
    }
  };

  const handleConfirmSaveToSheet = async () => {
    if (!savePlan) return;
    setErrorMsg('');
    setExecutingSave(true);
    try {
      const res = await executeSaveToGoogleSheet(savePlan);
      setSavePlan(null);
      onNotify(
        'success',
        `تم حفظ البيانات في الشيت بنجاح (تحديث ${res.updatedRows} صف وإضافة ${res.appendedRows} صف).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر حفظ البيانات في Google Sheets.';
      if (msg === 'AUTH_REQUIRED') {
        setNeedsAuth(true);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setExecutingSave(false);
    }
  };

  const handlePullFromSheet = async () => {
    if (!selectedSheetTitle) {
      setErrorMsg('يرجى اختيار الورقة المستهدفة أولاً.');
      return;
    }
    setErrorMsg('');
    setPullingSheet(true);
    try {
      const importedRows = await pullRecordsFromGoogleSheet(
        spreadsheetInput,
        selectedSheetTitle,
        cardUnitPrice
      );
      if (importedRows.length === 0) {
        setErrorMsg('لم يتم العثور على سجلات صالحة في هذه الورقة.');
        return;
      }
      await onImportFromSheet(importedRows);
      onNotify('success', `تم سحب ومزامنة ${importedRows.length} ولاية من Google Sheets بنجاح.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر قراءة البيانات من Google Sheets.';
      if (msg === 'AUTH_REQUIRED') {
        setNeedsAuth(true);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setPullingSheet(false);
    }
  };

  const handleSaveLocalAttachedSheet = async () => {
    setErrorMsg('');
    setSavingLocal(true);
    try {
      const res = await saveToAttachedSheetNow(authToken);
      onNotify('success', `تم حفظ ${res.savedCount} سجل في ملف الشيت المحلي المرفق بنجاح.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ ملف الشيت المحلي.');
    } finally {
      setSavingLocal(false);
    }
  };

  if (!isOpen) return null;

  const activeSpreadsheetId = extractSpreadsheetId(spreadsheetInput);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto no-print"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden shadow-xl my-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">
                {isNational ? 'حفظ ومزامنة البيانات في الشيت' : 'حفظ البيانات في ملف الشيت'}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 truncate">
                {isNational
                  ? 'الحفظ المباشر في Google Sheets وملف الشيت المرفق'
                  : 'الحفظ الفوري والمباشر لتعديلات ولاياتك في الشيت المرفق'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Local CSV Sheet Persistence Section */}
          <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                حفظ تلقائي في ملف الشيت المحلي المرفق (CSV)
              </div>
              <p className="text-[11px] text-emerald-800 mt-1">
                يتم حفظ كل تعديل تلقائياً داخل ملف الشيت المرفق بالتطبيق، ويمكنك تأكيد الحفظ الفوري من هنا.
              </p>
            </div>
            <button
              type="button"
              disabled={savingLocal}
              onClick={handleSaveLocalAttachedSheet}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold rounded-lg disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {savingLocal ? 'جاري الحفظ...' : 'حفظ في الملف المرفق'}
            </button>
          </div>

          {/* Google Sheets Cloud Sync Section (National Only) */}
          {isNational ? (
            <div className="border border-slate-200 rounded-xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">ربط وحفظ البيانات في Google Sheets</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    مزامنة السجلات الظاهرة في نطاقك ({records.length} سجل) مباشرة مع جدول Google Sheets.
                  </p>
                </div>
              {isNational && (
                <a
                  href={`https://docs.google.com/spreadsheets/d/${encodeURIComponent(activeSpreadsheetId)}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap"
                >
                  فتح الشيت
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {needsAuth ? (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-xs text-slate-600 leading-relaxed">
                  لتحديث جدول Google Sheets مباشرة، يرجى تسجيل الدخول بحساب Google المخول بتعديل الشيت.
                </div>
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={handleGoogleLogin}
                  className="inline-flex items-center gap-2.5 px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-md shadow-xs disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  <span>{signingIn ? 'جاري الربط...' : 'Sign in with Google'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <span className="text-slate-500">حساب Google المتصل: </span>
                    <span className="font-semibold text-slate-900 font-mono" dir="ltr">
                      {googleUser?.email || 'متصل'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleGoogleLogout}
                    className="inline-flex items-center gap-1 text-red-700 hover:underline whitespace-nowrap shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    فصل الحساب
                  </button>
                </div>

                {isNational && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-8">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          رابط أو معرف جدول البيانات (Spreadsheet ID)
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={spreadsheetInput}
                          onChange={(e) => {
                            setSpreadsheetInput(e.target.value);
                            setSavePlan(null);
                          }}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-left focus:outline-none focus:border-emerald-700"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <button
                          type="button"
                          disabled={loadingMeta}
                          onClick={() => loadMetadata()}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg disabled:opacity-60 transition-colors"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${loadingMeta ? 'animate-spin' : ''}`} />
                          {loadingMeta ? 'جاري الفحص...' : 'فحص أوراق الجدول'}
                        </button>
                      </div>
                    </div>

                    {metadata && (
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2 text-xs">
                        <div className="font-semibold text-slate-800">
                          ملف الشيت: <span className="text-emerald-800">{metadata.title}</span>
                        </div>
                        <div>
                          <label className="block text-slate-600 mb-1">اختر الورقة المستهدفة:</label>
                          <select
                            value={selectedSheetTitle}
                            onChange={(e) => {
                              setSelectedSheetTitle(e.target.value);
                              setSavePlan(null);
                            }}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-700"
                          >
                            {metadata.sheets.map((s) => (
                              <option key={s.sheetId} value={s.title}>
                                {s.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={previewingSave || pullingSheet || executingSave}
                    onClick={handlePreviewSave}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold rounded-lg disabled:opacity-60 transition-colors"
                  >
                    <CloudUpload className="w-4 h-4" />
                    {previewingSave ? 'جاري تحضير المعاينة...' : 'معاينة وحفظ البيانات في الشيت'}
                  </button>

                  {isNational && (
                    <button
                      type="button"
                      disabled={pullingSheet || previewingSave || executingSave}
                      onClick={handlePullFromSheet}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg disabled:opacity-60 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {pullingSheet ? 'جاري الجلب...' : 'جلب التحديثات من الشيت'}
                    </button>
                  )}
                </div>

                {/* Mandatory Confirmation Dialog Before Mutating Google Sheets */}
                {savePlan && (
                  <div className="border border-amber-300 bg-amber-50 rounded-xl p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                      <div className="text-xs text-amber-950 space-y-1">
                        <div className="font-bold">تأكيد تعديل بيانات Google Sheets ({savePlan.sheetTitle})</div>
                        <p className="leading-relaxed">
                          هل أنت متأكد من حفظ التغييرات التالية في الشيت؟ سيتم تحديث{' '}
                          <strong className="font-mono">{savePlan.updates.length}</strong> صف موجود وإضافة{' '}
                          <strong className="font-mono">{savePlan.appends.length}</strong> صف جديد (دون مساس بـ{' '}
                          <span className="font-mono">{savePlan.unchangedCount}</span> صف متطابق).
                        </p>
                      </div>
                    </div>

                    {(savePlan.updates.length > 0 || savePlan.appends.length > 0) ? (
                      <>
                        <div className="max-h-44 overflow-y-auto bg-white border border-amber-200 rounded-lg divide-y divide-slate-100 text-xs">
                          {savePlan.updates.map((u) => (
                            <div key={`${u.rowNumber}-${u.wilaya}`} className="px-3 py-2 flex items-center justify-between gap-2">
                              <div>
                                <span className="font-semibold text-slate-900">{u.wilaya}</span>
                                <span className="text-slate-500 mr-2 font-mono text-[11px]">صف {u.rowNumber}</span>
                              </div>
                              <div className="text-[11px] text-slate-600 tabular-nums">
                                {u.paymentStatus} · {formatDzd(u.cardsAmount)}
                              </div>
                            </div>
                          ))}
                          {savePlan.appends.map((a, idx) => (
                            <div key={`new-${idx}-${a.wilaya}`} className="px-3 py-2 flex items-center justify-between gap-2 bg-emerald-50/40">
                              <div>
                                <span className="font-semibold text-emerald-900">{a.wilaya}</span>
                                <span className="text-emerald-700 mr-2 text-[11px]">صف جديد</span>
                              </div>
                              <div className="text-[11px] text-slate-600 tabular-nums">
                                {a.paymentStatus} · {formatDzd(a.cardsAmount)}
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            disabled={executingSave}
                            onClick={() => setSavePlan(null)}
                            className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
                          >
                            إلغاء
                          </button>
                          <button
                            type="button"
                            disabled={executingSave}
                            onClick={handleConfirmSaveToSheet}
                            className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold rounded-lg disabled:opacity-60 transition-colors"
                          >
                            {executingSave ? 'جاري الحفظ في الشيت...' : 'تأكيد الحفظ في الشيت'}
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-emerald-800 bg-white border border-emerald-200 rounded-lg px-3 py-2">
                        جميع البيانات في نطاقك متطابقة بالفعل مع محتوى الشيت ولا توجد تعديلات معلقة.
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            </div>
          ) : (
            <div className="border border-slate-200 bg-slate-50 rounded-xl p-4 text-xs text-slate-600 leading-relaxed">
              تُحفظ جميع تعديلاتك في نطاقك ({records.length} ولاية) تلقائياً في قاعدة البيانات وملف الشيت المرفق وتظهر مباشرة لدى الأمانة الوطنية (وطني). الوصول إلى جدول Google Sheets الوطني متاح لحساب الأمانة الوطنية فقط.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
