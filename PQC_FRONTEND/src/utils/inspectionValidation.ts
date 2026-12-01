import type {
  FeatureMeasurement,
  InspectionHistoryItem,
  MeasurementUnit,
} from '../types/inspection';

export const MM_PER_INCH = 25.4;

export const MAX_STEP_FILE_BYTES = 100 * 1024 * 1024; // 100 MiB (matches backend PQC_MAX_DRAWING_UPLOAD_BYTES)
export const MAX_IMAGE_FILE_BYTES = 25 * 1024 * 1024; // 25 MiB (matches backend PQC_MAX_IMAGE_UPLOAD_BYTES)

export interface FileValidationResult {
  valid: boolean;
  extension?: string;
  reasonCode?:
    | 'EMPTY_FILE'
    | 'DXF_NOT_SUPPORTED'
    | 'UNSUPPORTED_STEP_FORMAT'
    | 'UNSUPPORTED_IMAGE_FORMAT'
    | 'FILE_TOO_LARGE';
}

export function getFileExtension(fileName: string): string {
  const trimmed = fileName.trim().toLowerCase();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot === -1 || lastDot === trimmed.length - 1) {
    return '';
  }
  return trimmed.slice(lastDot);
}

export function validateStepFile(file: {
  name: string;
  size: number;
}): FileValidationResult {
  if (file.size <= 0) {
    return { valid: false, reasonCode: 'EMPTY_FILE' };
  }
  const ext = getFileExtension(file.name);
  if (ext === '.dxf') {
    return { valid: false, extension: ext, reasonCode: 'DXF_NOT_SUPPORTED' };
  }
  if (ext !== '.step' && ext !== '.stp') {
    return {
      valid: false,
      extension: ext,
      reasonCode: 'UNSUPPORTED_STEP_FORMAT',
    };
  }
  if (file.size > MAX_STEP_FILE_BYTES) {
    return { valid: false, extension: ext, reasonCode: 'FILE_TOO_LARGE' };
  }
  return { valid: true, extension: ext };
}

