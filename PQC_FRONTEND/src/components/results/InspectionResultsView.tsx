import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileJson,
  FileSpreadsheet,
  Info,
  Printer,
} from 'lucide-react';
import type {
  FeatureMeasurement,
  InspectionFileMetadata,
} from '../../types/inspection';
import { resolveFileUrl } from '../../api/pqcApi';
import {
  extractValidMmPerPx,
  formatPhysicalValue,
  formatPixelValue,
  resolvePhysicalDisplayUnit,
  resolvePixelDisplayUnit,
  summarizeFeatureStatuses,
} from '../../utils/inspectionValidation';
import { FeatureStatusIndicator } from '../ui/StatusBadge';
import { useAppTranslation } from '../../i18n/LanguageContext';

export interface CanonicalInspectionViewData {
  inspection_id: string;
  profile: string | null;
  result_status: string | null;
  part_name?: string | null;
  step_file_name?: string | null;
  created_at?: string | null;
  completed_at?: string | null;
  summary: Record<string, unknown> | null;
  report: Record<string, unknown> | null;
  measurements: FeatureMeasurement[];
  files: InspectionFileMetadata[];
}

interface InspectionResultsViewProps {
  data: CanonicalInspectionViewData;
}

export const InspectionResultsView: React.FC<InspectionResultsViewProps> = ({
  data,
}) => {
  const { t, preferences } = useAppTranslation();
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(
    null,
  );
  const mmPerPx = useMemo(() => extractValidMmPerPx(data.report), [data.report]);
  const physicalUnit = resolvePhysicalDisplayUnit(preferences.units, mmPerPx);
  const pixelUnit = resolvePixelDisplayUnit(preferences.units, mmPerPx);

  const imageFiles = useMemo(() => {
    const order: Record<string, number> = {
      ANNOTATED_IMAGE: 0,
      SOURCE_IMAGE: 1,
      DEBUG_IMAGE: 2,
    };
    return data.files
      .filter((f) => f.kind in order && f.content_url)
      .sort((a, b) => (order[a.kind] ?? 99) - (order[b.kind] ?? 99));
  }, [data.files]);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const activeImage = imageFiles[activeImageIdx] ?? imageFiles[0];

  const reportJsonFile = data.files.find((f) => f.kind === 'REPORT_JSON');
  const measurementsCsvFile = data.files.find(
    (f) => f.kind === 'MEASUREMENTS_CSV',
  );
  const sourceDrawingFile = data.files.find((f) => f.kind === 'SOURCE_DRAWING');
  const sourceImageFile = data.files.find((f) => f.kind === 'SOURCE_IMAGE');

  const displayPartName =
    data.part_name ||
    sourceDrawingFile?.original_filename ||
    sourceImageFile?.original_filename ||
    data.inspection_id;

  const displayStepName =
    data.step_file_name ?? sourceDrawingFile?.original_filename ?? null;

  const warnings = useMemo(() => {
    const w = data.report?.warnings;
    return Array.isArray(w) ? w.filter((x): x is string => typeof x === 'string') : [];
  }, [data.report]);

  const notes = useMemo(() => {
    const n = data.report?.notes;
    return Array.isArray(n) ? n.filter((x): x is string => typeof x === 'string') : [];
  }, [data.report]);

  const statusCounts = useMemo(
    () => summarizeFeatureStatuses(data.measurements),
    [data.measurements],
  );

  const CORE_STATUSES = [
    'OK',
    'DETECTED',
    'DEVIATES',
    'MISSING',
    'NOT MEASURED',
  ] as const;

  const extraStatusKeys = useMemo(
    () =>
      Object.keys(statusCounts).filter(
        (key) =>
          !(CORE_STATUSES as readonly string[]).includes(key) &&
          statusCounts[key] > 0,
      ),
    [statusCounts],
  );

  // Extract image-only inspect metrics (in px) if present in report
  const inspectMetrics = useMemo(() => {
    if (!data.report) return null;
    const outline = data.report.outline as Record<string, unknown> | undefined;
    const bore = data.report.bore as Record<string, unknown> | undefined;
    const rim = data.report.outer_rim_fit as Record<string, unknown> | undefined;
    const dimsPx = data.report.dims_px as Record<string, unknown> | undefined;
    const holes = Array.isArray(data.report.holes)
      ? (data.report.holes as Array<Record<string, unknown>>)
      : null;
    if (!outline && !bore && !rim && !dimsPx && !holes) return null;
    return { outline, bore, rim, dimsPx, holes };
  }, [data.report]);

  return (
    <div className="space-y-6">
      {warnings.length > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-[#E5A12A]/45 bg-[#E5A12A]/12 px-4 py-3 text-xs text-[#17232D]"
        >
          <div className="flex items-center gap-2 font-semibold text-[#94620B]">
            <AlertTriangle
              className="h-4 w-4 shrink-0 text-[#E5A12A]"
              aria-hidden="true"
            />
            <span>{t.results.warningsTitle}</span>
          </div>
          <ul className="mt-1.5 list-disc pl-5 space-y-0.5 text-[#455563]">
            {warnings.map((warn, idx) => (
              <li key={idx}>{warn}</li>
            ))}
          </ul>
        </div>
      )}

      {notes.length > 0 && (
        <div
          role="note"
          className="rounded-lg border border-[#3985D6]/35 bg-[#3985D6]/8 px-4 py-3 text-xs text-[#17232D]"
        >
          <div className="flex items-center gap-2 font-semibold text-[#1E4E8C]">
            <Info className="h-4 w-4 shrink-0 text-[#3985D6]" aria-hidden="true" />
            <span>Engine Notes</span>
          </div>
          <ul className="mt-1.5 list-disc pl-5 space-y-0.5 text-[#455563]">
            {notes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Result Header Metadata */}
      <section className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-[#17232D]">
              {t.results.heading}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#647586]">
              <span>
                {t.results.partLabel}:{' '}
                <strong className="font-medium text-[#17232D]">
                  {displayPartName}
                </strong>
              </span>
              {displayStepName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {t.results.stepFileLabel}:{' '}
                    <span className="font-mono text-[#17232D]">
                      {displayStepName}
                    </span>
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                Profile:{' '}
                <span className="font-mono text-[#17232D]">
                  {data.profile ?? 'auto'}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{data.inspection_id}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-lg border border-[#DCE3E8] bg-[#F2F5F7] px-3.5 py-2">
              <span className="block text-[10px] font-medium uppercase tracking-wider text-[#647586]">
                {t.results.verdictLabel}
              </span>
              <div className="mt-1">
                {data.result_status ? (
                  <FeatureStatusIndicator status={data.result_status} />
                ) : (
                  <span className="text-xs font-medium text-[#647586]">
                    {t.results.notAvailable}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 no-print">
              {measurementsCsvFile?.content_url && (
                <a
                  href={resolveFileUrl(measurementsCsvFile.content_url)}
                  download={
                    measurementsCsvFile.original_filename ??
                    'inspection_measurements.csv'
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#DCE3E8] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#17232D] hover:border-[#087E8B] hover:text-[#087E8B] transition-colors"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.results.exportCsv}</span>
                </a>
              )}
              {reportJsonFile?.content_url && (
                <a
                  href={resolveFileUrl(reportJsonFile.content_url)}
                  download={
                    reportJsonFile.original_filename ?? 'inspection_report.json'
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#DCE3E8] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#17232D] hover:border-[#087E8B] hover:text-[#087E8B] transition-colors"
                >
                  <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.results.exportJson}</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#087E8B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#066875] transition-colors"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.results.printReport}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Split: Annotated Image + Feature Measurements or Image-Only Inspect Summary */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Image Viewer */}
        <section className="xl:col-span-5 rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DCE3E8]">
            <h3 className="font-display text-sm font-semibold text-[#17232D]">
              {t.results.annotatedViewTitle}
            </h3>
            {imageFiles.length > 1 && (
              <div className="flex flex-wrap gap-1">
                {imageFiles.map((img, idx) => (
                  <button
                    key={img.file_id}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                      idx === activeImageIdx
                        ? 'bg-[#087E8B] text-white'
                        : 'bg-[#E9EFF2] text-[#455563] hover:text-[#17232D]'
                    }`}
                  >
                    {img.kind.replace('_', ' ')}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative mt-4 flex-1 overflow-hidden rounded-lg border border-[#DCE3E8] bg-[#17232D] min-h-[300px] flex items-center justify-center">
            {activeImage?.content_url ? (
              <img
                src={resolveFileUrl(activeImage.content_url)}
                alt={activeImage.original_filename ?? activeImage.kind}
                className="w-full h-auto max-h-[520px] object-contain"
              />
            ) : (
              <p className="text-xs text-[#8495A5]">
                No annotated image available.
              </p>
            )}
          </div>

          {activeImage?.content_url && (
            <div className="mt-3 flex items-center justify-between text-[11px] text-[#647586]">
              <span className="font-mono truncate">
                {activeImage.original_filename ?? activeImage.kind}
              </span>
              <a
                href={resolveFileUrl(activeImage.content_url)}
                download={activeImage.original_filename ?? 'image.png'}
                className="inline-flex items-center gap-1 text-[#087E8B] hover:underline shrink-0"
              >
                <Download className="h-3 w-3" aria-hidden="true" />
                <span>Download</span>
              </a>
            </div>
          )}
        </section>

        {/* Measurements Table (Drawing Mode) OR Inspect Metrics (Image-Only Mode) */}
        <section className="xl:col-span-7 rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-5 flex flex-col">
          {data.measurements.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DCE3E8]">
                <h3 className="font-display text-sm font-semibold text-[#17232D]">
                  {t.results.featureTableTitle} ({data.measurements.length})
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {CORE_STATUSES.map((st) =>
                    statusCounts[st] > 0 ? (
                      <span
                        key={st}
                        className="rounded bg-[#F2F5F7] px-2 py-0.5 text-[11px] font-mono text-[#17232D]"
                      >
                        {st}: {statusCounts[st]}
                      </span>
                    ) : null,
                  )}
                  {extraStatusKeys.map((st) => (
                    <span
                      key={st}
                      className="rounded bg-[#F2F5F7] px-2 py-0.5 text-[11px] font-mono text-[#17232D]"
                    >
                      {st}: {statusCounts[st]}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCE3E8] text-[11px] font-semibold uppercase tracking-wider text-[#647586]">
                      <th className="py-2 pr-3">Feature</th>
                      <th className="py-2 pr-3">Kind</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Nominal ({physicalUnit})</th>
                      <th className="py-2 pr-3">Measured ({physicalUnit})</th>
                      <th className="py-2 pr-3">Diam Dev ({physicalUnit})</th>
                      <th className="py-2 pr-3">Pos Dev ({physicalUnit})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE3E8]">
                    {data.measurements.map((m) => {
                      const isSelected = selectedFeatureId === m.feature_id;
                      return (
                        <tr
                          key={m.feature_id}
                          onClick={() =>
                            setSelectedFeatureId(isSelected ? null : m.feature_id)
                          }
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#087E8B]/8' : 'hover:bg-[#F2F5F7]'
                          }`}
                        >
                          <td className="py-2.5 pr-3 font-mono font-semibold text-[#17232D]">
                            {m.feature_id}
                          </td>
                          <td className="py-2.5 pr-3 text-[#455563]">
                            {m.kind ?? '—'}
                          </td>
                          <td className="py-2.5 pr-3">
                            <FeatureStatusIndicator status={m.status} />
                          </td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-[#17232D]">
                            {formatPhysicalValue(m.nominal?.d, preferences.units, mmPerPx)}
                          </td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-[#17232D]">
                            {formatPhysicalValue(m.measured?.size, preferences.units, mmPerPx)}
                          </td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-[#17232D]">
                            {formatPhysicalValue(m.diameter_dev_mm, preferences.units, mmPerPx, true)}
                          </td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-[#17232D]">
                            {formatPhysicalValue(m.position_dev_mm, preferences.units, mmPerPx, false)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {preferences.units === 'px' && mmPerPx === null && (
                <p className="mt-3 text-[11px] text-[#647586]">
                  Pixel scale calibration is not present in this report; physical measurements remain in mm.
                </p>
              )}

              {selectedFeatureId && (() => {
                const feat = data.measurements.find(
                  (x) => x.feature_id === selectedFeatureId,
                );
                if (!feat) return null;
                return (
                  <div className="mt-4 rounded-lg border border-[#DCE3E8] bg-[#F2F5F7] p-4 text-xs space-y-1">
                    <p className="font-semibold text-[#17232D]">
                      {feat.feature_id} ({feat.kind ?? 'feature'}) —{' '}
                      {feat.dimension_check ?? feat.status}
                    </p>
                    {feat.note && <p className="text-[#455563]">{feat.note}</p>}
                  </div>
                );
              })()}
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DCE3E8]">
                <h3 className="font-display text-sm font-semibold text-[#17232D]">
                  Drawing-Free Inspection Output ({pixelUnit})
                </h3>
                <span className="rounded bg-[#E9EFF2] px-2 py-0.5 text-[11px] font-mono text-[#455563]">
                  profile: {data.profile ?? 'inspect'}
                </span>
              </div>

              <p className="text-xs text-[#647586]">
                No STEP/DXF drawing was supplied for this run. Measurements below
                reflect the raw engine output with explicit units (no tolerance
                verdict is guessed).
                {mmPerPx === null && preferences.units !== 'px'
                  ? ' No calibration data is present, so uncalibrated measurements remain in pixels (px).'
                  : ''}
              </p>

              {inspectMetrics ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                  {inspectMetrics.outline && (
                    <div className="rounded-lg border border-[#DCE3E8] bg-[#F2F5F7] p-3">
                      <p className="font-semibold text-[#17232D]">Outline</p>
                      <p className="mt-1 text-[#455563]">
                        Shape:{' '}
                        <span className="font-mono">
                          {String(inspectMetrics.outline.shape ?? '—')}
                        </span>
                      </p>
                    </div>
                  )}
                  {inspectMetrics.bore && (
                    <div className="rounded-lg border border-[#DCE3E8] bg-[#F2F5F7] p-3">
                      <p className="font-semibold text-[#17232D]">Central Bore</p>
                      <p className="mt-1 font-mono text-[#455563]">
                        Diameter:{' '}
                        {formatPixelValue(
                          typeof inspectMetrics.bore.d === 'number'
                            ? inspectMetrics.bore.d
                            : null,
                          preferences.units,
                          mmPerPx,
                        )}
                      </p>
                    </div>
                  )}
                  {inspectMetrics.rim && (
                    <div className="rounded-lg border border-[#DCE3E8] bg-[#F2F5F7] p-3">
                      <p className="font-semibold text-[#17232D]">Outer Rim</p>
                      <p className="mt-1 font-mono text-[#455563]">
                        Diameter:{' '}
                        {formatPixelValue(
                          typeof inspectMetrics.rim.d === 'number'
                            ? inspectMetrics.rim.d
                            : null,
                          preferences.units,
                          mmPerPx,
                        )}
                      </p>
                    </div>
                  )}
                  {inspectMetrics.holes && (
                    <div className="rounded-lg border border-[#DCE3E8] bg-[#F2F5F7] p-3">
                      <p className="font-semibold text-[#17232D]">
                        Detected Holes ({inspectMetrics.holes.length})
                      </p>
                      <p className="mt-1 text-[#455563]">
                        Measured in {pixelUnit}; see CSV/JSON downloads for full
                        per-hole table.
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <pre className="max-h-64 overflow-auto rounded-lg border border-[#DCE3E8] bg-[#F2F5F7] p-3 font-mono text-[11px] text-[#17232D]">
                  {JSON.stringify(data.summary ?? {}, null, 2)}
                </pre>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
