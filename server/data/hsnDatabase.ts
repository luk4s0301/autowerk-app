import type { FuelType } from '../../shared/types.js';

export interface HsnEntry {
  hsn: string;
  manufacturer: string;
  country: string;
}

export interface HsnTsnEntry {
  hsn: string;
  tsn: string;
  make: string;
  model: string;
  variant: string;
  powerKw: number;
  displacementCc: number;
  fuelType: FuelType;
}

/**
 * Umfangreiche deutsche KBA-HSN-Tabelle (Herstellerschlüsselnummern)
 */
export const KBA_HSN_MAP: Record<string, HsnEntry> = {
  '0005': { hsn: '0005', manufacturer: 'BMW', country: 'Deutschland' },
  '0035': { hsn: '0035', manufacturer: 'Opel', country: 'Deutschland' },
  '0039': { hsn: '0039', manufacturer: 'Opel', country: 'Deutschland' },
  '0583': { hsn: '0583', manufacturer: 'Porsche', country: 'Deutschland' },
  '0588': { hsn: '0588', manufacturer: 'Audi', country: 'Deutschland' },
  '0600': { hsn: '0600', manufacturer: 'Volkswagen', country: 'Deutschland' },
  '0603': { hsn: '0603', manufacturer: 'Volkswagen', country: 'Deutschland' },
  '0708': { hsn: '0708', manufacturer: 'Mercedes-Benz', country: 'Deutschland' },
  '0709': { hsn: '0709', manufacturer: 'Mercedes-Benz', country: 'Deutschland' },
  '0710': { hsn: '0710', manufacturer: 'Mercedes-Benz', country: 'Deutschland' },
  '0928': { hsn: '0928', manufacturer: 'Ford', country: 'Deutschland' },
  '0999': { hsn: '0999', manufacturer: 'Mercedes-Benz', country: 'Deutschland' },
  '1004': { hsn: '1004', manufacturer: 'Chrysler / Jeep', country: 'USA' },
  '1260': { hsn: '1260', manufacturer: 'Kia', country: 'Südkorea' },
  '1313': { hsn: '1313', manufacturer: 'Mercedes-Benz', country: 'Deutschland' },
  '1329': { hsn: '1329', manufacturer: 'Nissan', country: 'Japan' },
  '1349': { hsn: '1349', manufacturer: 'Hyundai', country: 'Südkorea' },
  '1480': { hsn: '1480', manufacturer: 'Tesla', country: 'USA' },
  '1590': { hsn: '1590', manufacturer: 'Land Rover', country: 'Großbritannien' },
  '1727': { hsn: '1727', manufacturer: 'Fiat / Alfa Romeo', country: 'Italien' },
  '1844': { hsn: '1844', manufacturer: 'Opel', country: 'Deutschland' },
  '1889': { hsn: '1889', manufacturer: 'Peugeot', country: 'Frankreich' },
  '1910': { hsn: '1910', manufacturer: 'Citroën', country: 'Frankreich' },
  '2055': { hsn: '2055', manufacturer: 'Jaguar', country: 'Großbritannien' },
  '2104': { hsn: '2104', manufacturer: 'MG', country: 'China / GB' },
  '2125': { hsn: '2125', manufacturer: 'Citroën', country: 'Frankreich' },
  '2131': { hsn: '2131', manufacturer: 'Smart', country: 'Deutschland' },
  '2222': { hsn: '2222', manufacturer: 'Mercedes-Benz', country: 'Deutschland' },
  '2233': { hsn: '2233', manufacturer: 'Kia', country: 'Südkorea' },
  '3001': { hsn: '3001', manufacturer: 'Citroën', country: 'Frankreich' },
  '3003': { hsn: '3003', manufacturer: 'Peugeot', country: 'Frankreich' },
  '3004': { hsn: '3004', manufacturer: 'Renault', country: 'Frankreich' },
  '3144': { hsn: '3144', manufacturer: 'Nissan', country: 'Japan' },
  '3333': { hsn: '3333', manufacturer: 'Renault', country: 'Frankreich' },
  '4001': { hsn: '4001', manufacturer: 'Fiat', country: 'Italien' },
  '4136': { hsn: '4136', manufacturer: 'Fiat / Alfa Romeo', country: 'Italien' },
  '5013': { hsn: '5013', manufacturer: 'Toyota', country: 'Japan' },
  '5048': { hsn: '5048', manufacturer: 'Toyota', country: 'Japan' },
  '7100': { hsn: '7100', manufacturer: 'Honda', country: 'Japan' },
  '7102': { hsn: '7102', manufacturer: 'Suzuki', country: 'Japan' },
  '7105': { hsn: '7105', manufacturer: 'Nissan', country: 'Japan' },
  '7106': { hsn: '7106', manufacturer: 'Subaru', country: 'Japan' },
  '7107': { hsn: '7107', manufacturer: 'Mitsubishi', country: 'Japan' },
  '7111': { hsn: '7111', manufacturer: 'Mazda', country: 'Japan' },
  '7118': { hsn: '7118', manufacturer: 'Mazda', country: 'Japan' },
  '7593': { hsn: '7593', manufacturer: 'SEAT / Cupra', country: 'Spanien' },
  '7909': { hsn: '7909', manufacturer: 'BMW M', country: 'Deutschland' },
  '8004': { hsn: '8004', manufacturer: 'Škoda', country: 'Tschechien' },
  '8212': { hsn: '8212', manufacturer: 'Dacia', country: 'Rumänien' },
  '8252': { hsn: '8252', manufacturer: 'Hyundai', country: 'Südkorea' },
  '8253': { hsn: '8253', manufacturer: 'Kia', country: 'Südkorea' },
  '8306': { hsn: '8306', manufacturer: 'Suzuki', country: 'Japan' },
  '8357': { hsn: '8357', manufacturer: 'Hyundai', country: 'Südkorea' },
  '8566': { hsn: '8566', manufacturer: 'Ford', country: 'Deutschland' },
  '9101': { hsn: '9101', manufacturer: 'Volvo', country: 'Schweden' },
  '9648': { hsn: '9648', manufacturer: 'Nissan', country: 'Japan' },
};

