import type { FuelType, MaintenanceCategory } from '../../shared/types.js';

export interface ManufacturerBaselineSpec {
  brandKeys: string[];
  oilIntervalKm: number;
  oilIntervalMonths: number;
  oilSpecBenzin: string;
  oilSpecDiesel: string;
  oilViscosity: string;
  oilCapacityHint: string;
  inspectionIntervalKm: number;
  inspectionIntervalMonths: number;
  brakeFluidIntervalMonths: number;
  timingSystemHint: string;
  timingIntervalKm: number | null;
  timingIntervalMonths: number | null;
  sparkPlugsIntervalKm: number;
  sparkPlugsIntervalMonths: number;
  airFilterIntervalKm: number;
  airFilterIntervalMonths: number;
  cabinFilterIntervalKm: number;
  cabinFilterIntervalMonths: number;
  acServiceIntervalMonths: number;
  notes: string;
}

export const MANUFACTURER_SPECS: ManufacturerBaselineSpec[] = [
  {
    brandKeys: ['volkswagen', 'vw', 'audi', 'skoda', 'škoda', 'seat', 'cupra'],
    oilIntervalKm: 30000,
    oilIntervalMonths: 24,
    oilSpecBenzin: 'VW 504 00 / 508 00 (LongLife III / IV)',
    oilSpecDiesel: 'VW 507 00 (LongLife III, Low-SAPS für DPF)',
    oilViscosity: '5W-30 oder 0W-30 (neuere Motoren 0W-20 nach VW 508 00)',
    oilCapacityHint: 'ca. 4,0 – 5,5 Liter (je nach Hubraum)',
    inspectionIntervalKm: 30000,
    inspectionIntervalMonths: 24,
    brakeFluidIntervalMonths: 24,
    timingSystemHint: 'Zahnriemen (viele TDI/EA288 & neuere TSI EA211: ca. 180.000–210.000 km; ältere TSI oft Steuerkette)',
    timingIntervalKm: 210000,
    timingIntervalMonths: 120,
    sparkPlugsIntervalKm: 60000,
    sparkPlugsIntervalMonths: 48,
    airFilterIntervalKm: 60000,
    airFilterIntervalMonths: 48,
    cabinFilterIntervalKm: 30000,
    cabinFilterIntervalMonths: 24,
    acServiceIntervalMonths: 24,
    notes: 'VAG LongLife-Service (QI6): flexibel bis max. 30.000 km oder 24 Monate. Bei viel Kurzstrecke empfiehlt sich Festintervall (15.000 km / 12 Monate). Bremsflüssigkeit erstmals nach 3 Jahren, danach alle 2 Jahre.',
  },
  {
    brandKeys: ['bmw', 'mini'],
    oilIntervalKm: 30000,
    oilIntervalMonths: 24,
    oilSpecBenzin: 'BMW Longlife-04 / Longlife-17 FE+',
    oilSpecDiesel: 'BMW Longlife-04 (Low-SAPS)',
    oilViscosity: '5W-30 oder 0W-30 / 0W-20',
    oilCapacityHint: 'ca. 4,5 – 6,5 Liter (4- bis 6-Zylinder)',
    inspectionIntervalKm: 30000,
    inspectionIntervalMonths: 24,
    brakeFluidIntervalMonths: 24,
    timingSystemHint: 'Steuerkette (wartungsarm, aber ab ca. 150.000 km auf Rasseln beim Kaltstart achten)',
    timingIntervalKm: null,
    timingIntervalMonths: null,
    sparkPlugsIntervalKm: 60000,
    sparkPlugsIntervalMonths: 48,
    airFilterIntervalKm: 60000,
    airFilterIntervalMonths: 48,
    cabinFilterIntervalKm: 30000,
    cabinFilterIntervalMonths: 24,
    acServiceIntervalMonths: 24,
    notes: 'BMW Condition Based Service (CBS): dynamische Anzeige bis ca. 25.000–30.000 km oder 24 Monate. Bremsflüssigkeit erstmals nach 3 Jahren, dann alle 2 Jahre.',
  },
  {
    brandKeys: ['mercedes', 'mercedes-benz', 'smart'],
    oilIntervalKm: 25000,
    oilIntervalMonths: 12,
    oilSpecBenzin: 'MB 229.5 / 229.52 / 229.71',
    oilSpecDiesel: 'MB 229.52 (Low-SAPS)',
    oilViscosity: '5W-30 oder 0W-30',
    oilCapacityHint: 'ca. 5,5 – 7,0 Liter',
    inspectionIntervalKm: 25000,
    inspectionIntervalMonths: 12,
    brakeFluidIntervalMonths: 24,
    timingSystemHint: 'Steuerkette (bei vielen Benzin-/Diesel-Baureihen verbaut; Laufleistung regelmäßig akustisch prüfen)',
    timingIntervalKm: null,
    timingIntervalMonths: null,
    sparkPlugsIntervalKm: 60000,
    sparkPlugsIntervalMonths: 48,
    airFilterIntervalKm: 60000,
    airFilterIntervalMonths: 48,
    cabinFilterIntervalKm: 25000,
    cabinFilterIntervalMonths: 12,
    acServiceIntervalMonths: 24,
    notes: 'Mercedes ASSYST PLUS: Service A und B im jährlichen Wechsel bzw. alle 25.000 km.',
  },
  {
    brandKeys: ['opel', 'vauxhall'],
    oilIntervalKm: 25000,
    oilIntervalMonths: 12,
    oilSpecBenzin: 'Opel OV 040 1547 / Dexos1 Gen2 oder PSA B71 2312',
    oilSpecDiesel: 'Opel OV 040 1547 / Dexos2',
    oilViscosity: '5W-30 oder 0W-20',
    oilCapacityHint: 'ca. 3,5 – 5,0 Liter',
    inspectionIntervalKm: 25000,
    inspectionIntervalMonths: 12,
    brakeFluidIntervalMonths: 24,
    timingSystemHint: 'Je nach Motor Zahnriemen (bei 1.2 PureTech im Ölbad strikt Intervall & Ölfreigabe beachten! ca. 100.000 km / 6 Jahre) oder Steuerkette',
    timingIntervalKm: 120000,
    timingIntervalMonths: 72,
    sparkPlugsIntervalKm: 60000,
    sparkPlugsIntervalMonths: 48,
    airFilterIntervalKm: 60000,
    airFilterIntervalMonths: 48,
    cabinFilterIntervalKm: 30000,
    cabinFilterIntervalMonths: 24,
    acServiceIntervalMonths: 24,
    notes: 'Jährliche Inspektion bzw. nach Restöllebensdauer-Anzeige (max. 12 Monate / 20.000–30.000 km).',
  },
  {
    brandKeys: ['ford'],
    oilIntervalKm: 20000,
    oilIntervalMonths: 12,
    oilSpecBenzin: 'Ford WSS-M2C948-B (5W-20, besonders wichtig für EcoBoost!)',
    oilSpecDiesel: 'Ford WSS-M2C950-A (0W-30)',
    oilViscosity: '5W-20 (EcoBoost) oder 0W-30 (TDCi/EcoBlue)',
    oilCapacityHint: 'ca. 4,0 – 5,5 Liter',
    inspectionIntervalKm: 20000,
    inspectionIntervalMonths: 12,
    brakeFluidIntervalMonths: 24,
    timingSystemHint: 'Zahnriemen (ältere EcoBoost teils im Ölbad: unbedingt exakte Ford-Ölnorm und Wechselintervall einhalten, ca. 160.000–200.000 km / 10 Jahre)',
    timingIntervalKm: 180000,
    timingIntervalMonths: 120,
    sparkPlugsIntervalKm: 60000,
    sparkPlugsIntervalMonths: 48,
    airFilterIntervalKm: 60000,
    airFilterIntervalMonths: 48,
    cabinFilterIntervalKm: 30000,
    cabinFilterIntervalMonths: 24,
    acServiceIntervalMonths: 24,
    notes: 'Neuere Ford-Modelle teils bis 30.000 km / 24 Monate, bei EcoBoost-Motoren empfiehlt sich strikter jährlicher Ölwechsel mit Original-Spezifikation.',
  },
  {
    brandKeys: ['toyota', 'lexus'],
    oilIntervalKm: 15000,
    oilIntervalMonths: 12,
    oilSpecBenzin: 'API SP / ILSAC GF-6A (Toyota 0W-16 / 0W-20)',
    oilSpecDiesel: 'ACEA C2 / C3 (5W-30)',
    oilViscosity: '0W-20 oder 0W-16 (Hybrid)',
    oilCapacityHint: 'ca. 4,0 – 4,5 Liter',
    inspectionIntervalKm: 15000,
    inspectionIntervalMonths: 12,
    brakeFluidIntervalMonths: 24,
    timingSystemHint: 'Steuerkette (wartungsfrei bei regulärem Ölwechsel)',
    timingIntervalKm: null,
    timingIntervalMonths: null,
    sparkPlugsIntervalKm: 90000,
    sparkPlugsIntervalMonths: 72,
    airFilterIntervalKm: 60000,
    airFilterIntervalMonths: 48,
    cabinFilterIntervalKm: 15000,
    cabinFilterIntervalMonths: 12,
    acServiceIntervalMonths: 24,
    notes: 'Toyota Relax-Garantie setzt jährliche Inspektion (15.000 km / 12 Monate) voraus. Bei Hybriden zusätzlich Hybrid-System-Check.',
  },
  {
    brandKeys: ['hyundai', 'kia'],
    oilIntervalKm: 15000,
    oilIntervalMonths: 12,
    oilSpecBenzin: 'ACEA C2/C3 oder API SP (0W-20 / 5W-30)',
    oilSpecDiesel: 'ACEA C2/C3 (5W-30)',
    oilViscosity: '5W-30 oder 0W-20',
    oilCapacityHint: 'ca. 3,8 – 5,2 Liter',
    inspectionIntervalKm: 15000,
    inspectionIntervalMonths: 12,
    brakeFluidIntervalMonths: 24,
    timingSystemHint: 'Meist Steuerkette (bei älteren Dieselmotoren teils Zahnriemen)',
    timingIntervalKm: null,
    timingIntervalMonths: null,
    sparkPlugsIntervalKm: 60000,
    sparkPlugsIntervalMonths: 48,
    airFilterIntervalKm: 45000,
    airFilterIntervalMonths: 36,
    cabinFilterIntervalKm: 15000,
    cabinFilterIntervalMonths: 12,
    acServiceIntervalMonths: 24,
    notes: 'T-GDI Benzinmotoren oft alle 15.000 km / 12 Monate; Diesel-Modelle häufig 30.000 km / 24 Monate.',
  },
  {
    brandKeys: ['renault', 'dacia', 'peugeot', 'citroen', 'citroën'],
    oilIntervalKm: 20000,
    oilIntervalMonths: 12,
    oilSpecBenzin: 'RN17 / PSA B71 2290 / B71 2312',
    oilSpecDiesel: 'RN17 / PSA B71 2290 / B71 2312',
    oilViscosity: '5W-30 oder 0W-30',
    oilCapacityHint: 'ca. 4,0 – 5,0 Liter',
    inspectionIntervalKm: 20000,
    inspectionIntervalMonths: 12,
    brakeFluidIntervalMonths: 24,
    timingSystemHint: 'Zahnriemen (meist 100.000–160.000 km oder 6 Jahre; bei 1.2 PureTech Ölbad-Zahnriemen engmaschig prüfen!)',
    timingIntervalKm: 120000,
    timingIntervalMonths: 72,
    sparkPlugsIntervalKm: 60000,
    sparkPlugsIntervalMonths: 48,
    airFilterIntervalKm: 60000,
    airFilterIntervalMonths: 48,
    cabinFilterIntervalKm: 20000,
    cabinFilterIntervalMonths: 12,
    acServiceIntervalMonths: 24,
    notes: 'Französische Hersteller setzen häufig auf jährliche Wartung (12 Monate / 15.000–30.000 km je nach Motor).',
  },
  {
    brandKeys: ['tesla'],
    oilIntervalKm: 0,
    oilIntervalMonths: 0,
    oilSpecBenzin: 'Nicht zutreffend (Elektrofahrzeug)',
    oilSpecDiesel: 'Nicht zutreffend (Elektrofahrzeug)',
    oilViscosity: 'Kein Motoröl',
    oilCapacityHint: 'Kein Motoröl erforderlich',
    inspectionIntervalKm: 40000,
    inspectionIntervalMonths: 24,
    brakeFluidIntervalMonths: 48,
    timingSystemHint: 'Elektroantrieb — kein Zahnriemen und keine Steuerkette',
    timingIntervalKm: null,
    timingIntervalMonths: null,
    sparkPlugsIntervalKm: 0,
    sparkPlugsIntervalMonths: 0,
    airFilterIntervalKm: 0,
    airFilterIntervalMonths: 0,
    cabinFilterIntervalKm: 40000,
    cabinFilterIntervalMonths: 24,
    acServiceIntervalMonths: 48,
    notes: 'Elektrofahrzeug: Bremsflüssigkeit alle 2–4 Jahre prüfen, Bremsscheiben wegen Rekuperation regelmäßig freibremsen/kontrollieren, Innenraumfilter alle 2 Jahre, Klimatrockner alle 4–6 Jahre.',
  },
  {
    brandKeys: ['volvo'],
    oilIntervalKm: 30000,
    oilIntervalMonths: 12,
    oilSpecBenzin: 'Volvo VCC RBS0-2AE (0W-20)',
    oilSpecDiesel: 'Volvo VCC RBS0-2AE (0W-20)',
    oilViscosity: '0W-20',
    oilCapacityHint: 'ca. 5,2 – 5,9 Liter',
    inspectionIntervalKm: 30000,
    inspectionIntervalMonths: 12,
    brakeFluidIntervalMonths: 24,
    timingSystemHint: 'Zahnriemen (Drive-E Motoren i. d. R. ca. 150.000–240.000 km oder 10 Jahre)',
    timingIntervalKm: 180000,
    timingIntervalMonths: 120,
    sparkPlugsIntervalKm: 60000,
    sparkPlugsIntervalMonths: 48,
    airFilterIntervalKm: 60000,
    airFilterIntervalMonths: 48,
    cabinFilterIntervalKm: 30000,
    cabinFilterIntervalMonths: 12,
    acServiceIntervalMonths: 24,
    notes: 'Volvo empfiehlt jährliche Wartung bzw. alle 30.000 km.',
  },
  {
    brandKeys: ['porsche'],
    oilIntervalKm: 30000,
    oilIntervalMonths: 24,
    oilSpecBenzin: 'Porsche A40 / C30 / C40',
    oilSpecDiesel: 'Porsche C30',
    oilViscosity: '0W-40 oder 5W-30 / 0W-30',
    oilCapacityHint: 'ca. 6,5 – 9,0 Liter',
    inspectionIntervalKm: 30000,
    inspectionIntervalMonths: 24,
    brakeFluidIntervalMonths: 24,
    timingSystemHint: 'Steuerkette',
    timingIntervalKm: null,
    timingIntervalMonths: null,
    sparkPlugsIntervalKm: 60000,
    sparkPlugsIntervalMonths: 48,
    airFilterIntervalKm: 60000,
    airFilterIntervalMonths: 48,
    cabinFilterIntervalKm: 30000,
    cabinFilterIntervalMonths: 24,
    acServiceIntervalMonths: 24,
    notes: 'Zwischenwartung alle 30.000 km / 2 Jahre, Hauptwartung alle 60.000 km / 4 Jahre.',
  },
];

