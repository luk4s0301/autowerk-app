# Autowerk — Home Assistant App (Add-on)

Mit dieser Home-Assistant-App läuft dein **Autowerk-Server rund um die Uhr** auf deinem Home-Assistant-Server – dein Laptop muss dafür nicht mehr an sein!

## Funktionen direkt in Home Assistant

- **In der Seitenleiste (Ingress):** Öffne Autowerk direkt über die Home-Assistant-Seitenleiste ohne Port-Eingabe.
- **24/7-Server für iPhone & Android App:** Port `3140` wird freigegeben, sodass deine native **iPhone-App (Liquid Glass)** und **Android-App (Material You)** sich jederzeit mit `http://<dein-home-assistant>:3140` verbinden können.
- **Lokale Datenspeicherung:** Deine SQLite-Datenbank (`/data/autowerk.db`) und alle hochgeladenen PDFs im Service-Ordner (`/data/documents/`) werden automatisch in deinen Home-Assistant-Backups mitgesichert!
- **Home-Assistant-Sensoren:** Unter *Home Assistant & Setup* in der App findest du die fertige `configuration.yaml` für TÜV-Countdown, Ölservice, Reifenalter und Versicherungs-Restkilometer.

## Konfiguration

- `online_research_enabled`: Aktiviert die automatische Online-Wartungsrecherche (Ölservice-Intervalle, Spezifikationen & Rückrufe).
- `ha_api_token` *(optional)*: Falls gesetzt, schützt dieses Token die `/api/ha/*`-Sensorendpunkte mit `Authorization: Bearer <token>`.
