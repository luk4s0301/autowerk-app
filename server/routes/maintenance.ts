import { Router } from 'express';
import { z } from 'zod';
import {
  getDb,
  mapIntervalRow,
  mapMaintenanceRow,
  mapTireSetRow,
  mapTuvRow,
  mapVehicleRow,
  newId,
} from '../db.js';
import { buildVehicleOverview, parseDotCode } from '../services/calculations.js';
import type { MaintenanceCategory } from '../../shared/types.js';

const router = Router();

const MAINTENANCE_CATEGORIES = [
  'oil_service',
  'inspection',
  'brake_fluid',
  'brakes_front_pads',
  'brakes_front_discs',
  'brakes_rear_pads',
  'brakes_rear_discs',
  'timing_belt',
  'spark_plugs',
  'air_filter',
  'cabin_filter',
  'fuel_filter',
  'ac_service',
  'transmission_oil',
  'battery',
  'tires',
  'tuv_hu',
  'repair',
  'other',
] as const;

const CATEGORY_LABELS: Record<MaintenanceCategory, string> = {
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
  transmission_oil: 'Getriebeöl',
  battery: 'Starterbatterie',
  tires: 'Reifen / Räder',
  tuv_hu: 'TÜV / HU',
  repair: 'Reparatur',
  other: 'Sonstiges',
};

const TIRE_SEASONS = ['sommer', 'winter', 'ganzjahr'] as const;
const TUV_RESULTS = [
  'bestanden',
  'geringe_maengel',
  'erhebliche_maengel',
  'nachpruefung',
] as const;

const optStr = z.preprocess(
  (v) => {
    if (v === undefined) return undefined;
    if (v === null) return null;
    if (typeof v === 'string') {
      const t = v.trim();
      return t.length === 0 ? null : t;
    }
    return v;
  },
  z.string().max(1000).nullable().optional()
);

