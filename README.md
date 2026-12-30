# Sternfinder

Web-App (PWA) für den iPhone-Home-Bildschirm: Stern per Koordinaten eingeben (z. B. `18H 36M 56.3S +38° 47' 1.3"`), benennen, speichern und am Himmel wiederfinden, mit Kamera, Kompass und Lagesensor. Dazu Sternbilder, Mond, Planeten, Nebel und Galaxien mit bester Uhrzeit heute Nacht, Überflüge von ISS und Tiangong, rund 2,5 Millionen Sterne beim Heranzoomen.

- Alles läuft auf dem Gerät: kein Server, kein Konto. Sterne und Standort bleiben im Browser-Speicher. Nach dem ersten Laden auch offline (schwache Sterne nur dort, wo man schon herangezoomt hat). Einzige fremde Abfrage: Satellitenbahnen von CelesTrak, normalerweise höchstens alle 12 Stunden (nach einem Fehler frühestens nach 2), ohne Standort.
- `docs/` ist die fertige Seite (GitHub Pages, Branch `main`, Ordner `/docs`). Kein Build-Schritt.
- Nach jeder Änderung `VERSION` in `docs/sw.js` erhöhen, sonst sehen installierte Apps die alte Fassung. Bei neuen Sternkacheln (`docs/data/deep`) auch `TILES`.
- Tests: `npm test` (Koordinaten-Parser, Positionen gegen JPL Horizons, Missweisung, Planung, SGP4 gegen Referenzwerte). Lokal: `npm start`.
- Daten neu bauen: `python3 -I tools/build_data.py <Ordner mit Rohdaten>`

## Installieren
Seite in Safari öffnen, Teilen, „Zum Home-Bildschirm“.

## Quellen und Lizenzen
- Sterne: [HYG-Datenbank v4.1](https://github.com/astronexus/HYG-Database), CC BY-SA 4.0. `docs/data/stars.bin` und `names.json` sind daraus abgeleitet und stehen unter derselben Lizenz.
- Sternbildlinien und Namen: [d3-celestial](https://github.com/ofrohn/d3-celestial), © Olaf Frohn, BSD-3-Clause (Text in `docs/lizenzen.txt`).
- Offizielle Sternnamen: IAU Catalog of Star Names (Stand 2022), CC BY.
- Missweisung: World Magnetic Model 2025 (NOAA/NCEI).
- Mond und Planeten: JPL Horizons, Tabellen 2026 bis 2040 (`tools/build_ephem.mjs`); außerhalb genäherte Bahnelemente (Standish).
- Schwache Sterne: [ATHYG v3.2](https://github.com/astronexus/ATHYG-Database), CC BY-SA 4.0; Nebel und Galaxien: [OpenNGC](https://github.com/mattiaverga/OpenNGC), CC BY-SA 4.0 (`tools/build_deep.py`).
- Sternbild-Figuren: Johan Meuris für [Stellarium](https://github.com/Stellarium/stellarium-skycultures), Free Art License (`tools/build_figures.mjs`).
- Milchstraße und Mond: NASA/Goddard Scientific Visualization Studio (`tools/build_images.mjs`).
- Satellitenbahnen: [CelesTrak](https://celestrak.org/), Rechnung nach SGP4 (Vallado u. a. 2006).
