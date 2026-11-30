import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import {
  createDemoVehicle,
  ensureIntervalsForVehicle,
  getDb,
  getDocumentsDir,
  getSettings,
  mapDocumentRow,
  mapIntervalRow,
  mapMaintenanceRow,
  mapResearchJobRow,
  mapTireSetRow,
  mapTuvRow,
  mapVehicleRow,
  newId,
} from '../db.js';
import { buildVehicleOverview } from '../services/calculations.js';
import { enqueueResearchJob, quickLookupVehicle } from '../services/researchWorker.js';
import type { ResearchJob } from '../../shared/types.js';

const router = Router();

const FUEL_TYPES = [
  'benzin',
  'diesel',
  'hybrid',
  'plugin_hybrid',
  'elektro',
  'lpg',
  'cng',
] as const;

const TRANSMISSION_TYPES = [
  'schaltgetriebe',
  'automatik',
  'dsg',
  'cvt',
  'e_antrieb',
] as const;

const optStr = z.preprocess(
  (v) => {
    if (v === undefined) return undefined;
    if (v === null) return null;
    if (typeof v === 'string') {
      const trimmed = v.trim();
      return trimmed.length === 0 ? null : trimmed;
    }
    return v;
  },
  z.string().max(500).nullable().optional()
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

const createVehicleSchema = z.object({
  nickname: optStr,
  make: z.string().trim().min(1, 'Bitte Hersteller angeben.').max(120),
  model: z.string().trim().min(1, 'Bitte Modell angeben.').max(120),
  variant: optStr,
  hsn: optStr,
  tsn: optStr,
  vin: optStr,
  licensePlate: optStr,
  firstRegistration: optStr,
  modelYear: optInt(1950, 2040),
  fuelType: z.enum(FUEL_TYPES).default('benzin'),
  transmission: z.enum(TRANSMISSION_TYPES).default('schaltgetriebe'),
  powerKw: optInt(1, 2000),
  displacementCc: optInt(0, 12000),
  engineCode: optStr,
  color: optStr,
  currentMileageKm: z.preprocess(
    (v) => (v === undefined || v === null || v === '' ? 0 : Number(v)),
    z.number().int().min(0, 'Kilometerstand darf nicht negativ sein.').max(5_000_000)
  ),
  annualMileageKm: z.preprocess(
    (v) => (v === undefined || v === null || v === '' ? undefined : Number(v)),
    z.number().int().min(500).max(200_000).optional()
  ),
  purchaseDate: optStr,
  insuranceInfo: optStr,
  workshopName: optStr,
  workshopPhone: optStr,
  notes: optStr,
});

const updateVehicleSchema = createVehicleSchema.partial();

const mileageSchema = z.object({
  mileageKm: z.coerce
    .number()
    .int()
    .min(0, 'Kilometerstand darf nicht negativ sein.')
    .max(5_000_000),
  note: optStr,
});

const lookupSchema = z.object({
  hsn: z.string().max(16).optional(),
  tsn: z.string().max(16).optional(),
  vin: z.string().max(32).optional(),
});

function formatZodError(err: z.ZodError): string {
  return err.issues.map((i) => i.message).join(' ');
}

function normalizeUpper(val?: string | null): string | null {
  if (!val) return null;
  const trimmed = val.trim().toUpperCase();
  return trimmed.length > 0 ? trimmed : null;
}

// GET /api/vehicles
router.get('/vehicles', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM vehicles ORDER BY is_demo ASC, created_at DESC')
    .all() as Array<Record<string, unknown>>;
  const vehicles = rows.map(mapVehicleRow);
  const overviews = vehicles
    .map((v) => buildVehicleOverview(v.id, db))
    .filter((o): o is NonNullable<typeof o> => o !== null);

  res.json({ vehicles, overviews });
});

// POST /api/vehicles/seed-demo
router.post('/vehicles/seed-demo', (_req, res) => {
  const db = getDb();
  const vehicle = createDemoVehicle(db);
  const overview = buildVehicleOverview(vehicle.id, db);
  res.status(201).json({ vehicle, overview });
});

