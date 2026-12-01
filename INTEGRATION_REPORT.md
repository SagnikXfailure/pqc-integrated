# PQC Traditional Integration Report

## Stage 1 Report

**Integration Strategy:** Traditional Integration ONLY (no adaptive layer, translation middleware, or response-remapping wrapper).  
**Stage 1 Scope:** Environment setup, dependency installation, health checks, and full codebase/contract audit.

---

### 1. Environment & Dependencies

| Component | Tool / File | Version / Status | Details |
|---|---|---|---|
| **OS / Shell** | Windows / PowerShell | Verified | All commands executed in Windows PowerShell |
| **Python** | System Python | `3.13.1` | Used to create `pqc-backend/.venv` |
| **Backend `.venv`** | `pqc-backend/.venv` | Created & Active | `pip` upgraded from `24.3.1` to `26.3` |
| **Backend Core** | `pqc-backend/requirements.txt` | **Installed** | `opencv-python-headless==5.1.0.95`, `numpy==2.5.5`, `pillow==13.0.0`, `ezdxf==1.4.5` |
| **Backend API** | `pqc-backend/requirements-api.txt` | **Installed** | `fastapi==0.165.0`, `uvicorn==0.55.0`, `python-multipart==0.0.34`, `SQLAlchemy==2.1.9`, `psycopg==3.3.9`, `psycopg-binary==3.3.9`, `alembic==1.20.1`, `pydantic-settings==2.16.3`, `httpx==0.29.0` |
| **Backend STEP/CAD** | `pqc-backend/requirements-step.txt` | **Installed** | `cadquery-ocp==8.0.1.1.0` (cp313 win_amd64 wheel), `cadquery-ocp-proxy==8.0.1.1.0`, `vtk==9.6.2`, `matplotlib==3.11.2` |
| **Node.js / npm** | System Node / npm | `v24.14.0` / `11.12.1` | Required `NODE_OPTIONS="--use-system-ca"` for npm registry TLS verification |
| **Frontend Packages** | `PQC_FRONTEND/package.json` | **Installed** (`--legacy-peer-deps`) | 232 packages installed (`react@19.3.1`, `react-dom@19.3.1`, `recharts@3.11.3`, `vite@8.4.0`, `typescript@7.0.2`, etc.) |
| **`react-is`** | Required by `recharts` | **Installed** (`--legacy-peer-deps`) | Was missing from `package.json`; installed via `npm install react-is --legacy-peer-deps` |
| **Frontend `.env`** | `PQC_FRONTEND/.env` | **Created** | Created from `.env.example` with `APP_URL="http://127.0.0.1:8000"` and `VITE_INSPECTION_API_BASE_URL="http://127.0.0.1:8000"` |

---

### 2. Server Startup Commands & Ports

#### Backend (`pqc-backend`)
- **FastAPI Entry Point:** `pqc-backend/backend/partvision_backend/main.py` (`app`)
- **Startup Command (from `pqc-backend`):**
  ```powershell
  .\.venv\Scripts\Activate.ps1
  $env:PYTHONPATH = ".;backend"
  python -m uvicorn partvision_backend.main:app --host 127.0.0.1 --port 8000
  ```
- **Verified Endpoints on Boot:**
  - `GET http://127.0.0.1:8000/health/live` -> `200 {"status":"live"}`
  - `GET http://127.0.0.1:8000/openapi.json` -> `200` (22,435 bytes)
  - `GET http://127.0.0.1:8000/docs` -> `200`

#### Frontend (`PQC_FRONTEND`)
- **Startup Command (from `PQC_FRONTEND`):**
  ```powershell
  npm run dev
  ```
- **Port & Proxy Configuration:**
  - `PQC_FRONTEND/package.json` `"dev"` script runs `vite --port=3000 --host=0.0.0.0` (port **3000**).
  - `PQC_FRONTEND/vite.config.ts` does **not** set `server.port` (Vite default would be `5173` if `npx vite` is run directly) and defines **no** `server.proxy` rules.

---

### 3. Syntax & Build Health

- **Backend Python Syntax Check (`python -m compileall -q -x "\.venv" .` inside `pqc-backend`):**
  - Exit code: `0` (clean, zero `SyntaxError` or `IndentationError`).
- **Frontend TypeScript Check (`npx tsc --noEmit` inside `PQC_FRONTEND`):**
  - Exit code: `0` (clean, zero TypeScript errors).

---

### 4. Current Backend Endpoints vs. Frontend Expectations

#### A. Existing Backend Endpoints (`pqc-backend`)

