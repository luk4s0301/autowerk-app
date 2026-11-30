import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cog,
  Droplets,
  ExternalLink,
  Fingerprint,
  Globe,
  History,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { ResearchFindings, ResearchJob, ResearchSourceItem } from '@shared/types';
import { api, type VehicleDetailsResponse } from '../api/client';
import { formatDateTimeDe, formatKm } from '../utils/format';

export interface ResearchPageProps {
  details: VehicleDetailsResponse;
  onRefresh: () => void;
  onStartResearch: () => void;
}

const CONFIDENCE_META: Record<
  ResearchFindings['confidence'],
  { label: string; classes: string }
> = {
  high: {
    label: 'Konfidenz: Hoch',
    classes:
      'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-900',
  },
  medium: {
    label: 'Konfidenz: Mittel',
    classes:
      'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-900',
  },
  estimate: {
    label: 'Richtwert',
    classes:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-900',
  },
};

const PROVIDER_META: Record<
  ResearchSourceItem['provider'],
  { label: string; classes: string }
> = {
  nhtsa_vpic: {
    label: 'NHTSA vPIC',
    classes: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300',
  },
  nhtsa_recalls: {
    label: 'NHTSA Rückrufe',
    classes: 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300',
  },
  kba_hsn: {
    label: 'KBA HSN/TSN',
    classes: 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300',
  },
  manufacturer_db: {
    label: 'Herstellerdatenbank',
    classes: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
  duckduckgo: {
    label: 'Web-Suche',
    classes: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  },
  wikipedia: {
    label: 'Wikipedia',
    classes: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  },
  ai_synthesis: {
    label: 'KI-Synthese',
    classes: 'bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300',
  },
};

const JOB_STATUS_META: Record<
  ResearchJob['status'],
  { label: string; classes: string }
> = {
  queued: {
    label: 'Warteschlange',
    classes: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  running: {
    label: 'Läuft…',
    classes: 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300',
  },
  completed: {
    label: 'Abgeschlossen',
    classes: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
  failed: {
    label: 'Fehlgeschlagen',
    classes: 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300',
  },
};

function formatIntervalPair(km?: number | null, months?: number | null): string {
  const parts: string[] = [];
  if (km != null && km > 0) parts.push(`alle ${formatKm(km)}`);
  if (months != null && months > 0) {
    parts.push(months === 12 ? 'alle 12 Monate (jährlich)' : `alle ${months} Monate`);
  }
  return parts.length > 0 ? parts.join(' oder ') : '–';
}

export function ResearchPage({ details, onRefresh, onStartResearch }: ResearchPageProps) {
  const { overview, researchJobs } = details;
  const vehicle = overview.vehicle;
  const latestResearch = overview.latestResearch;

  const isRunning =
    latestResearch?.status === 'queued' || latestResearch?.status === 'running';

  // Zeige aktuelle Findings oder – falls gerade ein neuer Lauf aktiv ist – die letzten abgeschlossenen Findings
  const activeFindingsJob = useMemo(() => {
    if (latestResearch?.findings) return latestResearch;
    return researchJobs.find((job) => job.status === 'completed' && job.findings != null) ?? null;
  }, [latestResearch, researchJobs]);

  const findings = activeFindingsJob?.findings ?? null;

  const [forceOverwrite, setForceOverwrite] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyFeedback, setApplyFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const handleApplyIntervals = async () => {
    if (!activeFindingsJob) return;
    setApplying(true);
    setApplyFeedback(null);
    try {
      const res = await api.applyResearchIntervals(
        vehicle.id,
        activeFindingsJob.id,
        forceOverwrite
      );
      setApplyFeedback({
        type: 'success',
        message:
          res.updatedCount > 0
            ? `${res.updatedCount} Wartungsintervall${res.updatedCount === 1 ? '' : 'e'} erfolgreich übernommen.`
            : 'Alle Intervalle waren bereits aktuell oder manuell angepasst (zum Überschreiben die Option aktivieren).',
      });
      onRefresh();
    } catch (err) {
      setApplyFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Intervalle konnten nicht übernommen werden.',
      });
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
            <Sparkles className="h-3.5 w-3.5" />
            Hintergrund-Recherche
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Online-Wartungsrecherche
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Autowerk recherchiert im Hintergrund anhand von Marke, Modell, HSN/TSN und FIN (VIN)
            passende Herstellerdaten: Ölservice-Intervalle, Motoröl-Normen, Zahnriemen/Steuerkette,
            Bremsflüssigkeit und bekannte Rückrufe – ohne deine Arbeit zu blockieren.
          </p>
        </div>

        <div className="shrink-0">
          <button
            type="button"
            disabled={isRunning}
            onClick={onStartResearch}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 lg:w-auto"
          >
            {isRunning ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Recherche läuft…
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4" />
                Online-Recherche jetzt starten
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Progress Card */}
      {isRunning && latestResearch && (
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-5 dark:border-blue-900 dark:bg-blue-950/30">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Loader2 className="h-5 w-5 animate-spin text-blue-700 dark:text-blue-400" />
              <div>
                <h2 className="text-sm font-bold text-blue-950 dark:text-blue-100">
                  Online-Recherche aktiv
                </h2>
                <p className="text-xs text-blue-800/80 dark:text-blue-300">
                  {latestResearch.currentStep || 'Datenquellen werden abgefragt…'}
                </p>
              </div>
            </div>
            <span className="text-sm font-bold tabular-nums text-blue-800 dark:text-blue-200">
              {Math.max(0, Math.min(100, latestResearch.progress))} %
            </span>
          </div>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-blue-200/70 dark:bg-blue-950">
            <div
              className="h-full rounded-full bg-blue-700 transition-all duration-500 dark:bg-blue-500"
              style={{ width: `${Math.max(5, Math.min(100, latestResearch.progress))}%` }}
            />
          </div>
        </div>
      )}

      {/* Error Card if latest failed */}
      {latestResearch?.status === 'failed' && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50/80 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/35 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <div className="font-semibold">Die letzte Online-Recherche ist fehlgeschlagen</div>
            <p className="mt-0.5 text-xs opacity-90">
              {latestResearch.errorMessage || 'Unbekannter Fehler bei der Datenabfrage.'}
            </p>
          </div>
        </div>
      )}

      {/* Empty State if no findings yet */}
      {!findings && !isRunning && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <Globe className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            Noch keine Recherche-Ergebnisse vorhanden
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">
            Starte jetzt die Online-Recherche für{' '}
            <strong>{vehicle.nickname || `${vehicle.make} ${vehicle.model}`}</strong>, um
            Motoröl-Freigaben, Serviceintervalle und Rückrufe automatisch abzurufen.
          </p>
          <button
            type="button"
            onClick={onStartResearch}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
          >
            <Sparkles className="h-4 w-4" />
            Online-Recherche starten
          </button>
        </div>
      )}

      {/* Findings Content */}
      {findings && activeFindingsJob && (
        <>
          {/* Summary + Apply Intervals Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${CONFIDENCE_META[findings.confidence].classes}`}
              >
                {CONFIDENCE_META[findings.confidence].label}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                  findings.onlineVerified
                    ? 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                {findings.onlineVerified ? 'Online verifiziert' : 'Lokale Herstellerdaten'}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                <Clock className="h-3.5 w-3.5" />
                Stand: {formatDateTimeDe(findings.researchedAt)}
              </span>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              {findings.summaryText}
            </p>

            {/* Apply Intervals Bar */}
            <div className="mt-5 flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/50 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={forceOverwrite}
                  onChange={(e) => setForceOverwrite(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                Auch manuell angepasste Intervalle überschreiben
              </label>

              <button
                type="button"
                disabled={applying}
                onClick={handleApplyIntervals}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
              >
                {applying ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                Recherchierte Intervalle übernehmen
              </button>
            </div>

            {applyFeedback && (
              <div
                className={`mt-3 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  applyFeedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                }`}
              >
                {applyFeedback.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                )}
                <span>{applyFeedback.message}</span>
              </div>
            )}
          </div>

          {/* Structured Findings Grid */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Ölservice & Motoröl */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                  <Droplets className="h-5 w-5" />
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Ölservice & Motoröl
                </h2>
              </div>
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 dark:border-slate-800/80">
                  <dt className="text-slate-500 dark:text-slate-400">Ölwechsel-Intervall</dt>
                  <dd className="text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatIntervalPair(findings.oilIntervalKm, findings.oilIntervalMonths)}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 dark:border-slate-800/80">
                  <dt className="text-slate-500 dark:text-slate-400">Ölspezifikation / Norm</dt>
                  <dd className="text-right font-mono text-xs font-semibold text-slate-900 dark:text-white">
                    {findings.oilSpec || '–'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 dark:border-slate-800/80">
                  <dt className="text-slate-500 dark:text-slate-400">Viskosität</dt>
                  <dd className="text-right font-semibold text-slate-900 dark:text-white">
                    {findings.oilViscosity || '–'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Füllmenge</dt>
                  <dd className="text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                    {findings.oilCapacityLiters || '–'}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Inspektion & Bremsflüssigkeit */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
                  <Wrench className="h-5 w-5" />
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Inspektion & Bremsflüssigkeit
                </h2>
              </div>
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 dark:border-slate-800/80">
                  <dt className="text-slate-500 dark:text-slate-400">Inspektions-Intervall</dt>
                  <dd className="text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatIntervalPair(
                      findings.inspectionIntervalKm,
                      findings.inspectionIntervalMonths
                    )}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 dark:border-slate-800/80">
                  <dt className="text-slate-500 dark:text-slate-400">Bremsflüssigkeit</dt>
                  <dd className="text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                    {findings.brakeFluidIntervalMonths
                      ? `alle ${findings.brakeFluidIntervalMonths} Monate`
                      : '–'}
                  </dd>
                </div>
                {findings.tireRecommendations && (
                  <div className="pt-1">
                    <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Reifen-Hinweis
                    </dt>
                    <dd className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {findings.tireRecommendations}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Zahnriemen / Steuerkette & Zündkerzen */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                  <Cog className="h-5 w-5" />
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Zahnriemen / Steuerkette & Zündkerzen
                </h2>
              </div>
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 dark:border-slate-800/80">
                  <dt className="text-slate-500 dark:text-slate-400">Steuerung / System</dt>
                  <dd className="text-right font-semibold text-slate-900 dark:text-white">
                    {findings.timingSystem || '–'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 dark:border-slate-800/80">
                  <dt className="text-slate-500 dark:text-slate-400">Zahnriemen-Intervall</dt>
                  <dd className="text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatIntervalPair(findings.timingIntervalKm, findings.timingIntervalMonths)}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Zündkerzen-Intervall</dt>
                  <dd className="text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatIntervalPair(
                      findings.sparkPlugsIntervalKm,
                      findings.sparkPlugsIntervalMonths
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Identifikation (FIN / HSN / TSN) */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                  <Fingerprint className="h-5 w-5" />
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Identifikation (FIN / HSN / TSN)
                </h2>
              </div>

              {findings.vinDecoded || findings.hsnResolved ? (
                <dl className="mt-4 space-y-2 text-sm">
                  {findings.hsnResolved && (
                    <>
                      <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 dark:border-slate-800/80">
                        <dt className="text-slate-500 dark:text-slate-400">KBA HSN / TSN</dt>
                        <dd className="text-right font-mono text-xs font-semibold text-slate-900 dark:text-white">
                          {findings.hsnResolved.hsn}
                          {findings.hsnResolved.tsn ? ` / ${findings.hsnResolved.tsn}` : ''}
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 dark:border-slate-800/80">
                        <dt className="text-slate-500 dark:text-slate-400">Hersteller (KBA)</dt>
                        <dd className="text-right font-semibold text-slate-900 dark:text-white">
                          {findings.hsnResolved.manufacturer}
                          {findings.hsnResolved.modelHint
                            ? ` (${findings.hsnResolved.modelHint})`
                            : ''}
                        </dd>
                      </div>
                    </>
                  )}
                  {findings.vinDecoded && (
                    <>
                      <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 dark:border-slate-800/80">
                        <dt className="text-slate-500 dark:text-slate-400">vPIC Fahrzeug</dt>
                        <dd className="text-right font-semibold text-slate-900 dark:text-white">
                          {[
                            findings.vinDecoded.make,
                            findings.vinDecoded.model,
                            findings.vinDecoded.modelYear,
                          ]
                            .filter(Boolean)
                            .join(' ') || '–'}
                        </dd>
                      </div>
                      {(findings.vinDecoded.displacementL ||
                        findings.vinDecoded.engineCylinders ||
                        findings.vinDecoded.fuelType) && (
                        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 dark:border-slate-800/80">
                          <dt className="text-slate-500 dark:text-slate-400">Motor / Antrieb</dt>
                          <dd className="text-right font-semibold text-slate-900 dark:text-white">
                            {[
                              findings.vinDecoded.displacementL
                                ? `${findings.vinDecoded.displacementL} L`
                                : null,
                              findings.vinDecoded.engineCylinders
                                ? `${findings.vinDecoded.engineCylinders} Zyl.`
                                : null,
                              findings.vinDecoded.fuelType,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </dd>
                        </div>
                      )}
                      {(findings.vinDecoded.bodyClass || findings.vinDecoded.plantCountry) && (
                        <div className="flex items-start justify-between gap-4">
                          <dt className="text-slate-500 dark:text-slate-400">Karosserie / Werk</dt>
                          <dd className="text-right font-semibold text-slate-900 dark:text-white">
                            {[findings.vinDecoded.bodyClass, findings.vinDecoded.plantCountry]
                              .filter(Boolean)
                              .join(' · ')}
                          </dd>
                        </div>
                      )}
                    </>
                  )}
                </dl>
              ) : (
                <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Keine dekodierten FIN- oder HSN/TSN-Daten in diesem Lauf vorhanden. Ergänze in den
                  Fahrzeugdaten deine 17-stellige FIN sowie HSN/TSN (Ziffern 2.1 & 2.2 im
                  Fahrzeugschein) für noch genauere Ergebnisse.
                </p>
              )}
            </div>
          </div>

          {/* Recalls & Safety Notices */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                {findings.recalls && findings.recalls.length > 0 ? (
                  <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                ) : (
                  <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                )}
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Rückrufe & Sicherheitshinweise
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Bekannte Rückrufe für diese Modellreihe – exakte Betroffenheit immer per FIN beim KBA prüfen.
                  </p>
                </div>
              </div>
              <a
                href="https://www.kba-online.de/gpsg/startServlet?adress=gpsg"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                KBA Rückrufdatenbank öffnen
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            {findings.recalls && findings.recalls.length > 0 ? (
              <div className="mt-4 space-y-3">
                {findings.recalls.map((rec, idx) => (
                  <div
                    key={`${rec.campaignNumber}-${idx}`}
                    className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-4 dark:border-amber-900/70 dark:bg-amber-950/25"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-amber-900 dark:text-amber-200">
                        Kampagne {rec.campaignNumber}
                      </span>
                      {rec.reportDate && (
                        <span className="text-xs text-amber-800/80 tabular-nums dark:text-amber-300/80">
                          {rec.reportDate}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {rec.component}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {rec.summary}
                    </p>
                    {rec.remedy && (
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                        <strong className="text-slate-800 dark:text-slate-200">Abhilfe:</strong>{' '}
                        {rec.remedy}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/20 dark:text-emerald-200">
                Keine offenen Rückruf-Meldungen in den abgefragten Online-Quellen gefunden. Für
                100 % Sicherheit empfiehlt sich ein direkter Abgleich deiner FIN beim Kraftfahrt-Bundesamt (KBA).
              </div>
            )}
          </div>

          {/* Sources */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <BookOpen className="h-4.5 w-4.5 text-blue-700 dark:text-blue-400" />
                Verwendete Quellen
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {findings.sources.length}
              </span>
            </div>

            {findings.sources.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Es wurden lokale Standard-Richtwerte verwendet.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {findings.sources.map((src, index) => {
                  const provider = PROVIDER_META[src.provider] ?? {
                    label: src.provider,
                    classes: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
                  };
                  const hasExternalUrl = /^https?:\/\//i.test(src.url);
                  return (
                    <li key={`${src.url}-${index}`} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${provider.classes}`}
                        >
                          {provider.label}
                        </span>
                        {hasExternalUrl ? (
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sm font-semibold text-blue-700 hover:underline dark:text-blue-400"
                          >
                            {src.title}
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {src.title}
                          </span>
                        )}
                      </div>
                      {src.snippet && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          {src.snippet}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}

      {/* Collapsible Job History */}
      {researchJobs.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setHistoryOpen((o) => !o)}
            className="flex w-full items-center justify-between px-5 py-4 text-left"
          >
            <span className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <History className="h-4 w-4 text-slate-500" />
              Verlauf bisheriger Recherchen ({researchJobs.length})
            </span>
            {historyOpen ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {historyOpen && (
            <div className="border-t border-slate-200/80 px-5 py-3 dark:border-slate-800">
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {researchJobs.map((job) => {
                  const statusMeta = JOB_STATUS_META[job.status];
                  return (
                    <li
                      key={job.id}
                      className="flex flex-col gap-1.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 font-semibold ${statusMeta.classes}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {job.errorMessage || job.currentStep || 'Recherche'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 tabular-nums text-slate-500 dark:text-slate-400">
                        {job.findings && (
                          <span>{CONFIDENCE_META[job.findings.confidence].label}</span>
                        )}
                        <span>{formatDateTimeDe(job.completedAt || job.createdAt)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
