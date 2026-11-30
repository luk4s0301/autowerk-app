import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { FuelType, TransmissionType, Vehicle } from '@shared/types';
import { api, type VehicleInput } from '../api/client';
import { FUEL_LABELS, TRANSMISSION_LABELS, kwToPs } from '../utils/format';
import { LicensePlate } from './LicensePlate';

export interface VehicleModalProps {
  open: boolean;
  initialVehicle?: Vehicle | null;
  onClose: () => void;
  onSaved: (vehicle: Vehicle) => void;
}

interface FormState {
  nickname: string;
  make: string;
  model: string;
  variant: string;
  licensePlate: string;
  hsn: string;
  tsn: string;
  vin: string;
  firstRegistration: string;
  modelYear: string;
  fuelType: FuelType;
  transmission: TransmissionType;
  powerKw: string;
  displacementCc: string;
  engineCode: string;
  color: string;
  currentMileageKm: string;
  annualMileageKm: string;
  purchaseDate: string;
  insuranceInfo: string;
  workshopName: string;
  workshopPhone: string;
  notes: string;
}

function normalizeDateForInput(value: string | null | undefined): string {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (/^\d{4}-\d{2}$/.test(value)) return `${value}-01`;
  return value.slice(0, 10);
}

function buildInitialForm(vehicle?: Vehicle | null): FormState {
  return {
    nickname: vehicle?.nickname ?? '',
    make: vehicle?.make ?? '',
    model: vehicle?.model ?? '',
    variant: vehicle?.variant ?? '',
    licensePlate: vehicle?.licensePlate ?? '',
    hsn: vehicle?.hsn ?? '',
    tsn: vehicle?.tsn ?? '',
    vin: vehicle?.vin ?? '',
    firstRegistration: normalizeDateForInput(vehicle?.firstRegistration),
    modelYear: vehicle?.modelYear != null ? String(vehicle.modelYear) : '',
    fuelType: vehicle?.fuelType ?? 'benzin',
    transmission: vehicle?.transmission ?? 'schaltgetriebe',
    powerKw: vehicle?.powerKw != null ? String(vehicle.powerKw) : '',
    displacementCc: vehicle?.displacementCc != null ? String(vehicle.displacementCc) : '',
    engineCode: vehicle?.engineCode ?? '',
    color: vehicle?.color ?? '',
    currentMileageKm: vehicle ? String(vehicle.currentMileageKm) : '',
    annualMileageKm: vehicle ? String(vehicle.annualMileageKm) : '15000',
    purchaseDate: normalizeDateForInput(vehicle?.purchaseDate),
    insuranceInfo: vehicle?.insuranceInfo ?? '',
    workshopName: vehicle?.workshopName ?? '',
    workshopPhone: vehicle?.workshopPhone ?? '',
    notes: vehicle?.notes ?? '',
  };
}