const optInt = (min: number, max: number) =>
  z.preprocess(
    (v) => {
      if (v === undefined) return undefined;
      if (v === null || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? Math.round(n) : v;
    },
    z.number().int().min(min).max(max).nullable().optional()
  );

const optFloat = (min: number, max: number) =>
  z.preprocess(
    (v) => {
      if (v === undefined) return undefined;
      if (v === null || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : v;
    },
    z.number().min(min).max(max).nullable().optional()
  );

const maintenanceSchema = z.object({
  category: z.enum(MAINTENANCE_CATEGORIES),
  title: z.string().trim().min(1, 'Bitte Titel der Wartung angeben.').max(200),
  performedAt: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum bitte im Format JJJJ-MM-TT angeben.'),
  mileageKm: optInt(0, 5_000_000),
  costEur: optFloat(0, 1_000_000),
  workshop: optStr,
  oilSpec: optStr,
  partsUsed: optStr,
  nextDueDate: optStr,
  nextDueKm: optInt(0, 5_000_000),
  notes: optStr,
});

const updateMaintenanceSchema = maintenanceSchema.partial();

const intervalUpdateSchema = z.object({
  intervalMonths: optInt(1, 240),
  intervalKm: optInt(1000, 500_000),
  label: z.string().trim().min(1).max(120).optional(),
  notes: optStr,
});

const tireSetSchema = z.object({
  season: z.enum(TIRE_SEASONS),
  brand: z.string().trim().min(1, 'Bitte Reifenmarke angeben.').max(120),
  model: optStr,
  size: z.string().trim().min(1, 'Bitte Reifengröße angeben (z. B. 205/55 R16).').max(60),
  dotCode: optStr,
  manufactureYear: optInt(1980, 2040),
  manufactureWeek: optInt(1, 53),
  purchasedAt: optStr,
  mountedAt: optStr,
  isMounted: z.boolean().optional().default(false),
  treadDepthFlMm: optFloat(0, 15),
  treadDepthFrMm: optFloat(0, 15),
  treadDepthRlMm: optFloat(0, 15),
  treadDepthRrMm: optFloat(0, 15),
  kmDriven: optInt(0, 500_000),
  pressureFrontBar: optFloat(0.5, 6),
  pressureRearBar: optFloat(0.5, 6),
  storageLocation: optStr,
  notes: optStr,
});

const updateTireSetSchema = tireSetSchema.partial();

const tuvSchema = z.object({
  inspectionDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Prüfdatum bitte im Format JJJJ-MM-TT angeben.'),
  nextDueDate: z.string().trim().min(6, 'Nächste Fälligkeit bitte im Format JJJJ-MM angeben.'),
  mileageKm: optInt(0, 5_000_000),
  inspector: optStr,
  result: z.enum(TUV_RESULTS).default('bestanden'),
  auIncluded: z.boolean().optional().default(true),
  costEur: optFloat(0, 10_000),
  defectsNotes: optStr,
});

function formatZodError(err: z.ZodError): string {
  return err.issues.map((i) => i.message).join(' ');
}

function normalizeYearMonth(input: string): string | null {
  const trimmed = input.trim();
  // YYYY-MM or YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}`;
  }
  // MM/YYYY or MM.YYYY
  const deMatch = trimmed.match(/^(0?[1-9]|1[0-2])[./](\d{4})$/);
  if (deMatch) {
    return `${deMatch[2]}-${deMatch[1].padStart(2, '0')}`;
  }
  return null;
}

// ---------- Maintenance Records ----------

// POST /api/vehicles/:id/maintenance
router.post('/vehicles/:id/maintenance', (req, res) => {
  const db = getDb();
  const vehicleId = req.params.id;
  const vRow = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(vehicleId) as
    | Record<string, unknown>
    | undefined;
  if (!vRow) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }

  const parsed = maintenanceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const vehicle = mapVehicleRow(vRow);
  const d = parsed.data;
  const id = newId();
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO maintenance_records (
      id, vehicle_id, category, title, performed_at, mileage_km, cost_eur,
      workshop, oil_spec, parts_used, next_due_date, next_due_km, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    vehicleId,
    d.category,
    d.title,
    d.performedAt,
    d.mileageKm ?? null,
    d.costEur ?? null,
    d.workshop ?? null,
    d.oilSpec ?? null,
    d.partsUsed ?? null,
    d.nextDueDate ?? null,
    d.nextDueKm ?? null,
    d.notes ?? null,
    nowIso
  );

  // If mileageKm exceeds current vehicle mileage, keep vehicle mileage in sync
  if (d.mileageKm != null && d.mileageKm > vehicle.currentMileageKm) {
    db.prepare(
      'UPDATE vehicles SET current_mileage_km = ?, mileage_updated_at = ?, updated_at = ? WHERE id = ?'
    ).run(d.mileageKm, nowIso, nowIso, vehicleId);
    db.prepare(
      'INSERT INTO odometer_logs (id, vehicle_id, recorded_at, mileage_km, note) VALUES (?, ?, ?, ?, ?)'
    ).run(newId(), vehicleId, d.performedAt, d.mileageKm, d.title);
  }

  const recRow = db.prepare('SELECT * FROM maintenance_records WHERE id = ?').get(id) as Record<
    string,
    unknown
  >;
  const record = mapMaintenanceRow(recRow);
  const overview = buildVehicleOverview(vehicleId, db);
  res.status(201).json({ record, overview });
});

