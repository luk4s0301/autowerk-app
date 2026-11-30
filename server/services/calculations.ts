import type { DatabaseSync } from 'node:sqlite';
import type {
  AlertSeverity,
  BrakeAxisStatus,
  InsuranceStatus,
  IntervalStatus,
  MaintenanceCategory,
  MaintenanceRecord,
  ResearchJob,
  ServiceIntervalConfig,
  SmartAlert,
  TireAnalysis,
  TireSet,
  TuvRecord,
  TuvStatus,
  Vehicle,
  VehicleInsurance,
  VehicleOverview,
} from '../../shared/types.js';
import {
  getDb,
  mapInsuranceRow,
  mapIntervalRow,
  mapMaintenanceRow,
  mapResearchJobRow,
  mapTireSetRow,
  mapTuvRow,
  mapVehicleRow,
} from '../db.js';

const MS_PER_DAY = 86_400_000;

/**
 * Offizielle deutsche StVZO-HU-Plakettenfarben (6-Jahres-Zyklus):
 * Jahr % 6 === 0 -> Blau (2020, 2026, 2032)
 * Jahr % 6 === 1 -> Gelb (2021, 2027, 2033)
 * Jahr % 6 === 2 -> Braun (2022, 2028, 2034)
 * Jahr % 6 === 3 -> Rosa (2023, 2029, 2035)
 * Jahr % 6 === 4 -> Grün (2024, 2030, 2036)
 * Jahr % 6 === 5 -> Orange (2025, 2031, 2037)
 */
export function getStvzoPlaketteColor(year: number | null): { hex: string; name: string } {
  if (!year) return { hex: '#64748B', name: 'Unbekannt' };
  const mod = (((year - 2020) % 6) + 6) % 6;
  switch (mod) {
    case 0:
      return { hex: '#38BDF8', name: 'Blau' };
    case 1:
      return { hex: '#FACC15', name: 'Gelb' };
    case 2:
      return { hex: '#B47B56', name: 'Braun' };
    case 3:
      return { hex: '#F472B6', name: 'Rosa' };
    case 4:
      return { hex: '#4ADE80', name: 'Grün' };
    case 5:
    default:
      return { hex: '#FB923C', name: 'Orange' };
  }
}

export function parseDotCode(dotRaw?: string | null): {
  week: number | null;
  year: number | null;
} {
  if (!dotRaw) return { week: null, year: null };
  const digits = dotRaw.replace(/\D/g, '');
  const code = digits.length >= 4 ? digits.slice(-4) : '';
  if (code.length !== 4) return { week: null, year: null };
  const week = Number(code.slice(0, 2));
  const yy = Number(code.slice(2, 4));
  if (week < 1 || week > 53) return { week: null, year: null };
  const currentYear = new Date().getFullYear();
  let year = 2000 + yy;
  if (year > currentYear + 1) {
    year = 1900 + yy;
  }
  return { week, year };
}

export function formatGermanDuration(days: number): string {
  const abs = Math.abs(Math.round(days));
  if (abs === 0) return 'heute';
  if (abs < 30) {
    return abs === 1 ? '1 Tag' : `${abs} Tagen`;
  }
  const years = Math.floor(abs / 365);
  const remAfterYears = abs % 365;
  const months = Math.floor(remAfterYears / 30);
  const remDays = remAfterYears % 30;

  const parts: string[] = [];
  if (years > 0) {
    parts.push(years === 1 ? '1 Jahr' : `${years} Jahren`);
  }
  if (months > 0) {
    parts.push(months === 1 ? '1 Monat' : `${months} Monaten`);
  }
  if (years === 0 && remDays > 0 && months < 4) {
    parts.push(remDays === 1 ? '1 Tag' : `${remDays} Tagen`);
  }
  if (parts.length === 0) {
    return `${abs} Tagen`;
  }
  if (parts.length === 1) return parts[0];
  return `${parts[0]} und ${parts[1]}`;
}

