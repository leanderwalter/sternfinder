// 2,4 Mio. schwächere Sterne (Tycho-2/Gaia) in Himmelskacheln, werden beim Hineinzoomen nachgeladen.
import { D2R, R2D, vec, dot, sepDeg, norm360 } from './astro.js';
const BAND = 10, NB = 18, cols = b => Math.max(3, Math.round(36 * Math.cos((-90 + BAND * (b + .5)) * D2R)));
export const tiles = [], loaded = new Map(); let onload = () => {}, busy = 0;
export const onTile = f => { onload = f; };
for (let b = 0; b < NB; b++) { const n = cols(b), w = 360 / n, d = -90 + BAND * (b + .5); for (let t = 0; t < n; t++) { const c = vec((t + .5) * w, d), rad = Math.max(...[-90 + BAND * b, -80 + BAND * b].map(e => sepDeg(c, vec(t * w, e)))); tiles.push({ k: `${b}-${t}`, b, t, w, c, rad: rad + .1 }); } }
const byKey = new Map(tiles.map(t => [t.k, t]));
async function load(T) {
  if (T.wait) return T.wait; const old = loaded.get(T.k); if (old) { loaded.delete(T.k); loaded.set(T.k, old); return old; }
  if (T.fail && Date.now() - T.fail < 15000) return null;
  busy++;
  return T.wait = (async () => {
    try {
      const r = await fetch(`data/deep/${T.k}.bin`); if (!r.ok) throw 0; const v = new DataView(await r.arrayBuffer()), n = v.byteLength / 6, o = { n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), m: new Float32Array(n), ci: new Uint8Array(n) };
      for (let i = 0, p = 0; i < n; i++, p += 6) { const a = (T.t + (v.getUint16(p, true) + .5) / 65536) * T.w * D2R, d = (-90 + BAND * (T.b + (v.getUint16(p + 2, true) + .5) / 65536)) * D2R, c = Math.cos(d); o.x[i] = c * Math.cos(a); o.y[i] = c * Math.sin(a); o.z[i] = Math.sin(d); o.m[i] = v.getUint8(p + 4) / 20 + 4; const q = v.getUint8(p + 5); o.ci[i] = q === 255 ? 1 : q < 40 ? 0 : q < 64 ? 1 : q < 96 ? 2 : q < 136 ? 3 : 4; }
      loaded.set(T.k, o); while (loaded.size > 28) loaded.delete(loaded.keys().next().value); onload(); return o;
    } catch { T.fail = Date.now(); return null; } finally { T.wait = null; busy--; }
  })();
}
/** Geladene Kacheln im Blickfeld; stößt fehlende an */
export function visible(F, radDeg) {
  const out = []; for (const T of tiles) { const a = Math.acos(Math.max(-1, Math.min(1, dot(T.c, F)))) * R2D; if (a > T.rad + radDeg) continue; const o = loaded.get(T.k); if (o) out.push(o); else if (busy < 6) load(T); } return out;
}
const rd = (o, i) => ({ ra: norm360(Math.atan2(o.y[i], o.x[i]) * R2D), dec: Math.asin(o.z[i]) * R2D, mag: Math.round(o.m[i] * 10) / 10 });
/** Stern unter dem Finger: nächster in den geladenen Kacheln */
export function pickDeep(v, maxDeg, lim) {
  let b = null, bd = Math.cos(maxDeg * D2R); for (const o of loaded.values()) for (let i = 0; i < o.n && o.m[i] <= lim; i++) { const d = o.x[i] * v[0] + o.y[i] * v[1] + o.z[i] * v[2]; if (d > bd) { bd = d; b = [o, i]; } } return b && rd(...b);
}
/** Nächster schwacher Stern zu Koordinaten (für Urkunden mit schwachen Sternen) */
export async function nearestDeep(ra, dec, maxSec = 60) {
  const keys = new Set(), e = maxSec / 3600; for (const dd of [-e, 0, e]) for (const da of [-e, 0, e]) { const d = Math.max(-90, Math.min(89.9999, dec + dd)), b = Math.floor((d + 90) / BAND), n = cols(b); keys.add(`${b}-${Math.min(n - 1, Math.floor(norm360(ra + da / Math.max(.02, Math.cos(d * D2R))) / 360 * n))}`); }
  const v = vec(ra, dec); let r = null; for (const o of await Promise.all([...keys].map(k => load(byKey.get(k))))) if (o) for (let i = 0; i < o.n; i++) { if (Math.abs(o.z[i] - v[2]) > 1e-3) continue; const s = sepDeg(v, [o.x[i], o.y[i], o.z[i]]) * 3600; if (s < (r?.sec ?? maxSec)) r = { ...rd(o, i), sec: s }; } return r;
}
