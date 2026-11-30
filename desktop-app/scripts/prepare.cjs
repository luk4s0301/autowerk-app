const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..', '..');
const desktopDir = path.resolve(__dirname, '..');
const buildDir = path.join(desktopDir, 'build');
const bundledDir = path.join(desktopDir, 'bundled');

fs.mkdirSync(buildDir, { recursive: true });

// 1. Sicherstellen, dass Frontend (dist/) und Server (dist-server/) gebaut sind
const distIndex = path.join(rootDir, 'dist', 'index.html');
const serverEntry = path.join(rootDir, 'dist-server', 'server', 'index.js');
if (!fs.existsSync(distIndex) || !fs.existsSync(serverEntry)) {
  console.log('[Autowerk Desktop] Baue Hauptprojekt (dist & dist-server)...');
  execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });
}

// 2. Frontend & Server in desktop-app/bundled kopieren (für den optionalen Offline-/Lokal-Modus)
fs.rmSync(bundledDir, { recursive: true, force: true });
fs.mkdirSync(bundledDir, { recursive: true });
fs.cpSync(path.join(rootDir, 'dist'), path.join(bundledDir, 'dist'), { recursive: true });
fs.cpSync(path.join(rootDir, 'dist-server'), path.join(bundledDir, 'dist-server'), { recursive: true });
// ESM marker für dist-server
fs.writeFileSync(
  path.join(bundledDir, 'dist-server', 'package.json'),
  JSON.stringify({ type: 'module' }, null, 2)
);

// 3. Windows .ico (PNG-komprimierte 256px + 192px Einträge — nativ unterstützt ab Windows Vista+)
//    und icon.png für Tray & Fenster erzeugen
const png512Path = path.join(rootDir, 'public', 'icons', 'icon-512.png');
const png192Path = path.join(rootDir, 'public', 'icons', 'icon-192.png');

if (!fs.existsSync(png512Path)) {
  throw new Error(`Icon nicht gefunden: ${png512Path}`);
}

const png512 = fs.readFileSync(png512Path);
const png192 = fs.existsSync(png192Path) ? fs.readFileSync(png192Path) : png512;

fs.writeFileSync(path.join(buildDir, 'icon.png'), png192);

function buildIcoFromPngBuffers(entries) {
  // ICONDIR header (6 bytes) + ICONDIRENTRY (16 bytes each) + raw PNG data
  const count = entries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, data } of entries) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // 0 means 256px
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // color palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.data)]);
}

// Hinweis: Windows ICO akzeptiert PNG-Payloads direkt (Größe 0 = 256px).
// Wir verwenden 256x256 (skaliert aus PNG oder 192px) — für 100% Spec-Konformität
// skalieren wir sauber eine echte 256x256 PNG + 64x64 + 32x32? Noch besser:
// electron-builder validiert 256x256 PNG-in-ICO! Generieren wir eine echte 256x256 PNG direkt!
const zlib = require('node:zlib');
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crcBuf]);
}
function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax, pay = py - ay;
  const bax = bx - ax, bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h);
}
function renderIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const rowOff = y * (size * 4 + 1);
    raw[rowOff] = 0;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const t = u * 0.55 + v * 0.45;
      let r = Math.round(37 * (1 - t) + 23 * t);
      let g = Math.round(99 * (1 - t) + 37 * t);
      let b = Math.round(235 * (1 - t) + 128 * t);
      const hl = Math.max(0, 1 - Math.hypot(u - 0.3, v - 0.18) * 1.9);
      r = Math.min(255, Math.round(r + hl * 42));
      g = Math.min(255, Math.round(g + hl * 52));
      b = Math.min(255, Math.round(b + hl * 35));

      const dBg = sdRoundedBox(u, v, 0.5, 0.5, 0.47, 0.47, 0.21);
      const a = Math.round(Math.max(0, Math.min(1, 0.5 - dBg * size)) * 255);

      const stroke = 0.028;
      const dRoof = Math.min(
        sdSegment(u, v, 0.24, 0.56, 0.32, 0.37),
        sdSegment(u, v, 0.32, 0.37, 0.68, 0.37),
        sdSegment(u, v, 0.68, 0.37, 0.76, 0.56)
      ) - stroke;
      const dBodyOuter = sdRoundedBox(u, v, 0.5, 0.635, 0.31, 0.088, 0.055);
      const dBodyRing = Math.abs(dBodyOuter) - stroke;
      const dGrille = sdSegment(u, v, 0.38, 0.635, 0.62, 0.635) - 0.017;
      const whiteCov = Math.max(0, Math.min(1, 0.5 - Math.min(dRoof, dBodyRing, dGrille) * size));
      if (whiteCov > 0) {
        r = Math.round(r * (1 - whiteCov) + 255 * whiteCov);
        g = Math.round(g * (1 - whiteCov) + 255 * whiteCov);
        b = Math.round(b * (1 - whiteCov) + 255 * whiteCov);
      }
      const wheelCov = Math.max(
        0,
        Math.min(
          1,
          0.5 -
            Math.min(
              Math.hypot(u - 0.33, v - 0.72) - 0.062,
              Math.hypot(u - 0.67, v - 0.72) - 0.062
            ) *
              size
        )
      );
      if (wheelCov > 0) {
        r = Math.round(r * (1 - wheelCov) + 56 * wheelCov);
        g = Math.round(g * (1 - wheelCov) + 189 * wheelCov);
        b = Math.round(b * (1 - wheelCov) + 248 * wheelCov);
      }
      const hubCov = Math.max(
        0,
        Math.min(
          1,
          0.5 -
            Math.min(
              Math.hypot(u - 0.33, v - 0.72) - 0.025,
              Math.hypot(u - 0.67, v - 0.72) - 0.025
            ) *
              size
        )
      );
      if (hubCov > 0) {
        r = Math.round(r * (1 - hubCov) + 15 * hubCov);
        g = Math.round(g * (1 - hubCov) + 23 * hubCov);
        b = Math.round(b * (1 - hubCov) + 42 * hubCov);
      }

      const p = rowOff + 1 + x * 4;
      raw[p] = r;
      raw[p + 1] = g;
      raw[p + 2] = b;
      raw[p + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const icoBuf = buildIcoFromPngBuffers([
  { size: 256, data: renderIconPng(256) },
  { size: 128, data: renderIconPng(128) },
  { size: 64, data: renderIconPng(64) },
  { size: 48, data: renderIconPng(48) },
  { size: 32, data: renderIconPng(32) },
  { size: 16, data: renderIconPng(16) },
]);

fs.writeFileSync(path.join(buildDir, 'icon.ico'), icoBuf);
fs.writeFileSync(path.join(buildDir, 'icon.png'), renderIconPng(256));

console.log('[Autowerk Desktop] Bundle & Multi-Res Windows Icon (icon.ico) bereit!');