function addMonthsIso(isoDate: string, months: number): string {
  const d = new Date(isoDate.length === 7 ? `${isoDate}-01T12:00:00Z` : `${isoDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

function daysBetween(fromDate: Date, toIso: string): number {
  const normalized = toIso.length === 7 ? `${toIso}-28T12:00:00Z` : `${toIso}T12:00:00Z`;
  const target = new Date(normalized);
  if (Number.isNaN(target.getTime())) return 0;
  return Math.round((target.getTime() - fromDate.getTime()) / MS_PER_DAY);
}

function severityRank(s: AlertSeverity): number {
  switch (s) {
    case 'urgent':
      return 3;
    case 'warning':
      return 2;
    case 'info':
      return 1;
    case 'ok':
      return 0;
  }
}

export function calculateIntervalStatus(
  vehicle: Vehicle,
  interval: ServiceIntervalConfig,
  records: MaintenanceRecord[],
  now: Date = new Date()
): IntervalStatus {
  const matching = records
    .filter((r) => r.category === interval.category)
    .sort((a, b) => b.performedAt.localeCompare(a.performedAt));
  const latest = matching[0] ?? null;

  const annualKm = Math.max(vehicle.annualMileageKm || 15000, 1000);
  const kmPerDay = annualKm / 365;

  let nextDueDate: string | null = null;
  let nextDueKm: number | null = null;

  if (latest) {
    if (latest.nextDueDate) {
      nextDueDate = latest.nextDueDate;
    } else if (interval.intervalMonths) {
      nextDueDate = addMonthsIso(latest.performedAt, interval.intervalMonths);
    }

    if (latest.nextDueKm != null) {
      nextDueKm = latest.nextDueKm;
    } else if (interval.intervalKm && latest.mileageKm != null) {
      nextDueKm = latest.mileageKm + interval.intervalKm;
    }
  } else if (vehicle.firstRegistration) {
    // Fallback: ab Erstzulassung rechnen, falls noch kein Service eingetragen
    const baseDate = vehicle.firstRegistration.length === 7
      ? `${vehicle.firstRegistration}-01`
      : vehicle.firstRegistration;
    if (interval.intervalMonths) {
      // Neueste zyklische Fälligkeit oder erste Fälligkeit
      nextDueDate = addMonthsIso(baseDate, interval.intervalMonths);
    }
    if (interval.intervalKm) {
      nextDueKm = interval.intervalKm;
    }
  }

  const daysRemaining = nextDueDate ? daysBetween(now, nextDueDate) : null;
  const kmRemaining = nextDueKm != null ? nextDueKm - vehicle.currentMileageKm : null;
  const estimatedDaysByKm = kmRemaining != null ? Math.round(kmRemaining / kmPerDay) : null;

  // Effektive Restzeit ist das frühere Kriterium (Zeit ODER Kilometer)
  let effectiveDaysRemaining: number | null = null;
  if (daysRemaining != null && estimatedDaysByKm != null) {
    effectiveDaysRemaining = Math.min(daysRemaining, estimatedDaysByKm);
  } else {
    effectiveDaysRemaining = daysRemaining ?? estimatedDaysByKm;
  }

  // Fortschritt in % (0 = gerade gemacht, 100 = fällig)
  let progressTime = 0;
  let progressKm = 0;
  if (interval.intervalMonths && daysRemaining != null) {
    const totalDays = interval.intervalMonths * 30.4375;
    progressTime = Math.round(((totalDays - daysRemaining) / totalDays) * 100);
  }
  if (interval.intervalKm && kmRemaining != null) {
    progressKm = Math.round(((interval.intervalKm - kmRemaining) / interval.intervalKm) * 100);
  }
  const progressPercent = Math.max(0, Math.min(130, Math.max(progressTime, progressKm)));

  let severity: AlertSeverity = 'ok';
  let humanCountdown = 'Noch nicht eingetragen';
  let recommendation = `Trage den letzten Termin für „${interval.label}“ ein, damit Autowerk die Fälligkeit exakt berechnen kann.`;

  if (!latest) {
    severity = 'info';
    humanCountdown = 'Kein Eintrag vorhanden';
    const intervalDesc = [
      interval.intervalMonths ? `alle ${interval.intervalMonths} Monate` : null,
      interval.intervalKm ? `alle ${interval.intervalKm.toLocaleString('de-DE')} km` : null,
    ]
      .filter(Boolean)
      .join(' oder ');
    recommendation = `Richtwert: ${intervalDesc || 'nach Herstellerangabe'}. Bitte letzten Wechsel nachtragen.`;
  } else if (effectiveDaysRemaining != null) {
    if (effectiveDaysRemaining <= 0 || (kmRemaining != null && kmRemaining <= 0)) {
      severity = 'urgent';
      if (daysRemaining != null && daysRemaining <= 0) {
        humanCountdown = `Überfällig seit ${formatGermanDuration(daysRemaining)}`;
      } else if (kmRemaining != null && kmRemaining <= 0) {
        humanCountdown = `Überfällig seit ${Math.abs(kmRemaining).toLocaleString('de-DE')} km`;
      } else {
        humanCountdown = 'Jetzt fällig';
      }
      recommendation = `Dein ${interval.label} ist überfällig (${humanCountdown}). Bitte zeitnah einen Werkstatttermin vereinbaren.`;
    } else if (effectiveDaysRemaining <= 60 || (kmRemaining != null && kmRemaining <= 2500)) {
      severity = 'warning';
      humanCountdown = `Fällig in ${formatGermanDuration(effectiveDaysRemaining)}`;
      const kmPart = kmRemaining != null ? ` bzw. in ca. ${kmRemaining.toLocaleString('de-DE')} km` : '';
      recommendation = `In ${formatGermanDuration(effectiveDaysRemaining)}${kmPart} ist dein ${interval.label} fällig.`;
    } else if (effectiveDaysRemaining <= 120 || (kmRemaining != null && kmRemaining <= 5000)) {
      severity = 'info';
      humanCountdown = `Fällig in ${formatGermanDuration(effectiveDaysRemaining)}`;
      const kmPart = kmRemaining != null ? ` (oder in ${kmRemaining.toLocaleString('de-DE')} km)` : '';
      recommendation = `${interval.label} steht in ${formatGermanDuration(effectiveDaysRemaining)}${kmPart} an.`;
    } else {
      severity = 'ok';
      humanCountdown = `Noch ${formatGermanDuration(effectiveDaysRemaining)}`;
      const kmPart = kmRemaining != null ? ` · noch ${kmRemaining.toLocaleString('de-DE')} km` : '';
      recommendation = `Alles im grünen Bereich – noch ${formatGermanDuration(effectiveDaysRemaining)}${kmPart}.`;
    }
  }

  return {
    category: interval.category,
    label: interval.label,
    intervalMonths: interval.intervalMonths,
    intervalKm: interval.intervalKm,
    source: interval.source,
    confidence: interval.confidence,
    lastPerformedAt: latest?.performedAt ?? null,
    lastMileageKm: latest?.mileageKm ?? null,
    nextDueDate,
    nextDueKm,
    daysRemaining,
    kmRemaining,
    estimatedDaysByKm,
    effectiveDaysRemaining,
    progressPercent,
    severity,
    humanCountdown,
    recommendation,
  };
}

export function calculateTuvStatus(
  vehicle: Vehicle,
  tuvRecords: TuvRecord[],
  now: Date = new Date()
): TuvStatus {
  const sorted = [...tuvRecords].sort((a, b) => b.inspectionDate.localeCompare(a.inspectionDate));
  const latest = sorted[0] ?? null;

  let nextDueStr: string | null = latest?.nextDueDate ?? null;

  // Falls noch kein TÜV-Eintrag vorhanden, aber Erstzulassung existiert:
  // Nach StVZO: erste HU nach 36 Monaten, danach alle 24 Monate
  if (!nextDueStr && vehicle.firstRegistration) {
    const regDate = new Date(
      vehicle.firstRegistration.length === 7
        ? `${vehicle.firstRegistration}-01T12:00:00Z`
        : `${vehicle.firstRegistration}T12:00:00Z`
    );
    if (!Number.isNaN(regDate.getTime())) {
      const candidate = new Date(regDate);
      candidate.setUTCMonth(candidate.getUTCMonth() + 36);
      while (candidate.getTime() < now.getTime() - 180 * MS_PER_DAY) {
        candidate.setUTCMonth(candidate.getUTCMonth() + 24);
      }
      nextDueStr = `${candidate.getUTCFullYear()}-${String(candidate.getUTCMonth() + 1).padStart(2, '0')}`;
    }
  }

  if (!nextDueStr) {
    return {
      lastInspectionDate: null,
      nextDueDate: null,
      dueMonth: null,
      dueYear: null,
      daysRemaining: null,
      severity: 'info',
      plaketteColorHex: '#64748B',
      plaketteColorName: 'Offen',
      humanCountdown: 'Nicht eingetragen',
      recommendation: 'Trage das Datum deiner letzten oder nächsten HU/AU ein, um die TÜV-Plakette und Erinnerungen zu aktivieren.',
      lastInspector: null,
      lastResult: null,
    };
  }

  const parts = nextDueStr.split('-').map(Number);
  const dueYear = parts[0] || now.getFullYear();
  const dueMonth = parts[1] || 1;
  // Letzter Tag des Fälligkeitsmonats
  const lastDayOfMonth = new Date(Date.UTC(dueYear, dueMonth, 0, 12, 0, 0));
  const nextDueDateIso = lastDayOfMonth.toISOString().slice(0, 10);
  const daysRemaining = Math.round((lastDayOfMonth.getTime() - now.getTime()) / MS_PER_DAY);
  const plakette = getStvzoPlaketteColor(dueYear);
  const monthYearLabel = `${String(dueMonth).padStart(2, '0')}/${dueYear}`;

  let severity: AlertSeverity = 'ok';
  let humanCountdown = '';
  let recommendation = '';

  if (daysRemaining < 0) {
    severity = 'urgent';
    humanCountdown = `Überfällig seit ${formatGermanDuration(daysRemaining)}`;
    recommendation = `Achtung: Dein TÜV (HU/AU) war ${monthYearLabel} fällig (überfällig seit ${formatGermanDuration(daysRemaining)})! Ab 2 Monaten Überziehung drohen Bußgeld und eine vertiefte HU (+20 %).`;
  } else if (daysRemaining <= 45) {
    severity = 'warning';
    humanCountdown = `Fällig in ${formatGermanDuration(daysRemaining)}`;
    recommendation = `Dein TÜV (HU/AU) ist ${monthYearLabel} fällig – noch ${formatGermanDuration(daysRemaining)}. Jetzt Termin bei TÜV, DEKRA, GTÜ oder KÜS buchen.`;
  } else if (daysRemaining <= 120) {
    severity = 'info';
    humanCountdown = `Fällig in ${formatGermanDuration(daysRemaining)}`;
    recommendation = `Deine nächste HU/AU steht in ${formatGermanDuration(daysRemaining)} (${monthYearLabel}) an.`;
  } else {
    severity = 'ok';
    humanCountdown = `Noch ${formatGermanDuration(daysRemaining)}`;
    recommendation = `TÜV-Plakette gültig bis ${monthYearLabel} (noch ${formatGermanDuration(daysRemaining)}).`;
  }

  return {
    lastInspectionDate: latest?.inspectionDate ?? null,
    nextDueDate: nextDueDateIso,
    dueMonth,
    dueYear,
    daysRemaining,
    severity,
    plaketteColorHex: plakette.hex,
    plaketteColorName: plakette.name,
    humanCountdown,
    recommendation,
    lastInspector: latest?.inspector ?? null,
    lastResult: latest?.result ?? null,
  };
}

export function calculateTireAnalyses(
  tireSets: TireSet[],
  now: Date = new Date()
): TireAnalysis[] {
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1; // 1..12
  // O bis O Faustregel in Deutschland: Oktober (10) bis März/Ostern (3) = Winterreifenzeit
  const isWinterSeason = currentMonth >= 10 || currentMonth <= 3;
  const isSummerSeason = currentMonth >= 5 && currentMonth <= 9;

  return tireSets.map((set) => {
    const parsedDot = parseDotCode(set.dotCode);
    const manufactureYear = set.manufactureYear ?? parsedDot.year;
    const manufactureWeek = set.manufactureWeek ?? parsedDot.week;

    let ageYears: number | null = null;
    if (manufactureYear) {
      const approxProdDate = new Date(
        Date.UTC(manufactureYear, 0, 1 + ((manufactureWeek ?? 26) - 1) * 7)
      );
      ageYears = Math.max(0, Number(((now.getTime() - approxProdDate.getTime()) / (365.25 * MS_PER_DAY)).toFixed(1)));
    }

    const depths = [
      set.treadDepthFlMm,
      set.treadDepthFrMm,
      set.treadDepthRlMm,
      set.treadDepthRrMm,
    ].filter((v): v is number => v != null && Number.isFinite(v));

    const minTreadMm = depths.length > 0 ? Math.min(...depths) : null;
    const avgTreadMm =
      depths.length > 0
        ? Number((depths.reduce((a, b) => a + b, 0) / depths.length).toFixed(1))
        : null;

    const seasonLabel =
      set.season === 'sommer'
        ? 'Sommerreifen'
        : set.season === 'winter'
        ? 'Winterreifen'
        : 'Ganzjahresreifen';

    const seasonalMismatch =
      set.isMounted &&
      ((isWinterSeason && set.season === 'sommer') ||
        (isSummerSeason && set.season === 'winter'));

    let severity: AlertSeverity = 'ok';
    const reasons: string[] = [];

    // Profiltiefe prüfen (StVZO: 1,6 mm Minimum; ADAC-Empfehlung: 3 mm Sommer, 4 mm Winter/Ganzjahr)
    const recommendedMin = set.season === 'sommer' ? 3.0 : 4.0;
    if (minTreadMm != null) {
      if (minTreadMm <= 1.8) {
        severity = 'urgent';
        reasons.push(`Profiltiefe kritisch (${minTreadMm.toFixed(1)} mm – gesetzliches Minimum 1,6 mm!). Sofort erneuern!`);
      } else if (minTreadMm < recommendedMin) {
        if (severityRank('warning') > severityRank(severity)) severity = 'warning';
        reasons.push(
          `Profiltiefe bei ${minTreadMm.toFixed(1)} mm (ADAC empfiehlt mindestens ${recommendedMin.toFixed(1)} mm für ${seasonLabel}).`
        );
      }
    }

    // Reifenalter prüfen (ADAC / TÜV: ab 6 Jahren prüfen, ab 8 Jahren ersetzen, ab 10 Jahren kritisch)
    if (ageYears != null && manufactureYear) {
      const roundedAge = Math.floor(ageYears);
      if (ageYears >= 10) {
        severity = 'urgent';
        reasons.push(
          `Die ${seasonLabel} sind von ${manufactureYear} (${roundedAge} Jahre alt). Ab 10 Jahren ist der Gummi stark ausgehärtet – unbedingt zeitnah erneuern!`
        );
      } else if (ageYears >= 8) {
        if (severityRank('warning') > severityRank(severity)) severity = 'warning';
        reasons.push(
          `Die ${seasonLabel} sind von ${manufactureYear} (ca. ${roundedAge} Jahre alt) – ADAC & TÜV empfehlen einen Austausch nach spätestens 8 Jahren. Du solltest sie bald erneuern.`
        );
      } else if (ageYears >= 6) {
        if (severityRank('info') > severityRank(severity)) severity = 'info';
        reasons.push(
          `Die ${seasonLabel} sind von ${manufactureYear} (${roundedAge} Jahre alt). Gummi regelmäßig auf feine Risse prüfen.`
        );
      }
    }

    if (seasonalMismatch) {
      if (severityRank('warning') > severityRank(severity)) severity = 'warning';
      reasons.push(
        isWinterSeason
          ? 'Hinweis (O bis O): Es sind aktuell Sommerreifen montiert – bei winterlichen Straßenverhältnissen gilt Winterreifenpflicht!'
          : 'Hinweis (O bis O): Es sind aktuell Winterreifen montiert – im Sommer verlängern sie den Bremsweg und verschleißen schneller.'
      );
    }

    let headline = `${seasonLabel} in gutem Zustand`;
    if (severity === 'urgent') headline = `${seasonLabel} dringend erneuern`;
    else if (severity === 'warning') headline = `${seasonLabel} bald erneuern / wechseln`;
    else if (severity === 'info') headline = `${seasonLabel} im Blick behalten`;

    const recommendation =
      reasons.length > 0
        ? reasons.join(' ')
        : manufactureYear
        ? `Herstellungsjahr ${manufactureYear} (${ageYears?.toFixed(0) ?? currentYear - manufactureYear} Jahre alt)${minTreadMm != null ? ` · min. ${minTreadMm.toFixed(1)} mm Profil` : ''} – alles im grünen Bereich.`
        : 'Trage die 4-stellige DOT-Nummer (z. B. 3421) ein, um das genaue Reifenalter automatisch überwachen zu lassen.';

    return {
      tireSetId: set.id,
      season: set.season,
      brand: set.brand,
      model: set.model,
      size: set.size,
      isMounted: set.isMounted,
      dotCode: set.dotCode,
      manufactureYear,
      manufactureWeek,
      ageYears,
      minTreadMm,
      avgTreadMm,
      severity,
      headline,
      recommendation,
      seasonalMismatch,
    };
  });
}

export function calculateBrakesStatus(
  vehicle: Vehicle,
  records: MaintenanceRecord[],
  intervals: IntervalStatus[]
): {
  front: BrakeAxisStatus;
  rear: BrakeAxisStatus;
  fluidStatus: IntervalStatus | null;
} {
  const buildAxis = (
    axis: 'front' | 'rear',
    label: string,
    padsCat: MaintenanceCategory,
    discsCat: MaintenanceCategory,
    padsLife: number,
    discsLife: number
  ): BrakeAxisStatus => {
    const latestPads = records
      .filter((r) => r.category === padsCat)
      .sort((a, b) => b.performedAt.localeCompare(a.performedAt))[0];
    const latestDiscs = records
      .filter((r) => r.category === discsCat)
      .sort((a, b) => b.performedAt.localeCompare(a.performedAt))[0];

    const padsKmSince =
      latestPads?.mileageKm != null ? Math.max(0, vehicle.currentMileageKm - latestPads.mileageKm) : null;
    const discsKmSince =
      latestDiscs?.mileageKm != null ? Math.max(0, vehicle.currentMileageKm - latestDiscs.mileageKm) : null;

    const padsRemainingKm = padsKmSince != null ? padsLife - padsKmSince : null;
    const discsRemainingKm = discsKmSince != null ? discsLife - discsKmSince : null;

    const padsWearPercent =
      padsKmSince != null ? Math.min(120, Math.round((padsKmSince / padsLife) * 100)) : 0;
    const discsWearPercent =
      discsKmSince != null ? Math.min(120, Math.round((discsKmSince / discsLife) * 100)) : 0;

    const wearSeverity = (pct: number, hasData: boolean): AlertSeverity => {
      if (!hasData) return 'info';
      if (pct >= 100) return 'urgent';
      if (pct >= 80) return 'warning';
      if (pct >= 65) return 'info';
      return 'ok';
    };

    return {
      axis,
      label,
      padsLastDate: latestPads?.performedAt ?? null,
      padsLastKm: latestPads?.mileageKm ?? null,
      padsKmSince,
      padsEstimatedLifeKm: padsLife,
      padsRemainingKm,
      padsWearPercent,
      padsSeverity: wearSeverity(padsWearPercent, padsKmSince != null),
      discsLastDate: latestDiscs?.performedAt ?? null,
      discsLastKm: latestDiscs?.mileageKm ?? null,
      discsKmSince,
      discsEstimatedLifeKm: discsLife,
      discsRemainingKm,
      discsWearPercent,
      discsSeverity: wearSeverity(discsWearPercent, discsKmSince != null),
    };
  };

  // Elektrofahrzeuge & Hybride verschleißen Beläge langsamer durch Rekuperation
  const regenFactor =
    vehicle.fuelType === 'elektro' ? 1.4 : vehicle.fuelType.includes('hybrid') ? 1.2 : 1.0;

  const front = buildAxis(
    'front',
    'Vorderachse (VA)',
    'brakes_front_pads',
    'brakes_front_discs',
    Math.round(50000 * regenFactor),
    Math.round(100000 * regenFactor)
  );
  const rear = buildAxis(
    'rear',
    'Hinterachse (HA)',
    'brakes_rear_pads',
    'brakes_rear_discs',
    Math.round(65000 * regenFactor),
    Math.round(120000 * regenFactor)
  );
  const fluidStatus = intervals.find((i) => i.category === 'brake_fluid') ?? null;

  return { front, rear, fluidStatus };
}

export function calculateInsuranceStatus(
  vehicle: Vehicle,
  insurance: VehicleInsurance | null,
  now: Date = new Date()
): InsuranceStatus {
  if (!insurance) {
    return {
      hasInsurance: false,
      providerName: null,
      policyNumber: null,
      coverageType: null,
      monthlyCostEur: null,
      annualCostEur: null,
      agreedAnnualKm: null,
      kmDrivenInPeriod: null,
      kmRemainingInPeriod: null,
      kmUsagePercent: null,
      projectedAnnualKm: null,
      kmSeverity: 'info',
      cancellationDeadlineDate: null,
      daysUntilCancellationDeadline: null,
      headline: 'Noch keine Versicherung eingetragen',
      recommendation:
        'Hinterlege deine Kfz-Versicherung, Beitrag, Deckung, Schadenhotline und Kilometer-Kontingent, damit du sie auch unterwegs in der Handy-App sofort griffbereit hast.',
    };
  }

  let annualCostEur: number | null = null;
  let monthlyCostEur: number | null = null;
  if (insurance.premiumAmountEur != null) {
    const multiplier =
      insurance.paymentInterval === 'monatlich'
        ? 12
        : insurance.paymentInterval === 'vierteljaehrlich'
        ? 4
        : insurance.paymentInterval === 'halbjaehrlich'
        ? 2
        : 1;
    annualCostEur = Number((insurance.premiumAmountEur * multiplier).toFixed(2));
    monthlyCostEur = Number((annualCostEur / 12).toFixed(2));
  }

  let kmDrivenInPeriod: number | null = null;
  let kmRemainingInPeriod: number | null = null;
  let kmUsagePercent: number | null = null;
  let projectedAnnualKm: number | null = null;
  let kmSeverity: AlertSeverity = 'ok';

  if (insurance.agreedAnnualKm != null && insurance.agreedAnnualKm > 0) {
    if (insurance.kmPeriodStartMileage != null) {
      kmDrivenInPeriod = Math.max(0, vehicle.currentMileageKm - insurance.kmPeriodStartMileage);
      kmRemainingInPeriod = insurance.agreedAnnualKm - kmDrivenInPeriod;
      kmUsagePercent = Math.round((kmDrivenInPeriod / insurance.agreedAnnualKm) * 100);

      if (insurance.kmPeriodStartDate) {
        const elapsedDays = Math.max(1, -daysBetween(now, insurance.kmPeriodStartDate));
        if (elapsedDays >= 14) {
          projectedAnnualKm = Math.round((kmDrivenInPeriod / elapsedDays) * 365);
        }
      }

      if (kmRemainingInPeriod < 0) {
        kmSeverity = 'urgent';
      } else if (
        kmUsagePercent >= 85 ||
        (projectedAnnualKm != null && projectedAnnualKm > insurance.agreedAnnualKm * 1.08)
      ) {
        kmSeverity = 'warning';
      } else {
        kmSeverity = 'ok';
      }
    } else {
      kmSeverity = 'info';
    }
  }

  let cancellationDeadlineDate: string | null = null;
  let daysUntilCancellationDeadline: number | null = null;
  if (insurance.contractRenewalDate) {
    const renewal = new Date(`${insurance.contractRenewalDate}T12:00:00Z`);
    if (!Number.isNaN(renewal.getTime())) {
      const noticeDays = insurance.cancellationNoticeDays ?? 30;
      const deadline = new Date(renewal.getTime() - noticeDays * MS_PER_DAY);
      cancellationDeadlineDate = deadline.toISOString().slice(0, 10);
      daysUntilCancellationDeadline = Math.round((deadline.getTime() - now.getTime()) / MS_PER_DAY);
    }
  }

  const covLabel =
    insurance.coverageType === 'vollkasko'
      ? 'Vollkasko (inkl. Teilkasko)'
      : insurance.coverageType === 'teilkasko'
      ? 'Teilkasko'
      : 'Haftpflicht';

  let headline = `${insurance.providerName} · ${covLabel}`;
  const recParts: string[] = [];

  if (kmRemainingInPeriod != null && insurance.agreedAnnualKm != null) {
    if (kmRemainingInPeriod < 0) {
      headline = `Kilometer-Kontingent überschritten (+${Math.abs(kmRemainingInPeriod).toLocaleString('de-DE')} km)`;
      recParts.push(
        `Du hast dein vereinbartes Kontingent von ${insurance.agreedAnnualKm.toLocaleString('de-DE')} km/Jahr bereits um ${Math.abs(kmRemainingInPeriod).toLocaleString('de-DE')} km überschritten – bitte der Versicherung melden, um Nachzahlungen oder Vertragsstrafen zu vermeiden.`
      );
    } else {
      recParts.push(
        `Noch ${kmRemainingInPeriod.toLocaleString('de-DE')} km von ${insurance.agreedAnnualKm.toLocaleString('de-DE')} km im aktuellen Versicherungsjahr frei (${kmUsagePercent ?? 0} % genutzt).`
      );
      if (projectedAnnualKm != null && projectedAnnualKm > insurance.agreedAnnualKm * 1.08) {
        recParts.push(
          `Bei aktuellem Tempo landest du bei ca. ${projectedAnnualKm.toLocaleString('de-DE')} km/Jahr.`
        );
      }
    }
  } else if (insurance.agreedAnnualKm != null) {
    recParts.push(
      `Jahreskontingent: ${insurance.agreedAnnualKm.toLocaleString('de-DE')} km. Trage den Start-Kilometerstand des Versicherungsjahres ein, um die exakten Rest-Kilometer live zu sehen.`
    );
  }

  if (
    daysUntilCancellationDeadline != null &&
    daysUntilCancellationDeadline >= 0 &&
    daysUntilCancellationDeadline <= 35
  ) {
    recParts.push(
      `Kündigungsfrist endet in ${formatGermanDuration(daysUntilCancellationDeadline)} (${cancellationDeadlineDate}). Jetzt Tarife vergleichen!`
    );
  }

  if (recParts.length === 0) {
    recParts.push(
      monthlyCostEur != null
        ? `Beitrag entspricht ca. ${monthlyCostEur.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })}/Monat (${annualCostEur?.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })}/Jahr).`
        : 'Police aktiv und bereit für den Schnellzugriff in der Handy-App.'
    );
  }

  return {
    hasInsurance: true,
    providerName: insurance.providerName,
    policyNumber: insurance.policyNumber,
    coverageType: insurance.coverageType,
    monthlyCostEur,
    annualCostEur,
    agreedAnnualKm: insurance.agreedAnnualKm,
    kmDrivenInPeriod,
    kmRemainingInPeriod,
    kmUsagePercent,
    projectedAnnualKm,
    kmSeverity,
    cancellationDeadlineDate,
    daysUntilCancellationDeadline,
    headline,
    recommendation: recParts.join(' '),
  };
}

export function buildVehicleOverview(
  vehicleId: string,
  db: DatabaseSync = getDb(),
  now: Date = new Date()
): VehicleOverview | null {
  const vRow = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(vehicleId) as
    | Record<string, unknown>
    | undefined;
  if (!vRow) return null;

  const vehicle = mapVehicleRow(vRow);
  const records = (
    db
      .prepare('SELECT * FROM maintenance_records WHERE vehicle_id = ? ORDER BY performed_at DESC')
      .all(vehicleId) as Array<Record<string, unknown>>
  ).map(mapMaintenanceRow);

  const tireSets = (
    db
      .prepare('SELECT * FROM tire_sets WHERE vehicle_id = ? ORDER BY is_mounted DESC, updated_at DESC')
      .all(vehicleId) as Array<Record<string, unknown>>
  ).map(mapTireSetRow);

  const tuvRecords = (
    db
      .prepare('SELECT * FROM tuv_records WHERE vehicle_id = ? ORDER BY inspection_date DESC')
      .all(vehicleId) as Array<Record<string, unknown>>
  ).map(mapTuvRow);

  const intervalConfigs = (
    db
      .prepare('SELECT * FROM service_intervals WHERE vehicle_id = ? ORDER BY category ASC')
      .all(vehicleId) as Array<Record<string, unknown>>
  ).map(mapIntervalRow);

  const latestResearchRow = db
    .prepare('SELECT * FROM research_jobs WHERE vehicle_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(vehicleId) as Record<string, unknown> | undefined;
  const latestResearch: ResearchJob | null = latestResearchRow
    ? mapResearchJobRow(latestResearchRow)
    : null;

  const insuranceRow = db
    .prepare('SELECT * FROM vehicle_insurance WHERE vehicle_id = ?')
    .get(vehicleId) as Record<string, unknown> | undefined;
  const insurance: VehicleInsurance | null = insuranceRow ? mapInsuranceRow(insuranceRow) : null;
  const insuranceStatus = calculateInsuranceStatus(vehicle, insurance, now);

  const intervals = intervalConfigs.map((cfg) =>
    calculateIntervalStatus(vehicle, cfg, records, now)
  );
  const tuvStatus = calculateTuvStatus(vehicle, tuvRecords, now);
  const tireAnalyses = calculateTireAnalyses(tireSets, now);
  const brakes = calculateBrakesStatus(vehicle, records, intervals);

  // Proaktive Smart Alerts sammeln
  const alerts: SmartAlert[] = [];

  // 1) TÜV Alert
  if (tuvStatus.severity !== 'ok') {
    alerts.push({
      id: `tuv-${vehicle.id}`,
      vehicleId: vehicle.id,
      area: 'tuv',
      severity: tuvStatus.severity,
      title:
        tuvStatus.dueMonth && tuvStatus.dueYear
          ? `TÜV / HU fällig (${String(tuvStatus.dueMonth).padStart(2, '0')}/${tuvStatus.dueYear})`
          : 'TÜV / HU Daten fehlen',
      message: tuvStatus.recommendation,
      dueInfo: tuvStatus.humanCountdown,
      actionLabel: 'TÜV öffnen',
      actionTab: 'tuv',
    });
  }

  // 2) Service-Intervalle Alerts (Ölservice, Inspektion, Bremsflüssigkeit, Zahnriemen, etc.)
  for (const iv of intervals) {
    if (iv.severity === 'urgent' || iv.severity === 'warning' || (iv.category === 'oil_service' && iv.severity === 'info')) {
      const area: SmartAlert['area'] =
        iv.category === 'oil_service'
          ? 'oil'
          : iv.category === 'inspection'
          ? 'inspection'
          : iv.category === 'brake_fluid'
          ? 'brakes'
          : iv.category === 'timing_belt'
          ? 'timing'
          : 'general';
      alerts.push({
        id: `iv-${iv.category}-${vehicle.id}`,
        vehicleId: vehicle.id,
        area,
        severity: iv.severity,
        title: `${iv.label}: ${iv.humanCountdown}`,
        message: iv.recommendation,
        dueInfo: iv.nextDueKm != null && iv.kmRemaining != null
          ? iv.kmRemaining > 0
            ? `noch ca. ${iv.kmRemaining.toLocaleString('de-DE')} km`
            : `${Math.abs(iv.kmRemaining).toLocaleString('de-DE')} km überfällig`
          : undefined,
        actionLabel: area === 'brakes' ? 'Bremsen prüfen' : 'Service öffnen',
        actionTab: area === 'brakes' ? 'brakes' : 'service',
      });
    }
  }

  // 3) Bremsen Beläge/Scheiben Alerts
  for (const axis of [brakes.front, brakes.rear]) {
    if (axis.padsSeverity === 'urgent' || axis.padsSeverity === 'warning') {
      alerts.push({
        id: `brakes-pads-${axis.axis}-${vehicle.id}`,
        vehicleId: vehicle.id,
        area: 'brakes',
        severity: axis.padsSeverity,
        title: `Bremsbeläge ${axis.label} prüfen`,
        message:
          axis.padsRemainingKm != null && axis.padsRemainingKm <= 0
            ? `Seit dem letzten Belagwechsel (${axis.padsLastKm?.toLocaleString('de-DE')} km) wurden bereits ${axis.padsKmSince?.toLocaleString('de-DE')} km gefahren. Verschleißgrenze wahrscheinlich erreicht – bitte prüfen lassen!`
            : `Die Bremsbeläge an der ${axis.label} haben ca. ${axis.padsWearPercent} % ihrer typischen Laufleistung erreicht (noch ca. ${axis.padsRemainingKm?.toLocaleString('de-DE')} km). Beim nächsten Check mitprüfen lassen.`,
        dueInfo: `${axis.padsWearPercent} % geschätzter Verschleiß`,
        actionLabel: 'Bremsen öffnen',
        actionTab: 'brakes',
      });
    }
    if (axis.discsSeverity === 'urgent' || axis.discsSeverity === 'warning') {
      alerts.push({
        id: `brakes-discs-${axis.axis}-${vehicle.id}`,
        vehicleId: vehicle.id,
        area: 'brakes',
        severity: axis.discsSeverity,
        title: `Bremsscheiben ${axis.label} prüfen`,
        message: `Die Bremsscheiben an der ${axis.label} sind seit ${axis.discsKmSince?.toLocaleString('de-DE')} km verbaut (ca. ${axis.discsWearPercent} % der Richtlaufleistung). Stärke prüfen lassen.`,
        dueInfo: `${axis.discsWearPercent} % geschätzter Verschleiß`,
        actionLabel: 'Bremsen öffnen',
        actionTab: 'brakes',
      });
    }
  }

  // 4) Reifen Alerts
  for (const t of tireAnalyses) {
    if (t.severity !== 'ok') {
      alerts.push({
        id: `tire-${t.tireSetId}`,
        vehicleId: vehicle.id,
        area: 'tires',
        severity: t.severity,
        title: `${t.headline} (${t.brand}${t.manufactureYear ? ` · ${t.manufactureYear}` : ''})`,
        message: t.recommendation,
        dueInfo: t.ageYears != null ? `${Math.floor(t.ageYears)} Jahre alt` : undefined,
        actionLabel: 'Reifen ansehen',
        actionTab: 'tires',
      });
    }
  }

  // 5) Rückruf-Hinweis aus Online-Recherche
  if (latestResearch?.findings?.recalls && latestResearch.findings.recalls.length > 0) {
    alerts.push({
      id: `recalls-${vehicle.id}`,
      vehicleId: vehicle.id,
      area: 'recalls',
      severity: 'info',
      title: `${latestResearch.findings.recalls.length} bekannte Rückruf-Meldung(en) gefunden`,
      message: `Bei der Online-Recherche wurden ${latestResearch.findings.recalls.length} Rückruf-Einträge für ${vehicle.make} ${vehicle.model} gefunden. Prüfe anhand deiner FIN beim KBA oder Hersteller, ob dein Fahrzeug betroffen ist.`,
      actionLabel: 'Recherche öffnen',
      actionTab: 'research',
    });
  }

  // 6) Versicherung: Kilometer-Kontingent & Kündigungsfrist
  if (insuranceStatus.hasInsurance) {
    if (insuranceStatus.kmSeverity === 'urgent' || insuranceStatus.kmSeverity === 'warning') {
      alerts.push({
        id: `insurance-km-${vehicle.id}`,
        vehicleId: vehicle.id,
        area: 'insurance',
        severity: insuranceStatus.kmSeverity,
        title:
          insuranceStatus.kmRemainingInPeriod != null && insuranceStatus.kmRemainingInPeriod < 0
            ? `Versicherungs-Kilometer überschritten`
            : `Versicherungs-Kontingent fast erreicht`,
        message: insuranceStatus.recommendation,
        dueInfo:
          insuranceStatus.kmRemainingInPeriod != null
            ? insuranceStatus.kmRemainingInPeriod >= 0
              ? `noch ${insuranceStatus.kmRemainingInPeriod.toLocaleString('de-DE')} km frei`
              : `+${Math.abs(insuranceStatus.kmRemainingInPeriod).toLocaleString('de-DE')} km drüber`
            : undefined,
        actionLabel: 'Versicherung öffnen',
        actionTab: 'insurance',
      });
    } else if (
      insuranceStatus.daysUntilCancellationDeadline != null &&
      insuranceStatus.daysUntilCancellationDeadline >= 0 &&
      insuranceStatus.daysUntilCancellationDeadline <= 35
    ) {
      alerts.push({
        id: `insurance-cancel-${vehicle.id}`,
        vehicleId: vehicle.id,
        area: 'insurance',
        severity: 'info',
        title: `Versicherungs-Kündigungsfrist in ${formatGermanDuration(insuranceStatus.daysUntilCancellationDeadline)}`,
        message: `Stichtag bei ${insuranceStatus.providerName} ist der ${insuranceStatus.cancellationDeadlineDate}. Falls du wechseln möchtest, jetzt Tarife vergleichen.`,
        actionLabel: 'Versicherung öffnen',
        actionTab: 'insurance',
      });
    }
  }

  // Nach Dringlichkeit sortieren
  alerts.sort((a, b) => severityRank(b.severity) - severityRank(a.severity));

  // Health Score berechnen (100 - Abzüge)
  let score = 100;
  for (const al of alerts) {
    if (al.severity === 'urgent') score -= 24;
    else if (al.severity === 'warning') score -= 11;
    else if (al.severity === 'info') score -= 3;
  }
  const healthScore = Math.max(15, Math.min(100, score));

  const overallSeverity: AlertSeverity =
    alerts.some((a) => a.severity === 'urgent')
      ? 'urgent'
      : alerts.some((a) => a.severity === 'warning')
      ? 'warning'
      : alerts.some((a) => a.severity === 'info')
      ? 'info'
      : 'ok';

  // Natürliche deutsche Assistenten-Zusammenfassung („Hey, in X Monaten ist dein Service fällig...“)
  const assistantSummary = buildAssistantSummary(vehicle, alerts, intervals, tuvStatus, tireAnalyses);

  const totalMaintenanceCostEur = Number(
    (
      records.reduce((acc, r) => acc + (r.costEur ?? 0), 0) +
      tuvRecords.reduce((acc, t) => acc + (t.costEur ?? 0), 0)
    ).toFixed(2)
  );

  return {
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
    recordsCount: records.length + tuvRecords.length,
  };
}

function buildAssistantSummary(
  vehicle: Vehicle,
  alerts: SmartAlert[],
  intervals: IntervalStatus[],
  tuv: TuvStatus,
  tires: TireAnalysis[]
): string {
  const carName = vehicle.nickname || `${vehicle.make} ${vehicle.model}`;
  const sentences: string[] = [];

  const urgentCount = alerts.filter((a) => a.severity === 'urgent').length;
  const warningCount = alerts.filter((a) => a.severity === 'warning').length;

  if (urgentCount === 0 && warningCount === 0) {
    sentences.push(`Hey! Bei deinem ${carName} ist aktuell alles im grünen Bereich.`);
  } else if (urgentCount > 0) {
    sentences.push(
      `Hey! Für deinen ${carName} gibt es ${urgentCount === 1 ? 'eine dringende Fälligkeit' : `${urgentCount} dringende Punkte`}, um die du dich zeitnah kümmern solltest:`
    );
  } else {
    sentences.push(
      `Hey! Dein ${carName} läuft rund, aber ${warningCount === 1 ? 'ein Termin steht bald an' : `${warningCount} Punkte stehen demnächst an`}:`
    );
  }

  const oil = intervals.find((i) => i.category === 'oil_service');
  if (oil && oil.effectiveDaysRemaining != null) {
    if (oil.effectiveDaysRemaining <= 0) {
      sentences.push(`Dein Ölservice ist überfällig (${oil.humanCountdown}).`);
    } else if (oil.effectiveDaysRemaining <= 150) {
      const kmBit =
        oil.kmRemaining != null && oil.kmRemaining > 0
          ? ` oder ca. ${oil.kmRemaining.toLocaleString('de-DE')} km`
          : '';
      sentences.push(`Dein Ölservice ist in ${formatGermanDuration(oil.effectiveDaysRemaining)}${kmBit} fällig.`);
    }
  }

  if (tuv.daysRemaining != null) {
    if (tuv.daysRemaining < 0) {
      sentences.push(`Der TÜV (HU/AU) ist seit ${formatGermanDuration(tuv.daysRemaining)} abgelaufen!`);
    } else if (tuv.daysRemaining <= 180) {
      sentences.push(
        `TÜV (HU/AU) ist in ${formatGermanDuration(tuv.daysRemaining)} fällig (${String(tuv.dueMonth).padStart(2, '0')}/${tuv.dueYear}).`
      );
    }
  }

  const oldTire = tires.find((t) => t.ageYears != null && t.ageYears >= 8);
  if (oldTire && oldTire.manufactureYear) {
    const label =
      oldTire.season === 'sommer'
        ? 'Sommerreifen'
        : oldTire.season === 'winter'
        ? 'Winterreifen'
        : 'Ganzjahresreifen';
    sentences.push(
      `Deine ${label} (${oldTire.brand}) sind von ${oldTire.manufactureYear} (${Math.floor(oldTire.ageYears!)} Jahre alt) – die solltest du bald erneuern.`
    );
  }

  const brakeFluid = intervals.find((i) => i.category === 'brake_fluid');
  if (brakeFluid && brakeFluid.severity === 'urgent') {
    sentences.push(`Die Bremsflüssigkeit ist überfällig (${brakeFluid.humanCountdown}).`);
  }

  return sentences.join(' ');
}
