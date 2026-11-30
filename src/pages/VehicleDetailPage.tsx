import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Car,
  Check,
  Copy,
  Cpu,
  Edit3,
  FileText,
  Gauge,
  Globe,
  Info,
  Phone,
  RefreshCw,
  Shield,
  Trash2,
} from 'lucide-react';
import type { VehicleDetailsResponse } from '../api/client';
import {
  FUEL_LABELS,
  TRANSMISSION_LABELS,
  formatDateDe,
  formatDateTimeDe,
  formatKm,
  kwToPs,
} from '../utils/format';
import { LicensePlate } from '../components/LicensePlate';

export interface VehicleDetailPageProps {
  details: VehicleDetailsResponse;
  onEditVehicle: () => void;
  onOpenOdometer: () => void;
  onDeleteVehicle: () => void;
  onStartResearch: () => void;
  onRefresh: () => void;
}

interface SpecRowProps {
  label: string;
  code?: string;
  value: React.ReactNode;
  mono?: boolean;
}

const SpecRow: React.FC<SpecRowProps> = ({ label, code, value, mono = false }) => (
  <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 py-2.5 last:border-b-0 dark:border-slate-800/80">
    <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
      {code ? (
        <span className="inline-flex min-w-[26px] justify-center rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {code}
        </span>
      ) : null}
      <span>{label}</span>
    </span>
    <span
      className={`text-right text-sm font-semibold text-slate-900 dark:text-slate-100 ${
        mono ? 'font-mono tracking-wide uppercase' : ''
      }`}
    >
      {value}
    </span>
  </div>
);

