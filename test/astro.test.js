import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as A from '../docs/js/astro.js'; import * as P from '../docs/js/plan.js';
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} statt ${b}`);
const J = f => JSON.parse(fs.readFileSync(new URL(f, import.meta.url)));

test('Koordinaten in vielen Schreibweisen', () => {
  const ra = (18 + 36 / 60 + 56.3 / 3600) * 15, dec = 38 + 47 / 60 + 1.3 / 3600;
  for (const s of [
    `RA: 18H 36M 56.3S   DEC: +38° 47' 1.3"`, `Koordinaten des Sterns\nRA: 18H 36M 56.3S   DEC: +38° 47' 1.3"\nRegistration Number: 4711-0815`,
    `36 M 18 H 56,3 S, +38° 47′ 1,3″`, `18h36m56.3s +38d47m01.3s`, `18:36:56.3 +38:47:01.3`, `18 36 56.3 38 47 01.3`,
    `18ʰ 36ᵐ 56,3ˢ / 38° 47’ 1,3”`, `18 Std 36 Min 56,3 Sek; 38 Grad 47 Min 1,3 Sek`, `279.234583 +38.783694`, `RA 279,234583° Dek 38,783694°`,
    `DEC: +38° 47' 1.3" RA: 18H 36M 56.3S`, `18H36M56.3S+38°47'01.3''`, `RA 18h 36' 56.3" Dec 38° 47' 1.3"`,
    `36M 18H 56.3S 47' +38° 1.3"`, `RA 18H 36M 56.3S DEC 47' +38° 1.3"`, `18H, 36M, 56.3S, +38°, 47', 1.3"`, `DEC +38 47 1.3 RA 18 36 56.3`, `DEC: +38.783694 RA: 279.234583`,
    `RA 18 36 56.3 DEC +38 47 1.3 (J2000)`, `Dec +38° 47' 1.3", RA 18:36:56.3`, `18:36:56.3 +38° 47' 1.3"`, `18h 36m 56.3s 38 47 1.3`, `18h36m56.3s +38 47 1.3`,
    `Rektaszension: 18 Stunden, 36 Minuten, 56.3 Sekunden Deklination: 38 Grad, 47 Minuten, 1.3 Sekunden`,
  ]) { const r = A.parseCoords(s); assert.ok(!r.error, `${s} -> ${r.error}`); near(r.ra, ra, 2e-5, s); near(r.dec, dec, 2e-5, s); }
  for (const s of [`RA 6h 45m 8.9s Dec 16° 42' 58" S`, `6h 45m 8.9s, S 16° 42' 58"`, `6h 45m 8.9s south 16° 42' 58"`, `RA 6h 45m 8.9s Dec minus 16° 42' 58"`, `6h 45m 8.9s 16° 42' 58" (südlich)`, `6h 45m 8.9s -16 42 58`]) near(A.parseCoords(s).dec, -16.71611, 1e-4, s);
  near(A.parseCoords(`5h 0m 0s −0° 30' 0"`).dec, -.5, 1e-9, 'minus null');
  for (const s of ['', 'Hallo', '18h 15m 15s', '25h 0m 0s +10°', '18h 61m 0s +10°', '18h 1m 0s +95°', '18h 1m 0s +10° 70\'']) assert.ok(A.parseCoords(s).error, s);
  assert.equal(A.fmtRa(ra), '18h 36m 56,3s'); assert.equal(A.fmtDec(dec), '+38° 47′ 01,3″'); assert.equal(A.fmtDec(-.5), '−00° 30′ 00,0″');
});
test('Sonne, Mond, Planeten gegen JPL Horizons', () => {
  const { site, rows } = J('horizons.json'); assert.equal(rows.length, 35);
  for (const r of rows) {
    const ms = (r.jd - 2440587.5) * 864e5; let e, mag;
    if (r.n === 'Sonne') e = A.mul(A.enuMatrix(ms, site.lat, site.lon), A.sunDate(ms).v);
    else if (r.n === 'Mond') e = A.moonENU(ms, site.lat, site.lon).enu;
    else { const p = A.planet(r.n, ms); mag = p.mag; e = A.mul(A.skyMatrix(ms, site.lat, site.lon), p.v); }
    const sep = A.sepDeg(e, A.fromAltAz(r.alt, r.az)); assert.ok(sep < .15, `${r.n} ${r.when}: ${sep.toFixed(3)} Grad daneben`);
    if (mag !== undefined && r.n !== 'Merkur') near(mag, r.mag, r.n === 'Venus' ? .5 : .35, r.n + ' Helligkeit');
  }
});
test('Missweisung', () => { const w = J('../docs/data/wmm2025.json'), t = Date.UTC(2026, 11, 29);
  for (const [lat, lon, d, tol] of [[48.14, 11.58, 4.6, .6], [40.7, -74, -12.5, .8], [-33.9, 151.2, 12.8, .6]]) near(A.declination(lat, lon, t, w), d, tol, `${lat}`); });