| Method & Path | Request Format | Response JSON / Content | Notes |
|---|---|---|---|
| `GET /health/live` | None | `{"status": "live"}` | Liveness probe |
| `GET /health/ready` | None | `{"status": "ready", "checks": {"database": "available"}}` (or `503`) | Checks PostgreSQL via SQLAlchemy |
| `POST /api/v1/inspections` | `multipart/form-data`: `image` (required `.jpg/.jpeg/.png`), `drawing` (optional `.dxf/.json/.step/.stp`), `options` (optional JSON string matching `InspectionOptions`) | `InspectionSubmissionResponse` (`200` synchronous): `inspection_id`, `status: "COMPLETED"`, `profile`, `result_status`, `summary`, `report`, `measurements`, `total_measurements`, `measurements_truncated`, `files` (`InspectionFileMetadata[]`), `status_url`, `report_url`, `measurements_url`, `files_url`, `created_at`, `started_at`, `completed_at` | Synchronous execution in spawned child process; persists to PostgreSQL |
| `GET /api/v1/inspections` | Query: `limit` (1–100, default 20), `offset` (>=0), `status`, `profile`, `result_status` | `InspectionHistoryResponse`: `inspections` (`InspectionHistoryItem[]`), `total`, `limit`, `offset` | Paginated history list |
| `GET /api/v1/inspections/{inspection_id}` | Path: `UUID` | `InspectionStatusResponse`: `inspection_id`, `status` (`PROCESSING\|COMPLETED\|FAILED`), `result_status`, `profile`, `summary`, `created_at`, `started_at`, `completed_at`, `error_code`, `error_message` | Status lookup |
| `GET /api/v1/inspections/{inspection_id}/report` | Path: `UUID` | `InspectionReportResponse`: `inspection_id`, `report` (`dict`) | Returns `409` if not `COMPLETED` |
| `GET /api/v1/inspections/{inspection_id}/measurements` | Path: `UUID`, Query: `limit` (1–1000, default 100), `offset` | `InspectionMeasurementsResponse`: `inspection_id`, `measurements` (`FeatureMeasurement[]`), `total`, `limit`, `offset` | Returns `409` if not `COMPLETED` |
| `GET /api/v1/inspections/{inspection_id}/files` | Path: `UUID` | `InspectionFilesResponse`: `files` (`InspectionFileMetadata[]`) | Lists source & generated files |
| `GET /api/v1/inspections/{inspection_id}/files/{file_id}/content` | Path: `UUID`, `UUID` | Binary `FileResponse` (`content_disposition_type="attachment"`) | Serves `SOURCE_IMAGE`, `SOURCE_DRAWING`, `ANNOTATED_IMAGE`, `REPORT_JSON`, `MEASUREMENTS_CSV`, `DEBUG_IMAGE` |

#### B. Frontend Expectations vs. Backend Contract (`PQC_FRONTEND`)

Note: `PQC_FRONTEND/src/api/` does not exist yet; all pages (`NewInspectionPage.tsx`, `HistoryReportsPage.tsx`, `DashboardPage.tsx`, `SettingsPage.tsx`) call `inspectionProvider` (`src/data/providers/inspectionProvider.ts`), currently backed by `MockInspectionProvider`.

