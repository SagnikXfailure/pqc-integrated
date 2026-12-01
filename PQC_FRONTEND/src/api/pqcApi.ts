import type {
  ApiErrorResponse,
  ClearHistoryResponse,
  DeleteInspectionResponse,
  HealthLiveResponse,
  HealthReadyResponse,
  InspectionFilesResponse,
  InspectionHistoryResponse,
  InspectionMeasurementsResponse,
  InspectionReportResponse,
  InspectionStatusResponse,
  InspectionSubmissionResponse,
} from '../types/inspection';

const RAW_BASE_URL =
  import.meta.env.VITE_INSPECTION_API_BASE_URL || 'http://127.0.0.1:8000';

export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, '');

export class PqcApiError extends Error {
  status: number;
  errorCode: string;

  constructor(status: number, errorCode: string, message: string) {
    super(message);
    this.name = 'PqcApiError';
    this.status = status;
    this.errorCode = errorCode;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, init);
  if (!response.ok) {
    let errorCode = `HTTP_${response.status}`;
    let message = response.statusText || 'Request failed';
    try {
      const body = (await response.json()) as Partial<ApiErrorResponse>;
      if (body.error_code) errorCode = body.error_code;
      if (body.message) message = body.message;
    } catch {
      // Non-JSON error body
    }
    throw new PqcApiError(response.status, errorCode, message);
  }
  return (await response.json()) as T;
}

export function resolveFileUrl(contentUrl: string): string {
  if (!contentUrl) return '';
  if (/^https?:\/\//i.test(contentUrl)) {
    return contentUrl;
  }
  return `${API_BASE_URL}${contentUrl.startsWith('/') ? '' : '/'}${contentUrl}`;
}

export async function checkHealthLive(): Promise<HealthLiveResponse> {
  return requestJson<HealthLiveResponse>('/health/live');
}

export async function checkHealthReady(): Promise<HealthReadyResponse> {
  return requestJson<HealthReadyResponse>('/health/ready');
}

export async function submitInspection(
  image: File,
  drawing?: File | null,
  options?: Record<string, unknown>,
): Promise<InspectionSubmissionResponse> {
  const form = new FormData();
  form.append('image', image);
  if (drawing) {
    form.append('drawing', drawing);
  }
  if (options && Object.keys(options).length > 0) {
    form.append('options', JSON.stringify(options));
  }
  return requestJson<InspectionSubmissionResponse>('/api/v1/inspections', {
    method: 'POST',
    body: form,
  });
}

export async function listInspections(params?: {
  limit?: number;
  offset?: number;
  status?: 'PROCESSING' | 'COMPLETED' | 'FAILED';
  profile?: 'auto' | 'inspect' | 'drawing';
  result_status?: string;
  q?: string;
  date_from?: string;
  date_to?: string;
}): Promise<InspectionHistoryResponse> {
  const search = new URLSearchParams();
  if (params?.limit !== undefined) search.set('limit', String(params.limit));
  if (params?.offset !== undefined) search.set('offset', String(params.offset));
  if (params?.status) search.set('status', params.status);
  if (params?.profile) search.set('profile', params.profile);
  if (params?.result_status) search.set('result_status', params.result_status);
  if (params?.q && params.q.trim()) search.set('q', params.q.trim());
  if (params?.date_from) search.set('date_from', params.date_from);
  if (params?.date_to) search.set('date_to', params.date_to);
  const qs = search.toString();
  return requestJson<InspectionHistoryResponse>(
    `/api/v1/inspections${qs ? `?${qs}` : ''}`,
  );
}

export async function getInspectionStatus(
  inspectionId: string,
): Promise<InspectionStatusResponse> {
  return requestJson<InspectionStatusResponse>(
    `/api/v1/inspections/${encodeURIComponent(inspectionId)}`,
  );
}

export async function getInspectionReport(
  inspectionId: string,
): Promise<InspectionReportResponse> {
  return requestJson<InspectionReportResponse>(
    `/api/v1/inspections/${encodeURIComponent(inspectionId)}/report`,
  );
}

export async function getInspectionMeasurements(
  inspectionId: string,
  params?: { limit?: number; offset?: number },
): Promise<InspectionMeasurementsResponse> {
  const search = new URLSearchParams();
  if (params?.limit !== undefined) search.set('limit', String(params.limit));
  if (params?.offset !== undefined) search.set('offset', String(params.offset));
  const qs = search.toString();
  return requestJson<InspectionMeasurementsResponse>(
    `/api/v1/inspections/${encodeURIComponent(inspectionId)}/measurements${qs ? `?${qs}` : ''}`,
  );
}

export async function getInspectionFiles(
  inspectionId: string,
): Promise<InspectionFilesResponse> {
  return requestJson<InspectionFilesResponse>(
    `/api/v1/inspections/${encodeURIComponent(inspectionId)}/files`,
  );
}

export async function deleteInspection(
  inspectionId: string,
): Promise<DeleteInspectionResponse> {
  return requestJson<DeleteInspectionResponse>(
    `/api/v1/inspections/${encodeURIComponent(inspectionId)}`,
    { method: 'DELETE' },
  );
}

export async function clearHistory(): Promise<ClearHistoryResponse> {
  return requestJson<ClearHistoryResponse>('/api/v1/inspections', {
    method: 'DELETE',
  });
}
