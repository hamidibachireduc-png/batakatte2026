import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpLeft,
  CalendarClock,
  CheckCircle2,
  Database,
  FileImage,
  Hash,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import { DELIVERY_RECEIPTS_ARCHIVE, DeliveryReceiptAudit } from '../data/deliveryReceipts';
import { ActiveTab, AuthUser, DEFAULT_CARD_PRICE, WilayaRecord } from '../types';
import {
  formatDzd,
  formatNumber,
  formatSerial,
  getDeadlineInfo,
  getEffectiveCardsCount,
  getExpectedValueDzd,
  getNationalShareDzd,
  getRecordRanges,
  getRemainingDueDzd,
  getTotalPaidDzd,
  lookupCardBySerial,
} from '../utils/cardUtils';

interface OverviewViewProps {
  records: WilayaRecord[];
  cardUnitPrice: number;
  currentUser?: AuthUser | null;
  isImporting: boolean;
  onSyncSheet?: () => void;
  onEditRecord: (record: WilayaRecord) => void;
  onNavigateTab: (tab: ActiveTab) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  records,
  cardUnitPrice,
  currentUser,
  isImporting,
  onSyncSheet,
  onEditRecord,
  onNavigateTab,
}) => {
  const [serialQuery, setSerialQuery] = useState('');
  const [calcCards, setCalcCards] = useState<string>('200');
  const [calcMode, setCalcMode] = useState<'half' | 'full'>('half');
  const [previewReceipt, setPreviewReceipt] = useState<DeliveryReceiptAudit | null>(null);
  const [showReceiptsArchive, setShowReceiptsArchive] = useState(false);

  const scopedReceipts = useMemo(() => {
    if (!currentUser || currentUser.role === 'national') {
      return DELIVERY_RECEIPTS_ARCHIVE;
    }
    return DELIVERY_RECEIPTS_ARCHIVE.filter(
      (r) =>
        r.coordinator === currentUser.username ||
        r.proxyReceiver?.includes(currentUser.username) ||
        r.coordinator === 'وطني'
    );
  }, [currentUser]);

  const stats = useMemo(() => {
    let totalAdvance = 0;
    let totalPaidAll = 0;
    let totalCards = 0;
    let totalCardsValue = 0;
    let totalNationalShare = 0;
    let totalRemainingDue = 0;
    let paidCount = 0;
    let unpaidCount = 0;
    let partialCount = 0;
    let numberedCount = 0;
    let overdueCount = 0;
    let dueSoonCount = 0;

    for (const r of records) {
      totalAdvance += r.advanceAmount || 0;
      totalPaidAll += getTotalPaidDzd(r);
      const count = getEffectiveCardsCount(r);
      totalCards += count;
      totalCardsValue += getExpectedValueDzd(r);
      totalNationalShare += getNationalShareDzd(r);
      totalRemainingDue += getRemainingDueDzd(r);

      if (getRecordRanges(r).length > 0) numberedCount++;
      if (r.paymentStatus === 'مسدد') paidCount++;
      else if (r.paymentStatus === 'جزئي') partialCount++;
      else unpaidCount++;

      const dl = getDeadlineInfo(r);
      if (dl.state === 'overdue') overdueCount++;
      else if (dl.state === 'due_soon') dueSoonCount++;
    }

    const paymentRate = records.length > 0 ? Math.round((paidCount / records.length) * 100) : 0;
    const equivalentAdvanceCards = Math.floor(totalAdvance / (cardUnitPrice || DEFAULT_CARD_PRICE));

    return {
      totalAdvance,
      totalPaidAll,
      totalCards,
      totalCardsValue,
      totalNationalShare,
      totalRemainingDue,
      paidCount,
      unpaidCount,
      partialCount,
      numberedCount,
      overdueCount,
      dueSoonCount,
      paymentRate,
      equivalentAdvanceCards,
    };
  }, [records, cardUnitPrice]);

  const coordinatorStats = useMemo(() => {
    const map = new Map<
      string,
      { name: string; total: number; paid: number; advance: number; cards: number }
    >();

    for (const r of records) {
      const name = r.coordinator.trim() || 'غير معين';
      const current = map.get(name) || { name, total: 0, paid: 0, advance: 0, cards: 0 };
      current.total += 1;
      if (r.paymentStatus === 'مسدد') current.paid += 1;
      current.advance += getTotalPaidDzd(r);
      current.cards += getEffectiveCardsCount(r);
      map.set(name, current);
    }

    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [records]);

  const attentionRecords = useMemo(() => {
    return [...records]
      .filter((r) => {
        const dl = getDeadlineInfo(r);
        return dl.state === 'overdue' || dl.state === 'due_soon' || r.paymentStatus !== 'مسدد' || getRecordRanges(r).length === 0;
      })
      .sort((a, b) => {
        const dlA = getDeadlineInfo(a);
        const dlB = getDeadlineInfo(b);
        const weight = (s: string) => (s === 'overdue' ? 0 : s === 'due_soon' ? 1 : 2);
        return weight(dlA.state) - weight(dlB.state);
      })
      .slice(0, 8);
  }, [records]);

  const serialNum = parseInt(serialQuery.replace(/\D/g, ''), 10) || 0;
  const matchedCardOwner = useMemo(
    () => (serialNum > 0 ? lookupCardBySerial(records, serialNum) : null),
    [records, serialNum]
  );

  const parsedCalcCards = Math.max(0, parseInt(calcCards, 10) || 0);
  const calcTotalDzd = parsedCalcCards * (cardUnitPrice || DEFAULT_CARD_PRICE);
  const calcDueDzd = calcMode === 'full' ? calcTotalDzd : Math.round(calcTotalDzd * 0.5);

  if (records.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-6">
        <div className="w-12 h-12 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center mx-auto mb-4">
          <Database className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 mb-2">لا توجد ولايات مسجلة في هذا النطاق حالياً</h2>
        <p className="text-sm text-slate-600 mb-6 leading-relaxed">
          يمكنك الانتقال إلى سجل الولايات لإضافة ولاية جديدة أو استرداد جدول بيانات من إكسل.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {onSyncSheet && (
            <button
              type="button"
              disabled={isImporting}
              onClick={onSyncSheet}
              className="px-5 py-2.5 bg-emerald-800 text-white text-sm font-medium rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {isImporting ? 'جاري المزامنة...' : 'مزامنة الشيت المرفق الآن'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigateTab('wilayas')}
            className="px-5 py-2.5 bg-white border border-slate-200 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            الانتقال إلى سجل الولايات
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Strip: 4 equal columns, flat single-elevation cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
            <span>التسبيقات والمدفوعات المحصلة</span>
            <Wallet className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mb-1">
            {formatDzd(stats.totalPaidAll)}
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            تمثل تسبيقات بقيمة {formatDzd(stats.totalAdvance)} ({formatNumber(stats.equivalentAdvanceCards)} بطاقة)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
            <span>البطاقات المرقمة وتوزيع 50/50</span>
            <Hash className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mb-1">
            {formatNumber(stats.totalCards)} <span className="text-sm font-sans font-medium text-slate-600">بطاقة</span>
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            حصة الوطنية (50%): {formatDzd(stats.totalNationalShare)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
            <span>المتبقي المستحق حسب خيار التسديد</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold text-emerald-800 font-mono tabular-nums mb-1">
            {formatDzd(stats.totalRemainingDue)}
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            {stats.paidCount} مسدد من {records.length} ({stats.paymentRate}%)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
            <span>آجال الدفع (45 يوماً) والمتأخرات</span>
            <AlertCircle className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-2xl font-bold text-red-700 font-mono tabular-nums mb-1">
            {stats.unpaidCount + stats.partialCount}
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            {stats.overdueCount} متجاوز للأجل · {stats.dueSoonCount} قريب الانتهاء
          </p>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">تقدم التحصيل حسب المنسق</h2>
              <p className="text-xs text-slate-500 mt-0.5">إجمالي التسبيقات والدفعات ونسبة تسديد الولايات</p>
            </div>
            {coordinatorStats.length > 1 && (
              <button
                type="button"
                onClick={() => onNavigateTab('coordinators')}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:text-emerald-900 whitespace-nowrap shrink-0"
              >
                التفاصيل
                <ArrowUpLeft className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100">
            {coordinatorStats.map((c) => {
              const pct = c.total > 0 ? Math.round((c.paid / c.total) * 100) : 0;
              return (
                <div key={c.name} className="px-5 py-3.5 hover:bg-slate-50/70 transition-colors">
                  <div className="flex items-center justify-between gap-4 mb-2">
                    <div className="min-w-0">
                      <span className="text-sm font-semibold text-slate-900">{c.name}</span>
                      <span className="mx-2 text-slate-300">·</span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {c.paid} مسدد من {c.total} ولاية
                      </span>
                    </div>
                    <div className="text-left shrink-0">
                      <span className="text-sm font-semibold text-slate-900 font-mono tabular-nums">
                        {formatDzd(c.advance)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-2 bg-slate-100 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-emerald-700 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-600 w-10 text-left">
                      {pct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          {/* Serial Lookup */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-bold text-slate-900">التحقق من رقم بطاقة انخراط</h2>
              <button
                type="button"
                onClick={() => onNavigateTab('numbering')}
                className="text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap"
              >
                إدارة الترقيم
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              أدخل الرقم التسلسلي للبطاقة لمعرفة الولاية والمنسق المسؤول عنها فوراً.
            </p>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                inputMode="numeric"
                value={serialQuery}
                onChange={(e) => setSerialQuery(e.target.value)}
                placeholder="مثال: 00145 أو 145"
                className="w-full pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>

            {serialNum > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-100 text-sm">
                {matchedCardOwner ? (
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-slate-900">
                        ولاية {matchedCardOwner.wilaya} ({matchedCardOwner.wilayaCode})
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {matchedCardOwner.fullName || 'غير محدد'} · المنسق: {matchedCardOwner.coordinator || '—'}
                      </div>
                      <div className="space-y-0.5 text-xs font-mono text-emerald-800 mt-1 tabular-nums" dir="ltr">
                        {getRecordRanges(matchedCardOwner).map((b, i) => (
                          <div key={i}>
                            {formatSerial(b.serialStart, matchedCardOwner.serialPrefix)} —{' '}
                            {formatSerial(b.serialEnd, matchedCardOwner.serialPrefix)}
                          </div>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onEditRecord(matchedCardOwner)}
                      className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg whitespace-nowrap shrink-0"
                    >
                      عرض السجل
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-amber-700">
                    الرقم {formatSerial(serialNum)} غير مخصص لأي ولاية حالياً.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 100 DZD & 50/50 Split Calculator */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-base font-bold text-slate-900 mb-1">حاسبة البطاقات والتقاسم (50 / 50)</h2>
            <p className="text-xs text-slate-500 mb-3">
              السعر المعتمد: <span className="font-mono font-semibold text-slate-800">{cardUnitPrice} دج</span> للبطاقة (50% وطنية · 50% ولائية)
            </p>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">عدد البطاقات</label>
                <input
                  type="number"
                  min={0}
                  value={calcCards}
                  onChange={(e) => setCalcCards(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">خيار التسديد</label>
                <select
                  value={calcMode}
                  onChange={(e) => setCalcMode(e.target.value as 'half' | 'full')}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-700"
                >
                  <option value="half">تسديد النصف (50%)</option>
                  <option value="full">المبلغ الكامل (100%)</option>
                </select>
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 flex items-center justify-between text-xs">
              <div>
                <span className="block text-slate-500">القيمة الإجمالية</span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  {formatDzd(calcTotalDzd)}
                </span>
              </div>
              <div className="text-left">
                <span className="block text-slate-500">المطلوب سداده</span>
                <span className="text-sm font-bold text-emerald-800 font-mono tabular-nums">
                  {formatDzd(calcDueDzd)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Attention Table */}
      {attentionRecords.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">متابعة آجال الدفع (45 يوماً) والولايات قيد التسوية</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                أولوية المتابعة حسب تاريخ الأجل وحالة التسديد والترقيم
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('wilayas')}
              className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg whitespace-nowrap shrink-0"
            >
              عرض السجل الكامل
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">الولاية</th>
                  <th className="py-2.5 px-4">المسؤول</th>
                  <th className="py-2.5 px-4">التسبيقة المدفوعة</th>
                  <th className="py-2.5 px-4">أجل الدفع (45 يوم)</th>
                  <th className="py-2.5 px-4">الترقيم</th>
                  <th className="py-2.5 px-4">الحالة</th>
                  <th className="py-2.5 px-4 text-left">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {attentionRecords.map((r) => {
                  const dl = getDeadlineInfo(r);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        <span className="font-mono text-xs text-slate-400 ml-2">{r.wilayaCode}</span>
                        {r.wilaya}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{r.fullName || '—'}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800">
                        {formatDzd(r.advanceAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                        {r.paymentDeadlineDate ? (
                          <div className="flex items-center gap-1.5">
                            <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                            <span className="font-mono tabular-nums text-slate-700">
                              {r.paymentDeadlineDate}
                            </span>
                            <span
                              className={`font-semibold ${
                                dl.state === 'overdue'
                                  ? 'text-red-700'
                                  : dl.state === 'due_soon'
                                    ? 'text-amber-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              · {dl.label}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">لم يحدد تاريخ الاستلام</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-600" dir="ltr">
                        {getRecordRanges(r).length > 0 ? (
                          <div className="space-y-0.5">
                            {getRecordRanges(r).map((b, i) => (
                              <div key={i}>
                                {formatSerial(b.serialStart, r.serialPrefix)} - {formatSerial(b.serialEnd, r.serialPrefix)}
                              </div>
                            ))}
                          </div>
                        ) : (
                          'غير مرقمة'
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium">
                        {r.paymentStatus === 'مسدد' ? (
                          <span className="text-emerald-700">مسدد</span>
                        ) : r.paymentStatus === 'جزئي' ? (
                          <span className="text-amber-700">تسديد جزئي</span>
                        ) : (
                          <span className="text-red-700">غير مسدد</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-left">
                        <button
                          type="button"
                          onClick={() => onEditRecord(r)}
                          className="text-xs font-medium text-emerald-800 hover:text-emerald-950 hover:underline whitespace-nowrap"
                        >
                          تحديث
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

      {/* Official Delivery Receipts Archive */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              أرشيف محاضر ووصولات التسليم المصورة ({scopedReceipts.length} وثائق)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              توثيق الوصولات الجهوية والولائية (28 سبتمبر – 01 أكتوبر 2026 بآجال 45 يوماً) والدفعة الإضافية 2026-11-12
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowReceiptsArchive((prev) => !prev)}
            className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg whitespace-nowrap shrink-0"
          >
            {showReceiptsArchive ? 'إخفاء الأرشيف' : 'عرض الوصولات المصورة'}
          </button>
        </div>

        {showReceiptsArchive && (
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 bg-slate-50/40">
            {scopedReceipts.map((item) => (
              <div
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="font-mono text-xs font-semibold text-emerald-800" dir="ltr">
                      {item.receiptNo}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {item.receivedDate}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mb-1">{item.title}</h3>
                  <div className="text-xs text-slate-600 space-y-0.5">
                    <div>
                      المنسق: <span className="font-medium text-slate-800">{item.coordinator}</span>
                      {item.proxyReceiver ? ` · ${item.proxyReceiver}` : ''}
                    </div>
                    <div className="tabular-nums">
                      الكمية:{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {formatNumber(item.reportedCardsCount)}
                      </span>{' '}
                      · الأجل:{' '}
                      <span className="font-mono text-slate-700">{item.deadlineDate}</span>
                    </div>
                    {item.voucherBookletsRange && (
                      <div className="text-[11px] text-slate-500">
                        دفاتر الوصولات: {item.voucherBookletsRange}
                      </div>
                    )}
                  </div>
                  {item.auditNotes && (
                    <p className="mt-2 text-[11px] text-slate-500 leading-relaxed border-t border-slate-100 pt-2">
                      {item.auditNotes}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewReceipt(item)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors"
                >
                  <FileImage className="w-3.5 h-3.5" />
                  معاينة الوصل الأصلي
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {previewReceipt && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4 overflow-y-auto no-print"
          onClick={() => setPreviewReceipt(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl overflow-hidden shadow-xl my-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-sm font-bold truncate">{previewReceipt.title}</h3>
                <p className="text-xs text-slate-300 mt-0.5 font-mono" dir="ltr">
                  {previewReceipt.receiptNo} · {previewReceipt.receivedDate} → {previewReceipt.deadlineDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReceipt(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
                aria-label="إغلاق المعاينة"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto bg-slate-50">
              {previewReceipt.auditNotes && (
                <div className="bg-white border border-slate-200 rounded-lg p-3 text-xs text-slate-700 leading-relaxed">
                  <strong>ملاحظة التدقيق:</strong> {previewReceipt.auditNotes}
                </div>
              )}
              {previewReceipt.wilayasCovered.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-lg p-3 text-xs text-slate-700">
                  <strong>الولايات المشمولة ({previewReceipt.wilayasCovered.length}):</strong>{' '}
                  {previewReceipt.wilayasCovered.join('، ')}
                </div>
              )}
              <div className="bg-white border border-slate-200 rounded-lg p-2 flex justify-center">
                <img
                  src={previewReceipt.imageUrl}
                  alt={previewReceipt.title}
                  className="max-w-full h-auto rounded"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
