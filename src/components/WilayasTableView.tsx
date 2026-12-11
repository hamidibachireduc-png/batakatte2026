import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CloudUpload,
  CreditCard,
  Download,
  ExternalLink,
  FileImage,
  FileSpreadsheet,
  Plus,
  Printer,
  Search,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { DEFAULT_CARD_PRICE, WilayaRecord } from '../types';
import {
  exportWilayasToCsv,
  exportWilayasToExcel,
  formatDzd,
  formatNumber,
  formatSerial,
  getDeadlineInfo,
  getEffectiveCardsCount,
  getExpectedValueDzd,
  getRecordRanges,
  getRemainingDueDzd,
  getTotalPaidDzd,
} from '../utils/cardUtils';
import { AuthorizedReceiptImage } from './AuthorizedReceiptImage';

interface WilayasTableViewProps {
  records: WilayaRecord[];
  authToken: string;
  cardUnitPrice: number;
  isLoading: boolean;
  onAddNew: () => void;
  onEditRecord: (record: WilayaRecord) => void;
  onImportSpreadsheetFile: (file: File) => void;
  onSyncSheet?: () => void;
  onOpenSaveToSheet?: () => void;
  isImporting: boolean;
}

type StatusFilter = 'all' | 'مسدد' | 'غير مسدد' | 'جزئي';
type SerialFilter = 'all' | 'numbered' | 'unnumbered';