/**
 * Häufige deutsche HSN/TSN-Kombinationen für schnelle Sofort-Erkennung (ergänzt durch Online-Suche)
 */
export const POPULAR_HSN_TSN: HsnTsnEntry[] = [
  { hsn: '0603', tsn: 'BQS', make: 'Volkswagen', model: 'Golf VII', variant: '2.0 TDI (150 PS)', powerKw: 110, displacementCc: 1968, fuelType: 'diesel' },
  { hsn: '0603', tsn: 'BKP', make: 'Volkswagen', model: 'Golf VII', variant: '1.4 TSI (125 PS)', powerKw: 92, displacementCc: 1395, fuelType: 'benzin' },
  { hsn: '0603', tsn: 'BKO', make: 'Volkswagen', model: 'Golf VII', variant: '1.4 TSI (150 PS)', powerKw: 110, displacementCc: 1395, fuelType: 'benzin' },
  { hsn: '0603', tsn: 'CKI', make: 'Volkswagen', model: 'Golf VIII', variant: '1.5 eTSI (150 PS)', powerKw: 110, displacementCc: 1498, fuelType: 'hybrid' },
  { hsn: '0603', tsn: 'CLU', make: 'Volkswagen', model: 'Golf VIII', variant: '2.0 TDI (150 PS)', powerKw: 110, displacementCc: 1968, fuelType: 'diesel' },
  { hsn: '0603', tsn: 'BZG', make: 'Volkswagen', model: 'Passat B8', variant: '2.0 TDI (150 PS)', powerKw: 110, displacementCc: 1968, fuelType: 'diesel' },
  { hsn: '0603', tsn: 'BXX', make: 'Volkswagen', model: 'Tiguan II', variant: '2.0 TDI (150 PS)', powerKw: 110, displacementCc: 1968, fuelType: 'diesel' },
  { hsn: '0603', tsn: 'CBY', make: 'Volkswagen', model: 'Polo VI', variant: '1.0 TSI (95 PS)', powerKw: 70, displacementCc: 999, fuelType: 'benzin' },
  { hsn: '0603', tsn: 'CMN', make: 'Volkswagen', model: 'ID.3', variant: 'Pro Performance (204 PS)', powerKw: 150, displacementCc: 0, fuelType: 'elektro' },
  { hsn: '0588', tsn: 'BFK', make: 'Audi', model: 'A4 B9', variant: '2.0 TDI (150 PS)', powerKw: 110, displacementCc: 1968, fuelType: 'diesel' },
  { hsn: '0588', tsn: 'BAW', make: 'Audi', model: 'A3 8V', variant: '1.4 TFSI (150 PS)', powerKw: 110, displacementCc: 1395, fuelType: 'benzin' },
  { hsn: '0588', tsn: 'BVA', make: 'Audi', model: 'A3 8Y', variant: '35 TFSI (150 PS)', powerKw: 110, displacementCc: 1498, fuelType: 'benzin' },
  { hsn: '0005', tsn: 'BVN', make: 'BMW', model: '3er (F30/F31)', variant: '320d (190 PS)', powerKw: 140, displacementCc: 1995, fuelType: 'diesel' },
  { hsn: '0005', tsn: 'CVK', make: 'BMW', model: '3er (G20/G21)', variant: '320d (190 PS)', powerKw: 140, displacementCc: 1995, fuelType: 'diesel' },
  { hsn: '0005', tsn: 'CVU', make: 'BMW', model: '3er (G20/G21)', variant: '320i (184 PS)', powerKw: 135, displacementCc: 1998, fuelType: 'benzin' },
  { hsn: '0005', tsn: 'BSK', make: 'BMW', model: '1er (F20)', variant: '118i (136 PS)', powerKw: 100, displacementCc: 1499, fuelType: 'benzin' },
  { hsn: '1313', tsn: 'EFF', make: 'Mercedes-Benz', model: 'C-Klasse (W205)', variant: 'C 220 d (170 PS)', powerKw: 125, displacementCc: 2143, fuelType: 'diesel' },
  { hsn: '1313', tsn: 'HRY', make: 'Mercedes-Benz', model: 'A-Klasse (W177)', variant: 'A 180 (136 PS)', powerKw: 100, displacementCc: 1332, fuelType: 'benzin' },
  { hsn: '2222', tsn: 'BBW', make: 'Mercedes-Benz', model: 'C-Klasse (W206)', variant: 'C 220 d (200 PS)', powerKw: 147, displacementCc: 1993, fuelType: 'diesel' },
  { hsn: '8004', tsn: 'ANH', make: 'Škoda', model: 'Octavia III', variant: '2.0 TDI (150 PS)', powerKw: 110, displacementCc: 1968, fuelType: 'diesel' },
  { hsn: '8004', tsn: 'AVW', make: 'Škoda', model: 'Octavia IV', variant: '2.0 TDI (150 PS)', powerKw: 110, displacementCc: 1968, fuelType: 'diesel' },
  { hsn: '7593', tsn: 'AJL', make: 'SEAT', model: 'Leon III (5F)', variant: '1.4 TSI (150 PS)', powerKw: 110, displacementCc: 1395, fuelType: 'benzin' },
  { hsn: '7593', tsn: 'AQX', make: 'Cupra', model: 'Formentor', variant: '1.5 TSI (150 PS)', powerKw: 110, displacementCc: 1498, fuelType: 'benzin' },
  { hsn: '0035', tsn: 'BFK', make: 'Opel', model: 'Astra K', variant: '1.4 Turbo (125 PS)', powerKw: 92, displacementCc: 1399, fuelType: 'benzin' },
  { hsn: '1844', tsn: 'ALM', make: 'Opel', model: 'Corsa F', variant: '1.2 Turbo (100 PS)', powerKw: 74, displacementCc: 1199, fuelType: 'benzin' },
  { hsn: '8566', tsn: 'BPZ', make: 'Ford', model: 'Focus IV', variant: '1.0 EcoBoost (125 PS)', powerKw: 92, displacementCc: 999, fuelType: 'benzin' },
  { hsn: '1480', tsn: 'AAQ', make: 'Tesla', model: 'Model 3', variant: 'Long Range AWD', powerKw: 324, displacementCc: 0, fuelType: 'elektro' },
  { hsn: '1480', tsn: 'AAZ', make: 'Tesla', model: 'Model Y', variant: 'Long Range AWD', powerKw: 378, displacementCc: 0, fuelType: 'elektro' },
  { hsn: '5013', tsn: 'ANY', make: 'Toyota', model: 'Corolla (E210)', variant: '1.8 Hybrid (122 PS)', powerKw: 90, displacementCc: 1798, fuelType: 'hybrid' },
  { hsn: '8252', tsn: 'AHT', make: 'Hyundai', model: 'i30 (PD)', variant: '1.4 T-GDI (140 PS)', powerKw: 103, displacementCc: 1353, fuelType: 'benzin' },
];