function parseOptionalInt(val: string): number | null {
  const cleaned = val.trim().replace(/\./g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n) : null;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500';

const LABEL_CLASS =
  'mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300';

export const VehicleModal: React.FC<VehicleModalProps> = ({
  open,
  initialVehicle,
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(initialVehicle);
  const [form, setForm] = useState<FormState>(() => buildInitialForm(initialVehicle));
  const [saving, setSaving] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lookupFeedback, setLookupFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    headline: string;
    details: string[];
  } | null>(null);

  useEffect(() => {
    if (open) {
      setForm(buildInitialForm(initialVehicle));
      setError(null);
      setLookupFeedback(null);
    }
  }, [open, initialVehicle]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const parsedKw = parseOptionalInt(form.powerKw);
  const psPreview = parsedKw != null && parsedKw > 0 ? kwToPs(parsedKw) : null;

  const canLookup = Boolean(
    form.hsn.trim().length >= 4 || form.tsn.trim().length >= 3 || form.vin.trim().length >= 11
  );

  const handleQuickLookup = async () => {
    if (!canLookup || lookupLoading) return;
    setLookupLoading(true);
    setLookupFeedback(null);
    setError(null);

    try {
      const res = await api.quickLookup({
        hsn: form.hsn.trim() || undefined,
        tsn: form.tsn.trim() || undefined,
        vin: form.vin.trim().toUpperCase() || undefined,
      });

      const foundSummary: string[] = [];
      setForm((prev) => {
        const next = { ...prev };
        if (res.make) {
          next.make = res.make;
          foundSummary.push(`Marke: ${res.make}`);
        }
        if (res.model) {
          next.model = res.model;
          foundSummary.push(`Modell: ${res.model}`);
        }
        if (res.variant) {
          next.variant = res.variant;
          foundSummary.push(`Variante: ${res.variant}`);
        }
        if (res.modelYear != null) {
          next.modelYear = String(res.modelYear);
          foundSummary.push(`Baujahr: ${res.modelYear}`);
        }
        if (res.fuelType) {
          next.fuelType = res.fuelType;
          foundSummary.push(`Kraftstoff: ${FUEL_LABELS[res.fuelType]}`);
        }
        if (res.powerKw != null) {
          next.powerKw = String(res.powerKw);
          const ps = kwToPs(res.powerKw);
          foundSummary.push(`Leistung: ${res.powerKw} kW${ps ? ` (${ps} PS)` : ''}`);
        }
        if (res.displacementCc != null) {
          next.displacementCc = String(res.displacementCc);
          foundSummary.push(`Hubraum: ${res.displacementCc.toLocaleString('de-DE')} ccm`);
        }
        if (res.hsn && !prev.hsn.trim()) next.hsn = res.hsn;
        if (res.tsn && !prev.tsn.trim()) next.tsn = res.tsn;
        if (res.vin && !prev.vin.trim()) next.vin = res.vin;
        return next;
      });

      if (foundSummary.length > 0) {
        const details = [foundSummary.join(' · ')];
        if (res.sources.length > 0) {
          details.push(`Quellen: ${res.sources.join(', ')}`);
        }
        for (const note of res.notes) {
          details.push(note);
        }
        setLookupFeedback({
          type: 'success',
          headline: 'Fahrzeugdaten erfolgreich erkannt und ausgefüllt',
          details,
        });
      } else {
        setLookupFeedback({
          type: 'info',
          headline: 'Keine eindeutigen Fahrzeugdaten gefunden',
          details:
            res.notes.length > 0
              ? res.notes
              : ['Bitte prüfe HSN, TSN oder die 17-stellige FIN oder gib die Daten manuell ein.'],
        });
      }
    } catch (err) {
      setLookupFeedback({
        type: 'error',
        headline: 'Online-Erkennung fehlgeschlagen',
        details: [
          err instanceof Error
            ? err.message
            : 'Die Abfrage konnte leider nicht durchgeführt werden.',
        ],
      });
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const make = form.make.trim();
    const model = form.model.trim();
    const currentMileage = parseOptionalInt(form.currentMileageKm);
    const annualMileage = parseOptionalInt(form.annualMileageKm) ?? 15000;

    if (!make) {
      setError('Bitte gib eine Fahrzeugmarke an.');
      return;
    }
    if (!model) {
      setError('Bitte gib ein Fahrzeugmodell an.');
      return;
    }
    if (currentMileage == null || currentMileage < 0) {
      setError('Bitte gib einen gültigen aktuellen Kilometerstand an.');
      return;
    }
    if (annualMileage < 0) {
      setError('Die jährliche Fahrleistung darf nicht negativ sein.');
      return;
    }

    const payload: VehicleInput = {
      nickname: form.nickname.trim() || null,
      make,
      model,
      variant: form.variant.trim() || null,
      hsn: form.hsn.trim().toUpperCase() || null,
      tsn: form.tsn.trim().toUpperCase() || null,
      vin: form.vin.trim().toUpperCase() || null,
      licensePlate: form.licensePlate.trim().toUpperCase() || null,
      firstRegistration: form.firstRegistration.trim() || null,
      modelYear: parseOptionalInt(form.modelYear),
      fuelType: form.fuelType,
      transmission: form.transmission,
      powerKw: parseOptionalInt(form.powerKw),
      displacementCc: parseOptionalInt(form.displacementCc),
      engineCode: form.engineCode.trim().toUpperCase() || null,
      color: form.color.trim() || null,
      currentMileageKm: currentMileage,
      annualMileageKm: annualMileage,
      purchaseDate: form.purchaseDate.trim() || null,
      insuranceInfo: form.insuranceInfo.trim() || null,
      workshopName: form.workshopName.trim() || null,
      workshopPhone: form.workshopPhone.trim() || null,
      notes: form.notes.trim() || null,
    };

    setSaving(true);
    try {
      const res =
        isEdit && initialVehicle
          ? await api.updateVehicle(initialVehicle.id, payload)
          : await api.createVehicle(payload);
      onSaved(res.vehicle);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Das Fahrzeug konnte nicht gespeichert werden.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vehicle-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
          <div>
            <h2
              id="vehicle-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-white"
            >
              {isEdit ? 'Fahrzeug bearbeiten' : 'Neues Fahrzeug anlegen'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEdit
                ? 'Aktualisiere Fahrzeugschein-, Motor- und Werkstattdaten.'
                : 'Lege dein Auto manuell an oder nutze die Schnell-Erkennung über HSN/TSN oder FIN.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Schließen"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
            {error ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
                <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            {/* Top Highlight Box: HSN / TSN / FIN Quick Lookup */}
            <div className="rounded-2xl border border-blue-200/90 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-700 text-white">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Schnell-Erkennung per HSN / TSN oder FIN (VIN)
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Aus der Zulassungsbescheinigung Teil I (Felder 2.1, 2.2 und E)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleQuickLookup}
                  disabled={!canLookup || lookupLoading}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {lookupLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  <span>{lookupLoading ? 'Erkenne...' : 'Online erkennen'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <label htmlFor="vm-hsn" className={LABEL_CLASS}>
                    HSN (Feld 2.1)
                  </label>
                  <input
                    id="vm-hsn"
                    type="text"
                    maxLength={4}
                    value={form.hsn}
                    onChange={(e) =>
                      setField('hsn', e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())
                    }
                    placeholder="z. B. 0603"
                    className={`${INPUT_CLASS} font-mono tracking-wider uppercase`}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="vm-tsn" className={LABEL_CLASS}>
                    TSN (Feld 2.2)
                  </label>
                  <input
                    id="vm-tsn"
                    type="text"
                    maxLength={3}
                    value={form.tsn}
                    onChange={(e) =>
                      setField('tsn', e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())
                    }
                    placeholder="z. B. BDG"
                    className={`${INPUT_CLASS} font-mono tracking-wider uppercase`}
                  />
                </div>
                <div className="sm:col-span-6">
                  <label htmlFor="vm-vin" className={LABEL_CLASS}>
                    FIN / VIN (Feld E · 17 Stellen)
                  </label>
                  <input
                    id="vm-vin"
                    type="text"
                    maxLength={17}
                    value={form.vin}
                    onChange={(e) =>
                      setField('vin', e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())
                    }
                    placeholder="z. B. WVWZZZAUZKW123456"
                    className={`${INPUT_CLASS} font-mono tracking-wider uppercase`}
                  />
                </div>
              </div>

              {lookupFeedback ? (
                <div
                  className={`mt-3 rounded-xl border p-3 text-xs ${
                    lookupFeedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200'
                      : lookupFeedback.type === 'error'
                        ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200'
                        : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    {lookupFeedback.type === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0" />
                    )}
                    <span>{lookupFeedback.headline}</span>
                  </div>
                  {lookupFeedback.details.length > 0 ? (
                    <ul className="mt-1 space-y-0.5 pl-5.5 opacity-90">
                      {lookupFeedback.details.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Section 1: Grunddaten */}
            <section className="space-y-3">
              <h3 className="text-xs font-bold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                Grunddaten
              </h3>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="vm-nickname" className={LABEL_CLASS}>
                    Spitzname (optional)
                  </label>
                  <input
                    id="vm-nickname"
                    type="text"
                    value={form.nickname}
                    onChange={(e) => setField('nickname', e.target.value)}
                    placeholder="z. B. Familienkombi, Mein Golf"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="vm-plate" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Kennzeichen
                    </label>
                    {form.licensePlate.trim() ? (
                      <LicensePlate plate={form.licensePlate} size="sm" />
                    ) : null}
                  </div>
                  <input
                    id="vm-plate"
                    type="text"
                    value={form.licensePlate}
                    onChange={(e) => setField('licensePlate', e.target.value.toUpperCase())}
                    placeholder="z. B. M-AW 2026"
                    className={`${INPUT_CLASS} font-mono uppercase`}
                  />
                </div>
                <div>
                  <label htmlFor="vm-make" className={LABEL_CLASS}>
                    Marke <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="vm-make"
                    type="text"
                    required
                    value={form.make}
                    onChange={(e) => setField('make', e.target.value)}
                    placeholder="z. B. Volkswagen, BMW, Škoda"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="vm-model" className={LABEL_CLASS}>
                    Modell <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="vm-model"
                    type="text"
                    required
                    value={form.model}
                    onChange={(e) => setField('model', e.target.value)}
                    placeholder="z. B. Golf VII Variant"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="vm-variant" className={LABEL_CLASS}>
                    Motor / Variante / Ausstattung
                  </label>
                  <input
                    id="vm-variant"
                    type="text"
                    value={form.variant}
                    onChange={(e) => setField('variant', e.target.value)}
                    placeholder="z. B. 2.0 TDI SCR Highline (110 kW)"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="vm-ez" className={LABEL_CLASS}>
                    Erstzulassung
                  </label>
                  <input
                    id="vm-ez"
                    type="date"
                    value={form.firstRegistration}
                    onChange={(e) => setField('firstRegistration', e.target.value)}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="vm-year" className={LABEL_CLASS}>
                      Modelljahr
                    </label>
                    <input
                      id="vm-year"
                      type="number"
                      min={1950}
                      max={2035}
                      value={form.modelYear}
                      onChange={(e) => setField('modelYear', e.target.value)}
                      placeholder="2019"
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="vm-color" className={LABEL_CLASS}>
                      Farbe
                    </label>
                    <input
                      id="vm-color"
                      type="text"
                      value={form.color}
                      onChange={(e) => setField('color', e.target.value)}
                      placeholder="Indiumgrau"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Section 2: Motor & Antrieb */}
            <section className="space-y-3">
              <h3 className="text-xs font-bold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                Motor & Antrieb
              </h3>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="vm-fuel" className={LABEL_CLASS}>
                    Kraftstoffart
                  </label>
                  <select
                    id="vm-fuel"
                    value={form.fuelType}
                    onChange={(e) => setField('fuelType', e.target.value as FuelType)}
                    className={INPUT_CLASS}
                  >
                    {(Object.keys(FUEL_LABELS) as FuelType[]).map((key) => (
                      <option key={key} value={key}>
                        {FUEL_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="vm-transmission" className={LABEL_CLASS}>
                    Getriebe
                  </label>
                  <select
                    id="vm-transmission"
                    value={form.transmission}
                    onChange={(e) =>
                      setField('transmission', e.target.value as TransmissionType)
                    }
                    className={INPUT_CLASS}
                  >
                    {(Object.keys(TRANSMISSION_LABELS) as TransmissionType[]).map((key) => (
                      <option key={key} value={key}>
                        {TRANSMISSION_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="vm-kw" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Leistung (kW)
                    </label>
                    {psPreview != null ? (
                      <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums dark:bg-blue-950/60 dark:text-blue-300">
                        ≈ {psPreview} PS
                      </span>
                    ) : null}
                  </div>
                  <input
                    id="vm-kw"
                    type="number"
                    min={1}
                    max={2000}
                    value={form.powerKw}
                    onChange={(e) => setField('powerKw', e.target.value)}
                    placeholder="z. B. 110"
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="vm-cc" className={LABEL_CLASS}>
                      Hubraum (ccm)
                    </label>
                    <input
                      id="vm-cc"
                      type="number"
                      min={0}
                      max={12000}
                      value={form.displacementCc}
                      onChange={(e) => setField('displacementCc', e.target.value)}
                      placeholder="1968"
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="vm-enginecode" className={LABEL_CLASS}>
                      Motorkennbuchstabe
                    </label>
                    <input
                      id="vm-enginecode"
                      type="text"
                      value={form.engineCode}
                      onChange={(e) => setField('engineCode', e.target.value.toUpperCase())}
                      placeholder="z. B. DFGA"
                      className={`${INPUT_CLASS} font-mono uppercase`}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Section 3: Laufleistung & Kauf */}
            <section className="space-y-3">
              <h3 className="text-xs font-bold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                Laufleistung & Kauf
              </h3>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <label htmlFor="vm-km" className={LABEL_CLASS}>
                    Aktueller Kilometerstand <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="vm-km"
                    type="number"
                    min={0}
                    required
                    value={form.currentMileageKm}
                    onChange={(e) => setField('currentMileageKm', e.target.value)}
                    placeholder="z. B. 84500"
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="vm-annual-km" className={LABEL_CLASS}>
                    Jährliche Fahrleistung (km/Jahr)
                  </label>
                  <input
                    id="vm-annual-km"
                    type="number"
                    min={0}
                    step={500}
                    value={form.annualMileageKm}
                    onChange={(e) => setField('annualMileageKm', e.target.value)}
                    placeholder="15000"
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="vm-purchase" className={LABEL_CLASS}>
                    Kaufdatum
                  </label>
                  <input
                    id="vm-purchase"
                    type="date"
                    value={form.purchaseDate}
                    onChange={(e) => setField('purchaseDate', e.target.value)}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>
            </section>

            {/* Section 4: Werkstatt, Versicherung & Notizen */}
            <section className="space-y-3">
              <h3 className="text-xs font-bold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                Werkstatt, Versicherung & Notizen
              </h3>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="vm-workshop" className={LABEL_CLASS}>
                    Stammwerkstatt
                  </label>
                  <input
                    id="vm-workshop"
                    type="text"
                    value={form.workshopName}
                    onChange={(e) => setField('workshopName', e.target.value)}
                    placeholder="z. B. Meisterbetrieb Huber Kfz"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="vm-workshop-phone" className={LABEL_CLASS}>
                    Werkstatt-Telefon
                  </label>
                  <input
                    id="vm-workshop-phone"
                    type="tel"
                    value={form.workshopPhone}
                    onChange={(e) => setField('workshopPhone', e.target.value)}
                    placeholder="z. B. +49 89 123456"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="vm-insurance" className={LABEL_CLASS}>
                    Versicherung / Tarif-Hinweis
                  </label>
                  <input
                    id="vm-insurance"
                    type="text"
                    value={form.insuranceInfo}
                    onChange={(e) => setField('insuranceInfo', e.target.value)}
                    placeholder="z. B. HUK24 · Vollkasko 300 € SB · SF 12"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="vm-notes" className={LABEL_CLASS}>
                    Notizen
                  </label>
                  <textarea
                    id="vm-notes"
                    rows={3}
                    value={form.notes}
                    onChange={(e) => setField('notes', e.target.value)}
                    placeholder="Besonderheiten, Ölsorte, Winterpaket, Garantieinfos..."
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/80 bg-slate-50/80 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/90">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>
                {saving
                  ? 'Speichert...'
                  : isEdit
                    ? 'Änderungen speichern'
                    : 'Fahrzeug anlegen'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
