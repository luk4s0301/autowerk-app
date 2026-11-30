# Autowerk für Home Assistant

Autowerk lässt sich auf zwei Arten nahtlos mit **Home Assistant** verbinden:
entweder über die eingebaute REST-API von deinem PC/Server aus oder direkt als eigenes lokales Home-Assistant-Add-on mit Seitenleisten-Integration (**Ingress**).

---

## Option 1: Per REST-Sensoren verbinden (sofort nutzbar)

Wenn Autowerk bereits auf deinem Windows-PC, Mini-PC oder via Docker im Heimnetz läuft:

1. Öffne in Autowerk den Bereich **Home Assistant**.
2. Prüfe die Live-Sensoren und kopiere den fertigen `configuration.yaml`-Block.
3. Füge ihn in deine Home-Assistant-`configuration.yaml` ein und passe bei Bedarf die IP-Adresse deines PCs an (statt `localhost`).
4. Starte Home Assistant neu oder lade die REST-Integration neu.
5. Optional: Kopiere die fertige **Lovelace Dashboard-Karte** aus Autowerk direkt in dein Dashboard.

### Aktiver Push von Autowerk nach Home Assistant

Alternativ kannst du in Autowerk unter **Home Assistant → Aktiv an Home Assistant pushen** deine Home-Assistant-URL (z. B. `http://homeassistant.local:8123`) sowie einen **Long-Lived Access Token** (Profil → Sicherheit → Langlebige Zugriffstoken) hinterlegen und Sensoren auf Knopfdruck übertragen.

---

## Option 2: Als lokales Home Assistant Add-on betreiben

Mit dem mitgelieferten `Dockerfile` und der `homeassistant-addon/config.yaml` kannst du Autowerk direkt auf **Home Assistant OS** (z. B. Raspberry Pi, Home Assistant Green/Yellow oder Mini-PC) ausführen:

1. Erstelle auf deinem Home-Assistant-System den Ordner `/addons/autowerk` (z. B. über das Samba- oder SSH-Add-on).
2. Kopiere das gesamte Projektverzeichnis inkl. `Dockerfile` hinein und verschiebe `homeassistant-addon/config.yaml` als `config.yaml` in das Stammverzeichnis `/addons/autowerk/config.yaml`.
3. Öffne in Home Assistant **Einstellungen → Add-ons → Add-on-Store → (⋮) → Nach Updates suchen**.
4. Wähle **Autowerk** unter *Lokale Add-ons* aus und klicke auf **Installieren**.
5. Aktiviere **In der Seitenleiste anzeigen** und starte das Add-on.

Deine SQLite-Datenbank wird automatisch dauerhaft unter `/data/autowerk.db` gespeichert und bei Home-Assistant-Backups mitgesichert.

---

## Daten vom PC nach Home Assistant umziehen

1. Öffne Autowerk auf deinem PC → **Home Assistant → Backup**.
2. Klicke auf **JSON-Backup herunterladen** (`autowerk-backup-JJJJ-MM-TT.json`).
3. Öffne Autowerk in Home Assistant → **Home Assistant → Backup → Backup-Datei auswählen & importieren**.
4. Alle Fahrzeuge, Service-Historien, Reifen, TÜV-Berichte und Intervalle sind sofort verfügbar.
