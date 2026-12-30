// Baut docs/data/ephem.bin: geozentrische J2000-Örter (Lichtlaufzeit berücksichtigt) aus JPL Horizons.
// Aufbau: je Körper Float64 Start-JD, Float64 Schritt (Tage), Float64 Anzahl, dann n * [x, y, z, Entfernung AE] Float32 (auf 8 Byte aufgefüllt)
import fs from 'node:fs';
const B = [['301', '6h', .25], ['199', '2d', 2], ['299', '3d', 3], ['499', '4d', 4], ['599', '8d', 8], ['699', '8d', 8]], out = [];
for (const [id, step, dt] of B) {
  const q = new URLSearchParams({ format: 'json', COMMAND: `'${id}'`, OBJ_DATA: 'NO', MAKE_EPHEM: 'YES', EPHEM_TYPE: 'OBSERVER', CENTER: "'500@399'", START_TIME: "'2026-01-01'", STOP_TIME: "'2041-01-01'", STEP_SIZE: `'${step}'`, QUANTITIES: "'1,20'", CSV_FORMAT: 'YES', ANG_FORMAT: 'DEG', EXTRA_PREC: 'YES', CAL_FORMAT: 'JD' });
  const j = await (await fetch('https://ssd.jpl.nasa.gov/api/horizons.api?' + q)).json(), t = j.result?.split('$$SOE')[1]?.split('$$EOE')[0].trim().split('\n');
  if (!t) throw new Error(id + ' ' + JSON.stringify(j).slice(0, 400));
  const f = new Float32Array(t.length * 4); let jd0;
  t.forEach((l, i) => { const c = l.split(',').map(s => s.trim()), a = +c[3] * Math.PI / 180, d = +c[4] * Math.PI / 180; if (!i) jd0 = +c[0]; if (Math.abs(+c[0] - jd0 - i * dt) > 1e-6) throw new Error('Schritt'); f.set([Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d), +c[5]], i * 4); });
  if (f.some(Number.isNaN)) throw new Error('NaN ' + t[0]);
  out.push(Buffer.from(new Float64Array([jd0, dt, t.length]).buffer), Buffer.from(f.buffer)); console.log(id, t.length, jd0);
}
fs.writeFileSync(new URL('../docs/data/ephem.bin', import.meta.url), Buffer.concat(out));