export const VehicleDetailPage: React.FC<VehicleDetailPageProps> = ({
  details,
  onEditVehicle,
  onOpenOdometer,
  onDeleteVehicle,
  onStartResearch,
  onRefresh,
}) => {
  const { overview, odometerLogs } = details;
  const { vehicle, latestResearch } = overview;

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    setConfirmDeleteOpen(false);
    setCopiedKey(null);
  }, [vehicle.id]);

  useEffect(() => {
    if (!confirmDeleteOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmDeleteOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDeleteOpen]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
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
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    }
  };

  const ps = kwToPs(vehicle.powerKw);
  const displayName = vehicle.nickname?.trim() || `${vehicle.make} ${vehicle.model}`;
  const findings = latestResearch?.findings ?? null;
  const isResearchRunning =
    latestResearch?.status === 'running' || latestResearch?.status === 'queued';

  return (
    <div className="space-y-6">
      {/* Demo Vehicle Banner */}
      {vehicle.isDemo ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-sky-200 bg-sky-50/80 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-sky-900/70 dark:bg-sky-950/30">
          <div className="flex items-start gap-3">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
            <div>
              <h3 className="text-sm font-bold text-sky-950 dark:text-sky-100">
                Beispielfahrzeug (Demo-Modus)
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-sky-800/90 dark:text-sky-200/80">
                Dieses Fahrzeug enthält realistische Beispieldaten zum Kennenlernen von Autowerk.
                Du kannst es jederzeit bearbeiten oder über „Löschen“ entfernen und dein eigenes Auto anlegen.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Header Card (Fahrzeugschein-Kopf) */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
                <Car className="h-6 w-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                    {displayName}
                  </h1>
                  <LicensePlate plate={vehicle.licensePlate} size="md" />
                </div>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                  {vehicle.make} {vehicle.model}
                  {vehicle.variant ? ` · ${vehicle.variant}` : ''}
                </p>
              </div>
            </div>

            {/* Copy-to-Clipboard Identifier Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {vehicle.hsn ? (
                <button
                  type="button"
                  onClick={() => handleCopy('hsn', vehicle.hsn!)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-500/40 hover:bg-blue-50/70 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-blue-500/40 dark:hover:bg-blue-950/40"
                  title="HSN kopieren"
                >
                  <span className="text-slate-400 dark:text-slate-500">HSN</span>
                  <span className="font-mono font-bold tracking-wider">{vehicle.hsn}</span>
                  {copiedKey === 'hsn' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3 text-slate-400" />
                  )}
                </button>
              ) : null}

              {vehicle.tsn ? (
                <button
                  type="button"
                  onClick={() => handleCopy('tsn', vehicle.tsn!)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-500/40 hover:bg-blue-50/70 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-blue-500/40 dark:hover:bg-blue-950/40"
                  title="TSN kopieren"
                >
                  <span className="text-slate-400 dark:text-slate-500">TSN</span>
                  <span className="font-mono font-bold tracking-wider">{vehicle.tsn}</span>
                  {copiedKey === 'tsn' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3 text-slate-400" />
                  )}
                </button>
              ) : null}

              {vehicle.vin ? (
                <button
                  type="button"
                  onClick={() => handleCopy('vin', vehicle.vin!)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-500/40 hover:bg-blue-50/70 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-blue-500/40 dark:hover:bg-blue-950/40"
                  title="FIN / VIN kopieren"
                >
                  <span className="text-slate-400 dark:text-slate-500">FIN</span>
                  <span className="font-mono font-bold tracking-wider">{vehicle.vin}</span>
                  {copiedKey === 'vin' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3 text-slate-400" />
                  )}
                </button>
              ) : null}

              {copiedKey ? (
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  In Zwischenablage kopiert
                </span>
              ) : null}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onEditVehicle}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Bearbeiten</span>
            </button>

            <button
              type="button"
              onClick={onStartResearch}
              disabled={isResearchRunning}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-600/40 hover:bg-blue-50/50 hover:text-blue-800 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Globe className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
              <span>{isResearchRunning ? 'Recherche läuft...' : 'Online-Recherche'}</span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              title="Ansicht aktualisieren"
              aria-label="Ansicht aktualisieren"
            >
              <RefreshCw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 dark:border-red-900/70 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Löschen</span>
            </button>
          </div>
        </div>
      </section>

      {/* Structured Specification Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Card 1: Identifikation */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center gap-2">
            <FileText className="h-4.5 w-4.5 text-blue-700 dark:text-blue-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Identifikation (Fahrzeugschein)
            </h2>
          </div>
          <div>
            <SpecRow code="2.1" label="HSN (Herstellerschlüssel)" value={vehicle.hsn || '–'} mono />
            <SpecRow code="2.2" label="TSN (Typschlüssel)" value={vehicle.tsn || '–'} mono />
            <SpecRow code="E" label="FIN / Fahrgestellnummer" value={vehicle.vin || '–'} mono />
            <SpecRow code="A" label="Amtliches Kennzeichen" value={vehicle.licensePlate || '–'} mono />
            <SpecRow code="B" label="Erstzulassung" value={formatDateDe(vehicle.firstRegistration)} />
            <SpecRow
              label="Modelljahr"
              value={vehicle.modelYear != null ? String(vehicle.modelYear) : '–'}
            />
            <SpecRow label="Farbe" value={vehicle.color || '–'} />
            <SpecRow label="Kaufdatum" value={formatDateDe(vehicle.purchaseDate)} />
          </div>
        </section>

        {/* Card 2: Motor & Antrieb */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center gap-2">
            <Cpu className="h-4.5 w-4.5 text-blue-700 dark:text-blue-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Motor & Antrieb
            </h2>
          </div>
          <div>
            <SpecRow code="P.3" label="Kraftstoffart" value={FUEL_LABELS[vehicle.fuelType]} />
            <SpecRow label="Getriebe" value={TRANSMISSION_LABELS[vehicle.transmission]} />
            <SpecRow
              code="P.2"
              label="Leistung"
              value={
                vehicle.powerKw != null ? (
                  <span className="tabular-nums">
                    {vehicle.powerKw} kW{ps != null ? ` (${ps} PS)` : ''}
                  </span>
                ) : (
                  '–'
                )
              }
            />
            <SpecRow
              code="P.1"
              label="Hubraum"
              value={
                vehicle.displacementCc != null ? (
                  <span className="tabular-nums">
                    {vehicle.displacementCc.toLocaleString('de-DE')} ccm
                  </span>
                ) : (
                  '–'
                )
              }
            />
            <SpecRow label="Motorkennbuchstabe (MKB)" value={vehicle.engineCode || '–'} mono />
          </div>

          {findings && (findings.oilSpec || findings.oilViscosity || findings.timingSystem) ? (
            <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs dark:border-blue-900/50 dark:bg-blue-950/30">
              <div className="font-semibold text-blue-900 dark:text-blue-200">
                Aus Online-Recherche hinterlegt
              </div>
              <div className="mt-1 space-y-0.5 text-blue-800/90 dark:text-blue-300/90">
                {findings.oilSpec || findings.oilViscosity ? (
                  <div>
                    Öl-Empfehlung: {[findings.oilViscosity, findings.oilSpec].filter(Boolean).join(' · ')}
                    {findings.oilCapacityLiters ? ` (${findings.oilCapacityLiters})` : ''}
                  </div>
                ) : null}
                {findings.timingSystem ? <div>Steuerung: {findings.timingSystem}</div> : null}
              </div>
            </div>
          ) : null}
        </section>

        {/* Card 3: Laufleistung & Kilometer-Verlauf */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gauge className="h-4.5 w-4.5 text-blue-700 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Laufleistung & Verlauf
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenOdometer}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
            >
              <Gauge className="h-3.5 w-3.5" />
              <span>km aktualisieren</span>
            </button>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Aktueller Stand
              </div>
              <div className="mt-0.5 text-xl font-extrabold text-slate-900 tabular-nums dark:text-white">
                {formatKm(vehicle.currentMileageKm)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                Stand: {formatDateDe(vehicle.mileageUpdatedAt)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Jährliche Fahrleistung
              </div>
              <div className="mt-0.5 text-xl font-extrabold text-slate-900 tabular-nums dark:text-white">
                {formatKm(vehicle.annualMileageKm)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                ca. {formatKm(Math.round(vehicle.annualMileageKm / 12))} / Monat
              </div>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
              Kilometer-Historie ({odometerLogs.length})
            </h3>
            {odometerLogs.length > 0 ? (
              <ol className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {odometerLogs.map((log, idx) => {
                  const prevLog = odometerLogs[idx + 1];
                  const diff = prevLog ? log.mileageKm - prevLog.mileageKm : null;
                  return (
                    <li
                      key={log.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 tabular-nums dark:text-white">
                            {formatKm(log.mileageKm)}
                          </span>
                          {diff != null && diff !== 0 ? (
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                                diff > 0
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                              }`}
                            >
                              {diff > 0 ? `+${diff.toLocaleString('de-DE')}` : diff.toLocaleString('de-DE')} km
                            </span>
                          ) : null}
                        </div>
                        {log.note ? (
                          <p className="mt-0.5 truncate text-slate-500 dark:text-slate-400">
                            {log.note}
                          </p>
                        ) : null}
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                        {formatDateTimeDe(log.recordedAt)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Noch keine Kilometer-Einträge protokolliert.
              </p>
            )}
          </div>
        </section>

        {/* Card 4: Werkstatt, Versicherung & Notizen */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center gap-2">
            <Building2 className="h-4.5 w-4.5 text-blue-700 dark:text-blue-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Werkstatt, Versicherung & Notizen
            </h2>
          </div>

          <div className="space-y-4">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                Stammwerkstatt
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {vehicle.workshopName || 'Keine Werkstatt hinterlegt'}
              </div>
              {vehicle.workshopPhone ? (
                <a
                  href={`tel:${vehicle.workshopPhone.replace(/\s+/g, '')}`}
                  className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>{vehicle.workshopPhone}</span>
                </a>
              ) : null}
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                <Shield className="h-3.5 w-3.5" />
                <span>Versicherung</span>
              </div>
              <div className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-200">
                {vehicle.insuranceInfo || 'Keine Versicherungsdaten hinterlegt'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                Notizen
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {vehicle.notes || 'Keine Notizen gespeichert.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-400 dark:text-slate-500">
              <span>Angelegt: {formatDateDe(vehicle.createdAt)}</span>
              <span>Zuletzt geändert: {formatDateTimeDe(vehicle.updatedAt)}</span>
            </div>
          </div>
        </section>
      </div>

      {/* Delete Confirmation Modal */}
      {confirmDeleteOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-vehicle-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDeleteOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3
                  id="delete-vehicle-title"
                  className="text-base font-bold text-slate-900 dark:text-white"
                >
                  Fahrzeug wirklich löschen?
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Möchtest du <strong>{displayName}</strong> inklusive aller Wartungseinträge,
                  Reifensätze, TÜV-Berichte und Kilometerstände unwiderruflich löschen?
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  onDeleteVehicle();
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-red-700"
              >
                <Trash2 className="h-4 w-4" />
                <span>Endgültig löschen</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