/**
 * WMI (World Manufacturer Identifier — erste 3 Zeichen der FIN/VIN)
 */
export const WMI_MANUFACTURER_MAP: Record<string, string> = {
  WVW: 'Volkswagen',
  WV1: 'Volkswagen Nutzfahrzeuge',
  WV2: 'Volkswagen Nutzfahrzeuge',
  WVG: 'Volkswagen',
  WAU: 'Audi',
  WUA: 'Audi Sport',
  TRU: 'Audi',
  WBA: 'BMW',
  WBS: 'BMW M',
  WBY: 'BMW i',
  WBX: 'BMW',
  WMW: 'MINI',
  WDB: 'Mercedes-Benz',
  WDD: 'Mercedes-Benz',
  WDC: 'Mercedes-Benz',
  W1K: 'Mercedes-Benz',
  W1N: 'Mercedes-Benz',
  W1V: 'Mercedes-Benz',
  WME: 'Smart',
  WP0: 'Porsche',
  WP1: 'Porsche',
  W0L: 'Opel',
  W0V: 'Opel',
  WF0: 'Ford Europa',
  TMB: 'Škoda',
  VSS: 'SEAT / Cupra',
  VF1: 'Renault',
  VF3: 'Peugeot',
  VR3: 'Peugeot',
  VF7: 'Citroën',
  VR7: 'Citroën',
  ZFA: 'Fiat',
  ZAR: 'Alfa Romeo',
  YV1: 'Volvo',
  YV4: 'Volvo',
  UU1: 'Dacia',
  KMH: 'Hyundai',
  TMA: 'Hyundai',
  KNA: 'Kia',
  U5Y: 'Kia',
  JTD: 'Toyota',
  SB1: 'Toyota',
  NMT: 'Toyota',
  JMZ: 'Mazda',
  JHM: 'Honda',
  SHH: 'Honda',
  SJN: 'Nissan',
  JN1: 'Nissan',
  '5YJ': 'Tesla',
  XP7: 'Tesla',
  LRW: 'Tesla',
};

