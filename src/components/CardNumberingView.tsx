import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Hash, Search, Wand2 } from 'lucide-react';
import { DEFAULT_CARD_PRICE, WilayaRecord } from '../types';
import {
  findAllOverlaps,
  formatDzd,
  formatNumber,
  formatSerial,
  getEffectiveCardsCount,
  getExpectedValueDzd,
  getNextAvailableSerial,
  getRecordRanges,
  getRemainingDueDzd,
  getTargetDueDzd,
  getTotalPaidDzd,
  lookupCardBySerial,
} from '../utils/cardUtils';

interface CardNumberingViewProps {
  records: WilayaRecord[];
  cardUnitPrice: number;
  defaultSerialPrefix: string;
  onEditRecord: (record: WilayaRecord) => void;
  onBatchAllocate: (
    updates: Array<{
      id: string;
      serialStart: number;
      serialEnd: number;
      cardsCount: number;
      cardsAmount: number;
      serialPrefix: string;
    }>
  ) => Promise<void>;
}

export const CardNumberingView: React.FC<CardNumberingViewProps> = ({
  records,
  cardUnitPrice,
  defaultSerialPrefix,
  onEditRecord,
  onBatchAllocate,
}) => {
  const [lookupInput, setLookupInput] = useState('');
  const [allocPrefix, setAllocPrefix] = useState(defaultSerialPrefix);
  const [allocationScope, setAllocationScope] = useState<'advance_only' | 'all_unnumbered'>('advance_only');
  const [defaultBatchSize, setDefaultBatchSize] = useState<number>(200);
  const [showAllocatorPreview, setShowAllocatorPreview] = useState(false);
  const [committing, setCommitting] = useState(false);

  const unitPrice = cardUnitPrice > 0 ? cardUnitPrice : DEFAULT_CARD_PRICE;

  const overlaps = useMemo(() => findAllOverlaps(records), [records]);

  const summary = useMemo(() => {
    let totalCards = 0;
    let totalValue = 0;
    let numberedWilayas = 0;
    let maxSerial = 0;
    for (const r of records) {
      totalCards += getEffectiveCardsCount(r);
      totalValue += getExpectedValueDzd(r);
      const ranges = getRecordRanges(r);
      if (ranges.length > 0) {
        numberedWilayas++;
        for (const b of ranges) {
          if (b.serialEnd > maxSerial) maxSerial = b.serialEnd;
        }
      }
    }
    return {
      totalCards,
      totalValue,
      numberedWilayas,
      maxSerial,
      nextSerial: maxSerial + 1,
    };
  }, [records]);

  const parsedLookup = parseInt(lookupInput.replace(/\D/g, ''), 10) || 0;
  const foundRecord = useMemo(
    () => (parsedLookup > 0 ? lookupCardBySerial(records, parsedLookup) : null),
    [records, parsedLookup]
  );

  const proposedAllocations = useMemo(() => {
    let cursor = getNextAvailableSerial(records);
    const targets = records.filter((r) => {
      if (getRecordRanges(r).length > 0) return false;
      if (allocationScope === 'advance_only') return r.advanceAmount > 0;
      return true;
    });

    return targets.map((r) => {
      const fromAdvance = r.advanceAmount > 0 ? Math.floor(r.advanceAmount / unitPrice) : 0;
      const count = fromAdvance > 0 ? fromAdvance : Math.max(1, defaultBatchSize);
      const start = cursor;
      const end = cursor + count - 1;
      cursor = end + 1;
      return {
        record: r,
        serialStart: start,
        serialEnd: end,
        cardsCount: count,
        cardsAmount: count * unitPrice,
        serialPrefix: allocPrefix,
      };
    });
  }, [records, allocationScope, defaultBatchSize, unitPrice, allocPrefix]);

  const sortedByRange = useMemo(() => {
    return [...records].sort((a, b) => {
      const rangesA = getRecordRanges(a);
      const rangesB = getRecordRanges(b);
      const aHas = rangesA.length > 0;
      const bHas = rangesB.length > 0;
      if (aHas && !bHas) return -1;
      if (!aHas && bHas) return 1;
      if (aHas && bHas) return rangesA[0].serialStart - rangesB[0].serialStart;
      return a.wilaya.localeCompare(b.wilaya, 'ar');
    });
  }, [records]);

  const handleCommitBatch = async () => {
    if (proposedAllocations.length === 0) return;
    setCommitting(true);
    try {
      await onBatchAllocate(
        proposedAllocations.map((p) => ({
          id: p.record.id,
          serialStart: p.serialStart,
          serialEnd: p.serialEnd,
          cardsCount: p.cardsCount,
          cardsAmount: p.cardsAmount,
          serialPrefix: p.serialPrefix,
        }))
      );
      setShowAllocatorPreview(false);
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-xs font-medium text-slate-500 mb-1">إجمالي البطاقات المرقمة</span>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {formatNumber(summary.totalCards)}
          </div>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            القيمة الإجمالية: {formatDzd(summary.totalValue)} ({unitPrice} دج/بطاقة)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-xs font-medium text-slate-500 mb-1">أعلى رقم تسلسلي محجوز</span>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums" dir="ltr">
            {summary.maxSerial > 0 ? formatSerial(summary.maxSerial, allocPrefix) : '—'}
          </div>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {summary.numberedWilayas} من أصل {records.length} ولاية مرقمة
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-xs font-medium text-slate-500 mb-1">أول رقم متاح للدفعة القادمة</span>
          <div className="text-2xl font-bold text-emerald-800 font-mono tabular-nums" dir="ltr">
            {formatSerial(summary.nextSerial, allocPrefix)}
          </div>
          <p className="text-xs text-slate-500 mt-1">تلقائياً بعد آخر نطاق محجوز</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-xs font-medium text-slate-500 mb-1">فحص تداخل الترقيم</span>
          <div className="flex items-center gap-2 mt-1">
            {overlaps.length === 0 ? (
              <>
                <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                <span className="text-lg font-bold text-emerald-800">سليم (0 تداخل)</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-5 h-5 text-red-700" />
                <span className="text-lg font-bold text-red-700">{overlaps.length} تداخلات</span>
              </>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">مراقبة تسلسلية لمنع تكرار أرقام البطاقات</p>
        </div>
      </div>

      {overlaps.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-red-800">
            <AlertTriangle className="w-4 h-4" />
            تنبيه: تم اكتشاف تداخل في نطاقات ترقيم البطاقات
          </div>
          <ul className="text-xs text-red-700 space-y-1 pr-6 list-disc">
            {overlaps.map((o, idx) => (
              <li key={idx}>
                تداخل بين <strong>{o.a.wilaya}</strong> ({formatSerial(o.aBatch.serialStart)} -{' '}
                {formatSerial(o.aBatch.serialEnd)}) و<strong>{o.b.wilaya}</strong> ({formatSerial(o.bBatch.serialStart)} -{' '}
                {formatSerial(o.bBatch.serialEnd)})
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Split Tool Row: Serial Lookup + Auto Batch Allocator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Instant Serial Lookup */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-2">
            <Hash className="w-4 h-4 text-emerald-800" />
            <h2 className="text-base font-bold text-slate-900">استعلام برقم البطاقة</h2>
          </div>
          <p className="text-xs text-slate-500 mb-3">
            أدخل رقم البطاقة التسلسلي لمعرفة الولاية الحائزة عليها وحالة تسديدها.
          </p>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              inputMode="numeric"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="أدخل رقم البطاقة (مثال: 55020)"
              className="w-full pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-emerald-700"
            />
          </div>

          {parsedLookup > 0 && (
            <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-sm">
              {foundRecord ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      {foundRecord.wilaya} ({foundRecord.wilayaCode})
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        foundRecord.paymentStatus === 'مسدد' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {foundRecord.paymentStatus || 'غير مسدد'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    المسؤول: {foundRecord.fullName || '—'} · المنسق: {foundRecord.coordinator || '—'}
                  </div>
                  <div className="space-y-0.5 text-xs font-mono text-slate-700 tabular-nums" dir="ltr">
                    {getRecordRanges(foundRecord).map((b, i) => (
                      <div key={i}>
                        {formatSerial(b.serialStart, foundRecord.serialPrefix)} →{' '}
                        {formatSerial(b.serialEnd, foundRecord.serialPrefix)} ({b.cardsCount || (b.serialEnd - b.serialStart + 1)})
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => onEditRecord(foundRecord)}
                    className="mt-1 text-xs font-medium text-emerald-800 hover:underline"
                  >
                    فتح بطاقة الولاية
                  </button>
                </div>
              ) : (
                <p className="text-xs text-amber-700">
                  البطاقة رقم <span className="font-mono font-bold">{formatSerial(parsedLookup)}</span> غير مسجلة ضمن أي نطاق مخصص.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Batch Auto Allocator */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-emerald-800" />
              <h2 className="text-base font-bold text-slate-900">توزيع الترقيم التلقائي على الولايات</h2>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              الحساب الآلي: قيمة التسبيق ÷ {unitPrice} دج
            </span>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            توليد نطاقات تسلسلية متتابعة وخالية من التداخل للولايات التي لم يتم ترقيم بطاقاتها بعد (مثلاً 20,000 دج = 200 بطاقة).
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نطاق التطبيق</label>
              <select
                value={allocationScope}
                onChange={(e) => setAllocationScope(e.target.value as 'advance_only' | 'all_unnumbered')}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-700"
              >
                <option value="advance_only">الولايات التي دفعت تسبيقاً فقط</option>
                <option value="all_unnumbered">جميع الولايات غير المرقمة</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">بادئة الترقيم</label>
              <input
                type="text"
                dir="ltr"
                value={allocPrefix}
                onChange={(e) => setAllocPrefix(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-left focus:outline-none focus:border-emerald-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">دفعة افتراضية (عند عدم وجود تسبيق)</label>
              <input
                type="number"
                min={1}
                value={defaultBatchSize}
                onChange={(e) => setDefaultBatchSize(Math.max(1, parseInt(e.target.value, 10) || 100))}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <span className="text-xs text-slate-600 tabular-nums">
              عدد الولايات المؤهلة للترقيم الآن: <strong>{proposedAllocations.length}</strong> ولاية
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={proposedAllocations.length === 0}
                onClick={() => setShowAllocatorPreview(!showAllocatorPreview)}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {showAllocatorPreview ? 'إخفاء المعاينة' : 'معاينة الترقيم المقترح'}
              </button>
              <button
                type="button"
                disabled={proposedAllocations.length === 0 || committing}
                onClick={handleCommitBatch}
                className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {committing ? 'جاري التوزيع...' : 'اعتماد وتطبيق الترقيم'}
              </button>
            </div>
          </div>

          {showAllocatorPreview && proposedAllocations.length > 0 && (
            <div className="mt-4 max-h-60 overflow-y-auto border border-slate-200 rounded-lg">
              <table className="w-full text-right border-collapse text-xs">
                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-3">الولاية</th>
                    <th className="py-2 px-3">التسبيق</th>
                    <th className="py-2 px-3">من رقم</th>
                    <th className="py-2 px-3">إلى رقم</th>
                    <th className="py-2 px-3">العدد</th>
                    <th className="py-2 px-3">القيمة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {proposedAllocations.map((p) => (
                    <tr key={p.record.id}>
                      <td className="py-2 px-3 font-semibold text-slate-900">{p.record.wilaya}</td>
                      <td className="py-2 px-3 font-mono tabular-nums">{formatDzd(p.record.advanceAmount)}</td>
                      <td className="py-2 px-3 font-mono tabular-nums" dir="ltr">
                        {formatSerial(p.serialStart, p.serialPrefix)}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums" dir="ltr">
                        {formatSerial(p.serialEnd, p.serialPrefix)}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums">{p.cardsCount}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-emerald-800">
                        {formatDzd(p.cardsAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Serial Registry Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">سجل نطاقات الترقيم لكل ولاية</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            مقارنة عدد البطاقات المخصصة وقيمتها ({unitPrice} دج للبطاقة) مع آلية التسديد (نصف وطني 50% أو كامل 100%) مقابل التسبيقة والمدفوعات
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">الولاية</th>
                <th className="py-2.5 px-4">بداية الترقيم</th>
                <th className="py-2.5 px-4">نهاية الترقيم</th>
                <th className="py-2.5 px-4">العدد المخصص</th>
                <th className="py-2.5 px-4">إجمالي القيمة ({unitPrice} دج)</th>
                <th className="py-2.5 px-4">المطلوب تسديده</th>
                <th className="py-2.5 px-4">المدفوع (تسبيقة + تكميلي)</th>
                <th className="py-2.5 px-4">المتبقي / الرصيد</th>
                <th className="py-2.5 px-4 text-left">تعديل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {sortedByRange.map((r) => {
                const count = getEffectiveCardsCount(r);
                const val = getExpectedValueDzd(r);
                const targetDue = getTargetDueDzd(r);
                const paidTotal = getTotalPaidDzd(r);
                const diff = targetDue - paidTotal;
                const ranges = getRecordRanges(r);

                return (
                  <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      <span className="font-mono text-xs text-slate-400 ml-2">{r.wilayaCode}</span>
                      {r.wilaya}
                      {r.region && <span className="block text-[11px] font-normal text-slate-400">{r.region}</span>}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-800" dir="ltr">
                      {ranges.length > 0 ? (
                        <div className="space-y-0.5">
                          {ranges.map((b, i) => (
                            <div key={i}>{formatSerial(b.serialStart, r.serialPrefix)}</div>
                          ))}
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-800" dir="ltr">
                      {ranges.length > 0 ? (
                        <div className="space-y-0.5">
                          {ranges.map((b, i) => (
                            <div key={i}>{formatSerial(b.serialEnd, r.serialPrefix)}</div>
                          ))}
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {formatNumber(count)} بطاقة
                      {ranges.length > 1 && (
                        <span className="block text-[11px] font-sans font-normal text-slate-400">
                          ({ranges.length} دفعات)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-700">
                      {formatDzd(val)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-emerald-800 font-semibold">
                      <div>{formatDzd(targetDue)}</div>
                      <div className="text-[11px] font-sans font-normal text-slate-400">
                        {r.settlementMode === 'full' ? 'كامل 100%' : 'نصف وطني 50%'}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-700">
                      {formatDzd(paidTotal)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums">
                      {count === 0 && paidTotal === 0 ? (
                        <span className="text-slate-400">—</span>
                      ) : diff > 0 ? (
                        <span className="text-amber-700 font-semibold">متبقي {formatDzd(getRemainingDueDzd(r))}</span>
                      ) : diff < 0 ? (
                        <span className="text-emerald-700 font-semibold">فائض {formatDzd(Math.abs(diff))}</span>
                      ) : (
                        <span className="text-emerald-700 font-semibold">مسدد بالكامل</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-left">
                      <button
                        type="button"
                        onClick={() => onEditRecord(r)}
                        className="text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap"
                      >
                        تعيين / تعديل
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
