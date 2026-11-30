import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Droplets,
  Euro,
  FileImage,
  FileText,
  Filter,
  FolderOpen,
  Globe,
  Loader2,
  Paperclip,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  DocumentFolder,
  IntervalStatus,
  MaintenanceCategory,
  MaintenanceRecord,
  ServiceIntervalConfig,
  VehicleDocument,
} from '@shared/types';
import { api, type MaintenanceInput, type VehicleDetailsResponse } from '../api/client';
import {
  ServiceFolderSection,
  folderForMaintenanceCategory,
} from '../components/ServiceFolderSection';
import {
  CATEGORY_LABELS,
  formatDateDe,
  formatEur,
  formatKm,
  severityStyles,
} from '../utils/format';

export interface ServicePageProps {
  details: VehicleDetailsResponse;
  onRefresh: () => void;
}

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

function sourceBadgeInfo(source: IntervalStatus['source']): {
  label: string;
  className: string;
  icon: 'globe' | 'sliders' | 'default';
} {
  switch (source) {
    case 'online_research':
      return {
        label: 'Online recherchiert',
        className:
          'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/70 dark:bg-blue-950/50 dark:text-blue-300',
        icon: 'globe',
      };
    case 'user_custom':
      return {
        label: 'Benutzerdefiniert',
        className:
          'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/70 dark:bg-indigo-950/50 dark:text-indigo-300',
        icon: 'sliders',
      };
    case 'default':
    default:
      return {
        label: 'Richtwert',
        className:
          'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
        icon: 'default',
      };
  }
}

function formatIntervalRule(months: number | null, km: number | null): string {
  const parts: string[] = [];
  if (months != null) {
    parts.push(`${months} ${months === 1 ? 'Monat' : 'Monate'}`);
  }
  if (km != null) {
    parts.push(formatKm(km));
  }
  if (parts.length === 0) return 'Kein festes Intervall';
  return `Alle ${parts.join(' / ')}`;
}

interface MaintenanceFormState {
  category: MaintenanceCategory;
  title: string;
  performedAt: string;
  mileageKm: string;
  costEur: string;
  workshop: string;
  oilSpec: string;
  partsUsed: string;
  nextDueDate: string;
  nextDueKm: string;
  notes: string;
}