export function validatePartImageFile(file: {
  name: string;
  size: number;
  type?: string;
}): FileValidationResult {
  if (file.size <= 0) {
    return { valid: false, reasonCode: 'EMPTY_FILE' };
  }
  const ext = getFileExtension(file.name);
  const validExt = ext === '.jpg' || ext === '.jpeg' || ext === '.png';
  const validMime =
    !file.type ||
    file.type === 'image/jpeg' ||
    file.type === 'image/jpg' ||
    file.type === 'image/png';

  if (!validExt || !validMime) {
    return {
      valid: false,
      extension: ext,
      reasonCode: 'UNSUPPORTED_IMAGE_FORMAT',
    };
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return { valid: false, extension: ext, reasonCode: 'FILE_TOO_LARGE' };
  }
  return { valid: true, extension: ext };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '—';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatMm(value?: number | null, signed = false): string {
  if (value === undefined || value === null || !Number.isFinite(value)) {
    return '—';
  }
  const fixed = value.toFixed(3);
  if (signed && value > 0) {
    return `+${fixed} mm`;
  }
  return `${fixed} mm`;
}

export function formatPx(value?: number | null): string {
  if (value === undefined || value === null || !Number.isFinite(value)) {
    return '—';
  }
  return `${value.toFixed(2)} px`;
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function extractValidMmPerPx(
  report: Record<string, unknown> | null | undefined,
): number | null {
  if (!report || typeof report !== 'object') {
    return null;
  }
  if (isPositiveFinite(report.mm_per_px)) {
    return report.mm_per_px;
  }
  const calibration = report.calibration as Record<string, unknown> | undefined;
  if (calibration && isPositiveFinite(calibration.mm_per_px)) {
    return calibration.mm_per_px;
  }
  const drawing = report.drawing as Record<string, unknown> | undefined;
  const registration = drawing?.registration as
    | Record<string, unknown>
    | undefined;
  if (registration && isPositiveFinite(registration.mm_per_px)) {
    return registration.mm_per_px;
  }
  return null;
}

export function resolvePhysicalDisplayUnit(
  targetUnit: MeasurementUnit,
  mmPerPx: number | null,
): MeasurementUnit {
  if (targetUnit === 'px') {
    return isPositiveFinite(mmPerPx) ? 'px' : 'mm';
  }
  return targetUnit;
}

export function convertPhysicalFromMm(
  valueMm: number,
  targetUnit: MeasurementUnit,
  mmPerPx: number | null,
): { value: number; unit: MeasurementUnit } {
  const unit = resolvePhysicalDisplayUnit(targetUnit, mmPerPx);
  if (unit === 'in') {
    return { value: valueMm / MM_PER_INCH, unit };
  }
  if (unit === 'px' && isPositiveFinite(mmPerPx)) {
    return { value: valueMm / mmPerPx, unit };
  }
  return { value: valueMm, unit: 'mm' };
}

export function formatPhysicalValue(
  valueMm: number | null | undefined,
  targetUnit: MeasurementUnit,
  mmPerPx: number | null,
  signed = false,
): string {
  if (valueMm === undefined || valueMm === null || !Number.isFinite(valueMm)) {
    return '—';
  }
  const { value, unit } = convertPhysicalFromMm(valueMm, targetUnit, mmPerPx);
  const decimals = unit === 'in' ? 4 : unit === 'px' ? 2 : 3;
  const fixed = value.toFixed(decimals);
  const prefix = signed && value > 0 ? '+' : '';
  return `${prefix}${fixed} ${unit}`;
}

export function resolvePixelDisplayUnit(
  targetUnit: MeasurementUnit,
  mmPerPx: number | null,
): MeasurementUnit {
  if (targetUnit === 'px') {
    return 'px';
  }
  return isPositiveFinite(mmPerPx) ? targetUnit : 'px';
}

export function formatPixelValue(
  valuePx: number | null | undefined,
  targetUnit: MeasurementUnit,
  mmPerPx: number | null,
): string {
  if (valuePx === undefined || valuePx === null || !Number.isFinite(valuePx)) {
    return '—';
  }
  const unit = resolvePixelDisplayUnit(targetUnit, mmPerPx);
  if (unit === 'mm' && isPositiveFinite(mmPerPx)) {
    return `${(valuePx * mmPerPx).toFixed(3)} mm`;
  }
  if (unit === 'in' && isPositiveFinite(mmPerPx)) {
    return `${((valuePx * mmPerPx) / MM_PER_INCH).toFixed(4)} in`;
  }
  return `${valuePx.toFixed(2)} px`;
}

export function summarizeFeatureStatuses(
  features: FeatureMeasurement[],
): Record<string, number> {
  const counts: Record<string, number> = {
    OK: 0,
    DETECTED: 0,
    DEVIATES: 0,
    MISSING: 0,
    'NOT MEASURED': 0,
  };
  for (const feature of features) {
    const key = feature.status || 'UNKNOWN';
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

export function computeDefaultDetectionTolerances(nominalSizeMm: number): {
  detect_position_mm: number;
  detect_size_mm: number;
} {
  const half = Math.max(0, nominalSizeMm) / 2;
  return {
    detect_position_mm: Number(Math.max(1.0, half).toFixed(3)),
    detect_size_mm: Number(Math.max(1.5, half).toFixed(3)),
  };
}

export function filterHistoryRecords(
  records: InspectionHistoryItem[],
  options: {
    searchQuery?: string;
    verdictFilter?: string;
    dateFrom?: string;
    dateTo?: string;
  },
): InspectionHistoryItem[] {
  const query = (options.searchQuery ?? '').trim().toLowerCase();
  const verdict = options.verdictFilter ?? 'ALL';
  const fromTime = options.dateFrom ? Date.parse(options.dateFrom) : NaN;
  const toTime = options.dateTo
    ? Date.parse(`${options.dateTo}T23:59:59.999Z`)
    : NaN;

  return records.filter((rec) => {
    if (query) {
      const hay =
        `${rec.inspection_id} ${rec.part_name ?? ''} ${rec.step_file_name ?? ''} ${rec.profile ?? ''}`.toLowerCase();
      if (!hay.includes(query)) {
        return false;
      }
    }
    if (verdict !== 'ALL' && (rec.result_status ?? 'NONE') !== verdict) {
      return false;
    }
    const recTime = Date.parse(rec.created_at);
    if (!Number.isNaN(fromTime) && (Number.isNaN(recTime) || recTime < fromTime)) {
      return false;
    }
    if (!Number.isNaN(toTime) && (Number.isNaN(recTime) || recTime > toTime)) {
      return false;
    }
    return true;
  });
}

function escapeCsvCell(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildMeasurementsCsvReport(
  inspectionId: string,
  measurements: FeatureMeasurement[],
  resultStatus?: string | null,
): string {
  const headers = [
    'Inspection ID',
    'Result Status',
    'Feature ID',
    'Kind',
    'Status',
    'Dimension Check',
    'Nominal Size (mm)',
    'Measured Size (mm)',
    'Diameter Dev (mm)',
    'Position Dev (mm)',
    'Note',
  ];

  const rows = measurements.map((m) => [
    inspectionId,
    resultStatus ?? 'Not available',
    m.feature_id,
    m.kind ?? '',
    m.status,
    m.dimension_check ?? '',
    m.nominal?.d != null ? m.nominal.d.toFixed(3) : '',
    m.measured?.size != null ? m.measured.size.toFixed(3) : '',
    m.diameter_dev_mm != null ? m.diameter_dev_mm.toFixed(3) : '',
    m.position_dev_mm != null ? m.position_dev_mm.toFixed(3) : '',
    m.note ?? '',
  ]);

  return [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(String(cell))).join(','))
    .join('\n');
}
