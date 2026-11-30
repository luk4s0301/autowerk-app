import fs from 'node:fs';
import path from 'node:path';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { DocumentFolder } from '../../shared/types.js';
import { getDb, getDocumentsDir, mapDocumentRow, newId } from '../db.js';

const router = Router();

const VALID_FOLDERS: readonly DocumentFolder[] = [
  'tuv_berichte',
  'inspektion',
  'sonstiges',
] as const;

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/octet-stream', // Fallback von manchen Scanner-Tools, wenn Endung .pdf/.jpg ist
]);

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

function parseFolder(raw: unknown): DocumentFolder {
  if (typeof raw === 'string' && (VALID_FOLDERS as readonly string[]).includes(raw)) {
    return raw as DocumentFolder;
  }
  return 'sonstiges';
}

function decodeOriginalFilename(raw: string): string {
  // Multer dekodiert Dateinamen historisch oft als Latin-1 — Umlaute sauber nach UTF-8 retten
  try {
    const decoded = Buffer.from(raw, 'latin1').toString('utf8');
    if (/[äöüÄÖÜß]/.test(decoded) && !decoded.includes('\uFFFD')) {
      return decoded;
    }
  } catch {
    // ignore
  }
  return raw;
}

function sanitizeBaseName(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, '');
  return withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Dokument';
}

function inferMimeType(ext: string, providedMime: string): string {
  const normalized = providedMime.toLowerCase();
  if (normalized && normalized !== 'application/octet-stream') return normalized;
  switch (ext) {
    case '.pdf':
      return 'application/pdf';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.heic':
      return 'image/heic';
    case '.heif':
      return 'image/heif';
    default:
      return 'application/pdf';
  }
}

function resolveStoredFilePath(storedPath: string): string | null {
  const docsRoot = path.resolve(getDocumentsDir());
  const absolute = path.resolve(docsRoot, storedPath);
  // Path traversal Schutz
  if (!absolute.startsWith(docsRoot + path.sep) && absolute !== docsRoot) {
    return null;
  }
  return absolute;
}

function handleMulterUpload(req: Request, res: Response, next: NextFunction): void {
  upload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({
          error: 'Die Datei ist zu groß (maximal 25 MB pro PDF/Scan erlaubt).',
        });
        return;
      }
      res.status(400).json({ error: `Upload-Fehler: ${err.message}` });
      return;
    }
    next(err);
  });
}

// GET /api/vehicles/:id/documents
router.get('/vehicles/:id/documents', (req, res) => {
  const db = getDb();
  const vehicleId = req.params.id;
  const exists = db.prepare('SELECT id FROM vehicles WHERE id = ?').get(vehicleId);
  if (!exists) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }

  const folderParam = req.query.folder;
  const rows =
    typeof folderParam === 'string' && (VALID_FOLDERS as readonly string[]).includes(folderParam)
      ? (db
          .prepare(
            'SELECT * FROM vehicle_documents WHERE vehicle_id = ? AND folder = ? ORDER BY COALESCE(document_date, created_at) DESC, created_at DESC'
          )
          .all(vehicleId, folderParam) as Array<Record<string, unknown>>)
      : (db
          .prepare(
            'SELECT * FROM vehicle_documents WHERE vehicle_id = ? ORDER BY COALESCE(document_date, created_at) DESC, created_at DESC'
          )
          .all(vehicleId) as Array<Record<string, unknown>>);

  const allCountRows = db
    .prepare('SELECT folder, COUNT(*) as cnt FROM vehicle_documents WHERE vehicle_id = ? GROUP BY folder')
    .all(vehicleId) as Array<{ folder: string; cnt: number }>;

  const counts: Record<DocumentFolder, number> = {
    tuv_berichte: 0,
    inspektion: 0,
    sonstiges: 0,
  };
  for (const row of allCountRows) {
    if (row.folder in counts) {
      counts[row.folder as DocumentFolder] = Number(row.cnt);
    }
  }

  res.json({
    documents: rows.map(mapDocumentRow),
    counts,
  });
});

