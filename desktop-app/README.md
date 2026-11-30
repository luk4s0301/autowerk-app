# Autowerk für Windows (Desktop-App `.exe`)

Installierbares Windows-Desktop-Programm (`Autowerk-Setup-1.0.0.exe` + `Autowerk-Portable-1.0.0.exe`) auf Basis von **Electron**.

## Funktionen
- **Server-Verbindung (Standard):** Verbindet sich direkt mit deinem **Home-Assistant-Autowerk-Server** (z. B. `http://homeassistant.local:3140` oder `http://<server-ip>:3140`) – alle Daten sind live synchron mit deiner iPhone- und Android-App.
- **Eingebauter lokaler Modus:** Kann Autowerk bei Bedarf auch komplett eigenständig ohne Server auf dem Laptop starten (SQLite-Datenbank in `%APPDATA%\Autowerk\data`).
- **Windows-Integration:** Eigene Startmenü- & Desktop-Verknüpfung, System-Tray-Icon, Serverwechsel per `Strg + ,` und saubere Fensterverwaltung.

## Lokal bauen (Windows)
```powershell
cd desktop-app
npm install
npm run build:win
```
Die fertigen `.exe`-Dateien liegen anschließend in `desktop-app/out/`:
- `Autowerk-Setup-1.0.0.exe` (klassischer Windows-Installer)
- `Autowerk-Portable-1.0.0.exe` (direkt startbar ohne Installation)
