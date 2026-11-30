import React, { useMemo } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  Disc3,
  Edit3,
  Euro,
  Gauge,
  Globe,
  Loader2,
  PhoneCall,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { AlertSeverity, InsuranceCoverageType, IntervalStatus } from '@shared/types';
import type { VehicleDetailsResponse } from '../api/client';
import {
  CATEGORY_LABELS,
  TIRE_SEASON_LABELS,
  formatDateDe,
  formatEur,
  formatKm,
  severityStyles,
} from '../utils/format';
import { AlertCard } from '../components/AlertCard';
import type { TabId } from '../components/Layout';
import { TuvPlakette } from '../components/TuvPlakette';

export interface DashboardPageProps {
  details: VehicleDetailsResponse;
  onNavigate: (tab: TabId) => void;
  onOpenOdometer: () => void;
  onStartResearch: () => void;
  onEditVehicle: () => void;
  onRefresh: () => void;
}

const SEVERITY_RANK: Record<AlertSeverity, number> = {
  urgent: 0,
  warning: 1,
  info: 2,
  ok: 3,
};

const INSURANCE_COVERAGE_LABELS: Record<InsuranceCoverageType, string> = {
  haftpflicht: 'Haftpflicht',
  teilkasko: 'Teilkasko',
  vollkasko: 'Vollkasko inkl. TK',
};

function ringColor(severity: AlertSeverity): string {
  switch (severity) {
    case 'urgent':
      return '#dc2626';
    case 'warning':
      return '#f59e0b';
    case 'info':
      return '#0ea5e9';
    case 'ok':
    default:
      return '#10b981';
  }
}

function worstSeverity(severities: AlertSeverity[]): AlertSeverity {
  if (severities.includes('urgent')) return 'urgent';
  if (severities.includes('warning')) return 'warning';
  if (severities.includes('info')) return 'info';
  return 'ok';
}

