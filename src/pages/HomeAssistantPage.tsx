import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  Loader2,
  Radio,
  RefreshCw,
  Save,
  Send,
  Settings,
  Shield,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { AppSettings, Vehicle } from '@shared/types';
import { api, type VehicleDetailsResponse } from '../api/client';
import { formatKm } from '../utils/format';

export interface HomeAssistantPageProps {
  details: VehicleDetailsResponse | null;
  vehicles: Vehicle[];
  onRefresh: () => void;
}

type SubTab = 'ha' | 'settings' | 'backup';

interface PushResultItem {
  entityId: string;
  ok: boolean;
  status?: number;
  error?: string;
}

function asNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function asString(val: unknown): string | null {
  return typeof val === 'string' && val.length > 0 ? val : null;
}

function asBoolean(val: unknown): boolean {
  return val === true;
}

function generateSecureToken(): string {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function todayStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function HomeAssistantPage({
  details,
  vehicles,
  onRefresh,
}: HomeAssistantPageProps) {
  const [subTab, setSubTab] = useState<SubTab>('ha');

  const activeVehicleId = details?.overview.vehicle.id ?? vehicles[0]?.id ?? null;
  const [selectedHaVehicleId, setSelectedHaVehicleId] = useState<string | null>(activeVehicleId);

  useEffect(() => {
    if (details?.overview.vehicle.id) {
      setSelectedHaVehicleId(details.overview.vehicle.id);
    } else if (vehicles.length > 0 && !selectedHaVehicleId) {
      setSelectedHaVehicleId(vehicles[0].id);
    }
  }, [details?.overview.vehicle.id, vehicles, selectedHaVehicleId]);

  // HA Sensors & YAML state
  const [sensors, setSensors] = useState<Record<string, unknown> | null>(null);
  const [yamlData, setYamlData] = useState<{
    yaml: string;
    dashboardYaml: string;
    endpointUrl: string;
  } | null>(null);
  const [loadingHa, setLoadingHa] = useState(false);
  const [haError, setHaError] = useState<string | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Settings state
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Secret field visibility
  const [showWebhookToken, setShowWebhookToken] = useState(false);
  const [showApiToken, setShowApiToken] = useState(false);
  const [showAiKey, setShowAiKey] = useState(false);

  // Push to HA state
  const [pushing, setPushing] = useState(false);
  const [pushResults, setPushResults] = useState<{
    pushed: number;
    results: PushResultItem[];
  } | null>(null);
  const [pushError, setPushError] = useState<string | null>(null);

  // Backup state
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadSettings = useCallback(async () => {
    setLoadingSettings(true);
    try {
      const s = await api.getSettings();
      setSettings(s);
    } catch (err) {
      setSettingsFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Einstellungen konnten nicht geladen werden.',
      });
    } finally {
      setLoadingSettings(false);
    }
  }, []);

  const loadHaVehicleData = useCallback(async (vehicleId: string | null) => {
    if (!vehicleId) {
      setSensors(null);
      setYamlData(null);
      return;
    }
    setLoadingHa(true);
    setHaError(null);
    try {
      const [sensorRes, yamlRes] = await Promise.all([
        api.getHaVehicleSensors(vehicleId),
        api.getHaVehicleYaml(vehicleId),
      ]);
      setSensors(sensorRes);
      setYamlData(yamlRes);
    } catch (err) {
      setHaError(
        err instanceof Error ? err.message : 'Home-Assistant-Sensoren konnten nicht geladen werden.'
      );
    } finally {
      setLoadingHa(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    void loadHaVehicleData(selectedHaVehicleId);
  }, [loadHaVehicleData, selectedHaVehicleId, details?.overview.vehicle.updatedAt]);

  const copyToClipboard = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2200);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2200);
    }
  };

  const handleSaveSettings = async (patch: Partial<AppSettings>, refreshYaml = false) => {
    setSavingSettings(true);
    setSettingsFeedback(null);
    try {
      const updated = await api.updateSettings(patch);
      setSettings(updated);
      setSettingsFeedback({
        type: 'success',
        message: 'Einstellungen erfolgreich gespeichert.',
      });
      if (refreshYaml && selectedHaVehicleId) {
        void loadHaVehicleData(selectedHaVehicleId);
      }
    } catch (err) {
      setSettingsFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Speichern fehlgeschlagen.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handlePushToHa = async () => {
    if (!settings) return;
    if (!settings.homeAssistantUrl.trim() || !settings.homeAssistantWebhookToken.trim()) {
      setPushError(
        'Bitte zuerst die Home Assistant URL und den Long-Lived Access Token eintragen.'
      );
      return;
    }

    setPushing(true);
    setPushError(null);
    setPushResults(null);
    try {
      // Vor dem Senden sicherstellen, dass aktuelle URL & Token gespeichert sind
      await api.updateSettings({
        homeAssistantUrl: settings.homeAssistantUrl.trim(),
        homeAssistantWebhookToken: settings.homeAssistantWebhookToken.trim(),
        homeAssistantApiToken: settings.homeAssistantApiToken.trim(),
      });
      const res = await api.pushToHomeAssistant();
      setPushResults(res);
    } catch (err) {
      setPushError(
        err instanceof Error ? err.message : 'Senden an Home Assistant fehlgeschlagen.'
      );
    } finally {
      setPushing(false);
    }
  };

  const handleExportBackup = async () => {
    setExporting(true);
    setBackupFeedback(null);
    try {
      const payload = await api.exportBackup();
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `autowerk-backup-${todayStamp()}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setBackupFeedback({
        type: 'success',
        message: `Backup-Datei „autowerk-backup-${todayStamp()}.json“ wurde heruntergeladen.`,
      });
    } catch (err) {
      setBackupFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Backup-Export fehlgeschlagen.',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setBackupFeedback(null);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Die Datei enthält kein gültiges Autowerk-JSON-Backup.');
      }

      const confirmed = window.confirm(
        `Möchtest du das Backup aus „${file.name}“ wirklich wiederherstellen? Vorhandene Fahrzeuge mit gleicher ID werden aktualisiert.`
      );
      if (!confirmed) {
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }

      setImporting(true);
      const res = await api.importBackup(parsed as Record<string, unknown>);
      setBackupFeedback({
        type: 'success',
        message: `Backup erfolgreich wiederhergestellt (${res.importedVehicles} Fahrzeug${res.importedVehicles === 1 ? '' : 'e'} importiert).`,
      });
      onRefresh();
    } catch (err) {
      setBackupFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Backup konnte nicht gelesen oder importiert werden.',
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Sensor extracted metrics
  const healthScore = asNumber(sensors?.health_score);
  const daysUntilTuv = asNumber(sensors?.days_until_tuv);
  const tuvDueDate = asString(sensors?.tuv_due_date);
  const tuvColor = asString(sensors?.tuv_plakette_color);
  const daysUntilOil = asNumber(sensors?.days_until_oil_service);
  const kmUntilOil = asNumber(sensors?.km_until_oil_service);
  const oldestTireAge = asNumber(sensors?.oldest_tire_age_years);
  const lowestTreadMm = asNumber(sensors?.lowest_tire_tread_mm);
  const frontPadsWear = asNumber(sensors?.front_brake_pads_wear_percent);
  const rearPadsWear = asNumber(sensors?.rear_brake_pads_wear_percent);
  const serviceNeeded = asBoolean(sensors?.service_needed);
  const tuvDueSoon = asBoolean(sensors?.tuv_due_soon);
  const tireReplaceRec = asBoolean(sensors?.tire_replacement_recommended);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Home Assistant & Einstellungen
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Live-Sensoren, fertige YAML-Konfiguration, aktiver Push, Online-Recherche und lokales Backup.
          </p>
        </div>

        {/* Sub-tab Switcher */}
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          {[
            { id: 'ha' as const, label: 'Home Assistant', Icon: Home },
            { id: 'settings' as const, label: 'Recherche & KI', Icon: Settings },
            { id: 'backup' as const, label: 'Backup', Icon: Database },
          ].map(({ id, label, Icon }) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSubTab(id);
                  setSettingsFeedback(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: HOME ASSISTANT */}
      {subTab === 'ha' && (
        <div className="space-y-6">
          {/* 1. Live Sensors Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
                  <Radio className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Home Assistant Live-Sensoren
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Echtzeit-Vorschau der REST-API-Werte für dein Smart Home.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {vehicles.length > 1 && (
                  <select
                    value={selectedHaVehicleId ?? ''}
                    onChange={(e) => setSelectedHaVehicleId(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nickname || `${v.make} ${v.model}`}
                        {v.licensePlate ? ` (${v.licensePlate})` : ''}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  disabled={loadingHa || !selectedHaVehicleId}
                  onClick={() => void loadHaVehicleData(selectedHaVehicleId)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingHa ? 'animate-spin' : ''}`} />
                  Aktualisieren
                </button>
              </div>
            </div>

            {!selectedHaVehicleId ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Lege zuerst ein Fahrzeug an, um Home-Assistant-Sensoren und YAML-Code zu erzeugen.
              </div>
            ) : haError ? (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{haError}</span>
              </div>
            ) : loadingHa && !sensors ? (
              <div className="mt-6 flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Sensordaten werden geladen…
              </div>
            ) : (
              <>
                {/* Endpoint URL */}
                {yamlData && (
                  <div className="mt-4 flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        REST-Endpunkt (JSON)
                      </div>
                      <code className="block truncate font-mono text-xs text-slate-800 dark:text-slate-200">
                        {yamlData.endpointUrl}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyToClipboard('endpoint', yamlData.endpointUrl)}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      {copiedKey === 'endpoint' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Kopiert!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          URL kopieren
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Sensor Preview Tiles */}
                {sensors && (
                  <>
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          health_score
                        </div>
                        <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                          {healthScore != null ? `${healthScore} %` : '–'}
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          days_until_tuv
                        </div>
                        <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                          {daysUntilTuv != null ? `${daysUntilTuv} d` : '–'}
                        </div>
                        {tuvDueDate && (
                          <div className="mt-0.5 truncate text-[11px] text-slate-500">
                            {tuvDueDate.slice(0, 7)} {tuvColor ? `· ${tuvColor}` : ''}
                          </div>
                        )}
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          days_until_oil_service
                        </div>
                        <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                          {daysUntilOil != null ? `${daysUntilOil} d` : '–'}
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          km_until_oil_service
                        </div>
                        <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                          {kmUntilOil != null ? formatKm(kmUntilOil) : '–'}
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          oldest_tire_age_years
                        </div>
                        <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                          {oldestTireAge != null ? `${oldestTireAge} J.` : '–'}
                        </div>
                        {lowestTreadMm != null && (
                          <div className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                            min. {lowestTreadMm.toFixed(1)} mm
                          </div>
                        )}
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Bremsen VA / HA
                        </div>
                        <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                          {frontPadsWear != null ? `${frontPadsWear}%` : '–'} /{' '}
                          {rearPadsWear != null ? `${rearPadsWear}%` : '–'}
                        </div>
                      </div>
                    </div>

                    {/* Binary Sensor Status Pills */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {[
                          { key: 'service_needed', label: 'Wartung fällig', active: serviceNeeded },
                          { key: 'tuv_due_soon', label: 'TÜV bald fällig', active: tuvDueSoon },
                          {
                            key: 'tire_replacement_recommended',
                            label: 'Reifen ersetzen',
                            active: tireReplaceRec,
                          },
                        ].map((b) => (
                          <span
                            key={b.key}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                              b.active
                                ? 'border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                            }`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                b.active ? 'bg-amber-500' : 'bg-emerald-500'
                              }`}
                            />
                            {b.label}: {b.active ? 'Ja (true)' : 'Nein (false)'}
                          </span>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowRawJson((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                      >
                        <Code2 className="h-3.5 w-3.5" />
                        {showRawJson ? 'Roh-JSON ausblenden' : 'Roh-JSON anzeigen'}
                      </button>
                    </div>

                    {showRawJson && (
                      <pre className="mt-3 max-h-80 overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                        {JSON.stringify(sensors, null, 2)}
                      </pre>
                    )}
                  </>
                )}
              </>
            )}
          </div>

          {/* 2. configuration.yaml & Lovelace Card */}
          {yamlData && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              {/* configuration.yaml */}
              <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      configuration.yaml (REST-Sensoren)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Direkt in deine Home-Assistant-Konfiguration einfügen.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyToClipboard('yaml', yamlData.yaml)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-800"
                  >
                    {copiedKey === 'yaml' ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Kopiert!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Kopieren
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-3 max-h-96 flex-1 overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                  {yamlData.yaml}
                </pre>
              </div>

              {/* Lovelace Card */}
              <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Lovelace Dashboard-Karte
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Fertige Entitäten-Karte für dein Home-Assistant-Dashboard.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyToClipboard('lovelace', yamlData.dashboardYaml)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-800"
                  >
                    {copiedKey === 'lovelace' ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Kopiert!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Kopieren
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-3 max-h-96 flex-1 overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                  {yamlData.dashboardYaml}
                </pre>
              </div>
            </div>
          )}

          {/* 3. Active Push to Home Assistant */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
                <Send className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Aktiv an Home Assistant pushen (REST API / Webhook)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Überträgt alle Fahrzeuge direkt als <code className="font-mono">sensor.autowerk_*</code> an deine Home-Assistant-Instanz.
                </p>
              </div>
            </div>

            {loadingSettings || !settings ? (
              <div className="mt-5 flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Einstellungen werden geladen…
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Home Assistant URL
                    </label>
                    <input
                      type="url"
                      placeholder="http://homeassistant.local:8123"
                      value={settings.homeAssistantUrl}
                      onChange={(e) =>
                        setSettings((s) => (s ? { ...s, homeAssistantUrl: e.target.value } : s))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Long-Lived Access Token (Home Assistant)
                    </label>
                    <div className="relative">
                      <input
                        type={showWebhookToken ? 'text' : 'password'}
                        placeholder="eyJhbGciOiJIUzI1NiIs..."
                        value={settings.homeAssistantWebhookToken}
                        onChange={(e) =>
                          setSettings((s) =>
                            s ? { ...s, homeAssistantWebhookToken: e.target.value } : s
                          )
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-10 pl-3.5 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowWebhookToken((v) => !v)}
                        aria-label="Token anzeigen"
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showWebhookToken ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Optional API Token for /api/ha/* */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <Shield className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                      Optionaler API-Schutz-Token für Autowerks <code className="font-mono">/api/ha/*</code> Endpunkte
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((s) =>
                          s ? { ...s, homeAssistantApiToken: generateSecureToken() } : s
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Zufälligen Token erzeugen
                    </button>
                  </div>
                  <div className="relative mt-2">
                    <input
                      type={showApiToken ? 'text' : 'password'}
                      placeholder="Leer lassen für offenen Zugriff im Heimnetz"
                      value={settings.homeAssistantApiToken}
                      onChange={(e) =>
                        setSettings((s) =>
                          s ? { ...s, homeAssistantApiToken: e.target.value } : s
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-10 pl-3.5 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiToken((v) => !v)}
                      aria-label="API-Token anzeigen"
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showApiToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Wenn gesetzt, wird automatisch der passende <code className="font-mono">Authorization: Bearer</code>-Header in die obige <code className="font-mono">configuration.yaml</code> eingefügt.
                  </p>
                </div>

                {settingsFeedback && (
                  <div
                    className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                      settingsFeedback.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                    }`}
                  >
                    {settingsFeedback.type === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                    )}
                    <span>{settingsFeedback.message}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() =>
                      void handleSaveSettings(
                        {
                          homeAssistantUrl: settings.homeAssistantUrl.trim(),
                          homeAssistantWebhookToken: settings.homeAssistantWebhookToken.trim(),
                          homeAssistantApiToken: settings.homeAssistantApiToken.trim(),
                        },
                        true
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {savingSettings ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Verbindung speichern
                  </button>

                  <button
                    type="button"
                    disabled={pushing || vehicles.length === 0}
                    onClick={() => void handlePushToHa()}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
                  >
                    {pushing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Jetzt an Home Assistant senden
                  </button>
                </div>

                {pushError && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{pushError}</span>
                  </div>
                )}

                {pushResults && (
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Übertragungsergebnis ({pushResults.pushed} Entität
                      {pushResults.pushed === 1 ? '' : 'en'} verarbeitet)
                    </div>
                    <ul className="mt-2 space-y-1.5">
                      {pushResults.results.map((r) => (
                        <li
                          key={r.entityId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs dark:bg-slate-900"
                        >
                          <code className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {r.entityId}
                          </code>
                          {r.ok ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              OK {r.status ? `(HTTP ${r.status})` : ''}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              {r.error || `Fehler (HTTP ${r.status ?? '?'})`}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: RESEARCH & AI SETTINGS */}
      {subTab === 'settings' && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Online-Recherche & App-Einstellungen
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Steuere die automatische Wartungsrecherche sowie eine optionale OpenAI-kompatible KI-Anbindung.
              </p>
            </div>
          </div>

          {loadingSettings || !settings ? (
            <div className="mt-6 flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Einstellungen werden geladen…
            </div>
          ) : (
            <div className="mt-6 space-y-6">
              {/* General Research Toggles */}
              <div className="space-y-3">
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                  <input
                    type="checkbox"
                    checked={settings.onlineResearchEnabled}
                    onChange={(e) =>
                      setSettings((s) =>
                        s ? { ...s, onlineResearchEnabled: e.target.checked } : s
                      )
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Online-Wartungsrecherche aktivieren
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Erlaubt Abfragen an NHTSA vPIC, Rückrufdatenbanken und Web-Quellen für
                      fahrzeugspezifische Ölnormen & Intervalle.
                    </p>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                  <input
                    type="checkbox"
                    checked={settings.autoResearchOnSave}
                    onChange={(e) =>
                      setSettings((s) =>
                        s ? { ...s, autoResearchOnSave: e.target.checked } : s
                      )
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Beim Anlegen neuer Fahrzeuge automatisch recherchieren
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Startet direkt nach dem Speichern eines neuen Autos im Hintergrund eine
                      Online-Recherche.
                    </p>
                  </div>
                </label>

                <div className="max-w-xs">
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Standard-Jahresfahrleistung (km/Jahr)
                  </label>
                  <input
                    type="number"
                    min="1000"
                    step="500"
                    value={settings.defaultAnnualKm}
                    onChange={(e) =>
                      setSettings((s) =>
                        s
                          ? { ...s, defaultAnnualKm: Math.max(1000, Number(e.target.value) || 15000) }
                          : s
                      )
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {/* Optional OpenAI-compatible Endpoint */}
              <div className="border-t border-slate-200/80 pt-6 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Bot className="h-4.5 w-4.5 text-purple-600 dark:text-purple-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Optionale KI-Synthese (OpenAI-kompatibler Endpunkt)
                  </h3>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Optional: Verbinde ein lokales LLM (z. B. Ollama unter{' '}
                  <code className="font-mono">http://localhost:11434/v1</code>) oder OpenAI /
                  OpenRouter für noch präzisere Auswertung der Online-Quellen. Bleibt das Feld leer,
                  nutzt Autowerk die eingebaute lokale Analyse.
                </p>

                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      API Basis-URL
                    </label>
                    <input
                      type="url"
                      placeholder="https://api.openai.com/v1"
                      value={settings.aiApiBaseUrl}
                      onChange={(e) =>
                        setSettings((s) => (s ? { ...s, aiApiBaseUrl: e.target.value } : s))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      API-Schlüssel
                    </label>
                    <div className="relative">
                      <input
                        type={showAiKey ? 'text' : 'password'}
                        placeholder="sk-..."
                        value={settings.aiApiKey}
                        onChange={(e) =>
                          setSettings((s) => (s ? { ...s, aiApiKey: e.target.value } : s))
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-10 pl-3.5 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAiKey((v) => !v)}
                        aria-label="API-Schlüssel anzeigen"
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showAiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Modellname
                    </label>
                    <input
                      type="text"
                      placeholder="z. B. gpt-4o-mini oder llama3.1"
                      value={settings.aiModel}
                      onChange={(e) =>
                        setSettings((s) => (s ? { ...s, aiModel: e.target.value } : s))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {settingsFeedback && (
                <div
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    settingsFeedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                  }`}
                >
                  {settingsFeedback.type === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{settingsFeedback.message}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() =>
                    void handleSaveSettings({
                      onlineResearchEnabled: settings.onlineResearchEnabled,
                      autoResearchOnSave: settings.autoResearchOnSave,
                      defaultAnnualKm: settings.defaultAnnualKm,
                      aiApiBaseUrl: settings.aiApiBaseUrl.trim(),
                      aiApiKey: settings.aiApiKey.trim(),
                      aiModel: settings.aiModel.trim(),
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
                >
                  {savingSettings ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Einstellungen speichern
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: LOCAL BACKUP (EXPORT / IMPORT) */}
      {subTab === 'backup' && (
        <div className="space-y-5">
          {backupFeedback && (
            <div
              className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-medium ${
                backupFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
              }`}
            >
              {backupFeedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{backupFeedback.message}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Export */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
                <Download className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                Lokales JSON-Backup herunterladen
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Exportiert alle Fahrzeuge, Service-Einträge, Reifen, TÜV-Berichte, Intervalle und
                Einstellungen in eine portable JSON-Datei. Ideal vor einem Umzug auf Home Assistant
                oder einen neuen PC.
              </p>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExportBackup()}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                JSON-Backup herunterladen
              </button>
            </div>

            {/* Import */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                <Upload className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                Backup wiederherstellen
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Stellt eine zuvor exportierte <code className="font-mono text-xs">autowerk-backup-*.json</code>{' '}
                Datei wieder her. Alle enthaltenen Fahrzeuge und Wartungsdaten werden in die lokale
                SQLite-Datenbank übernommen.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleImportFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="mt-5 inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {importing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                Backup-Datei auswählen & importieren
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
            <strong className="text-slate-800 dark:text-slate-200">Hinweis zum Speicherort:</strong>{' '}
            Alle Daten werden vollständig lokal in der SQLite-Datenbank unter{' '}
            <code className="font-mono">data/autowerk.db</code> gespeichert (bei Docker / Home
            Assistant im gemounteten <code className="font-mono">/data</code>-Volume). Es gibt
            keinen Cloud-Zwang und kein Benutzerkonto.
          </div>
        </div>
      )}
    </div>
  );
}
