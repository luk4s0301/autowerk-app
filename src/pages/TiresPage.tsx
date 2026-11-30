import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  CloudSun,
  Edit3,
  Gauge,
  Info,
  Loader2,
  MapPin,
  Plus,
  Route,
  ShieldAlert,
  Snowflake,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { TireAnalysis, TireSeason, TireSet } from '@shared/types';
import { api, type TireSetInput, type VehicleDetailsResponse } from '../api/client';
import {
  TIRE_SEASON_LABELS,
  formatDateDe,
  formatKm,
  parseDotPreview,
  severityStyles,
} from '../utils/format';

export interface TiresPageProps {
  details: VehicleDetailsResponse;
  onRefresh: () => void;
}

interface TireFormState {
  season: TireSeason;
  brand: string;
  model: string;
  size: string;
  dotCode: string;
  treadDepthFlMm: string;
  treadDepthFrMm: string;
  treadDepthRlMm: string;
  treadDepthRrMm: string;
  pressureFrontBar: string;
  pressureRearBar: string;
  purchasedAt: string;
  kmDriven: string;
  storageLocation: string;
  isMounted: boolean;
  notes: string;
}

const EMPTY_FORM: TireFormState = {
  season: 'sommer',
  brand: '',
  model: '',
  size: '',
  dotCode: '',
  treadDepthFlMm: '',
  treadDepthFrMm: '',
  treadDepthRlMm: '',
  treadDepthRrMm: '',
  pressureFrontBar: '',
  pressureRearBar: '',
  purchasedAt: '',
  kmDriven: '',
  storageLocation: '',
  isMounted: false,
  notes: '',
};

function parseOptionalNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function extractDotWeekYear(dotRaw: string): { week: number | null; year: number | null } {
  const digits = dotRaw.replace(/\D/g, '');
  if (digits.length < 4) return { week: null, year: null };
  const code = digits.slice(-4);
  const week = Number(code.slice(0, 2));
  const yy = Number(code.slice(2, 4));
  if (week < 1 || week > 53) return { week: null, year: null };
  const currentYear = new Date().getFullYear();
  const year = 2000 + yy <= currentYear + 1 ? 2000 + yy : 1900 + yy;
  return { week, year };
}