// PUT /api/maintenance/:recordId
router.put('/maintenance/:recordId', (req, res) => {
  const db = getDb();
  const recordId = req.params.recordId;
  const existingRow = db.prepare('SELECT * FROM maintenance_records WHERE id = ?').get(recordId) as
    | Record<string, unknown>
    | undefined;
  if (!existingRow) {
    res.status(404).json({ error: 'Wartungseintrag nicht gefunden.' });
    return;
  }

  const parsed = updateMaintenanceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const d = parsed.data;
  const updates: string[] = [];
  const params: Array<string | number | null> = [];
  const setField = (col: string, val: string | number | null | undefined) => {
    if (val !== undefined) {
      updates.push(`${col} = ?`);
      params.push(val);
    }
  };

  setField('category', d.category);
  setField('title', d.title);
  setField('performed_at', d.performedAt);
  setField('mileage_km', d.mileageKm);
  setField('cost_eur', d.costEur);
  setField('workshop', d.workshop);
  setField('oil_spec', d.oilSpec);
  setField('parts_used', d.partsUsed);
  setField('next_due_date', d.nextDueDate);
  setField('next_due_km', d.nextDueKm);
  setField('notes', d.notes);

  if (updates.length > 0) {
    params.push(recordId);
    db.prepare(`UPDATE maintenance_records SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  }

  const updatedRow = db.prepare('SELECT * FROM maintenance_records WHERE id = ?').get(recordId) as Record<
    string,
    unknown
  >;
  res.json({ record: mapMaintenanceRow(updatedRow) });
});

// DELETE /api/maintenance/:recordId
router.delete('/maintenance/:recordId', (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM maintenance_records WHERE id = ?').run(req.params.recordId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Wartungseintrag nicht gefunden.' });
    return;
  }
  res.json({ deleted: true });
});

// ---------- Service Intervals ----------

// PUT /api/vehicles/:id/intervals/:category
router.put('/vehicles/:id/intervals/:category', (req, res) => {
  const db = getDb();
  const vehicleId = req.params.id;
  const categoryParse = z.enum(MAINTENANCE_CATEGORIES).safeParse(req.params.category);
  if (!categoryParse.success) {
    res.status(400).json({ error: 'Ungültige Wartungskategorie.' });
    return;
  }
  const category = categoryParse.data;

  const vRow = db.prepare('SELECT id FROM vehicles WHERE id = ?').get(vehicleId);
  if (!vRow) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }

  const parsed = intervalUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const d = parsed.data;
  const nowIso = new Date().toISOString();
  const existing = db
    .prepare('SELECT * FROM service_intervals WHERE vehicle_id = ? AND category = ?')
    .get(vehicleId, category) as Record<string, unknown> | undefined;

  if (existing) {
    db.prepare(`
      UPDATE service_intervals
      SET label = ?, interval_months = ?, interval_km = ?, source = 'user_custom', confidence = 'high', notes = ?, updated_at = ?
      WHERE id = ?
    `).run(
      d.label ?? String(existing.label),
      d.intervalMonths ?? null,
      d.intervalKm ?? null,
      d.notes !== undefined ? d.notes : ((existing.notes as string | null) ?? null),
      nowIso,
      String(existing.id)
    );
  } else {
    db.prepare(`
      INSERT INTO service_intervals (
        id, vehicle_id, category, label, interval_months, interval_km, source, confidence, notes, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'user_custom', 'high', ?, ?)
    `).run(
      newId(),
      vehicleId,
      category,
      d.label ?? CATEGORY_LABELS[category],
      d.intervalMonths ?? null,
      d.intervalKm ?? null,
      d.notes ?? null,
      nowIso
    );
  }

  const updated = db
    .prepare('SELECT * FROM service_intervals WHERE vehicle_id = ? AND category = ?')
    .get(vehicleId, category) as Record<string, unknown>;
  const overview = buildVehicleOverview(vehicleId, db);
  res.json({ interval: mapIntervalRow(updated), overview });
});

// ---------- Tire Sets ----------

// POST /api/vehicles/:id/tires
router.post('/vehicles/:id/tires', (req, res) => {
  const db = getDb();
  const vehicleId = req.params.id;
  const vRow = db.prepare('SELECT id FROM vehicles WHERE id = ?').get(vehicleId);
  if (!vRow) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }

  const parsed = tireSetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const d = parsed.data;
  const nowIso = new Date().toISOString();
  const parsedDot = parseDotCode(d.dotCode);
  const manufactureYear = d.manufactureYear ?? parsedDot.year;
  const manufactureWeek = d.manufactureWeek ?? parsedDot.week;

  if (d.isMounted) {
    db.prepare('UPDATE tire_sets SET is_mounted = 0, updated_at = ? WHERE vehicle_id = ?').run(
      nowIso,
      vehicleId
    );
  }

  const id = newId();
  db.prepare(`
    INSERT INTO tire_sets (
      id, vehicle_id, season, brand, model, size, dot_code, manufacture_year, manufacture_week,
      purchased_at, mounted_at, is_mounted, tread_depth_fl_mm, tread_depth_fr_mm, tread_depth_rl_mm,
      tread_depth_rr_mm, km_driven, pressure_front_bar, pressure_rear_bar, storage_location, notes,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    vehicleId,
    d.season,
    d.brand,
    d.model ?? null,
    d.size,
    d.dotCode ?? null,
    manufactureYear,
    manufactureWeek,
    d.purchasedAt ?? null,
    d.mountedAt ?? (d.isMounted ? nowIso.slice(0, 10) : null),
    d.isMounted ? 1 : 0,
    d.treadDepthFlMm ?? null,
    d.treadDepthFrMm ?? null,
    d.treadDepthRlMm ?? null,
    d.treadDepthRrMm ?? null,
    d.kmDriven ?? null,
    d.pressureFrontBar ?? null,
    d.pressureRearBar ?? null,
    d.storageLocation ?? null,
    d.notes ?? null,
    nowIso,
    nowIso
  );

  const row = db.prepare('SELECT * FROM tire_sets WHERE id = ?').get(id) as Record<string, unknown>;
  const tireSet = mapTireSetRow(row);
  const overview = buildVehicleOverview(vehicleId, db);
  res.status(201).json({ tireSet, overview });
});

// PUT /api/tires/:tireId
router.put('/tires/:tireId', (req, res) => {
  const db = getDb();
  const tireId = req.params.tireId;
  const existingRow = db.prepare('SELECT * FROM tire_sets WHERE id = ?').get(tireId) as
    | Record<string, unknown>
    | undefined;
  if (!existingRow) {
    res.status(404).json({ error: 'Reifensatz nicht gefunden.' });
    return;
  }

  const parsed = updateTireSetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const d = parsed.data;
  const nowIso = new Date().toISOString();
  const vehicleId = String(existingRow.vehicle_id);

  // Auto-parse DOT if dotCode changed and explicit year/week not supplied
  let autoYear = d.manufactureYear;
  let autoWeek = d.manufactureWeek;
  if (d.dotCode !== undefined) {
    const parsedDot = parseDotCode(d.dotCode);
    if (autoYear === undefined) autoYear = parsedDot.year;
    if (autoWeek === undefined) autoWeek = parsedDot.week;
  }

  if (d.isMounted === true) {
    db.prepare(
      'UPDATE tire_sets SET is_mounted = 0, updated_at = ? WHERE vehicle_id = ? AND id != ?'
    ).run(nowIso, vehicleId, tireId);
  }

  const updates: string[] = [];
  const params: Array<string | number | null> = [];
  const setField = (col: string, val: string | number | null | undefined) => {
    if (val !== undefined) {
      updates.push(`${col} = ?`);
      params.push(val);
    }
  };

  setField('season', d.season);
  setField('brand', d.brand);
  setField('model', d.model);
  setField('size', d.size);
  setField('dot_code', d.dotCode);
  setField('manufacture_year', autoYear);
  setField('manufacture_week', autoWeek);
  setField('purchased_at', d.purchasedAt);
  setField('mounted_at', d.mountedAt);
  if (d.isMounted !== undefined) {
    setField('is_mounted', d.isMounted ? 1 : 0);
  }
  setField('tread_depth_fl_mm', d.treadDepthFlMm);
  setField('tread_depth_fr_mm', d.treadDepthFrMm);
  setField('tread_depth_rl_mm', d.treadDepthRlMm);
  setField('tread_depth_rr_mm', d.treadDepthRrMm);
  setField('km_driven', d.kmDriven);
  setField('pressure_front_bar', d.pressureFrontBar);
  setField('pressure_rear_bar', d.pressureRearBar);
  setField('storage_location', d.storageLocation);
  setField('notes', d.notes);

  updates.push('updated_at = ?');
  params.push(nowIso, tireId);

  db.prepare(`UPDATE tire_sets SET ${updates.join(', ')} WHERE id = ?`).run(...params);

  const updatedRow = db.prepare('SELECT * FROM tire_sets WHERE id = ?').get(tireId) as Record<
    string,
    unknown
  >;
  res.json({ tireSet: mapTireSetRow(updatedRow) });
});

// POST /api/tires/:tireId/mount
router.post('/tires/:tireId/mount', (req, res) => {
  const db = getDb();
  const tireId = req.params.tireId;
  const existingRow = db.prepare('SELECT * FROM tire_sets WHERE id = ?').get(tireId) as
    | Record<string, unknown>
    | undefined;
  if (!existingRow) {
    res.status(404).json({ error: 'Reifensatz nicht gefunden.' });
    return;
  }

  const vehicleId = String(existingRow.vehicle_id);
  const nowIso = new Date().toISOString();

  db.prepare('UPDATE tire_sets SET is_mounted = 0, updated_at = ? WHERE vehicle_id = ?').run(
    nowIso,
    vehicleId
  );
  db.prepare(
    'UPDATE tire_sets SET is_mounted = 1, mounted_at = ?, updated_at = ? WHERE id = ?'
  ).run(nowIso.slice(0, 10), nowIso, tireId);

  const updatedRow = db.prepare('SELECT * FROM tire_sets WHERE id = ?').get(tireId) as Record<
    string,
    unknown
  >;
  res.json({ tireSet: mapTireSetRow(updatedRow) });
});

// DELETE /api/tires/:tireId
router.delete('/tires/:tireId', (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM tire_sets WHERE id = ?').run(req.params.tireId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Reifensatz nicht gefunden.' });
    return;
  }
  res.json({ deleted: true });
});

