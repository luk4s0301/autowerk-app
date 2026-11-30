import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type {
  DocumentFolder,
  NetworkInfo,
  TireSet,
  TuvRecord,
  Vehicle,
  VehicleDocument,
  VehicleInsurance,
  VehicleOverview,
} from '../shared/types.js';
import {
  createDemoVehicle,
  initDb,
  newId,
  setDbForTests,
} from './db.js';
import {
  decodeVinLocally,
  lookupHsn,
  lookupHsnTsn,
} from './data/hsnDatabase.js';
import {
  buildVehicleOverview,
  calculateInsuranceStatus,
  calculateTireAnalyses,
  calculateTuvStatus,
  getStvzoPlaketteColor,
  parseDotCode,
} from './services/calculations.js';
import {
  buildHomeAssistantSensors,
  generateHomeAssistantYaml,
} from './services/homeAssistant.js';
import { applyResearchJobToIntervals } from './services/researchWorker.js';
import { createApp } from './index.js';

function makeBaseVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  const nowIso = '2026-11-15T12:00:00.000Z';
  return {
    id: 'veh-test-1',
    nickname: 'Test-Golf',
    make: 'Volkswagen',
    model: 'Golf VII',
    variant: '2.0 TDI',
    hsn: '0603',
    tsn: 'BQS',
    vin: 'WVWZZZAUZJP042817',
    licensePlate: 'M-AW 2026',
    firstRegistration: '2018-04-15',
    modelYear: 2018,
    fuelType: 'diesel',
    transmission: 'dsg',
    powerKw: 110,
    displacementCc: 1968,
    engineCode: 'CRLB',
    color: 'Grau',
    currentMileageKm: 120000,
    annualMileageKm: 15000,
    mileageUpdatedAt: nowIso,
    purchaseDate: null,
    insuranceInfo: null,
    workshopName: null,
    workshopPhone: null,
    notes: null,
    isDemo: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    ...overrides,
  };
}

function makeTireSet(overrides: Partial<TireSet> = {}): TireSet {
  const nowIso = '2026-11-15T12:00:00.000Z';
  return {
    id: 'tire-1',
    vehicleId: 'veh-test-1',
    season: 'winter',
    brand: 'Continental',
    model: 'WinterContact TS 870',
    size: '205/55 R16 91H',
    dotCode: '3423',
    manufactureYear: 2023,
    manufactureWeek: 34,
    purchasedAt: null,
    mountedAt: '2026-10-15',
    isMounted: true,
    treadDepthFlMm: 6.5,
    treadDepthFrMm: 6.4,
    treadDepthRlMm: 6.8,
    treadDepthRrMm: 6.7,
    kmDriven: 12000,
    pressureFrontBar: 2.4,
    pressureRearBar: 2.3,
    storageLocation: null,
    notes: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    ...overrides,
  };
}

describe('parseDotCode', () => {
  it('parses standard 4-digit DOT codes and prefixed DOT strings', () => {
    assert.deepEqual(parseDotCode('3818'), { week: 38, year: 2018 });
    assert.deepEqual(parseDotCode('0521'), { week: 5, year: 2021 });
    assert.deepEqual(parseDotCode('DOT 6U7K 1423'), { week: 14, year: 2023 });
  });

  it('handles century edge cases for older 1990s tires', () => {
    assert.deepEqual(parseDotCode('3498'), { week: 34, year: 1998 });
    assert.deepEqual(parseDotCode('1295'), { week: 12, year: 1995 });
  });

  it('returns nulls for invalid or empty inputs', () => {
    assert.deepEqual(parseDotCode(null), { week: null, year: null });
    assert.deepEqual(parseDotCode(''), { week: null, year: null });
    assert.deepEqual(parseDotCode('12'), { week: null, year: null });
    assert.deepEqual(parseDotCode('0022'), { week: null, year: null });
    assert.deepEqual(parseDotCode('5422'), { week: null, year: null });
    assert.deepEqual(parseDotCode('ABCD'), { week: null, year: null });
  });
});

describe('getStvzoPlaketteColor', () => {
  it('cycles through all 6 official StVZO HU plaque colors (2026 = Blau)', () => {
    assert.equal(getStvzoPlaketteColor(2025).name, 'Orange');
    assert.equal(getStvzoPlaketteColor(2026).name, 'Blau');
    assert.equal(getStvzoPlaketteColor(2027).name, 'Gelb');
    assert.equal(getStvzoPlaketteColor(2028).name, 'Braun');
    assert.equal(getStvzoPlaketteColor(2029).name, 'Rosa');
    assert.equal(getStvzoPlaketteColor(2030).name, 'Grün');
    // Cycle repeats every 6 years
    assert.equal(getStvzoPlaketteColor(2031).name, 'Orange');
    assert.equal(getStvzoPlaketteColor(2032).name, 'Blau');
  });

  it('handles null year gracefully', () => {
    assert.equal(getStvzoPlaketteColor(null).name, 'Unbekannt');
  });
});