| Frontend Flow / Page | Current Frontend Contract (`InspectionDataProvider` / `src/types/inspection.ts`) | Backend Reality (`pqc-backend`) | Canonical Gap / Mismatch |
|---|---|---|---|
| **Stage 1: STEP Upload** (`NewInspectionPage.tsx`) | `uploadStepModel(file: File, signal?)` expects standalone STEP upload returning `ApiResult<StepReferenceFile>` (`id`, `fileName`, `fileSizeBytes`, `extension`, `uploadedAt`, `uploadMode`). Enforces `.step`/`.stp` up to `100 MB` (`MAX_STEP_FILE_BYTES`). | **No standalone STEP upload endpoint.** `drawing` is submitted together with `image` in `POST /api/v1/inspections`. Backend `max_drawing_upload_bytes` defaults to `50 MB`. | Frontend must either hold the `File` in memory until Stage 3 submission to `POST /api/v1/inspections` (or add a backend upload endpoint if needed) and align max size (`50 MB` vs `100 MB`). |
| **Stage 2/3: Submit Inspection** (`NewInspectionPage.tsx`) | `submitInspectionJob(stepRef, partImage)` expects async `InspectionJob` (`jobId`, `state: 'processing' \| 'awaiting_backend' \| 'completed' \| ...`, `progressPercent?`). Fabricates `module_background_reference.step` if no STEP file was uploaded. | `POST /api/v1/inspections` is **synchronous** (`status: "COMPLETED"` on `200`), taking `multipart/form-data` (`image`, optional `drawing`, optional `options`). | Async job polling model vs synchronous `200` response; frontend `PartImageFile` only stores `previewUrl` (blob URL), not the raw `File`/`Blob` needed for `FormData` upload. |
| **Results View** (`InspectionResultsView.tsx`, `NewInspectionPage.tsx`) | Expects `InspectionResult`: `inspectionId`, `jobId`, `partName`, `stepReference`, `verdict` (`'PERFECT' \| 'NOT CONFIRMED' \| 'MISMATCH'`), `features` (`InspectionFeatureResult[]`), `annotatedImages` (`InspectionAnnotatedImage[]`), `tolerance`, `warnings`, `guardBandNote`, `softWallNote`. | Returns `InspectionSubmissionResponse` with `inspection_id`, `status`, `profile`, `result_status` (often `null` unless set), `summary`, `report` (raw engine dict), `measurements` (`FeatureMeasurement[]`), `files` (`content_url` with `attachment` disposition). | **Field-by-field mismatches:** `inspection_id` vs `inspectionId`; `measurements` (`feature_id`, `kind`, `nominal: {x,y,d}`, `measured: {x,y,size}`, `position_dev_mm`, `diameter_dev_mm`) vs `features` (`id`, `markerId`, `name`, `featureType`, `nominalMm`, `measuredMm`, `deviationMm`, `dimensionalToleranceMm`, `detectionToleranceMm`, `measurementUncertaintyMm`, `guardBandCantVerify`, `position: {x,y,radius,unit}`); `annotatedImages` vs `files[].content_url` (and `attachment` header). |
| **History & Dashboard** (`HistoryReportsPage.tsx`, `DashboardPage.tsx`) | `listHistoryRecords()` expects `InspectionHistoryRecord[]` (`inspectionId`, `partName`, `stepFileName`, `inspectedAt`, `verdict`, `featureCount`, `isDemoData`, `result: InspectionResult`). `clearHistoryRecords()` expects deletion. | `GET /api/v1/inspections` returns `{ inspections: InspectionHistoryItem[], total, limit, offset }` (summary only, no embedded `result` or `featureCount` or `stepFileName`). **No `DELETE` endpoint** exists. | History list item lacks `partName`, `stepFileName`, `featureCount`, `verdict`, and embedded `result`; no backend clear/delete endpoint. |
| **Settings** (`SettingsPage.tsx`) | Local-only `localStorage` (`operatorName`, `stationLabel`, `units: 'mm'`, `reducedMotionOverride`, `language`) + `clearHistoryRecords()`. | No backend settings endpoints; engine options (`tol`, `pos_tol`, `detect_pos_tol`, `detect_size_tol`, `profile`, `shape`, `segmentation`, `mirror`, etc.) are passed per-request in `options` JSON. | Align if tolerance/engine options are exposed in Settings or New Inspection. |

#### C. Image-Only Inspection Support (Without STEP File)
- **Backend:** **Supported.** In `pqc-backend/backend/partvision_backend/api/v1/inspections.py`, `drawing` is optional (`FormFile(default=None)`). When `drawing` is omitted and `options.profile` is `"auto"` (default) or `"inspect"`, `partvision/api.py` runs the drawing-free `inspect` pipeline (`part → outline → bore → round_rim → bolt_circle → rim_notches → rings → holes → patterns → pockets → scale → ratios`). It only rejects with `422 INVALID_OPTIONS` if `options.profile == "drawing"` without a `drawing` file.
- **Frontend:** Currently `NewInspectionPage.tsx` fabricates a dummy `StepReferenceFile` (`module_background_reference.step`) when none is selected. For Stage 2/3 traditional integration, `drawing` should simply be omitted when no STEP file is selected.

---

### 5. Blockers & Ready-for-Stage-2 Checklist

