# Autowerk — Dein lokaler Fahrzeug- & Wartungsassistent

**Autowerk** ist eine lokale, datenschutzfreundliche Web-App zur Verwaltung deiner Fahrzeuge. Sie erinnert dich proaktiv in klarem Deutsch an anstehende Services, Ölwechsel, Bremsenverschleiß, Reifenalter (DOT) und TÜV/HU-Termine – ganz ohne Cloud-Zwang, Werbung oder Abo.

---

## Highlights

- **Proaktives Fahrzeug-Cockpit**: Gesundheitswert (Health Score), verständliche Zusammenfassung („In 2 Monaten ist dein Ölservice fällig…“) und priorisierte Hinweise.
- **Deutsche Fahrzeugdaten**: Volle Unterstützung für **HSN / TSN** (Ziffern 2.1 & 2.2 im Fahrzeugschein), **FIN / VIN**, Kennzeichen-Darstellung, kW/PS-Umrechnung und Kilometerstand-Verlauf.
- **Service & Wartungsintervalle**: Ölservice, Inspektion, Bremsflüssigkeit, Zahnriemen/Steuerkette, Zündkerzen, Filter, Klimaservice und mehr – nach Zeit **und** Kilometern berechnet.
- **Bremsen-Assistent**: Getrennte Verschleißprognose für Vorder- & Hinterachse (Beläge & Scheiben) inkl. Berücksichtigung von Rekuperation bei Hybrid- und E-Autos.
- **Reifen & Räder**: Verwaltung von Sommer-, Winter- und Ganzjahresreifen mit automatischer **DOT-Auswertung** (ADAC-Empfehlung 6 / 8 / 10 Jahre), 4-Rad-Profiltiefe (VL / VR / HL / HR) und **O-bis-O-Hinweis**.
- **TÜV / HU & AU**: Offizielle **StVZO-Plakettenfarbe**, Fälligkeits-Countdown, interaktive Vorbereitungs-Checkliste und Prüfhistorie.
- **Digitaler Service-Ordner (PDFs & Scans)**: Gescannte Belege & PDFs direkt unter der Historie in den 3 Ordnern **TÜV-Berichte**, **Inspektion** und **Sonstige Kleinigkeiten** verwalten, mit Wartungseinträgen verknüpfen und im Browser ansehen.
- **Versicherungsdaten & Kilometer-Kontingent**: Gesellschaft, Policennummer, Deckung (Haftpflicht / Teilkasko / Vollkasko + Selbstbeteiligung), monatlicher/halbjährlicher/jährlicher Beitrag, Kündigungsfrist, Anschrift, 24h-Schadenhotline sowie Live-Berechnung deiner **Rest-Kilometer** im Versicherungsjahr.
- **Echte native Apps zum Sideloaden (iPhone & Android)**:
  - **iPhone (`ios-app/`)**: Native SwiftUI-App mit **Apple iOS 26 Liquid Glass** und **Dynamic Island Live Activities** (Unfall-Notfallkarte, Parkuhr-Countdown, Live-Recherche) als `.ipa` für AltStore / SideStore / Sideloadly.
  - **Android / Samsung (`android-app/`)**: Native Kotlin + Jetpack Compose App mit **Material You** als direkt installierbare `.apk`.
  - **Cloud-Build ohne Mac & ohne Android Studio**: Über `.github/workflows/build-native-apps.yml` — siehe [`SIDELOADING.md`](SIDELOADING.md).
- **Online-Hintergrund-Recherche**: Ruft anhand von Modell, HSN/TSN und FIN passende Motoröl-Normen, Serviceintervalle und bekannte Rückrufe ab (optional zusätzlich mit eigenem OpenAI-kompatiblen KI-Endpunkt / Ollama).
- **Home Assistant Ready**: Fertige REST-Sensoren, `configuration.yaml`- & Lovelace-Generator, aktiver API-Push sowie Docker- und Home-Assistant-Add-on-Konfiguration.
- **100 % Lokal**: Alle Daten liegen in einer lokalen SQLite-Datenbank (`data/autowerk.db`) mit 1-Klick-JSON-Backup.

---

## Schnellstart unter Windows

1. Doppelklick auf **`Autowerk starten.bat`** im Projektordner.
2. Beim ersten Start baut das Skript automatisch Frontend & Server (falls noch nicht geschehen).
3. Dein Browser öffnet sich automatisch unter **[http://localhost:3140](http://localhost:3140)**.

*(Alternativ steht auch `start-autowerk.ps1` für PowerShell zur Verfügung. Voraussetzung: Node.js 22.5+ oder 24 LTS.)*

---

## Entwicklung & Skripte

```bash
# Abhängigkeiten installieren
npm install

# Entwicklungsmodus (Backend mit Auto-Reload auf :3140 + Vite Frontend auf :5173)
npm run dev

# Produktions-Build erstellen (Frontend + Server)
npm run build

# Produktions-Server starten (http://localhost:3140)
npm start

# TypeScript-Prüfung (Frontend & Backend)
npm run typecheck

# Automatisierte Tests ausführen
npm test
```

---

## Backup & Datenschutz

- Sämtliche Daten werden ausschließlich lokal unter `data/autowerk.db` gespeichert.
- In der App unter **Home Assistant → Backup** kannst du jederzeit ein vollständiges **JSON-Backup** (`autowerk-backup-JJJJ-MM-TT.json`) herunterladen und auf einem anderen Gerät oder in Home Assistant wiederherstellen.

---

## Docker & Home Assistant

### Mit Docker Compose starten

```bash
docker compose up -d --build
```

Autowerk ist anschließend unter **[http://localhost:3140](http://localhost:3140)** erreichbar. Die Datenbank bleibt dauerhaft im lokalen Ordner `./data` gespeichert.

### Home Assistant Integration

Eine ausführliche Anleitung zur Anbindung per `configuration.yaml`, aktivem Push sowie zur Installation als **Home Assistant Add-on** findest du in [`homeassistant-addon/README.md`](homeassistant-addon/README.md).
