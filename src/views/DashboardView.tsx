import React, { useMemo } from 'react';
import {
  Package,
  Clock,
  CheckCircle2,
  CalendarDays,
  PackagePlus,
  ScanBarcode,
  ArrowRight,
} from 'lucide-react';
import { NavView, ParcelRecord } from '../types';
import { formatDateTime, getTodayDateKey } from '../lib/utils';
import { useTranslation } from '../lib/i18n';
import { StatusBadge } from '../components/StatusBadge';

interface DashboardViewProps {
  parcels: ParcelRecord[];
  loading: boolean;
  onNavigate: (view: NavView) => void;
  onRetrieveStudent: (studentId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  parcels,
  loading,
  onNavigate,
  onRetrieveStudent,
}) => {
  const { t } = useTranslation();
  const todayKey = getTodayDateKey();

  const metrics = useMemo(() => {
    let pending = 0;
    let collected = 0;
    let today = 0;

    for (const p of parcels) {
      if (p.status === 'COLLECTED') {
        collected++;
      } else {
        pending++;
      }
      if (p.dateKey === todayKey) {
        today++;
      }
    }

    return {
      total: parcels.length,
      pending,
      collected,
      today,
    };
  }, [parcels, todayKey]);

  const recentParcels = useMemo(() => parcels.slice(0, 10), [parcels]);
  const pendingParcels = useMemo(
    () => parcels.filter((p) => p.status === 'NOT_COLLECTED'),
    [parcels]
  );

  const statCards = [
    {
      label: t.dashboard.totalReceived,
      value: metrics.total,
      icon: Package,
      accent: 'text-slate-700 bg-slate-100',
    },
    {
      label: t.dashboard.pendingParcels,
      value: metrics.pending,
      icon: Clock,
      accent: 'text-orange-700 bg-orange-50',
    },
    {
      label: t.dashboard.collectedParcels,
      value: metrics.collected,
      icon: CheckCircle2,
      accent: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: t.dashboard.receivedToday,
      value: metrics.today,
      icon: CalendarDays,
      accent: 'text-blue-700 bg-blue-50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Primary Desk Actions */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('receive')}
          className="flex items-center justify-between gap-4 p-5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors cursor-pointer text-left"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <PackagePlus className="w-6 h-6" />
            </div>
            <div>
              <div className="text-base font-bold font-display">
                {t.dashboard.receiveTitle}
              </div>
              <div className="text-xs text-blue-100 mt-0.5">
                {t.dashboard.receiveSub}
              </div>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 shrink-0 opacity-90" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('retrieve')}
          className="flex items-center justify-between gap-4 p-5 bg-white text-slate-900 border border-slate-200 rounded-xl hover:border-blue-300 hover:bg-blue-50/30 transition-colors cursor-pointer text-left"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <ScanBarcode className="w-6 h-6" />
            </div>
            <div>
              <div className="text-base font-bold font-display">
                {t.dashboard.retrieveTitle}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {t.dashboard.retrieveSub}
              </div>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 shrink-0 text-slate-400" />
        </button>
      </section>

      {/* 4 Key Metric Cards */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3"
            >
              <div>
                <p className="text-xs font-medium text-slate-500">
                  {card.label}
                </p>
                {loading ? (
                  <div className="mt-2.5 h-8 w-16 bg-slate-100 rounded animate-pulse" />
                ) : (
                  <p className="mt-2 text-3xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
                    {card.value}
                  </p>
                )}
              </div>
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${card.accent}`}
              >
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </section>

      {/* Recent Parcel Activity & Pending Parcels */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Recent Parcel Activity (Latest 10) */}
        <section className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-slate-900 font-display">
              {t.dashboard.recentActivity}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('all-parcels')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
            >
              {t.dashboard.allParcelsLink}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="p-5 space-y-3">
              {[...Array(5)].map((_, idx) => (
                <div key={idx} className="h-11 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : recentParcels.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                {t.dashboard.noParcelsYet}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('receive')}
                className="mt-4 inline-flex items-center gap-2 px-4 min-h-[40px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"
              >
                <PackagePlus className="w-4 h-4" />
                {t.dashboard.receiveFirst}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4 whitespace-nowrap">{t.table.parcelCode}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t.table.studentName}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t.table.courier}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t.table.receivedAt}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t.table.status}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {recentParcels.map((parcel) => (
                    <tr
                      key={parcel.parcelId}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3.5 px-4 font-mono text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {parcel.parcelCode}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onRetrieveStudent(parcel.studentId)}
                          className="text-left hover:text-blue-600 transition-colors cursor-pointer"
                        >
                          <div className="font-medium text-slate-900">
                            {parcel.studentName}
                          </div>
                          <div className="text-xs font-mono text-slate-500 tabular-nums">
                            {parcel.studentId}
                          </div>
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        {parcel.courierName}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateTime(parcel.receivedAt)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusBadge status={parcel.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Pending Parcels Awaiting Pickup */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900 font-display">
              {t.dashboard.pendingTitle} ({pendingParcels.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('retrieve')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
            >
              {t.dashboard.openRetrieval}
            </button>
          </div>

          {loading ? (
            <div className="p-5 space-y-3">
              {[...Array(4)].map((_, idx) => (
                <div key={idx} className="h-14 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : pendingParcels.length === 0 ? (
            <div className="p-8 text-center flex-1 flex flex-col items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-2" />
              <p className="text-sm font-medium text-slate-700">
                {t.dashboard.allCollected}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[480px] overflow-y-auto">
              {pendingParcels.slice(0, 12).map((parcel) => (
                <div
                  key={parcel.parcelId}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {parcel.parcelCode}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="text-xs font-medium text-slate-600 truncate">
                        {parcel.courierName}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 truncate mt-0.5">
                      {parcel.studentName}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {parcel.studentId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRetrieveStudent(parcel.studentId)}
                    className="px-3.5 min-h-[38px] text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors cursor-pointer shrink-0"
                  >
                    {t.dashboard.retrieveBtn}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