describe('HSN / TSN / FIN local lookup', () => {
  it('resolves known HSN with and without leading zeros', () => {
    const vw = lookupHsn('0603');
    assert.ok(vw);
    assert.equal(vw.manufacturer, 'Volkswagen');

    const bmwPadded = lookupHsn('5');
    assert.ok(bmwPadded);
    assert.equal(bmwPadded.manufacturer, 'BMW');

    assert.equal(lookupHsn('9999'), null);
    assert.equal(lookupHsn(null), null);
  });

  it('resolves popular HSN+TSN combinations case-insensitively', () => {
    const golf = lookupHsnTsn('0603', 'bqs');
    assert.ok(golf);
    assert.equal(golf.make, 'Volkswagen');
    assert.equal(golf.model, 'Golf VII');
    assert.equal(golf.powerKw, 110);
    assert.equal(golf.fuelType, 'diesel');

    assert.equal(lookupHsnTsn('0603', 'ZZZ'), null);
  });

  it('decodes valid 17-character VINs and rejects invalid VINs', () => {
    const decoded = decodeVinLocally('WVWZZZAUZJP042817');
    assert.equal(decoded.validFormat, true);
    assert.equal(decoded.wmi, 'WVW');
    assert.equal(decoded.manufacturer, 'Volkswagen');
    assert.equal(decoded.modelYear, 2018);

    assert.equal(decodeVinLocally('SHORT123').validFormat, false);
    // I, O, Q are disallowed in ISO 3779 VINs
    assert.equal(decodeVinLocally('WVWZZZAUZIO042817').validFormat, false);
  });
});

describe('calculateTireAnalyses', () => {
  const novDate = new Date('2026-11-15T12:00:00Z');
  const julDate = new Date('2026-07-15T12:00:00Z');

  it('warns when tires are 8 years old', () => {
    const [res] = calculateTireAnalyses(
      [
        makeTireSet({
          dotCode: '1018',
          manufactureYear: 2018,
          manufactureWeek: 10,
        }),
      ],
      novDate
    );
    assert.equal(res.severity, 'warning');
    assert.ok(res.ageYears != null && res.ageYears >= 8 && res.ageYears < 10);
    assert.match(res.recommendation, /8 Jahren/);
  });

  it('marks 10-year-old tires as urgent', () => {
    const [res] = calculateTireAnalyses(
      [
        makeTireSet({
          dotCode: '1016',
          manufactureYear: 2016,
          manufactureWeek: 10,
        }),
      ],
      novDate
    );
    assert.equal(res.severity, 'urgent');
    assert.ok(res.ageYears != null && res.ageYears >= 10);
    assert.match(res.recommendation, /10 Jahren/);
  });

  it('marks critically low tread depth as urgent', () => {
    const [res] = calculateTireAnalyses(
      [
        makeTireSet({
          treadDepthFlMm: 1.7,
          treadDepthFrMm: 2.0,
          treadDepthRlMm: 3.1,
          treadDepthRrMm: 3.0,
        }),
      ],
      novDate
    );
    assert.equal(res.severity, 'urgent');
    assert.equal(res.minTreadMm, 1.7);
    assert.match(res.recommendation, /1,6 mm/);
  });

  it('detects seasonal mismatch according to O-bis-O rule', () => {
    // Mounted summer tires in November -> mismatch warning
    const [summerInWinter] = calculateTireAnalyses(
      [makeTireSet({ season: 'sommer', isMounted: true })],
      novDate
    );
    assert.equal(summerInWinter.seasonalMismatch, true);
    assert.equal(summerInWinter.severity, 'warning');

    // Mounted winter tires in July -> mismatch warning
    const [winterInSummer] = calculateTireAnalyses(
      [makeTireSet({ season: 'winter', isMounted: true })],
      julDate
    );
    assert.equal(winterInSummer.seasonalMismatch, true);
    assert.equal(winterInSummer.severity, 'warning');

    // All-season tires in November -> no mismatch
    const [allSeason] = calculateTireAnalyses(
      [makeTireSet({ season: 'ganzjahr', isMounted: true })],
      novDate
    );
    assert.equal(allSeason.seasonalMismatch, false);
    assert.equal(allSeason.severity, 'ok');
  });
});

