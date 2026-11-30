# Autowerk Android (Material You / Jetpack Compose)

Native Android-App für **Autowerk**, geschrieben in **Kotlin**, **Jetpack Compose** und **Material 3 / Material You**.  
Auf **Android 12+ / Samsung Galaxy (One UI)** passt sich die Oberfläche automatisch über *Dynamic Color* deinem System-Farbschema (Hell & Dunkel) an.

## Funktionen

- **Cockpit:** Fahrzeug-Health-Score, Assistenten-Zusammenfassung auf Deutsch, Quick-Update für den Kilometerstand, Online-Recherche anstoßen, KPI-Karten, Wartungsintervalle und Smart-Alerts.
- **Digitaler Service-Ordner & Wartung:** Wartungshistorie plus 3 Material-3-Ordner-Filter (**TÜV-Berichte**, **Inspektion**, **Sonstige Kleinigkeiten**), nativer PDF-/Dateipicker (`OpenDocument`), **Kamera-Scan** (`TakePicture` + `FileProvider`), direktes Öffnen im PDF-Viewer und Löschen.
- **Kfz-Versicherung:** Gesellschaft, Deckungsart (Haftpflicht / Teilkasko / Vollkasko), **1-Tap Schadenhotline** & Schutzbrief-Pannenhilfe, Policennummer mit 1-Tap-Kopieren, **Kilometer-Kontingent-Fortschrittsbalken („Noch X km frei“)**, Monats-/Jahresbeitrag, Kündigungsfrist, Kontakte und vollständiger Bearbeiten-Dialog.
- **TÜV & Räder:** Eigene Compose-Canvas-**StVZO-TÜV-Plakette** (offizieller 6-Jahres-Farbzyklus), Bremsen-Verschleißbalken für Vorder- und Hinterachse inkl. Bremsflüssigkeit sowie Reifensätze mit DOT-Alter und Profiltiefen (VL/VR/HL/HR).
- **Server:** Lokale WLAN-URL speichern (z. B. `http://192.168.178.20:3140`) und Verbindung testen – 100 % lokal ohne Cloud.

## Fertige APK bauen

### Option 1: Ohne Android Studio per GitHub Actions (empfohlen)
Sobald das Repository auf GitHub liegt, kompiliert der Workflow `.github/workflows/build-native-apps.yml` automatisch die installierbare **`Autowerk-Android-MaterialYou.apk`**.  
Eine komplette Schritt-für-Schritt-Anleitung findest du in der [`SIDELOADING.md`](../SIDELOADING.md) im Hauptverzeichnis.

### Option 2: Lokal bauen (Android Studio oder Gradle)
Voraussetzungen: **JDK 17** und das **Android SDK (API 35)**.

```bash
cd android-app
gradle assembleDebug
```

Die fertige APK liegt anschließend unter:

```text
android-app/app/build/outputs/apk/debug/app-debug.apk
```

## Tech-Stack

- **Kotlin** `2.0.21` + Compose Compiler Plugin
- **Android Gradle Plugin** `8.7.3` · **Gradle** `8.11.1`
- **Jetpack Compose BOM** `2025.02.00` · **Material 3** (inkl. Dynamic Color ab API 31)
- **OkHttp** `4.12.0` + Kotlin Coroutines + eingebautes `org.json` (ohne KAPT/KSP-Abhängigkeiten)
- `minSdk = 26` (Android 8.0+), `compileSdk = 35`, `targetSdk = 35`