test('Bester Zeitpunkt', () => {
  const v = A.vec(270, 55), t = Date.UTC(2026, 11, 29, 22), n = P.makeNight(t, 48.14, 11.58);
  assert.equal(n.level, -18); const b = P.tonight(n, v), rs = P.riseSet(n, v);
  assert.ok(rs.always); assert.ok(b.ok);
  const ori = A.vec(83, 0); assert.equal(P.monthText(P.months(ori, 2026, 48.14, 11.58).best), 'November bis März');
  assert.ok(P.riseSet(n, A.vec(186, -63)).never);
});
test('Randfälle der Nachtplanung', () => {
  const at = (y, m, d, h, mi) => Date.UTC(y, m - 1, d, h, mi), N = t => P.currentNight(t, 48.14, 11.58);
  let t = at(2027, 3, 15, 22, 30); const rigel = A.vec(78.63, -8.2), acrux = A.vec(186.65, -63.1);
  assert.equal(P.tonight(N(t), rigel, { after: t }).reason, 'vorbei');
  t = at(2026, 12, 30, 5, 45); assert.equal(P.tonight(N(t), acrux, { after: t }).reason, 'nie');
  t = at(2026, 12, 29, 17, 24); const r = P.tonight(N(t), A.vec(273, 54), { after: t }); assert.equal(r.windows.length, 2); assert.ok(r.t - t < 9e5, 'abends statt morgens');
  t = at(2028, 7, 16, 0, 0); const n = N(t), v = A.planet('Venus', at(2028, 7, 16, 2, 48)).v; assert.ok(P.tonight(n, v, { sunLimit: -6, minAlt: 10 }).ok, 'Venus in der Dämmerung');
  const m = P.moonRiseSet(N(at(2026, 12, 9, 18, 0))); assert.ok(m.rise && m.set);
});
test('Texterkennungsfehler: eindeutige werden berichtigt, unklare abgelehnt', () => {
  const ra = (18 + 15 / 60 + 15.8 / 3600) * 15, dec = 54 + 8 / 60 + 27.4 / 3600;
  for (const s of [`I8H 15M 15.8S +54° 08' 27.4"`, `l8H I5M l5.8S +54° O8' 27.4"`, `18H15M15.8S+54°08'27.4"`, `J2000 18H 15M 15.8S +54° 08' 27.4"`, `RA 18H 15M 15.8SDEC+54° 08' 27.4"`, `DEC: +54° 08' 27.4" RA: 18H 15M 15.8S`]) { const r = A.parseCoords(s); near(r.ra, ra, 2e-5, s); near(r.dec, dec, 2e-5, s); }
  for (const s of [`18H 1SM 15.8S +54° 08' 27.4"`, `1BH 15M 15.8S +54° 08' 27.4"`, `18H 15M 15.8S +S4° 08' 27.4"`]) assert.equal(A.parseCoords(s).error, 'format', s);
});
test('Vergangene Fenster, helle Sterne in der Dämmerung', () => {
  const t = Date.UTC(2027, 5, 21, 20, 28), n = P.currentNight(t, 47.7, 9.06), reg = A.vec(152.093, 11.967), late = P.tonight(n, reg, { after: t }), b = P.tonight(n, reg, { after: t, sunLimit: Math.max(n.level, -8), minAlt: 10 });
  assert.ok(b.alt > (late.alt ?? -90) || late.reason === 'tag'); assert.ok(b.windows.every(w => w.to >= t));
});
