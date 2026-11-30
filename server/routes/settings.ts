import { Router } from 'express';
import { z } from 'zod';
import { exportAllData, getDb, getSettings, updateSettings } from '../db.js';

const router = Router();

const settingsPatchSchema = z.object({
  onlineResearchEnabled: z.boolean().optional(),
  autoResearchOnSave: z.boolean().optional(),
  homeAssistantApiToken: z.string().max(500).optional(),
  homeAssistantUrl: z.string().max(500).optional(),
  homeAssistantWebhookToken: z.string().max(1000).optional(),
  aiApiBaseUrl: z.string().max(500).optional(),
  aiApiKey: z.string().max(500).optional(),
  aiModel: z.string().max(200).optional(),
  defaultAnnualKm: z.coerce.number().int().min(1000).max(200_000).optional(),
  currency: z.string().trim().min(1).max(10).optional(),
});

// GET /api/settings
router.get('/settings', (_req, res) => {
  res.json(getSettings(getDb()));
});

// PUT /api/settings
router.put('/settings', (req, res) => {
  const parsed = settingsPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues.map((i) => i.message).join(' '),
    });
    return;
  }
  const updated = updateSettings(parsed.data, getDb());
  res.json(updated);
});

// GET /api/backup/export
router.get('/backup/export', (_req, res) => {
  res.json(exportAllData(getDb()));
});

function pick<T>(obj: Record<string, unknown>, snake: string, camel: string, fallback: T): T {
  const val = obj[snake] !== undefined ? obj[snake] : obj[camel];
  return (val !== undefined ? val : fallback) as T;
}

function asStrOrNull(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  return String(val);
}

function asNumOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function asBoolInt(val: unknown, fallback = 0): number {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'boolean') return val ? 1 : 0;
  return Number(val) ? 1 : 0;
}

