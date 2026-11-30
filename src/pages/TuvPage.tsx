import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  FileCheck2,
  Gauge,
  Loader2,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { TuvRecord } from '@shared/types';
import { api, type TuvInput, type VehicleDetailsResponse } from '../api/client';
import { ServiceFolderSection } from '../components/ServiceFolderSection';
import { TuvPlakette } from '../components/TuvPlakette';
import { formatDateDe, formatEur, formatKm, severityStyles } from '../utils/format';

export interface TuvPageProps {
  details: VehicleDetailsResponse;
  onRefresh: () => void;
}

const INSPECTOR_PRESETS = [
  'TÜV SÜD',
  'TÜV NORD',
  'TÜV Rheinland',
  'DEKRA',
  'GTÜ',
  'KÜS',
];

const RESULT_LABELS: Record<TuvRecord['result'], { label: string; badge: string }> = {
  bestanden: {
    label: 'Ohne Mängel bestanden',
    badge:
      'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-900',
  },
  geringe_maengel: {
    label: 'Bestanden (geringe Mängel)',
    badge:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-900',
  },
  erhebliche_maengel: {
    label: 'Erhebliche Mängel',
    badge:
      'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/70 dark:text-red-300 dark:border-red-900',
  },
  nachpruefung: {
    label: 'Nachprüfung bestanden',
    badge:
      'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-900',
  },
};

const PREP_CHECKLIST_ITEMS = [
  {
    id: 'lights',
    title: 'Beleuchtung komplett prüfen',
    detail: 'Abblend-, Fern-, Stand-, Brems-, Rückfahr-, Nebelschlusslicht, Blinker & Kennzeichenbeleuchtung.',
  },
  {
    id: 'safety_kit',
    title: 'Verbandkasten, Warndreieck & Warnweste',
    detail: 'Ablaufdatum des Verbandkastens prüfen (DIN 13164) und Vollständigkeit kontrollieren.',
  },
  {
    id: 'wipers',
    title: 'Scheibenwischer, Wischwasser & Frontscheibe',
    detail: 'Wischerblätter schlierenfrei? Waschwasser aufgefüllt? Keine Steinschläge im Fahrersichtfeld.',
  },
  {
    id: 'tires',
    title: 'Reifenprofil & Luftdruck kontrollieren',
    detail: 'Mindestens 1,6 mm Profiltiefe (besser ≥ 3 mm), keine Risse, Beulen oder ungleichmäßiger Abrieb.',
  },
  {
    id: 'brakes',
    title: 'Bremsen vorab sanft freibremsen',
    detail: 'Flugrost an Bremsscheiben (besonders Hinterachse & bei E-Autos/Hybriden) auf freier Strecke abbremsen.',
  },
  {
    id: 'documents',
    title: 'Zulassungsbescheinigung Teil I & ABEs mitnehmen',
    detail: 'Fahrzeugschein sowie ggf. ABEs, Teilegutachten (Felgen, Fahrwerk, AHK) und letzten HU-Bericht einpacken.',
  },
];

