# Sternfinder

Web-App (PWA) für den iPhone-Home-Bildschirm: Stern per Koordinaten eingeben (z. B. `18H 36M 56.3S +38° 47' 1.3"`), benennen, speichern und am Himmel wiederfinden, mit Kamera, Kompass und Lagesensor. Dazu Sternbilder, Mond und Planeten mit bester Uhrzeit heute Nacht und besten Monaten.

- Alles läuft auf dem Gerät: kein Server, kein Konto. Sterne und Standort bleiben im Browser-Speicher. Nach dem ersten Laden auch offline.
- `docs/` ist die fertige Seite (GitHub Pages, Branch `main`, Ordner `/docs`). Kein Build-Schritt.
- Nach jeder Änderung `VERSION` in `docs/sw.js` erhöhen, sonst sehen installierte Apps die alte Fassung.
- Tests: `npm test` (Koordinaten-Parser, Positionen gegen JPL Horizons, Missweisung, Planung). Lokal: `npm start`.
- Daten neu bauen: `python3 -I tools/build_data.py <Ordner mit Rohdaten>`

## Installieren
Seite in Safari öffnen, Teilen, „Zum Home-Bildschirm“.

## Quellen und Lizenzen
- Sterne: [HYG-Datenbank v4.1](https://github.com/astronexus/HYG-Database), CC BY-SA 4.0. `docs/data/stars.bin` und `names.json` sind daraus abgeleitet und stehen unter derselben Lizenz.
- Sternbildlinien und Namen: [d3-celestial](https://github.com/ofrohn/d3-celestial), © Olaf Frohn, BSD-3-Clause (Text in `docs/lizenzen.txt`).
- Offizielle Sternnamen: IAU Catalog of Star Names (Stand 2022), CC BY.
- Missweisung: World Magnetic Model 2025 (NOAA/NCEI).
- Planetenbahnen: genäherte Bahnelemente von JPL (Standish).