function formatDecimalDe(val: number | null | undefined, digits = 1): string {
  if (val == null || !Number.isFinite(val)) return '–';
  return val.toLocaleString('de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function getSeasonMeta(season: TireSeason) {
  switch (season) {
    case 'sommer':
      return {
        label: TIRE_SEASON_LABELS.sommer,
        Icon: Sun,
        iconBg: 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
        pill: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
        recommendedMinMm: 3.0,
      };
    case 'winter':
      return {
        label: TIRE_SEASON_LABELS.winter,
        Icon: Snowflake,
        iconBg: 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
        pill: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900',
        recommendedMinMm: 4.0,
      };
    case 'ganzjahr':
    default:
      return {
        label: TIRE_SEASON_LABELS.ganzjahr,
        Icon: CloudSun,
        iconBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
        pill: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-900',
        recommendedMinMm: 4.0,
      };
  }
}

function getDotAgeBadgeStyle(ageYears: number | null): {
  classes: string;
  label: string;
} {
  if (ageYears == null) {
    return {
      classes:
        'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
      label: 'Alter unbekannt',
    };
  }
  const rounded = Math.floor(ageYears);
  const ageText =
    ageYears < 1
      ? '< 1 Jahr'
      : `${ageYears.toLocaleString('de-DE', { maximumFractionDigits: 1 })} ${rounded === 1 ? 'Jahr' : 'Jahre'}`;

  if (ageYears >= 10) {
    return {
      classes:
        'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/70 dark:text-red-300 dark:border-red-900',
      label: `${ageText} · Kritisch`,
    };
  }
  if (ageYears >= 8) {
    return {
      classes:
        'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-900',
      label: `${ageText} · Ersetzen`,
    };
  }
  if (ageYears >= 6) {
    return {
      classes:
        'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-900',
      label: `${ageText} · Prüfen`,
    };
  }
  return {
    classes:
      'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-900',
    label: `${ageText} · Gut`,
  };
}

function getTreadCellStyles(mm: number | null, recommendedMin: number) {
  if (mm == null || !Number.isFinite(mm)) {
    return {
      container:
        'bg-slate-50 border-slate-200/80 text-slate-500 dark:bg-slate-800/50 dark:border-slate-800 dark:text-slate-400',
      bar: 'bg-slate-300 dark:bg-slate-700',
      valueText: 'text-slate-400 dark:text-slate-500',
      percent: 0,
    };
  }
  const percent = Math.max(8, Math.min(100, Math.round((mm / 8) * 100)));
  if (mm <= 1.8) {
    return {
      container:
        'bg-red-50/80 border-red-200 text-red-900 dark:bg-red-950/35 dark:border-red-900/70 dark:text-red-200',
      bar: 'bg-red-600 dark:bg-red-500',
      valueText: 'text-red-700 dark:text-red-300',
      percent,
    };
  }
  if (mm < recommendedMin) {
    return {
      container:
        'bg-amber-50/80 border-amber-200 text-amber-900 dark:bg-amber-950/35 dark:border-amber-900/70 dark:text-amber-200',
      bar: 'bg-amber-500',
      valueText: 'text-amber-700 dark:text-amber-300',
      percent,
    };
  }
  return {
    container:
      'bg-emerald-50/60 border-emerald-200/80 text-emerald-900 dark:bg-emerald-950/25 dark:border-emerald-900/60 dark:text-emerald-200',
    bar: 'bg-emerald-500',
    valueText: 'text-emerald-700 dark:text-emerald-300',
    percent,
  };
}

function tireSetToForm(set: TireSet): TireFormState {
  return {
    season: set.season,
    brand: set.brand,
    model: set.model ?? '',
    size: set.size,
    dotCode: set.dotCode ?? '',
    treadDepthFlMm: set.treadDepthFlMm != null ? String(set.treadDepthFlMm) : '',
    treadDepthFrMm: set.treadDepthFrMm != null ? String(set.treadDepthFrMm) : '',
    treadDepthRlMm: set.treadDepthRlMm != null ? String(set.treadDepthRlMm) : '',
    treadDepthRrMm: set.treadDepthRrMm != null ? String(set.treadDepthRrMm) : '',
    pressureFrontBar: set.pressureFrontBar != null ? String(set.pressureFrontBar) : '',
    pressureRearBar: set.pressureRearBar != null ? String(set.pressureRearBar) : '',
    purchasedAt: set.purchasedAt ?? '',
    kmDriven: set.kmDriven != null ? String(set.kmDriven) : '',
    storageLocation: set.storageLocation ?? '',
    isMounted: set.isMounted,
    notes: set.notes ?? '',
  };
}

export function TiresPage({ details, onRefresh }: TiresPageProps) {
  const { overview, tires } = details;
  const vehicle = overview.vehicle;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSet, setEditingSet] = useState<TireSet | null>(null);
  const [form, setForm] = useState<TireFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  const analysisMap = useMemo(() => {
    const map = new Map<string, TireAnalysis>();
    for (const a of overview.tireAnalyses) {
      map.set(a.tireSetId, a);
    }
    return map;
  }, [overview.tireAnalyses]);

  const sortedTires = useMemo(() => {
    return [...tires].sort((a, b) => {
      if (a.isMounted !== b.isMounted) return a.isMounted ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [tires]);

  const dotPreview = useMemo(() => parseDotPreview(form.dotCode), [form.dotCode]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  const openCreateModal = () => {
    setEditingSet(null);
    setForm({
      ...EMPTY_FORM,
      isMounted: tires.length === 0,
    });
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (set: TireSet) => {
    setEditingSet(set);
    setForm(tireSetToForm(set));
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.brand.trim() || !form.size.trim()) {
      setError('Bitte mindestens Marke und Reifengröße angeben.');
      return;
    }

    setSaving(true);
    setError(null);

    const parsedDot = extractDotWeekYear(form.dotCode);

    const payload: TireSetInput = {
      season: form.season,
      brand: form.brand.trim(),
      model: form.model.trim() || null,
      size: form.size.trim(),
      dotCode: form.dotCode.trim() || null,
      manufactureWeek: parsedDot.week,
      manufactureYear: parsedDot.year,
      treadDepthFlMm: parseOptionalNumber(form.treadDepthFlMm),
      treadDepthFrMm: parseOptionalNumber(form.treadDepthFrMm),
      treadDepthRlMm: parseOptionalNumber(form.treadDepthRlMm),
      treadDepthRrMm: parseOptionalNumber(form.treadDepthRrMm),
      pressureFrontBar: parseOptionalNumber(form.pressureFrontBar),
      pressureRearBar: parseOptionalNumber(form.pressureRearBar),
      purchasedAt: form.purchasedAt.trim() || null,
      kmDriven: parseOptionalNumber(form.kmDriven),
      storageLocation: form.storageLocation.trim() || null,
      isMounted: form.isMounted,
      notes: form.notes.trim() || null,
    };

    try {
      if (editingSet) {
        await api.updateTireSet(editingSet.id, payload);
      } else {
        await api.createTireSet(vehicle.id, payload);
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.');
    } finally {
      setSaving(false);
    }
  };

  const handleMount = async (set: TireSet) => {
    setBusyId(set.id);
    setPageError(null);
    try {
      await api.mountTireSet(set.id);
      onRefresh();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Reifensatz konnte nicht montiert werden.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (set: TireSet) => {
    const label = `${TIRE_SEASON_LABELS[set.season]} (${set.brand}${set.model ? ` ${set.model}` : ''})`;
    if (!window.confirm(`Möchtest du den Reifensatz „${label}“ wirklich löschen?`)) return;

    setBusyId(set.id);
    setPageError(null);
    try {
      await api.deleteTireSet(set.id);
      onRefresh();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Löschen fehlgeschlagen.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Reifen & Räder
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Reifensätze, DOT-Alter, Profiltiefe (VL / VR / HL / HR) und O-bis-O-Empfehlungen im Blick.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        >
          <Plus className="h-4 w-4" />
          Reifensatz hinzufügen
        </button>
      </div>

      {pageError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{pageError}</span>
        </div>
      )}

      {/* Tire Sets List */}
      {sortedTires.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <Sun className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
            Noch keine Reifensätze hinterlegt
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">
            Erfasse deine Sommer-, Winter- oder Ganzjahresreifen mit DOT-Nummer und Profiltiefe – Autowerk warnt dich automatisch bei zu alten oder abgefahrenen Reifen.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" />
            Ersten Reifensatz anlegen
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {sortedTires.map((set) => {
            const analysis = analysisMap.get(set.id);
            const seasonMeta = getSeasonMeta(set.season);
            const SeasonIcon = seasonMeta.Icon;
            const sev = severityStyles(analysis?.severity ?? 'ok');
            const dotAgeStyle = getDotAgeBadgeStyle(analysis?.ageYears ?? null);
            const isBusy = busyId === set.id;

            const wheels = [
              { code: 'VL', label: 'Vorne links', value: set.treadDepthFlMm },
              { code: 'VR', label: 'Vorne rechts', value: set.treadDepthFrMm },
              { code: 'HL', label: 'Hinten links', value: set.treadDepthRlMm },
              { code: 'HR', label: 'Hinten rechts', value: set.treadDepthRrMm },
            ];

            return (
              <div
                key={set.id}
                className={`rounded-2xl border bg-white p-5 shadow-xs transition dark:bg-slate-900 sm:p-6 ${
                  set.isMounted
                    ? 'border-blue-300 ring-1 ring-blue-500/20 dark:border-blue-800 dark:ring-blue-500/20'
                    : 'border-slate-200/80 dark:border-slate-800'
                }`}
              >
                {/* Top bar */}
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${seasonMeta.iconBg}`}
                    >
                      <SeasonIcon className="h-6 w-6" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${seasonMeta.pill}`}
                        >
                          {seasonMeta.label}
                        </span>
                        {set.isMounted ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-700 px-2.5 py-0.5 text-xs font-semibold text-white">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Montiert
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Eingelagert
                          </span>
                        )}
                        {analysis && (
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${sev.badge}`}
                          >
                            {sev.label}
                          </span>
                        )}
                      </div>

                      <h2 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
                        {set.brand}
                        {set.model ? (
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {' '}
                            {set.model}
                          </span>
                        ) : null}
                      </h2>

                      <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                        <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                          {set.size}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">•</span>
                        {/* DOT Badge */}
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${dotAgeStyle.classes}`}
                        >
                          <span>
                            DOT {set.dotCode || '–'}
                            {analysis?.manufactureWeek && analysis?.manufactureYear
                              ? ` (KW ${String(analysis.manufactureWeek).padStart(2, '0')}/${analysis.manufactureYear})`
                              : analysis?.manufactureYear
                                ? ` (${analysis.manufactureYear})`
                                : ''}
                          </span>
                          <span className="opacity-75">·</span>
                          <span>{dotAgeStyle.label}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    {!set.isMounted && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleMount(set)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Als montiert markieren
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditModal(set)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Bearbeiten
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(set)}
                      aria-label="Reifensatz löschen"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition hover:border-red-200 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400 dark:hover:border-red-900 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Löschen
                    </button>
                  </div>
                </div>

                {/* Middle Grid: 4-wheel tread depth + metadata */}
                <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
                  {/* 4-Wheel Tread Depth Grid */}
                  <div className="lg:col-span-7">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Profiltiefe (4 Räder)
                      </span>
                      <span className="tabular-nums text-slate-500 dark:text-slate-400">
                        Empfohlen ≥ {formatDecimalDe(seasonMeta.recommendedMinMm)} mm · Gesetzl. min. 1,6 mm
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {wheels.map((w) => {
                        const cell = getTreadCellStyles(w.value, seasonMeta.recommendedMinMm);
                        return (
                          <div
                            key={w.code}
                            className={`rounded-xl border p-3 transition ${cell.container}`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold tracking-wide">{w.code}</span>
                              <span className="text-[11px] opacity-75">{w.label.split(' ')[0]}</span>
                            </div>
                            <div className={`mt-1.5 text-lg font-bold tabular-nums ${cell.valueText}`}>
                              {w.value != null ? `${formatDecimalDe(w.value)} mm` : '–'}
                            </div>
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                              <div
                                className={`h-full rounded-full transition-all ${cell.bar}`}
                                style={{ width: `${cell.percent}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {analysis?.minTreadMm != null && (
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        <span>
                          Minimum:{' '}
                          <strong className="text-slate-700 dark:text-slate-200">
                            {formatDecimalDe(analysis.minTreadMm)} mm
                          </strong>
                        </span>
                        {analysis.avgTreadMm != null && (
                          <span>
                            Durchschnitt:{' '}
                            <strong className="text-slate-700 dark:text-slate-200">
                              {formatDecimalDe(analysis.avgTreadMm)} mm
                            </strong>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Key Metadata */}
                  <div className="grid grid-cols-2 gap-2.5 lg:col-span-5">
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <Gauge className="h-3.5 w-3.5" />
                        Luftdruck (VA / HA)
                      </div>
                      <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                        {set.pressureFrontBar != null || set.pressureRearBar != null
                          ? `${formatDecimalDe(set.pressureFrontBar)} / ${formatDecimalDe(set.pressureRearBar)} bar`
                          : '–'}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <Route className="h-3.5 w-3.5" />
                        Laufleistung
                      </div>
                      <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatKm(set.kmDriven)}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <MapPin className="h-3.5 w-3.5" />
                        Lagerort
                      </div>
                      <div className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {set.storageLocation || (set.isMounted ? 'Am Fahrzeug' : '–')}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <Calendar className="h-3.5 w-3.5" />
                        Kauf / Montage
                      </div>
                      <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                        {set.purchasedAt
                          ? formatDateDe(set.purchasedAt)
                          : set.mountedAt
                            ? `Mont. ${formatDateDe(set.mountedAt)}`
                            : '–'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Recommendation & Seasonal Mismatch Box */}
                {analysis && (
                  <div className={`mt-4 rounded-xl border p-3.5 ${sev.border} ${sev.bg}`}>
                    <div className="flex items-start gap-2.5">
                      {analysis.severity === 'urgent' || analysis.severity === 'warning' ? (
                        <ShieldAlert className={`mt-0.5 h-4 w-4 shrink-0 ${sev.text}`} />
                      ) : (
                        <Info className={`mt-0.5 h-4 w-4 shrink-0 ${sev.text}`} />
                      )}
                      <div className="min-w-0 flex-1 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`font-semibold ${sev.text}`}>{analysis.headline}</span>
                          {analysis.seasonalMismatch && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                              O-bis-O Hinweis
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                          {analysis.recommendation}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {set.notes && (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Notiz:</span>{' '}
                    {set.notes}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Compact German Info Card */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <Info className="h-4 w-4 text-blue-700 dark:text-blue-400" />
          Wissenswertes zu Reifenalter, DOT, Profil & O-bis-O
        </div>
        <div className="mt-3 grid grid-cols-1 gap-4 text-xs leading-relaxed text-slate-600 dark:text-slate-400 md:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
            <div className="font-semibold text-slate-800 dark:text-slate-200">DOT-Nummer lesen</div>
            <p className="mt-1">
              Die letzten 4 Ziffern im Oval an der Reifenflanke nennen Produktionswoche & Jahr – z. B.{' '}
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">3421</span>{' '}
              = KW 34 im Jahr 2021.
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
            <div className="font-semibold text-slate-800 dark:text-slate-200">ADAC-Reifenalter</div>
            <p className="mt-1">
              Ab <strong>6 Jahren</strong> regelmäßig auf Risse prüfen, ab <strong>8 Jahren</strong>{' '}
              Austausch einplanen und ab <strong>10 Jahren</strong> unabhängig vom Profil ersetzen.
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
            <div className="font-semibold text-slate-800 dark:text-slate-200">Profiltiefe</div>
            <p className="mt-1">
              Gesetzliches Minimum: <strong>1,6 mm</strong>. Für sicheren Nassgrip empfiehlt der ADAC
              mindestens <strong>3,0 mm</strong> (Sommer) bzw. <strong>4,0 mm</strong> (Winter/Ganzjahr).
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
            <div className="font-semibold text-slate-800 dark:text-slate-200">O-bis-O-Faustregel</div>
            <p className="mt-1">
              Von <strong>Oktober bis Ostern</strong> gehören Winter- oder Ganzjahresreifen mit
              Alpine-Symbol (3PMSF) ans Fahrzeug – bei Glätte gilt situative Winterreifenpflicht.
            </p>
          </div>
        </div>
      </div>

      {/* Add / Edit Tire Set Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-4 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {editingSet ? 'Reifensatz bearbeiten' : 'Neuen Reifensatz anlegen'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {vehicle.nickname || `${vehicle.make} ${vehicle.model}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-5">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                  {error}
                </div>
              )}

              {/* Season selector */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Saison
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {(['sommer', 'winter', 'ganzjahr'] as TireSeason[]).map((seasonKey) => {
                    const meta = getSeasonMeta(seasonKey);
                    const Icon = meta.Icon;
                    const active = form.season === seasonKey;
                    return (
                      <button
                        key={seasonKey}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, season: seasonKey }))}
                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                          active
                            ? 'border-blue-600 bg-blue-50 text-blue-800 ring-1 ring-blue-600/30 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span className="truncate">{meta.label.replace('reifen', '')}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Brand / Model / Size */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Marke *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="z. B. Continental, Michelin"
                    value={form.brand}
                    onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Modell
                  </label>
                  <input
                    type="text"
                    placeholder="z. B. WinterContact TS 870"
                    value={form.model}
                    onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Reifengröße *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="z. B. 205/55 R16 91H"
                    value={form.size}
                    onChange={(e) => setForm((f) => ({ ...f, size: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    DOT-Nummer (4 Ziffern)
                  </label>
                  <input
                    type="text"
                    maxLength={12}
                    placeholder="z. B. 3421"
                    value={form.dotCode}
                    onChange={(e) => setForm((f) => ({ ...f, dotCode: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  {dotPreview ? (
                    <p className="mt-1 text-xs font-medium text-blue-700 dark:text-blue-400">
                      Erkannt: {dotPreview}
                    </p>
                  ) : form.dotCode.trim().length > 0 ? (
                    <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                      Bitte die letzten 4 Ziffern (WWJJ, z. B. 3421) eingeben.
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-slate-400">
                      Woche + Jahr, z. B. 3421 = KW 34 / 2021
                    </p>
                  )}
                </div>
              </div>

              {/* 4 Tread Depths */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Profiltiefe in mm
                </label>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { key: 'treadDepthFlMm' as const, label: 'VL (Vorne links)' },
                    { key: 'treadDepthFrMm' as const, label: 'VR (Vorne rechts)' },
                    { key: 'treadDepthRlMm' as const, label: 'HL (Hinten links)' },
                    { key: 'treadDepthRrMm' as const, label: 'HR (Hinten rechts)' },
                  ].map((field) => (
                    <div key={field.key}>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                        {field.label}
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="12"
                        placeholder="6.0"
                        value={form[field.key]}
                        onChange={(e) => setForm((f) => ({ ...f, [field.key]: e.target.value }))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Pressure / Purchase / Km / Storage */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Druck VA (bar)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="1"
                      max="5"
                      placeholder="2.4"
                      value={form.pressureFrontBar}
                      onChange={(e) => setForm((f) => ({ ...f, pressureFrontBar: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Druck HA (bar)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="1"
                      max="5"
                      placeholder="2.3"
                      value={form.pressureRearBar}
                      onChange={(e) => setForm((f) => ({ ...f, pressureRearBar: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Kaufdatum
                  </label>
                  <input
                    type="date"
                    value={form.purchasedAt}
                    onChange={(e) => setForm((f) => ({ ...f, purchasedAt: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Lagerort
                  </label>
                  <input
                    type="text"
                    placeholder="z. B. Garage, Keller, Reifenhändler"
                    value={form.storageLocation}
                    onChange={(e) => setForm((f) => ({ ...f, storageLocation: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Gefahrene Kilometer (optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    placeholder="z. B. 18500"
                    value={form.kmDriven}
                    onChange={(e) => setForm((f) => ({ ...f, kmDriven: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {/* Mounted checkbox */}
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={form.isMounted}
                  onChange={(e) => setForm((f) => ({ ...f, isMounted: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                Dieser Reifensatz ist aktuell am Fahrzeug montiert
              </label>

              {/* Notes */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Notizen
                </label>
                <textarea
                  rows={2}
                  placeholder="z. B. Alufelgen 16 Zoll, RDKS-Sensoren verbaut, Profil gleichmäßig abgefahren"
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/80 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingSet ? 'Änderungen speichern' : 'Reifensatz speichern'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