const VIN_YEAR_CODES: Record<string, number[]> = {
  A: [1980, 2010],
  B: [1981, 2011],
  C: [1982, 2012],
  D: [1983, 2013],
  E: [1984, 2014],
  F: [1985, 2015],
  G: [1986, 2016],
  H: [1987, 2017],
  J: [1988, 2018],
  K: [1989, 2019],
  L: [1990, 2020],
  M: [1991, 2021],
  N: [1992, 2022],
  P: [1993, 2023],
  R: [1994, 2024],
  S: [1995, 2025],
  T: [1996, 2026],
  V: [1997, 2027],
  W: [1998, 2028],
  X: [1999, 2029],
  Y: [2000, 2030],
  '1': [2001, 2031],
  '2': [2002, 2032],
  '3': [2003, 2033],
  '4': [2004, 2034],
  '5': [2005, 2035],
  '6': [2006, 2036],
  '7': [2007, 2037],
  '8': [2008, 2038],
  '9': [2009, 2039],
};

export function lookupHsn(hsnRaw?: string | null): HsnEntry | null {
  if (!hsnRaw) return null;
  const clean = hsnRaw.trim().padStart(4, '0').slice(0, 4);
  return KBA_HSN_MAP[clean] ?? null;
}

export function lookupHsnTsn(hsnRaw?: string | null, tsnRaw?: string | null): HsnTsnEntry | null {
  if (!hsnRaw || !tsnRaw) return null;
  const hsn = hsnRaw.trim().padStart(4, '0').slice(0, 4);
  const tsn = tsnRaw.trim().toUpperCase().slice(0, 3);
  return POPULAR_HSN_TSN.find((e) => e.hsn === hsn && e.tsn === tsn) ?? null;
}

export function decodeVinLocally(vinRaw?: string | null): {
  validFormat: boolean;
  wmi?: string;
  manufacturer?: string;
  modelYear?: number;
} {
  if (!vinRaw) return { validFormat: false };
  const vin = vinRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (vin.length !== 17 || /[IOQ]/.test(vin)) {
    return { validFormat: false };
  }
  const wmi = vin.slice(0, 3);
  const manufacturer = WMI_MANUFACTURER_MAP[wmi];
  const yearChar = vin[9];
  const years = VIN_YEAR_CODES[yearChar];
  let modelYear: number | undefined;
  if (years) {
    const currentYear = new Date().getFullYear() + 1;
    // Bevorzuge das modernere Modelljahr (<= aktuelles Jahr + 1)
    modelYear = years[1] <= currentYear ? years[1] : years[0];
  }
  return { validFormat: true, wmi, manufacturer, modelYear };
}