export const ServicePage: React.FC<ServicePageProps> = ({ details, onRefresh }) => {
  const { overview, maintenance, intervals: intervalConfigs } = details;
  const documents = useMemo(() => details.documents ?? [], [details.documents]);
  const { vehicle, intervals, latestResearch } = overview;

  // Service-Ordner linkage & quick preview state
  const [uploadTargetMaintenanceId, setUploadTargetMaintenanceId] = useState<string | null>(null);
  const [uploadTargetFolder, setUploadTargetFolder] = useState<DocumentFolder | null>(null);
  const [uploadTriggerNonce, setUploadTriggerNonce] = useState(0);
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);
  const [previewTriggerNonce, setPreviewTriggerNonce] = useState(0);

  // Interval inline edit state
  const [editingCategory, setEditingCategory] = useState<MaintenanceCategory | null>(null);
  const [editMonths, setEditMonths] = useState('');
  const [editKm, setEditKm] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingInterval, setSavingInterval] = useState(false);
  const [intervalError, setIntervalError] = useState<string | null>(null);
  const [showNotApplicable, setShowNotApplicable] = useState(false);

  // Create Maintenance Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [savingRecord, setSavingRecord] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [form, setForm] = useState<MaintenanceFormState>(() => ({
    category: 'oil_service',
    title: CATEGORY_LABELS.oil_service,
    performedAt: todayIso(),
    mileageKm: String(vehicle.currentMileageKm),
    costEur: '',
    workshop: vehicle.workshopName ?? '',
    oilSpec: '',
    partsUsed: '',
    nextDueDate: '',
    nextDueKm: '',
    notes: '',
  }));

  // History filters & delete state
  const [categoryFilter, setCategoryFilter] = useState<'all' | MaintenanceCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);

  useEffect(() => {
    setEditingCategory(null);
    setConfirmDeleteId(null);
    setIntervalError(null);
    setHistoryError(null);
  }, [vehicle.id]);

  const configByCategory = useMemo(() => {
    const map = new Map<MaintenanceCategory, ServiceIntervalConfig>();
    for (const cfg of intervalConfigs) {
      map.set(cfg.category, cfg);
    }
    return map;
  }, [intervalConfigs]);

  const researchedOilHint = useMemo(() => {
    const f = latestResearch?.findings;
    if (!f) return '';
    return [f.oilViscosity, f.oilSpec].filter(Boolean).join(' · ');
  }, [latestResearch]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingRecord) setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, savingRecord]);

  const openCreateModal = (presetCategory: MaintenanceCategory = 'oil_service') => {
    setForm({
      category: presetCategory,
      title: CATEGORY_LABELS[presetCategory],
      performedAt: todayIso(),
      mileageKm: String(vehicle.currentMileageKm),
      costEur: '',
      workshop: vehicle.workshopName ?? '',
      oilSpec: presetCategory === 'oil_service' ? researchedOilHint : '',
      partsUsed: '',
      nextDueDate: '',
      nextDueKm: '',
      notes: '',
    });
    setModalError(null);
    setModalOpen(true);
  };

  const handleCategoryChange = (nextCategory: MaintenanceCategory) => {
    setForm((prev) => {
      const prevDefault = CATEGORY_LABELS[prev.category];
      const shouldUpdateTitle = !prev.title.trim() || prev.title.trim() === prevDefault;
      return {
        ...prev,
        category: nextCategory,
        title: shouldUpdateTitle ? CATEGORY_LABELS[nextCategory] : prev.title,
        oilSpec:
          nextCategory === 'oil_service' && !prev.oilSpec.trim()
            ? researchedOilHint
            : prev.oilSpec,
      };
    });
  };

  const startEditInterval = (item: IntervalStatus) => {
    const cfg = configByCategory.get(item.category);
    setEditingCategory(item.category);
    setEditMonths(item.intervalMonths != null ? String(item.intervalMonths) : '');
    setEditKm(item.intervalKm != null ? String(item.intervalKm) : '');
    setEditNotes(cfg?.notes ?? '');
    setIntervalError(null);
  };

  const handleSaveInterval = async (category: MaintenanceCategory) => {
    setIntervalError(null);
    const months = parseOptionalInt(editMonths);
    const km = parseOptionalInt(editKm);

    if (months != null && months <= 0) {
      setIntervalError('Monate müssen größer als 0 sein oder leer bleiben.');
      return;
    }
    if (km != null && km <= 0) {
      setIntervalError('Kilometer müssen größer als 0 sein oder leer bleiben.');
      return;
    }

    setSavingInterval(true);
    try {
      await api.updateInterval(vehicle.id, category, {
        intervalMonths: months,
        intervalKm: km,
        notes: editNotes.trim() || null,
      });
      setEditingCategory(null);
      onRefresh();
    } catch (err) {
      setIntervalError(
        err instanceof Error
          ? err.message
          : 'Intervall konnte nicht gespeichert werden.'
      );
    } finally {
      setSavingInterval(false);
    }
  };

  const handleCreateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const title = form.title.trim();
    if (!title) {
      setModalError('Bitte gib einen Titel für die Wartung ein.');
      return;
    }
    if (!form.performedAt.trim()) {
      setModalError('Bitte wähle ein Durchführungsdatum aus.');
      return;
    }

    const payload: MaintenanceInput = {
      category: form.category,
      title,
      performedAt: form.performedAt.trim(),
      mileageKm: parseOptionalInt(form.mileageKm),
      costEur: parseOptionalEur(form.costEur),
      workshop: form.workshop.trim() || null,
      oilSpec: form.category === 'oil_service' ? form.oilSpec.trim() || null : null,
      partsUsed: form.partsUsed.trim() || null,
      nextDueDate: form.nextDueDate.trim() || null,
      nextDueKm: parseOptionalInt(form.nextDueKm),
      notes: form.notes.trim() || null,
    };

    setSavingRecord(true);
    try {
      await api.createMaintenance(vehicle.id, payload);
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : 'Wartungseintrag konnte nicht gespeichert werden.'
      );
    } finally {
      setSavingRecord(false);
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

  const applicableIntervals = useMemo(
    () => intervals.filter((i) => !i.notApplicable),
    [intervals]
  );
  const notApplicableIntervals = useMemo(
    () => intervals.filter((i) => i.notApplicable),
    [intervals]
  );

  const visibleIntervals = showNotApplicable
    ? [...applicableIntervals, ...notApplicableIntervals]
    : applicableIntervals;

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return maintenance.filter((rec) => {
      if (categoryFilter !== 'all' && rec.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        rec.title,
        CATEGORY_LABELS[rec.category],
        rec.workshop ?? '',
        rec.oilSpec ?? '',
        rec.partsUsed ?? '',
        rec.notes ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [maintenance, categoryFilter, searchQuery]);

  const filteredCostTotal = useMemo(
    () => filteredRecords.reduce((sum, r) => sum + (r.costEur ?? 0), 0),
    [filteredRecords]
  );

  const docsByMaintenanceId = useMemo(() => {
    const map = new Map<string, VehicleDocument[]>();
    for (const doc of documents) {
      if (!doc.maintenanceRecordId) continue;
      const list = map.get(doc.maintenanceRecordId) ?? [];
      list.push(doc);
      map.set(doc.maintenanceRecordId, list);
    }
    return map;
  }, [documents]);

  const openAttachPdfModal = (rec: MaintenanceRecord) => {
    setUploadTargetMaintenanceId(rec.id);
    setUploadTargetFolder(folderForMaintenanceCategory(rec.category));
    setUploadTriggerNonce((n) => n + 1);
  };

  const openPreviewDocument = (docId: string) => {
    setPreviewDocId(docId);
    setPreviewTriggerNonce((n) => n + 1);
  };

  const scrollToServiceFolder = () => {
    document
      .getElementById('service-ordner')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Service & Wartung
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Wartungsintervalle überwachen, anpassen und durchgeführte Services dokumentieren.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={scrollToServiceFolder}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-600 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
          >
            <FolderOpen className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="tabular-nums">
              Digitaler Service-Ordner ({documents.length}{' '}
              {documents.length === 1 ? 'PDF' : 'PDFs'})
            </span>
          </button>

          <button
            type="button"
            onClick={() => openCreateModal('oil_service')}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" />
            <span>Service / Wartung eintragen</span>
          </button>
        </div>
      </div>

      {/* Section 1: Wartungsintervalle & Fälligkeiten */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wrench className="h-4.5 w-4.5 text-blue-700 dark:text-blue-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Wartungsintervalle & Fälligkeiten
            </h2>
          </div>

          {notApplicableIntervals.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowNotApplicable((prev) => !prev)}
              className="cursor-pointer text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            >
              {showNotApplicable
                ? 'Nicht zutreffende ausblenden'
                : `${notApplicableIntervals.length} nicht zutreffende anzeigen`}
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleIntervals.map((item) => {
            const st = severityStyles(item.severity);
            const src = sourceBadgeInfo(item.source);
            const isEditing = editingCategory === item.category;
            const pct = Math.min(100, Math.max(0, Math.round(item.progressPercent)));

            return (
              <div
                key={item.category}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-xs transition-colors dark:bg-slate-900 ${
                  item.notApplicable
                    ? 'border-slate-200/60 opacity-65 dark:border-slate-800/70'
                    : 'border-slate-200/80 dark:border-slate-800'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.label}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {item.notApplicable
                          ? 'Für diesen Antrieb nicht relevant'
                          : formatIntervalRule(item.intervalMonths, item.intervalKm)}
                      </p>
                    </div>
                    {!item.notApplicable ? (
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${st.badge}`}
                      >
                        {st.label}
                      </span>
                    ) : null}
                  </div>

                  {/* Source badge */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${src.className}`}
                    >
                      {src.icon === 'globe' ? (
                        <Globe className="h-3 w-3" />
                      ) : src.icon === 'sliders' ? (
                        <SlidersHorizontal className="h-3 w-3" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      {src.label}
                    </span>
                  </div>

                  {/* Progress & Countdown */}
                  {!item.notApplicable ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {item.humanCountdown}
                        </span>
                        <span className="font-bold text-slate-500 tabular-nums dark:text-slate-400">
                          {Math.round(item.progressPercent)} %
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all ${st.bar}`}
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                      {item.recommendation ? (
                        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                          {item.recommendation}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Last & Next due grid */}
                  {!item.notApplicable ? (
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50/90 p-2.5 text-xs dark:bg-slate-800/50">
                      <div>
                        <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase dark:text-slate-500">
                          Zuletzt erledigt
                        </div>
                        <div className="mt-0.5 font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                          {formatDateDe(item.lastPerformedAt)}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          {formatKm(item.lastMileageKm)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase dark:text-slate-500">
                          Nächste Fälligkeit
                        </div>
                        <div className="mt-0.5 font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                          {formatDateDe(item.nextDueDate)}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          {formatKm(item.nextDueKm)}
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* Inline Interval Editor */}
                  {isEditing ? (
                    <div className="space-y-2.5 rounded-xl border border-blue-200 bg-blue-50/50 p-3 dark:border-blue-900/60 dark:bg-blue-950/30">
                      <div className="text-xs font-bold text-blue-900 dark:text-blue-200">
                        Intervall anpassen
                      </div>
                      {intervalError ? (
                        <p className="text-xs text-red-700 dark:text-red-300">
                          {intervalError}
                        </p>
                      ) : null}
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            Monate
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={240}
                            value={editMonths}
                            onChange={(e) => setEditMonths(e.target.value)}
                            placeholder="z. B. 24"
                            className={`${INPUT_CLASS} py-1.5 text-xs tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            Kilometer
                          </label>
                          <input
                            type="number"
                            min={1000}
                            step={1000}
                            value={editKm}
                            onChange={(e) => setEditKm(e.target.value)}
                            placeholder="z. B. 30000"
                            className={`${INPUT_CLASS} py-1.5 text-xs tabular-nums`}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Notiz (optional)
                        </label>
                        <input
                          type="text"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          placeholder="z. B. LongLife-Intervall laut Serviceheft"
                          className={`${INPUT_CLASS} py-1.5 text-xs`}
                        />
                      </div>
                      <div className="flex items-center justify-end gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingCategory(null)}
                          disabled={savingInterval}
                          className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          Abbrechen
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveInterval(item.category)}
                          disabled={savingInterval}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-700 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                        >
                          {savingInterval ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Check className="h-3 w-3" />
                          )}
                          <span>Speichern</span>
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Card Footer Actions */}
                {!isEditing ? (
                  <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => startEditInterval(item)}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Intervall anpassen</span>
                    </button>

                    {!item.notApplicable ? (
                      <button
                        type="button"
                        onClick={() => openCreateModal(item.category)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800 transition-colors hover:bg-blue-50 hover:text-blue-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-blue-950/60 dark:hover:text-blue-300"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Eintragen</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Wartungshistorie */}
      <section className="rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200/80 p-5 dark:border-slate-800">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Wartungshistorie
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {filteredRecords.length}{' '}
                {filteredRecords.length === 1 ? 'Eintrag' : 'Einträge'} · Summe:{' '}
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {formatEur(filteredCostTotal)}
                </span>
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative min-w-[210px]">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Suchen (Werkstatt, Teile, Öl...)"
                  className={`${INPUT_CLASS} pl-9`}
                />
              </div>

              <div className="relative min-w-[200px]">
                <Filter className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <select
                  value={categoryFilter}
                  onChange={(e) =>
                    setCategoryFilter(e.target.value as 'all' | MaintenanceCategory)
                  }
                  className={`${INPUT_CLASS} pl-9`}
                  aria-label="Kategorie filtern"
                >
                  <option value="all">Alle Kategorien</option>
                  {(Object.keys(CATEGORY_LABELS) as MaintenanceCategory[]).map((key) => (
                    <option key={key} value={key}>
                      {CATEGORY_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {historyError ? (
          <div className="mx-5 mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{historyError}</span>
          </div>
        ) : null}

        {filteredRecords.length > 0 ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredRecords.map((rec) => {
              const isConfirming = confirmDeleteId === rec.id;
              const isDeleting = deletingId === rec.id;
              const linkedDocs = docsByMaintenanceId.get(rec.id) ?? [];

              return (
                <div
                  key={rec.id}
                  className="flex flex-col gap-3 p-4 transition-colors hover:bg-slate-50/60 sm:flex-row sm:items-start sm:justify-between sm:px-5 dark:hover:bg-slate-800/30"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {CATEGORY_LABELS[rec.category]}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {rec.title}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        {formatDateDe(rec.performedAt)}
                      </span>
                      {rec.mileageKm != null ? (
                        <span>bei {formatKm(rec.mileageKm)}</span>
                      ) : null}
                      {rec.workshop ? <span>· {rec.workshop}</span> : null}
                    </div>

                    {rec.oilSpec || rec.partsUsed || rec.notes ? (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-xs text-slate-600 dark:text-slate-300">
                        {rec.oilSpec ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                            <Droplets className="h-3 w-3" />
                            Öl: {rec.oilSpec}
                          </span>
                        ) : null}
                        {rec.partsUsed ? (
                          <span>
                            <strong className="font-semibold text-slate-700 dark:text-slate-200">
                              Teile:
                            </strong>{' '}
                            {rec.partsUsed}
                          </span>
                        ) : null}
                        {rec.notes ? (
                          <span className="text-slate-500 dark:text-slate-400">
                            {rec.notes}
                          </span>
                        ) : null}
                      </div>
                    ) : null}

                    {rec.nextDueDate || rec.nextDueKm != null ? (
                      <div className="text-[11px] font-medium text-blue-700 tabular-nums dark:text-blue-400">
                        Manuelle Fälligkeit:{' '}
                        {[
                          rec.nextDueDate ? formatDateDe(rec.nextDueDate) : null,
                          rec.nextDueKm != null ? formatKm(rec.nextDueKm) : null,
                        ]
                          .filter(Boolean)
                          .join(' / ')}
                      </div>
                    ) : null}

                    {linkedDocs.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {linkedDocs.map((doc) => {
                          const isPdf =
                            doc.mimeType === 'application/pdf' ||
                            doc.originalFilename.toLowerCase().endsWith('.pdf');
                          return (
                            <button
                              key={doc.id}
                              type="button"
                              onClick={() => openPreviewDocument(doc.id)}
                              className={`inline-flex max-w-[260px] cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                                isPdf
                                  ? 'border-rose-200/90 bg-rose-50/80 text-rose-800 hover:bg-rose-100/80 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70'
                                  : 'border-sky-200/90 bg-sky-50/80 text-sky-800 hover:bg-sky-100/80 dark:border-sky-900/70 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-950/70'
                              }`}
                              title={`Dokument ansehen: ${doc.title}`}
                            >
                              {isPdf ? (
                                <FileText className="h-3 w-3 shrink-0" />
                              ) : (
                                <FileImage className="h-3 w-3 shrink-0" />
                              )}
                              <span className="truncate">{doc.title}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <div className="inline-flex items-center gap-1 text-base font-extrabold text-slate-900 tabular-nums dark:text-white">
                      {rec.costEur != null ? (
                        formatEur(rec.costEur)
                      ) : (
                        <span className="text-xs font-medium text-slate-400">–</span>
                      )}
                    </div>

                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={isDeleting}
                          className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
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
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openAttachPdfModal(rec)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200/80 bg-white px-2 py-1 text-[11px] font-semibold text-slate-500 transition-colors hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-700 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:border-blue-600 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
                          title="PDF oder Scan an diesen Wartungseintrag anhängen"
                        >
                          <Paperclip className="h-3 w-3" />
                          <span>PDF anhängen</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(rec.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          title="Eintrag löschen"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span className="sm:hidden">Löschen</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-10 text-center">
            <Wrench className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
            <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
              {maintenance.length === 0
                ? 'Noch keine Wartungseinträge vorhanden'
                : 'Keine Einträge für diesen Filter gefunden'}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {maintenance.length === 0
                ? 'Trage deinen letzten Ölwechsel oder deine Inspektion ein, damit Autowerk deine nächsten Termine exakt berechnet.'
                : 'Passe Suchbegriff oder Kategorie-Filter an.'}
            </p>
            {maintenance.length === 0 ? (
              <button
                type="button"
                onClick={() => openCreateModal('oil_service')}
                className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Plus className="h-4 w-4" />
                <span>Ersten Service eintragen</span>
              </button>
            ) : null}
          </div>
        )}
      </section>

      {/* Section 3: Digitaler Service-Ordner (PDFs & Scans) */}
      <ServiceFolderSection
        sectionId="service-ordner"
        vehicleId={vehicle.id}
        documents={documents}
        maintenanceRecords={maintenance}
        onRefresh={onRefresh}
        preselectedMaintenanceId={uploadTargetMaintenanceId}
        preselectedFolder={uploadTargetFolder}
        uploadTriggerNonce={uploadTriggerNonce}
        previewDocumentId={previewDocId}
        previewTriggerNonce={previewTriggerNonce}
      />

      {/* Modal: Service / Wartung eintragen */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="service-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingRecord) setModalOpen(false);
          }}
        >
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
                  <Wrench className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2
                    id="service-modal-title"
                    className="text-base font-bold text-slate-900 dark:text-white"
                  >
                    Service / Wartung eintragen
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Fälligkeiten und Warnhinweise werden danach automatisch neu berechnet.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={savingRecord}
                className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Schließen"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRecord} className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
                {modalError ? (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="svc-cat" className={LABEL_CLASS}>
                      Kategorie <span className="text-red-500">*</span>
                    </label>
                    <select
                      id="svc-cat"
                      value={form.category}
                      onChange={(e) =>
                        handleCategoryChange(e.target.value as MaintenanceCategory)
                      }
                      className={INPUT_CLASS}
                    >
                      {(Object.keys(CATEGORY_LABELS) as MaintenanceCategory[]).map((key) => (
                        <option key={key} value={key}>
                          {CATEGORY_LABELS[key]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="svc-title" className={LABEL_CLASS}>
                      Bezeichnung / Titel <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="svc-title"
                      type="text"
                      required
                      value={form.title}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, title: e.target.value }))
                      }
                      placeholder="z. B. LongLife-Ölservice inkl. Filter"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div>
                    <label htmlFor="svc-date" className={LABEL_CLASS}>
                      Datum <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="svc-date"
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
                    <label htmlFor="svc-km" className={LABEL_CLASS}>
                      Kilometerstand (km)
                    </label>
                    <input
                      id="svc-km"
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
                    <label htmlFor="svc-cost" className={LABEL_CLASS}>
                      Kosten (€)
                    </label>
                    <div className="relative">
                      <Euro className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="svc-cost"
                        type="text"
                        inputMode="decimal"
                        value={form.costEur}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, costEur: e.target.value }))
                        }
                        placeholder="z. B. 249,50"
                        className={`${INPUT_CLASS} pl-8 tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="svc-workshop" className={LABEL_CLASS}>
                      Werkstatt / Eigenleistung
                    </label>
                    <input
                      id="svc-workshop"
                      type="text"
                      value={form.workshop}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, workshop: e.target.value }))
                      }
                      placeholder="z. B. Meisterbetrieb Huber / Selbst erledigt"
                      className={INPUT_CLASS}
                    />
                  </div>

                  {form.category === 'oil_service' ? (
                    <div className="sm:col-span-2">
                      <label htmlFor="svc-oil" className={LABEL_CLASS}>
                        Ölspezifikation / Viskosität
                      </label>
                      <input
                        id="svc-oil"
                        type="text"
                        value={form.oilSpec}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, oilSpec: e.target.value }))
                        }
                        placeholder="z. B. 5W-30 · VW 507 00 (4,7 L)"
                        className={INPUT_CLASS}
                      />
                    </div>
                  ) : null}

                  <div className="sm:col-span-2">
                    <label htmlFor="svc-parts" className={LABEL_CLASS}>
                      Verwendete Teile (optional)
                    </label>
                    <input
                      id="svc-parts"
                      type="text"
                      value={form.partsUsed}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, partsUsed: e.target.value }))
                      }
                      placeholder="z. B. MANN Ölfilter HU 7020 z, Ablassschraube"
                      className={INPUT_CLASS}
                    />
                  </div>

                  {/* Manual next due override */}
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:col-span-2 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                      Nächste Fälligkeit manuell vorgeben (optional)
                    </div>
                    <p className="mb-3 text-[11px] text-slate-500 dark:text-slate-400">
                      Leer lassen, wenn Autowerk den nächsten Termin automatisch aus deinem Wartungsintervall berechnen soll.
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="svc-next-date" className={LABEL_CLASS}>
                          Nächster Termin (Datum)
                        </label>
                        <input
                          id="svc-next-date"
                          type="date"
                          value={form.nextDueDate}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, nextDueDate: e.target.value }))
                          }
                          className={`${INPUT_CLASS} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label htmlFor="svc-next-km" className={LABEL_CLASS}>
                          Nächster Termin (km)
                        </label>
                        <input
                          id="svc-next-km"
                          type="number"
                          min={0}
                          value={form.nextDueKm}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, nextDueKm: e.target.value }))
                          }
                          placeholder="z. B. 115000"
                          className={`${INPUT_CLASS} tabular-nums`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="svc-notes" className={LABEL_CLASS}>
                      Notizen
                    </label>
                    <textarea
                      id="svc-notes"
                      rows={2}
                      value={form.notes}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, notes: e.target.value }))
                      }
                      placeholder="Rechnungsnummer, Empfehlungen der Werkstatt..."
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/80 bg-slate-50/80 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/90">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={savingRecord}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={savingRecord}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 disabled:opacity-50"
                >
                  {savingRecord ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <span>{savingRecord ? 'Speichert...' : 'Eintrag speichern'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};
