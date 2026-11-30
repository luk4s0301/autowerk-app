# Autowerk auf iPhone & Samsung Galaxy installieren (Sideloading-Anleitung)

Du brauchst **weder einen Mac noch Android Studio**, um die nativen Autowerk-Apps auf deinem **iPhone** (Liquid Glass `.ipa`) und deinem **Samsung Galaxy / Android-Smartphone** (Material You `.apk`) zu installieren.

GitHub Actions baut beide Apps kostenlos und vollautomatisch in der Cloud – danach ziehst du sie in wenigen Minuten direkt auf dein Handy.

---

## Schritt 1: Fertige `.ipa` und `.apk` ohne Mac & Android Studio erzeugen

1. **Projekt auf GitHub pushen:**
   Erstelle auf [github.com](https://github.com) ein neues (gern **privates**) Repository und lade dieses `autowerk`-Projekt hoch:
   ```bash
   git init
   git add .
   git commit -m "Autowerk inkl. iOS- und Android-App"
   git branch -M main
   git remote add origin https://github.com/DEIN-NAME/autowerk.git
   git push -u origin main
   ```
2. **Cloud-Build starten / prüfen:**
   - Öffne dein Repository im Browser und klicke oben auf den Tab **Actions**.
   - Wähle links den Workflow **„Build Native Autowerk Apps“**.
   - Der Build startet nach dem Push automatisch (oder jederzeit manuell über den Button **Run workflow**).
   - Nach ca. 3–6 Minuten erscheinen beide grünen Häkchen:
     - `Build Android APK (Material You)`
     - `Build iOS IPA (Liquid Glass, Unsigned)`
3. **Apps herunterladen:**
   - Scrolle auf der abgeschlossenen Workflow-Seite ganz nach unten zum Bereich **Artifacts**.
   - Lade dir die gewünschten Dateien herunter und entpacke das `.zip`:
     - **`Autowerk-iOS-LiquidGlass.ipa`** → für dein iPhone
     - **`Autowerk-Android-MaterialYou.apk`** → für dein Samsung Galaxy / Android-Handy

> **Tipp:** Sollte der iOS-Job melden, dass der Runner `macos-26` auf deinem GitHub-Tarif nicht verfügbar ist, ändere in `.github/workflows/build-native-apps.yml` einfach `runs-on: macos-26` auf `runs-on: macos-15` und starte den Workflow erneut.

---

## Schritt 2A: iPhone (Liquid Glass `.ipa`) unter Windows sideloaden

Die Datei `Autowerk-iOS-LiquidGlass.ipa` ist absichtlich unsigniert, damit du sie mit deiner eigenen (kostenlosen) Apple-ID signieren und installieren kannst.

### Option 1: Sideloadly *(am einfachsten unter Windows)*

1. Lade **Sideloadly** von [sideloadly.io](https://sideloadly.io) herunter und installiere es auf deinem Windows-PC.
   *(Hinweis: Falls noch nicht vorhanden, installiere iTunes & iCloud direkt von Apple – **nicht** aus dem Microsoft Store – damit Windows dein iPhone erkennt.)*
2. Schließe dein iPhone per USB-Kabel an deinen Windows-PC an und tippe auf dem iPhone bei Bedarf auf **„Diesem Computer vertrauen“**.
3. Starte **Sideloadly**:
   - Ziehe die Datei **`Autowerk-iOS-LiquidGlass.ipa`** einfach per Drag & Drop in das IPA-Feld links.
   - Prüfe, ob dein iPhone unter **iDevice** ausgewählt ist.
   - Gib deine **Apple-ID** ein (diese wird ausschließlich zum Signieren direkt bei Apple verwendet) und klicke auf **Start**.
4. **Auf dem iPhone einmalig vertrauen:**
   - Öffne am iPhone **Einstellungen → Allgemein → VPN und Geräteverwaltung** → tippe auf deine Apple-ID → **„Vertrauen“**.
   - Falls iOS danach fragt, aktiviere einmalig den **Entwicklermodus** unter **Einstellungen → Datenschutz & Sicherheit → Entwicklermodus** (erfordert einen kurzen Neustart).
5. Fertig – **Autowerk** erscheint direkt auf deinem Home-Bildschirm!

> **Hinweis zu kostenlosen Apple-IDs:** Ohne kostenpflichtiges Apple-Developer-Konto muss eine per Sideloadly installierte App alle **7 Tage** kurz neu signiert werden (Sideloadly kann das über WLAN automatisch erledigen, sobald der PC an ist). Deine Daten bleiben alle sicher auf deinem lokalen Autowerk-Server!

---

### Option 2: AltStore / SideStore *(automatische 7-Tage-Verlängerung im WLAN)*

Wenn du das iPhone nicht jede Woche anschließen möchtest, sind **AltStore** oder **SideStore** perfekt:

- **SideStore (ohne PC im WLAN verlängern):**
  1. Einmalige Einrichtung nach Anleitung auf [sidestore.io](https://sidestore.io).
  2. Kopiere `Autowerk-iOS-LiquidGlass.ipa` in die Apple-**Dateien**-App (z. B. über iCloud Drive).
  3. Öffne **SideStore → My Apps → `+`** und wähle `Autowerk-iOS-LiquidGlass.ipa` aus.
  4. Danach kannst du die App jederzeit direkt auf dem iPhone per Tipp auf **Refresh All** verlängern.
- **AltStore (automatischer Sync über Windows-PC im WLAN):**
  1. Installiere **AltServer** für Windows von [altstore.io](https://altstore.io) und richte AltStore auf deinem iPhone ein.
  2. Sende `Autowerk-iOS-LiquidGlass.ipa` ans iPhone, öffne sie in **AltStore → My Apps → `+`**.
  3. Solange dein Windows-PC im selben WLAN läuft, erneuert AltStore die Signatur automatisch im Hintergrund.

---

## Schritt 2B: Samsung Galaxy / Android (Material You `.apk`) installieren

Auf Samsung Galaxy und allen anderen Android-Smartphones (Android 8.0+, Material You Dynamic Color ab Android 12) dauert die Installation unter einer Minute – ganz ohne 7-Tage-Limit:

1. Übertrage **`Autowerk-Android-MaterialYou.apk`** auf dein Smartphone (z. B. per USB-Kabel, Windows Quick Share, WhatsApp/Telegram an dich selbst oder Google Drive).
2. Öffne die Samsung-App **Eigene Dateien** (bzw. *Files*) und tippe auf **`Autowerk-Android-MaterialYou.apk`**.
3. Falls Android beim ersten Mal warnt:
   - Tippe auf **Einstellungen** → aktiviere **„Aus dieser Quelle zulassen“** → gehe einen Schritt zurück.
4. Tippe auf **Installieren** und anschließend auf **Öffnen**.
5. **Fertig!** Auf Samsung Galaxy (One UI / Android 12+) übernimmt Autowerk automatisch deine System- und Hintergrundfarben (*Material You*).

---

## Schritt 3: Handy-App mit dem lokalen Autowerk-Server verbinden

Beide nativen Apps sprechen direkt mit deinem eigenen Autowerk-Server im Heimnetzwerk – **keine Cloud, kein Account, 100 % lokal**.

1. Starte Autowerk auf deinem PC oder Heimserver (z. B. `npm run dev` oder `npm start`).
2. Öffne die Autowerk Web-App am PC unter `http://localhost:3140` und wechsle in den Tab **Handy-App**.
3. Dort siehst du deine lokale WLAN-Adresse (z. B. `http://192.168.178.20:3140`).
4. Öffne auf dem iPhone oder Samsung Galaxy die **Autowerk-App**:
   - Wechsle unten auf den Tab **Server** (bzw. *Einstellungen*).
   - Trage deine WLAN-Adresse (z. B. `http://192.168.178.20:3140`) ein und tippe auf **Verbinden**.
5. Deine Fahrzeuge, TÜV-Plakette, Versicherung, Wartungen und PDF-Dokumente erscheinen sofort!

### Kurz-Check, falls die Verbindung nicht sofort klappt

- **Gleiches WLAN:** Smartphone und PC/Server müssen im selben Heimnetzwerk sein (nicht im Gäste-WLAN und nicht im Mobilfunk).
- **Windows-Firewall:** Wenn Windows beim ersten Start von Node.js nach Netzwerkzugriff gefragt hat, muss **Privates Netzwerk** erlaubt sein (Port `3140` TCP eingehend). Falls nötig, in der Windows-PowerShell (als Administrator) einmalig freigeben:
  ```powershell
  New-NetFirewallRule -DisplayName "Autowerk Server (Port 3140)" -Direction Inbound -Protocol TCP -LocalPort 3140 -Action Allow -Profile Private
  ```
- **iPhone „Lokales Netzwerk“:** Prüfe unter *Einstellungen → Apps → Autowerk*, dass **Lokales Netzwerk** aktiviert ist.