describe('calculateTuvStatus', () => {
  const vehicle = makeBaseVehicle();
  const now = new Date('2026-11-15T12:00:00Z');

  const makeTuv = (nextDueDate: string): TuvRecord => ({
    id: 'tuv-1',
    vehicleId: vehicle.id,
    inspectionDate: '2024-11-10',
    nextDueDate,
    mileageKm: 100000,
    inspector: 'TÜV SÜD',
    result: 'bestanden',
    auIncluded: true,
    costEur: 150,
    defectsNotes: null,
    createdAt: '2024-11-10T10:00:00Z',
  });

  it('returns ok when TÜV is well in the future', () => {
    const status = calculateTuvStatus(vehicle, [makeTuv('2027-09')], now);
    assert.equal(status.severity, 'ok');
    assert.equal(status.dueYear, 2027);
    assert.equal(status.dueMonth, 9);
    assert.equal(status.plaketteColorName, getStvzoPlaketteColor(2027).name);
    assert.ok((status.daysRemaining ?? 0) > 120);
  });

  it('returns warning when TÜV is due within 45 days', () => {
    const nearDueNow = new Date('2026-11-20T12:00:00Z');
    const status = calculateTuvStatus(vehicle, [makeTuv('2026-12')], nearDueNow);
    assert.equal(status.severity, 'warning');
    assert.ok((status.daysRemaining ?? 999) <= 45 && (status.daysRemaining ?? -1) >= 0);
  });

  it('returns urgent when TÜV is overdue', () => {
    const status = calculateTuvStatus(vehicle, [makeTuv('2026-09')], now);
    assert.equal(status.severity, 'urgent');
    assert.ok((status.daysRemaining ?? 0) < 0);
    assert.match(status.recommendation, /überfällig/i);
  });
});

