import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CalendarClock,
  CreditCard,
  FileImage,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { uploadBaridimobReceiptImage } from '../services/wilayaService';
import {
  DEFAULT_CARD_PRICE,
  PaymentMethod,
  PaymentStatus,
  SerialBatch,
  SettlementMode,
  WilayaRecord,
  WilayaRecordDraft,
} from '../types';
import {
  addDaysToIsoDate,
  calcCardsFromRange,
  checkRangeOverlap,
  formatDzd,
  formatNumber,
  formatSerial,
  getDeadlineInfo,
  getNextAvailableSerial,
  getRecordRanges,
} from '../utils/cardUtils';
import { AuthorizedReceiptImage } from './AuthorizedReceiptImage';

interface RecordModalProps {
  isOpen: boolean;
  authToken: string;
  editingRecord: WilayaRecord | null;
  allRecords: WilayaRecord[];
  defaultCardPrice: number;
  defaultSerialPrefix: string;
  lockedCoordinator?: string;
  onClose: () => void;
  onSave: (draft: WilayaRecordDraft, recordId?: string) => Promise<void>;
  onDelete?: (recordId: string) => Promise<void>;
}

const emptyDraft = (price: number, prefix: string): WilayaRecordDraft => ({
  wilayaCode: '',
  wilaya: '',
  coordinator: '',
  region: '',
  fullName: '',
  phone: '',
  advanceAmount: 20000,
  extraPaymentAmount: 0,
  settlementMode: 'half',
  paymentMethod: '',
  baridimobReceiptNo: '',
  baridimobReceiptDate: '',
  baridimobReceiptImage: '',
  cardsReceivedDate: '',
  paymentDeadlineDate: '',
  deliveryReceiptNo: '',
  receiptDate: '',
  receiptNumber: '',
  receiptLink: '',
  serialPrefix: prefix,
  serialStart: 0,
  serialEnd: 0,
  serialRanges: [],
  cardsCount: 0,
  cardUnitPrice: price,
  cardsAmount: 0,
  soldCardsCount: 0,
  paymentStatus: 'غير مسدد',
  paymentDate: '',
  paymentReceiptNo: '',
  paymentReceiptLink: '',
  notes: '',
});