1. **PostgreSQL Database Required:** `pqc-backend` defaults to `postgresql+psycopg://pqc_app:replace-this-password@127.0.0.1:5432/partvision`. Stage 2 must verify PostgreSQL is running, configure `pqc-backend/.env` (`PQC_DATABASE_URL`, `PQC_DATA_DIR`), and run `alembic upgrade head` so `/health/ready` and `/api/v1/inspections` work.
2. **CORS Configuration:** `Settings.cors_origins` in `pqc-backend/backend/partvision_backend/settings.py` defaults to `[]` (no `CORSMiddleware` added). Stage 2 must set `PQC_CORS_ORIGINS=http://127.0.0.1:3000,http://localhost:3000,http://127.0.0.1:5173,http://localhost:5173` (or configure Vite `server.proxy` for `/api` and `/health`).
3. **Port Alignment:** `package.json` `"dev"` uses port `3000`, while `vite.config.ts` leaves `server.port` unset (`5173` default). Standardize on port `3000` (or `5173`) across CORS and docs.
4. **Canonical Contract Alignment (Stage 2 & 3):**
   - Align `POST /api/v1/inspections` request/response and `PQC_FRONTEND` types/provider directly (no adapter/wrapper layer).
   - Ensure `PartCapturePanel` / `NewInspectionPage` retains the raw `File`/`Blob` for both `image` and optional `drawing` so `FormData` can be posted directly.
   - Ensure `ANNOTATED_IMAGE` can be displayed inline in `<img>` (check `Content-Disposition` or `content_url` handling) and `GET /api/v1/inspections` + detail fetches supply what `HistoryReportsPage` and `DashboardPage` render.
5. **Upload Size Limit Alignment:** Backend `max_drawing_upload_bytes` defaults to `50 MB`, while frontend `MAX_STEP_FILE_BYTES` is `100 MB` (and `max_image_upload_bytes` is `20 MB` vs frontend `25 MB`). Align limits in Stage 2.


---

## Stage 2 Report

**Scope:** Backend Database, Canonical API & Integrity Alignment (`pqc-backend`).  
**Strategy:** Traditional Integration ONLY (direct alignment of FastAPI routes, Pydantic schemas, persistence, and engine outputs; no adaptive layer).

### 1. Files Modified / Created in `pqc-backend`

- `pqc-backend/.env` *(created)*: Configured `PQC_DATABASE_URL`, `PQC_DATA_DIR` (`C:\Users\Varalakshmi\OneDrive\Desktop\pqcanti\pqc-backend-data`, outside `pqc-backend` repo root), `PQC_CORS_ORIGINS`, and aligned upload limits (`25 MiB` image / `100 MiB` drawing).
- `pqc-backend/backend/partvision_backend/settings.py`: Updated default `max_image_upload_bytes` to `25 * 1024 * 1024` (25 MiB) and `max_drawing_upload_bytes` to `100 * 1024 * 1024` (100 MiB).
- `pqc-backend/backend/partvision_backend/main.py`: Added `"DELETE"` to `CORSMiddleware` `allow_methods` (`["GET", "POST", "DELETE", "OPTIONS"]`).
- `pqc-backend/backend/partvision_backend/api/v1/schemas.py`: Enriched `InspectionHistoryItem` with `part_name`, `step_file_name`, and `feature_count`; added `DeleteInspectionResponse` and `ClearHistoryResponse`.
- `pqc-backend/backend/partvision_backend/api/v1/read_inspections.py`:
  - Updated `GET /api/v1/inspections/{inspection_id}/files/{file_id}/content` to serve `ANNOTATED_IMAGE`, `SOURCE_IMAGE`, and `DEBUG_IMAGE` with `content_disposition_type="inline"` (keeping `REPORT_JSON` and `MEASUREMENTS_CSV` as `"attachment"`).
  - Enriched `GET /api/v1/inspections` with `part_name`, `step_file_name`, and `feature_count` queried from `File` and `InspectionFeatureResult`.
  - Added `DELETE /api/v1/inspections/{inspection_id}` and `DELETE /api/v1/inspections` with `409` guard if `PROCESSING` and disk cleanup.
- `pqc-backend/backend/partvision_backend/storage.py`: Added `FileStorage.delete_inspection_dir(inspection_id)` for safe UUID-scoped directory removal.
- `pqc-backend/partvision/drawing_check/features.py`: Updated `check_hole_feature` to populate `measured: {"x": float, "y": float, "size": float}` (in mm) while keeping `position_dev_mm` and `diameter_dev_mm` separate.

### 2. Database & CORS Status

- **Alembic Migration (`alembic -c backend\alembic.ini upgrade head`):**
  - Applied `0001_backend_schema` -> `0002_inspection_job_leases` -> `0003_synchronous_inspections` cleanly against PostgreSQL (`127.0.0.1:5432/partvision`).
- **Readiness Probe (`GET /health/ready`):**
  - `200 OK`: `{"status": "ready", "checks": {"database": "available"}}`
- **Active `PQC_CORS_ORIGINS`:**
  - `http://127.0.0.1:3000,http://localhost:3000,http://127.0.0.1:5173,http://localhost:5173`
  - Allowed methods: `GET`, `POST`, `DELETE`, `OPTIONS`.