const PLAKETTE_CYCLE = [
  { year: 2025, name: 'Orange', hex: '#FB923C' },
  { year: 2026, name: 'Blau', hex: '#38BDF8' },
  { year: 2027, name: 'Gelb', hex: '#FACC15' },
  { year: 2028, name: 'Braun', hex: '#B47B56' },
  { year: 2029, name: 'Rosa', hex: '#F472B6' },
  { year: 2030, name: 'Grün', hex: '#4ADE80' },
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addMonthsToYearMonth(isoDate: string, monthsToAdd: number): string {
  const match = /^(\d{4})-(\d{2})/.exec(isoDate);
  if (!match) return '';
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const dt = new Date(Date.UTC(year, monthIndex + monthsToAdd, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function parseOptionalFloat(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function loadChecklist(vehicleId: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(`autowerk.tuvChecklist.${vehicleId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function TuvPage({ details, onRefresh }: TuvPageProps) {
  const { overview, tuv } = details;
  const { vehicle, tuvStatus } = overview;
  const sev = severityStyles(tuvStatus.severity);

  const [modalOpen, setModalOpen] = useState(false);
  const [inspectionDate, setInspectionDate] = useState(getTodayIso());
  const [nextDueDate, setNextDueDate] = useState(() => addMonthsToYearMonth(getTodayIso(), 24));
  const [nextDueManuallyEdited, setNextDueManuallyEdited] = useState(false);
  const [mileageKm, setMileageKm] = useState(String(vehicle.currentMileageKm));
  const [inspector, setInspector] = useState('TÜV SÜD');
  const [result, setResult] = useState<TuvRecord['result']>('bestanden');
  const [auIncluded, setAuIncluded] = useState(true);
  const [costEur, setCostEur] = useState('');
  const [defectsNotes, setDefectsNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>(() =>
    loadChecklist(vehicle.id)
  );

  useEffect(() => {
    setCheckedItems(loadChecklist(vehicle.id));
  }, [vehicle.id]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  const sortedTuv = useMemo(
    () => [...tuv].sort((a, b) => b.inspectionDate.localeCompare(a.inspectionDate)),
    [tuv]
  );

  const checkedCount = useMemo(
    () => PREP_CHECKLIST_ITEMS.filter((item) => checkedItems[item.id]).length,
    [checkedItems]
  );

  const toggleChecklistItem = (id: string) => {
    setCheckedItems((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(`autowerk.tuvChecklist.${vehicle.id}`, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const resetChecklist = () => {
    setCheckedItems({});
    try {
      localStorage.removeItem(`autowerk.tuvChecklist.${vehicle.id}`);
    } catch {
      // ignore
    }
  };

  const openModal = () => {
    const today = getTodayIso();
    setInspectionDate(today);
    setNextDueDate(addMonthsToYearMonth(today, 24));
    setNextDueManuallyEdited(false);
    setMileageKm(String(vehicle.currentMileageKm));
    setInspector(tuvStatus.lastInspector || 'TÜV SÜD');
    setResult('bestanden');
    setAuIncluded(vehicle.fuelType !== 'elektro');
    setCostEur('');
    setDefectsNotes('');
    setError(null);
    setModalOpen(true);
  };

  const handleInspectionDateChange = (newDate: string) => {
    setInspectionDate(newDate);
    if (!nextDueManuallyEdited) {
      const autoNext = addMonthsToYearMonth(newDate, 24);
      if (autoNext) setNextDueDate(autoNext);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectionDate || !nextDueDate) {
      setError('Bitte Prüfdatum und nächste Fälligkeit angeben.');
      return;
    }

    setSaving(true);
    setError(null);

    const payload: TuvInput = {
      inspectionDate,
      nextDueDate: nextDueDate.slice(0, 7),
      mileageKm: parseOptionalFloat(mileageKm),
      inspector: inspector.trim() || null,
      result,
      auIncluded,
      costEur: parseOptionalFloat(costEur),
      defectsNotes: defectsNotes.trim() || null,
    };

    try {
      await api.createTuv(vehicle.id, payload);
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'HU / TÜV konnte nicht gespeichert werden.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (record: TuvRecord) => {
    if (
      !window.confirm(
        `Möchtest du den HU-Eintrag vom ${formatDateDe(record.inspectionDate)} wirklich löschen?`
      )
    ) {
      return;
    }

    setDeletingId(record.id);
    setPageError(null);
    try {
      await api.deleteTuv(record.id);
      onRefresh();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Eintrag konnte nicht gelöscht werden.');
    } finally {
      setDeletingId(null);
    }
  };

  const dueMonthYearText =
    tuvStatus.dueMonth && tuvStatus.dueYear
      ? `${String(tuvStatus.dueMonth).padStart(2, '0')}/${tuvStatus.dueYear}`
      : 'Noch nicht eingetragen';

  const lastResultMeta =
    tuvStatus.lastResult && tuvStatus.lastResult in RESULT_LABELS
      ? RESULT_LABELS[tuvStatus.lastResult as TuvRecord['result']]
      : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            TÜV / Hauptuntersuchung (HU & AU)
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Offizielle StVZO-Plakettenfarbe, Fälligkeits-Countdown, Prüf-Checkliste und Historie.
          </p>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        >
          <Plus className="h-4 w-4" />
          Neue HU / TÜV eintragen
        </button>
      </div>

      {pageError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{pageError}</span>
        </div>
      )}

      {/* Hero TÜV/HU Card */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col items-center gap-6 md:flex-row md:items-center">
          {/* Large Official Plakette */}
          <div className="flex flex-col items-center gap-2.5">
            <TuvPlakette
              month={tuvStatus.dueMonth}
              year={tuvStatus.dueYear}
              colorHex={tuvStatus.plaketteColorHex}
              size="lg"
            />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <span
                className="h-2.5 w-2.5 rounded-full border border-black/15"
                style={{ backgroundColor: tuvStatus.plaketteColorHex }}
              />
              Plakettenfarbe: {tuvStatus.plaketteColorName}
            </span>
          </div>

          {/* Status & Details */}
          <div className="min-w-0 flex-1 text-center md:text-left">
            <div className="flex flex-wrap items-center justify-center gap-2 md:justify-start">
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${sev.badge}`}
              >
                {sev.label}
              </span>
              <span className="text-sm font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                {tuvStatus.humanCountdown}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-baseline justify-center gap-3 md:justify-start">
              <h2 className="text-3xl font-extrabold tracking-tight tabular-nums text-slate-900 dark:text-white">
                {dueMonthYearText}
              </h2>
              {tuvStatus.daysRemaining != null && (
                <span className="text-sm font-medium tabular-nums text-slate-500 dark:text-slate-400">
                  ({tuvStatus.daysRemaining >= 0
                    ? `noch ${tuvStatus.daysRemaining.toLocaleString('de-DE')} Tage`
                    : `${Math.abs(tuvStatus.daysRemaining).toLocaleString('de-DE')} Tage überfällig`})
                </span>
              )}
            </div>

            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {tuvStatus.recommendation}
            </p>

            {/* Last Inspection Summary */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-600 dark:text-slate-400 md:justify-start">
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-3 py-1.5 dark:bg-slate-800/70">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  Letzte HU:{' '}
                  <strong className="tabular-nums text-slate-800 dark:text-slate-200">
                    {formatDateDe(tuvStatus.lastInspectionDate)}
                  </strong>
                </span>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-3 py-1.5 dark:bg-slate-800/70">
                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  Prüfstelle:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {tuvStatus.lastInspector || '–'}
                  </strong>
                </span>
              </div>
              {lastResultMeta && (
                <span
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${lastResultMeta.badge}`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {lastResultMeta.label}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* StVZO 6-year color legend */}
        <div className="mt-6 border-t border-slate-200/80 pt-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              StVZO-Plakettenfarben:
            </span>
            {PLAKETTE_CYCLE.map((c) => {
              const isCurrent = tuvStatus.dueYear != null && tuvStatus.dueYear % 6 === c.year % 6;
              return (
                <span
                  key={c.year}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 tabular-nums ${
                    isCurrent
                      ? 'border-blue-500 bg-blue-50 font-semibold text-blue-900 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                      : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full border border-black/15"
                    style={{ backgroundColor: c.hex }}
                  />
                  {c.year} {c.name}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom 2-column grid: Checklist + History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* TÜV-Vorbereitungs-Checkliste */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <ClipboardCheck className="h-4.5 w-4.5 text-blue-700 dark:text-blue-400" />
                TÜV-Vorbereitungs-Checkliste
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Kurz vor dem Termin abhaken – vermeidet unnötige Nachprüfungen.
              </p>
            </div>
            {checkedCount > 0 && (
              <button
                type="button"
                onClick={resetChecklist}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Zurücksetzen
              </button>
            )}
          </div>

          {/* Progress */}
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold tabular-nums">
              <span className="text-slate-600 dark:text-slate-300">
                {checkedCount} von {PREP_CHECKLIST_ITEMS.length} geprüft
              </span>
              <span className="text-blue-700 dark:text-blue-400">
                {Math.round((checkedCount / PREP_CHECKLIST_ITEMS.length) * 100)} %
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-700 transition-all duration-300 dark:bg-blue-500"
                style={{ width: `${(checkedCount / PREP_CHECKLIST_ITEMS.length) * 100}%` }}
              />
            </div>
          </div>

          <ul className="mt-4 space-y-2.5">
            {PREP_CHECKLIST_ITEMS.map((item) => {
              const checked = Boolean(checkedItems[item.id]);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => toggleChecklistItem(item.id)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                      checked
                        ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/70 dark:bg-emerald-950/25'
                        : 'border-slate-200/80 bg-slate-50/50 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                        checked
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'
                      }`}
                    >
                      {checked && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-semibold ${
                          checked
                            ? 'text-emerald-900 line-through opacity-75 dark:text-emerald-200'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {item.title}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        {item.detail}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* HU / AU Historie */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <FileCheck2 className="h-4.5 w-4.5 text-blue-700 dark:text-blue-400" />
                HU / AU Historie
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Alle gespeicherten Hauptuntersuchungen dieses Fahrzeugs.
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {sortedTuv.length} {sortedTuv.length === 1 ? 'Eintrag' : 'Einträge'}
            </span>
          </div>

          {sortedTuv.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
              <CheckCircle2 className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                Noch keine HU-Berichte eingetragen
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Trage deine letzte Hauptuntersuchung ein, um Plakette und Erinnerungen aktuell zu halten.
              </p>
              <button
                type="button"
                onClick={openModal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-800"
              >
                <Plus className="h-3.5 w-3.5" />
                HU / TÜV eintragen
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {sortedTuv.map((rec) => {
                const resMeta = RESULT_LABELS[rec.result] ?? RESULT_LABELS.bestanden;
                return (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-slate-700"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                            {formatDateDe(rec.inspectionDate)}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${resMeta.badge}`}
                          >
                            {resMeta.label}
                          </span>
                          {rec.auIncluded && (
                            <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                              inkl. AU
                            </span>
                          )}
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            Nächste HU:{' '}
                            <strong className="tabular-nums text-slate-800 dark:text-slate-200">
                              {formatDateDe(rec.nextDueDate)}
                            </strong>
                          </span>
                          {rec.inspector && (
                            <span className="inline-flex items-center gap-1">
                              <Building2 className="h-3.5 w-3.5 text-slate-400" />
                              {rec.inspector}
                            </span>
                          )}
                          {rec.mileageKm != null && (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Gauge className="h-3.5 w-3.5 text-slate-400" />
                              {formatKm(rec.mileageKm)}
                            </span>
                          )}
                          {rec.costEur != null && (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Coins className="h-3.5 w-3.5 text-slate-400" />
                              {formatEur(rec.costEur)}
                            </span>
                          )}
                        </div>

                        {rec.defectsNotes && (
                          <p className="mt-2 rounded-lg bg-white/80 px-3 py-2 text-xs text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
                            {rec.defectsNotes}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={deletingId === rec.id}
                        onClick={() => handleDelete(rec)}
                        aria-label="HU-Eintrag löschen"
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        {deletingId === rec.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Gescannte TÜV-Berichte (PDF-Ordner) */}
      <ServiceFolderSection
        vehicleId={vehicle.id}
        documents={details.documents ?? []}
        maintenanceRecords={details.maintenance}
        onRefresh={onRefresh}
        defaultFolder="tuv_berichte"
        compact
      />

      {/* Add TÜV Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-4 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Neue HU / TÜV eintragen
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

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Prüfdatum *
                  </label>
                  <input
                    type="date"
                    required
                    value={inspectionDate}
                    onChange={(e) => handleInspectionDateChange(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Nächste HU fällig (Monat/Jahr) *
                  </label>
                  <input
                    type="month"
                    required
                    value={nextDueDate}
                    onChange={(e) => {
                      setNextDueManuallyEdited(true);
                      setNextDueDate(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Automatisch +24 Monate (bei Bedarf anpassbar)
                  </p>
                </div>
              </div>

              {/* Prüfstelle + Quick-pick buttons */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Prüfstelle
                </label>
                <input
                  type="text"
                  placeholder="z. B. TÜV SÜD, DEKRA"
                  value={inspector}
                  onChange={(e) => setInspector(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {INSPECTOR_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setInspector(preset)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        inspector === preset
                          ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ergebnis */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ergebnis
                </label>
                <select
                  value={result}
                  onChange={(e) => setResult(e.target.value as TuvRecord['result'])}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="bestanden">Ohne Mängel bestanden</option>
                  <option value="geringe_maengel">Bestanden mit geringen Mängeln</option>
                  <option value="erhebliche_maengel">Erhebliche Mängel (Nachprüfung nötig)</option>
                  <option value="nachpruefung">Nachprüfung bestanden</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Kilometerstand (km)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={mileageKm}
                    onChange={(e) => setMileageKm(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Kosten (€)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="z. B. 152.00"
                    value={costEur}
                    onChange={(e) => setCostEur(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={auIncluded}
                  onChange={(e) => setAuIncluded(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                Abgasuntersuchung (AU) inklusive
              </label>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Mängel / Hinweise aus dem Prüfbericht
                </label>
                <textarea
                  rows={3}
                  placeholder="z. B. Bremsscheiben hinten leicht angerostet – im Auge behalten"
                  value={defectsNotes}
                  onChange={(e) => setDefectsNotes(e.target.value)}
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
                  HU / TÜV speichern
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
