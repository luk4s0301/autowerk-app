const { app, BrowserWindow, Menu, Tray, ipcMain, shell, nativeImage, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const { fork, spawn } = require('node:child_process');

const GITHUB_REPO = 'luk4s0301/autowerk-app';
const CONFIG_PATH = path.join(app.getPath('userData'), 'autowerk-desktop-config.json');
const LOCAL_DATA_DIR = path.join(app.getPath('userData'), 'data');

let mainWindow = null;
let tray = null;
let localServerProcess = null;
let localServerPort = null;
let isQuitting = false;
let isCheckingUpdates = false;
let currentMode = 'setup'; // 'setup' | 'remote' | 'local'
let activeUrl = null;

function compareSemver(a, b) {
  const pa = String(a || '0.0.0')
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0')
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

async function downloadFileWithProgress(url, destPath, expectedSize) {
  const res = await fetch(url, {
    headers: { 'User-Agent': `Autowerk-Desktop/${app.getVersion()}` },
    redirect: 'follow',
  });
  if (!res.ok || !res.body) {
    throw new Error(`Download fehlgeschlagen (HTTP ${res.status}).`);
  }
  const totalBytes = Number(res.headers.get('content-length')) || expectedSize || 0;
  let receivedBytes = 0;

  const fileStream = fs.createWriteStream(destPath);
  const reader = res.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        receivedBytes += value.byteLength;
        fileStream.write(Buffer.from(value));
        if (mainWindow && !mainWindow.isDestroyed() && totalBytes > 0) {
          mainWindow.setProgressBar(Math.min(0.99, receivedBytes / totalBytes));
        }
      }
    }
  } finally {
    await new Promise((resolve) => fileStream.end(resolve));
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setProgressBar(-1);
    }
  }

  if (expectedSize && receivedBytes !== expectedSize) {
    throw new Error(
      `Download unvollständig (${receivedBytes} statt ${expectedSize} Bytes). Bitte erneut versuchen.`
    );
  }
  return destPath;
}

