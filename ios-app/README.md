# Autowerk für iOS (iOS 26 Liquid Glass & Dynamic Island)

Native iPhone-App in **Swift & SwiftUI** für deinen lokalen **Autowerk**-Server — gestaltet nach Apples offiziellem **iOS 26 Liquid Glass Design** (mit sauberem `.ultraThinMaterial`-Fallback für iOS 18–25) sowie echten **ActivityKit / WidgetKit Dynamic Island Live Activities**.

## Highlights

- **iOS 26 Liquid Glass APIs**: `.glassEffect(...)`, `GlassEffectContainer`, `.glassEffectID`, `.buttonStyle(.glass)` / `.buttonStyle(.glassProminent)`, `.tabBarMinimizeBehavior(.onScrollDown)` und `.tabViewBottomAccessory` (kompiliert sauber auf **Xcode 26 / iOS 26 SDK** und **Xcode 16 / iOS 18 SDK**).
- **Dynamic Island & Sperrbildschirm Live Activities (`AutowerkWidgets`)**:
  1. **Unfall- & Pannen-Notfallkarte**: 1-Tap aus dem Versicherungs-Tab mit Kennzeichen, Gesellschaft, Deckung, großer Policennummer, FIN/VIN und direktem **24h-Schadenhotline-Anrufbutton** (`tel://`).
  2. **Parkuhr / Parkschein-Countdown**: 30 / 60 / 90 / 120 Min.-Presets mit live tickendem nativem Countdown und Fortschrittsbalken.
  3. **Online-Wartungsrecherche**: Live-Fortschritt direkt in der Dynamic Island beim Starten der Hersteller-Recherche.
- **5 native Tabs**: Cockpit, Digitaler Service-Ordner (inkl. PDF- & Foto-Upload via Dateien-App / Fotos), Versicherung & Kilometer-Kontingent, TÜV-Plakette & Räder/Bremsen, Server- & Island-Steuerung.

---

## Projekt lokal mit XcodeGen + Xcode bauen (macOS)

1. **XcodeGen installieren** (falls noch nicht vorhanden):
   ```bash
   brew install xcodegen
   ```
2. **Xcode-Projekt generieren**:
   ```bash
   cd ios-app
   xcodegen generate
   open Autowerk.xcodeproj
   ```
3. In Xcode unter **Signing & Capabilities** dein Apple-Entwicklerkonto (auch kostenlose Apple-ID möglich) für beide Targets (`Autowerk` und `AutowerkWidgets`) auswählen und direkt auf dein iPhone installieren (**⌘R**).

---

## Unsignierte `.ipa` bauen (z. B. via GitHub Actions) & per Sideload installieren

Für Sideloading über **AltStore**, **SideStore** oder **Sideloadly** lässt sich eine unsignierte `.ipa` direkt ohne Apple-Developer-Zertifikat auf macOS / GitHub Actions erzeugen:

```bash
cd ios-app
xcodegen generate

xcodebuild build \
  -project Autowerk.xcodeproj \
  -scheme Autowerk \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -derivedDataPath build \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY=""

mkdir -p build/Payload
cp -R build/Build/Products/Release-iphoneos/Autowerk.app build/Payload/
(cd build && zip -qr Autowerk.ipa Payload)
```

Die fertige **`Autowerk.ipa`** anschließend einfach über:
- **AltStore / SideStore** (direkt auf dem iPhone öffnen & signieren) oder
- **Sideloadly** (Windows/macOS per USB oder WLAN-Sync)

auf deinem iPhone installieren.

> **Hinweis zu Live Activities beim Sideloading:** AltStore/SideStore fragen beim Installieren nach den App-Extensions (`de.autowerk.app.widgets`). Wähle unbedingt **„Keep App Extensions“**, damit die Dynamic Island Live Activities funktionieren!

---

## Mit deinem Autowerk-Server verbinden

1. Starte Autowerk auf deinem PC/NAS (`npm run dev` bzw. Port `3140`).
2. Öffne in der iPhone-App den Tab **Server** und trage deine lokale WLAN-Adresse ein (z. B. `http://192.168.2.177:3140`).
3. Tippe auf **Speichern & testen** — fertig!