describe('In-memory SQLite DB, buildVehicleOverview & Home Assistant integration', () => {
  afterEach(() => {
    setDbForTests(null);
  });

  it('builds complete VehicleOverview, Home Assistant sensors & YAML from demo vehicle', () => {
    const db = initDb(':memory:');
    setDbForTests(db);

    const demo = createDemoVehicle(db);
    const overview = buildVehicleOverview(demo.id, db);
    assert.ok(overview);
    assert.equal(overview.vehicle.make, 'Volkswagen');
    assert.equal(overview.vehicle.hsn, '0603');
    assert.equal(overview.vehicle.tsn, 'BQS');
    assert.ok(overview.healthScore >= 15 && overview.healthScore <= 100);
    assert.ok(overview.alerts.length >= 2);
    assert.ok(overview.assistantSummary.length > 20);

    // Brake fluid is seeded 26 months ago -> overdue urgent alert
    const brakeFluidAlert = overview.alerts.find(
      (a) => a.area === 'brakes' && a.severity === 'urgent'
    );
    assert.ok(brakeFluidAlert, 'Expected overdue brake fluid alert on demo vehicle');

    // Winter tires are seeded 8 years old -> tire warning
    const oldTire = overview.tireAnalyses.find((t) => t.season === 'winter');
    assert.ok(oldTire);
    assert.ok((oldTire.ageYears ?? 0) >= 7.5);

    // Home Assistant sensors
    const sensors = buildHomeAssistantSensors(overview);
    assert.equal(sensors.vehicle_id, demo.id);
    assert.equal(sensors.slug, 'm_aw_2026');
    assert.equal(sensors.health_score, overview.healthScore);
    assert.equal(sensors.service_needed, true);
    assert.equal(sensors.current_mileage_km, demo.currentMileageKm);
    assert.ok(sensors.days_until_tuv != null);

    // Home Assistant YAML generator
    const yamlBundle = generateHomeAssistantYaml(
      overview,
      'http://192.168.178.50:3140',
      'my-secret-token'
    );
    assert.equal(
      yamlBundle.endpointUrl,
      `http://192.168.178.50:3140/api/ha/vehicles/${demo.id}/sensors`
    );
    assert.match(yamlBundle.yaml, /Authorization: "Bearer my-secret-token"/);
    assert.match(yamlBundle.yaml, /autowerk_m_aw_2026_health/);
    assert.match(yamlBundle.dashboardYaml, /sensor\.autowerk_m_aw_2026_zustand/);
  });

  it('respects user_custom intervals during applyResearchJobToIntervals unless force=true', () => {
    const db = initDb(':memory:');
    setDbForTests(db);
    const demo = createDemoVehicle(db);

    // Mark oil_service as user_custom with 10,000 km / 12 months
    db.prepare(`
      UPDATE service_intervals
      SET interval_km = 10000, interval_months = 12, source = 'user_custom', confidence = 'high'
      WHERE vehicle_id = ? AND category = 'oil_service'
    `).run(demo.id);

    // Insert a completed research job proposing 30,000 km / 24 months
    const jobId = newId();
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO research_jobs (
        id, vehicle_id, status, progress, current_step, findings_json, created_at, completed_at
      ) VALUES (?, ?, 'completed', 100, 'Fertig', ?, ?, ?)
    `).run(
      jobId,
      demo.id,
      JSON.stringify({
        oilIntervalKm: 30000,
        oilIntervalMonths: 24,
        oilSpec: 'VW 507 00',
        inspectionIntervalKm: 30000,
        inspectionIntervalMonths: 24,
        brakeFluidIntervalMonths: 24,
        summaryText: 'Test summary',
        confidence: 'high',
        onlineVerified: true,
        sources: [],
        researchedAt: nowIso,
      }),
      nowIso,
      nowIso
    );

    // Without force: user_custom oil_service must stay intact
    applyResearchJobToIntervals(demo.id, jobId, false, db);
    const oilProtected = db
      .prepare("SELECT interval_km, source FROM service_intervals WHERE vehicle_id = ? AND category = 'oil_service'")
      .get(demo.id) as { interval_km: number; source: string };
    assert.equal(oilProtected.interval_km, 10000);
    assert.equal(oilProtected.source, 'user_custom');

    // With force=true: oil_service is updated from research
    applyResearchJobToIntervals(demo.id, jobId, true, db);
    const oilForced = db
      .prepare("SELECT interval_km, source FROM service_intervals WHERE vehicle_id = ? AND category = 'oil_service'")
      .get(demo.id) as { interval_km: number; source: string };
    assert.equal(oilForced.interval_km, 30000);
    assert.equal(oilForced.source, 'online_research');
  });

  it('serves API endpoints cleanly via createApp() including HA token guard and backup roundtrip', async () => {
    const db = initDb(':memory:');
    setDbForTests(db);
    const demo = createDemoVehicle(db);

    const app = createApp();
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const port = (server.address() as AddressInfo).port;
      const base = `http://127.0.0.1:${port}`;

      // 1) Health endpoint
      const healthRes = await fetch(`${base}/api/health`);
      assert.equal(healthRes.status, 200);
      const healthJson = (await healthRes.json()) as { status: string; version: string };
      assert.equal(healthJson.status, 'ok');

      // 2) Vehicle details endpoint
      const detailsRes = await fetch(`${base}/api/vehicles/${demo.id}/details`);
      assert.equal(detailsRes.status, 200);
      const details = (await detailsRes.json()) as {
        overview: { vehicle: Vehicle };
        odometerLogs: Array<{ mileageKm: number }>;
      };
      assert.equal(details.overview.vehicle.id, demo.id);
      assert.ok(details.odometerLogs.length >= 3);

      // 3) Configure HA API token and verify Bearer enforcement
      const putSettingsRes = await fetch(`${base}/api/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ homeAssistantApiToken: 'top-secret-ha' }),
      });
      assert.equal(putSettingsRes.status, 200);

      const unauthHa = await fetch(`${base}/api/ha/summary`);
      assert.equal(unauthHa.status, 401);

      const authHa = await fetch(`${base}/api/ha/summary`, {
        headers: { Authorization: 'Bearer top-secret-ha' },
      });
      assert.equal(authHa.status, 200);
      const haSummary = (await authHa.json()) as { vehicle_count: number };
      assert.equal(haSummary.vehicle_count, 1);

      // 4) Backup export & import roundtrip
      const exportRes = await fetch(`${base}/api/backup/export`);
      assert.equal(exportRes.status, 200);
      const backupPayload = (await exportRes.json()) as Record<string, unknown>;

      const importRes = await fetch(`${base}/api/backup/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(backupPayload),
      });
      assert.equal(importRes.status, 200);
      const importJson = (await importRes.json()) as { importedVehicles: number };
      assert.equal(importJson.importedVehicles, 1);

      // 5) Maintenance record with higher mileage syncs vehicle currentMileageKm
      const maintRes = await fetch(`${base}/api/vehicles/${demo.id}/maintenance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'oil_service',
          title: 'Frischer Ölwechsel',
          performedAt: '2026-11-28',
          mileageKm: demo.currentMileageKm + 1500,
          costEur: 210,
        }),
      });
      assert.equal(maintRes.status, 201);
      const maintJson = (await maintRes.json()) as {
        overview: { vehicle: Vehicle };
      };
      assert.equal(maintJson.overview.vehicle.currentMileageKm, demo.currentMileageKm + 1500);

      // 6) Tire creation auto-parses DOT code & enforces single mounted set
      const tireRes = await fetch(`${base}/api/vehicles/${demo.id}/tires`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          season: 'ganzjahr',
          brand: 'Michelin',
          model: 'CrossClimate 2',
          size: '205/55 R16 94V',
          dotCode: '2224',
          isMounted: true,
        }),
      });
      assert.equal(tireRes.status, 201);
      const tireJson = (await tireRes.json()) as {
        tireSet: TireSet;
        overview: { tireAnalyses: Array<{ tireSetId: string; isMounted: boolean }> };
      };
      assert.equal(tireJson.tireSet.manufactureYear, 2024);
      assert.equal(tireJson.tireSet.manufactureWeek, 22);
      const mountedCount = tireJson.overview.tireAnalyses.filter((t) => t.isMounted).length;
      assert.equal(mountedCount, 1);

      // 7) TÜV creation normalizes YYYY-MM-DD -> YYYY-MM
      const tuvRes = await fetch(`${base}/api/vehicles/${demo.id}/tuv`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inspectionDate: '2026-11-28',
          nextDueDate: '2028-11-30',
          inspector: 'DEKRA',
          result: 'bestanden',
        }),
      });
      assert.equal(tuvRes.status, 201);
      const tuvJson = (await tuvRes.json()) as { record: TuvRecord };
      assert.equal(tuvJson.record.nextDueDate, '2028-11');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('Documents Service-Ordner & Network Info API', () => {
  afterEach(() => {
    setDbForTests(null);
  });

  it('handles PDF upload, listing, moving/renaming, file download, deletion, and network-info QR', async () => {
    const prevDataDir = process.env.AUTOWERK_DATA_DIR;
    const osTmp = os.tmpdir();
    const tmpBase = osTmp.split(path.sep).some((seg) => seg.startsWith('.'))
      ? process.cwd()
      : osTmp;
    const tmpDir = fs.mkdtempSync(path.join(tmpBase, 'autowerk-docs-test-'));
    process.env.AUTOWERK_DATA_DIR = tmpDir;

    const db = initDb(':memory:');
    setDbForTests(db);
    const demo = createDemoVehicle(db);

    const app = createApp();
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const port = (server.address() as AddressInfo).port;
      const base = `http://127.0.0.1:${port}`;

      // 1) Upload a real %PDF-1.4 binary via FormData into folder "tuv_berichte"
      const pdfBytes = Buffer.from(
        '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n',
        'utf8'
      );
      const formData = new FormData();
      formData.append(
        'file',
        new Blob([pdfBytes], { type: 'application/pdf' }),
        'HU-Bericht-2026.pdf'
      );
      formData.append('folder', 'tuv_berichte');
      formData.append('title', 'TÜV HU-Bericht 2026');
      formData.append('documentDate', '2026-11-28');
      formData.append('notes', 'Ohne Mängel bestanden');

      const uploadRes = await fetch(`${base}/api/vehicles/${demo.id}/documents`, {
        method: 'POST',
        body: formData,
      });
      assert.equal(uploadRes.status, 201);
      const uploadJson = (await uploadRes.json()) as { document: VehicleDocument };
      const doc = uploadJson.document;
      assert.ok(doc.id);
      assert.equal(doc.vehicleId, demo.id);
      assert.equal(doc.folder, 'tuv_berichte');
      assert.equal(doc.title, 'TÜV HU-Bericht 2026');
      assert.equal(doc.mimeType, 'application/pdf');
      assert.equal(doc.fileSizeBytes, pdfBytes.length);
      assert.equal(doc.documentDate, '2026-11-28');
      assert.equal(doc.notes, 'Ohne Mängel bestanden');

      const initialDiskPath = path.join(
        tmpDir,
        'documents',
        demo.id,
        'tuv_berichte',
        `${doc.id}.pdf`
      );
      assert.equal(fs.existsSync(initialDiskPath), true, 'Uploaded PDF must exist on disk');

      // 2) List documents & verify counts + inclusion in /details
      const listRes = await fetch(`${base}/api/vehicles/${demo.id}/documents`);
      assert.equal(listRes.status, 200);
      const listJson = (await listRes.json()) as {
        documents: VehicleDocument[];
        counts: Record<DocumentFolder, number>;
      };
      assert.equal(listJson.counts.tuv_berichte, 1);
      assert.equal(listJson.counts.inspektion, 0);
      assert.equal(listJson.counts.sonstiges, 0);
      assert.equal(listJson.documents.length, 1);
      assert.equal(listJson.documents[0].id, doc.id);

      const detailsRes = await fetch(`${base}/api/vehicles/${demo.id}/details`);
      assert.equal(detailsRes.status, 200);
      const detailsJson = (await detailsRes.json()) as { documents: VehicleDocument[] };
      assert.ok(Array.isArray(detailsJson.documents));
      assert.equal(detailsJson.documents.length, 1);
      assert.equal(detailsJson.documents[0].id, doc.id);

      // 3) Move to "inspektion" & rename via PUT /api/documents/:docId, then verify download
      const updateRes = await fetch(`${base}/api/documents/${doc.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folder: 'inspektion',
          title: 'Inspektionsnachweis 2026',
        }),
      });
      assert.equal(updateRes.status, 200);
      const updateJson = (await updateRes.json()) as { document: VehicleDocument };
      assert.equal(updateJson.document.folder, 'inspektion');
      assert.equal(updateJson.document.title, 'Inspektionsnachweis 2026');

      const movedDiskPath = path.join(
        tmpDir,
        'documents',
        demo.id,
        'inspektion',
        `${doc.id}.pdf`
      );
      assert.equal(fs.existsSync(initialDiskPath), false, 'Old path should no longer exist after move');
      assert.equal(fs.existsSync(movedDiskPath), true, 'Moved PDF must exist in inspektion folder');

      const fileRes = await fetch(`${base}/api/documents/${doc.id}/file`);
      assert.equal(fileRes.status, 200);
      assert.match(fileRes.headers.get('content-type') ?? '', /application\/pdf/i);
      const downloadedBytes = Buffer.from(await fileRes.arrayBuffer());
      assert.equal(Buffer.compare(downloadedBytes, pdfBytes), 0, 'Downloaded PDF bytes must match');

      const afterMoveList = (await (
        await fetch(`${base}/api/vehicles/${demo.id}/documents`)
      ).json()) as { counts: Record<DocumentFolder, number> };
      assert.equal(afterMoveList.counts.tuv_berichte, 0);
      assert.equal(afterMoveList.counts.inspektion, 1);

      // 4) Delete via DELETE /api/documents/:docId & verify DB + file removal
      const deleteRes = await fetch(`${base}/api/documents/${doc.id}`, {
        method: 'DELETE',
      });
      assert.equal(deleteRes.status, 200);
      const deleteJson = (await deleteRes.json()) as { deleted: boolean };
      assert.equal(deleteJson.deleted, true);
      assert.equal(fs.existsSync(movedDiskPath), false, 'PDF file must be deleted from disk');

      const missingFileRes = await fetch(`${base}/api/documents/${doc.id}/file`);
      assert.equal(missingFileRes.status, 404);

      const afterDeleteList = (await (
        await fetch(`${base}/api/vehicles/${demo.id}/documents`)
      ).json()) as { documents: VehicleDocument[]; counts: Record<DocumentFolder, number> };
      assert.equal(afterDeleteList.documents.length, 0);
      assert.equal(afterDeleteList.counts.inspektion, 0);

      // 5) GET /api/network-info returns port, localUrl, and valid PNG QR data URL
      const netRes = await fetch(`${base}/api/network-info`);
      assert.equal(netRes.status, 200);
      const netJson = (await netRes.json()) as NetworkInfo;
      assert.equal(netJson.port, port);
      assert.equal(netJson.localUrl, `http://localhost:${port}`);
      assert.ok(Array.isArray(netJson.lanUrls));
      assert.equal(typeof netJson.qrCodeDataUrl, 'string');
      assert.ok(
        netJson.qrCodeDataUrl?.startsWith('data:image/png;base64,'),
        'Expected valid PNG data URL for QR code'
      );
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      setDbForTests(null);
      if (prevDataDir === undefined) {
        delete process.env.AUTOWERK_DATA_DIR;
      } else {
        process.env.AUTOWERK_DATA_DIR = prevDataDir;
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('Insurance calculations & API', () => {
  afterEach(() => {
    setDbForTests(null);
  });

  function makeInsurance(overrides: Partial<VehicleInsurance> = {}): VehicleInsurance {
    return {
      id: 'ins-test-1',
      vehicleId: 'veh-test-1',
      providerName: 'HUK24',
      policyNumber: '987/654321-K',
      coverageType: 'vollkasko',
      deductibleTeilkaskoEur: 150,
      deductibleVollkaskoEur: 300,
      sfClassHaftpflicht: 'SF 12',
      sfClassVollkasko: 'SF 12',
      premiumAmountEur: 900,
      paymentInterval: 'jaehrlich',
      agreedAnnualKm: 15000,
      kmPeriodStartDate: '2026-05-15',
      kmPeriodStartMileage: 115000,
      contractStartDate: '2024-01-01',
      contractRenewalDate: '2027-01-01',
      cancellationNoticeDays: 30,
      addressStreet: 'Bahnhofsplatz 1',
      addressZipCity: '96444 Coburg',
      phoneGeneral: '09561 96-0',
      phoneClaims: '0800 2 485445',
      email: 'service@huk24.de',
      agentName: null,
      website: 'https://www.huk24.de',
      hasRoadsideAssistance: true,
      roadsidePhone: '+49 69 66555-66',
      notes: 'Rabattschutz inklusive',
      updatedAt: '2026-11-15T12:00:00.000Z',
      ...overrides,
    };
  }

  it('normalizes monthly, quarterly, semi-annual, and annual premiums accurately', () => {
    const vehicle = makeBaseVehicle();
    const now = new Date('2026-11-15T12:00:00Z');

    const empty = calculateInsuranceStatus(vehicle, null, now);
    assert.equal(empty.hasInsurance, false);
    assert.equal(empty.monthlyCostEur, null);
    assert.equal(empty.annualCostEur, null);
    assert.equal(empty.kmSeverity, 'info');

    const monthly = calculateInsuranceStatus(
      vehicle,
      makeInsurance({ premiumAmountEur: 65, paymentInterval: 'monatlich' }),
      now
    );
    assert.equal(monthly.monthlyCostEur, 65);
    assert.equal(monthly.annualCostEur, 780);

    const quarterly = calculateInsuranceStatus(
      vehicle,
      makeInsurance({ premiumAmountEur: 210, paymentInterval: 'vierteljaehrlich' }),
      now
    );
    assert.equal(quarterly.annualCostEur, 840);
    assert.equal(quarterly.monthlyCostEur, 70);

    const semiAnnual = calculateInsuranceStatus(
      vehicle,
      makeInsurance({ premiumAmountEur: 420, paymentInterval: 'halbjaehrlich' }),
      now
    );
    assert.equal(semiAnnual.annualCostEur, 840);
    assert.equal(semiAnnual.monthlyCostEur, 70);

    const annual = calculateInsuranceStatus(
      vehicle,
      makeInsurance({ premiumAmountEur: 900, paymentInterval: 'jaehrlich' }),
      now
    );
    assert.equal(annual.annualCostEur, 900);
    assert.equal(annual.monthlyCostEur, 75);
  });

  it('evaluates kmRemainingInPeriod severities (ok, warning >= 85%, urgent < 0) and cancellationDeadlineDate', () => {
    const vehicle = makeBaseVehicle({ currentMileageKm: 120000 });
    const now = new Date('2026-11-15T12:00:00Z');

    // OK: 5,000 / 15,000 driven (~33%), 6 months elapsed -> projected ~10,000 km/yr
    const okStatus = calculateInsuranceStatus(
      vehicle,
      makeInsurance({
        agreedAnnualKm: 15000,
        kmPeriodStartDate: '2026-05-15',
        kmPeriodStartMileage: 115000,
        contractRenewalDate: '2027-01-01',
        cancellationNoticeDays: 30,
      }),
      now
    );
    assert.equal(okStatus.kmDrivenInPeriod, 5000);
    assert.equal(okStatus.kmRemainingInPeriod, 10000);
    assert.equal(okStatus.kmUsagePercent, 33);
    assert.equal(okStatus.kmSeverity, 'ok');
    assert.equal(okStatus.cancellationDeadlineDate, '2026-12-02');
    assert.equal(okStatus.daysUntilCancellationDeadline, 17);

    // Warning (>= 85%): 9,000 / 10,000 driven (90%)
    const warningStatus = calculateInsuranceStatus(
      vehicle,
      makeInsurance({
        agreedAnnualKm: 10000,
        kmPeriodStartDate: '2026-01-01',
        kmPeriodStartMileage: 111000,
      }),
      now
    );
    assert.equal(warningStatus.kmDrivenInPeriod, 9000);
    assert.equal(warningStatus.kmRemainingInPeriod, 1000);
    assert.equal(warningStatus.kmUsagePercent, 90);
    assert.equal(warningStatus.kmSeverity, 'warning');

    // Urgent (< 0): 11,000 / 10,000 driven (110%, -1,000 remaining)
    const urgentStatus = calculateInsuranceStatus(
      vehicle,
      makeInsurance({
        agreedAnnualKm: 10000,
        kmPeriodStartDate: '2026-01-01',
        kmPeriodStartMileage: 109000,
      }),
      now
    );
    assert.equal(urgentStatus.kmDrivenInPeriod, 11000);
    assert.equal(urgentStatus.kmRemainingInPeriod, -1000);
    assert.equal(urgentStatus.kmUsagePercent, 110);
    assert.equal(urgentStatus.kmSeverity, 'urgent');
  });

  it('persists, exposes in overview & HA sensors, and deletes insurance via HTTP API', async () => {
    const db = initDb(':memory:');
    setDbForTests(db);
    const demo = createDemoVehicle(db);

    const app = createApp();
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const port = (server.address() as AddressInfo).port;
      const base = `http://127.0.0.1:${port}`;

      // 1) PUT /api/vehicles/:id/insurance
      const startMileage = demo.currentMileageKm - 12500;
      const putRes = await fetch(`${base}/api/vehicles/${demo.id}/insurance`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerName: 'Allianz Direct',
          policyNumber: 'ALZ-2026-9911',
          coverageType: 'vollkasko',
          deductibleTeilkaskoEur: 150,
          deductibleVollkaskoEur: 300,
          sfClassHaftpflicht: 'SF 14',
          sfClassVollkasko: 'SF 14',
          premiumAmountEur: 240,
          paymentInterval: 'vierteljaehrlich',
          agreedAnnualKm: 15000,
          kmPeriodStartDate: '2026-01-01',
          kmPeriodStartMileage: startMileage,
          contractStartDate: '2025-01-01',
          contractRenewalDate: '2027-01-01',
          cancellationNoticeDays: 30,
          phoneClaims: '0800 4100 104',
          hasRoadsideAssistance: true,
          roadsidePhone: '0800 1122334',
        }),
      });
      assert.equal(putRes.status, 200);
      const putJson = (await putRes.json()) as {
        insurance: VehicleInsurance;
        overview: VehicleOverview;
      };
      assert.equal(putJson.insurance.providerName, 'Allianz Direct');
      assert.equal(putJson.insurance.policyNumber, 'ALZ-2026-9911');
      assert.equal(putJson.insurance.coverageType, 'vollkasko');
      assert.equal(putJson.insurance.hasRoadsideAssistance, true);
      assert.equal(putJson.overview.insuranceStatus.hasInsurance, true);
      assert.equal(putJson.overview.insuranceStatus.annualCostEur, 960);
      assert.equal(putJson.overview.insuranceStatus.monthlyCostEur, 80);
      assert.equal(putJson.overview.insuranceStatus.kmRemainingInPeriod, 2500);
      assert.equal(putJson.overview.insuranceStatus.cancellationDeadlineDate, '2026-12-02');

      // 2) GET /api/vehicles/:id/insurance
      const getRes = await fetch(`${base}/api/vehicles/${demo.id}/insurance`);
      assert.equal(getRes.status, 200);
      const getJson = (await getRes.json()) as { insurance: VehicleInsurance | null };
      assert.ok(getJson.insurance);
      assert.equal(getJson.insurance.providerName, 'Allianz Direct');
      assert.equal(getJson.insurance.phoneClaims, '0800 4100 104');

      // 3) GET /api/ha/vehicles/:id/sensors includes insurance_km_remaining & insurance_provider
      const haRes = await fetch(`${base}/api/ha/vehicles/${demo.id}/sensors`);
      assert.equal(haRes.status, 200);
      const haJson = (await haRes.json()) as {
        insurance_provider: string | null;
        insurance_coverage: string | null;
        insurance_annual_cost_eur: number | null;
        insurance_km_remaining: number | null;
      };
      assert.equal(haJson.insurance_provider, 'Allianz Direct');
      assert.equal(haJson.insurance_coverage, 'vollkasko');
      assert.equal(haJson.insurance_annual_cost_eur, 960);
      assert.equal(haJson.insurance_km_remaining, 2500);

      // 4) DELETE /api/vehicles/:id/insurance
      const delRes = await fetch(`${base}/api/vehicles/${demo.id}/insurance`, {
        method: 'DELETE',
      });
      assert.equal(delRes.status, 200);
      const delJson = (await delRes.json()) as {
        deleted: boolean;
        overview: VehicleOverview;
      };
      assert.equal(delJson.deleted, true);
      assert.equal(delJson.overview.insurance, null);
      assert.equal(delJson.overview.insuranceStatus.hasInsurance, false);

      const getAfterDel = (await (
        await fetch(`${base}/api/vehicles/${demo.id}/insurance`)
      ).json()) as { insurance: VehicleInsurance | null };
      assert.equal(getAfterDel.insurance, null);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