async function checkForUpdates(interactive = false) {
  if (isCheckingUpdates) return { status: 'busy' };
  isCheckingUpdates = true;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `Autowerk-Desktop/${app.getVersion()}`,
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`GitHub antwortete mit HTTP ${res.status}.`);
    }
    const release = await res.json();
    const latestTag = String(release.tag_name || '').trim();
    const currentVer = app.getVersion();

    if (!latestTag || compareSemver(latestTag, currentVer) <= 0) {
      if (interactive && mainWindow && !mainWindow.isDestroyed()) {
        await dialog.showMessageBox(mainWindow, {
          type: 'info',
          title: 'Autowerk ist aktuell',
          message: `Du nutzt bereits die neueste Version (v${currentVer}).`,
          detail:
            'Hinweis: Änderungen an der Web-Oberfläche werden bei Verbindung mit deinem Home-Assistant-Server automatisch live geladen.',
        });
      }
      return { status: 'up-to-date', currentVersion: currentVer, latestVersion: latestTag || currentVer };
    }

    const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR);
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const targetAsset = isPortable
      ? assets.find((a) => /^Autowerk-Portable-.*\.exe$/i.test(a.name)) ||
        assets.find((a) => /^Autowerk-Setup-.*\.exe$/i.test(a.name))
      : assets.find((a) => /^Autowerk-Setup-.*\.exe$/i.test(a.name)) ||
        assets.find((a) => /\.exe$/i.test(a.name));

    const parentWin = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
    const buttons = targetAsset
      ? ['Jetzt herunterladen & installieren', 'Auf GitHub ansehen', 'Später']
      : ['Auf GitHub herunterladen', 'Später'];

    const choice = await dialog.showMessageBox(parentWin, {
      type: 'info',
      title: 'Update für Autowerk verfügbar',
      message: `Neue Version ${latestTag} verfügbar!`,
      detail:
        `Aktuell installiert: v${currentVer}\n` +
        `Neue Version: ${latestTag}\n` +
        (targetAsset
          ? `Datei: ${targetAsset.name} (${(targetAsset.size / 1048576).toFixed(1)} MB)\n\n`
          : '\n') +
        (release.name ? `${release.name}` : ''),
      buttons,
      defaultId: 0,
      cancelId: buttons.length - 1,
    });

    if (targetAsset && choice.response === 0) {
      const destDir = isPortable ? app.getPath('downloads') : app.getPath('temp');
      const destPath = path.join(destDir, targetAsset.name);
      try {
        await downloadFileWithProgress(targetAsset.browser_download_url, destPath, targetAsset.size);
      } catch (dlErr) {
        if (parentWin) {
          await dialog.showMessageBox(parentWin, {
            type: 'error',
            title: 'Update-Download fehlgeschlagen',
            message: 'Das Update konnte nicht heruntergeladen werden.',
            detail: dlErr instanceof Error ? dlErr.message : String(dlErr),
          });
        }
        return { status: 'error', error: dlErr instanceof Error ? dlErr.message : String(dlErr) };
      }

      if (isPortable) {
        shell.showItemInFolder(destPath);
        if (parentWin) {
          await dialog.showMessageBox(parentWin, {
            type: 'info',
            title: 'Portable-Update heruntergeladen',
            message: `${targetAsset.name} wurde im Downloads-Ordner gespeichert.`,
            detail: 'Schließe Autowerk und starte die neue Portable-Datei.',
          });
        }
        return { status: 'downloaded', path: destPath };
      }

      // Installiertes Setup starten und laufende App sauber beenden
      stopLocalServer();
      const installer = spawn(destPath, [], {
        detached: true,
        stdio: 'ignore',
      });
      installer.unref();
      isQuitting = true;
      app.quit();
      return { status: 'installing', path: destPath };
    }

    if (
      (targetAsset && choice.response === 1) ||
      (!targetAsset && choice.response === 0)
    ) {
      if (release.html_url) shell.openExternal(release.html_url);
    }

    return { status: 'available', latestVersion: latestTag };
  } catch (err) {
    if (interactive && mainWindow && !mainWindow.isDestroyed()) {
      await dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: 'Update-Prüfung fehlgeschlagen',
        message: 'Konnte GitHub Releases aktuell nicht abrufen.',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
    return { status: 'error', error: err instanceof Error ? err.message : String(err) };
  } finally {
    isCheckingUpdates = false;
  }
}

function loadConfig() {
  const defaults = {
    mode: 'setup', // 'remote' | 'local' | 'setup'
    serverUrl: 'http://homeassistant.local:3140',
    recentUrls: [
      'http://homeassistant.local:3140',
      'http://localhost:3140',
    ],
    windowBounds: { width: 1320, height: 860 },
    minimizeToTray: false,
  };
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      return { ...defaults, ...parsed };
    }
  } catch {
    // ignore corrupt config
  }
  return defaults;
}

function saveConfig(patch) {
  const next = { ...loadConfig(), ...patch };
  try {
    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2), 'utf8');
  } catch {
    // ignore
  }
  return next;
}

function normalizeServerUrl(raw) {
  let u = String(raw || '').trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) {
    u = `http://${u}`;
  }
  return u.replace(/\/+$/, '');
}

async function checkServerHealth(rawUrl, timeoutMs = 4500) {
  const baseUrl = normalizeServerUrl(rawUrl);
  if (!baseUrl) {
    return { ok: false, error: 'Bitte eine gültige Server-Adresse eingeben.' };
  }
  const healthUrl = `${baseUrl}/api/health`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(healthUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, status: res.status, error: `Server antwortete mit HTTP ${res.status}.` };
    }
    const data = await res.json();
    if (data && data.status === 'ok') {
      return {
        ok: true,
        url: baseUrl,
        version: data.version || '1.0.0',
        timestamp: data.timestamp || null,
      };
    }
    return { ok: false, error: 'Antwort ist kein gültiger Autowerk-Server.' };
  } catch (err) {
    clearTimeout(timer);
    const msg =
      err && err.name === 'AbortError'
        ? 'Zeitüberschreitung (Server im Netzwerk nicht erreichbar).'
        : err instanceof Error
        ? err.message
        : 'Verbindung fehlgeschlagen.';
    return { ok: false, error: msg };
  }
}

