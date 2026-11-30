import type {
  AlertSeverity,
  FuelType,
  MaintenanceCategory,
  TireSeason,
  TransmissionType,
} from '@shared/types';

export const FUEL_LABELS: Record<FuelType, string> = {
  benzin: 'Benzin',
  diesel: 'Diesel',
  hybrid: 'Hybrid',
  plugin_hybrid: 'Plug-in-Hybrid',
  elektro: 'Elektro (BEV)',
  lpg: 'Autogas (LPG)',
  cng: 'Erdgas (CNG)',
};

export const TRANSMISSION_LABELS: Record<TransmissionType, string> = {
  schaltgetriebe: 'Schaltgetriebe',
  automatik: 'Automatik',
  dsg: 'DSG / Doppelkupplung',
  cvt: 'CVT / Stufenlos',
  e_antrieb: 'Elektro-Direktantrieb',
};

export const CATEGORY_LABELS: Record<MaintenanceCategory, string> = {
  oil_service: 'Ölservice / Ölwechsel',
  inspection: 'Inspektion',
  brake_fluid: 'Bremsflüssigkeit',
  brakes_front_pads: 'Bremsbeläge Vorderachse',
  brakes_front_discs: 'Bremsscheiben Vorderachse',
  brakes_rear_pads: 'Bremsbeläge Hinterachse',
  brakes_rear_discs: 'Bremsscheiben Hinterachse',
  timing_belt: 'Zahnriemen / Steuerkette',
  spark_plugs: 'Zündkerzen',
  air_filter: 'Luftfilter (Motor)',
  cabin_filter: 'Innenraum- / Pollenfilter',
  fuel_filter: 'Kraftstofffilter',
  ac_service: 'Klimaservice',
  transmission_oil: 'Getriebe- / DSG-Öl',
  battery: 'Batterie (12V / HV)',
  tires: 'Reifen / Räderwechsel',
  tuv_hu: 'TÜV / HU & AU',
  repair: 'Reparatur',
  other: 'Sonstiges',
};

export const TIRE_SEASON_LABELS: Record<TireSeason, string> = {
  sommer: 'Sommerreifen',
  winter: 'Winterreifen',
  ganzjahr: 'Ganzjahresreifen',
};

export function formatKm(km: number | null | undefined): string {
  if (km == null || !Number.isFinite(km)) return '–';
  return `${Math.round(km).toLocaleString('de-DE')} km`;
}

export function formatEur(eur: number | null | undefined): string {
  if (eur == null || !Number.isFinite(eur)) return '–';
  return eur.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}

export function formatDateDe(iso: string | null | undefined): string {
  if (!iso) return '–';
  if (/^\d{4}-\d{2}$/.test(iso)) {
    const [y, m] = iso.split('-');
    return `${m}/${y}`;
  }
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatDateTimeDe(iso: string | null | undefined): string {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function kwToPs(kw: number | null | undefined): number | null {
  if (kw == null) return null;
  return Math.round(kw * 1.35962);
}

export function severityStyles(severity: AlertSeverity): {
  badge: string;
  border: string;
  bg: string;
  bar: string;
  text: string;
  label: string;
} {
  switch (severity) {
    case 'urgent':
      return {
        badge: 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300 border-red-200 dark:border-red-900',
        border: 'border-red-200 dark:border-red-900/70',
        bg: 'bg-red-50/80 dark:bg-red-950/30',
        bar: 'bg-red-600 dark:bg-red-500',
        text: 'text-red-700 dark:text-red-400',
        label: 'Dringend',
      };
    case 'warning':
      return {
        badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-200 dark:border-amber-900',
        border: 'border-amber-200 dark:border-amber-900/70',
        bg: 'bg-amber-50/80 dark:bg-amber-950/30',
        bar: 'bg-amber-500',
        text: 'text-amber-700 dark:text-amber-400',
        label: 'Bald fällig',
      };
    case 'info':
      return {
        badge: 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300 border-sky-200 dark:border-sky-900',
        border: 'border-sky-200 dark:border-sky-900/70',
        bg: 'bg-sky-50/70 dark:bg-sky-950/25',
        bar: 'bg-sky-500',
        text: 'text-sky-700 dark:text-sky-400',
        label: 'Hinweis',
      };
    case 'ok':
    default:
      return {
        badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900',
        border: 'border-emerald-200 dark:border-emerald-900/70',
        bg: 'bg-emerald-50/70 dark:bg-emerald-950/25',
        bar: 'bg-emerald-500',
        text: 'text-emerald-700 dark:text-emerald-400',
        label: 'OK',
      };
  }
}

export function parseDotPreview(dotRaw: string): string | null {
  const digits = dotRaw.replace(/\D/g, '');
  if (digits.length < 4) return null;
  const code = digits.slice(-4);
  const week = Number(code.slice(0, 2));
  const yy = Number(code.slice(2, 4));
  if (week < 1 || week > 53) return null;
  const currentYear = new Date().getFullYear();
  const year = 2000 + yy <= currentYear + 1 ? 2000 + yy : 1900 + yy;
  const age = currentYear - year;
  return `KW ${String(week).padStart(2, '0')} / ${year} (ca. ${Math.max(0, age)} ${age === 1 ? 'Jahr' : 'Jahre'} alt)`;
}