### 3. Final Canonical API Reference

| Method | Path | Request Payload | Response Model |
|---|---|---|---|
| `GET` | `/health/live` | None | `{"status": "live"}` |
| `GET` | `/health/ready` | None | `{"status": "ready", "checks": {"database": "available"}}` |
| `POST` | `/api/v1/inspections` | `multipart/form-data`: `image` (required `.jpg/.jpeg/.png`), `drawing` (optional `.dxf/.json/.step/.stp`), `options` (optional JSON string) | `InspectionSubmissionResponse` (`200`) |
| `GET` | `/api/v1/inspections` | Query: `limit`, `offset`, `status`, `profile`, `result_status` | `InspectionHistoryResponse` (`200`) |
| `GET` | `/api/v1/inspections/{inspection_id}` | Path: `inspection_id: UUID` | `InspectionStatusResponse` (`200`) |
| `GET` | `/api/v1/inspections/{inspection_id}/report` | Path: `inspection_id: UUID` | `InspectionReportResponse` (`200`) |
| `GET` | `/api/v1/inspections/{inspection_id}/measurements` | Path: `inspection_id: UUID`, Query: `limit`, `offset` | `InspectionMeasurementsResponse` (`200`) |
| `GET` | `/api/v1/inspections/{inspection_id}/files` | Path: `inspection_id: UUID` | `InspectionFilesResponse` (`200`) |
| `GET` | `/api/v1/inspections/{inspection_id}/files/{file_id}/content` | Path: `inspection_id: UUID`, `file_id: UUID` | Binary `FileResponse` (`inline` for images, `attachment` for CSV/JSON) |
| `DELETE` | `/api/v1/inspections/{inspection_id}` | Path: `inspection_id: UUID` | `DeleteInspectionResponse` (`200`) |
| `DELETE` | `/api/v1/inspections` | None | `ClearHistoryResponse` (`200`) |

### 4. Locked Canonical JSON Schema (For Stage 3 Frontend Alignment)

#### `InspectionSubmissionResponse`
```json
{
  "inspection_id": "uuid",
  "status": "COMPLETED",
  "profile": "inspect | drawing | null",
  "result_status": "string | null",
  "summary": { "warnings_count": 0 },
  "report": { "...": "engine report dict | null" },
  "measurements": [
    { "...": "FeatureMeasurement dict (when drawing mode)" }
  ],
  "total_measurements": 0,
  "measurements_truncated": false,
  "files": ["InspectionFileMetadata"],
  "status_url": "/api/v1/inspections/{inspection_id}",
  "report_url": "/api/v1/inspections/{inspection_id}/report",
  "measurements_url": "/api/v1/inspections/{inspection_id}/measurements",
  "files_url": "/api/v1/inspections/{inspection_id}/files",
  "created_at": "ISO-8601 UTC",
  "started_at": "ISO-8601 UTC",
  "completed_at": "ISO-8601 UTC"
}
```

#### `InspectionHistoryItem`
```json
{
  "inspection_id": "uuid",
  "status": "PROCESSING | COMPLETED | FAILED",
  "result_status": "string | null",
  "profile": "inspect | drawing | auto | null",
  "part_name": "string | null",
  "step_file_name": "string | null",
  "feature_count": 0,
  "created_at": "ISO-8601 UTC",
  "started_at": "ISO-8601 UTC | null",
  "completed_at": "ISO-8601 UTC | null",
  "summary": { "warnings_count": 0 }
}
```

#### `FeatureMeasurement`
```json
{
  "feature_id": "string",
  "kind": "string | null",
  "status": "string",
  "dimension_check": "string | null",
  "detected": "boolean | null",
  "nominal": { "x": "number | null", "y": "number | null", "d": "number | null" },
  "measured": { "x": "number | null", "y": "number | null", "size": "number | null" },
  "position_dev_mm": "number | null",
  "diameter_dev_mm": "number | null",
  "rms_mm": "number | null",
  "max_excess_mm": "number | null",
  "max_shortfall_mm": "number | null",
  "fraction_out": "number | null",
  "edge_found": "number | null",
  "shape": "string | null",
  "note": "string | null"
}
```

#### `InspectionFileMetadata`
```json
{
  "file_id": "uuid",
  "kind": "SOURCE_IMAGE | SOURCE_DRAWING | ANNOTATED_IMAGE | REPORT_JSON | MEASUREMENTS_CSV | DEBUG_IMAGE",
  "original_filename": "string | null",
  "media_type": "string | null",
  "size_bytes": "number | null",
  "created_at": "ISO-8601 UTC",
  "content_url": "/api/v1/inspections/{inspection_id}/files/{file_id}/content"
}
```