function findFreePort(preferred = 3140) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', () => {
      const srv2 = net.createServer();
      srv2.unref();
      srv2.listen(0, '127.0.0.1', () => {
        const port = srv2.address().port;
        srv2.close(() => resolve(port));
      });
    });
    srv.listen(preferred, '127.0.0.1', () => {
      srv.close(() => resolve(preferred));
    });
  });
}

function resolveBundledServerEntry() {
  const candidates = [
    path.join(__dirname.replace('app.asar', 'app.asar.unpacked'), 'bundled', 'dist-server', 'server', 'index.js'),
    path.join(__dirname, 'bundled', 'dist-server', 'server', 'index.js'),
    path.join(__dirname, '..', 'dist-server', 'server', 'index.js'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function stopLocalServer() {
  if (localServerProcess && !localServerProcess.killed) {
    try {
      localServerProcess.kill();
    } catch {
      // ignore
    }
  }
  localServerProcess = null;
  localServerPort = null;
}

async function startEmbeddedLocalServer() {
  if (localServerProcess && !localServerProcess.killed && localServerPort) {
    const check = await checkServerHealth(`http://127.0.0.1:${localServerPort}`, 2000);
    if (check.ok) {
      return { ok: true, url: `http://127.0.0.1:${localServerPort}` };
    }
    stopLocalServer();
  }

  // Prüfe zuerst, ob bereits ein lokaler Autowerk-Server auf 3140 läuft
  const existing = await checkServerHealth('http://127.0.0.1:3140', 1200);
  if (existing.ok) {
    return { ok: true, url: 'http://127.0.0.1:3140', reused: true };
  }

  const entry = resolveBundledServerEntry();
  if (!entry) {
    return { ok: false, error: 'Eingebauter lokaler Server wurde im App-Paket nicht gefunden.' };
  }

  const port = await findFreePort(3140);
  fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
  const bundledRoot = path.resolve(path.dirname(entry), '..', '..');

  return new Promise((resolve) => {
    let stderrTail = '';
    const child = fork(entry, [], {
      cwd: bundledRoot,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        PORT: String(port),
        HOST: '127.0.0.1',
        AUTOWERK_DATA_DIR: LOCAL_DATA_DIR,
      },
      silent: true,
    });
    localServerProcess = child;
    localServerPort = port;

    if (child.stderr) {
      child.stderr.on('data', (chunk) => {
        stderrTail = (stderrTail + chunk.toString()).slice(-1500);
      });
    }

    child.on('exit', (code) => {
      if (localServerProcess === child) {
        localServerProcess = null;
        localServerPort = null;
      }
      if (code && code !== 0) {
        console.error('[Autowerk Local Server Exit]', code, stderrTail);
      }
    });

    const targetUrl = `http://127.0.0.1:${port}`;
    let attempts = 0;
    const poll = setInterval(async () => {
      attempts++;
      const res = await checkServerHealth(targetUrl, 1200);
      if (res.ok) {
        clearInterval(poll);
        resolve({ ok: true, url: targetUrl });
        return;
      }
      if (attempts >= 25 || !localServerProcess) {
        clearInterval(poll);
        resolve({
          ok: false,
          error: stderrTail
            ? `Lokaler Server konnte nicht gestartet werden: ${stderrTail.slice(0, 260)}`
            : 'Lokaler Server hat nicht rechtzeitig geantwortet.',
        });
      }
    }, 350);
  });
}

function getAppIconPath() {
  const candidates = [
    path.join(__dirname, 'build', 'icon.png'),
    path.join(__dirname, 'build', 'icon.ico'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function updateTrayMenu() {
  if (!tray) return;
  const statusLabel =
    currentMode === 'remote' && activeUrl
      ? `Verbunden: ${activeUrl}`
      : currentMode === 'local' && activeUrl
      ? `Lokaler Modus (${activeUrl})`
      : 'Nicht verbunden';

  const contextMenu = Menu.buildFromTemplate([
    { label: 'Autowerk öffnen', click: () => showMainWindow() },
    { type: 'separator' },
    { label: statusLabel, enabled: false },
    {
      label: 'Server wechseln / Einstellungen…',
      click: () => {
        showMainWindow();
        loadConnectScreen();
      },
    },
    {
      label: 'Ansicht neu laden',
      click: () => {
        if (mainWindow) mainWindow.webContents.reload();
      },
    },
    {
      label: 'Nach Updates suchen…',
      click: () => {
        showMainWindow();
        void checkForUpdates(true);
      },
    },
    { type: 'separator' },
    {
      label: 'Autowerk beenden',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(contextMenu);
  tray.setToolTip(`Autowerk — ${statusLabel}`);
}

function buildAppMenu() {
  const template = [
    {
      label: 'Autowerk',
      submenu: [
        {
          label: 'Server wechseln / Verbindung…',
          accelerator: 'CmdOrCtrl+,',
          click: () => loadConnectScreen(),
        },
        {
          label: 'Im Browser öffnen',
          click: () => {
            if (activeUrl) shell.openExternal(activeUrl);
          },
        },
        { type: 'separator' },
        {
          label: 'Lokalen Datenordner öffnen',
          click: () => {
            fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
            shell.openPath(LOCAL_DATA_DIR);
          },
        },
        { type: 'separator' },
        {
          label: 'Beenden',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ],
    },
    {
      label: 'Bearbeiten',
      submenu: [
        { role: 'undo', label: 'Rückgängig' },
        { role: 'redo', label: 'Wiederholen' },
        { type: 'separator' },
        { role: 'cut', label: 'Ausschneiden' },
        { role: 'copy', label: 'Kopieren' },
        { role: 'paste', label: 'Einfügen' },
        { role: 'selectAll', label: 'Alles auswählen' },
      ],
    },
    {
      label: 'Ansicht',
      submenu: [
        {
          label: 'Neu laden',
          accelerator: 'F5',
          click: () => mainWindow && mainWindow.webContents.reload(),
        },
        { role: 'forceReload', label: 'Hart neu laden' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Originalgröße' },
        { role: 'zoomIn', label: 'Vergrößern' },
        { role: 'zoomOut', label: 'Verkleinern' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Vollbild' },
      ],
    },
    {
      label: 'Hilfe',
      submenu: [
        {
          label: 'Nach Updates suchen…',
          click: () => void checkForUpdates(true),
        },
        {
          label: 'GitHub Repository öffnen',
          click: () => shell.openExternal(`https://github.com/${GITHUB_REPO}`),
        },
        { type: 'separator' },
        {
          label: 'Über Autowerk Desktop',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'Über Autowerk Desktop',
              message: `Autowerk Windows Desktop v${app.getVersion()}`,
              detail:
                `Modus: ${currentMode === 'remote' ? 'Server-Verbindung' : currentMode === 'local' ? 'Lokaler Modus' : 'Einrichtung'}\n` +
                `Aktive Adresse: ${activeUrl || 'Keine'}\n\n` +
                'Dein lokaler Fahrzeug- & Wartungsassistent — synchron mit deinem Home-Assistant-Server sowie iPhone & Android.',
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function showMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function loadConnectScreen(errorMessage = '') {
  if (!mainWindow) return;
  currentMode = 'setup';
  activeUrl = null;
  updateTrayMenu();
  const query = errorMessage ? { error: errorMessage } : undefined;
  mainWindow.loadFile(path.join(__dirname, 'connect.html'), { query });
}

async function openServerUrl(url, mode) {
  if (!mainWindow) return;
  currentMode = mode;
  activeUrl = url;
  updateTrayMenu();
  await mainWindow.loadURL(url);
}

function createWindow() {
  const cfg = loadConfig();
  const iconPath = getAppIconPath();

  mainWindow = new BrowserWindow({
    width: cfg.windowBounds?.width || 1320,
    height: cfg.windowBounds?.height || 860,
    minWidth: 900,
    minHeight: 620,
    title: 'Autowerk — Fahrzeug- & Wartungsassistent',
    icon: iconPath,
    backgroundColor: '#0f172a',
    autoHideMenuBar: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Externe Links (z. B. KBA, Quellen, Versicherungs-Website) immer im Standard-Browser öffnen
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (activeUrl && url.startsWith(activeUrl)) {
      return { action: 'allow' };
    }
    if (/^https?:\/\//i.test(url) || /^mailto:/i.test(url) || /^tel:/i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Bei Verbindungsabbruch zum Server sauber auf den Verbindungs-Screen zurückleiten
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    if (errorCode === -3) return; // Aborted navigation (normal)
    if (validatedURL && validatedURL.startsWith('http')) {
      loadConnectScreen(
        `Server ${validatedURL} ist aktuell nicht erreichbar (${errorDescription}). Prüfe, ob dein Home-Assistant- oder Autowerk-Server läuft.`
      );
    }
  });

  mainWindow.on('resize', () => {
    if (!mainWindow || mainWindow.isMaximized() || mainWindow.isMinimized()) return;
    const [width, height] = mainWindow.getSize();
    saveConfig({ windowBounds: { width, height } });
  });

  mainWindow.on('close', (event) => {
    const latestCfg = loadConfig();
    if (!isQuitting && latestCfg.minimizeToTray && tray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // System Tray einrichten
  if (iconPath) {
    try {
      const iconImg = nativeImage.createFromPath(iconPath).resize({ width: 20, height: 20 });
      tray = new Tray(iconImg);
      tray.on('double-click', () => showMainWindow());
      updateTrayMenu();
    } catch {
      tray = null;
    }
  }

  buildAppMenu();

  // Startlogik: gespeicherte Server-Verbindung direkt prüfen, sonst Connect-Screen zeigen
  (async () => {
    if (cfg.mode === 'remote' && cfg.serverUrl) {
      const check = await checkServerHealth(cfg.serverUrl, 3500);
      if (check.ok) {
        await openServerUrl(check.url, 'remote');
        return;
      }
      loadConnectScreen(
        `Konnte gespeicherten Server (${cfg.serverUrl}) nicht erreichen: ${check.error}`
      );
      return;
    }

    if (cfg.mode === 'local') {
      const res = await startEmbeddedLocalServer();
      if (res.ok) {
        await openServerUrl(res.url, 'local');
        return;
      }
      loadConnectScreen(res.error || 'Lokaler Modus konnte nicht gestartet werden.');
      return;
    }

    // Erster Start: Connect-Bildschirm anzeigen
    loadConnectScreen();
  })();

  // Automatische, stille Update-Prüfung 6 Sekunden nach dem Start
  setTimeout(() => {
    void checkForUpdates(false);
  }, 6000);
}

// IPC Handlers für connect.html
ipcMain.handle('desktop:get-config', () => loadConfig());
ipcMain.handle('desktop:check-updates', () => checkForUpdates(true));
ipcMain.handle('desktop:app-info', () => ({
  version: app.getVersion(),
  dataDir: LOCAL_DATA_DIR,
  hasBundledServer: Boolean(resolveBundledServerEntry()),
}));
ipcMain.handle('desktop:test-connection', async (_event, rawUrl) => checkServerHealth(rawUrl, 4500));
ipcMain.handle('desktop:connect-remote', async (_event, rawUrl) => {
  const check = await checkServerHealth(rawUrl, 5000);
  if (!check.ok) {
    return check;
  }
  stopLocalServer();
  const cfg = loadConfig();
  const recent = [check.url, ...(cfg.recentUrls || []).filter((u) => u !== check.url)].slice(0, 6);
  saveConfig({ mode: 'remote', serverUrl: check.url, recentUrls: recent });
  await openServerUrl(check.url, 'remote');
  return { ok: true, url: check.url };
});
ipcMain.handle('desktop:start-local', async () => {
  const res = await startEmbeddedLocalServer();
  if (!res.ok) return res;
  saveConfig({ mode: 'local' });
  await openServerUrl(res.url, 'local');
  return res;
});
ipcMain.handle('desktop:open-external', (_event, url) => {
  if (/^https?:\/\//i.test(String(url))) shell.openExternal(String(url));
});

// Single-Instance Lock (falls Nutzer die Verknüpfung 2x klickt, wird das bestehende Fenster fokussiert)
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(() => {
    createWindow();
  });
}

app.on('before-quit', () => {
  isQuitting = true;
  stopLocalServer();
});

app.on('window-all-closed', () => {
  stopLocalServer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
