// Baut docs/data/figures.bin (alle Zeichnungen hintereinander, WebP) und docs/data/figures.json (Lage am Himmel).
// Aufruf: node tools/build_figures.mjs <Ordner mit index.json und illustrations/ aus Stellarium/stellarium-skycultures, western>
import fs from 'node:fs'; import path from 'node:path';
import { cat, initCatalog } from '../docs/js/catalog.js';
import { vec } from '../docs/js/astro.js';
const src = process.argv[2], D = new URL('../docs/data/', import.meta.url), J = f => JSON.parse(fs.readFileSync(new URL(f, D)));
const b = fs.readFileSync(new URL('stars.bin', D)); initCatalog(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), J('names.json'), J('constellations.json'), null);
const inv = ([a, b, c, d, e, f, g, h, i]) => { const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, q = a * A + b * B + c * C; return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(x => x / q); };
const mul = (A, B) => [0, 1, 2].flatMap(r => [0, 1, 2].map(c => A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]));
const out = [], bin = []; let off = 0;
for (const c of JSON.parse(fs.readFileSync(path.join(src, 'index.json'))).constellations) {
  if (!c.image) continue; const { file, size: [w, h], anchors } = c.image, d = fs.readFileSync(path.join(src, file)), iau = c.iau || c.id.split(' ').at(-1), id = cat.cons.find(x => x.id.toLowerCase() === iau.toLowerCase())?.id;
  if (!id) throw new Error('unbekannt: ' + iau);
  const v = anchors.map(a => { const i = cat.hip.indexOf(a.hip); if (i < 0) throw new Error(`${id}: HIP ${a.hip} fehlt`); return vec(cat.ra[i], cat.dec[i]); });
  // Bildpunkt (u, v, 1) mit u, v in 0..1 -> Richtung am Himmel: durch die drei Ankersterne eindeutig bestimmt
  const P = [0, 1].map(k => anchors.map(a => a.pos[k] / [w, h][k])), m = mul([0, 1, 2].flatMap(k => v.map(x => x[k])), inv([...P[0], ...P[1], 1, 1, 1]));
  out.push({ id, off, len: d.length, m: m.map(x => +x.toFixed(6)) }); bin.push(d); off += d.length;
}
fs.writeFileSync(new URL('figures.bin', D), Buffer.concat(bin)); fs.writeFileSync(new URL('figures.json', D), JSON.stringify(out)); console.log(out.length, 'Figuren', off, 'Byte');
