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
  FileBarChart2,
  FolderOpen,
  Loader2,
  Search,
  Trash2,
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
import { filterHistoryRecords } from '../../utils/inspectionValidation';
import { FeatureStatusIndicator } from '../../components/ui/StatusBadge';
import {
  CanonicalInspectionViewData,
  InspectionResultsView,
} from '../../components/results/InspectionResultsView';

type ActiveTab = 'history' | 'analysis' | 'reports';

export const HistoryReportsPage: React.FC = () => {
  const { t, effectiveReducedMotion } = useAppTranslation();
  const [activeTab, setActiveTab] = useState<ActiveTab>('history');
  const [records, setRecords] = useState<InspectionHistoryItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailData, setDetailData] =
    useState<CanonicalInspectionViewData | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [verdictFilter, setVerdictFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const refreshList = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const res = await listInspections({ limit: 100 });
      setRecords(res.inspections);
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
  }, []);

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

  const filteredRecords = useMemo(
    () =>
      filterHistoryRecords(records, {
        searchQuery,
        verdictFilter,
        dateFrom,
        dateTo,
      }),
    [records, searchQuery, verdictFilter, dateFrom, dateTo],
  );

  const chartData = useMemo(() => {
    if (!detailData) return [];
    return detailData.measurements
      .filter(
        (m) =>
          m.diameter_dev_mm !== null &&
          m.diameter_dev_mm !== undefined &&
          Number.isFinite(m.diameter_dev_mm),
      )
      .map((m) => ({
        name: m.feature_id,
        deviation: Number((m.diameter_dev_mm ?? 0).toFixed(4)),
        status: m.status,
      }));
  }, [detailData]);

  const handleDeleteOne = async (inspectionId: string) => {
    await deleteInspection(inspectionId);
    await refreshList();
  };

  const handleClearAll = async () => {
    await clearHistory();
    await refreshList();
  };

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

            {records.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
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
      ) : records.length === 0 ? (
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
                      {filteredRecords.map((rec) => {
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
                      })}
                    </tbody>
                  </table>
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
                  Diameter Deviation Analysis (mm)
                </h2>
              </div>
              {chartData.length > 0 ? (
                <div className="h-80 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#DCE3E8" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} unit=" mm" />
                      <Tooltip />
                      <ReferenceLine y={0} stroke="#647586" />
                      <Bar dataKey="deviation" name="Diameter Dev (mm)">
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
    </div>
  );
};