// POST /api/backup/import
router.post('/backup/import', (req, res) => {
  const payload = req.body as Record<string, unknown> | null;
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.vehicles)) {
    res.status(400).json({
      error: 'Ungültiges Backup-Format: Es wird ein JSON-Objekt mit dem Feld „vehicles“ erwartet.',
    });
    return;
  }

  const db = getDb();
  const nowIso = new Date().toISOString();
  const vehicles = payload.vehicles as Array<Record<string, unknown>>;
  const odometerLogs = Array.isArray(payload.odometerLogs)
    ? (payload.odometerLogs as Array<Record<string, unknown>>)
    : [];
  const maintenanceRecords = Array.isArray(payload.maintenanceRecords)
    ? (payload.maintenanceRecords as Array<Record<string, unknown>>)
    : [];
  const tireSets = Array.isArray(payload.tireSets)
    ? (payload.tireSets as Array<Record<string, unknown>>)
    : [];
  const tuvRecords = Array.isArray(payload.tuvRecords)
    ? (payload.tuvRecords as Array<Record<string, unknown>>)
    : [];
  const serviceIntervals = Array.isArray(payload.serviceIntervals)
    ? (payload.serviceIntervals as Array<Record<string, unknown>>)
    : [];
  const researchJobs = Array.isArray(payload.researchJobs)
    ? (payload.researchJobs as Array<Record<string, unknown>>)
    : [];

  let importedVehicles = 0;

  db.exec('BEGIN TRANSACTION;');
  try {
    const vStmt = db.prepare(`
      INSERT OR REPLACE INTO vehicles (
        id, nickname, make, model, variant, hsn, tsn, vin, license_plate,
        first_registration, model_year, fuel_type, transmission, power_kw, displacement_cc,
        engine_code, color, current_mileage_km, annual_mileage_km, mileage_updated_at,
        purchase_date, insurance_info, workshop_name, workshop_phone, notes, is_demo,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const v of vehicles) {
      if (!v || typeof v !== 'object' || !v.id || !v.make || !v.model) continue;
      vStmt.run(
        String(v.id),
        asStrOrNull(v.nickname),
        String(v.make),
        String(v.model),
        asStrOrNull(v.variant),
        asStrOrNull(v.hsn),
        asStrOrNull(v.tsn),
        asStrOrNull(v.vin),
        asStrOrNull(pick(v, 'license_plate', 'licensePlate', null)),
        asStrOrNull(pick(v, 'first_registration', 'firstRegistration', null)),
        asNumOrNull(pick(v, 'model_year', 'modelYear', null)),
        String(pick(v, 'fuel_type', 'fuelType', 'benzin')),
        String(pick(v, 'transmission', 'transmission', 'schaltgetriebe')),
        asNumOrNull(pick(v, 'power_kw', 'powerKw', null)),
        asNumOrNull(pick(v, 'displacement_cc', 'displacementCc', null)),
        asStrOrNull(pick(v, 'engine_code', 'engineCode', null)),
        asStrOrNull(v.color),
        asNumOrNull(pick(v, 'current_mileage_km', 'currentMileageKm', 0)) ?? 0,
        asNumOrNull(pick(v, 'annual_mileage_km', 'annualMileageKm', 15000)) ?? 15000,
        String(pick(v, 'mileage_updated_at', 'mileageUpdatedAt', nowIso)),
        asStrOrNull(pick(v, 'purchase_date', 'purchaseDate', null)),
        asStrOrNull(pick(v, 'insurance_info', 'insuranceInfo', null)),
        asStrOrNull(pick(v, 'workshop_name', 'workshopName', null)),
        asStrOrNull(pick(v, 'workshop_phone', 'workshopPhone', null)),
        asStrOrNull(v.notes),
        asBoolInt(pick(v, 'is_demo', 'isDemo', 0), 0),
        String(pick(v, 'created_at', 'createdAt', nowIso)),
        String(pick(v, 'updated_at', 'updatedAt', nowIso))
      );
      importedVehicles++;
    }

    const odoStmt = db.prepare(`
      INSERT OR REPLACE INTO odometer_logs (id, vehicle_id, recorded_at, mileage_km, note)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const o of odometerLogs) {
      const id = asStrOrNull(o?.id);
      const vehicleId = asStrOrNull(pick(o, 'vehicle_id', 'vehicleId', null));
      if (!id || !vehicleId) continue;
      odoStmt.run(
        id,
        vehicleId,
        String(pick(o, 'recorded_at', 'recordedAt', nowIso.slice(0, 10))),
        asNumOrNull(pick(o, 'mileage_km', 'mileageKm', 0)) ?? 0,
        asStrOrNull(o.note)
      );
    }

    const maintStmt = db.prepare(`
      INSERT OR REPLACE INTO maintenance_records (
        id, vehicle_id, category, title, performed_at, mileage_km, cost_eur,
        workshop, oil_spec, parts_used, next_due_date, next_due_km, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const m of maintenanceRecords) {
      const id = asStrOrNull(m?.id);
      const vehicleId = asStrOrNull(pick(m, 'vehicle_id', 'vehicleId', null));
      if (!id || !vehicleId) continue;
      maintStmt.run(
        id,
        vehicleId,
        String(m.category ?? 'other'),
        String(m.title ?? 'Wartung'),
        String(pick(m, 'performed_at', 'performedAt', nowIso.slice(0, 10))),
        asNumOrNull(pick(m, 'mileage_km', 'mileageKm', null)),
        asNumOrNull(pick(m, 'cost_eur', 'costEur', null)),
        asStrOrNull(m.workshop),
        asStrOrNull(pick(m, 'oil_spec', 'oilSpec', null)),
        asStrOrNull(pick(m, 'parts_used', 'partsUsed', null)),
        asStrOrNull(pick(m, 'next_due_date', 'nextDueDate', null)),
        asNumOrNull(pick(m, 'next_due_km', 'nextDueKm', null)),
        asStrOrNull(m.notes),
        String(pick(m, 'created_at', 'createdAt', nowIso))
      );
    }

    const tireStmt = db.prepare(`
      INSERT OR REPLACE INTO tire_sets (
        id, vehicle_id, season, brand, model, size, dot_code, manufacture_year, manufacture_week,
        purchased_at, mounted_at, is_mounted, tread_depth_fl_mm, tread_depth_fr_mm, tread_depth_rl_mm,
        tread_depth_rr_mm, km_driven, pressure_front_bar, pressure_rear_bar, storage_location, notes,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const t of tireSets) {
      const id = asStrOrNull(t?.id);
      const vehicleId = asStrOrNull(pick(t, 'vehicle_id', 'vehicleId', null));
      if (!id || !vehicleId) continue;
      tireStmt.run(
        id,
        vehicleId,
        String(t.season ?? 'ganzjahr'),
        String(t.brand ?? 'Unbekannt'),
        asStrOrNull(t.model),
        String(t.size ?? ''),
        asStrOrNull(pick(t, 'dot_code', 'dotCode', null)),
        asNumOrNull(pick(t, 'manufacture_year', 'manufactureYear', null)),
        asNumOrNull(pick(t, 'manufacture_week', 'manufactureWeek', null)),
        asStrOrNull(pick(t, 'purchased_at', 'purchasedAt', null)),
        asStrOrNull(pick(t, 'mounted_at', 'mountedAt', null)),
        asBoolInt(pick(t, 'is_mounted', 'isMounted', 0), 0),
        asNumOrNull(pick(t, 'tread_depth_fl_mm', 'treadDepthFlMm', null)),
        asNumOrNull(pick(t, 'tread_depth_fr_mm', 'treadDepthFrMm', null)),
        asNumOrNull(pick(t, 'tread_depth_rl_mm', 'treadDepthRlMm', null)),
        asNumOrNull(pick(t, 'tread_depth_rr_mm', 'treadDepthRrMm', null)),
        asNumOrNull(pick(t, 'km_driven', 'kmDriven', null)),
        asNumOrNull(pick(t, 'pressure_front_bar', 'pressureFrontBar', null)),
        asNumOrNull(pick(t, 'pressure_rear_bar', 'pressureRearBar', null)),
        asStrOrNull(pick(t, 'storage_location', 'storageLocation', null)),
        asStrOrNull(t.notes),
        String(pick(t, 'created_at', 'createdAt', nowIso)),
        String(pick(t, 'updated_at', 'updatedAt', nowIso))
      );
    }

    const tuvStmt = db.prepare(`
      INSERT OR REPLACE INTO tuv_records (
        id, vehicle_id, inspection_date, next_due_date, mileage_km, inspector,
        result, au_included, cost_eur, defects_notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const tv of tuvRecords) {
      const id = asStrOrNull(tv?.id);
      const vehicleId = asStrOrNull(pick(tv, 'vehicle_id', 'vehicleId', null));
      if (!id || !vehicleId) continue;
      tuvStmt.run(
        id,
        vehicleId,
        String(pick(tv, 'inspection_date', 'inspectionDate', nowIso.slice(0, 10))),
        String(pick(tv, 'next_due_date', 'nextDueDate', nowIso.slice(0, 7))),
        asNumOrNull(pick(tv, 'mileage_km', 'mileageKm', null)),
        asStrOrNull(tv.inspector),
        String(tv.result ?? 'bestanden'),
        asBoolInt(pick(tv, 'au_included', 'auIncluded', 1), 1),
        asNumOrNull(pick(tv, 'cost_eur', 'costEur', null)),
        asStrOrNull(pick(tv, 'defects_notes', 'defectsNotes', null)),
        String(pick(tv, 'created_at', 'createdAt', nowIso))
      );
    }

    const ivStmt = db.prepare(`
      INSERT OR REPLACE INTO service_intervals (
        id, vehicle_id, category, label, interval_months, interval_km,
        source, confidence, notes, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const iv of serviceIntervals) {
      const id = asStrOrNull(iv?.id);
      const vehicleId = asStrOrNull(pick(iv, 'vehicle_id', 'vehicleId', null));
      if (!id || !vehicleId) continue;
      ivStmt.run(
        id,
        vehicleId,
        String(iv.category ?? 'other'),
        String(iv.label ?? 'Service'),
        asNumOrNull(pick(iv, 'interval_months', 'intervalMonths', null)),
        asNumOrNull(pick(iv, 'interval_km', 'intervalKm', null)),
        String(iv.source ?? 'default'),
        String(iv.confidence ?? 'estimate'),
        asStrOrNull(iv.notes),
        String(pick(iv, 'updated_at', 'updatedAt', nowIso))
      );
    }

    const rjStmt = db.prepare(`
      INSERT OR REPLACE INTO research_jobs (
        id, vehicle_id, status, progress, current_step, findings_json,
        error_message, started_at, completed_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const rj of researchJobs) {
      const id = asStrOrNull(rj?.id);
      const vehicleId = asStrOrNull(pick(rj, 'vehicle_id', 'vehicleId', null));
      if (!id || !vehicleId) continue;
      const findingsRaw = pick<unknown>(rj, 'findings_json', 'findings', null);
      const findingsJson =
        findingsRaw == null
          ? null
          : typeof findingsRaw === 'string'
          ? findingsRaw
          : JSON.stringify(findingsRaw);
      rjStmt.run(
        id,
        vehicleId,
        String(rj.status ?? 'completed'),
        asNumOrNull(rj.progress) ?? 100,
        String(pick(rj, 'current_step', 'currentStep', '')),
        findingsJson,
        asStrOrNull(pick(rj, 'error_message', 'errorMessage', null)),
        asStrOrNull(pick(rj, 'started_at', 'startedAt', null)),
        asStrOrNull(pick(rj, 'completed_at', 'completedAt', null)),
        String(pick(rj, 'created_at', 'createdAt', nowIso))
      );
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    const msg = err instanceof Error ? err.message : String(err);
    res.status(400).json({ error: `Import fehlgeschlagen: ${msg}` });
    return;
  }

  res.json({ importedVehicles });
});

export default router;