export const WilayasTableView: React.FC<WilayasTableViewProps> = ({
  records,
  authToken,
  cardUnitPrice,
  isLoading,
  onAddNew,
  onEditRecord,
  onImportSpreadsheetFile,
  onSyncSheet,
  onOpenSaveToSheet,
  isImporting,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [coordinatorFilter, setCoordinatorFilter] = useState<string>('all');
  const [serialFilter, setSerialFilter] = useState<SerialFilter>('all');
  const [exportingExcel, setExportingExcel] = useState(false);
  const [previewBaridimob, setPreviewBaridimob] = useState<WilayaRecord | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const coordinators = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      if (r.coordinator.trim()) set.add(r.coordinator.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = parseInt(q.replace(/\D/g, ''), 10) || 0;

    return records.filter((r) => {
      if (statusFilter !== 'all') {
        const st = r.paymentStatus || 'غير مسدد';
        if (st !== statusFilter) return false;
      }

      if (coordinatorFilter !== 'all' && r.coordinator.trim() !== coordinatorFilter) {
        return false;
      }

      const ranges = getRecordRanges(r);
      const hasSerial = ranges.length > 0;
      if (serialFilter === 'numbered' && !hasSerial) return false;
      if (serialFilter === 'unnumbered' && hasSerial) return false;

      if (!q) return true;

      const textMatch =
        r.wilaya.toLowerCase().includes(q) ||
        r.wilayaCode.toLowerCase().includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        r.coordinator.toLowerCase().includes(q) ||
        (r.region || '').toLowerCase().includes(q) ||
        r.receiptNumber.toLowerCase().includes(q) ||
        (r.deliveryReceiptNo || '').toLowerCase().includes(q) ||
        (r.baridimobReceiptNo || '').toLowerCase().includes(q) ||
        (r.paymentMethod === 'baridimob' ? 'بريدي موب baridimob' : '').includes(q) ||
        r.paymentReceiptNo.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q);

      const serialMatch =
        qDigits > 0 &&
        hasSerial &&
        ranges.some((b) => qDigits >= b.serialStart && qDigits <= b.serialEnd);

      return textMatch || serialMatch;
    });
  }, [records, searchQuery, statusFilter, coordinatorFilter, serialFilter]);

  const filteredSummary = useMemo(() => {
    let advance = 0;
    let totalPaid = 0;
    let cards = 0;
    let remaining = 0;
    for (const r of filteredRecords) {
      advance += r.advanceAmount || 0;
      totalPaid += getTotalPaidDzd(r);
      cards += getEffectiveCardsCount(r);
      remaining += getRemainingDueDzd(r);
    }
    return { advance, totalPaid, cards, remaining };
  }, [filteredRecords]);

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const blob = await exportWilayasToExcel(filteredRecords);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `سجل-بطاقات-الانخراط-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } finally {
      setExportingExcel(false);
    }
  };

  const handleExportCsv = () => {
    const csv = exportWilayasToCsv(filteredRecords);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `سجل-بطاقات-الانخراط-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportSpreadsheetFile(file);
      e.target.value = '';
    }
  };

  const isSafeHttpUrl = (url: string) => /^https?:\/\//i.test((url || '').trim());

  if (isLoading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        {[...Array(8)].map((_, i) => (
          <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالولاية، المسؤول، المنسق، رقم الإيصال أو رقم بطاقة..."
              className="w-full pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isImporting}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              {isImporting ? 'جاري الاسترداد...' : 'استيراد / استرداد إكسل'}
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredRecords.length === 0 || exportingExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold rounded-lg hover:bg-emerald-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {exportingExcel ? 'جاري التحميل...' : 'تحميل Excel'}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredRecords.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            {onOpenSaveToSheet && (
              <button
                type="button"
                onClick={onOpenSaveToSheet}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-800/10 border border-emerald-300 text-emerald-900 text-xs font-semibold rounded-lg hover:bg-emerald-800/15 transition-colors whitespace-nowrap shrink-0"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                حفظ في الشيت
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              طباعة
            </button>
            <button
              type="button"
              onClick={onAddNew}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-800 text-white text-xs font-medium rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              إضافة ولاية
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'مسدد', label: 'مسدد' },
                  { id: 'غير مسدد', label: 'غير مسدد' },
                  { id: 'جزئي', label: 'جزئي' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {coordinators.length > 1 && (
              <select
                value={coordinatorFilter}
                onChange={(e) => setCoordinatorFilter(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-emerald-700"
              >
                <option value="all">جميع المنسقين</option>
                {coordinators.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}

            <select
              value={serialFilter}
              onChange={(e) => setSerialFilter(e.target.value as SerialFilter)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-emerald-700"
            >
              <option value="all">كل حالات الترقيم</option>
              <option value="numbered">مرقمة فقط</option>
              <option value="unnumbered">بدون ترقيم</option>
            </select>
          </div>

          <div className="text-xs text-slate-500 tabular-nums">
            <span>النتائج: {filteredRecords.length}</span>
            <span className="mx-2 text-slate-300">·</span>
            <span>المدفوع: {formatDzd(filteredSummary.totalPaid)}</span>
            <span className="mx-2 text-slate-300">·</span>
            <span>المتبقي: {formatDzd(filteredSummary.remaining)}</span>
            <span className="mx-2 text-slate-300">·</span>
            <span>البطاقات: {formatNumber(filteredSummary.cards)}</span>
          </div>
        </div>
      </div>

      {/* Data Table */}
      {records.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <FileSpreadsheet className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-900 mb-1">لا توجد سجلات ولايات بعد</h3>
          <p className="text-xs text-slate-500 mb-5">
            قم باسترداد ملف Excel أو إضافة ولاية يدوياً للبدء بمتابعة البطاقات.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {onSyncSheet && (
              <button
                type="button"
                disabled={isImporting}
                onClick={onSyncSheet}
                className="px-4 py-2 bg-emerald-800 text-white text-xs font-medium rounded-lg hover:bg-emerald-900 whitespace-nowrap"
              >
                {isImporting ? 'جاري المزامنة...' : 'مزامنة الشيت المرفق'}
              </button>
            )}
            <button
              type="button"
              onClick={onAddNew}
              className="px-4 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              إضافة ولاية جديدة
            </button>
          </div>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-700 mb-2">لا توجد نتائج مطابقة لمعايير البحث</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
              setCoordinatorFilter('all');
              setSerialFilter('all');
            }}
            className="text-xs font-medium text-emerald-800 hover:underline"
          >
            إعادة ضبط الفلاتر
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">الولاية</th>
                  <th className="py-3 px-4 whitespace-nowrap">المسؤول</th>
                  <th className="py-3 px-4 whitespace-nowrap">المنسق</th>
                  <th className="py-3 px-4 whitespace-nowrap">الترقيم والعدد</th>
                  <th className="py-3 px-4 whitespace-nowrap">القيمة والتقاسم ({cardUnitPrice || DEFAULT_CARD_PRICE} دج)</th>
                  <th className="py-3 px-4 whitespace-nowrap">التسبيقة والمدفوع</th>
                  <th className="py-3 px-4 whitespace-nowrap">الاستلام والأجل (45 يوم)</th>
                  <th className="py-3 px-4 whitespace-nowrap">حالة الدفع</th>
                  <th className="py-3 px-4 whitespace-nowrap no-print">الإيصالات</th>
                  <th className="py-3 px-4 text-left whitespace-nowrap no-print">تعديل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredRecords.map((r) => {
                  const cards = getEffectiveCardsCount(r);
                  const expectedVal = getExpectedValueDzd(r);
                  const remainingDue = getRemainingDueDzd(r);
                  const totalPaid = getTotalPaidDzd(r);
                  const ranges = getRecordRanges(r);
                  const deadlineInfo = getDeadlineInfo(r);

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          <span className="font-mono text-xs text-slate-400 ml-2 tabular-nums">
                            {r.wilayaCode || '—'}
                          </span>
                          {r.wilaya}
                        </div>
                        {r.notes && (
                          <div className="text-[11px] text-slate-400 truncate max-w-[160px]">{r.notes}</div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="text-slate-800 font-medium">{r.fullName || '—'}</div>
                        {r.phone && (
                          <div className="text-xs text-slate-500 font-mono tabular-nums" dir="ltr">
                            {r.phone}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <div>{r.coordinator || '—'}</div>
                        {r.region && <div className="text-[11px] text-slate-400">{r.region}</div>}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {ranges.length > 0 ? (
                          <div>
                            <div className="space-y-0.5 font-mono text-xs text-slate-800 tabular-nums" dir="ltr">
                              {ranges.map((b, i) => (
                                <div key={i}>
                                  {formatSerial(b.serialStart, r.serialPrefix)} → {formatSerial(b.serialEnd, r.serialPrefix)}
                                </div>
                              ))}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                              {formatNumber(cards)} بطاقة {ranges.length > 1 ? `(${ranges.length} دفعات)` : ''}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">غير مرقم</span>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {formatDzd(expectedVal)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {r.settlementMode === 'full' ? 'كامل 100%' : 'نصف 50% وطنية'}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {formatDzd(totalPaid)}
                        </div>
                        <div className="text-[11px] tabular-nums">
                          {cards > 0 && remainingDue > 0 ? (
                            <span className="text-amber-700 font-medium">متبقي {formatDzd(remainingDue)}</span>
                          ) : r.advanceAmount > 0 ? (
                            <span className="text-slate-500">تسبيقة</span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {r.cardsReceivedDate || r.paymentDeadlineDate ? (
                          <div>
                            <div className="font-mono text-xs text-slate-700 tabular-nums">
                              {r.paymentDeadlineDate || '—'}
                            </div>
                            <div
                              className={`text-[11px] font-medium ${
                                deadlineInfo.state === 'overdue'
                                  ? 'text-red-700'
                                  : deadlineInfo.state === 'due_soon'
                                    ? 'text-amber-700'
                                    : deadlineInfo.state === 'settled'
                                      ? 'text-emerald-700'
                                      : 'text-slate-500'
                              }`}
                            >
                              {deadlineInfo.label}
                            </div>
                            {r.deliveryReceiptNo && (
                              <div className="text-[10px] text-slate-400 font-mono truncate max-w-[140px]">
                                {r.deliveryReceiptNo}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {r.paymentStatus === 'مسدد' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            مسدد
                          </span>
                        ) : r.paymentStatus === 'جزئي' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                            <Clock className="w-3.5 h-3.5" />
                            جزئي
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                            <XCircle className="w-3.5 h-3.5" />
                            غير مسدد
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap no-print">
                        <div className="space-y-1 text-xs">
                          <div className="flex items-center gap-2">
                            {isSafeHttpUrl(r.receiptLink) ? (
                              <a
                                href={r.receiptLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-emerald-800 hover:underline"
                              >
                                التسبيق
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : null}
                            {isSafeHttpUrl(r.paymentReceiptLink) ? (
                              <a
                                href={r.paymentReceiptLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-slate-700 hover:underline"
                              >
                                الدفع
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : null}
                            {(r.paymentMethod === 'baridimob' ||
                              r.baridimobReceiptImage ||
                              r.baridimobReceiptNo) && (
                              <button
                                type="button"
                                onClick={() => setPreviewBaridimob(r)}
                                className="inline-flex items-center gap-1 text-sky-800 font-semibold hover:underline"
                              >
                                {r.baridimobReceiptImage ? (
                                  <FileImage className="w-3 h-3" />
                                ) : (
                                  <CreditCard className="w-3 h-3" />
                                )}
                                بريدي موب
                              </button>
                            )}
                            {!isSafeHttpUrl(r.receiptLink) &&
                              !isSafeHttpUrl(r.paymentReceiptLink) &&
                              r.paymentMethod !== 'baridimob' &&
                              !r.baridimobReceiptImage &&
                              !r.baridimobReceiptNo && (
                                <span className="text-slate-400">—</span>
                              )}
                          </div>
                          {(r.baridimobReceiptNo || r.baridimobReceiptDate) && (
                            <div className="text-[10px] text-slate-500 font-mono tabular-nums" dir="ltr">
                              {r.baridimobReceiptNo || '—'}
                              {r.baridimobReceiptDate ? ` · ${r.baridimobReceiptDate}` : ''}
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-left whitespace-nowrap no-print">
                        <button
                          type="button"
                          onClick={() => onEditRecord(r)}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors whitespace-nowrap"
                        >
                          تعديل
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {previewBaridimob && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4 overflow-y-auto no-print"
          onClick={() => setPreviewBaridimob(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl w-full max-w-xl overflow-hidden shadow-xl my-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-sm font-bold truncate">
                  وصل الدفع عبر بريدي موب — {previewBaridimob.wilaya}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {previewBaridimob.fullName || 'الأمانة الولائية'} · المنسق: {previewBaridimob.coordinator || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewBaridimob(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
                aria-label="إغلاق المعاينة"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 bg-slate-50 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3 bg-white border border-slate-200 rounded-lg p-3.5 text-xs">
                <div>
                  <span className="block text-slate-500">رقم إيصال بريدي موب</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums" dir="ltr">
                    {previewBaridimob.baridimobReceiptNo || 'غير مسجل'}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500">تاريخ وصل بريدي موب</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {previewBaridimob.baridimobReceiptDate || 'غير مسجل'}
                  </span>
                </div>
              </div>

              {previewBaridimob.baridimobReceiptImage ? (
                <div className="bg-white border border-slate-200 rounded-lg p-2 flex justify-center">
                  <AuthorizedReceiptImage
                    src={previewBaridimob.baridimobReceiptImage}
                    token={authToken}
                    alt={`وصل بريدي موب لولاية ${previewBaridimob.wilaya}`}
                    className="max-w-full h-auto rounded"
                  />
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-xs text-slate-500">
                  لم يتم إرفاق صورة لوصل بريدي موب بعد. يمكنك إرفاقها من زر «تعديل».
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