### 5. Live Test Results

| Check | Result | Observed Output |
|---|---|---|
| `GET /health/live` | **PASS** | `200 {"status": "live"}` |
| `GET /health/ready` | **PASS** | `200 {"status": "ready", "checks": {"database": "available"}}` |
| `POST /api/v1/inspections` (`photo1.jpeg`, image-only) | **PASS** | `200`, `profile: "inspect"`, `result_status: null`, `files`: 4 artifacts |
| `GET .../files/{id}/content` (`ANNOTATED_IMAGE`) | **PASS** | `200`, `Content-Disposition: inline; filename="inspection_annotated.png"`, `image/png`, `479645` bytes |
| `POST /api/v1/inspections` (`photo7.png`, image-only) | **PASS** | `200`, `profile: "inspect"` |
| `GET /api/v1/inspections` | **PASS** | `200`, `total: 2`, both items include `part_name`, `step_file_name: null`, `feature_count: 0`, `summary` |
| `DELETE /api/v1/inspections` + re-check `GET` | **PASS** | `200 {"deleted_count": 2}`, subsequent `GET` returned `total: 0` |

#### Compact Verified JSON Snippet (`photo1.jpeg`)
```json
{
  "inspection_id": "d50e0e0e-e8e3-44fd-af41-3e384e00462e",
  "status": "COMPLETED",
  "profile": "inspect",
  "result_status": null,
  "summary": {
    "warnings_count": 2
  },
  "total_measurements": 0,
  "measurements_truncated": false,
  "status_url": "/api/v1/inspections/d50e0e0e-e8e3-44fd-af41-3e384e00462e",
  "report_url": "/api/v1/inspections/d50e0e0e-e8e3-44fd-af41-3e384e00462e/report",
  "measurements_url": "/api/v1/inspections/d50e0e0e-e8e3-44fd-af41-3e384e00462e/measurements",
  "files_url": "/api/v1/inspections/d50e0e0e-e8e3-44fd-af41-3e384e00462e/files",
  "files": [
    {
      "file_id": "195b8008-aa75-47d6-8cf2-0709f96873be",
      "kind": "SOURCE_IMAGE",
      "original_filename": "photo1.jpeg",
      "media_type": "image/jpeg",
      "size_bytes": 1768989,
      "created_at": "2026-12-01T11:27:19.044938Z",
      "content_url": "/api/v1/inspections/d50e0e0e-e8e3-44fd-af41-3e384e00462e/files/195b8008-aa75-47d6-8cf2-0709f96873be/content"
    },
    {
      "file_id": "3b8d9868-1305-4138-80f5-8da8f62f78e8",
      "kind": "ANNOTATED_IMAGE",
      "original_filename": "inspection_annotated.png",
      "media_type": "image/png",
      "size_bytes": 479645,
      "created_at": "2026-12-01T11:27:24.849807Z",
      "content_url": "/api/v1/inspections/d50e0e0e-e8e3-44fd-af41-3e384e00462e/files/3b8d9868-1305-4138-80f5-8da8f62f78e8/content"
    },
    {
      "file_id": "bc18ee3f-ef4b-45c4-af4f-a92a25fd2ae4",
      "kind": "MEASUREMENTS_CSV",
      "original_filename": "inspection_measurements.csv",
      "media_type": "text/csv",
      "size_bytes": 467,
      "created_at": "2026-12-01T11:27:24.849807Z",
      "content_url": "/api/v1/inspections/d50e0e0e-e8e3-44fd-af41-3e384e00462e/files/bc18ee3f-ef4b-45c4-af4f-a92a25fd2ae4/content"
    },
    {
      "file_id": "a7b4f699-a916-4e11-ab08-19ed140e8297",
      "kind": "REPORT_JSON",
      "original_filename": "inspection_report.json",
      "media_type": "application/json",
      "size_bytes": 8084,
      "created_at": "2026-12-01T11:27:24.849807Z",
      "content_url": "/api/v1/inspections/d50e0e0e-e8e3-44fd-af41-3e384e00462e/files/a7b4f699-a916-4e11-ab08-19ed140e8297/content"
    }
  ]
}
```


---

## Stage 3 Report

**Scope:** Direct Frontend Wiring & Mock Data Removal (`PQC_FRONTEND`).  
**Strategy:** Traditional Integration ONLY (direct canonical JSON consumption via `src/api/pqcApi.ts`; zero adaptive layer or response-remapping wrapper).

