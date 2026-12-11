import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Users } from 'lucide-react';
import { WilayaRecord } from '../types';
import {
  formatDzd,
  formatNumber,
  formatSerial,
  getDeadlineInfo,
  getEffectiveCardsCount,
  getExpectedValueDzd,
  getRecordRanges,
  getRemainingDueDzd,
  getTargetDueDzd,
  getTotalPaidDzd,
} from '../utils/cardUtils';

interface CoordinatorsViewProps {
  records: WilayaRecord[];
  onEditRecord: (record: WilayaRecord) => void;
}

export const CoordinatorsView: React.FC<CoordinatorsViewProps> = ({ records, onEditRecord }) => {
  const [expandedCoordinator, setExpandedCoordinator] = useState<string | null>(null);

  const groups = useMemo(() => {
    const map = new Map<string, WilayaRecord[]>();
    for (const r of records) {
      const key = r.coordinator.trim() || 'غير معين';
      const list = map.get(key) || [];
      list.push(r);
      map.set(key, list);
    }

    return Array.from(map.entries())
      .map(([name, items]) => {
        const paid = items.filter((i) => i.paymentStatus === 'مسدد').length;
        const unpaid = items.filter((i) => i.paymentStatus !== 'مسدد').length;
        const totalPaid = items.reduce((sum, i) => sum + getTotalPaidDzd(i), 0);
        const totalTarget = items.reduce((sum, i) => sum + getTargetDueDzd(i), 0);
        const totalRemaining = items.reduce((sum, i) => sum + getRemainingDueDzd(i), 0);
        const totalCards = items.reduce((sum, i) => sum + getEffectiveCardsCount(i), 0);
        const totalValue = items.reduce((sum, i) => sum + getExpectedValueDzd(i), 0);
        const numbered = items.filter((i) => getRecordRanges(i).length > 0).length;
        const overdue = items.filter((i) => getDeadlineInfo(i).state === 'overdue').length;
        return {
          name,
          items,
          paid,
          unpaid,
          totalPaid,
          totalTarget,
          totalRemaining,
          totalCards,
          totalValue,
          numbered,
          overdue,
          rate: items.length > 0 ? Math.round((paid / items.length) * 100) : 0,
        };
      })
      .sort((a, b) => b.items.length - a.items.length);
  }, [records]);

  if (groups.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <Users className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <p className="text-sm text-slate-600">لا توجد بيانات منسقين حالياً.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">متابعة الأداء حسب المنسقين الجهويين</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            اضغط على أي منسق لعرض الولايات التابعة له، التسبيقات، حصة الأمانة الوطنية (50%) أو الكاملة، وآجال الـ 45 يوماً
          </p>
        </div>

        <div className="divide-y divide-slate-200">
          {groups.map((g) => {
            const isOpen = expandedCoordinator === g.name;
            return (
              <div key={g.name}>
                <button
                  type="button"
                  onClick={() => setExpandedCoordinator(isOpen ? null : g.name)}
                  className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-right"
                >
                  <div className="flex items-center gap-3 min-w-[200px]">
                    <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center font-bold text-sm shrink-0">
                      {g.name.slice(0, 2)}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">{g.name}</div>
                      <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {g.items.length} ولايات · {g.paid} مسدد · {g.unpaid} غير مسدد
                        {g.overdue > 0 && (
                          <span className="text-red-700 font-semibold"> · {g.overdue} متأخر عن الأجل</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 text-xs">
                    <div>
                      <span className="block text-slate-400">المدفوع (التسبيقة + التكميلي)</span>
                      <span className="font-mono font-semibold text-emerald-800 tabular-nums">
                        {formatDzd(g.totalPaid)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-slate-400">المطلوب (نصف / كامل)</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatDzd(g.totalTarget)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-slate-400">المتبقي</span>
                      <span className="font-mono font-semibold text-amber-700 tabular-nums">
                        {formatDzd(g.totalRemaining)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-slate-400">البطاقات</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatNumber(g.totalCards)} ({g.numbered}/{g.items.length})
                      </span>
                    </div>
                    <div className="w-24">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-slate-400">الإنجاز</span>
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">{g.rate}%</span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-sm overflow-hidden">
                        <div className="h-full bg-emerald-700" style={{ width: `${g.rate}%` }} />
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="bg-slate-50/70 border-t border-slate-200 overflow-x-auto">
                    <table className="w-full text-right border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                          <th className="py-2 px-5">الولاية</th>
                          <th className="py-2 px-4">المسؤول</th>
                          <th className="py-2 px-4">التسبيقة والمدفوع</th>
                          <th className="py-2 px-4">المطلوب (آلية التسديد)</th>
                          <th className="py-2 px-4">المتبقي</th>
                          <th className="py-2 px-4">نطاق الترقيم</th>
                          <th className="py-2 px-4">أجل 45 يوم</th>
                          <th className="py-2 px-4">حالة الدفع</th>
                          <th className="py-2 px-5 text-left">تعديل</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 text-xs">
                        {g.items.map((item) => {
                          const totalPaidItem = getTotalPaidDzd(item);
                          const targetDueItem = getTargetDueDzd(item);
                          const remainingItem = getRemainingDueDzd(item);
                          const deadline = getDeadlineInfo(item);
                          return (
                            <tr key={item.id} className="hover:bg-white transition-colors">
                              <td className="py-2.5 px-5 font-semibold text-slate-900">
                                <span className="font-mono text-slate-400 ml-2">{item.wilayaCode}</span>
                                {item.wilaya}
                              </td>
                              <td className="py-2.5 px-4 text-slate-700">{item.fullName || '—'}</td>
                              <td className="py-2.5 px-4 font-mono tabular-nums text-emerald-800">
                                {formatDzd(totalPaidItem)}
                              </td>
                              <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800">
                                <div>{formatDzd(targetDueItem)}</div>
                                <div className="text-[11px] text-slate-400">
                                  {item.settlementMode === 'full' ? 'كامل 100%' : 'نصف وطني 50%'}
                                </div>
                              </td>
                              <td className="py-2.5 px-4 font-mono tabular-nums text-amber-700">
                                {formatDzd(remainingItem)}
                              </td>
                              <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600" dir="ltr">
                                {getRecordRanges(item).length > 0 ? (
                                  <div className="space-y-0.5">
                                    {getRecordRanges(item).map((b, idx) => (
                                      <div key={idx}>
                                        {formatSerial(b.serialStart, item.serialPrefix)} → {formatSerial(b.serialEnd, item.serialPrefix)}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className="py-2.5 px-4 font-mono tabular-nums">
                                <span
                                  className={
                                    deadline.state === 'overdue'
                                      ? 'text-red-700 font-semibold'
                                      : deadline.state === 'due_soon'
                                        ? 'text-amber-700 font-semibold'
                                        : deadline.state === 'settled'
                                          ? 'text-emerald-700'
                                          : 'text-slate-500'
                                  }
                                >
                                  {item.paymentDeadlineDate || '—'} ({deadline.label})
                                </span>
                              </td>
                              <td className="py-2.5 px-4 font-medium">
                                {item.paymentStatus === 'مسدد' ? (
                                  <span className="text-emerald-700">مسدد</span>
                                ) : item.paymentStatus === 'جزئي' ? (
                                  <span className="text-amber-700">جزئي</span>
                                ) : (
                                  <span className="text-red-700">غير مسدد</span>
                                )}
                              </td>
                              <td className="py-2.5 px-5 text-left">
                                <button
                                  type="button"
                                  onClick={() => onEditRecord(item)}
                                  className="text-emerald-800 font-medium hover:underline"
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
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
