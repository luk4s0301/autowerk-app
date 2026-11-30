import { Router } from 'express';
import { z } from 'zod';
import { getDb, mapInsuranceRow, newId } from '../db.js';
import { buildVehicleOverview } from '../services/calculations.js';

const router = Router();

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

const optNum = (min: number, max: number) =>
  z.preprocess(
    (v) => {
      if (v === undefined) return undefined;
      if (v === null || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : v;
    },
    z.number().min(min).max(max).nullable().optional()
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

const insuranceSchema = z.object({
  providerName: z.string().trim().min(1, 'Bitte Versicherungsgesellschaft angeben.').max(180),
  policyNumber: optStr,
  coverageType: z.enum(['haftpflicht', 'teilkasko', 'vollkasko']).default('teilkasko'),
  deductibleTeilkaskoEur: optNum(0, 50000),
  deductibleVollkaskoEur: optNum(0, 50000),
  sfClassHaftpflicht: optStr,
  sfClassVollkasko: optStr,
  premiumAmountEur: optNum(0, 100000),
  paymentInterval: z
    .enum(['monatlich', 'vierteljaehrlich', 'halbjaehrlich', 'jaehrlich'])
    .default('jaehrlich'),
  agreedAnnualKm: optInt(500, 300000),
  kmPeriodStartDate: optStr,
  kmPeriodStartMileage: optInt(0, 5000000),
  contractStartDate: optStr,
  contractRenewalDate: optStr,
  cancellationNoticeDays: optInt(0, 365),
  addressStreet: optStr,
  addressZipCity: optStr,
  phoneGeneral: optStr,
  phoneClaims: optStr,
  email: optStr,
  agentName: optStr,
  website: optStr,
  hasRoadsideAssistance: z.boolean().optional().default(false),
  roadsidePhone: optStr,
  notes: z.preprocess(
    (v) => {
      if (v === undefined) return undefined;
      if (v === null) return null;
      if (typeof v === 'string') {
        const trimmed = v.trim();
        return trimmed.length === 0 ? null : trimmed;
      }
      return v;
    },
    z.string().max(2000).nullable().optional()
  ),
});

// GET /api/vehicles/:id/insurance
router.get('/vehicles/:id/insurance', (req, res) => {
  const db = getDb();
  const vehicleId = req.params.id;
  const exists = db.prepare('SELECT id FROM vehicles WHERE id = ?').get(vehicleId);
  if (!exists) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }

  const row = db
    .prepare('SELECT * FROM vehicle_insurance WHERE vehicle_id = ?')
    .get(vehicleId) as Record<string, unknown> | undefined;

  res.json({ insurance: row ? mapInsuranceRow(row) : null });
});

// PUT /api/vehicles/:id/insurance
router.put('/vehicles/:id/insurance', (req, res) => {
  const db = getDb();
  const vehicleId = req.params.id;
  const exists = db.prepare('SELECT id FROM vehicles WHERE id = ?').get(vehicleId);
  if (!exists) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }

  const parsed = insuranceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues.map((i) => i.message).join(' ') });
    return;
  }

  const d = parsed.data;
  const nowIso = new Date().toISOString();
  const existing = db
    .prepare('SELECT id FROM vehicle_insurance WHERE vehicle_id = ?')
    .get(vehicleId) as { id: string } | undefined;

  const recordId = existing?.id ?? newId();

  db.prepare(`
    INSERT INTO vehicle_insurance (
      id, vehicle_id, provider_name, policy_number, coverage_type,
      deductible_teilkasko_eur, deductible_vollkasko_eur, sf_class_haftpflicht, sf_class_vollkasko,
      premium_amount_eur, payment_interval, agreed_annual_km, km_period_start_date, km_period_start_mileage,
      contract_start_date, contract_renewal_date, cancellation_notice_days,
      address_street, address_zip_city, phone_general, phone_claims, email, agent_name, website,
      has_roadside_assistance, roadside_phone, notes, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(vehicle_id) DO UPDATE SET
      provider_name = excluded.provider_name,
      policy_number = excluded.policy_number,
      coverage_type = excluded.coverage_type,
      deductible_teilkasko_eur = excluded.deductible_teilkasko_eur,
      deductible_vollkasko_eur = excluded.deductible_vollkasko_eur,
      sf_class_haftpflicht = excluded.sf_class_haftpflicht,
      sf_class_vollkasko = excluded.sf_class_vollkasko,
      premium_amount_eur = excluded.premium_amount_eur,
      payment_interval = excluded.payment_interval,
      agreed_annual_km = excluded.agreed_annual_km,
      km_period_start_date = excluded.km_period_start_date,
      km_period_start_mileage = excluded.km_period_start_mileage,
      contract_start_date = excluded.contract_start_date,
      contract_renewal_date = excluded.contract_renewal_date,
      cancellation_notice_days = excluded.cancellation_notice_days,
      address_street = excluded.address_street,
      address_zip_city = excluded.address_zip_city,
      phone_general = excluded.phone_general,
      phone_claims = excluded.phone_claims,
      email = excluded.email,
      agent_name = excluded.agent_name,
      website = excluded.website,
      has_roadside_assistance = excluded.has_roadside_assistance,
      roadside_phone = excluded.roadside_phone,
      notes = excluded.notes,
      updated_at = excluded.updated_at
  `).run(
    recordId,
    vehicleId,
    d.providerName,
    d.policyNumber ?? null,
    d.coverageType,
    d.deductibleTeilkaskoEur ?? null,
    d.deductibleVollkaskoEur ?? null,
    d.sfClassHaftpflicht ?? null,
    d.sfClassVollkasko ?? null,
    d.premiumAmountEur ?? null,
    d.paymentInterval,
    d.agreedAnnualKm ?? null,
    d.kmPeriodStartDate ?? null,
    d.kmPeriodStartMileage ?? null,
    d.contractStartDate ?? null,
    d.contractRenewalDate ?? null,
    d.cancellationNoticeDays ?? 30,
    d.addressStreet ?? null,
    d.addressZipCity ?? null,
    d.phoneGeneral ?? null,
    d.phoneClaims ?? null,
    d.email ?? null,
    d.agentName ?? null,
    d.website ?? null,
    d.hasRoadsideAssistance ? 1 : 0,
    d.roadsidePhone ?? null,
    d.notes ?? null,
    nowIso
  );

  // Synchronisiere kurzes Zusammenfassungsfeld am Fahrzeug für Abwärtskompatibilität
  const covLabel =
    d.coverageType === 'vollkasko'
      ? 'Vollkasko'
      : d.coverageType === 'teilkasko'
      ? 'Teilkasko'
      : 'Haftpflicht';
  const summaryBits = [d.providerName, covLabel, d.sfClassVollkasko || d.sfClassHaftpflicht].filter(
    Boolean
  );
  db.prepare('UPDATE vehicles SET insurance_info = ?, updated_at = ? WHERE id = ?').run(
    summaryBits.join(' · '),
    nowIso,
    vehicleId
  );

  const savedRow = db
    .prepare('SELECT * FROM vehicle_insurance WHERE vehicle_id = ?')
    .get(vehicleId) as Record<string, unknown>;
  const overview = buildVehicleOverview(vehicleId, db);

  res.json({
    insurance: mapInsuranceRow(savedRow),
    overview,
  });
});

// DELETE /api/vehicles/:id/insurance
router.delete('/vehicles/:id/insurance', (req, res) => {
  const db = getDb();
  const vehicleId = req.params.id;
  db.prepare('DELETE FROM vehicle_insurance WHERE vehicle_id = ?').run(vehicleId);
  db.prepare('UPDATE vehicles SET insurance_info = NULL, updated_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    vehicleId
  );
  const overview = buildVehicleOverview(vehicleId, db);
  res.json({ deleted: true, overview });
});

export default router;