export const RecordModal: React.FC<RecordModalProps> = ({
  isOpen,
  authToken,
  editingRecord,
  allRecords,
  defaultCardPrice,
  defaultSerialPrefix,
  lockedCoordinator,
  onClose,
  onSave,
  onDelete,
}) => {
  const [form, setForm] = useState<WilayaRecordDraft>(() =>
    emptyDraft(defaultCardPrice, defaultSerialPrefix)
  );
  const [saving, setSaving] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const receiptFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDelete(false);
    setErrorMsg('');
    setUploadingReceipt(false);
    if (editingRecord) {
      const existingRanges = getRecordRanges(editingRecord);
      const inferredMethod: PaymentMethod =
        editingRecord.paymentMethod ||
        (editingRecord.baridimobReceiptImage || editingRecord.baridimobReceiptNo ? 'baridimob' : '');
      setForm({
        wilayaCode: editingRecord.wilayaCode,
        wilaya: editingRecord.wilaya,
        coordinator: lockedCoordinator || editingRecord.coordinator,
        region: editingRecord.region || '',
        fullName: editingRecord.fullName,
        phone: editingRecord.phone,
        advanceAmount: editingRecord.advanceAmount,
        extraPaymentAmount: editingRecord.extraPaymentAmount || 0,
        settlementMode: editingRecord.settlementMode || 'half',
        paymentMethod: inferredMethod,
        baridimobReceiptNo: editingRecord.baridimobReceiptNo || '',
        baridimobReceiptDate: editingRecord.baridimobReceiptDate || '',
        baridimobReceiptImage: editingRecord.baridimobReceiptImage || '',
        cardsReceivedDate: editingRecord.cardsReceivedDate || '',
        paymentDeadlineDate: editingRecord.paymentDeadlineDate || '',
        deliveryReceiptNo: editingRecord.deliveryReceiptNo || '',
        receiptDate: editingRecord.receiptDate,
        receiptNumber: editingRecord.receiptNumber,
        receiptLink: editingRecord.receiptLink,
        serialPrefix: editingRecord.serialPrefix ?? defaultSerialPrefix,
        serialStart: existingRanges[0]?.serialStart || editingRecord.serialStart,
        serialEnd: existingRanges[0]?.serialEnd || editingRecord.serialEnd,
        serialRanges: existingRanges.length > 0 ? existingRanges : [{ serialStart: 0, serialEnd: 0, cardsCount: 0 }],
        cardsCount: editingRecord.cardsCount,
        cardUnitPrice: editingRecord.cardUnitPrice || defaultCardPrice,
        cardsAmount: editingRecord.cardsAmount,
        soldCardsCount: editingRecord.soldCardsCount || 0,
        paymentStatus: editingRecord.paymentStatus || 'غير مسدد',
        paymentDate: editingRecord.paymentDate,
        paymentReceiptNo: editingRecord.paymentReceiptNo,
        paymentReceiptLink: editingRecord.paymentReceiptLink,
        notes: editingRecord.notes || '',
      });
    } else {
      const base = emptyDraft(defaultCardPrice, defaultSerialPrefix);
      setForm({
        ...base,
        coordinator: lockedCoordinator || '',
        serialRanges: [{ serialStart: 0, serialEnd: 0, cardsCount: 0 }],
      });
    }
  }, [isOpen, editingRecord, defaultCardPrice, defaultSerialPrefix, lockedCoordinator]);

  const activeBatches = useMemo(
    () => (form.serialRanges || []).filter((b) => b.serialStart > 0 && b.serialEnd >= b.serialStart),
    [form.serialRanges]
  );

  const rangeCardsCount = useMemo(
    () =>
      activeBatches.reduce(
        (sum, b) => sum + (b.cardsCount && b.cardsCount > 0 ? b.cardsCount : calcCardsFromRange(b.serialStart, b.serialEnd)),
        0
      ),
    [activeBatches]
  );

  const effectiveCount = Math.max(rangeCardsCount, form.cardsCount || 0);
  const effectiveUnitPrice = form.cardUnitPrice > 0 ? form.cardUnitPrice : DEFAULT_CARD_PRICE;
  const totalCardsValue = effectiveCount * effectiveUnitPrice;
  const nationalShare = Math.round(totalCardsValue * 0.5);
  const wilayaShare = Math.round(totalCardsValue * 0.5);
  const targetDue = form.settlementMode === 'full' ? totalCardsValue : nationalShare;
  const totalPaid = (form.advanceAmount || 0) + (form.extraPaymentAmount || 0);
  const remainingDue = Math.max(0, targetDue - totalPaid);

  const deadlineInfo = useMemo(
    () =>
      getDeadlineInfo({
        paymentDeadlineDate: form.paymentDeadlineDate,
        paymentStatus: form.paymentStatus,
      }),
    [form.paymentDeadlineDate, form.paymentStatus]
  );

  const overlapRecord = useMemo(() => {
    for (const b of activeBatches) {
      const found = checkRangeOverlap(b.serialStart, b.serialEnd, allRecords, editingRecord?.id);
      if (found) return found;
    }
    return null;
  }, [activeBatches, allRecords, editingRecord]);

  if (!isOpen) return null;

  const updateBatches = (nextBatches: SerialBatch[]) => {
    const valid = nextBatches.filter((b) => b.serialStart > 0 && b.serialEnd >= b.serialStart);
    const total = valid.reduce(
      (s, b) => s + (b.cardsCount && b.cardsCount > 0 ? b.cardsCount : calcCardsFromRange(b.serialStart, b.serialEnd)),
      0
    );
    setForm((prev) => ({
      ...prev,
      serialRanges: nextBatches,
      serialStart: nextBatches[0]?.serialStart || 0,
      serialEnd: nextBatches[0]?.serialEnd || 0,
      cardsCount: total > 0 ? total : prev.cardsCount,
    }));
  };

  const handleSuggestRangeFromAdvance = () => {
    const suggestedCount = Math.max(1, Math.floor((form.advanceAmount || 20000) / effectiveUnitPrice));
    const nextStart = getNextAvailableSerial(allRecords);
    const nextEnd = nextStart + suggestedCount - 1;
    const newBatch: SerialBatch = {
      serialStart: nextStart,
      serialEnd: nextEnd,
      cardsCount: suggestedCount,
    };
    const currentValid = (form.serialRanges || []).filter((b) => b.serialStart > 0 && b.serialEnd >= b.serialStart);
    updateBatches([...currentValid, newBatch]);
  };

  const handleReceivedDateChange = (newDate: string) => {
    setForm((prev) => ({
      ...prev,
      cardsReceivedDate: newDate,
      paymentDeadlineDate: newDate ? addDaysToIsoDate(newDate, 45) : prev.paymentDeadlineDate,
    }));
  };

  const handleBaridimobImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setUploadingReceipt(true);
    try {
      const imageUrl = await uploadBaridimobReceiptImage(authToken, file);
      setForm((prev) => ({
        ...prev,
        paymentMethod: 'baridimob',
        baridimobReceiptImage: imageUrl,
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر رفع صورة وصل بريدي موب.');
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!form.wilaya.trim()) {
      setErrorMsg('يرجى إدخال اسم الولاية أو المقاطعة.');
      return;
    }
    const invalidBatch = (form.serialRanges || []).find(
      (b) => (b.serialEnd > 0 && b.serialEnd < b.serialStart) || (b.serialStart > 0 && b.serialEnd === 0)
    );
    if (invalidBatch) {
      setErrorMsg('في كل دفعة، يجب أن يكون رقم نهاية الترقيم أكبر من أو يساوي رقم البداية.');
      return;
    }
    if (overlapRecord) {
      setErrorMsg(
        `نطاق الترقيم يتداخل مع ولاية ${overlapRecord.wilaya}.`
      );
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          ...form,
          serialRanges: activeBatches,
          serialStart: activeBatches[0]?.serialStart || 0,
          serialEnd: activeBatches[0]?.serialEnd || 0,
          cardsCount: effectiveCount,
          cardsAmount: totalCardsValue,
        },
        editingRecord?.id
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ البيانات.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingRecord || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(editingRecord.id);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف السجل.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl my-8 overflow-hidden shadow-xl">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold">
              {editingRecord ? `تحديث بيانات: ${editingRecord.wilaya}` : 'إضافة ولاية أو مقاطعة جديدة'}
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              إدارة بيانات الأمانة الولائية، ترقيم البطاقات ({effectiveUnitPrice} دج للبطاقة)، والتقاسم 50/50
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
          {/* Section 1: Wilaya & Coordinator Info */}
          <div>
            <h4 className="text-xs font-bold text-slate-500 mb-3 pb-1.5 border-b border-slate-100">
              بيانات الولاية والمسؤول
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">الرمز</label>
                <input
                  type="text"
                  maxLength={20}
                  value={form.wilayaCode}
                  onChange={(e) => setForm({ ...form, wilayaCode: e.target.value })}
                  placeholder="01"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">الولاية / المقاطعة *</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.wilaya}
                  onChange={(e) => setForm({ ...form, wilaya: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-xs font-medium text-slate-700 mb-1">الاسم الكامل للمسؤول</label>
                <input
                  type="text"
                  maxLength={120}
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">المنسق الجهوي</label>
                <input
                  type="text"
                  maxLength={100}
                  disabled={Boolean(lockedCoordinator)}
                  value={form.coordinator}
                  onChange={(e) => setForm({ ...form, coordinator: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-emerald-700 disabled:opacity-70 disabled:bg-slate-100"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">الجهة</label>
                <input
                  type="text"
                  maxLength={80}
                  value={form.region || ''}
                  onChange={(e) => setForm({ ...form, region: e.target.value })}
                  placeholder="مثال: جهة الشرق"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">رقم الهاتف</label>
                <input
                  type="text"
                  maxLength={40}
                  dir="ltr"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="05XX XX XX XX"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono text-left focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Card Serial Numbering & 50/50 Split Pricing */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-1.5 border-b border-slate-100">
              <h4 className="text-xs font-bold text-slate-500">
                ترقيم البطاقات والتوزيع المالي (100 دج للبطاقة · 50% وطنية / 50% ولائية)
              </h4>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    updateBatches([...(form.serialRanges || []), { serialStart: 0, serialEnd: 0, cardsCount: 0 }])
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  إضافة دفعة أرقام
                </button>
                <button
                  type="button"
                  onClick={handleSuggestRangeFromAdvance}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 hover:text-emerald-950 whitespace-nowrap"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  توليد دفعة تلقائية
                </button>
              </div>
            </div>

            <div className="space-y-2.5 mb-3">
              {(form.serialRanges || [{ serialStart: 0, serialEnd: 0, cardsCount: 0 }]).map((batch, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-slate-50/70 p-2.5 rounded-lg border border-slate-200">
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      من رقم (دفعة {idx + 1})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={batch.serialStart || ''}
                      onChange={(e) => {
                        const start = Math.max(0, parseInt(e.target.value, 10) || 0);
                        const next = [...(form.serialRanges || [])];
                        const end = next[idx].serialEnd;
                        next[idx] = {
                          serialStart: start,
                          serialEnd: end,
                          cardsCount: start > 0 && end >= start ? calcCardsFromRange(start, end) : 0,
                        };
                        updateBatches(next);
                      }}
                      placeholder="0001"
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      إلى رقم (دفعة {idx + 1})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={batch.serialEnd || ''}
                      onChange={(e) => {
                        const end = Math.max(0, parseInt(e.target.value, 10) || 0);
                        const next = [...(form.serialRanges || [])];
                        const start = next[idx].serialStart;
                        next[idx] = {
                          serialStart: start,
                          serialEnd: end,
                          cardsCount: start > 0 && end >= start ? calcCardsFromRange(start, end) : 0,
                        };
                        updateBatches(next);
                      }}
                      placeholder="1000"
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">عدد الدفعة</label>
                    <input
                      type="number"
                      min={0}
                      value={batch.cardsCount || (batch.serialStart > 0 && batch.serialEnd >= batch.serialStart ? calcCardsFromRange(batch.serialStart, batch.serialEnd) : '')}
                      onChange={(e) => {
                        const cnt = Math.max(0, parseInt(e.target.value, 10) || 0);
                        const next = [...(form.serialRanges || [])];
                        next[idx] = { ...next[idx], cardsCount: cnt };
                        updateBatches(next);
                      }}
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    {(form.serialRanges || []).length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = (form.serialRanges || []).filter((_, i) => i !== idx);
                          updateBatches(next);
                        }}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                        aria-label="حذف الدفعة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6">
                <label className="block text-xs font-medium text-slate-700 mb-1">بادئة الترقيم (اختياري)</label>
                <input
                  type="text"
                  maxLength={30}
                  dir="ltr"
                  value={form.serialPrefix}
                  onChange={(e) => setForm({ ...form, serialPrefix: e.target.value })}
                  placeholder="بدون بادئة"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono text-left focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-xs font-medium text-slate-700 mb-1">ثمن البطاقة (دج)</label>
                <input
                  type="number"
                  min={0}
                  value={form.cardUnitPrice}
                  onChange={(e) =>
                    setForm({ ...form, cardUnitPrice: Math.max(0, parseInt(e.target.value, 10) || 0) })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-emerald-700"
                />
              </div>

              {rangeCardsCount === 0 && (
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">عدد البطاقات (يدوي)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.cardsCount || ''}
                    onChange={(e) =>
                      setForm({ ...form, cardsCount: Math.max(0, parseInt(e.target.value, 10) || 0) })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-emerald-700"
                  />
                </div>
              )}

              <div className={rangeCardsCount === 0 ? 'sm:col-span-4' : 'sm:col-span-5'}>
                <label className="block text-xs font-medium text-slate-700 mb-1">البطاقات الموزعة فعلياً</label>
                <input
                  type="number"
                  min={0}
                  value={form.soldCardsCount || ''}
                  onChange={(e) =>
                    setForm({ ...form, soldCardsCount: Math.max(0, parseInt(e.target.value, 10) || 0) })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div className={rangeCardsCount === 0 ? 'sm:col-span-4' : 'sm:col-span-7'}>
                <label className="block text-xs font-medium text-slate-700 mb-1">خيار التسديد للأمانة الولائية</label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'half', label: 'تسديد النصف (50% للوطنية)' },
                      { id: 'full', label: 'تسديد المبلغ الكامل (100%)' },
                    ] as Array<{ id: SettlementMode; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setForm({ ...form, settlementMode: opt.id })}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        form.settlementMode === opt.id
                          ? 'bg-white text-emerald-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-12 bg-slate-50 border border-slate-200 rounded-lg p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="block text-slate-500">إجمالي القيمة ({formatNumber(effectiveCount)} بطاقة)</span>
                  <span className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                    {formatDzd(totalCardsValue)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500">حصة الأمانة الوطنية (50%)</span>
                  <span className="font-mono font-semibold text-emerald-800 text-sm tabular-nums">
                    {formatDzd(nationalShare)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500">حصة الأمانة الولائية (50%)</span>
                  <span className="font-mono font-semibold text-slate-700 text-sm tabular-nums">
                    {formatDzd(wilayaShare)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500">
                    المتبقي ({form.settlementMode === 'full' ? 'كامل' : 'نصف'})
                  </span>
                  <span
                    className={`font-mono font-bold text-sm tabular-nums ${
                      remainingDue > 0 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {remainingDue > 0 ? formatDzd(remainingDue) : 'مسدد بالكامل'}
                  </span>
                </div>
              </div>
            </div>

            {overlapRecord && (
              <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-xs text-red-800">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  تداخل في الترقيم مع ولاية <strong>{overlapRecord.wilaya}</strong> (النطاق المحجوز:{' '}
                  {formatSerial(overlapRecord.serialStart)} — {formatSerial(overlapRecord.serialEnd)})
                </span>
              </div>
            )}
          </div>

          {/* Section 3: 45-Day Deadline & Advances */}
          <div>
            <h4 className="text-xs font-bold text-slate-500 mb-3 pb-1.5 border-b border-slate-100">
              استلام البطاقات وآجال الدفع (45 يوماً) والتسبيقة
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  تاريخ استلام الأمانة للبطاقات
                </label>
                <input
                  type="date"
                  value={form.cardsReceivedDate}
                  onChange={(e) => handleReceivedDateChange(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  تاريخ الأجل (+45 يوم للدفع)
                </label>
                <input
                  type="date"
                  value={form.paymentDeadlineDate}
                  onChange={(e) => setForm({ ...form, paymentDeadlineDate: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  رقم محضر / وصل التسليم
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={form.deliveryReceiptNo || ''}
                  onChange={(e) => setForm({ ...form, deliveryReceiptNo: e.target.value })}
                  placeholder="43 / ن و ع ت / أ و / 2026"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-3 flex items-end">
                <div className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex items-center gap-2 text-xs">
                  <CalendarClock className="w-4 h-4 text-slate-500 shrink-0" />
                  <span
                    className={`font-semibold ${
                      deadlineInfo.state === 'overdue'
                        ? 'text-red-700'
                        : deadlineInfo.state === 'due_soon'
                          ? 'text-amber-700'
                          : deadlineInfo.state === 'settled'
                            ? 'text-emerald-700'
                            : 'text-slate-600'
                    }`}
                  >
                    {deadlineInfo.label}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  التسبيقة المدفوعة فقط (دج)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.advanceAmount}
                  onChange={(e) =>
                    setForm({ ...form, advanceAmount: Math.max(0, parseInt(e.target.value, 10) || 0) })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  دفعة تكميلية إضافية (دج)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.extraPaymentAmount || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      extraPaymentAmount: Math.max(0, parseInt(e.target.value, 10) || 0),
                    })
                  }
                  placeholder="0"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">حالة الدفع</label>
                <select
                  value={form.paymentStatus}
                  onChange={(e) => setForm({ ...form, paymentStatus: e.target.value as PaymentStatus })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-emerald-700"
                >
                  <option value="مسدد">مسدد</option>
                  <option value="جزئي">تسديد جزئي</option>
                  <option value="غير مسدد">غير مسدد</option>
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">رقم إيصال التسبيق</label>
                <input
                  type="text"
                  maxLength={80}
                  value={form.receiptNumber}
                  onChange={(e) => setForm({ ...form, receiptNumber: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">تاريخ إنجاز الإيصال</label>
                <input
                  type="text"
                  maxLength={30}
                  value={form.receiptDate}
                  onChange={(e) => setForm({ ...form, receiptDate: e.target.value })}
                  placeholder="22/09/2026"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">تاريخ التسديد النهائي</label>
                <input
                  type="text"
                  maxLength={30}
                  value={form.paymentDate}
                  onChange={(e) => setForm({ ...form, paymentDate: e.target.value })}
                  placeholder="30/09/2026"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block text-xs font-medium text-slate-700 mb-1">رابط إيصال التسبيق (URL)</label>
                <input
                  type="url"
                  maxLength={500}
                  dir="ltr"
                  value={form.receiptLink}
                  onChange={(e) => setForm({ ...form, receiptLink: e.target.value })}
                  placeholder="https://drive.google.com/..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-left focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-xs font-medium text-slate-700 mb-1">رقم وصل الدفع النهائي</label>
                <input
                  type="text"
                  maxLength={80}
                  value={form.paymentReceiptNo}
                  onChange={(e) => setForm({ ...form, paymentReceiptNo: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-xs font-medium text-slate-700 mb-1">رابط وصل التسديد النهائي (URL)</label>
                <input
                  type="url"
                  maxLength={500}
                  dir="ltr"
                  value={form.paymentReceiptLink}
                  onChange={(e) => setForm({ ...form, paymentReceiptLink: e.target.value })}
                  placeholder="https://drive.google.com/..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-left focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-xs font-medium text-slate-700 mb-1">ملاحظات</label>
                <input
                  type="text"
                  maxLength={500}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>

              {/* Payment Method & BaridiMob Receipt Section */}
              <div className="sm:col-span-12 pt-3 mt-1 border-t border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <CreditCard className="w-4 h-4 text-emerald-800" />
                    <span>طريقة الدفع ووصل بريدي موب (BaridiMob)</span>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'baridimob', label: 'وصل بريدي موب (BaridiMob)' },
                        { id: 'ccp_cash', label: 'نقدي / صك بريدي / آخر' },
                      ] as Array<{ id: PaymentMethod; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setForm({ ...form, paymentMethod: opt.id })}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          form.paymentMethod === opt.id
                            ? 'bg-white text-emerald-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {(form.paymentMethod === 'baridimob' ||
                  Boolean(form.baridimobReceiptImage) ||
                  Boolean(form.baridimobReceiptNo) ||
                  Boolean(form.baridimobReceiptDate)) && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                    <div className="sm:col-span-6">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        رقم إيصال بريدي موب
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        dir="ltr"
                        value={form.baridimobReceiptNo || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            paymentMethod: 'baridimob',
                            baridimobReceiptNo: e.target.value,
                          })
                        }
                        placeholder="مثال: 20261210489210"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-mono text-left focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                    <div className="sm:col-span-6">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        تاريخ وصل بريدي موب
                      </label>
                      <input
                        type="date"
                        value={form.baridimobReceiptDate || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            paymentMethod: 'baridimob',
                            baridimobReceiptDate: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-emerald-700"
                      />
                    </div>

                    <div className="sm:col-span-12 space-y-2">
                      <label className="block text-xs font-medium text-slate-700">
                        صورة وصل بريدي موب (PNG / JPG / WebP)
                      </label>
                      <input
                        ref={receiptFileRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleBaridimobImageSelect}
                        className="hidden"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={uploadingReceipt}
                          onClick={() => receiptFileRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold rounded-lg disabled:opacity-60 transition-colors"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {uploadingReceipt
                            ? 'جاري رفع صورة الوصل...'
                            : form.baridimobReceiptImage
                              ? 'تغيير صورة الوصل'
                              : 'إرفاق صورة وصل بريدي موب'}
                        </button>
                        {form.baridimobReceiptImage && (
                          <button
                            type="button"
                            onClick={() => setForm({ ...form, baridimobReceiptImage: '' })}
                            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            إزالة الصورة
                          </button>
                        )}
                      </div>

                      {form.baridimobReceiptImage && (
                        <div className="bg-white border border-slate-200 rounded-lg p-2.5 flex items-start gap-3">
                          <div className="w-24 h-24 rounded border border-slate-200 overflow-hidden bg-slate-50 flex items-center justify-center shrink-0">
                            <AuthorizedReceiptImage
                              src={form.baridimobReceiptImage}
                              token={authToken}
                              alt="معاينة وصل بريدي موب"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 text-xs text-slate-600 space-y-1">
                            <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                              <FileImage className="w-3.5 h-3.5 shrink-0" />
                              تم إرفاق صورة الوصل بنجاح
                            </div>
                            <p className="text-[11px] text-slate-500">
                              تُحفظ صورة الوصل بأمان ولا يمكن الاطلاع عليها إلا لصاحب الجهة أو الحساب الوطني.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-800">
              {errorMsg}
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              {editingRecord && onDelete && (
                confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleDelete}
                      className="px-3 py-2 bg-red-700 text-white text-xs font-medium rounded-lg hover:bg-red-800 whitespace-nowrap"
                    >
                      تأكيد الحذف النهائي
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-3 py-2 bg-slate-100 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-200 whitespace-nowrap"
                    >
                      تراجع
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-4 h-4" />
                    حذف السجل
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-emerald-800 text-white text-sm font-medium rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
