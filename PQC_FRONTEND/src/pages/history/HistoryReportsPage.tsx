import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  FileBarChart2,
  FolderOpen,
  Loader2,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAppTranslation } from '../../i18n/LanguageContext';
import {
  clearHistory,
  deleteInspection,
  getInspectionFiles,
  getInspectionMeasurements,
  getInspectionReport,
  listInspections,
} from '../../api/pqcApi';
import type {
  FeatureMeasurement,
  InspectionFileMetadata,
  InspectionHistoryItem,
} from '../../types/inspection';
import {
  convertPhysicalFromMm,
  extractValidMmPerPx,
  resolvePhysicalDisplayUnit,
} from '../../utils/inspectionValidation';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { FeatureStatusIndicator } from '../../components/ui/StatusBadge';
import {
  CanonicalInspectionViewData,
  InspectionResultsView,
} from '../../components/results/InspectionResultsView';

type ActiveTab = 'history' | 'analysis' | 'reports';

const PAGE_SIZE = 20;

export const HistoryReportsPage: React.FC = () => {
  const { t, preferences, effectiveReducedMotion } = useAppTranslation();
  const [activeTab, setActiveTab] = useState<ActiveTab>('history');
  const [records, setRecords] = useState<InspectionHistoryItem[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [page, setPage] = useState(0);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailData, setDetailData] =
    useState<CanonicalInspectionViewData | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [verdictFilter, setVerdictFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    setPage(0);
  }, [debouncedSearch, verdictFilter, dateFrom, dateTo]);

  const hasActiveFilters = Boolean(
    debouncedSearch.trim() || verdictFilter !== 'ALL' || dateFrom || dateTo,
  );

  const dateRangeInvalid = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  const refreshList = useCallback(async () => {
    if (dateRangeInvalid) {
      setRecords([]);
      setTotalRecords(0);
      setListError('Start date must not be after end date.');
      setLoadingList(false);
      return;
    }
    setLoadingList(true);
    setListError(null);
    try {
      const res = await listInspections({
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
        q: debouncedSearch.trim() || undefined,
        result_status: verdictFilter !== 'ALL' ? verdictFilter : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      setRecords(res.inspections);
      setTotalRecords(res.total);
      if (res.inspections.length > 0) {
        setSelectedId((prev) =>
          prev && res.inspections.some((r) => r.inspection_id === prev)
            ? prev
            : res.inspections[0].inspection_id,
        );
      } else {
        setSelectedId(null);
        setDetailData(null);
      }
    } catch (err: unknown) {
      setListError(
        err instanceof Error ? err.message : 'Failed to load inspection history.',
      );
    } finally {
      setLoadingList(false);
    }
  }, [page, debouncedSearch, verdictFilter, dateFrom, dateTo, dateRangeInvalid]);

  useEffect(() => {
    refreshList();
  }, [refreshList]);

  const selectedRecord = useMemo(
    () => records.find((r) => r.inspection_id === selectedId) ?? null,
    [records, selectedId],
  );

  useEffect(() => {
    if (!selectedRecord || selectedRecord.status !== 'COMPLETED') {
      setDetailData(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    Promise.all([
      getInspectionReport(selectedRecord.inspection_id).catch(() => null),
      getInspectionMeasurements(selectedRecord.inspection_id, {
        limit: 500,
      }).catch(() => null),
      getInspectionFiles(selectedRecord.inspection_id).catch(() => null),
    ])
      .then(([repRes, measRes, filesRes]) => {
        if (!active) return;
        const measurements: FeatureMeasurement[] = measRes?.measurements ?? [];
        const files: InspectionFileMetadata[] = filesRes?.files ?? [];
        setDetailData({
          inspection_id: selectedRecord.inspection_id,
          profile: selectedRecord.profile,
          result_status: selectedRecord.result_status,
          part_name: selectedRecord.part_name,
          step_file_name: selectedRecord.step_file_name,
          created_at: selectedRecord.created_at,
          completed_at: selectedRecord.completed_at,
          summary: selectedRecord.summary,
          report: repRes?.report ?? null,
          measurements,
          files,
        });
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [selectedRecord]);

  const detailMmPerPx = useMemo(
    () => extractValidMmPerPx(detailData?.report),
    [detailData?.report],
  );
  const chartUnit = resolvePhysicalDisplayUnit(preferences.units, detailMmPerPx);

  const chartData = useMemo(() => {
    if (!detailData) return [];
    const decimals = chartUnit === 'in' ? 4 : chartUnit === 'px' ? 2 : 4;
    return detailData.measurements
      .filter(
        (m) =>
          m.diameter_dev_mm !== null &&
          m.diameter_dev_mm !== undefined &&
          Number.isFinite(m.diameter_dev_mm),
      )
      .map((m) => {
        const converted = convertPhysicalFromMm(
          m.diameter_dev_mm ?? 0,
          preferences.units,
          detailMmPerPx,
        );
        return {
          name: m.feature_id,
          deviation: Number(converted.value.toFixed(decimals)),
          status: m.status,
        };
      });
  }, [detailData, preferences.units, detailMmPerPx, chartUnit]);

  const handleDeleteOne = async (inspectionId: string) => {
    try {
      await deleteInspection(inspectionId);
      if (records.length === 1 && page > 0) {
        setPage((p) => p - 1);
      } else {
        await refreshList();
      }
    } catch (err: unknown) {
      setListError(
        err instanceof Error ? err.message : 'Failed to delete inspection.',
      );
    }
  };

  const handleConfirmClearAll = async () => {
    setClearingAll(true);
    try {
      await clearHistory();
      setShowClearConfirm(false);
      setPage(0);
      await refreshList();
    } catch (err: unknown) {
      setShowClearConfirm(false);
      setListError(
        err instanceof Error ? err.message : 'Failed to clear history.',
      );
    } finally {
      setClearingAll(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setDebouncedSearch('');
    setVerdictFilter('ALL');
    setDateFrom('');
    setDateTo('');
    setPage(0);
  };

  const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE));
  const rangeStart = totalRecords === 0 ? 0 : page * PAGE_SIZE + 1;
  const rangeEnd = Math.min(totalRecords, (page + 1) * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#17232D]">
              {t.history.title}
            </h1>
            <p className="mt-1 text-sm text-[#455563]">{t.history.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="tablist"
              aria-label="History and Reports sections"
              className="inline-flex rounded-lg bg-[#E9EFF2] p-1"
            >
              {(
                [
                  { id: 'history', label: t.history.tabHistory },
                  { id: 'analysis', label: t.history.tabAnalysis },
                  { id: 'reports', label: t.history.tabReports },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'text-[#17232D]'
                      : 'text-[#455563] hover:text-[#17232D]'
                  }`}
                >
                  {activeTab === tab.id && (
                    <motion.span
                      layoutId={
                        effectiveReducedMotion ? undefined : 'history-tab-pill'
                      }
                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      className="absolute inset-0 rounded-md bg-[#FFFFFF] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              ))}
            </div>

            {(totalRecords > 0 || hasActiveFilters) && (
              <button
                type="button"
                onClick={() => setShowClearConfirm(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#DCE3E8] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#DC5454] hover:border-[#DC5454] whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear History</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {listError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-[#DC5454]/40 bg-[#DC5454]/8 px-4 py-3 text-xs text-[#DC5454]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{listError}</span>
        </div>
      )}

      {loadingList ? (
        <section className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-10 text-center text-sm text-[#647586]">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#087E8B]" />
          <p className="mt-2">Loading inspection history...</p>
        </section>
      ) : totalRecords === 0 && !hasActiveFilters && !listError ? (
        <section className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-8 sm:p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-[#E9EFF2] text-[#647586]">
            <FolderOpen className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold text-[#17232D]">
            {t.history.emptyTitle}
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#647586]">
            {t.history.emptyBody}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/app/inspect"
              className="rounded-md bg-[#087E8B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#066875] transition-colors"
            >
              {t.history.startFirstBtn}
            </Link>
          </div>
        </section>
      ) : (
        <AnimatePresence mode="wait">
          {activeTab === 'history' && (
            <motion.div
              key="tab-history"
              initial={effectiveReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={effectiveReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {/* Search & Filter Bar */}
              <section className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8495A5]"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t.history.searchPlaceholder}
                      className="w-full rounded-md border border-[#DCE3E8] bg-[#F2F5F7] pl-9 pr-3 py-2 text-xs text-[#17232D] focus:border-[#087E8B] focus:bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                  <select
                    value={verdictFilter}
                    onChange={(e) => setVerdictFilter(e.target.value)}
                    className="rounded-md border border-[#DCE3E8] bg-[#F2F5F7] px-3 py-2 text-xs text-[#17232D] focus:border-[#087E8B] focus:bg-[#FFFFFF] focus:outline-none"
                  >
                    <option value="ALL">All Result Statuses</option>
                    <option value="NONE">Image-Only (null)</option>
                    <option value="OK">OK</option>
                    <option value="DETECTED">DETECTED</option>
                    <option value="DEVIATES">DEVIATES</option>
                  </select>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    aria-label="Date from"
                    className="rounded-md border border-[#DCE3E8] bg-[#F2F5F7] px-3 py-2 text-xs text-[#17232D] focus:border-[#087E8B] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    aria-label="Date to"
                    className="rounded-md border border-[#DCE3E8] bg-[#F2F5F7] px-3 py-2 text-xs text-[#17232D] focus:border-[#087E8B] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                </div>
              </section>

              {/* History Table */}
              <section className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#DCE3E8] bg-[#F2F5F7] text-[11px] font-semibold uppercase tracking-wider text-[#647586]">
                        <th className="px-4 py-3">Part</th>
                        <th className="px-4 py-3">STEP / Drawing</th>
                        <th className="px-4 py-3">Profile</th>
                        <th className="px-4 py-3">Result Status</th>
                        <th className="px-4 py-3">Features</th>
                        <th className="px-4 py-3">Created</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE3E8]">
                      {records.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-4 py-8 text-center text-xs text-[#647586]"
                          >
                            <p>No inspections match the active filters.</p>
                            {hasActiveFilters && (
                              <button
                                type="button"
                                onClick={handleResetFilters}
                                className="mt-2 inline-flex items-center gap-1 rounded-md border border-[#DCE3E8] bg-[#F2F5F7] px-3 py-1 text-xs font-medium text-[#17232D] hover:border-[#087E8B]"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                                <span>Clear Filters</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        records.map((rec) => {
                          const active = rec.inspection_id === selectedId;
                          return (
                            <tr
                              key={rec.inspection_id}
                              onClick={() => setSelectedId(rec.inspection_id)}
                              className={`cursor-pointer transition-colors ${
                                active ? 'bg-[#087E8B]/8' : 'hover:bg-[#F2F5F7]'
                              }`}
                            >
                              <td className="px-4 py-3 font-medium text-[#17232D]">
                                <div>{rec.part_name ?? rec.inspection_id}</div>
                                <div className="font-mono text-[10px] text-[#647586]">
                                  {rec.inspection_id}
                                </div>
                              </td>
                              <td className="px-4 py-3 font-mono text-[#455563]">
                                {rec.step_file_name ?? '— (image-only)'}
                              </td>
                              <td className="px-4 py-3 font-mono text-[#455563]">
                                {rec.profile ?? 'auto'}
                              </td>
                              <td className="px-4 py-3">
                                {rec.result_status ? (
                                  <FeatureStatusIndicator
                                    status={rec.result_status}
                                  />
                                ) : (
                                  <span className="text-[#647586]">—</span>
                                )}
                              </td>
                              <td className="px-4 py-3 font-mono tabular-nums text-[#17232D]">
                                {rec.feature_count}
                              </td>
                              <td className="px-4 py-3 text-[#647586] tabular-nums">
                                {new Date(rec.created_at).toLocaleString()}
                              </td>
                              <td
                                className="px-4 py-3 text-right"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteOne(rec.inspection_id)
                                  }
                                  title="Delete inspection"
                                  className="inline-flex items-center gap-1 rounded border border-[#DCE3E8] px-2 py-1 text-[11px] text-[#DC5454] hover:border-[#DC5454]"
                                >
                                  <Trash2
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  <span>Delete</span>
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DCE3E8] bg-[#F2F5F7]/60 px-4 py-3 text-xs text-[#455563]">
                  <span className="tabular-nums">
                    Showing {rangeStart}–{rangeEnd} of {totalRecords} record
                    {totalRecords === 1 ? '' : 's'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={page === 0 || loadingList}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      className="inline-flex items-center gap-1 rounded-md border border-[#DCE3E8] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#17232D] hover:border-[#087E8B] disabled:opacity-45"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Previous</span>
                    </button>
                    <span className="px-2 font-mono text-[11px] tabular-nums">
                      Page {page + 1} of {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page + 1 >= totalPages || loadingList}
                      onClick={() =>
                        setPage((p) => Math.min(totalPages - 1, p + 1))
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#DCE3E8] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#17232D] hover:border-[#087E8B] disabled:opacity-45"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </section>

              {loadingDetail ? (
                <section className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-8 text-center text-xs text-[#647586]">
                  Loading inspection details...
                </section>
              ) : (
                detailData && <InspectionResultsView data={detailData} />
              )}
            </motion.div>
          )}

          {activeTab === 'analysis' && (
            <motion.section
              key="tab-analysis"
              initial={effectiveReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={effectiveReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <FileBarChart2
                  className="h-5 w-5 text-[#087E8B]"
                  aria-hidden="true"
                />
                <h2 className="font-display text-base font-semibold text-[#17232D]">
                  Diameter Deviation Analysis ({chartUnit})
                </h2>
              </div>
              {chartData.length > 0 ? (
                <div className="h-80 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#DCE3E8" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} unit={` ${chartUnit}`} />
                      <Tooltip />
                      <ReferenceLine y={0} stroke="#647586" />
                      <Bar dataKey="deviation" name={`Diameter Dev (${chartUnit})`}>
                        {chartData.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={
                              entry.status === 'OK'
                                ? '#16A36A'
                                : entry.status === 'DETECTED'
                                  ? '#A4B83D'
                                  : '#DC5454'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-xs text-[#647586]">
                  No drawing-mode feature deviations recorded for the selected
                  inspection. Select a drawing-mode inspection to view mm
                  deviation charts.
                </p>
              )}
            </motion.section>
          )}

          {activeTab === 'reports' && detailData && (
            <motion.div
              key="tab-reports"
              initial={effectiveReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={effectiveReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <InspectionResultsView data={detailData} />
            </motion.div>
          )}
        </AnimatePresence>
      )}
      <ConfirmDialog
        open={showClearConfirm}
        title="Clear all inspection history?"
        description="This permanently deletes every persisted inspection record, measurement, report, and stored image artifact from the backend database and storage. This action cannot be undone."
        confirmLabel="Clear All History"
        cancelLabel="Cancel"
        busy={clearingAll}
        onConfirm={handleConfirmClearAll}
        onCancel={() => setShowClearConfirm(false)}
      />
    </div>
  );
};