function pickPrimaryServiceInterval(intervals: IntervalStatus[]): IntervalStatus | null {
  const candidates = intervals.filter(
    (i) => !i.notApplicable && (i.category === 'oil_service' || i.category === 'inspection')
  );
  if (candidates.length === 0) {
    return intervals.find((i) => !i.notApplicable) ?? null;
  }
  return [...candidates].sort((a, b) => {
    const rankDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (rankDiff !== 0) return rankDiff;
    const daysA = a.effectiveDaysRemaining ?? Number.POSITIVE_INFINITY;
    const daysB = b.effectiveDaysRemaining ?? Number.POSITIVE_INFINITY;
    if (daysA !== daysB) return daysA - daysB;
    return a.category === 'oil_service' ? -1 : 1;
  })[0];
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  details,
  onNavigate,
  onOpenOdometer,
  onStartResearch,
  onEditVehicle,
  onRefresh,
}) => {
  const { overview, maintenance } = details;
  const {
    vehicle,
    healthScore,
    overallSeverity,
    assistantSummary,
    alerts,
    intervals,
    tuvStatus,
    brakes,
    tireAnalyses,
    insurance,
    insuranceStatus,
    latestResearch,
    totalMaintenanceCostEur,
    recordsCount,
  } = overview;

  const isResearchRunning =
    latestResearch?.status === 'running' || latestResearch?.status === 'queued';

  const overallStyle = severityStyles(overallSeverity);
  const clampedScore = Math.max(0, Math.min(100, Math.round(healthScore)));
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - clampedScore / 100);

  const primaryService = useMemo(() => pickPrimaryServiceInterval(intervals), [intervals]);
  const mountedTire = useMemo(
    () => tireAnalyses.find((t) => t.isMounted) ?? tireAnalyses[0] ?? null,
    [tireAnalyses]
  );

  const sortedAlerts = useMemo(
    () => [...alerts].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]),
    [alerts]
  );

  const applicableIntervals = useMemo(
    () =>
      intervals
        .filter((i) => !i.notApplicable)
        .sort((a, b) => {
          const rankDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
          if (rankDiff !== 0) return rankDiff;
          return b.progressPercent - a.progressPercent;
        }),
    [intervals]
  );

  const recentRecords = useMemo(() => maintenance.slice(0, 5), [maintenance]);

  const frontWear = Math.round(
    Math.max(brakes.front.padsWearPercent, brakes.front.discsWearPercent)
  );
  const rearWear = Math.round(
    Math.max(brakes.rear.padsWearPercent, brakes.rear.discsWearPercent)
  );
  const brakesOverallSeverity = worstSeverity([
    brakes.front.padsSeverity,
    brakes.front.discsSeverity,
    brakes.rear.padsSeverity,
    brakes.rear.discsSeverity,
    ...(brakes.fluidStatus ? [brakes.fluidStatus.severity] : []),
  ]);
  const brakesStyle = severityStyles(brakesOverallSeverity);
  const tuvStyle = severityStyles(tuvStatus.severity);
  const serviceStyle = severityStyles(primaryService?.severity ?? 'ok');
  const tireStyle = severityStyles(mountedTire?.severity ?? 'info');
  const insuranceKmStyle = severityStyles(insuranceStatus.kmSeverity);

  const displayName = vehicle.nickname?.trim() || `${vehicle.make} ${vehicle.model}`;

  return (
    <div className="space-y-6">
      {/* Live Research Progress Banner */}
      {isResearchRunning && latestResearch ? (
        <div className="rounded-2xl border border-blue-200 bg-blue-50/90 p-4 shadow-2xs dark:border-blue-900/70 dark:bg-blue-950/40">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-blue-700 dark:text-blue-400" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-blue-950 dark:text-blue-100">
                    Online-Wartungsrecherche läuft
                  </span>
                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-800 tabular-nums dark:bg-blue-900/80 dark:text-blue-200">
                    {Math.round(latestResearch.progress)} %
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-blue-800/90 dark:text-blue-200/80">
                  {latestResearch.currentStep || 'Fahrzeugdaten und Wartungsintervalle werden ermittelt...'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('research')}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
            >
              <span>Fortschritt ansehen</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-blue-200/80 dark:bg-blue-900/60">
            <div
              className="h-full rounded-full bg-blue-700 transition-all duration-500 dark:bg-blue-400"
              style={{ width: `${Math.max(8, Math.min(100, latestResearch.progress))}%` }}
            />
          </div>
        </div>
      ) : null}

      {/* Hero: Autowerk Assistent Card */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-6 md:flex-row md:items-center">
          {/* Health Score Ring */}
          <div className="flex shrink-0 items-center gap-5 md:flex-col md:gap-2">
            <div className="relative flex h-28 w-28 items-center justify-center">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  strokeWidth="8"
                  className="stroke-slate-100 dark:stroke-slate-800"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke={ringColor(overallSeverity)}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="transition-all duration-700"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
                  {clampedScore}
                </span>
                <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                  Zustand
                </span>
              </div>
            </div>

            <div className="md:text-center">
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${overallStyle.badge}`}
              >
                {overallStyle.label}
              </span>
              <p className="mt-1 text-xs text-slate-500 tabular-nums md:hidden dark:text-slate-400">
                {formatKm(vehicle.currentMileageKm)}
              </p>
            </div>
          </div>

          {/* Summary & Actions */}
          <div className="min-w-0 flex-1 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Autowerk Assistent
                </span>
                <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                  {displayName}
                </span>
              </div>
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                title="Daten aktualisieren"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Aktualisieren</span>
              </button>
            </div>

            <p className="text-[15px] leading-relaxed font-medium text-slate-800 dark:text-slate-100">
              {assistantSummary}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onOpenOdometer}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800"
              >
                <Gauge className="h-4 w-4" />
                <span>km-Stand aktualisieren</span>
              </button>

              <button
                type="button"
                onClick={onStartResearch}
                disabled={isResearchRunning}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-600/40 hover:bg-blue-50/50 hover:text-blue-800 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-blue-500/40 dark:hover:bg-blue-950/40"
              >
                {isResearchRunning ? (
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-400" />
                ) : (
                  <Globe className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                )}
                <span>
                  {isResearchRunning ? 'Recherche läuft...' : 'Online-Recherche starten'}
                </span>
              </button>

              <button
                type="button"
                onClick={onEditVehicle}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Fahrzeug bearbeiten</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Next Oil Service / Inspection */}
        <button
          type="button"
          onClick={() => onNavigate('service')}
          className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-xs transition-all hover:border-blue-600/40 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/40"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 group-hover:bg-blue-50 group-hover:text-blue-700 dark:bg-slate-800 dark:text-slate-300 dark:group-hover:bg-blue-950/60 dark:group-hover:text-blue-300">
                <Wrench className="h-4 w-4" />
              </div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {primaryService ? primaryService.label : 'Ölservice / Inspektion'}
              </span>
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${serviceStyle.badge}`}
            >
              {serviceStyle.label}
            </span>
          </div>

          <div className="mt-3 space-y-1">
            <div className="text-base font-bold text-slate-900 dark:text-white">
              {primaryService ? primaryService.humanCountdown : 'Keine Daten'}
            </div>
            {primaryService ? (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {primaryService.daysRemaining != null ? (
                  <span>
                    {primaryService.daysRemaining < 0
                      ? `${Math.abs(primaryService.daysRemaining)} Tage überfällig`
                      : `noch ${primaryService.daysRemaining} Tage`}
                  </span>
                ) : null}
                {primaryService.kmRemaining != null ? (
                  <span>
                    {primaryService.kmRemaining < 0
                      ? `${formatKm(Math.abs(primaryService.kmRemaining))} drüber`
                      : `noch ${formatKm(primaryService.kmRemaining)}`}
                  </span>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ersten Service eintragen
              </p>
            )}
          </div>

          {primaryService ? (
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full rounded-full ${serviceStyle.bar}`}
                style={{ width: `${Math.min(100, Math.max(4, primaryService.progressPercent))}%` }}
              />
            </div>
          ) : null}
        </button>

        {/* KPI 2: TÜV / HU Plakette */}
        <button
          type="button"
          onClick={() => onNavigate('tuv')}
          className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-xs transition-all hover:border-blue-600/40 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/40"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 group-hover:bg-blue-50 group-hover:text-blue-700 dark:bg-slate-800 dark:text-slate-300 dark:group-hover:bg-blue-950/60 dark:group-hover:text-blue-300">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                TÜV / HU Plakette
              </span>
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tuvStyle.badge}`}
            >
              {tuvStyle.label}
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3.5">
            <TuvPlakette
              month={tuvStatus.dueMonth}
              year={tuvStatus.dueYear}
              colorHex={tuvStatus.plaketteColorHex}
              size="sm"
            />
            <div className="min-w-0 space-y-0.5">
              <div className="text-base font-bold text-slate-900 tabular-nums dark:text-white">
                {tuvStatus.dueMonth && tuvStatus.dueYear
                  ? `${String(tuvStatus.dueMonth).padStart(2, '0')}/${tuvStatus.dueYear}`
                  : 'Offen'}
              </div>
              <p className="truncate text-xs font-medium text-slate-600 dark:text-slate-300">
                {tuvStatus.humanCountdown}
              </p>
              {tuvStatus.plaketteColorName ? (
                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                  Plakette: {tuvStatus.plaketteColorName}
                </p>
              ) : null}
            </div>
          </div>
        </button>

        {/* KPI 3: Reifen-Status */}
        <button
          type="button"
          onClick={() => onNavigate('tires')}
          className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-xs transition-all hover:border-blue-600/40 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/40"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 group-hover:bg-blue-50 group-hover:text-blue-700 dark:bg-slate-800 dark:text-slate-300 dark:group-hover:bg-blue-950/60 dark:group-hover:text-blue-300">
                <CircleDot className="h-4 w-4" />
              </div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Reifen-Status
              </span>
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tireStyle.badge}`}
            >
              {mountedTire ? tireStyle.label : 'Offen'}
            </span>
          </div>

          {mountedTire ? (
            <div className="mt-3 space-y-1">
              <div className="truncate text-base font-bold text-slate-900 dark:text-white">
                {TIRE_SEASON_LABELS[mountedTire.season]}
              </div>
              <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                {mountedTire.brand}
                {mountedTire.model ? ` ${mountedTire.model}` : ''}
                {mountedTire.isMounted ? ' · Montiert' : ''}
              </p>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {mountedTire.manufactureYear != null ? (
                  <span>
                    DOT {mountedTire.manufactureYear}
                    {mountedTire.ageYears != null ? ` (${mountedTire.ageYears} J.)` : ''}
                  </span>
                ) : null}
                {mountedTire.minTreadMm != null ? (
                  <span>Min. {mountedTire.minTreadMm.toFixed(1).replace('.', ',')} mm</span>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-1">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Kein Reifensatz hinterlegt
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sommer- oder Winterreifen mit DOT & Profil eintragen
              </p>
            </div>
          )}
        </button>

        {/* KPI 4: Bremsen-Status */}
        <button
          type="button"
          onClick={() => onNavigate('brakes')}
          className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-xs transition-all hover:border-blue-600/40 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/40"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 group-hover:bg-blue-50 group-hover:text-blue-700 dark:bg-slate-800 dark:text-slate-300 dark:group-hover:bg-blue-950/60 dark:group-hover:text-blue-300">
                <Disc3 className="h-4 w-4" />
              </div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Bremsen-Status
              </span>
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${brakesStyle.badge}`}
            >
              {brakesStyle.label}
            </span>
          </div>

          <div className="mt-3 space-y-2">
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>VA</span>
                  <span className="font-bold text-slate-900 tabular-nums dark:text-white">
                    {frontWear} %
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      severityStyles(
                        worstSeverity([brakes.front.padsSeverity, brakes.front.discsSeverity])
                      ).bar
                    }`}
                    style={{ width: `${Math.min(100, Math.max(4, frontWear))}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>HA</span>
                  <span className="font-bold text-slate-900 tabular-nums dark:text-white">
                    {rearWear} %
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      severityStyles(
                        worstSeverity([brakes.rear.padsSeverity, brakes.rear.discsSeverity])
                      ).bar
                    }`}
                    style={{ width: `${Math.min(100, Math.max(4, rearWear))}%` }}
                  />
                </div>
              </div>
            </div>

            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              Bremsflüssigkeit:{' '}
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {brakes.fluidStatus ? brakes.fluidStatus.humanCountdown : 'Nicht eingetragen'}
              </span>
            </p>
          </div>
        </button>
      </section>

      {/* Versicherung & Rest-Kilometer Summary Strip */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        {insuranceStatus.hasInsurance ? (
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            {/* Left: Provider & Coverage */}
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                <Shield className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Versicherung &amp; Rest-Kilometer
                  </span>
                  {insuranceStatus.coverageType ? (
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
                      {INSURANCE_COVERAGE_LABELS[insuranceStatus.coverageType]}
                    </span>
                  ) : null}
                  {insuranceStatus.kmRemainingInPeriod != null ? (
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${insuranceKmStyle.badge}`}
                    >
                      {insuranceStatus.kmSeverity === 'urgent'
                        ? 'Kontingent überschritten'
                        : insuranceStatus.kmSeverity === 'warning'
                          ? 'Kontingent knapp'
                          : 'Kontingent OK'}
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <span className="truncate text-base font-bold text-slate-900 dark:text-white">
                    {insuranceStatus.providerName}
                  </span>
                  {insuranceStatus.policyNumber ? (
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      Nr. {insuranceStatus.policyNumber}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Middle: Costs & Remaining Km */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-center lg:gap-6">
              <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800/50">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Beitrag (Monat / Jahr)
                </div>
                <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                  {insuranceStatus.monthlyCostEur != null ? (
                    <>
                      <span>{formatEur(insuranceStatus.monthlyCostEur)}/Mon.</span>
                      <span className="ml-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        ({formatEur(insuranceStatus.annualCostEur)}/Jahr)
                      </span>
                    </>
                  ) : (
                    <span className="text-slate-400 dark:text-slate-500">Nicht eingetragen</span>
                  )}
                </div>
              </div>

              <div className="min-w-[200px] rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800/50">
                <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span>Rest-Kilometer</span>
                  {insuranceStatus.kmUsagePercent != null ? (
                    <span className="font-semibold tabular-nums">
                      {insuranceStatus.kmUsagePercent} %
                    </span>
                  ) : null}
                </div>
                {insuranceStatus.kmRemainingInPeriod != null ? (
                  <>
                    <div
                      className={`mt-0.5 text-sm font-extrabold tabular-nums ${
                        insuranceStatus.kmRemainingInPeriod < 0
                          ? 'text-red-600 dark:text-red-400'
                          : insuranceStatus.kmSeverity === 'warning'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {insuranceStatus.kmRemainingInPeriod < 0
                        ? `+${formatKm(Math.abs(insuranceStatus.kmRemainingInPeriod))} über Limit`
                        : `${formatKm(insuranceStatus.kmRemainingInPeriod)} frei`}
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className={`h-full rounded-full ${insuranceKmStyle.bar}`}
                        style={{
                          width: `${Math.min(100, Math.max(4, insuranceStatus.kmUsagePercent ?? 0))}%`,
                        }}
                      />
                    </div>
                  </>
                ) : (
                  <div className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    {insuranceStatus.agreedAnnualKm != null
                      ? `Limit: ${formatKm(insuranceStatus.agreedAnnualKm)}/Jahr`
                      : 'Start-km noch offen'}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Actions */}
            <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
              {insurance?.phoneClaims ? (
                <a
                  href={`tel:${insurance.phoneClaims.replace(/[^\d+]/g, '')}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
                  title="24h Schadenhotline anrufen"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  <span>24h Notruf</span>
                </a>
              ) : null}
              <button
                type="button"
                onClick={() => onNavigate('insurance')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-800"
              >
                <span>Versicherung öffnen</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Versicherung &amp; Rest-Kilometer noch nicht eingerichtet
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Hinterlege Police, 24h-Schadenhotline, Beitrag und Kilometer-Kontingent für deine
                  Notfallkarte.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('insurance')}
              className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-800"
            >
              <span>Versicherung öffnen</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* Wichtige Hinweise & Empfehlungen */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Wichtige Hinweise & Empfehlungen
          </h2>
          {sortedAlerts.length > 0 ? (
            <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
              {sortedAlerts.length} {sortedAlerts.length === 1 ? 'Hinweis' : 'Hinweise'}
            </span>
          ) : null}
        </div>

        {sortedAlerts.length > 0 ? (
          <div className="space-y-2.5">
            {sortedAlerts.map((alert) => (
              <AlertCard key={alert.id} alert={alert} onNavigate={onNavigate} />
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/25">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                Alles aktuell!
              </h3>
              <p className="text-xs text-emerald-800/90 dark:text-emerald-300/80">
                Für {displayName} stehen derzeit keine dringenden Wartungen, TÜV-Termine oder Reifen-Warnungen an.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Bottom Grid: Maintenance Progress + Recent Records & Costs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Wartungs-Fortschritt */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4.5 w-4.5 text-blue-700 dark:text-blue-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Wartungs-Fortschritt
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('service')}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
            >
              <span>Alle Intervalle</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {applicableIntervals.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {applicableIntervals.map((item) => {
                const st = severityStyles(item.severity);
                const pct = Math.min(100, Math.max(0, Math.round(item.progressPercent)));
                return (
                  <div
                    key={item.category}
                    className="rounded-xl border border-slate-200/70 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/30"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.label}
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.badge}`}
                      >
                        {st.label}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {item.humanCountdown}
                      </span>
                      <span className="font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                        {Math.round(item.progressPercent)} %
                      </span>
                    </div>

                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700">
                      <div
                        className={`h-full rounded-full transition-all ${st.bar}`}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      <span>
                        Fällig: {item.nextDueDate ? formatDateDe(item.nextDueDate) : '–'}
                      </span>
                      <span>
                        {item.nextDueKm != null ? formatKm(item.nextDueKm) : 'Zeitintervall'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Keine aktiven Wartungsintervalle konfiguriert.
            </div>
          )}
        </section>

        {/* Letzte Einträge & Gesamtkosten */}
        <section className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Euro className="h-4.5 w-4.5 text-blue-700 dark:text-blue-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Letzte Einträge
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('service')}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
            >
              <span>Service</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Gesamtkosten
              </div>
              <div className="mt-0.5 text-base font-extrabold text-slate-900 tabular-nums dark:text-white">
                {formatEur(totalMaintenanceCostEur)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Einträge gesamt
              </div>
              <div className="mt-0.5 text-base font-extrabold text-slate-900 tabular-nums dark:text-white">
                {recordsCount}
              </div>
            </div>
          </div>

          {recentRecords.length > 0 ? (
            <ul className="flex-1 divide-y divide-slate-100 dark:divide-slate-800">
              {recentRecords.map((rec) => (
                <li key={rec.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {rec.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      <span>{formatDateDe(rec.performedAt)}</span>
                      {rec.mileageKm != null ? <span>· {formatKm(rec.mileageKm)}</span> : null}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                      {CATEGORY_LABELS[rec.category]}
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-slate-800 tabular-nums dark:text-slate-200">
                    {formatEur(rec.costEur)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 p-5 text-center dark:border-slate-700">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Noch keine Wartungen dokumentiert.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('service')}
                className="mt-2.5 cursor-pointer rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Ersten Service eintragen
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
