import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as A from '../docs/js/astro.js'; import * as S from '../docs/js/sat.js';
const R = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
test('SGP4 gegen die offiziellen Prüfwerte (Vallado)', () => {
  let n = 0, worst = 0;
  for (const c of JSON.parse(R('sgp4.json'))) { const s = S.sgp4init(c.el); for (const [t, x, y, z] of c.rows) { const r = S.sgp4(s, t); assert.ok(r, `${c.id} ${t}`); const d = Math.hypot(r[0] - x, r[1] - y, r[2] - z); worst = Math.max(worst, d); assert.ok(d < .01, `${c.id} t=${t}: ${d} km`); n++; } }
  assert.ok(n > 100); console.log(n, 'Werte, größte Abweichung', worst.toExponential(1), 'km');
});
test('Nebelkatalog: Schaustücke vorhanden und sinnvoll eingestuft', async () => {
  const fs = await import('node:fs'), D = await import('../docs/js/dso.js');
  D.initDso(JSON.parse(fs.readFileSync(new URL('../docs/data/dso.json', import.meta.url))));
  for (const id of D.BEST) assert.ok(D.byId(id), id);
  assert.match(D.dsoGear(D.byId('C41')), /bloßem Auge/); assert.equal(D.title(D.byId('M42')), 'Orionnebel');
});
