import { vec, dot, sepDeg, D2R } from './astro.js';
export const cat = { n: 0 };
const DE = { Vega: 'Wega', Arcturus: 'Arktur', Betelgeuse: 'Beteigeuze', Altair: 'Atair', Procyon: 'Prokyon', Castor: 'Kastor', Polaris: 'Polarstern', Alcor: 'Alkor', Pleione: 'Plejone', Alcyone: 'Alkione', Electra: 'Elektra' };

export async function loadCatalog(base = '') {
  const get = async f => { const r = await fetch(base + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r; };
  const [bin, names, cons, wmm] = await Promise.all([
    get('data/stars.bin').then(r => r.arrayBuffer()), get('data/names.json').then(r => r.json()),
    get('data/constellations.json').then(r => r.json()), get('data/wmm2025.json').then(r => r.json())]);
  initCatalog(bin, names, cons, wmm);
}
export function initCatalog(bin, names, cons, wmm) {
  const n = new Uint32Array(bin, 0, 1)[0]; let o = 4;
  const arr = (T, k) => { cat[k] = new T(bin, o, n); o += n * T.BYTES_PER_ELEMENT; };
  for (const k of ['ra', 'dec', 'ly']) arr(Float32Array, k);
  for (const k of ['hip', 'hd']) arr(Uint32Array, k);
  for (const k of ['pmra', 'pmdec', 'mag', 'ci']) arr(Int16Array, k);
  for (const k of ['con', 'sp']) arr(Uint8Array, k);
  Object.assign(cat, { n, names, cons, wmm, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n) });
  const yr = (Date.now() - Date.UTC(2000, 0, 1, 12)) / (365.25 * 864e5) / 3.6e6;
  for (let i = 0; i < n; i++) {
    const d = cat.dec[i] + cat.pmdec[i] * yr, a = cat.ra[i] + cat.pmra[i] * yr / Math.max(.01, Math.cos(cat.dec[i] * D2R));
    const c = Math.cos(d * D2R); cat.x[i] = c * Math.cos(a * D2R); cat.y[i] = c * Math.sin(a * D2R); cat.z[i] = Math.sin(d * D2R);
  }
  for (const c of cons) {
    c.v = vec(c.c[0], c.c[1]); c.seg = c.lines.map(l => l.map(p => vec(p[0], p[1])));
    c.mag = cat.mag[c.top] / 100;
  }
}
export const starVec = i => [cat.x[i], cat.y[i], cat.z[i]];
/** Eigenname + ob er offiziell (IAU) ist, sonst Bayer/Flamsteed/Katalognummer */
export function starName(i) {
  const e = cat.names[i], c = cat.cons[cat.con[i]];
  const desig = e?.[2] ? `${e[2]} ${c.gen}` : e?.[3] ? `${e[3]} ${c.gen}` : cat.hip[i] ? `HIP ${cat.hip[i]}` : cat.hd[i] ? `HD ${cat.hd[i]}` : 'Stern ohne Nummer';
  const proper = e?.[0] || '', de = DE[proper] || proper;
  return { proper: de, latin: de !== proper ? proper : '', official: !!e?.[1], desig, title: de || desig, short: de || (e?.[2] || '') };
}
/** Nächster Katalogstern zu J2000-Koordinaten (Katalogposition ohne Eigenbewegung) */
export function nearest(ra, dec, maxSec = 60) {
  const v = vec(ra, dec); let b = -1, bd = maxSec;
  for (let i = 0; i < cat.n; i++) {
    if (Math.abs(cat.dec[i] - dec) > maxSec / 3600) continue;
    const d = sepDeg(v, vec(cat.ra[i], cat.dec[i])) * 3600;
    if (d < bd - .5) { bd = d; b = i; } // bei Gleichstand der hellere (Liste ist nach Helligkeit sortiert)
  }
  return b < 0 ? null : { i: b, sec: bd };
}
/** In welchem Sternbild liegt der Punkt? Näherung über den nächsten Stern. */
export function conAt(v) {
  let b = 0, bd = -2;
  for (let i = 0; i < cat.n; i++) { const d = cat.x[i] * v[0] + cat.y[i] * v[1] + cat.z[i] * v[2]; if (d > bd) { bd = d; b = i; } }
  return cat.cons[cat.con[b]];
}
/** Heller Nachbarstern als Aufsuchhilfe */
export function helper(v, self, maxMag = 300) {
  let b = -1, bd = 180;
  for (let i = 0; i < cat.n && cat.mag[i] <= maxMag; i++) { if (i === self) continue; const d = sepDeg(v, starVec(i)); if (d < bd) { bd = d; b = i; } }
  return { i: b, deg: bd };
}
export function colorWord(i) {
  return { O: 'blau', B: 'bläulich-weiß', A: 'weiß', F: 'gelblich-weiß', G: 'gelb', K: 'orange', M: 'rötlich', C: 'tiefrot', N: 'tiefrot', S: 'rötlich' }[String.fromCharCode(cat.sp[i])] || '';
}
/** Geläufige Namen, die nicht im Katalog stehen */
export const ALIAS = { UMa: 'Großer Wagen', UMi: 'Kleiner Wagen' };
export const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
let idx = null;
export function search(q) {
  q = fold(q.trim()).replace(/^sternbild\s+/, ''); if (!q) return [];
  if (!idx) {
    idx = cat.cons.map(c => ({ k: [c.de, c.la, ALIAS[c.id]].filter(Boolean).map(fold), o: { type: 'con', id: c.id }, l: c.de, s: `Sternbild · ${c.la}`, m: c.rank - 3 }));
    for (const [i, e] of Object.entries(cat.names)) if (e[0]) { const n = starName(+i); idx.push({ k: [fold(n.proper), fold(e[0]), ...(e[0] === 'Polaris' ? ['nordstern'] : [])], o: { type: 'star', i: +i }, l: n.title, s: `Stern · ${n.desig}`, m: cat.mag[i] / 100 }); }
  }
  const num = /^(hip|hd)?\s*(\d+)$/.exec(q), out = [];
  if (num) { const k = num[1] || 'hip', i = +num[2] ? cat[k].indexOf(+num[2]) : -1; if (i >= 0) { const n = starName(i); out.push({ o: { type: 'star', i }, l: n.title, s: `Stern · ${k.toUpperCase()} ${num[2]}` }); } return out; }
  return idx.map(e => ({ e, r: e.k.some(k => k === q) ? 0 : e.k.some(k => k.startsWith(q)) ? 1 : e.k.some(k => k.includes(q)) ? 2 : 9 }))
    .filter(x => x.r < 9).sort((a, b) => a.r - b.r || a.e.m - b.e.m).slice(0, 20).map(x => x.e);
}