// ---------- TÜV / HU Records ----------

// POST /api/vehicles/:id/tuv
router.post('/vehicles/:id/tuv', (req, res) => {
  const db = getDb();
  const vehicleId = req.params.id;
  const vRow = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(vehicleId) as
    | Record<string, unknown>
    | undefined;
  if (!vRow) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }

  const parsed = tuvSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const d = parsed.data;
  const normalizedNextDue = normalizeYearMonth(d.nextDueDate);
  if (!normalizedNextDue) {
    res.status(400).json({
      error: 'Nächste TÜV-Fälligkeit bitte im Format JJJJ-MM (z. B. 2027-04) angeben.',
    });
    return;
  }

  const vehicle = mapVehicleRow(vRow);
  const id = newId();
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO tuv_records (
      id, vehicle_id, inspection_date, next_due_date, mileage_km, inspector,
      result, au_included, cost_eur, defects_notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    vehicleId,
    d.inspectionDate,
    normalizedNextDue,
    d.mileageKm ?? null,
    d.inspector ?? null,
    d.result,
    d.auIncluded ? 1 : 0,
    d.costEur ?? null,
    d.defectsNotes ?? null,
    nowIso
  );

  if (d.mileageKm != null && d.mileageKm > vehicle.currentMileageKm) {
    db.prepare(
      'UPDATE vehicles SET current_mileage_km = ?, mileage_updated_at = ?, updated_at = ? WHERE id = ?'
    ).run(d.mileageKm, nowIso, nowIso, vehicleId);
    db.prepare(
      'INSERT INTO odometer_logs (id, vehicle_id, recorded_at, mileage_km, note) VALUES (?, ?, ?, ?, ?)'
    ).run(newId(), vehicleId, d.inspectionDate, d.mileageKm, 'HU/AU Hauptuntersuchung');
  }

  const row = db.prepare('SELECT * FROM tuv_records WHERE id = ?').get(id) as Record<
    string,
    unknown
  >;
  const record = mapTuvRow(row);
  const overview = buildVehicleOverview(vehicleId, db);
  res.status(201).json({ record, overview });
});

// DELETE /api/tuv/:tuvId
router.delete('/tuv/:tuvId', (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM tuv_records WHERE id = ?').run(req.params.tuvId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'TÜV-Eintrag nicht gefunden.' });
    return;
  }
  res.json({ deleted: true });
});

export default router;
