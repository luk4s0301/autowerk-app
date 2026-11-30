# Autowerk Mobile App (iPhone & Samsung Galaxy)

Dieses Verzeichnis enthält das **native Expo / React Native Starter-Projekt** (Expo SDK 52 + TypeScript) für **Autowerk**. Es ergänzt die sofort nutzbare Web-App (PWA), wenn du Autowerk später als native App über **Expo Go**, **Apple TestFlight / App Store (`.ipa`)** oder direkt als **Samsung Galaxy APK (`.apk`)** installieren möchtest.

## Enthaltene Funktionen

- **Cockpit**: Health Score, Assistenten-Kurzcheck, aktive Warnungen, nächste Wartungsintervalle und schneller Kilometerstand-Eintrag an der Tankstelle.
- **Digitaler Service-Ordner**: Alle 3 Ordner (*TÜV-Berichte*, *Inspektion*, *Sonstige Kleinigkeiten*) mit direktem **Kamera-Scan**, **Foto-Auswahl** und **PDF-Upload** über `FormData` an deinen lokalen Autowerk-Server.
- **Reifen & TÜV**: Farbige TÜV-Plakette mit Countdown, Bremsen-Kurzcheck und DOT-/Profil-Analyse aller Reifensätze.
- **Verbindung**: Frei konfigurierbare Server-URL (lokale WLAN-IP deines PCs oder Home-Assistant-/Reverse-Proxy-Adresse) mit lokalem `AsyncStorage` und Verbindungstest (`/api/health`).

---

## Schnellstart mit Expo Go (iPhone & Samsung)

1. Stelle sicher, dass der lokale Autowerk-Server läuft (`npm run dev` oder `npm start` im Hauptordner).
2. Installiere auf deinem Smartphone die kostenlose App **Expo Go** (App Store / Google Play Store).
3. Starte das Mobile-Projekt im Terminal:

```bash
cd mobile-app
npm install
npx expo start
```

4. Scanne den angezeigten Expo-QR-Code:
   - **iPhone**: direkt mit der Apple-Kamera-App.
   - **Samsung Galaxy**: direkt in der **Expo Go**-App.
5. Öffne in der App unten den Tab **Verbindung** und trage deine lokale Autowerk-Adresse ein (z. B. `http://192.168.178.42:3140` — diese wird dir auch in der Autowerk Web-UI unter **Handy-App** angezeigt).

---

## Native Builds (.apk für Samsung & .ipa für iPhone) via EAS Build

Wenn du eine eigenständige App ohne Expo Go erstellen möchtest:

1. EAS CLI installieren & einloggen:
   ```bash
   npm install -g eas-cli
   eas login
   cd mobile-app
   eas build:configure
   ```

2. **Samsung Galaxy / Android APK** (direkt installierbar ohne Play Store):
   ```bash
   eas build --platform android --profile preview
   ```
   *(Tipp: Im `eas.json`-Profil `preview` `"android": { "buildType": "apk" }` setzen.)*

3. **iPhone / iOS Build** (TestFlight / App Store, Apple Developer Account erforderlich):
   ```bash
   eas build --platform ios --profile production
   ```

---

## Hinweise zum lokalen Netzwerk (WLAN)

- **Android (`usesCleartextTraffic: true`)** und **iOS (`NSAllowsLocalNetworking: true` + `NSLocalNetworkUsageDescription`)** sind bereits in `app.json` vorkonfiguriert, damit Verbindungen zu lokalen `http://192.168.x.x:3140`-Adressen im Heim-WLAN reibungslos funktionieren.
- **Windows-Firewall**: Falls dein Handy den Autowerk-Server im WLAN nicht erreicht, erlaube in der Windows-Defender-Firewall eingehende Verbindungen für **Node.js** im privaten Netzwerk.
- **App-Icons für Store-Builds**: Für spätere Store-Releases kannst du die Icons aus `../public/icons/` in `mobile-app/assets/` kopieren und in `app.json` unter `icon` / `adaptiveIcon.foregroundImage` eintragen.
