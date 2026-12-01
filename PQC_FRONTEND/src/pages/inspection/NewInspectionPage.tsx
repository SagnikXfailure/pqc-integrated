import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileBox,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppTranslation } from '../../i18n/LanguageContext';
import { PqcApiError, submitInspection } from '../../api/pqcApi';
import type {
  InspectionSubmissionResponse,
  PartImageFile,
} from '../../types/inspection';
import {
  formatBytes,
  validateStepFile,
} from '../../utils/inspectionValidation';
import { InspectionResultsView } from '../../components/results/InspectionResultsView';
import { PartCapturePanel } from '../../components/inspection/PartCapturePanel';

type WorkflowStage = 1 | 2 | 3;

export const NewInspectionPage: React.FC = () => {
  const { t, effectiveReducedMotion } = useAppTranslation();
  const [stage, setStage] = useState<WorkflowStage>(1);

  // Optional STEP Reference File (held in memory until synchronous POST /api/v1/inspections)
  const [selectedStepFile, setSelectedStepFile] = useState<File | null>(null);
  const [stepError, setStepError] = useState<string | null>(null);
  const [isDraggingStep, setIsDraggingStep] = useState(false);
  const stepInputRef = useRef<HTMLInputElement | null>(null);
  const capturePanelRef = useRef<HTMLDivElement | null>(null);
  const stepPanelRef = useRef<HTMLElement | null>(null);

  // Physical part image (retains raw File for multipart upload)
  const [partImage, setPartImage] = useState<PartImageFile | null>(null);

  // Stage 3 — Synchronous Inspection Result & Error State
  const [result, setResult] = useState<InspectionSubmissionResponse | null>(
    null,
  );
  const [stage3Loading, setStage3Loading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const scrollToCapturePanel = () => {
    capturePanelRef.current?.scrollIntoView({
      behavior: effectiveReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  const scrollToStepPanel = () => {
    stepPanelRef.current?.scrollIntoView({
      behavior: effectiveReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  const handleStepFileSelection = (file: File | undefined) => {
    if (!file) return;
    setStepError(null);
    const check = validateStepFile(file);
    if (!check.valid) {
      setSelectedStepFile(null);
      if (check.reasonCode === 'DXF_NOT_SUPPORTED') {
        setStepError(t.inspection.stage1ErrorDxf);
      } else if (check.reasonCode === 'EMPTY_FILE') {
        setStepError(t.inspection.stage1ErrorEmpty);
      } else if (check.reasonCode === 'FILE_TOO_LARGE') {
        setStepError(t.inspection.stage1ErrorTooLarge);
      } else {
        setStepError(t.inspection.stage1ErrorFormat);
      }
      return;
    }
    setSelectedStepFile(file);
  };

  const handleRemoveStepFile = () => {
    setSelectedStepFile(null);
    setStepError(null);
    if (stepInputRef.current) {
      stepInputRef.current.value = '';
    }
  };

  const handleContinueToInspection = async () => {
    if (!partImage) return;
    setStage(3);
    setResult(null);
    setSubmitError(null);
    setStage3Loading(true);
    window.scrollTo({
      top: 0,
      behavior: effectiveReducedMotion ? 'auto' : 'smooth',
    });
    try {
      const response = await submitInspection(
        partImage.file,
        selectedStepFile,
      );
      setResult(response);
    } catch (err: unknown) {
      if (err instanceof PqcApiError) {
        setSubmitError(`${err.errorCode}: ${err.message}`);
      } else if (err instanceof Error) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Inspection request failed.');
      }
    } finally {
      setStage3Loading(false);
    }
  };

  const handleResetAll = () => {
    handleRemoveStepFile();
    if (partImage?.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(partImage.previewUrl);
    }
    setPartImage(null);
    setResult(null);
    setSubmitError(null);
    setStage(1);
  };

  return (
    <div className="space-y-6">
      {/* Page Heading & Step Indicator */}
      <section className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#17232D]">
              {t.inspection.pageHeading}
            </h1>
            <p className="mt-1 text-sm text-[#455563]">
              {t.inspection.pageSupport}
            </p>
          </div>

          <ol className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <li>
              <button
                type="button"
                onClick={() => {
                  if (stage === 1) {
                    scrollToStepPanel();
                  } else {
                    setStage(1);
                  }
                }}
                className={`rounded-md border px-3 py-1.5 whitespace-nowrap transition-colors ${
                  stage === 1
                    ? 'border-[#087E8B] bg-[#087E8B] text-white'
                    : selectedStepFile
                      ? 'border-[#16A36A]/40 bg-[#16A36A]/10 text-[#16A36A]'
                      : 'border-[#DCE3E8] bg-[#F2F5F7] text-[#647586]'
                }`}
              >
                {t.inspection.stage1Indicator}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => setStage(2)}
                className={`rounded-md border px-3 py-1.5 whitespace-nowrap transition-colors ${
                  stage === 2
                    ? 'border-[#087E8B] bg-[#087E8B] text-white'
                    : partImage
                      ? 'border-[#16A36A]/40 bg-[#16A36A]/10 text-[#16A36A]'
                      : 'border-[#DCE3E8] bg-[#F2F5F7] text-[#647586] hover:border-[#087E8B]/50 hover:text-[#17232D]'
                }`}
              >
                {t.inspection.stage2Indicator}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  if (partImage) {
                    setStage(3);
                  }
                }}
                className={`rounded-md border px-3 py-1.5 whitespace-nowrap transition-colors ${
                  stage === 3
                    ? 'border-[#087E8B] bg-[#087E8B] text-white'
                    : partImage
                      ? 'border-[#087E8B]/40 bg-[#087E8B]/8 text-[#087E8B]'
                      : 'border-[#DCE3E8] bg-[#F2F5F7] text-[#647586]'
                }`}
              >
                {t.inspection.stage3Indicator}
              </button>
            </li>
          </ol>
        </div>
      </section>

      <AnimatePresence mode="wait">
        {/* STAGE 1 — CAPTURE/UPLOAD PHOTO + OPTIONAL STEP MODEL */}
        {stage === 1 && (
          <motion.div
            key="stage-1"
            initial={effectiveReducedMotion ? false : { opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={effectiveReducedMotion ? undefined : { opacity: 0, x: -18 }}
            transition={
              effectiveReducedMotion
                ? { duration: 0 }
                : { duration: 0.26, ease: [0.22, 1, 0.36, 1] }
            }
            className="mx-auto max-w-4xl space-y-6"
          >
            <div ref={capturePanelRef} className="scroll-mt-6">
              <PartCapturePanel
                variant="quick"
                headingId="quick-capture-heading"
                stepFile={selectedStepFile}
                partImage={partImage}
                onPartImageChange={setPartImage}
                onRequestScrollToStep={scrollToStepPanel}
                onContinueToInspection={handleContinueToInspection}
              />
            </div>

            <section
              ref={stepPanelRef}
              id="step-upload-panel"
              aria-labelledby="stage1-heading"
              className="scroll-mt-6 rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-6 sm:p-8"
            >
              <div>
                <h2
                  id="stage1-heading"
                  className="font-display text-xl font-bold text-[#17232D]"
                >
                  {t.inspection.stage1Heading} (Optional)
                </h2>
                <p className="mt-1 text-xs font-medium text-[#087E8B]">
                  {t.inspection.stage1ConditionalNote}
                </p>
                <p className="mt-0.5 text-xs text-[#647586]">
                  {t.inspection.stage1FormatNote} — Leave empty for image-only
                  inspection (`profile=inspect`).
                </p>
              </div>

              {selectedStepFile ? (
                <div className="mt-5 flex flex-col gap-4 rounded-xl border border-[#16A36A]/35 bg-[#16A36A]/8 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3 min-w-0">
                    <CheckCircle2
                      className="h-5 w-5 shrink-0 mt-0.5 text-[#16A36A]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#17232D] truncate">
                        {t.inspection.stepReadyBadge}:{' '}
                        <span className="font-mono">{selectedStepFile.name}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-[#455563] tabular-nums">
                        {formatBytes(selectedStepFile.size)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={scrollToCapturePanel}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066875]"
                    >
                      <span>Back to Camera</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveStepFile}
                      className="inline-flex items-center gap-1 rounded-md border border-[#DCE3E8] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#DC5454] hover:border-[#DC5454]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.inspection.stage1RemoveBtn}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingStep(true);
                  }}
                  onDragLeave={() => setIsDraggingStep(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingStep(false);
                    handleStepFileSelection(e.dataTransfer.files?.[0]);
                  }}
                  className={`mt-5 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                    isDraggingStep
                      ? 'border-[#087E8B] bg-[#087E8B]/5'
                      : 'border-[#DCE3E8] bg-[#F2F5F7]'
                  }`}
                >
                  <div className="rounded-lg bg-[#FFFFFF] p-3 border border-[#DCE3E8] text-[#087E8B]">
                    <FileBox className="h-7 w-7" aria-hidden="true" />
                  </div>
                  <p className="mt-4 max-w-md text-sm text-[#455563]">
                    {t.inspection.stage1DropPrompt}
                  </p>
                  <input
                    ref={stepInputRef}
                    id="step-file-input"
                    type="file"
                    accept=".step,.stp"
                    className="hidden"
                    onChange={(e) => handleStepFileSelection(e.target.files?.[0])}
                  />
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => stepInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-md border border-[#087E8B] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#087E8B] hover:bg-[#087E8B] hover:text-white transition-colors"
                    >
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      <span>{t.inspection.stage1ChooseFile}</span>
                    </button>
                  </div>
                </div>
              )}

              {stepError && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#DC5454]/40 bg-[#DC5454]/8 px-4 py-3 text-xs sm:text-sm text-[#DC5454]"
                >
                  <AlertCircle
                    className="h-4 w-4 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{stepError}</span>
                </div>
              )}
            </section>
          </motion.div>
        )}

        {/* STAGE 2 — FULL CAPTURE VIEW */}
        {stage === 2 && (
          <motion.div
            key="stage-2"
            initial={effectiveReducedMotion ? false : { opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={effectiveReducedMotion ? undefined : { opacity: 0, x: -18 }}
            transition={
              effectiveReducedMotion
                ? { duration: 0 }
                : { duration: 0.26, ease: [0.22, 1, 0.36, 1] }
            }
          >
            <PartCapturePanel
              variant="stage2"
              headingId="stage2-heading"
              stepFile={selectedStepFile}
              partImage={partImage}
              onPartImageChange={setPartImage}
              onBackToStep={() => setStage(1)}
              onContinueToInspection={handleContinueToInspection}
            />
          </motion.div>
        )}

        {/* STAGE 3 — LIVE SYNCHRONOUS BACKEND INSPECTION RESULT */}
        {stage === 3 && partImage && (
          <motion.div
            key="stage-3"
            initial={effectiveReducedMotion ? false : { opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={effectiveReducedMotion ? undefined : { opacity: 0, x: -18 }}
            transition={
              effectiveReducedMotion
                ? { duration: 0 }
                : { duration: 0.26, ease: [0.22, 1, 0.36, 1] }
            }
            className="space-y-6"
          >
            <section className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#17232D]">
                    {t.inspection.stage3Heading}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#647586]">
                    {selectedStepFile ? (
                      <>
                        <span className="font-mono text-[#17232D]">
                          {selectedStepFile.name}
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    ) : (
                      <>
                        <span>Image-only inspection</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className="font-mono text-[#17232D]">
                      {partImage.fileName}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStage(1)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#DCE3E8] bg-[#F2F5F7] px-3.5 py-2 text-xs font-medium text-[#17232D] hover:border-[#087E8B]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.inspection.stage3BackToImageBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="rounded-md border border-[#DCE3E8] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#455563] hover:text-[#17232D]"
                  >
                    {t.inspection.stage3StartAnotherBtn}
                  </button>
                </div>
              </div>

              {stage3Loading && (
                <div className="mt-8 space-y-3">
                  <div className="flex items-center gap-3 text-sm font-medium text-[#087E8B]">
                    <Loader2
                      className="h-5 w-5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>{t.inspection.stage3Processing}</span>
                  </div>
                  <div className="relative h-1.5 max-w-md overflow-hidden rounded-full bg-[#DCE3E8]">
                    <motion.div
                      initial={{ x: '-45%' }}
                      animate={
                        effectiveReducedMotion
                          ? { x: '0%' }
                          : { x: ['-45%', '145%'] }
                      }
                      transition={
                        effectiveReducedMotion
                          ? { duration: 0 }
                          : { duration: 1.15, repeat: Infinity, ease: 'easeInOut' }
                      }
                      className="h-full w-2/5 rounded-full bg-[#087E8B]"
                    />
                  </div>
                </div>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="mt-6 rounded-xl border border-[#DC5454]/40 bg-[#DC5454]/8 p-5 text-sm text-[#DC5454]"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle
                      className="h-5 w-5 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-2">
                      <p className="font-semibold">Inspection failed</p>
                      <p className="text-xs font-mono break-all">{submitError}</p>
                      <button
                        type="button"
                        onClick={handleContinueToInspection}
                        className="mt-2 rounded-md bg-[#087E8B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#066875]"
                      >
                        Retry Inspection
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {result && (
              <InspectionResultsView
                data={{
                  inspection_id: result.inspection_id,
                  profile: result.profile,
                  result_status: result.result_status,
                  part_name: selectedStepFile
                    ? selectedStepFile.name.replace(/\.(step|stp)$/i, '')
                    : partImage.fileName.replace(/\.[^.]+$/, ''),
                  step_file_name: selectedStepFile?.name ?? null,
                  created_at: result.created_at,
                  completed_at: result.completed_at,
                  summary: result.summary,
                  report: result.report,
                  measurements: result.measurements,
                  files: result.files,
                }}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