// POST /api/vehicles/:id/documents
router.post('/vehicles/:id/documents', handleMulterUpload, (req, res) => {
  const db = getDb();
  const vehicleId = String(req.params.id);
  const exists = db.prepare('SELECT id FROM vehicles WHERE id = ?').get(vehicleId);
  if (!exists) {
    res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
    return;
  }

  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Bitte eine PDF- oder Bilddatei auswählen.' });
    return;
  }

  const originalFilename = decodeOriginalFilename(file.originalname || 'dokument.pdf');
  const ext = path.extname(originalFilename).toLowerCase() || (file.mimetype === 'application/pdf' ? '.pdf' : '');

  if (!ALLOWED_EXTENSIONS.has(ext) && !ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase())) {
    res.status(400).json({
      error: 'Dateiformat nicht unterstützt. Bitte PDF, JPG, PNG oder WebP hochladen.',
    });
    return;
  }
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    res.status(400).json({
      error: 'Bitte nur PDF-Dokumente oder gescannte Bilder (JPG, PNG, WebP, HEIC) hochladen.',
    });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const folder = parseFolder(body.folder);
  const titleRaw = typeof body.title === 'string' ? body.title.trim() : '';
  const title = titleRaw.length > 0 ? titleRaw.slice(0, 180) : sanitizeBaseName(originalFilename).slice(0, 180);

  const documentDateRaw = typeof body.documentDate === 'string' ? body.documentDate.trim() : '';
  const documentDate = /^\d{4}-\d{2}-\d{2}$/.test(documentDateRaw) ? documentDateRaw : null;

  let maintenanceRecordId: string | null = null;
  if (typeof body.maintenanceRecordId === 'string' && body.maintenanceRecordId.trim()) {
    const rec = db
      .prepare('SELECT id FROM maintenance_records WHERE id = ? AND vehicle_id = ?')
      .get(body.maintenanceRecordId.trim(), vehicleId);
    if (rec) {
      maintenanceRecordId = body.maintenanceRecordId.trim();
    }
  }

  const notes =
    typeof body.notes === 'string' && body.notes.trim().length > 0
      ? body.notes.trim().slice(0, 1000)
      : null;

  const docId = newId();
  const safeStoredFilename = `${docId}${ext}`;
  const relativeStoredPath = path.join(vehicleId, folder, safeStoredFilename);
  const absPath = resolveStoredFilePath(relativeStoredPath);
  if (!absPath) {
    res.status(400).json({ error: 'Ungültiger Speicherpfad.' });
    return;
  }

  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, file.buffer);

  const mimeType = inferMimeType(ext, file.mimetype);
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO vehicle_documents (
      id, vehicle_id, folder, title, original_filename, mime_type, file_size_bytes,
      stored_path, document_date, maintenance_record_id, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    docId,
    vehicleId,
    folder,
    title,
    originalFilename,
    mimeType,
    file.size,
    relativeStoredPath,
    documentDate,
    maintenanceRecordId,
    notes,
    nowIso
  );

  const createdRow = db
    .prepare('SELECT * FROM vehicle_documents WHERE id = ?')
    .get(docId) as Record<string, unknown>;

  res.status(201).json({ document: mapDocumentRow(createdRow) });
});