// POST /api/vehicles
router.post('/vehicles', (req, res) => {
  const parsed = createVehicleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const db = getDb();
  const settings = getSettings(db);
  const data = parsed.data;
  const id = newId();
  const nowIso = new Date().toISOString();
  const annualMileageKm = data.annualMileageKm ?? settings.defaultAnnualKm ?? 15000;

  const hsn = data.hsn ? data.hsn.replace(/\D/g, '').padStart(4, '0').slice(0, 4) : null;
  const tsn = data.tsn ? data.tsn.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) : null;
  const vin = data.vin ? data.vin.toUpperCase().replace(/[^A-Z0-9]/g, '') : null;
  const licensePlate = normalizeUpper(data.licensePlate);

  db.prepare(`
    INSERT INTO vehicles (
      id, nickname, make, model, variant, hsn, tsn, vin, license_plate,
      first_registration, model_year, fuel_type, transmission, power_kw, displacement_cc,
      engine_code, color, current_mileage_km, annual_mileage_km, mileage_updated_at,
      purchase_date, insurance_info, workshop_name, workshop_phone, notes, is_demo,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(
    id,
    data.nickname ?? null,
    data.make,
    data.model,
    data.variant ?? null,
    hsn,
    tsn,
    vin,
    licensePlate,
    data.firstRegistration ?? null,
    data.modelYear ?? null,
    data.fuelType,
    data.transmission,
    data.powerKw ?? null,
    data.displacementCc ?? null,
    data.engineCode ?? null,
    data.color ?? null,
    data.currentMileageKm,
    annualMileageKm,
    nowIso,
    data.purchaseDate ?? null,
    data.insuranceInfo ?? null,
    data.workshopName ?? null,
    data.workshopPhone ?? null,
    data.notes ?? null,
    nowIso,
    nowIso
  );

  const vRow = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id) as Record<string, unknown>;
  const vehicle = mapVehicleRow(vRow);

  ensureIntervalsForVehicle(vehicle, db);

  db.prepare(
    'INSERT INTO odometer_logs (id, vehicle_id, recorded_at, mileage_km, note) VALUES (?, ?, ?, ?, ?)'
  ).run(newId(), id, nowIso.slice(0, 10), vehicle.currentMileageKm, 'Fahrzeug angelegt');

  let researchJob: ResearchJob | undefined;
  if (settings.onlineResearchEnabled && settings.autoResearchOnSave) {
    researchJob = enqueueResearchJob(id, db);
  }

  const overview = buildVehicleOverview(id, db);
  res.status(201).json({ vehicle, overview, researchJob });
});

// GET /api/vehicles/:id/overview
router.get('/vehicles/:id/overview', (req, res) => {
  const db = getDb();
  const overview = buildVehicleOverview(req.params.id, db);
  if (!overview) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }
  res.json(overview);
});

// GET /api/vehicles/:id/details
router.get('/vehicles/:id/details', (req, res) => {
  const db = getDb();
  const id = req.params.id;
  const overview = buildVehicleOverview(id, db);
  if (!overview) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }

  const maintenance = (
    db
      .prepare('SELECT * FROM maintenance_records WHERE vehicle_id = ? ORDER BY performed_at DESC, created_at DESC')
      .all(id) as Array<Record<string, unknown>>
  ).map(mapMaintenanceRow);

  const tires = (
    db
      .prepare('SELECT * FROM tire_sets WHERE vehicle_id = ? ORDER BY is_mounted DESC, updated_at DESC')
      .all(id) as Array<Record<string, unknown>>
  ).map(mapTireSetRow);

  const tuv = (
    db
      .prepare('SELECT * FROM tuv_records WHERE vehicle_id = ? ORDER BY inspection_date DESC, created_at DESC')
      .all(id) as Array<Record<string, unknown>>
  ).map(mapTuvRow);

  const intervals = (
    db
      .prepare('SELECT * FROM service_intervals WHERE vehicle_id = ? ORDER BY category ASC')
      .all(id) as Array<Record<string, unknown>>
  ).map(mapIntervalRow);

  const odometerLogs = (
    db
      .prepare('SELECT * FROM odometer_logs WHERE vehicle_id = ? ORDER BY recorded_at DESC, rowid DESC')
      .all(id) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    recordedAt: String(r.recorded_at),
    mileageKm: Number(r.mileage_km),
    note: (r.note as string | null) ?? null,
  }));

  const researchJobs = (
    db
      .prepare('SELECT * FROM research_jobs WHERE vehicle_id = ? ORDER BY created_at DESC')
      .all(id) as Array<Record<string, unknown>>
  ).map(mapResearchJobRow);

  const documents = (
    db
      .prepare(
        'SELECT * FROM vehicle_documents WHERE vehicle_id = ? ORDER BY COALESCE(document_date, created_at) DESC, created_at DESC'
      )
      .all(id) as Array<Record<string, unknown>>
  ).map(mapDocumentRow);

  res.json({
    overview,
    maintenance,
    tires,
    tuv,
    intervals,
    odometerLogs,
    researchJobs,
    documents,
  });
});

// PUT /api/vehicles/:id
router.put('/vehicles/:id', (req, res) => {
  const db = getDb();
  const id = req.params.id;
  const existingRow = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existingRow) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }

  const parsed = updateVehicleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const data = parsed.data;
  const nowIso = new Date().toISOString();
  const updates: string[] = [];
  const params: Array<string | number | null> = [];

  const setField = (col: string, val: string | number | null | undefined) => {
    if (val !== undefined) {
      updates.push(`${col} = ?`);
      params.push(val);
    }
  };

  setField('nickname', data.nickname);
  setField('make', data.make);
  setField('model', data.model);
  setField('variant', data.variant);
  if (data.hsn !== undefined) {
    setField('hsn', data.hsn ? data.hsn.replace(/\D/g, '').padStart(4, '0').slice(0, 4) : null);
  }
  if (data.tsn !== undefined) {
    setField('tsn', data.tsn ? data.tsn.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) : null);
  }
  if (data.vin !== undefined) {
    setField('vin', data.vin ? data.vin.toUpperCase().replace(/[^A-Z0-9]/g, '') : null);
  }
  if (data.licensePlate !== undefined) {
    setField('license_plate', normalizeUpper(data.licensePlate));
  }
  setField('first_registration', data.firstRegistration);
  setField('model_year', data.modelYear);
  setField('fuel_type', data.fuelType);
  setField('transmission', data.transmission);
  setField('power_kw', data.powerKw);
  setField('displacement_cc', data.displacementCc);
  setField('engine_code', data.engineCode);
  setField('color', data.color);
  if (data.currentMileageKm !== undefined) {
    setField('current_mileage_km', data.currentMileageKm);
    setField('mileage_updated_at', nowIso);
  }
  setField('annual_mileage_km', data.annualMileageKm);
  setField('purchase_date', data.purchaseDate);
  setField('insurance_info', data.insuranceInfo);
  setField('workshop_name', data.workshopName);
  setField('workshop_phone', data.workshopPhone);
  setField('notes', data.notes);

  updates.push('updated_at = ?');
  params.push(nowIso, id);

  db.prepare(`UPDATE vehicles SET ${updates.join(', ')} WHERE id = ?`).run(...params);

  const updatedRow = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id) as Record<
    string,
    unknown
  >;
  const vehicle = mapVehicleRow(updatedRow);

  if (data.make !== undefined || data.fuelType !== undefined) {
    ensureIntervalsForVehicle(vehicle, db);
  }

  const overview = buildVehicleOverview(id, db);
  res.json({ vehicle, overview });
});

// DELETE /api/vehicles/:id
router.delete('/vehicles/:id', (req, res) => {
  const db = getDb();
  const id = req.params.id;
  const result = db.prepare('DELETE FROM vehicles WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }
  const vehicleDocsDir = path.join(getDocumentsDir(), id);
  if (fs.existsSync(vehicleDocsDir)) {
    try {
      fs.rmSync(vehicleDocsDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
  }
  res.json({ deleted: true });
});

// POST /api/vehicles/:id/mileage
router.post('/vehicles/:id/mileage', (req, res) => {
  const db = getDb();
  const id = req.params.id;
  const existingRow = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existingRow) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }

  const parsed = mileageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const existing = mapVehicleRow(existingRow);
  const { mileageKm, note } = parsed.data;
  const now = new Date();
  const nowIso = now.toISOString();

  // Gently estimate annualMileageKm if there is an older odometer entry >= 30 days ago with lower km
  let newAnnualKm = existing.annualMileageKm;
  const olderLogs = db
    .prepare('SELECT recorded_at, mileage_km FROM odometer_logs WHERE vehicle_id = ? ORDER BY recorded_at ASC')
    .all(id) as Array<{ recorded_at: string; mileage_km: number }>;

  for (const log of olderLogs) {
    const logDate = new Date(
      log.recorded_at.length === 10 ? `${log.recorded_at}T12:00:00Z` : log.recorded_at
    );
    if (Number.isNaN(logDate.getTime())) continue;
    const daysDiff = (now.getTime() - logDate.getTime()) / 86_400_000;
    if (daysDiff >= 30 && mileageKm > log.mileage_km) {
      const projected = ((mileageKm - log.mileage_km) / daysDiff) * 365;
      const blended = Math.round(existing.annualMileageKm * 0.35 + projected * 0.65);
      newAnnualKm = Math.max(2000, Math.min(80000, blended));
      break;
    }
  }

  db.prepare(`
    UPDATE vehicles
    SET current_mileage_km = ?, annual_mileage_km = ?, mileage_updated_at = ?, updated_at = ?
    WHERE id = ?
  `).run(mileageKm, newAnnualKm, nowIso, nowIso, id);

  db.prepare(
    'INSERT INTO odometer_logs (id, vehicle_id, recorded_at, mileage_km, note) VALUES (?, ?, ?, ?, ?)'
  ).run(newId(), id, nowIso.slice(0, 10), mileageKm, note ?? 'Kilometerstand aktualisiert');

  const updatedRow = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id) as Record<
    string,
    unknown
  >;
  const vehicle = mapVehicleRow(updatedRow);
  const overview = buildVehicleOverview(id, db);
  res.json({ vehicle, overview });
});

// POST /api/lookup
router.post('/lookup', async (req, res, next) => {
  try {
    const parsed = lookupSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const result = await quickLookupVehicle(parsed.data);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
