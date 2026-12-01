export type LanguageCode = 'en' | 'kn' | 'hi';

export type CoreFeatureStatus =
  | 'OK'
  | 'DETECTED'
  | 'DEVIATES'
  | 'MISSING'
  | 'NOT MEASURED';

export type FeatureStatus = CoreFeatureStatus | 'UNKNOWN' | (string & {});

export type OverallVerdict = 'PERFECT' | 'NOT CONFIRMED' | 'MISMATCH';

export type CameraPermissionState =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'denied'
  | 'unavailable'
  | 'busy'
  | 'insecure_context'
  | 'error';

export type InspectionStatus = 'PROCESSING' | 'COMPLETED' | 'FAILED';

export type InspectionFileKind =
  | 'SOURCE_IMAGE'
  | 'SOURCE_DRAWING'
  | 'ANNOTATED_IMAGE'
  | 'REPORT_JSON'
  | 'MEASUREMENTS_CSV'
  | 'DEBUG_IMAGE';

export interface InspectionFileMetadata {
  file_id: string;
  kind: InspectionFileKind;
  original_filename: string | null;
  media_type: string | null;
  size_bytes: number | null;
  created_at: string;
  content_url: string | null;
}

export interface FeatureNominal {
  x: number | null;
  y: number | null;
  d: number | null;
}

export interface FeatureMeasured {
  x: number | null;
  y: number | null;
  size: number | null;
}

export interface FeatureMeasurement {
  feature_id: string;
  kind: string | null;
  status: FeatureStatus;
  dimension_check: string | null;
  detected: boolean | null;
  nominal: FeatureNominal | null;
  measured: FeatureMeasured | null;
  position_dev_mm: number | null;
  diameter_dev_mm: number | null;
  rms_mm: number | null;
  max_excess_mm: number | null;
  max_shortfall_mm: number | null;
  fraction_out: number | null;
  edge_found: number | null;
  shape: string | null;
  note: string | null;
}

export interface InspectionSubmissionResponse {
  inspection_id: string;
  status: 'COMPLETED';
  profile: string | null;
  result_status: string | null;
  summary: Record<string, unknown>;
  report: Record<string, unknown> | null;
  measurements: FeatureMeasurement[];
  total_measurements: number;
  measurements_truncated: boolean;
  files: InspectionFileMetadata[];
  status_url: string;
  report_url: string;
  measurements_url: string;
  files_url: string;
  created_at: string;
  started_at: string;
  completed_at: string;
}

export interface InspectionHistoryItem {
  inspection_id: string;
  status: InspectionStatus;
  result_status: string | null;
  profile: string | null;
  part_name: string | null;
  step_file_name: string | null;
  feature_count: number;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  summary: Record<string, unknown> | null;
}

export interface InspectionHistoryResponse {
  inspections: InspectionHistoryItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface InspectionStatusResponse {
  inspection_id: string;
  status: InspectionStatus;
  result_status: string | null;
  profile: string | null;
  summary: Record<string, unknown> | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  error_code: string | null;
  error_message: string | null;
}

export interface InspectionReportResponse {
  inspection_id: string;
  report: Record<string, unknown>;
}

export interface InspectionMeasurementsResponse {
  inspection_id: string;
  measurements: FeatureMeasurement[];
  total: number;
  limit: number;
  offset: number;
}

export interface InspectionFilesResponse {
  files: InspectionFileMetadata[];
}

export interface DeleteInspectionResponse {
  deleted: boolean;
  inspection_id: string;
}

export interface ClearHistoryResponse {
  deleted_count: number;
}

export interface HealthLiveResponse {
  status: string;
}

export interface HealthReadyResponse {
  status: string;
  checks: Record<string, string>;
}

export interface ApiErrorResponse {
  error_code: string;
  message: string;
  details?: Array<{
    location?: Array<string | number> | null;
    error_code: string;
    message: string;
  }> | null;
}

export interface PartImageFile {
  id: string;
  file: File;
  fileName: string;
  fileSizeBytes: number;
  mimeType: 'image/jpeg' | 'image/png';
  source: 'camera' | 'upload';
  previewUrl: string;
  capturedAt: string;
  width?: number;
  height?: number;
}

export type MeasurementUnit = 'mm' | 'in' | 'px';

export interface OperatorPreferences {
  operatorName: string;
  stationLabel: string;
  units: MeasurementUnit;
  reducedMotionOverride: boolean;
}
