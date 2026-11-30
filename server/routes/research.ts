import { Router } from 'express';
import { getDb, mapResearchJobRow } from '../db.js';
import { buildVehicleOverview } from '../services/calculations.js';
import {
  applyResearchJobToIntervals,
  enqueueResearchJob,
} from '../services/researchWorker.js';

const router = Router();

// POST /api/vehicles/:id/research
router.post('/vehicles/:id/research', (req, res) => {
  const db = getDb();
  const vehicleId = req.params.id;
  const vRow = db.prepare('SELECT id FROM vehicles WHERE id = ?').get(vehicleId);
  if (!vRow) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }

  const job = enqueueResearchJob(vehicleId, db);
  res.status(202).json({ job });
});

// GET /api/vehicles/:id/research
router.get('/vehicles/:id/research', (req, res) => {
  const db = getDb();
  const vehicleId = req.params.id;
  const vRow = db.prepare('SELECT id FROM vehicles WHERE id = ?').get(vehicleId);
  if (!vRow) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }

  const rows = db
    .prepare('SELECT * FROM research_jobs WHERE vehicle_id = ? ORDER BY created_at DESC')
    .all(vehicleId) as Array<Record<string, unknown>>;
  const jobs = rows.map(mapResearchJobRow);
  res.json({ latest: jobs[0] ?? null, jobs });
});

// GET /api/research/jobs/:jobId
router.get('/research/jobs/:jobId', (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM research_jobs WHERE id = ?')
    .get(req.params.jobId) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Recherche-Auftrag nicht gefunden.' });
    return;
  }

  res.json({ job: mapResearchJobRow(row) });
});

// POST /api/vehicles/:id/research/:jobId/apply
router.post('/vehicles/:id/research/:jobId/apply', (req, res) => {
  const db = getDb();
  const { id: vehicleId, jobId } = req.params;

  const vRow = db.prepare('SELECT id FROM vehicles WHERE id = ?').get(vehicleId);
  if (!vRow) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }

  const jobRow = db
    .prepare('SELECT id FROM research_jobs WHERE id = ? AND vehicle_id = ?')
    .get(jobId, vehicleId);
  if (!jobRow) {
    res.status(404).json({ error: 'Recherche-Auftrag nicht gefunden.' });
    return;
  }

  const force = Boolean(req.body?.force);
  const updatedCount = applyResearchJobToIntervals(vehicleId, jobId, force, db);
  const overview = buildVehicleOverview(vehicleId, db);
  res.json({ updatedCount, overview });
});

export default router;