export const GENERIC_BASELINE_SPEC: ManufacturerBaselineSpec = {
  brandKeys: ['default'],
  oilIntervalKm: 15000,
  oilIntervalMonths: 12,
  oilSpecBenzin: 'ACEA A3/B4 oder C3 (Herstellerfreigabe im Handbuch prüfen)',
  oilSpecDiesel: 'ACEA C3 (Low-SAPS für Partikelfilter)',
  oilViscosity: '5W-30 oder 0W-30',
  oilCapacityHint: 'ca. 4,0 – 5,0 Liter',
  inspectionIntervalKm: 30000,
  inspectionIntervalMonths: 24,
  brakeFluidIntervalMonths: 24,
  timingSystemHint: 'Je nach Motorkennbuchstabe Zahnriemen (typ. 120.000–180.000 km / 6–10 Jahre) oder Steuerkette',
  timingIntervalKm: 150000,
  timingIntervalMonths: 96,
  sparkPlugsIntervalKm: 60000,
  sparkPlugsIntervalMonths: 48,
  airFilterIntervalKm: 60000,
  airFilterIntervalMonths: 48,
  cabinFilterIntervalKm: 30000,
  cabinFilterIntervalMonths: 24,
  acServiceIntervalMonths: 24,
  notes: 'Allgemeine Richtwerte nach deutschem Werkstattstandard. Für genaue Angaben Online-Recherche starten oder Serviceheft abgleichen.',
};

