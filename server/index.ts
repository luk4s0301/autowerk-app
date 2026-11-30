import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import QRCode from 'qrcode';
import { getDbPath, initDb, seedDemoVehicleIfEmpty, updateSettings } from './db.js';
import vehiclesRouter from './routes/vehicles.js';
import maintenanceRouter from './routes/maintenance.js';
import documentsRouter from './routes/documents.js';
import insuranceRouter from './routes/insurance.js';
import researchRouter from './routes/research.js';
import homeAssistantRouter from './routes/homeAssistant.js';
import settingsRouter from './routes/settings.js';

const APP_VERSION = '1.0.0';

function resolveDistDir(): string | null {
  const currentFileDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(process.cwd(), 'dist'),
    path.resolve(currentFileDir, '../../dist'),
    path.resolve(currentFileDir, '../dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

export function createApp(): express.Express {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      version: APP_VERSION,
      dbPath: getDbPath(),
      timestamp: new Date().toISOString(),
    });
  });

  // Lokale WLAN/LAN-Adresse + QR-Code für direkten Handy-Zugriff (iPhone & Samsung)
  app.get('/api/network-info', async (req, res) => {
    const port = Number(process.env.PORT) || 3140;
    const hostHeader = req.get('host');
    const portFromHost = hostHeader && hostHeader.includes(':') ? Number(hostHeader.split(':')[1]) : port;
    const effectivePort = Number.isFinite(portFromHost) && portFromHost > 0 ? portFromHost : port;

    const ifaces = os.networkInterfaces();
    const preferred: string[] = [];
    const secondary: string[] = [];

    for (const [name, entries] of Object.entries(ifaces)) {
      if (!entries) continue;
      const isVirtual = /vethernet|wsl|hyper-v|virtual|vmware|vbox|loopback|tailscale|docker/i.test(name);
      for (const entry of entries) {
        if (entry.family !== 'IPv4' || entry.internal) continue;
        if (entry.address.startsWith('169.254.')) continue;
        const url = `http://${entry.address}:${effectivePort}`;
        if (!isVirtual && (/^192\.168\./.test(entry.address) || /^10\./.test(entry.address) || /^172\.(1[6-9]|2\d|3[01])\./.test(entry.address))) {
          preferred.push(url);
        } else {
          secondary.push(url);
        }
      }
    }

    const lanUrls = [...new Set([...preferred, ...secondary])];
    const localUrl = `http://localhost:${effectivePort}`;
    const primaryLanUrl = lanUrls[0] ?? null;

    let qrCodeDataUrl: string | null = null;
    const qrTarget = primaryLanUrl ?? localUrl;
    try {
      qrCodeDataUrl = await QRCode.toDataURL(qrTarget, {
        width: 320,
        margin: 2,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      });
    } catch {
      qrCodeDataUrl = null;
    }

    res.json({
      port: effectivePort,
      localUrl,
      lanUrls,
      primaryLanUrl,
      qrCodeDataUrl,
    });
  });

  // API routers
  app.use('/api', vehiclesRouter);
  app.use('/api', maintenanceRouter);
  app.use('/api', documentsRouter);
  app.use('/api', insuranceRouter);
  app.use('/api', researchRouter);
  app.use('/api', homeAssistantRouter);
  app.use('/api', settingsRouter);

  // Unknown API routes -> JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API-Endpunkt nicht gefunden.' });
  });

  // Production / built frontend static serving & Express 5 safe SPA fallback
  const distDir = resolveDistDir();
  if (distDir) {
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        res.sendFile(indexHtmlPath);
        return;
      }
      next();
    });
  }

  // Centralized error handling middleware
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (
      err instanceof SyntaxError &&
      'status' in err &&
      (err as { status?: number }).status === 400
    ) {
      res.status(400).json({ error: 'Ungültiges JSON-Format in der Anfrage.' });
      return;
    }
    const message = err instanceof Error ? err.message : 'Unbekannter interner Serverfehler.';
    console.error('[Autowerk API Error]', err);
    res.status(500).json({ error: message });
  });

  return app;
}

function isMainModule(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return pathToFileURL(path.resolve(entry)).href === import.meta.url;
  } catch {
    return false;
  }
}

function applyHomeAssistantAddonOptions(): void {
  const optionsPath = path.join(process.env.AUTOWERK_DATA_DIR || '/data', 'options.json');
  if (!fs.existsSync(optionsPath)) return;
  try {
    const raw = fs.readFileSync(optionsPath, 'utf8');
    const opts = JSON.parse(raw) as {
      online_research_enabled?: unknown;
      ha_api_token?: unknown;
    };
    const patch: Record<string, unknown> = {};
    if (typeof opts.online_research_enabled === 'boolean') {
      patch.onlineResearchEnabled = opts.online_research_enabled;
    }
    if (typeof opts.ha_api_token === 'string' && opts.ha_api_token.trim().length > 0) {
      patch.homeAssistantApiToken = opts.ha_api_token.trim();
    }
    if (Object.keys(patch).length > 0) {
      updateSettings(patch);
    }
  } catch {
    // ignore malformed options.json
  }
}

if (isMainModule()) {
  initDb();
  applyHomeAssistantAddonOptions();
  seedDemoVehicleIfEmpty();

  const app = createApp();
  const port = Number(process.env.PORT) || 3140;
  const host = process.env.HOST || '0.0.0.0';

  app.listen(port, host, () => {
    console.log('');
    console.log('====================================================');
    console.log(`  Autowerk Server v${APP_VERSION} läuft!`);
    console.log(`  Lokal:     http://localhost:${port}`);
    console.log(`  Netzwerk:  http://${host}:${port}`);
    console.log(`  Datenbank: ${getDbPath()}`);
    console.log('====================================================');
    console.log('');
  });
}
