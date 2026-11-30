import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Disc3,
  Droplets,
  Euro,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { AlertSeverity, BrakeAxisStatus, MaintenanceCategory } from '@shared/types';
import { api, type MaintenanceInput, type VehicleDetailsResponse } from '../api/client';
import {
  CATEGORY_LABELS,
  formatDateDe,
  formatEur,
  formatKm,
  severityStyles,
} from '../utils/format';

export interface BrakesPageProps {
  details: VehicleDetailsResponse;
  onRefresh: () => void;
}

type BrakeCategory =
  | 'brakes_front_pads'
  | 'brakes_front_discs'
  | 'brakes_rear_pads'
  | 'brakes_rear_discs'
  | 'brake_fluid';

const BRAKE_CATEGORIES: ReadonlySet<MaintenanceCategory> = new Set<BrakeCategory>([
  'brakes_front_pads',
  'brakes_front_discs',
  'brakes_rear_pads',
  'brakes_rear_discs',
  'brake_fluid',
]);

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500';

const LABEL_CLASS =
  'mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300';

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseOptionalInt(val: string): number | null {
  const cleaned = val.trim().replace(/\./g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

function parseOptionalEur(val: string): number | null {
  const cleaned = val.trim().replace(/\s/g, '').replace('€', '').replace(',', '.');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

function worstSeverity(a: AlertSeverity, b: AlertSeverity): AlertSeverity {
  const order: AlertSeverity[] = ['urgent', 'warning', 'info', 'ok'];
  return order.find((s) => s === a || s === b) ?? 'ok';
}

function schematicColor(severity: AlertSeverity): string {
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

interface BrakeComponentBlockProps {
  title: string;
  lastDate: string | null;
  lastKm: number | null;
  kmSince: number | null;
  remainingKm: number | null;
  estimatedLifeKm: number;
  wearPercent: number;
  severity: AlertSeverity;
  actionLabel: string;
  onAction: () => void;
}

const BrakeComponentBlock: React.FC<BrakeComponentBlockProps> = ({
  title,
  lastDate,
  lastKm,
  kmSince,
  remainingKm,
  estimatedLifeKm,
  wearPercent,
  severity,
  actionLabel,
  onAction,
}) => {
  const st = severityStyles(severity);
  const clampedWear = Math.min(100, Math.max(0, Math.round(wearPercent)));

  return (
    <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
        <span
          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${st.badge}`}
        >
          {st.label}
        </span>
      </div>

      <div className="mt-3 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            Geschätzter Verschleiß
          </span>
          <span className="font-bold text-slate-900 tabular-nums dark:text-white">
            {Math.round(wearPercent)} %
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700">
          <div
            className={`h-full rounded-full transition-all ${st.bar}`}
            style={{ width: `${Math.max(4, clampedWear)}%` }}
          />
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
        <div>
          <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase dark:text-slate-500">
            Letzter Wechsel
          </div>
          <div className="mt-0.5 font-semibold text-slate-800 tabular-nums dark:text-slate-200">
            {lastDate ? formatDateDe(lastDate) : 'Nicht dokumentiert'}
          </div>
          {lastKm != null ? (
            <div className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              bei {formatKm(lastKm)}
            </div>
          ) : null}
        </div>

        <div>
          <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase dark:text-slate-500">
            Gefahren seitdem
          </div>
          <div className="mt-0.5 font-semibold text-slate-800 tabular-nums dark:text-slate-200">
            {formatKm(kmSince)}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            Richtwert: {formatKm(estimatedLifeKm)}
          </div>
        </div>

        <div className="col-span-2 flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 dark:bg-slate-900/70">
          <span className="text-slate-500 dark:text-slate-400">
            Geschätzte Restlaufleistung
          </span>
          <span className={`font-bold tabular-nums ${st.text}`}>
            {remainingKm != null
              ? remainingKm <= 0
                ? 'Wechsel prüfen (0 km)'
                : `ca. ${formatKm(remainingKm)}`
              : '–'}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={onAction}
        className="mt-3.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:border-blue-600/40 hover:bg-blue-50/70 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-blue-500/40 dark:hover:bg-blue-950/50 dark:hover:text-blue-200"
      >
        <Plus className="h-3.5 w-3.5" />
        <span>{actionLabel}</span>
      </button>
    </div>
  );
};

interface BrakeAxisCardProps {
  axis: BrakeAxisStatus;
  shortCode: 'VA' | 'HA';
  onLogPads: () => void;
  onLogDiscs: () => void;
}

const BrakeAxisCard: React.FC<BrakeAxisCardProps> = ({
  axis,
  shortCode,
  onLogPads,
  onLogDiscs,
}) => {
  const overall = worstSeverity(axis.padsSeverity, axis.discsSeverity);
  const st = severityStyles(overall);

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 font-mono text-xs font-extrabold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
            {shortCode}
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {axis.label}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {shortCode === 'VA'
                ? 'Höhere Bremslast (ca. 70 % Bremskraft)'
                : 'Stabilisierungsachse (ca. 30 % Bremskraft)'}
            </p>
          </div>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.badge}`}
        >
          {st.label}
        </span>
      </div>

      <div className="space-y-3.5">
        <BrakeComponentBlock
          title="Bremsbeläge"
          lastDate={axis.padsLastDate}
          lastKm={axis.padsLastKm}
          kmSince={axis.padsKmSince}
          remainingKm={axis.padsRemainingKm}
          estimatedLifeKm={axis.padsEstimatedLifeKm}
          wearPercent={axis.padsWearPercent}
          severity={axis.padsSeverity}
          actionLabel="Beläge getauscht eintragen"
          onAction={onLogPads}
        />

        <BrakeComponentBlock
          title="Bremsscheiben"
          lastDate={axis.discsLastDate}
          lastKm={axis.discsLastKm}
          kmSince={axis.discsKmSince}
          remainingKm={axis.discsRemainingKm}
          estimatedLifeKm={axis.discsEstimatedLifeKm}
          wearPercent={axis.discsWearPercent}
          severity={axis.discsSeverity}
          actionLabel="Scheiben getauscht eintragen"
          onAction={onLogDiscs}
        />
      </div>
    </section>
  );
};

interface QuickBrakeFormState {
  category: BrakeCategory;
  bothPadsAndDiscs: boolean;
  performedAt: string;
  mileageKm: string;
  costEur: string;
  workshop: string;
  partsUsed: string;
  notes: string;
}

export const BrakesPage: React.FC<BrakesPageProps> = ({ details, onRefresh }) => {
  const { overview, maintenance } = details;
  const { vehicle, brakes } = overview;

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [form, setForm] = useState<QuickBrakeFormState>(() => ({
    category: 'brakes_front_pads',
    bothPadsAndDiscs: false,
    performedAt: todayIso(),
    mileageKm: String(vehicle.currentMileageKm),
    costEur: '',
    workshop: vehicle.workshopName ?? '',
    partsUsed: '',
    notes: '',
  }));

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);

  useEffect(() => {
    setConfirmDeleteId(null);
    setHistoryError(null);
  }, [vehicle.id]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, saving]);

  const openBrakeModal = (category: BrakeCategory) => {
    setForm({
      category,
      bothPadsAndDiscs: false,
      performedAt: todayIso(),
      mileageKm: String(vehicle.currentMileageKm),
      costEur: '',
      workshop: vehicle.workshopName ?? '',
      partsUsed: '',
      notes: '',
    });
    setModalError(null);
    setModalOpen(true);
  };

  const brakeHistory = useMemo(
    () => maintenance.filter((r) => BRAKE_CATEGORIES.has(r.category)),
    [maintenance]
  );

  const totalBrakeCost = useMemo(
    () => brakeHistory.reduce((sum, r) => sum + (r.costEur ?? 0), 0),
    [brakeHistory]
  );

  const isAxisPart = form.category !== 'brake_fluid';
  const isFrontAxis =
    form.category === 'brakes_front_pads' || form.category === 'brakes_front_discs';

  const handleSaveBrakeLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    if (!form.performedAt.trim()) {
      setModalError('Bitte wähle ein Datum aus.');
      return;
    }

    const mileageKm = parseOptionalInt(form.mileageKm);
    const costEur = parseOptionalEur(form.costEur);
    const workshop = form.workshop.trim() || null;
    const partsUsed = form.partsUsed.trim() || null;
    const notes = form.notes.trim() || null;

    setSaving(true);
    try {
      if (isAxisPart && form.bothPadsAndDiscs) {
        const padsCat: BrakeCategory = isFrontAxis
          ? 'brakes_front_pads'
          : 'brakes_rear_pads';
        const discsCat: BrakeCategory = isFrontAxis
          ? 'brakes_front_discs'
          : 'brakes_rear_discs';
        const axisLabel = isFrontAxis ? 'Vorderachse' : 'Hinterachse';

        const padsPayload: MaintenanceInput = {
          category: padsCat,
          title: `Bremsbeläge ${axisLabel} gewechselt (inkl. Scheiben)`,
          performedAt: form.performedAt.trim(),
          mileageKm,
          costEur,
          workshop,
          partsUsed,
          notes,
        };
        const discsPayload: MaintenanceInput = {
          category: discsCat,
          title: `Bremsscheiben ${axisLabel} gewechselt`,
          performedAt: form.performedAt.trim(),
          mileageKm,
          costEur: null,
          workshop,
          partsUsed,
          notes: notes
            ? `${notes} (Gesamtkosten beim Beläge-Eintrag verbucht)`
            : 'Zusammen mit Bremsbelägen gewechselt (Gesamtkosten dort verbucht)',
        };

        await api.createMaintenance(vehicle.id, padsPayload);
        await api.createMaintenance(vehicle.id, discsPayload);
      } else {
        const payload: MaintenanceInput = {
          category: form.category,
          title:
            form.category === 'brake_fluid'
              ? 'Bremsflüssigkeit gewechselt'
              : `${CATEGORY_LABELS[form.category]} gewechselt`,
          performedAt: form.performedAt.trim(),
          mileageKm,
          costEur,
          workshop,
          partsUsed,
          notes,
        };
        await api.createMaintenance(vehicle.id, payload);
      }

      setModalOpen(false);
      onRefresh();
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : 'Bremsen-Eintrag konnte nicht gespeichert werden.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecord = async (recordId: string) => {
    setDeletingId(recordId);
    setHistoryError(null);
    try {
      await api.deleteMaintenance(recordId);
      setConfirmDeleteId(null);
      onRefresh();
    } catch (err) {
      setHistoryError(
        err instanceof Error
          ? err.message
          : 'Eintrag konnte nicht gelöscht werden.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const frontOverall = worstSeverity(brakes.front.padsSeverity, brakes.front.discsSeverity);
  const rearOverall = worstSeverity(brakes.rear.padsSeverity, brakes.rear.discsSeverity);
  const fluid = brakes.fluidStatus;
  const fluidStyle = severityStyles(fluid?.severity ?? 'info');
  const fluidPct = fluid ? Math.min(100, Math.max(0, Math.round(fluid.progressPercent))) : 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Bremsen-Cockpit
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Verschleißübersicht für Vorder- und Hinterachse sowie Bremsflüssigkeit bei{' '}
            <span className="font-semibold text-slate-700 tabular-nums dark:text-slate-300">
              {formatKm(vehicle.currentMileageKm)}
            </span>
            .
          </p>
        </div>

        <button
          type="button"
          onClick={() => openBrakeModal('brakes_front_pads')}
          className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-800"
        >
          <Plus className="h-4 w-4" />
          <span>Bremsenwechsel eintragen</span>
        </button>
      </div>

      {/* Visual 2-Axis Schematic Overview */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col items-center gap-6 md:flex-row md:justify-between">
          <div className="space-y-1.5 text-center md:max-w-xs md:text-left">
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <Disc3 className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
              2-Achsen-Bremsstatus
            </div>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Geschätzter Verschleiß auf Basis deiner gefahrenen Kilometer seit dem letzten Wechsel.
              Die tatsächliche Belagstärke bitte regelmäßig bei Reifenwechsel oder Inspektion prüfen.
            </p>
          </div>

          {/* Crisp Top-Down Axle Diagram SVG */}
          <div className="w-full max-w-md">
            <svg
              viewBox="0 0 360 116"
              className="h-auto w-full"
              role="img"
              aria-label="Schematische Darstellung von Vorderachse und Hinterachse"
            >
              {/* Vehicle direction hint */}
              <text
                x="56"
                y="14"
                textAnchor="middle"
                className="fill-slate-400 dark:fill-slate-500"
                fontSize="10"
                fontWeight="700"
              >
                VORDERACHSE (VA)
              </text>
              <text
                x="304"
                y="14"
                textAnchor="middle"
                className="fill-slate-400 dark:fill-slate-500"
                fontSize="10"
                fontWeight="700"
              >
                HINTERACHSE (HA)
              </text>

              {/* Subtle chassis outline */}
              <rect
                x="36"
                y="32"
                width="288"
                height="62"
                rx="22"
                fill="none"
                className="stroke-slate-200 dark:stroke-slate-700"
                strokeWidth="2"
                strokeDasharray="5 4"
              />

              {/* Central drivetrain spine */}
              <line
                x1="74"
                y1="63"
                x2="286"
                y2="63"
                className="stroke-slate-300 dark:stroke-slate-700"
                strokeWidth="3"
                strokeLinecap="round"
              />

              {/* Front axle shaft */}
              <line
                x1="74"
                y1="30"
                x2="74"
                y2="96"
                stroke={schematicColor(frontOverall)}
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              {/* Front Left & Right Brake Assemblies */}
              <rect
                x="58"
                y="22"
                width="32"
                height="13"
                rx="5"
                fill={schematicColor(frontOverall)}
              />
              <rect
                x="58"
                y="91"
                width="32"
                height="13"
                rx="5"
                fill={schematicColor(frontOverall)}
              />
              <circle cx="74" cy="63" r="14" fill={schematicColor(frontOverall)} fillOpacity="0.16" stroke={schematicColor(frontOverall)} strokeWidth="2" />
              <text
                x="74"
                y="63"
                textAnchor="middle"
                dominantBaseline="central"
                fill={schematicColor(frontOverall)}
                fontSize="10"
                fontWeight="800"
              >
                VA
              </text>

              {/* Direction arrow inside chassis */}
              <path
                d="M 192 63 L 164 63 M 172 56 L 164 63 L 172 70"
                fill="none"
                className="stroke-slate-400 dark:stroke-slate-500"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <text
                x="180"
                y="84"
                textAnchor="middle"
                className="fill-slate-400 dark:fill-slate-500"
                fontSize="9"
                fontWeight="600"
              >
                Fahrtrichtung
              </text>

              {/* Rear axle shaft */}
              <line
                x1="286"
                y1="30"
                x2="286"
                y2="96"
                stroke={schematicColor(rearOverall)}
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              {/* Rear Left & Right Brake Assemblies */}
              <rect
                x="270"
                y="22"
                width="32"
                height="13"
                rx="5"
                fill={schematicColor(rearOverall)}
              />
              <rect
                x="270"
                y="91"
                width="32"
                height="13"
                rx="5"
                fill={schematicColor(rearOverall)}
              />
              <circle cx="286" cy="63" r="14" fill={schematicColor(rearOverall)} fillOpacity="0.16" stroke={schematicColor(rearOverall)} strokeWidth="2" />
              <text
                x="286"
                y="63"
                textAnchor="middle"
                dominantBaseline="central"
                fill={schematicColor(rearOverall)}
                fontSize="10"
                fontWeight="800"
              >
                HA
              </text>
            </svg>
          </div>
        </div>
      </section>

      {/* Side-by-Side VA & HA Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BrakeAxisCard
          axis={brakes.front}
          shortCode="VA"
          onLogPads={() => openBrakeModal('brakes_front_pads')}
          onLogDiscs={() => openBrakeModal('brakes_front_discs')}
        />
        <BrakeAxisCard
          axis={brakes.rear}
          shortCode="HA"
          onLogPads={() => openBrakeModal('brakes_rear_pads')}
          onLogDiscs={() => openBrakeModal('brakes_rear_discs')}
        />
      </div>

      {/* Bremsflüssigkeit Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400">
              <Droplets className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Bremsflüssigkeit
                </h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${fluidStyle.badge}`}
                >
                  {fluid ? fluidStyle.label : 'Prüfen'}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Intervall: alle {fluid?.intervalMonths ?? 24} Monate
                </span>
              </div>

              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {fluid
                  ? fluid.humanCountdown
                  : 'Noch kein Bremsflüssigkeitswechsel dokumentiert (empfohlen alle 24 Monate).'}
              </p>

              {fluid?.recommendation ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {fluid.recommendation}
                </p>
              ) : null}

              {fluid ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  <span>
                    Letzter Wechsel:{' '}
                    <strong className="text-slate-700 dark:text-slate-300">
                      {formatDateDe(fluid.lastPerformedAt)}
                    </strong>
                    {fluid.lastMileageKm != null
                      ? ` (${formatKm(fluid.lastMileageKm)})`
                      : ''}
                  </span>
                  <span>
                    Nächster Wechsel:{' '}
                    <strong className="text-slate-700 dark:text-slate-300">
                      {formatDateDe(fluid.nextDueDate)}
                    </strong>
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={() => openBrakeModal('brake_fluid')}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800"
          >
            <Droplets className="h-4 w-4" />
            <span>Bremsflüssigkeit gewechselt</span>
          </button>
        </div>

        {fluid ? (
          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${fluidStyle.bar}`}
              style={{ width: `${Math.max(4, fluidPct)}%` }}
            />
          </div>
        ) : null}
      </section>

      {/* Filtered Bremsen-Historie */}
      <section className="rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Bremsen-Historie
            </h2>
            <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {brakeHistory.length}{' '}
              {brakeHistory.length === 1 ? 'Eintrag' : 'Einträge'} · Gesamtkosten Bremsen:{' '}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {formatEur(totalBrakeCost)}
              </span>
            </p>
          </div>
        </div>

        {historyError ? (
          <div className="mx-5 mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{historyError}</span>
          </div>
        ) : null}

        {brakeHistory.length > 0 ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {brakeHistory.map((rec) => {
              const isConfirming = confirmDeleteId === rec.id;
              const isDeleting = deletingId === rec.id;

              return (
                <div
                  key={rec.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:px-5"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {CATEGORY_LABELS[rec.category]}
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {rec.title}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        {formatDateDe(rec.performedAt)}
                      </span>
                      {rec.mileageKm != null ? <span>bei {formatKm(rec.mileageKm)}</span> : null}
                      {rec.workshop ? <span>· {rec.workshop}</span> : null}
                    </div>
                    {rec.partsUsed || rec.notes ? (
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {rec.partsUsed ? (
                          <span className="mr-3">
                            <strong>Teile:</strong> {rec.partsUsed}
                          </span>
                        ) : null}
                        {rec.notes ? (
                          <span className="text-slate-500 dark:text-slate-400">{rec.notes}</span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <span className="text-sm font-extrabold text-slate-900 tabular-nums dark:text-white">
                      {formatEur(rec.costEur)}
                    </span>

                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={isDeleting}
                          className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          Abbrechen
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(rec.id)}
                          disabled={isDeleting}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          {isDeleting ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Trash2 className="h-3 w-3" />
                          )}
                          <span>Löschen</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(rec.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        title="Eintrag löschen"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-8 text-center">
            <Disc3 className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
              Noch keine Bremsen-Einträge vorhanden
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Trage deinen letzten Belag-, Scheiben- oder Bremsflüssigkeitswechsel direkt über die Karten oben ein.
            </p>
          </div>
        )}
      </section>

      {/* Quick-Log Brake Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="brake-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setModalOpen(false);
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
                  <Disc3 className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    id="brake-modal-title"
                    className="text-base font-bold text-slate-900 dark:text-white"
                  >
                    Bremsen-Wechsel eintragen
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {CATEGORY_LABELS[form.category]}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Schließen"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBrakeLog} className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
                {modalError ? (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                ) : null}

                <div>
                  <label htmlFor="brk-cat" className={LABEL_CLASS}>
                    Bereich / Bauteil
                  </label>
                  <select
                    id="brk-cat"
                    value={form.category}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        category: e.target.value as BrakeCategory,
                        bothPadsAndDiscs:
                          e.target.value === 'brake_fluid' ? false : prev.bothPadsAndDiscs,
                      }))
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="brakes_front_pads">
                      {CATEGORY_LABELS.brakes_front_pads}
                    </option>
                    <option value="brakes_front_discs">
                      {CATEGORY_LABELS.brakes_front_discs}
                    </option>
                    <option value="brakes_rear_pads">
                      {CATEGORY_LABELS.brakes_rear_pads}
                    </option>
                    <option value="brakes_rear_discs">
                      {CATEGORY_LABELS.brakes_rear_discs}
                    </option>
                    <option value="brake_fluid">{CATEGORY_LABELS.brake_fluid}</option>
                  </select>
                </div>

                {/* Handy Combined Toggle: Beläge & Scheiben zusammen gewechselt */}
                {isAxisPart ? (
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-blue-200/80 bg-blue-50/60 p-3.5 dark:border-blue-900/60 dark:bg-blue-950/30">
                    <input
                      type="checkbox"
                      checked={form.bothPadsAndDiscs}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          bothPadsAndDiscs: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-blue-950 dark:text-blue-100">
                        Beläge & Scheiben zusammen gewechselt ({isFrontAxis ? 'VA' : 'HA'})
                      </div>
                      <p className="mt-0.5 text-blue-800/80 dark:text-blue-300/80">
                        Trägt sowohl Bremsbeläge als auch Bremsscheiben für die{' '}
                        {isFrontAxis ? 'Vorderachse' : 'Hinterachse'} ein. Gesamtkosten werden
                        einmalig verbucht.
                      </p>
                    </div>
                  </label>
                ) : null}

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="brk-date" className={LABEL_CLASS}>
                      Datum <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="brk-date"
                      type="date"
                      required
                      value={form.performedAt}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, performedAt: e.target.value }))
                      }
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="brk-km" className={LABEL_CLASS}>
                      Kilometerstand (km)
                    </label>
                    <input
                      id="brk-km"
                      type="number"
                      min={0}
                      value={form.mileageKm}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, mileageKm: e.target.value }))
                      }
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="brk-cost" className={LABEL_CLASS}>
                      Kosten (€)
                    </label>
                    <div className="relative">
                      <Euro className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="brk-cost"
                        type="text"
                        inputMode="decimal"
                        value={form.costEur}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, costEur: e.target.value }))
                        }
                        placeholder="z. B. 420,00"
                        className={`${INPUT_CLASS} pl-8 tabular-nums`}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="brk-workshop" className={LABEL_CLASS}>
                      Werkstatt
                    </label>
                    <input
                      id="brk-workshop"
                      type="text"
                      value={form.workshop}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, workshop: e.target.value }))
                      }
                      placeholder="z. B. Meisterbetrieb Huber"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="brk-parts" className={LABEL_CLASS}>
                    Verwendete Teile / Hersteller (optional)
                  </label>
                  <input
                    id="brk-parts"
                    type="text"
                    value={form.partsUsed}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, partsUsed: e.target.value }))
                    }
                    placeholder={
                      form.category === 'brake_fluid'
                        ? 'z. B. ATE SL.6 DOT 4'
                        : 'z. B. ATE PowerDisc + ATE Ceramic Beläge'
                    }
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="brk-notes" className={LABEL_CLASS}>
                    Notizen (optional)
                  </label>
                  <textarea
                    id="brk-notes"
                    rows={2}
                    value={form.notes}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, notes: e.target.value }))
                    }
                    placeholder="z. B. Bremssättel gereinigt, Verschleißkontakt erneuert"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/80 bg-slate-50/80 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/90">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <span>
                    {saving
                      ? 'Speichert...'
                      : isAxisPart && form.bothPadsAndDiscs
                        ? 'Beides speichern'
                        : 'Speichern'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};
