import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { getDb, getSettings } from '../db.js';
import { buildVehicleOverview } from '../services/calculations.js';
import {
  buildHomeAssistantSensors,
  generateHomeAssistantYaml,
  pushSensorsToHomeAssistant,
  type HomeAssistantVehicleSensors,
} from '../services/homeAssistant.js';
import type { AlertSeverity, VehicleOverview } from '../../shared/types.js';

const router = Router();

function safeTokenMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function requireHaTokenIfConfigured(req: Request, res: Response, next: NextFunction): void {
  const settings = getSettings(getDb());
  const expectedToken = settings.homeAssistantApiToken.trim();
  if (!expectedToken) {
    next();
    return;
  }

  // Allow same-origin Autowerk web UI preview without requiring manual Bearer injection
  if (
    req.get('x-autowerk-ui') === '1' ||
    req.get('sec-fetch-site') === 'same-origin' ||
    req.query.preview === '1'
  ) {
    next();
    return;
  }

  const authHeader = req.get('authorization') ?? '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const customToken = (req.get('x-autowerk-token') ?? '').trim();
  const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';

  const provided = bearerToken || customToken || queryToken;
  if (provided && safeTokenMatch(provided, expectedToken)) {
    next();
    return;
  }

  res.status(401).json({
    error:
      'Zugriff verweigert: Ungültiger oder fehlender Home-Assistant API-Token (Authorization: Bearer <token>).',
  });
}

function loadAllOverviews(): VehicleOverview[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT id FROM vehicles ORDER BY is_demo ASC, created_at DESC')
    .all() as Array<{ id: string }>;
  return rows
    .map((r) => buildVehicleOverview(r.id, db))
    .filter((o): o is VehicleOverview => o !== null);
}

function severityScore(s: AlertSeverity): number {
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

// GET /api/ha/summary
router.get('/ha/summary', requireHaTokenIfConfigured, (_req, res) => {
  const overviews = loadAllOverviews();
  const vehicles: HomeAssistantVehicleSensors[] = overviews.map(buildHomeAssistantSensors);

  const vehiclesNeedingService = vehicles.filter((v) => v.service_needed).length;
  const lowestHealthScore =
    vehicles.length > 0 ? Math.min(...vehicles.map((v) => v.health_score)) : 100;

  let topAlertText = 'Keine anstehenden Aufgaben';
  let topSeverity = -1;
  for (const ov of overviews) {
    const first = ov.alerts[0];
    if (!first) continue;
    const rank = severityScore(first.severity);
    if (rank > topSeverity) {
      topSeverity = rank;
      const carName = ov.vehicle.nickname || `${ov.vehicle.make} ${ov.vehicle.model}`;
      topAlertText = overviews.length > 1 ? `${carName}: ${first.title}` : first.title;
    }
  }

  res.json({
    vehicle_count: vehicles.length,
    vehicles_needing_service: vehiclesNeedingService,
    lowest_health_score: lowestHealthScore,
    next_due_action: topAlertText,
    vehicles,
    updated_at: new Date().toISOString(),
  });
});

// GET /api/ha/vehicles
router.get('/ha/vehicles', requireHaTokenIfConfigured, (_req, res) => {
  const overviews = loadAllOverviews();
  const vehicles = overviews.map(buildHomeAssistantSensors);
  res.json({
    vehicles,
    updated_at: new Date().toISOString(),
  });
});

// GET /api/ha/vehicles/:id/sensors
router.get('/ha/vehicles/:id/sensors', requireHaTokenIfConfigured, (req, res) => {
  const vehicleId = String(req.params.id);
  const overview = buildVehicleOverview(vehicleId, getDb());
  if (!overview) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }
  res.json(buildHomeAssistantSensors(overview));
});

// GET /api/ha/vehicles/:id/yaml
router.get('/ha/vehicles/:id/yaml', (req, res) => {
  const db = getDb();
  const overview = buildVehicleOverview(req.params.id, db);
  if (!overview) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }
  const settings = getSettings(db);
  const proto = req.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host') || 'localhost:3140';
  const baseUrl = `${proto}://${host}`;
  const result = generateHomeAssistantYaml(
    overview,
    baseUrl,
    settings.homeAssistantApiToken.trim() || undefined
  );
  res.json(result);
});

// POST /api/ha/push
router.post('/ha/push', async (req, res, next) => {
  try {
    const db = getDb();
    const settings = getSettings(db);
    const haUrl = String(req.body?.homeAssistantUrl ?? settings.homeAssistantUrl ?? '').trim();
    const haToken = String(
      req.body?.homeAssistantWebhookToken ?? settings.homeAssistantWebhookToken ?? ''
    ).trim();

    if (!haUrl || !haToken) {
      res.status(400).json({
        error:
          'Bitte zuerst Home-Assistant URL und Long-Lived Access Token in den Einstellungen konfigurieren.',
      });
      return;
    }

    const overviews = loadAllOverviews();
    const results = await pushSensorsToHomeAssistant(overviews, haUrl, haToken);
    const pushed = results.filter((r) => r.ok).length;
    res.json({ pushed, results });
  } catch (err) {
    next(err);
  }
});

export default router;
