import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useAppTranslation } from '../../i18n/LanguageContext';
import {
  API_BASE_URL,
  checkHealthReady,
  clearHistory,
} from '../../api/pqcApi';
import type { LanguageCode, MeasurementUnit } from '../../types/inspection';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

export const SettingsPage: React.FC = () => {
  const { t, language, setLanguage, preferences, updatePreferences } =
    useAppTranslation();

  const [operatorName, setOperatorName] = useState(preferences.operatorName);
  const [stationLabel, setStationLabel] = useState(preferences.stationLabel);
  const [units, setUnits] = useState<MeasurementUnit>(preferences.units);
  const [reducedMotionOverride, setReducedMotionOverride] = useState(
    preferences.reducedMotionOverride,
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [healthStatus, setHealthStatus] = useState<{
    loading: boolean;
    ready: boolean;
    database?: string;
    error?: string;
  }>({ loading: true, ready: false });
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearSuccess, setClearSuccess] = useState<string | null>(null);
  const [clearError, setClearError] = useState<string | null>(null);

  const loadHealth = async () => {
    setHealthStatus({ loading: true, ready: false });
    try {
      const res = await checkHealthReady();
      setHealthStatus({
        loading: false,
        ready: res.status === 'ready',
        database: res.checks?.database ?? 'unknown',
      });
    } catch (err: unknown) {
      setHealthStatus({
        loading: false,
        ready: false,
        error: err instanceof Error ? err.message : 'Backend unreachable',
      });
    }
  };

  useEffect(() => {
    loadHealth();
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updatePreferences({
      operatorName: operatorName.trim() || 'QC Operator',
      stationLabel: stationLabel.trim() || 'Bench Station A',
      units,
      reducedMotionOverride,
    });
    setSavedNotice(t.settings.savedMessage);
    window.setTimeout(() => setSavedNotice(null), 2500);
  };

  const handleConfirmClearHistory = async () => {
    setClearing(true);
    setClearError(null);
    setClearSuccess(null);
    try {
      const res = await clearHistory();
      setShowClearConfirm(false);
      setClearSuccess(
        res.deleted_count === 0
          ? 'No inspection records were present to clear.'
          : `Cleared ${res.deleted_count} inspection record${res.deleted_count === 1 ? '' : 's'} from backend storage.`,
      );
    } catch (err: unknown) {
      setShowClearConfirm(false);
      setClearError(
        err instanceof Error ? err.message : 'Failed to clear inspection history.',
      );
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-6">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#17232D]">
          {t.settings.title}
        </h1>
        <p className="mt-1 text-sm text-[#455563]">{t.settings.subtitle}</p>
      </section>

      {/* Live Backend Connectivity */}
      <section className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="h-4 w-4 text-[#087E8B]" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[#17232D]">
              Backend Connectivity
            </h2>
          </div>
          <button
            type="button"
            onClick={loadHealth}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DCE3E8] bg-[#F2F5F7] px-3 py-1.5 text-xs font-medium text-[#17232D] hover:border-[#087E8B]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Check Health</span>
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs">
          <span className="font-mono text-[#647586]">{API_BASE_URL}</span>
          {healthStatus.loading ? (
            <span className="text-[#647586]">Checking `/health/ready`...</span>
          ) : healthStatus.ready ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#16A36A]/10 px-2.5 py-1 font-medium text-[#16A36A]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ready (database: {healthStatus.database})</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DC5454]/10 px-2.5 py-1 font-medium text-[#DC5454]">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Unavailable: {healthStatus.error ?? 'Not ready'}</span>
            </span>
          )}
        </div>
      </section>

      {/* Language Selector */}
      <section className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-6">
        <h2 className="font-display text-base font-semibold text-[#17232D]">
          {t.settings.languageSectionTitle}
        </h2>
        <p className="mt-1 text-xs text-[#647586]">
          {t.settings.languageSectionDesc}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(
            [
              { code: 'en', label: 'English' },
              { code: 'kn', label: 'ಕನ್ನಡ (Kannada)' },
              { code: 'hi', label: 'हिन्दी (Hindi)' },
            ] as Array<{ code: LanguageCode; label: string }>
          ).map((item) => {
            const active = language === item.code;
            return (
              <button
                key={item.code}
                type="button"
                aria-pressed={active}
                onClick={() => setLanguage(item.code)}
                className={`rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors ${
                  active
                    ? 'border-[#087E8B] bg-[#087E8B]/8 text-[#087E8B]'
                    : 'border-[#DCE3E8] bg-[#F2F5F7] text-[#17232D] hover:border-[#8495A5]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Operator & Display Preferences */}
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-6 space-y-4"
      >
        <h2 className="font-display text-base font-semibold text-[#17232D]">
          {t.settings.profileSectionTitle}
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="operator-name-input"
              className="block text-xs font-medium text-[#17232D]"
            >
              {t.settings.operatorNameLabel}
            </label>
            <input
              id="operator-name-input"
              type="text"
              value={operatorName}
              onChange={(e) => setOperatorName(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-[#DCE3E8] bg-[#F2F5F7] px-3 py-2 text-sm text-[#17232D] focus:border-[#087E8B] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="station-label-input"
              className="block text-xs font-medium text-[#17232D]"
            >
              {t.settings.stationLabel}
            </label>
            <input
              id="station-label-input"
              type="text"
              value={stationLabel}
              onChange={(e) => setStationLabel(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-[#DCE3E8] bg-[#F2F5F7] px-3 py-2 text-sm text-[#17232D] focus:border-[#087E8B] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#DCE3E8] pt-4">
          <div>
            <label
              htmlFor="units-select"
              className="block text-xs font-medium text-[#17232D]"
            >
              {t.settings.unitsLabel}
            </label>
            <p className="mt-0.5 text-[11px] text-[#647586]">
              Applies to UI display only when valid calibration exists; stored results and exports keep source units.
            </p>
          </div>
          <select
            id="units-select"
            value={units}
            onChange={(e) => setUnits(e.target.value as MeasurementUnit)}
            className="rounded-md border border-[#DCE3E8] bg-[#F2F5F7] px-3 py-1.5 text-xs font-medium text-[#17232D] focus:border-[#087E8B] focus:bg-[#FFFFFF] focus:outline-none"
          >
            <option value="mm">Millimetres (mm)</option>
            <option value="in">Inches (in)</option>
            <option value="px">Pixels (px)</option>
          </select>
        </div>

        <label className="flex items-center gap-3 pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={reducedMotionOverride}
            onChange={(e) => setReducedMotionOverride(e.target.checked)}
            className="h-4 w-4 accent-[#087E8B]"
          />
          <span className="text-sm text-[#455563]">
            {t.settings.reducedMotionLabel}
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-4 pt-2">
          <button
            type="submit"
            className="rounded-md bg-[#087E8B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#066875] transition-colors"
          >
            {t.settings.saveBtn}
          </button>

          {savedNotice && (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#16A36A]"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{savedNotice}</span>
            </span>
          )}
        </div>
      </form>

      {/* Backend History Clear */}
      <section className="rounded-xl border border-[#DCE3E8] bg-[#FFFFFF] p-6">
        <h2 className="font-display text-base font-semibold text-[#17232D]">
          Inspection History Storage
        </h2>
        <p className="mt-1 text-xs text-[#647586]">
          Delete all persisted inspection records and stored artifacts from the
          backend database.
        </p>
        <button
          type="button"
          disabled={clearing}
          onClick={() => {
            setClearError(null);
            setClearSuccess(null);
            setShowClearConfirm(true);
          }}
          className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-[#DCE3E8] bg-[#F2F5F7] px-3.5 py-2 text-xs font-medium text-[#DC5454] hover:border-[#DC5454] disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{clearing ? 'Clearing...' : 'Clear All Backend History'}</span>
        </button>

        {clearSuccess && (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 rounded-md border border-[#16A36A]/35 bg-[#16A36A]/8 px-3 py-2 text-xs font-medium text-[#16A36A]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{clearSuccess}</span>
          </div>
        )}

        {clearError && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-md border border-[#DC5454]/35 bg-[#DC5454]/8 px-3 py-2 text-xs font-medium text-[#DC5454]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{clearError}</span>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={showClearConfirm}
        title="Clear all inspection history?"
        description="This permanently deletes every persisted inspection record, measurement, report, and stored image artifact from the backend database and storage. This action cannot be undone."
        confirmLabel="Clear All History"
        cancelLabel="Cancel"
        busy={clearing}
        onConfirm={handleConfirmClearHistory}
        onCancel={() => setShowClearConfirm(false)}
      />
    </div>
  );
};