export function findManufacturerSpec(make: string): ManufacturerBaselineSpec {
  const normalized = make.trim().toLowerCase();
  const match = MANUFACTURER_SPECS.find((s) =>
    s.brandKeys.some((k) => normalized.includes(k) || k.includes(normalized))
  );
  return match ?? GENERIC_BASELINE_SPEC;
}

export interface DefaultIntervalTemplate {
  category: MaintenanceCategory;
  label: string;
  intervalMonths: number | null;
  intervalKm: number | null;
  notes: string;
}

export function buildDefaultIntervalsForVehicle(
  make: string,
  fuelType: FuelType
): DefaultIntervalTemplate[] {
  const spec = findManufacturerSpec(make);
  const isElectric = fuelType === 'elektro';
  const isDiesel = fuelType === 'diesel';

  const list: DefaultIntervalTemplate[] = [];

  if (!isElectric) {
    list.push({
      category: 'oil_service',
      label: 'Ölservice / Ölwechsel',
      intervalMonths: spec.oilIntervalMonths || 12,
      intervalKm: spec.oilIntervalKm || 15000,
      notes: `${isDiesel ? spec.oilSpecDiesel : spec.oilSpecBenzin} (${spec.oilViscosity})`,
    });
  }

  list.push(
    {
      category: 'inspection',
      label: 'Inspektion',
      intervalMonths: spec.inspectionIntervalMonths || 24,
      intervalKm: spec.inspectionIntervalKm || 30000,
      notes: spec.notes,
    },
    {
      category: 'brake_fluid',
      label: 'Bremsflüssigkeit',
      intervalMonths: spec.brakeFluidIntervalMonths || 24,
      intervalKm: null,
      notes: 'Bremsflüssigkeit zieht Wasser (hygroskopisch) – i. d. R. alle 2 Jahre wechseln.',
    },
    {
      category: 'cabin_filter',
      label: 'Innenraum- / Pollenfilter',
      intervalMonths: spec.cabinFilterIntervalMonths || 24,
      intervalKm: spec.cabinFilterIntervalKm || 30000,
      notes: 'Für saubere Luft und beschlagfreie Scheiben.',
    },
    {
      category: 'ac_service',
      label: 'Klimaservice',
      intervalMonths: spec.acServiceIntervalMonths || 24,
      intervalKm: null,
      notes: 'Kältemittelstand prüfen & Desinfektion alle 2 Jahre empfohlen.',
    }
  );

  if (!isElectric) {
    list.push({
      category: 'air_filter',
      label: 'Luftfilter (Motor)',
      intervalMonths: spec.airFilterIntervalMonths || 48,
      intervalKm: spec.airFilterIntervalKm || 60000,
      notes: 'Sauberer Luftfilter senkt Verbrauch und schützt den Motor.',
    });

    if (!isDiesel) {
      list.push({
        category: 'spark_plugs',
        label: 'Zündkerzen',
        intervalMonths: spec.sparkPlugsIntervalMonths || 48,
        intervalKm: spec.sparkPlugsIntervalKm || 60000,
        notes: 'Intervall gemäß Hersteller-Richtwert für Benzin-/Hybridmotoren.',
      });
    } else {
      list.push({
        category: 'fuel_filter',
        label: 'Kraftstofffilter (Diesel)',
        intervalMonths: 48,
        intervalKm: 60000,
        notes: 'Schützt Einspritzdüsen und Hochdruckpumpe vor Wasser & Schmutz.',
      });
    }

    if (spec.timingIntervalKm || spec.timingIntervalMonths) {
      list.push({
        category: 'timing_belt',
        label: 'Zahnriemen / Steuerkette prüfen',
        intervalMonths: spec.timingIntervalMonths,
        intervalKm: spec.timingIntervalKm,
        notes: spec.timingSystemHint,
      });
    }
  }

  return list;
}
