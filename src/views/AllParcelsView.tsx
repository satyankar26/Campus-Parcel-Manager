import React, { useMemo, useState } from 'react';
import {
  Search,
  Download,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { CourierRecord, ParcelRecord } from '../types';
import {
  exportParcelsToCsv,
  formatDateTime,
  getTodayDateKey,
} from '../lib/utils';
import { interpolate, useTranslation } from '../lib/i18n';
import { StatusBadge } from '../components/StatusBadge';
import { CourierMark } from '../components/CourierBadge';

interface AllParcelsViewProps {
  parcels: ParcelRecord[];
  couriers: CourierRecord[];
  loading: boolean;
  onRetrieveStudent: (studentId: string) => void;
}

const PAGE_SIZE = 20;

export const AllParcelsView: React.FC<AllParcelsViewProps> = ({
  parcels,
  couriers,
  loading,
  onRetrieveStudent,
}) => {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState('');
  const [courierFilter, setCourierFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'NOT_COLLECTED' | 'COLLECTED'>('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [page, setPage] = useState(1);

  const sortedCouriers = useMemo(
    () =>
      [...couriers].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
      ),
    [couriers]
  );

  const statusCounts = useMemo(() => {
    let pending = 0;
    let collected = 0;
    for (const p of parcels) {
      if (p.status === 'COLLECTED') collected++;
      else pending++;
    }
    return { all: parcels.length, pending, collected };
  }, [parcels]);

  const filteredParcels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const targetDateKey = dateFilter ? dateFilter.replace(/-/g, '') : '';

    return parcels.filter((p) => {
      if (q) {
        const matchesQuery =
          p.parcelCode.toLowerCase().includes(q) ||
          p.studentName.toLowerCase().includes(q) ||
          p.studentId.toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }
      if (courierFilter !== 'ALL' && p.courierName !== courierFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && p.status !== statusFilter) {
        return false;
      }
      if (targetDateKey && p.dateKey !== targetDateKey) {
        return false;
      }
      return true;
    });
  }, [parcels, searchQuery, courierFilter, statusFilter, dateFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredParcels.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const paginatedParcels = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredParcels.slice(start, start + PAGE_SIZE);
  }, [filteredParcels, safePage]);

  const hasActiveFilters =
    Boolean(searchQuery) ||
    courierFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    Boolean(dateFilter);

  const clearFilters = () => {
    setSearchQuery('');
    setCourierFilter('ALL');
    setStatusFilter('ALL');
    setDateFilter('');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Search, Segmented Status Tabs & Courier Cards */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder={t.allParcels.searchPlaceholder}
              className="w-full pl-10 pr-4 min-h-[42px] text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ALL');
                  setPage(1);
                }}
                className={`px-3 min-h-[34px] text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === 'ALL'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.allParcels.allStatus} ({statusCounts.all})
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('NOT_COLLECTED');
                  setPage(1);
                }}
                className={`px-3 min-h-[34px] text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === 'NOT_COLLECTED'
                    ? 'bg-orange-50 text-orange-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.status.notCollected} ({statusCounts.pending})
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('COLLECTED');
                  setPage(1);
                }}
                className={`px-3 min-h-[34px] text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === 'COLLECTED'
                    ? 'bg-emerald-50 text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.status.collected} ({statusCounts.collected})
              </button>
            </div>

            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by received date"
              className="px-3 min-h-[42px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-3 min-h-[42px] text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                {t.allParcels.reset}
              </button>
            )}

            <button
              type="button"
              disabled={filteredParcels.length === 0}
              onClick={() =>
                exportParcelsToCsv(
                  filteredParcels,
                  `campus_parcels_${getTodayDateKey()}.csv`
                )
              }
              className="inline-flex items-center gap-2 px-4 min-h-[42px] text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {t.allParcels.exportCsv}
            </button>
          </div>
        </div>

        {/* Compact Clickable Courier Filter Cards */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCourierFilter('ALL');
              setPage(1);
            }}
            className={`px-3 min-h-[38px] text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              courierFilter === 'ALL'
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.allParcels.allCouriers}
          </button>

          {sortedCouriers.map((courier) => {
            const active = courierFilter === courier.name;
            return (
              <button
                key={courier.courierId}
                type="button"
                onClick={() => {
                  setCourierFilter(active ? 'ALL' : courier.name);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-2 px-2.5 min-h-[38px] text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-blue-600 bg-blue-50 text-blue-700 font-semibold'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <CourierMark courier={courier} size="sm" />
                <span>{courier.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Parcels Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>
            {interpolate(t.allParcels.showingCount, {
              shown: filteredParcels.length,
              total: parcels.length,
            })}
          </span>
          <span>{t.allParcels.newestFirst}</span>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[...Array(8)].map((_, idx) => (
              <div key={idx} className="h-11 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : paginatedParcels.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              {t.allParcels.noRecords}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-3 px-4 min-h-[38px] text-xs font-semibold text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 cursor-pointer"
              >
                {t.allParcels.clearFilters}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">{t.table.parcelCode}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.table.studentName}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.table.studentId}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.table.courier}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.table.receivedAt}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.table.status}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.table.collectedAt}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.table.registeredBy}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginatedParcels.map((parcel) => (
                  <tr
                    key={parcel.parcelId}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-mono text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {parcel.parcelCode}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onRetrieveStudent(parcel.studentId)}
                        className="font-medium text-slate-900 hover:text-blue-600 cursor-pointer"
                      >
                        {parcel.studentName}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {parcel.studentId}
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
                    <td className="py-3.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {parcel.collectedAt ? (
                        <div>
                          <div>{formatDateTime(parcel.collectedAt)}</div>
                          {parcel.collectedBy && (
                            <div className="text-[11px] text-slate-400">
                              {interpolate(t.allParcels.byActor, { name: parcel.collectedBy })}
                            </div>
                          )}
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {parcel.registeredBy}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {filteredParcels.length > PAGE_SIZE && (
          <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-between bg-slate-50/50">
            <span className="text-xs text-slate-600 tabular-nums">
              {interpolate(t.allParcels.pageOf, { page: safePage, total: totalPages })}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3.5 min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                {t.allParcels.previous}
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3.5 min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                {t.allParcels.next}
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
