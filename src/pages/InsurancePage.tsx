import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Euro,
  ExternalLink,
  FileText,
  Gauge,
  LifeBuoy,
  Loader2,
  Mail,
  MapPin,
  Phone,
  PhoneCall,
  Save,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  AlertSeverity,
  InsuranceCoverageType,
  PaymentInterval,
  VehicleInsurance,
} from '@shared/types';
import {
  api,
  type InsuranceInput,
  type VehicleDetailsResponse,
} from '../api/client';
import { LicensePlate } from '../components/LicensePlate';
import {
  formatDateDe,
  formatEur,
  formatKm,
  severityStyles,
} from '../utils/format';

export interface InsurancePageProps {
  details: VehicleDetailsResponse;
  onRefresh: () => void;
}

const COVERAGE_META: Record<
  InsuranceCoverageType,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
  }
> = {
  haftpflicht: {
    label: 'Haftpflicht',
    shortLabel: 'Nur Haftpflicht',
    description: 'Gesetzlicher Basisschutz für Schäden gegenüber Dritten.',
    badgeClass:
      'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
  },
  teilkasko: {
    label: 'Teilkasko',
    shortLabel: 'Teilkasko',
    description: 'Inkl. Glasbruch, Diebstahl, Wildunfall, Sturm & Marderbiss.',
    badgeClass:
      'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-800',
  },
  vollkasko: {
    label: 'Vollkasko inkl. Teilkasko',
    shortLabel: 'Vollkasko',
    description: 'Rundumschutz inkl. selbst verschuldeter Unfälle & Vandalismus.',
    badgeClass:
      'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-800',
  },
};

const PAYMENT_INTERVAL_OPTIONS: Array<{
  value: PaymentInterval;
  label: string;
  perPeriodLabel: string;
  multiplier: number;
}> = [
  { value: 'monatlich', label: 'Monatlich', perPeriodLabel: 'pro Monat', multiplier: 12 },
  {
    value: 'vierteljaehrlich',
    label: 'Vierteljährlich',
    perPeriodLabel: 'pro Quartal',
    multiplier: 4,
  },
  {
    value: 'halbjaehrlich',
    label: 'Halbjährlich',
    perPeriodLabel: 'pro Halbjahr',
    multiplier: 2,
  },
  { value: 'jaehrlich', label: 'Jährlich', perPeriodLabel: 'pro Jahr', multiplier: 1 },
];

const KM_PRESETS = [6000, 9000, 10000, 12000, 15000, 20000, 25000, 30000];

interface FormState {
  providerName: string;
  policyNumber: string;
  coverageType: InsuranceCoverageType;
  deductibleTeilkaskoEur: string;
  deductibleVollkaskoEur: string;
  sfClassHaftpflicht: string;
  sfClassVollkasko: string;
  premiumAmountEur: string;
  paymentInterval: PaymentInterval;
  agreedAnnualKm: string;
  kmPeriodStartDate: string;
  kmPeriodStartMileage: string;
  contractStartDate: string;
  contractRenewalDate: string;
  cancellationNoticeDays: string;
  addressStreet: string;
  addressZipCity: string;
  phoneGeneral: string;
  phoneClaims: string;
  email: string;
  agentName: string;
  website: string;
  hasRoadsideAssistance: boolean;
  roadsidePhone: string;
  notes: string;
}

function buildFormState(ins: VehicleInsurance | null, defaultAnnualKm: number): FormState {
  if (!ins) {
    return {
      providerName: '',
      policyNumber: '',
      coverageType: 'teilkasko',
      deductibleTeilkaskoEur: '150',
      deductibleVollkaskoEur: '300',
      sfClassHaftpflicht: '',
      sfClassVollkasko: '',
      premiumAmountEur: '',
      paymentInterval: 'jaehrlich',
      agreedAnnualKm: defaultAnnualKm >= 500 ? String(defaultAnnualKm) : '15000',
      kmPeriodStartDate: '',
      kmPeriodStartMileage: '',
      contractStartDate: '',
      contractRenewalDate: '',
      cancellationNoticeDays: '30',
      addressStreet: '',
      addressZipCity: '',
      phoneGeneral: '',
      phoneClaims: '',
      email: '',
      agentName: '',
      website: '',
      hasRoadsideAssistance: false,
      roadsidePhone: '',
      notes: '',
    };
  }

  return {
    providerName: ins.providerName ?? '',
    policyNumber: ins.policyNumber ?? '',
    coverageType: ins.coverageType,
    deductibleTeilkaskoEur:
      ins.deductibleTeilkaskoEur != null ? String(ins.deductibleTeilkaskoEur) : '',
    deductibleVollkaskoEur:
      ins.deductibleVollkaskoEur != null ? String(ins.deductibleVollkaskoEur) : '',
    sfClassHaftpflicht: ins.sfClassHaftpflicht ?? '',
    sfClassVollkasko: ins.sfClassVollkasko ?? '',
    premiumAmountEur: ins.premiumAmountEur != null ? String(ins.premiumAmountEur) : '',
    paymentInterval: ins.paymentInterval,
    agreedAnnualKm: ins.agreedAnnualKm != null ? String(ins.agreedAnnualKm) : '',
    kmPeriodStartDate: ins.kmPeriodStartDate ?? '',
    kmPeriodStartMileage:
      ins.kmPeriodStartMileage != null ? String(ins.kmPeriodStartMileage) : '',
    contractStartDate: ins.contractStartDate ?? '',
    contractRenewalDate: ins.contractRenewalDate ?? '',
    cancellationNoticeDays:
      ins.cancellationNoticeDays != null ? String(ins.cancellationNoticeDays) : '30',
    addressStreet: ins.addressStreet ?? '',
    addressZipCity: ins.addressZipCity ?? '',
    phoneGeneral: ins.phoneGeneral ?? '',
    phoneClaims: ins.phoneClaims ?? '',
    email: ins.email ?? '',
    agentName: ins.agentName ?? '',
    website: ins.website ?? '',
    hasRoadsideAssistance: ins.hasRoadsideAssistance,
    roadsidePhone: ins.roadsidePhone ?? '',
    notes: ins.notes ?? '',
  };
}

function parseOptionalNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parseOptionalInt(raw: string): number | null {
  const n = parseOptionalNumber(raw);
  return n != null ? Math.round(n) : null;
}

function toTelHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return `tel:${cleaned || phone.trim()}`;
}

function toExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function kmSeverityLabel(severity: AlertSeverity, remaining: number | null): string {
  if (remaining == null) return 'Offen';
  if (severity === 'urgent') return 'Überschritten';
  if (severity === 'warning') return 'Fast erreicht';
  if (severity === 'info') return 'Hinweis';
  return 'Im Rahmen';
}

export const InsurancePage: React.FC<InsurancePageProps> = ({ details, onRefresh }) => {
  const { overview } = details;
  const { vehicle, insurance, insuranceStatus } = overview;

  const [isEditing, setIsEditing] = useState<boolean>(() => insurance === null);
  const [form, setForm] = useState<FormState>(() =>
    buildFormState(insurance, vehicle.annualMileageKm)
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Sync form when switching vehicle or when insurance record changes from server
  useEffect(() => {
    setForm(buildFormState(insurance, vehicle.annualMileageKm));
    setIsEditing(insurance === null);
    setConfirmDelete(false);
    setError(null);
  }, [vehicle.id, insurance?.updatedAt, insurance === null]);

  const handleCopy = useCallback(async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedKey(key);
        window.setTimeout(() => {
          setCopiedKey((current) => (current === key ? null : current));
        }, 2200);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  }, []);

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  // Live preview for costs in the form
  const liveCostPreview = useMemo(() => {
    const amount = parseOptionalNumber(form.premiumAmountEur);
    if (amount == null || amount < 0) return null;
    const option = PAYMENT_INTERVAL_OPTIONS.find((o) => o.value === form.paymentInterval);
    const mult = option?.multiplier ?? 1;
    const annual = Number((amount * mult).toFixed(2));
    const monthly = Number((annual / 12).toFixed(2));
    return { annual, monthly };
  }, [form.premiumAmountEur, form.paymentInterval]);

  // Live preview for remaining km in the form
  const liveKmPreview = useMemo(() => {
    const agreed = parseOptionalInt(form.agreedAnnualKm);
    const startKm = parseOptionalInt(form.kmPeriodStartMileage);
    if (agreed == null || agreed <= 0 || startKm == null) return null;
    const driven = Math.max(0, vehicle.currentMileageKm - startKm);
    const remaining = agreed - driven;
    const pct = Math.round((driven / agreed) * 100);
    return { driven, remaining, pct };
  }, [form.agreedAnnualKm, form.kmPeriodStartMileage, vehicle.currentMileageKm]);

  // Live preview for cancellation deadline in the form
  const liveCancellationPreview = useMemo(() => {
    if (!form.contractRenewalDate) return null;
    const renewal = new Date(`${form.contractRenewalDate}T12:00:00Z`);
    if (Number.isNaN(renewal.getTime())) return null;
    const noticeDays = parseOptionalInt(form.cancellationNoticeDays) ?? 30;
    const deadline = new Date(renewal.getTime() - noticeDays * 86_400_000);
    return deadline.toISOString().slice(0, 10);
  }, [form.contractRenewalDate, form.cancellationNoticeDays]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessNotice(null);

    const providerName = form.providerName.trim();
    if (!providerName) {
      setError('Bitte gib den Namen deiner Versicherungsgesellschaft an.');
      return;
    }

    const agreedAnnualKm = parseOptionalInt(form.agreedAnnualKm);
    if (agreedAnnualKm != null && (agreedAnnualKm < 500 || agreedAnnualKm > 300000)) {
      setError('Die vereinbarte Jahresfahrleistung muss zwischen 500 und 300.000 km liegen.');
      return;
    }

    const payload: InsuranceInput = {
      providerName,
      policyNumber: form.policyNumber.trim() || null,
      coverageType: form.coverageType,
      deductibleTeilkaskoEur:
        form.coverageType === 'haftpflicht'
          ? null
          : parseOptionalNumber(form.deductibleTeilkaskoEur),
      deductibleVollkaskoEur:
        form.coverageType === 'vollkasko'
          ? parseOptionalNumber(form.deductibleVollkaskoEur)
          : null,
      sfClassHaftpflicht: form.sfClassHaftpflicht.trim() || null,
      sfClassVollkasko:
        form.coverageType === 'vollkasko' ? form.sfClassVollkasko.trim() || null : null,
      premiumAmountEur: parseOptionalNumber(form.premiumAmountEur),
      paymentInterval: form.paymentInterval,
      agreedAnnualKm,
      kmPeriodStartDate: form.kmPeriodStartDate.trim() || null,
      kmPeriodStartMileage: parseOptionalInt(form.kmPeriodStartMileage),
      contractStartDate: form.contractStartDate.trim() || null,
      contractRenewalDate: form.contractRenewalDate.trim() || null,
      cancellationNoticeDays: parseOptionalInt(form.cancellationNoticeDays) ?? 30,
      addressStreet: form.addressStreet.trim() || null,
      addressZipCity: form.addressZipCity.trim() || null,
      phoneGeneral: form.phoneGeneral.trim() || null,
      phoneClaims: form.phoneClaims.trim() || null,
      email: form.email.trim() || null,
      agentName: form.agentName.trim() || null,
      website: form.website.trim() || null,
      hasRoadsideAssistance: form.hasRoadsideAssistance,
      roadsidePhone: form.hasRoadsideAssistance ? form.roadsidePhone.trim() || null : null,
      notes: form.notes.trim() || null,
    };

    setSaving(true);
    try {
      await api.saveInsurance(vehicle.id, payload);
      setIsEditing(false);
      setSuccessNotice('Versicherungsdaten wurden gespeichert und stehen sofort bereit.');
      onRefresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Versicherungsdaten konnten nicht gespeichert werden.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    setSuccessNotice(null);
    try {
      await api.deleteInsurance(vehicle.id);
      setConfirmDelete(false);
      setForm(buildFormState(null, vehicle.annualMileageKm));
      setIsEditing(true);
      setSuccessNotice('Versicherungsdaten wurden entfernt.');
      onRefresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Versicherungsdaten konnten nicht gelöscht werden.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleStartEdit = () => {
    setForm(buildFormState(insurance, vehicle.annualMileageKm));
    setConfirmDelete(false);
    setError(null);
    setSuccessNotice(null);
    setIsEditing(true);
  };

  const displayName = vehicle.nickname?.trim() || `${vehicle.make} ${vehicle.model}`;
  const kmSevStyle = severityStyles(insuranceStatus.kmSeverity);
  const paymentMeta = insurance
    ? PAYMENT_INTERVAL_OPTIONS.find((o) => o.value === insurance.paymentInterval)
    : null;
  const coverageMeta = insurance ? COVERAGE_META[insurance.coverageType] : null;

  const inputCls =
    'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500';
  const labelCls = 'mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
            <Shield className="h-3.5 w-3.5" />
            <span>Kfz-Versicherung · Notfallkarte &amp; Kilometer-Kontingent</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Versicherung &amp; Notfallkarte
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {displayName}
            {insurance?.updatedAt ? ` · Zuletzt aktualisiert am ${formatDateDe(insurance.updatedAt)}` : ''}
          </p>
        </div>

        {insurance && !isEditing ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleStartEdit}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-800"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Versicherungsdaten bearbeiten</span>
            </button>

            {confirmDelete ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 dark:border-red-900 dark:bg-red-950/50">
                <span className="text-xs font-semibold text-red-800 dark:text-red-300">
                  Wirklich löschen?
                </span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDelete()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
                >
                  {deleting ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                  Ja
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                  className="cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-white/80 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Nein
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-red-800 dark:hover:bg-red-950/40 dark:hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Löschen</span>
              </button>
            )}
          </div>
        ) : null}
      </div>

      {/* Feedback banners */}
      {error ? (
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="cursor-pointer rounded-lg p-1 hover:bg-red-100 dark:hover:bg-red-900/50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {successNotice ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{successNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessNotice(null)}
            className="cursor-pointer rounded-lg p-1 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* ================================================================= */}
      {/* VIEW MODE: POPULATED INSURANCE DASHBOARD & EMERGENCY CARD         */}
      {/* ================================================================= */}
      {insurance && !isEditing ? (
        <div className="space-y-6">
          {/* 1) Top Unfall- & Pannen-Notfallkarte */}
          <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-5 text-white shadow-md sm:p-7">
            {/* Subtle decorative accent */}
            <div
              className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-blue-500/15 blur-3xl"
              aria-hidden="true"
            />

            <div className="relative space-y-5">
              {/* Top row: Title & Coverage badge */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-red-200 uppercase ring-1 ring-red-400/30">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>Unfall- &amp; Pannen-Notfallkarte</span>
                  </div>
                  <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                    {insurance.providerName}
                  </h2>
                </div>

                {coverageMeta ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-bold text-white ring-1 ring-white/25 backdrop-blur-xs">
                      <ShieldCheck className="h-4 w-4 text-emerald-300" />
                      {coverageMeta.label}
                    </span>
                    {insurance.hasRoadsideAssistance ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1.5 text-xs font-bold text-amber-200 ring-1 ring-amber-300/30">
                        <LifeBuoy className="h-3.5 w-3.5" />
                        Schutzbrief aktiv
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* Key Emergency Details Grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {/* Policennummer + 1-Click Copy */}
                <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs">
                  <div className="text-[11px] font-semibold tracking-wider text-blue-200 uppercase">
                    Policennummer
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-sm font-bold text-white">
                      {insurance.policyNumber || 'Nicht hinterlegt'}
                    </span>
                    {insurance.policyNumber ? (
                      <button
                        type="button"
                        onClick={() => void handleCopy('policy', insurance.policyNumber!)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-white/25"
                        title="Policennummer kopieren"
                      >
                        {copiedKey === 'policy' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-300" />
                            Kopiert
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Kopieren
                          </>
                        )}
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Kennzeichen & FIN */}
                <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs">
                  <div className="text-[11px] font-semibold tracking-wider text-blue-200 uppercase">
                    Kennzeichen &amp; FIN
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {vehicle.licensePlate ? (
                      <LicensePlate plate={vehicle.licensePlate} size="sm" />
                    ) : (
                      <span className="text-xs text-slate-300">Kein Kennzeichen</span>
                    )}
                  </div>
                  {vehicle.vin ? (
                    <div className="mt-1.5 flex items-center justify-between gap-1.5">
                      <span className="truncate font-mono text-[11px] text-slate-200">
                        FIN: {vehicle.vin}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopy('vin', vehicle.vin!)}
                        className="shrink-0 cursor-pointer rounded p-1 text-slate-300 hover:bg-white/15 hover:text-white"
                        title="FIN kopieren"
                      >
                        {copiedKey === 'vin' ? (
                          <Check className="h-3 w-3 text-emerald-300" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Selbstbeteiligung */}
                <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs">
                  <div className="text-[11px] font-semibold tracking-wider text-blue-200 uppercase">
                    Selbstbeteiligung
                  </div>
                  {insurance.coverageType === 'haftpflicht' ? (
                    <div className="mt-1.5 text-sm font-bold text-slate-200">
                      Keine (Nur Haftpflicht)
                    </div>
                  ) : (
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold text-white tabular-nums">
                      <span>
                        TK:{' '}
                        {insurance.deductibleTeilkaskoEur != null
                          ? formatEur(insurance.deductibleTeilkaskoEur)
                          : '–'}
                      </span>
                      {insurance.coverageType === 'vollkasko' ? (
                        <span>
                          VK:{' '}
                          {insurance.deductibleVollkaskoEur != null
                            ? formatEur(insurance.deductibleVollkaskoEur)
                            : '–'}
                        </span>
                      ) : null}
                    </div>
                  )}
                  <div className="mt-1 text-[11px] text-slate-300">
                    {coverageMeta?.shortLabel}
                  </div>
                </div>

                {/* SF-Klassen */}
                <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs">
                  <div className="text-[11px] font-semibold tracking-wider text-blue-200 uppercase">
                    Schadenfreiheitsklassen
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold text-white">
                    <span>KH: {insurance.sfClassHaftpflicht || '–'}</span>
                    {insurance.coverageType === 'vollkasko' ? (
                      <span>VK: {insurance.sfClassVollkasko || '–'}</span>
                    ) : null}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-300">
                    {insurance.coverageType === 'vollkasko'
                      ? 'Haftpflicht & Vollkasko'
                      : 'Kfz-Haftpflicht'}
                  </div>
                </div>
              </div>

              {/* 1-Tap Emergency Call Buttons */}
              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap">
                {insurance.phoneClaims ? (
                  <a
                    href={toTelHref(insurance.phoneClaims)}
                    className="inline-flex flex-1 items-center justify-center gap-2.5 rounded-2xl bg-red-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-red-500 sm:flex-initial"
                  >
                    <PhoneCall className="h-4.5 w-4.5 shrink-0" />
                    <span>24h Schadenhotline: {insurance.phoneClaims}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartEdit}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-white/30 bg-white/5 px-4 py-3 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
                  >
                    <PhoneCall className="h-4 w-4 text-red-300" />
                    <span>24h Schadenhotline nachtragen</span>
                  </button>
                )}

                {insurance.hasRoadsideAssistance && insurance.roadsidePhone ? (
                  <a
                    href={toTelHref(insurance.roadsidePhone)}
                    className="inline-flex flex-1 items-center justify-center gap-2.5 rounded-2xl bg-amber-500 px-5 py-3.5 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-amber-400 sm:flex-initial"
                  >
                    <LifeBuoy className="h-4.5 w-4.5 shrink-0" />
                    <span>Pannenhilfe / Schutzbrief: {insurance.roadsidePhone}</span>
                  </a>
                ) : null}

                {insurance.phoneGeneral ? (
                  <a
                    href={toTelHref(insurance.phoneGeneral)}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-white/20"
                  >
                    <Phone className="h-4 w-4 shrink-0 text-blue-200" />
                    <span>Service: {insurance.phoneGeneral}</span>
                  </a>
                ) : null}
              </div>
            </div>
          </section>

          {/* 2) Middle 2-Column Grid: Kilometer-Kontingent + Beitrag & Laufzeit */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Kilometer-Kontingent Karte */}
            <section className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                      <Gauge className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Kilometer-Kontingent
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Wie viele Kilometer darf ich noch fahren?
                      </p>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${kmSevStyle.badge}`}
                  >
                    {kmSeverityLabel(
                      insuranceStatus.kmSeverity,
                      insuranceStatus.kmRemainingInPeriod
                    )}
                  </span>
                </div>

                {insuranceStatus.agreedAnnualKm != null &&
                insuranceStatus.kmRemainingInPeriod != null ? (
                  <>
                    {/* Big Rest-km Highlight */}
                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {insuranceStatus.kmRemainingInPeriod >= 0
                              ? 'Noch freie Kilometer im Versicherungsjahr'
                              : 'Kontingent überschritten um'}
                          </div>
                          <div
                            className={`mt-1 text-3xl font-extrabold tracking-tight tabular-nums ${
                              insuranceStatus.kmRemainingInPeriod < 0
                                ? 'text-red-600 dark:text-red-400'
                                : insuranceStatus.kmSeverity === 'warning'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {insuranceStatus.kmRemainingInPeriod < 0
                              ? `+${formatKm(Math.abs(insuranceStatus.kmRemainingInPeriod))}`
                              : formatKm(insuranceStatus.kmRemainingInPeriod)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            Auslastung
                          </div>
                          <div className="text-lg font-bold text-slate-900 tabular-nums dark:text-white">
                            {insuranceStatus.kmUsagePercent ?? 0} %
                          </div>
                        </div>
                      </div>

                      {/* Color-coded Progress Bar */}
                      <div className="mt-3.5 h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${kmSevStyle.bar}`}
                          style={{
                            width: `${Math.min(100, Math.max(3, insuranceStatus.kmUsagePercent ?? 0))}%`,
                          }}
                        />
                      </div>

                      <div className="mt-2 flex items-center justify-between text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        <span>Gefahren: {formatKm(insuranceStatus.kmDrivenInPeriod)}</span>
                        <span>Limit: {formatKm(insuranceStatus.agreedAnnualKm)}</span>
                      </div>
                    </div>

                    {/* Detail Metrics */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Start Versicherungsjahr
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                          {formatDateDe(insurance.kmPeriodStartDate)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          Start-km: {formatKm(insurance.kmPeriodStartMileage)}
                        </div>
                      </div>

                      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Hochrechnung / Jahr
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                          {insuranceStatus.projectedAnnualKm != null
                            ? formatKm(insuranceStatus.projectedAnnualKm)
                            : 'Noch zu kurz'}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          Aktuell: {formatKm(vehicle.currentMileageKm)}
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {insuranceStatus.agreedAnnualKm != null
                        ? `Vereinbart: ${formatKm(insuranceStatus.agreedAnnualKm)} / Jahr`
                        : 'Noch kein Kilometer-Kontingent hinterlegt'}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      Trage die vereinbarte Jahresfahrleistung sowie den Kilometerstand zu Beginn
                      deines Versicherungsjahres ein, um die exakten Rest-Kilometer live zu verfolgen.
                    </p>
                    <button
                      type="button"
                      onClick={handleStartEdit}
                      className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-800"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Kontingent jetzt ergänzen
                    </button>
                  </div>
                )}
              </div>

              {/* Recommendation Box */}
              <div
                className={`mt-4 rounded-2xl border px-4 py-3 text-xs leading-relaxed ${kmSevStyle.bg} ${kmSevStyle.border}`}
              >
                <span className={`font-bold ${kmSevStyle.text}`}>Einschätzung: </span>
                <span className="text-slate-700 dark:text-slate-200">
                  {insuranceStatus.recommendation}
                </span>
              </div>
            </section>

            {/* Beitrag & Laufzeit Karte */}
            <section className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <Euro className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Beitrag &amp; Laufzeit
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Kostenübersicht, Hauptfälligkeit &amp; Kündigungsfrist
                    </p>
                  </div>
                </div>

                {/* Actual payment + Normalized Monthly / Annual */}
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Aktuelle Zahlung ({paymentMeta?.label ?? insurance.paymentInterval})
                    </span>
                    <span className="text-xl font-extrabold text-slate-900 tabular-nums dark:text-white">
                      {insurance.premiumAmountEur != null
                        ? `${formatEur(insurance.premiumAmountEur)} ${paymentMeta?.perPeriodLabel ?? ''}`
                        : 'Nicht eingetragen'}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-200/80 pt-3 dark:border-slate-700/80">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Monatsbeitrag (umgerechnet)
                      </div>
                      <div className="mt-0.5 text-lg font-extrabold text-blue-700 tabular-nums dark:text-blue-400">
                        {formatEur(insuranceStatus.monthlyCostEur)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Jahresbeitrag (gesamt)
                      </div>
                      <div className="mt-0.5 text-lg font-extrabold text-slate-900 tabular-nums dark:text-white">
                        {formatEur(insuranceStatus.annualCostEur)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Contract dates */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Vertragsbeginn
                    </div>
                    <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                      {formatDateDe(insurance.contractStartDate)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Hauptfälligkeit / Verlängerung
                    </div>
                    <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                      {formatDateDe(insurance.contractRenewalDate)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Kündigungsfrist-Countdown */}
              <div className="mt-4">
                {insuranceStatus.cancellationDeadlineDate != null &&
                insuranceStatus.daysUntilCancellationDeadline != null ? (
                  <div
                    className={`flex items-start gap-3 rounded-2xl border px-4 py-3 ${
                      insuranceStatus.daysUntilCancellationDeadline < 0
                        ? 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                        : insuranceStatus.daysUntilCancellationDeadline <= 35
                          ? 'border-amber-200 bg-amber-50/90 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/35 dark:text-amber-200'
                          : 'border-sky-200 bg-sky-50/70 text-sky-900 dark:border-sky-900/70 dark:bg-sky-950/25 dark:text-sky-200'
                    }`}
                  >
                    <CalendarClock className="mt-0.5 h-4.5 w-4.5 shrink-0" />
                    <div className="min-w-0 text-xs leading-relaxed">
                      <div className="font-bold">
                        {insuranceStatus.daysUntilCancellationDeadline < 0
                          ? `Kündigungsfrist am ${formatDateDe(insuranceStatus.cancellationDeadlineDate)} abgelaufen`
                          : insuranceStatus.daysUntilCancellationDeadline === 0
                            ? `Letzter Tag der Kündigungsfrist heute (${formatDateDe(insuranceStatus.cancellationDeadlineDate)})!`
                            : `Kündigungsfrist in ${insuranceStatus.daysUntilCancellationDeadline} ${
                                insuranceStatus.daysUntilCancellationDeadline === 1 ? 'Tag' : 'Tagen'
                              } (${formatDateDe(insuranceStatus.cancellationDeadlineDate)})`}
                      </div>
                      <p className="mt-0.5 opacity-85">
                        Frist: {insurance.cancellationNoticeDays ?? 30} Tage vor Hauptfälligkeit (
                        {formatDateDe(insurance.contractRenewalDate)}).
                        {insuranceStatus.daysUntilCancellationDeadline >= 0 &&
                        insuranceStatus.daysUntilCancellationDeadline <= 35
                          ? ' Jetzt Tarife vergleichen!'
                          : ''}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 rounded-2xl border border-dashed border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <CalendarClock className="h-4 w-4 shrink-0" />
                    <span>
                      Trage die nächste Hauptfälligkeit ein, um den Kündigungsfrist-Countdown zu
                      aktivieren.
                    </span>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* 3) Anschrift & Kontaktdaten Karte */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Anschrift &amp; Kontaktdaten
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Alle Rufnummern, Adresse, Ansprechpartner &amp; Tarif-Notizen
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {/* Anschrift */}
              <div className="rounded-2xl border border-slate-200/70 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/35">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <MapPin className="h-3.5 w-3.5" />
                  <span>Anschrift</span>
                </div>
                <div className="mt-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                  {insurance.addressStreet || insurance.addressZipCity ? (
                    <>
                      {insurance.addressStreet ? <div>{insurance.addressStreet}</div> : null}
                      {insurance.addressZipCity ? <div>{insurance.addressZipCity}</div> : null}
                    </>
                  ) : (
                    <span className="text-slate-400 dark:text-slate-500">Nicht hinterlegt</span>
                  )}
                </div>
              </div>

              {/* Telefon allgemein & Schadenhotline */}
              <div className="rounded-2xl border border-slate-200/70 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/35">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Phone className="h-3.5 w-3.5" />
                  <span>Telefon &amp; Schadenhotline</span>
                </div>
                <div className="mt-1.5 space-y-1.5 text-sm">
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">Allgemein: </span>
                    {insurance.phoneGeneral ? (
                      <a
                        href={toTelHref(insurance.phoneGeneral)}
                        className="font-semibold text-blue-700 hover:underline dark:text-blue-400"
                      >
                        {insurance.phoneGeneral}
                      </a>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">–</span>
                    )}
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      24h Schaden:{' '}
                    </span>
                    {insurance.phoneClaims ? (
                      <a
                        href={toTelHref(insurance.phoneClaims)}
                        className="font-semibold text-red-700 hover:underline dark:text-red-400"
                      >
                        {insurance.phoneClaims}
                      </a>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">–</span>
                    )}
                  </div>
                </div>
              </div>

              {/* E-Mail & Website */}
              <div className="rounded-2xl border border-slate-200/70 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/35">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Mail className="h-3.5 w-3.5" />
                  <span>E-Mail &amp; Kundenportal</span>
                </div>
                <div className="mt-1.5 space-y-1.5 text-sm">
                  <div className="truncate">
                    {insurance.email ? (
                      <a
                        href={`mailto:${insurance.email}`}
                        className="font-semibold text-blue-700 hover:underline dark:text-blue-400"
                      >
                        {insurance.email}
                      </a>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">Keine E-Mail</span>
                    )}
                  </div>
                  <div className="truncate">
                    {insurance.website ? (
                      <a
                        href={toExternalUrl(insurance.website)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline dark:text-blue-400"
                      >
                        <span className="truncate">{insurance.website}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      </a>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">Keine Website</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Ansprechpartner */}
              <div className="rounded-2xl border border-slate-200/70 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/35">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <User className="h-3.5 w-3.5" />
                  <span>Ansprechpartner / Makler</span>
                </div>
                <div className="mt-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                  {insurance.agentName || (
                    <span className="text-slate-400 dark:text-slate-500">Nicht hinterlegt</span>
                  )}
                </div>
              </div>

              {/* Schutzbrief / Pannenhilfe */}
              <div className="rounded-2xl border border-slate-200/70 bg-slate-50/60 p-4 sm:col-span-1 lg:col-span-2 dark:border-slate-800 dark:bg-slate-800/35">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <LifeBuoy className="h-3.5 w-3.5" />
                  <span>Schutzbrief / Pannenhilfe</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-sm">
                  {insurance.hasRoadsideAssistance ? (
                    <>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Aktiv eingeschlossen
                      </span>
                      {insurance.roadsidePhone ? (
                        <a
                          href={toTelHref(insurance.roadsidePhone)}
                          className="font-semibold text-blue-700 hover:underline dark:text-blue-400"
                        >
                          Notruf: {insurance.roadsidePhone}
                        </a>
                      ) : (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Keine separate Rufnummer hinterlegt
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">
                      Kein Schutzbrief über diese Police hinterlegt
                    </span>
                  )}
                </div>
              </div>
            </div>

            {insurance.notes ? (
              <div className="mt-4 rounded-2xl border border-slate-200/70 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/35">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <FileText className="h-3.5 w-3.5" />
                  <span>Notizen &amp; Tarifdetails</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                  {insurance.notes}
                </p>
              </div>
            ) : null}
          </section>
        </div>
      ) : (
        /* ================================================================= */
        /* EDIT / CREATE FORM MODE                                           */
        /* ================================================================= */
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
          {!insurance ? (
            <div className="rounded-3xl border border-blue-200/80 bg-blue-50/70 p-5 dark:border-blue-900/60 dark:bg-blue-950/30">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-700 text-white shadow-xs">
                  <Shield className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Kfz-Versicherung für {displayName} anlegen
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Hinterlege deine Police, 24h-Schadenhotline, deinen Beitrag und dein
                    Kilometer-Kontingent. Autowerk erstellt daraus deine mobile Notfallkarte,
                    rechnet automatisch Monats-/Jahreskosten und Rest-Kilometer aus und erinnert
                    dich rechtzeitig vor der Kündigungsfrist.
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {/* Group 1: Tarif & Deckung */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                <ShieldCheck className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  1. Tarif &amp; Deckung
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Gesellschaft, Policennummer, Kasko-Schutz, Selbstbeteiligung &amp; SF-Klassen
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ins-provider" className={labelCls}>
                  Versicherungsgesellschaft *
                </label>
                <input
                  id="ins-provider"
                  type="text"
                  required
                  value={form.providerName}
                  onChange={(e) => updateField('providerName', e.target.value)}
                  placeholder="z. B. HUK24, Allianz, DEVK, ADAC, VHV"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="ins-policy" className={labelCls}>
                  Policennummer / Versicherungsschein-Nr.
                </label>
                <input
                  id="ins-policy"
                  type="text"
                  value={form.policyNumber}
                  onChange={(e) => updateField('policyNumber', e.target.value)}
                  placeholder="z. B. 123/456789-A"
                  className={`${inputCls} font-mono`}
                />
              </div>
            </div>

            {/* Deckungsart Radio Buttons */}
            <div className="mt-4">
              <span className={labelCls}>Deckungsart</span>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {(['haftpflicht', 'teilkasko', 'vollkasko'] as InsuranceCoverageType[]).map(
                  (cov) => {
                    const meta = COVERAGE_META[cov];
                    const selected = form.coverageType === cov;
                    return (
                      <button
                        key={cov}
                        type="button"
                        onClick={() => updateField('coverageType', cov)}
                        aria-pressed={selected}
                        className={`flex cursor-pointer flex-col rounded-2xl border p-3.5 text-left transition ${
                          selected
                            ? 'border-blue-600 bg-blue-50/80 ring-2 ring-blue-600/20 dark:border-blue-500 dark:bg-blue-950/50'
                            : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-sm font-bold ${
                              selected
                                ? 'text-blue-900 dark:text-blue-200'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {meta.shortLabel}
                          </span>
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                              selected
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {selected ? <Check className="h-3 w-3" /> : null}
                          </span>
                        </div>
                        <span className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                          {meta.description}
                        </span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* Deductibles & SF Classes */}
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {form.coverageType !== 'haftpflicht' ? (
                <div>
                  <label htmlFor="ins-sb-tk" className={labelCls}>
                    SB Teilkasko (€)
                  </label>
                  <input
                    id="ins-sb-tk"
                    type="number"
                    min="0"
                    step="50"
                    value={form.deductibleTeilkaskoEur}
                    onChange={(e) => updateField('deductibleTeilkaskoEur', e.target.value)}
                    placeholder="z. B. 150"
                    className={inputCls}
                  />
                </div>
              ) : null}

              {form.coverageType === 'vollkasko' ? (
                <div>
                  <label htmlFor="ins-sb-vk" className={labelCls}>
                    SB Vollkasko (€)
                  </label>
                  <input
                    id="ins-sb-vk"
                    type="number"
                    min="0"
                    step="50"
                    value={form.deductibleVollkaskoEur}
                    onChange={(e) => updateField('deductibleVollkaskoEur', e.target.value)}
                    placeholder="z. B. 300"
                    className={inputCls}
                  />
                </div>
              ) : null}

              <div>
                <label htmlFor="ins-sf-kh" className={labelCls}>
                  SF-Klasse Haftpflicht
                </label>
                <input
                  id="ins-sf-kh"
                  type="text"
                  value={form.sfClassHaftpflicht}
                  onChange={(e) => updateField('sfClassHaftpflicht', e.target.value)}
                  placeholder="z. B. SF 12"
                  className={inputCls}
                />
              </div>

              {form.coverageType === 'vollkasko' ? (
                <div>
                  <label htmlFor="ins-sf-vk" className={labelCls}>
                    SF-Klasse Vollkasko
                  </label>
                  <input
                    id="ins-sf-vk"
                    type="text"
                    value={form.sfClassVollkasko}
                    onChange={(e) => updateField('sfClassVollkasko', e.target.value)}
                    placeholder="z. B. SF 12"
                    className={inputCls}
                  />
                </div>
              ) : null}
            </div>
          </section>

          {/* Group 2: Beitrag & Vertragslaufzeit */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                <Euro className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  2. Beitrag &amp; Vertragslaufzeit
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Beitragshöhe, Zahlungsweise (mit Live-Rechner) &amp; Kündigungsfrist
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <label htmlFor="ins-premium" className={labelCls}>
                  Beitrag (€)
                </label>
                <input
                  id="ins-premium"
                  type="text"
                  inputMode="decimal"
                  value={form.premiumAmountEur}
                  onChange={(e) => updateField('premiumAmountEur', e.target.value)}
                  placeholder="z. B. 680,00"
                  className={inputCls}
                />
              </div>

              <div className="lg:col-span-8">
                <span className={labelCls}>Zahlungsweise</span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {PAYMENT_INTERVAL_OPTIONS.map((opt) => {
                    const selected = form.paymentInterval === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateField('paymentInterval', opt.value)}
                        aria-pressed={selected}
                        className={`cursor-pointer rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                          selected
                            ? 'border-blue-600 bg-blue-700 text-white shadow-2xs'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Live Cost Preview */}
            {liveCostPreview ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  Live-Vorschau deiner Versicherungskosten:
                </span>
                <div className="flex flex-wrap items-center gap-4 text-sm font-extrabold tabular-nums">
                  <span className="text-blue-800 dark:text-blue-300">
                    {formatEur(liveCostPreview.monthly)} / Monat
                  </span>
                  <span className="text-emerald-900 dark:text-emerald-200">
                    {formatEur(liveCostPreview.annual)} / Jahr
                  </span>
                </div>
              </div>
            ) : null}

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="ins-contract-start" className={labelCls}>
                  Vertragsbeginn
                </label>
                <input
                  id="ins-contract-start"
                  type="date"
                  value={form.contractStartDate}
                  onChange={(e) => updateField('contractStartDate', e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="ins-renewal" className={labelCls}>
                  Nächste Hauptfälligkeit
                </label>
                <input
                  id="ins-renewal"
                  type="date"
                  value={form.contractRenewalDate}
                  onChange={(e) => updateField('contractRenewalDate', e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="ins-notice" className={labelCls}>
                  Kündigungsfrist (Tage)
                </label>
                <input
                  id="ins-notice"
                  type="number"
                  min="0"
                  max="365"
                  value={form.cancellationNoticeDays}
                  onChange={(e) => updateField('cancellationNoticeDays', e.target.value)}
                  placeholder="30"
                  className={inputCls}
                />
                {liveCancellationPreview ? (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Stichtag: <strong className="font-semibold">{formatDateDe(liveCancellationPreview)}</strong>
                  </p>
                ) : null}
              </div>
            </div>
          </section>

          {/* Group 3: Kilometer-Kontingent */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                <Gauge className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  3. Kilometer-Kontingent
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Behalte deine erlaubte Jahresfahrleistung automatisch im Blick
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="ins-annual-km" className={labelCls}>
                  Vereinbarte Jahresfahrleistung (km)
                </label>
                <input
                  id="ins-annual-km"
                  type="number"
                  min="500"
                  max="300000"
                  step="500"
                  value={form.agreedAnnualKm}
                  onChange={(e) => updateField('agreedAnnualKm', e.target.value)}
                  placeholder="z. B. 15000"
                  className={inputCls}
                />
                <div className="mt-2 flex flex-wrap gap-1">
                  {KM_PRESETS.map((km) => (
                    <button
                      key={km}
                      type="button"
                      onClick={() => updateField('agreedAnnualKm', String(km))}
                      className={`cursor-pointer rounded-lg px-2 py-0.5 text-[11px] font-semibold transition ${
                        form.agreedAnnualKm === String(km)
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      {(km / 1000).toLocaleString('de-DE')}k
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="ins-km-start-date" className={labelCls}>
                  Beginn Versicherungsjahr (Datum)
                </label>
                <input
                  id="ins-km-start-date"
                  type="date"
                  value={form.kmPeriodStartDate}
                  onChange={(e) => updateField('kmPeriodStartDate', e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="ins-km-start-mileage" className={labelCls}>
                  km-Stand zu Beginn
                </label>
                <input
                  id="ins-km-start-mileage"
                  type="number"
                  min="0"
                  max="5000000"
                  value={form.kmPeriodStartMileage}
                  onChange={(e) => updateField('kmPeriodStartMileage', e.target.value)}
                  placeholder={`z. B. ${vehicle.currentMileageKm}`}
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={() =>
                    updateField('kmPeriodStartMileage', String(vehicle.currentMileageKm))
                  }
                  className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                >
                  <Gauge className="h-3 w-3" />
                  Aktuellen km-Stand übernehmen ({formatKm(vehicle.currentMileageKm)})
                </button>
              </div>
            </div>

            {liveKmPreview ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-800/50">
                <span className="text-slate-600 dark:text-slate-300">
                  Live-Berechnung (bei aktuellem Stand {formatKm(vehicle.currentMileageKm)}):{' '}
                  <strong className="font-bold text-slate-900 dark:text-white">
                    {formatKm(liveKmPreview.driven)} gefahren ({liveKmPreview.pct} %)
                  </strong>
                </span>
                <span
                  className={`font-bold tabular-nums ${
                    liveKmPreview.remaining < 0
                      ? 'text-red-600 dark:text-red-400'
                      : liveKmPreview.pct >= 85
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {liveKmPreview.remaining >= 0
                    ? `Noch ${formatKm(liveKmPreview.remaining)} frei`
                    : `${formatKm(Math.abs(liveKmPreview.remaining))} überschritten`}
                </span>
              </div>
            ) : null}
          </section>

          {/* Group 4: Anschrift & Kontaktdaten */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Building2 className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  4. Anschrift &amp; Kontaktdaten
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Schadenhotline, Schutzbrief, Adresse, Ansprechpartner &amp; Notizen
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ins-claims-phone" className={labelCls}>
                  24h Schadenhotline
                </label>
                <input
                  id="ins-claims-phone"
                  type="tel"
                  value={form.phoneClaims}
                  onChange={(e) => updateField('phoneClaims', e.target.value)}
                  placeholder="z. B. 0800 2 485445"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="ins-phone-general" className={labelCls}>
                  Telefon allgemein / Kundenservice
                </label>
                <input
                  id="ins-phone-general"
                  type="tel"
                  value={form.phoneGeneral}
                  onChange={(e) => updateField('phoneGeneral', e.target.value)}
                  placeholder="z. B. 09561 96-0"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="ins-street" className={labelCls}>
                  Straße &amp; Hausnummer
                </label>
                <input
                  id="ins-street"
                  type="text"
                  value={form.addressStreet}
                  onChange={(e) => updateField('addressStreet', e.target.value)}
                  placeholder="z. B. Bahnhofsplatz 1"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="ins-zip-city" className={labelCls}>
                  PLZ &amp; Ort
                </label>
                <input
                  id="ins-zip-city"
                  type="text"
                  value={form.addressZipCity}
                  onChange={(e) => updateField('addressZipCity', e.target.value)}
                  placeholder="z. B. 96444 Coburg"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="ins-email" className={labelCls}>
                  E-Mail
                </label>
                <input
                  id="ins-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="z. B. service@versicherung.de"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="ins-agent" className={labelCls}>
                  Ansprechpartner / Makler
                </label>
                <input
                  id="ins-agent"
                  type="text"
                  value={form.agentName}
                  onChange={(e) => updateField('agentName', e.target.value)}
                  placeholder="z. B. Max Mustermann (Agentur Süd)"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="ins-website" className={labelCls}>
                  Website / Kundenportal
                </label>
                <input
                  id="ins-website"
                  type="text"
                  value={form.website}
                  onChange={(e) => updateField('website', e.target.value)}
                  placeholder="z. B. https://www.huk24.de"
                  className={inputCls}
                />
              </div>
            </div>

            {/* Schutzbrief / Pannenhilfe Toggle */}
            <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={form.hasRoadsideAssistance}
                  onChange={(e) => updateField('hasRoadsideAssistance', e.target.checked)}
                  className="h-4.5 w-4.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <div>
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    Schutzbrief / Pannenhilfe eingeschlossen
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Zeigt die Pannen-Notrufnummer prominent als 1-Klick-Button auf deiner
                    Notfallkarte an.
                  </p>
                </div>
              </label>

              {form.hasRoadsideAssistance ? (
                <div className="mt-3">
                  <label htmlFor="ins-roadside-phone" className={labelCls}>
                    Schutzbrief / Pannenhilfe Rufnummer
                  </label>
                  <input
                    id="ins-roadside-phone"
                    type="tel"
                    value={form.roadsidePhone}
                    onChange={(e) => updateField('roadsidePhone', e.target.value)}
                    placeholder="z. B. +49 69 66555-66 oder ADAC 22 22 22"
                    className={inputCls}
                  />
                </div>
              ) : null}
            </div>

            {/* Notes */}
            <div className="mt-4">
              <label htmlFor="ins-notes" className={labelCls}>
                Notizen &amp; Tarifbedingungen
              </label>
              <textarea
                id="ins-notes"
                rows={3}
                value={form.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                placeholder="z. B. Werkstattbindung, Rabattschutz aktiv, Marderbiss inkl. Folgeschäden bis 3.000 €, grobe Fahrlässigkeit abgedeckt…"
                className={inputCls}
              />
            </div>
          </section>

          {/* Form Action Footer */}
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
            {insurance ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setForm(buildFormState(insurance, vehicle.annualMileageKm));
                  setIsEditing(false);
                  setError(null);
                }}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
                Abbrechen
              </button>
            ) : null}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>{saving ? 'Wird gespeichert…' : 'Versicherungsdaten speichern'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default InsurancePage;
