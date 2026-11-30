import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AppSettings,
  MaintenanceCategory,
  MaintenanceRecord,
  ResearchFindings,
  ResearchJob,
  ServiceIntervalConfig,
  TireSet,
  TuvRecord,
  Vehicle,
  VehicleDocument,
  VehicleInsurance,
} from '../shared/types.js';
import { buildDefaultIntervalsForVehicle } from './data/manufacturerSpecs.js';

const DATA_DIR = process.env.AUTOWERK_DATA_DIR
  ? path.resolve(process.env.AUTOWERK_DATA_DIR)
  : path.resolve(process.cwd(), 'data');

let dbInstance: DatabaseSync | null = null;

export function getDataDir(): string {
  return process.env.AUTOWERK_DATA_DIR
    ? path.resolve(process.env.AUTOWERK_DATA_DIR)
    : DATA_DIR;
}

export function getDbPath(): string {
  return path.join(getDataDir(), 'autowerk.db');
}

export function getDocumentsDir(): string {
  return path.join(getDataDir(), 'documents');
}

export function initDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) return dbInstance;
  const dbPath = customPath ?? getDbPath();
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS vehicles (
      id TEXT PRIMARY KEY,
      nickname TEXT,
      make TEXT NOT NULL,
      model TEXT NOT NULL,
      variant TEXT,
      hsn TEXT,
      tsn TEXT,
      vin TEXT,
      license_plate TEXT,
      first_registration TEXT,
      model_year INTEGER,
      fuel_type TEXT NOT NULL DEFAULT 'benzin',
      transmission TEXT NOT NULL DEFAULT 'schaltgetriebe',
      power_kw INTEGER,
      displacement_cc INTEGER,
      engine_code TEXT,
      color TEXT,
      current_mileage_km INTEGER NOT NULL DEFAULT 0,
      annual_mileage_km INTEGER NOT NULL DEFAULT 15000,
      mileage_updated_at TEXT NOT NULL,
      purchase_date TEXT,
      insurance_info TEXT,
      workshop_name TEXT,
      workshop_phone TEXT,
      notes TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS odometer_logs (
      id TEXT PRIMARY KEY,
      vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      recorded_at TEXT NOT NULL,
      mileage_km INTEGER NOT NULL,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS maintenance_records (
      id TEXT PRIMARY KEY,
      vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      performed_at TEXT NOT NULL,
      mileage_km INTEGER,
      cost_eur REAL,
      workshop TEXT,
      oil_spec TEXT,
      parts_used TEXT,
      next_due_date TEXT,
      next_due_km INTEGER,
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tire_sets (
      id TEXT PRIMARY KEY,
      vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      season TEXT NOT NULL,
      brand TEXT NOT NULL,
      model TEXT,
      size TEXT NOT NULL,
      dot_code TEXT,
      manufacture_year INTEGER,
      manufacture_week INTEGER,
      purchased_at TEXT,
      mounted_at TEXT,
      is_mounted INTEGER NOT NULL DEFAULT 0,
      tread_depth_fl_mm REAL,
      tread_depth_fr_mm REAL,
      tread_depth_rl_mm REAL,
      tread_depth_rr_mm REAL,
      km_driven INTEGER,
      pressure_front_bar REAL,
      pressure_rear_bar REAL,
      storage_location TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tuv_records (
      id TEXT PRIMARY KEY,
      vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      inspection_date TEXT NOT NULL,
      next_due_date TEXT NOT NULL,
      mileage_km INTEGER,
      inspector TEXT,
      result TEXT NOT NULL DEFAULT 'bestanden',
      au_included INTEGER NOT NULL DEFAULT 1,
      cost_eur REAL,
      defects_notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS service_intervals (
      id TEXT PRIMARY KEY,
      vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      label TEXT NOT NULL,
      interval_months INTEGER,
      interval_km INTEGER,
      source TEXT NOT NULL DEFAULT 'default',
      confidence TEXT NOT NULL DEFAULT 'estimate',
      notes TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE(vehicle_id, category)
    );

    CREATE TABLE IF NOT EXISTS research_jobs (
      id TEXT PRIMARY KEY,
      vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      progress INTEGER NOT NULL DEFAULT 0,
      current_step TEXT NOT NULL DEFAULT '',
      findings_json TEXT,
      error_message TEXT,
      started_at TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vehicle_documents (
      id TEXT PRIMARY KEY,
      vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      folder TEXT NOT NULL DEFAULT 'sonstiges',
      title TEXT NOT NULL,
      original_filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL,
      stored_path TEXT NOT NULL,
      document_date TEXT,
      maintenance_record_id TEXT REFERENCES maintenance_records(id) ON DELETE SET NULL,
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vehicle_insurance (
      id TEXT PRIMARY KEY,
      vehicle_id TEXT NOT NULL UNIQUE REFERENCES vehicles(id) ON DELETE CASCADE,
      provider_name TEXT NOT NULL,
      policy_number TEXT,
      coverage_type TEXT NOT NULL DEFAULT 'teilkasko',
      deductible_teilkasko_eur REAL,
      deductible_vollkasko_eur REAL,
      sf_class_haftpflicht TEXT,
      sf_class_vollkasko TEXT,
      premium_amount_eur REAL,
      payment_interval TEXT NOT NULL DEFAULT 'jaehrlich',
      agreed_annual_km INTEGER,
      km_period_start_date TEXT,
      km_period_start_mileage INTEGER,
      contract_start_date TEXT,
      contract_renewal_date TEXT,
      cancellation_notice_days INTEGER DEFAULT 30,
      address_street TEXT,
      address_zip_city TEXT,
      phone_general TEXT,
      phone_claims TEXT,
      email TEXT,
      agent_name TEXT,
      website TEXT,
      has_roadside_assistance INTEGER NOT NULL DEFAULT 0,
      roadside_phone TEXT,
      notes TEXT,
      updated_at TEXT NOT NULL
    );
  `);

  ensureDefaultSettings(db);

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function getDb(): DatabaseSync {
  return dbInstance ?? initDb();
}

export function setDbForTests(db: DatabaseSync | null): void {
  dbInstance = db;
}

export function newId(): string {
  return crypto.randomUUID();
}

const DEFAULT_SETTINGS: AppSettings = {
  onlineResearchEnabled: true,
  autoResearchOnSave: true,
  homeAssistantApiToken: '',
  homeAssistantUrl: '',
  homeAssistantWebhookToken: '',
  aiApiBaseUrl: '',
  aiApiKey: '',
  aiModel: '',
  defaultAnnualKm: 15000,
  currency: 'EUR',
};

function ensureDefaultSettings(db: DatabaseSync): void {
  const stmt = db.prepare('INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    stmt.run(k, JSON.stringify(v));
  }
}

export function getSettings(db: DatabaseSync = getDb()): AppSettings {
  const rows = db.prepare('SELECT key, value FROM app_settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const result: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    try {
      result[row.key] = JSON.parse(row.value);
    } catch {
      result[row.key] = row.value;
    }
  }
  return result as unknown as AppSettings;
}

export function updateSettings(
  patch: Partial<AppSettings>,
  db: DatabaseSync = getDb()
): AppSettings {
  const stmt = db.prepare(
    'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined) {
      stmt.run(k, JSON.stringify(v));
    }
  }
  return getSettings(db);
}

// ---------- Row Mappers ----------

export function mapVehicleRow(r: Record<string, unknown>): Vehicle {
  return {
    id: String(r.id),
    nickname: (r.nickname as string | null) ?? null,
    make: String(r.make),
    model: String(r.model),
    variant: (r.variant as string | null) ?? null,
    hsn: (r.hsn as string | null) ?? null,
    tsn: (r.tsn as string | null) ?? null,
    vin: (r.vin as string | null) ?? null,
    licensePlate: (r.license_plate as string | null) ?? null,
    firstRegistration: (r.first_registration as string | null) ?? null,
    modelYear: r.model_year != null ? Number(r.model_year) : null,
    fuelType: String(r.fuel_type) as Vehicle['fuelType'],
    transmission: String(r.transmission) as Vehicle['transmission'],
    powerKw: r.power_kw != null ? Number(r.power_kw) : null,
    displacementCc: r.displacement_cc != null ? Number(r.displacement_cc) : null,
    engineCode: (r.engine_code as string | null) ?? null,
    color: (r.color as string | null) ?? null,
    currentMileageKm: Number(r.current_mileage_km ?? 0),
    annualMileageKm: Number(r.annual_mileage_km ?? 15000),
    mileageUpdatedAt: String(r.mileage_updated_at),
    purchaseDate: (r.purchase_date as string | null) ?? null,
    insuranceInfo: (r.insurance_info as string | null) ?? null,
    workshopName: (r.workshop_name as string | null) ?? null,
    workshopPhone: (r.workshop_phone as string | null) ?? null,
    notes: (r.notes as string | null) ?? null,
    isDemo: Number(r.is_demo ?? 0) === 1,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function mapMaintenanceRow(r: Record<string, unknown>): MaintenanceRecord {
  return {
    id: String(r.id),
    vehicleId: String(r.vehicle_id),
    category: String(r.category) as MaintenanceCategory,
    title: String(r.title),
    performedAt: String(r.performed_at),
    mileageKm: r.mileage_km != null ? Number(r.mileage_km) : null,
    costEur: r.cost_eur != null ? Number(r.cost_eur) : null,
    workshop: (r.workshop as string | null) ?? null,
    oilSpec: (r.oil_spec as string | null) ?? null,
    partsUsed: (r.parts_used as string | null) ?? null,
    nextDueDate: (r.next_due_date as string | null) ?? null,
    nextDueKm: r.next_due_km != null ? Number(r.next_due_km) : null,
    notes: (r.notes as string | null) ?? null,
    createdAt: String(r.created_at),
  };
}

export function mapTireSetRow(r: Record<string, unknown>): TireSet {
  return {
    id: String(r.id),
    vehicleId: String(r.vehicle_id),
    season: String(r.season) as TireSet['season'],
    brand: String(r.brand),
    model: (r.model as string | null) ?? null,
    size: String(r.size),
    dotCode: (r.dot_code as string | null) ?? null,
    manufactureYear: r.manufacture_year != null ? Number(r.manufacture_year) : null,
    manufactureWeek: r.manufacture_week != null ? Number(r.manufacture_week) : null,
    purchasedAt: (r.purchased_at as string | null) ?? null,
    mountedAt: (r.mounted_at as string | null) ?? null,
    isMounted: Number(r.is_mounted ?? 0) === 1,
    treadDepthFlMm: r.tread_depth_fl_mm != null ? Number(r.tread_depth_fl_mm) : null,
    treadDepthFrMm: r.tread_depth_fr_mm != null ? Number(r.tread_depth_fr_mm) : null,
    treadDepthRlMm: r.tread_depth_rl_mm != null ? Number(r.tread_depth_rl_mm) : null,
    treadDepthRrMm: r.tread_depth_rr_mm != null ? Number(r.tread_depth_rr_mm) : null,
    kmDriven: r.km_driven != null ? Number(r.km_driven) : null,
    pressureFrontBar: r.pressure_front_bar != null ? Number(r.pressure_front_bar) : null,
    pressureRearBar: r.pressure_rear_bar != null ? Number(r.pressure_rear_bar) : null,
    storageLocation: (r.storage_location as string | null) ?? null,
    notes: (r.notes as string | null) ?? null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  } as TireSet;
}

export function mapTuvRow(r: Record<string, unknown>): TuvRecord {
  return {
    id: String(r.id),
    vehicleId: String(r.vehicle_id),
    inspectionDate: String(r.inspection_date),
    nextDueDate: String(r.next_due_date),
    mileageKm: r.mileage_km != null ? Number(r.mileage_km) : null,
    inspector: (r.inspector as string | null) ?? null,
    result: String(r.result) as TuvRecord['result'],
    auIncluded: Number(r.au_included ?? 1) === 1,
    costEur: r.cost_eur != null ? Number(r.cost_eur) : null,
    defectsNotes: (r.defects_notes as string | null) ?? null,
    createdAt: String(r.created_at),
  };
}

export function mapIntervalRow(r: Record<string, unknown>): ServiceIntervalConfig {
  return {
    id: String(r.id),
    vehicleId: String(r.vehicle_id),
    category: String(r.category) as MaintenanceCategory,
    label: String(r.label),
    intervalMonths: r.interval_months != null ? Number(r.interval_months) : null,
    intervalKm: r.interval_km != null ? Number(r.interval_km) : null,
    source: String(r.source) as ServiceIntervalConfig['source'],
    confidence: String(r.confidence) as ServiceIntervalConfig['confidence'],
    notes: (r.notes as string | null) ?? null,
    updatedAt: String(r.updated_at),
  };
}

export function mapResearchJobRow(r: Record<string, unknown>): ResearchJob {
  let findings: ResearchFindings | null = null;
  if (typeof r.findings_json === 'string' && r.findings_json.length > 0) {
    try {
      findings = JSON.parse(r.findings_json) as ResearchFindings;
    } catch {
      findings = null;
    }
  }
  return {
    id: String(r.id),
    vehicleId: String(r.vehicle_id),
    status: String(r.status) as ResearchJob['status'],
    progress: Number(r.progress ?? 0),
    currentStep: String(r.current_step ?? ''),
    findings,
    errorMessage: (r.error_message as string | null) ?? null,
    startedAt: (r.started_at as string | null) ?? null,
    completedAt: (r.completed_at as string | null) ?? null,
    createdAt: String(r.created_at),
  };
}

// ---------- Helpers ----------

export function ensureIntervalsForVehicle(vehicle: Vehicle, db: DatabaseSync = getDb()): void {
  const templates = buildDefaultIntervalsForVehicle(vehicle.make, vehicle.fuelType);
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO service_intervals (
      id, vehicle_id, category, label, interval_months, interval_km, source, confidence, notes, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'default', 'estimate', ?, ?)
  `);
  for (const t of templates) {
    stmt.run(newId(), vehicle.id, t.category, t.label, t.intervalMonths, t.intervalKm, t.notes, now);
  }
}

export function seedDemoVehicleIfEmpty(db: DatabaseSync = getDb()): Vehicle | null {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM vehicles').get() as { cnt: number };
  if (countRow.cnt > 0) return null;
  return createDemoVehicle(db);
}

export function createDemoVehicle(db: DatabaseSync = getDb()): Vehicle {
  const now = new Date();
  const nowIso = now.toISOString();
  const fmtDate = (d: Date) => d.toISOString().slice(0, 10);
  const shiftMonths = (months: number) => {
    const d = new Date(now);
    d.setMonth(d.getMonth() + months);
    return d;
  };

  const vehicleId = newId();
  const demoMileage = 128450;

  db.prepare(`
    INSERT INTO vehicles (
      id, nickname, make, model, variant, hsn, tsn, vin, license_plate,
      first_registration, model_year, fuel_type, transmission, power_kw, displacement_cc,
      engine_code, color, current_mileage_km, annual_mileage_km, mileage_updated_at,
      purchase_date, insurance_info, workshop_name, workshop_phone, notes, is_demo,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(
    vehicleId,
    'Mein Golf (Beispiel)',
    'Volkswagen',
    'Golf VII',
    '2.0 TDI BMT Highline (150 PS)',
    '0603',
    'BQS',
    'WVWZZZAUZJP042817',
    'M-AW 2026',
    '2018-04-15',
    2018,
    'diesel',
    'dsg',
    110,
    1968,
    'CRLB',
    'Indiumgrau Metallic',
    demoMileage,
    16500,
    nowIso,
    '2021-06-10',
    'HUK24 · Vollkasko (SF 12)',
    'Meisterwerkstatt Müller Kfz',
    '+49 89 555 0192',
    'Beispiel-Fahrzeug zum Kennenlernen von Autowerk. Du kannst es jederzeit löschen oder direkt dein eigenes Auto anlegen.',
    nowIso,
    nowIso
  );

  const vehicleRow = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(vehicleId) as Record<string, unknown>;
  const vehicle = mapVehicleRow(vehicleRow);
  ensureIntervalsForVehicle(vehicle, db);

  // Odometer history
  const odoStmt = db.prepare(
    'INSERT INTO odometer_logs (id, vehicle_id, recorded_at, mileage_km, note) VALUES (?, ?, ?, ?, ?)'
  );
  odoStmt.run(newId(), vehicleId, fmtDate(shiftMonths(-18)), 103200, 'Ölservice & Inspektion');
  odoStmt.run(newId(), vehicleId, fmtDate(shiftMonths(-6)), 120100, 'Reifenwechsel');
  odoStmt.run(newId(), vehicleId, fmtDate(now), demoMileage, 'Aktueller Stand');

  // Maintenance records — tuned so user immediately sees realistic countdowns:
  // 1) Oil service done 21 months ago & 25,250 km ago -> due in ~3 months / ~4,750 km!
  const maintStmt = db.prepare(`
    INSERT INTO maintenance_records (
      id, vehicle_id, category, title, performed_at, mileage_km, cost_eur,
      workshop, oil_spec, parts_used, next_due_date, next_due_km, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  maintStmt.run(
    newId(),
    vehicleId,
    'oil_service',
    'LongLife Ölservice inkl. Ölfilter',
    fmtDate(shiftMonths(-21)),
    103200,
    245.5,
    'Meisterwerkstatt Müller Kfz',
    'Castrol Edge 5W-30 LL (VW 507 00)',
    'Ölfilter Mann HU 7020 z, Ablassschraube',
    null,
    null,
    'Intervall zurückgesetzt auf QI6 LongLife (30.000 km / 24 Monate)',
    nowIso
  );

  maintStmt.run(
    newId(),
    vehicleId,
    'inspection',
    'Große Inspektion mit Pollen- & Luftfilter',
    fmtDate(shiftMonths(-14)),
    111800,
    410.0,
    'Meisterwerkstatt Müller Kfz',
    null,
    'Innenraumfilter Aktivkohle, Luftfilter, Kraftstofffilter',
    null,
    null,
    'Ohne Befund, Fehlerspeicher leer.',
    nowIso
  );

  // Brake fluid overdue by ~2 months!
  maintStmt.run(
    newId(),
    vehicleId,
    'brake_fluid',
    'Bremsflüssigkeitswechsel DOT 4 LV',
    fmtDate(shiftMonths(-26)),
    96500,
    89.0,
    'Meisterwerkstatt Müller Kfz',
    null,
    'ATE SL.6 DOT 4',
    null,
    null,
    null,
    nowIso
  );

  // Brakes front replaced 39,000 km ago (getting close for pads!), rear replaced 18,000 km ago (good!)
  maintStmt.run(
    newId(),
    vehicleId,
    'brakes_front_pads',
    'Bremsbeläge Vorderachse gewechselt',
    fmtDate(shiftMonths(-28)),
    89400,
    220.0,
    'Meisterwerkstatt Müller Kfz',
    null,
    'ATE Ceramic Beläge VA',
    null,
    null,
    'Scheiben damals noch ca. 70 %',
    nowIso
  );
  maintStmt.run(
    newId(),
    vehicleId,
    'brakes_front_discs',
    'Bremsscheiben Vorderachse erneuert',
    fmtDate(shiftMonths(-44)),
    64000,
    380.0,
    'VW Autohaus Süd',
    null,
    'ATE PowerDisc 312 mm',
    null,
    null,
    null,
    nowIso
  );
  maintStmt.run(
    newId(),
    vehicleId,
    'brakes_rear_pads',
    'Bremsbeläge & Scheiben Hinterachse',
    fmtDate(shiftMonths(-13)),
    110400,
    340.0,
    'Meisterwerkstatt Müller Kfz',
    null,
    'Brembo Scheiben & Beläge HA',
    null,
    null,
    null,
    nowIso
  );
  maintStmt.run(
    newId(),
    vehicleId,
    'brakes_rear_discs',
    'Bremsscheiben Hinterachse erneuert',
    fmtDate(shiftMonths(-13)),
    110400,
    0,
    'Meisterwerkstatt Müller Kfz',
    null,
    'Im Paket mit Bremsbelägen HA getauscht',
    null,
    null,
    null,
    nowIso
  );

  // Tires:
  // 1) Winter tires mounted (since it's November!), DOT 3818 -> 8 years old! Exact warning user asked for!
  // 2) Summer tires stored in garage, DOT 1423 -> 3 years old, good tread!
  const tireStmt = db.prepare(`
    INSERT INTO tire_sets (
      id, vehicle_id, season, brand, model, size, dot_code, manufacture_year, manufacture_week,
      purchased_at, mounted_at, is_mounted, tread_depth_fl_mm, tread_depth_fr_mm, tread_depth_rl_mm,
      tread_depth_rr_mm, km_driven, pressure_front_bar, pressure_rear_bar, storage_location, notes,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const winterYear = now.getFullYear() - 8;
  const winterDot = `38${String(winterYear).slice(-2)}`;
  const summerYear = now.getFullYear() - 3;
  const summerDot = `14${String(summerYear).slice(-2)}`;

  tireStmt.run(
    newId(),
    vehicleId,
    'winter',
    'Continental',
    'WinterContact TS 860',
    '205/55 R16 91H',
    winterDot,
    winterYear,
    38,
    `${winterYear}-10-20`,
    fmtDate(shiftMonths(-1)),
    1,
    4.2,
    4.1,
    4.6,
    4.5,
    38500,
    2.4,
    2.3,
    'Aktuell am Fahrzeug montiert',
    'Gummi wirkt leicht hart – Alter im Blick behalten.',
    nowIso,
    nowIso
  );

  tireStmt.run(
    newId(),
    vehicleId,
    'sommer',
    'Michelin',
    'Primacy 4+',
    '225/45 R17 91W',
    summerDot,
    summerYear,
    14,
    `${summerYear}-04-12`,
    null,
    0,
    6.4,
    6.3,
    6.8,
    6.7,
    19200,
    2.5,
    2.4,
    'Garage (Felgenbaum)',
    'Sehr laufruhig, gleichmäßiges Ablaufbild.',
    nowIso,
    nowIso
  );

  // TÜV / HU: next due in 5 months!
  const nextTuv = shiftMonths(5);
  const lastTuv = new Date(nextTuv);
  lastTuv.setMonth(lastTuv.getMonth() - 24);
  const nextTuvYm = `${nextTuv.getFullYear()}-${String(nextTuv.getMonth() + 1).padStart(2, '0')}`;

  db.prepare(`
    INSERT INTO tuv_records (
      id, vehicle_id, inspection_date, next_due_date, mileage_km, inspector,
      result, au_included, cost_eur, defects_notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `).run(
    newId(),
    vehicleId,
    fmtDate(lastTuv),
    nextTuvYm,
    98400,
    'TÜV SÜD',
    'bestanden',
    152.0,
    'Ohne festgestellte Mängel bestanden.',
    nowIso
  );

  // Beispiel-Versicherung (realistische deutsche Kfz-Police mit Kilometer-Kontingent)
  const yearStart = `${now.getFullYear()}-01-01`;
  const nextYearStart = `${now.getFullYear() + 1}-01-01`;
  db.prepare(`
    INSERT INTO vehicle_insurance (
      id, vehicle_id, provider_name, policy_number, coverage_type,
      deductible_teilkasko_eur, deductible_vollkasko_eur, sf_class_haftpflicht, sf_class_vollkasko,
      premium_amount_eur, payment_interval, agreed_annual_km, km_period_start_date, km_period_start_mileage,
      contract_start_date, contract_renewal_date, cancellation_notice_days,
      address_street, address_zip_city, phone_general, phone_claims, email, agent_name, website,
      has_roadside_assistance, roadside_phone, notes, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId(),
    vehicleId,
    'HUK24 AG',
    'KFZ-24-8891402-7',
    'vollkasko',
    150,
    300,
    'SF 12',
    'SF 12',
    648.0,
    'jaehrlich',
    15000,
    yearStart,
    115800,
    '2021-06-10',
    nextYearStart,
    30,
    'Willi-Hussong-Straße 2',
    '96440 Coburg',
    '+49 9561 96-0',
    '+49 800 2485445',
    'service@huk24.de',
    'Online-Kundenservice',
    'https://www.huk24.de',
    1,
    '+49 800 2485445',
    'Inkl. Werkstattbindung, Schutzbrief und Rabattschutz.',
    nowIso
  );

  return vehicle;
}

export function mapInsuranceRow(r: Record<string, unknown>): VehicleInsurance {
  const covRaw = String(r.coverage_type ?? 'teilkasko');
  const coverageType: VehicleInsurance['coverageType'] =
    covRaw === 'haftpflicht' || covRaw === 'teilkasko' || covRaw === 'vollkasko'
      ? covRaw
      : 'teilkasko';

  const payRaw = String(r.payment_interval ?? 'jaehrlich');
  const paymentInterval: VehicleInsurance['paymentInterval'] =
    payRaw === 'monatlich' ||
    payRaw === 'vierteljaehrlich' ||
    payRaw === 'halbjaehrlich' ||
    payRaw === 'jaehrlich'
      ? payRaw
      : 'jaehrlich';

  return {
    id: String(r.id),
    vehicleId: String(r.vehicle_id),
    providerName: String(r.provider_name),
    policyNumber: (r.policy_number as string | null) ?? null,
    coverageType,
    deductibleTeilkaskoEur:
      r.deductible_teilkasko_eur != null ? Number(r.deductible_teilkasko_eur) : null,
    deductibleVollkaskoEur:
      r.deductible_vollkasko_eur != null ? Number(r.deductible_vollkasko_eur) : null,
    sfClassHaftpflicht: (r.sf_class_haftpflicht as string | null) ?? null,
    sfClassVollkasko: (r.sf_class_vollkasko as string | null) ?? null,
    premiumAmountEur: r.premium_amount_eur != null ? Number(r.premium_amount_eur) : null,
    paymentInterval,
    agreedAnnualKm: r.agreed_annual_km != null ? Number(r.agreed_annual_km) : null,
    kmPeriodStartDate: (r.km_period_start_date as string | null) ?? null,
    kmPeriodStartMileage:
      r.km_period_start_mileage != null ? Number(r.km_period_start_mileage) : null,
    contractStartDate: (r.contract_start_date as string | null) ?? null,
    contractRenewalDate: (r.contract_renewal_date as string | null) ?? null,
    cancellationNoticeDays:
      r.cancellation_notice_days != null ? Number(r.cancellation_notice_days) : 30,
    addressStreet: (r.address_street as string | null) ?? null,
    addressZipCity: (r.address_zip_city as string | null) ?? null,
    phoneGeneral: (r.phone_general as string | null) ?? null,
    phoneClaims: (r.phone_claims as string | null) ?? null,
    email: (r.email as string | null) ?? null,
    agentName: (r.agent_name as string | null) ?? null,
    website: (r.website as string | null) ?? null,
    hasRoadsideAssistance: Number(r.has_roadside_assistance ?? 0) === 1,
    roadsidePhone: (r.roadside_phone as string | null) ?? null,
    notes: (r.notes as string | null) ?? null,
    updatedAt: String(r.updated_at),
  };
}

export function mapDocumentRow(r: Record<string, unknown>): VehicleDocument {
  const folderRaw = String(r.folder ?? 'sonstiges');
  const folder: VehicleDocument['folder'] =
    folderRaw === 'tuv_berichte' || folderRaw === 'inspektion' || folderRaw === 'sonstiges'
      ? folderRaw
      : 'sonstiges';
  return {
    id: String(r.id),
    vehicleId: String(r.vehicle_id),
    folder,
    title: String(r.title),
    originalFilename: String(r.original_filename),
    mimeType: String(r.mime_type),
    fileSizeBytes: Number(r.file_size_bytes ?? 0),
    documentDate: (r.document_date as string | null) ?? null,
    maintenanceRecordId: (r.maintenance_record_id as string | null) ?? null,
    notes: (r.notes as string | null) ?? null,
    createdAt: String(r.created_at),
  };
}

export function exportAllData(db: DatabaseSync = getDb()) {
  return {
    exportedAt: new Date().toISOString(),
    app: 'Autowerk',
    version: 1,
    vehicles: db.prepare('SELECT * FROM vehicles').all(),
    odometerLogs: db.prepare('SELECT * FROM odometer_logs').all(),
    maintenanceRecords: db.prepare('SELECT * FROM maintenance_records').all(),
    tireSets: db.prepare('SELECT * FROM tire_sets').all(),
    tuvRecords: db.prepare('SELECT * FROM tuv_records').all(),
    serviceIntervals: db.prepare('SELECT * FROM service_intervals').all(),
    researchJobs: db.prepare('SELECT * FROM research_jobs').all(),
    documents: db.prepare('SELECT * FROM vehicle_documents').all(),
    insurance: db.prepare('SELECT * FROM vehicle_insurance').all(),
    settings: getSettings(db),
  };
}