### 1. Files Created, Modified, and Deleted in `PQC_FRONTEND`

- **Created:**
  - `PQC_FRONTEND/src/api/pqcApi.ts`: Direct `fetch` client reading `VITE_INSPECTION_API_BASE_URL` (default `http://127.0.0.1:8000`) with `checkHealthLive`, `checkHealthReady`, `submitInspection`, `listInspections`, `getInspectionStatus`, `getInspectionReport`, `getInspectionMeasurements`, `getInspectionFiles`, `deleteInspection`, `clearHistory`, and `resolveFileUrl`.
- **Deleted:**
  - `PQC_FRONTEND/src/data/` (including `src/data/providers/inspectionProvider.ts` and `MockInspectionProvider`)
  - `PQC_FRONTEND/src/mocks/` (including `src/mocks/demoInspectionData.ts`)
  - Verified `MockRefCount: 0` across all `src/**/*.ts` and `src/**/*.tsx`.
- **Modified:**
  - `PQC_FRONTEND/src/types/inspection.ts`: Replaced legacy mock types with exact Stage 2 canonical interfaces (`InspectionSubmissionResponse`, `InspectionHistoryItem`, `InspectionHistoryResponse`, `FeatureMeasurement`, `InspectionFileMetadata`, `DeleteInspectionResponse`, `ClearHistoryResponse`, `HealthLiveResponse`, `HealthReadyResponse`, `ApiErrorResponse`), and updated `PartImageFile` to retain the raw `File` object.
  - `PQC_FRONTEND/src/components/inspection/PartCapturePanel.tsx`: Retains raw `File` on camera capture, sample capture, and file upload; replaced `stepReference` prop with optional `stepFile: File | null`.
  - `PQC_FRONTEND/src/components/results/InspectionResultsView.tsx`: Renders `ANNOTATED_IMAGE` / `SOURCE_IMAGE` / `DEBUG_IMAGE` inline via `resolveFileUrl(content_url)`, provides `REPORT_JSON` and `MEASUREMENTS_CSV` download links, displays `FeatureMeasurement` rows with separate `diameter_dev_mm` and `position_dev_mm` in `mm`, and renders pixel-unit (`px`) engine metrics in image-only mode without inventing verdicts.
  - `PQC_FRONTEND/src/pages/inspection/NewInspectionPage.tsx`: Holds optional STEP `File` and `PartImageFile` in memory; submits `multipart/form-data` directly to synchronous `POST /api/v1/inspections` via `submitInspection`.
  - `PQC_FRONTEND/src/pages/history/HistoryReportsPage.tsx`: Lists history via `listInspections()`, loads details via `getInspectionReport`, `getInspectionMeasurements`, and `getInspectionFiles`, and wires single delete (`deleteInspection`) and clear all (`clearHistory`).
  - `PQC_FRONTEND/src/pages/dashboard/DashboardPage.tsx`: Computes KPIs and `recharts` bar chart strictly from live `listInspections()` data.
  - `PQC_FRONTEND/src/pages/settings/SettingsPage.tsx`: Displays live `/health/ready` connectivity and database status, and wires Clear All Backend History to `clearHistory()`.
  - `PQC_FRONTEND/src/utils/inspectionValidation.ts` & `inspectionValidation.test.ts`: Aligned upload limits (`25 MiB` image / `100 MiB` STEP) and helper types (`FeatureMeasurement`, `InspectionHistoryItem`).

### 2. Page-to-Endpoint Wiring Table

| Page / Component | `pqcApi.ts` Calls | Backend Routes |
|---|---|---|
| `NewInspectionPage.tsx` | `submitInspection(image, drawing?, options?)` | `POST /api/v1/inspections` |
| `InspectionResultsView.tsx` | `resolveFileUrl(file.content_url)` | `GET /api/v1/inspections/{inspection_id}/files/{file_id}/content` |
| `HistoryReportsPage.tsx` | `listInspections()`, `getInspectionReport()`, `getInspectionMeasurements()`, `getInspectionFiles()`, `deleteInspection()`, `clearHistory()` | `GET /api/v1/inspections`, `GET .../report`, `GET .../measurements`, `GET .../files`, `DELETE /api/v1/inspections/{id}`, `DELETE /api/v1/inspections` |
| `DashboardPage.tsx` | `listInspections({ limit: 50 })` | `GET /api/v1/inspections?limit=50` |
| `SettingsPage.tsx` | `checkHealthReady()`, `clearHistory()` | `GET /health/ready`, `DELETE /api/v1/inspections` |