const updateDocumentSchema = z.object({
  title: z.string().trim().min(1, 'Titel darf nicht leer sein.').max(180).optional(),
  folder: z.enum(['tuv_berichte', 'inspektion', 'sonstiges']).optional(),
  documentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  maintenanceRecordId: z.string().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

// PUT /api/documents/:docId
router.put('/documents/:docId', (req, res) => {
  const db = getDb();
  const docId = req.params.docId;
  const existing = db
    .prepare('SELECT * FROM vehicle_documents WHERE id = ?')
    .get(docId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Dokument nicht gefunden.' });
    return;
  }

  const parsed = updateDocumentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues.map((i) => i.message).join(' ') });
    return;
  }

  const data = parsed.data;
  const vehicleId = String(existing.vehicle_id);
  let newStoredPath = String(existing.stored_path);
  const currentFolder = String(existing.folder);

  // Falls der Ordner gewechselt wurde, Datei physisch in den passenden Unterordner verschieben
  if (data.folder && data.folder !== currentFolder) {
    const oldAbs = resolveStoredFilePath(newStoredPath);
    const filenameOnly = path.basename(newStoredPath);
    const candidateRel = path.join(vehicleId, data.folder, filenameOnly);
    const newAbs = resolveStoredFilePath(candidateRel);
    if (oldAbs && newAbs && fs.existsSync(oldAbs)) {
      fs.mkdirSync(path.dirname(newAbs), { recursive: true });
      fs.renameSync(oldAbs, newAbs);
      newStoredPath = candidateRel;
    } else if (newAbs) {
      newStoredPath = candidateRel;
    }
  }

  let nextMaintId: string | null =
    (existing.maintenance_record_id as string | null) ?? null;
  if (data.maintenanceRecordId !== undefined) {
    if (!data.maintenanceRecordId) {
      nextMaintId = null;
    } else {
      const rec = db
        .prepare('SELECT id FROM maintenance_records WHERE id = ? AND vehicle_id = ?')
        .get(data.maintenanceRecordId, vehicleId);
      nextMaintId = rec ? data.maintenanceRecordId : null;
    }
  }

  db.prepare(`
    UPDATE vehicle_documents
    SET title = ?, folder = ?, stored_path = ?, document_date = ?, maintenance_record_id = ?, notes = ?
    WHERE id = ?
  `).run(
    data.title ?? String(existing.title),
    data.folder ?? currentFolder,
    newStoredPath,
    data.documentDate !== undefined ? data.documentDate : ((existing.document_date as string | null) ?? null),
    nextMaintId,
    data.notes !== undefined ? (data.notes?.trim() || null) : ((existing.notes as string | null) ?? null),
    docId
  );

  const updated = db
    .prepare('SELECT * FROM vehicle_documents WHERE id = ?')
    .get(docId) as Record<string, unknown>;
  res.json({ document: mapDocumentRow(updated) });
});

// GET /api/documents/:docId/file
router.get('/documents/:docId/file', (req, res) => {
  const db = getDb();
  const docId = req.params.docId;
  const row = db
    .prepare('SELECT * FROM vehicle_documents WHERE id = ?')
    .get(docId) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Dokument nicht gefunden.' });
    return;
  }

  const absPath = resolveStoredFilePath(String(row.stored_path));
  if (!absPath || !fs.existsSync(absPath)) {
    res.status(404).json({ error: 'Die gespeicherte Datei wurde auf der Festplatte nicht gefunden.' });
    return;
  }

  const originalName = String(row.original_filename || 'dokument.pdf');
  const safeAsciiName = originalName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '');
  const encodedName = encodeURIComponent(originalName);
  const disposition = req.query.download === '1' ? 'attachment' : 'inline';

  res.setHeader('Content-Type', String(row.mime_type || 'application/pdf'));
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${safeAsciiName}"; filename*=UTF-8''${encodedName}`
  );
  res.sendFile(absPath, { dotfiles: 'allow' });
});

// DELETE /api/documents/:docId
router.delete('/documents/:docId', (req, res) => {
  const db = getDb();
  const docId = req.params.docId;
  const row = db
    .prepare('SELECT stored_path FROM vehicle_documents WHERE id = ?')
    .get(docId) as { stored_path: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Dokument nicht gefunden.' });
    return;
  }

  db.prepare('DELETE FROM vehicle_documents WHERE id = ?').run(docId);

  const absPath = resolveStoredFilePath(row.stored_path);
  if (absPath && fs.existsSync(absPath)) {
    try {
      fs.unlinkSync(absPath);
    } catch {
      // ignore fs cleanup error
    }
  }

  res.json({ deleted: true });
});

export default router;