### 3. Build Verification Results

- **`npx tsc --noEmit` (inside `PQC_FRONTEND`):** Exit code `0` (0 TypeScript errors).
- **`npm run build` (inside `PQC_FRONTEND`):** Exit code `0` (`vite v8.4.0`, 2694 modules transformed, built `dist/` in `2.50s`).

### 4. Stage 4 Verification Checklist

1. Start both servers (`uvicorn` on `127.0.0.1:8000` and Vite on `localhost:3000`) and verify zero CORS errors in browser DevTools.
2. Verify `SettingsPage` shows `Ready (database: available)` from `GET /health/ready`.
3. Run an **image-only** inspection (`photo1.jpeg`, no STEP file) in `NewInspectionPage` and confirm `ANNOTATED_IMAGE` renders inline, `result_status` shows `Not available` (not guessed), and `px` metrics display cleanly.
4. Run a **STEP + image** inspection (if a matching `.step` + photo is tested) and verify `FeatureMeasurement` table displays `nominal.d`, `measured.size`, `diameter_dev_mm`, and `position_dev_mm` separately.
5. Verify `DashboardPage` KPIs and `recharts` chart update from live PostgreSQL records.
6. Verify `HistoryReportsPage` lists persisted records, loads detail view on click, downloads `REPORT_JSON` / `MEASUREMENTS_CSV`, deletes a single record, and clears all history cleanly.


---

## Stage 4 Final Report

**Scope:** End-to-End Integration Testing & Final Verification.  
**Strategy:** Traditional Integration ONLY (zero mock data, zero adaptive layer).

### 1. Exact Local Startup Commands

#### Backend (`pqc-backend` on `http://127.0.0.1:8000`)
```powershell
cd pqc-backend
.\.venv\Scripts\Activate.ps1
$env:PYTHONPATH = ".;backend"
python -m uvicorn partvision_backend.main:app --host 127.0.0.1 --port 8000
```

#### Frontend (`PQC_FRONTEND` on `http://localhost:3000`)
```powershell
cd PQC_FRONTEND
npm run dev
```

### 2. End-to-End Test Results

| Test Case | Result | Verified Details |
|---|---|---|
| **CORS Preflight & Health (`OPTIONS`/`GET /health/ready`)** | **PASS** | `200 OK` from `Origin: http://localhost:3000` with `Access-Control-Allow-Origin: http://localhost:3000` and `{"status":"ready","checks":{"database":"available"}}` |
| **Image-Only Inspection (`photo1.jpeg`, no STEP)** | **PASS** | `POST /api/v1/inspections` -> `200 OK`, `profile: "inspect"`, `result_status: null`, `ANNOTATED_IMAGE` served with `Content-Disposition: inline` |
| **Image-Only Inspection (`photo7.png`, no STEP)** | **PASS** | `POST /api/v1/inspections` -> `200 OK` |
| **History List (`GET /api/v1/inspections`)** | **PASS** | `200 OK`, `total: 2`, includes `part_name`, `step_file_name: null`, `feature_count` |
| **Detail & Artifact Downloads (`/report`, `/measurements`, `/files`, `REPORT_JSON`, `MEASUREMENTS_CSV`)** | **PASS** | All returned `200 OK` |
| **Single Delete (`DELETE /api/v1/inspections/{id}`)** | **PASS** | `200 OK` (`deleted: true`), subsequent `GET /api/v1/inspections` returned `total: 1` |
| **Clear All History (`DELETE /api/v1/inspections`)** | **PASS** | `200 OK` (`deleted_count: 1`), subsequent `GET /api/v1/inspections` returned `total: 0` |
| **Live Browser UI (`/app/settings`, `/app`, `/app/inspect`, `/app/history`)** | **PASS** | All routes rendered cleanly; `SettingsPage` displayed `Ready (database: available)`; `uvicorn` logs confirmed `200 OK` for `/health/ready`, `/api/v1/inspections?limit=50`, and `/api/v1/inspections?limit=100`; zero CORS errors, zero 4xx/5xx responses, zero uncaught exceptions |

### 3. Final Integration Status

- **Traditional Integration:** **COMPLETE**.
- **Mock Data & Legacy Providers:** **REMOVED** (`src/data/` and `src/mocks/` deleted; `MockRefCount: 0`).
- **Adaptive / Translation Layer:** **NONE** (frontend consumes the locked Stage 2 canonical schema directly via `PQC_FRONTEND/src/api/pqcApi.ts`).
- **Background Processes:** Both temporary `uvicorn` and `vite` servers were stopped cleanly after verification.
