// Wann ist was am besten zu sehen?
import { enuMatrix, skyMatrix, mul, mulT, altAz, sunDate, moonENU, vec, sepDeg, precession, R2D } from './astro.js';
const asinD = x => Math.asin(Math.max(-1, Math.min(1, x))) * R2D;
const H = 3600e3, DAY = 24 * H;

/** Letzter Sonnen-Mittag vor ms: damit gehört 2 Uhr nachts noch zur "heutigen" Nacht. */
export function nightStart(ms, lon) {
  const off = (12 - lon / 15) * H;
  return Math.floor((ms - off) / DAY) * DAY + off;
}
export function makeNight(ms, lat, lon, step = 5) {
  const t0 = nightStart(ms, lon), n = Math.round(24 * 60 / step) + 1, t = [], sun = [], mats = [];
  for (let i = 0; i < n; i++) {
    const x = t0 + i * step * 60e3; t.push(x);
    const m = enuMatrix(x, lat, lon); sun.push(asinD(mul(m, sunDate(x).v)[2]));
    mats.push(m);
  }
  const P = precession(t0);
  const min = Math.min(...sun);
  const level = min < -18 ? -18 : min < -12 ? -12 : min < -6 ? -6 : null;
  const cross = (lim, down) => { // lineare Interpolation
    for (let i = 1; i < n; i++) if (down ? sun[i - 1] > lim && sun[i] <= lim : sun[i - 1] <= lim && sun[i] > lim)
      return t[i - 1] + (t[i] - t[i - 1]) * (lim - sun[i - 1]) / (sun[i] - sun[i - 1]);
    return null;
  };
  return { t, sun, mats, P, level, sunset: cross(-.833, true), sunrise: cross(-.833, false),
    darkFrom: level && cross(level, true), darkTo: level && cross(level, false), lat, lon };
}
/** Höhe eines J2000-Vektors zu jedem Zeitpunkt der Nacht */
export function altitudes(night, v) { const d = mul(night.P, v); return night.mats.map(m => asinD(m[6] * d[0] + m[7] * d[1] + m[8] * d[2])); }

/**
 * Bester Zeitpunkt der Nacht. minAlt: ab dieser Höhe "gut zu sehen"; after: nur ab diesem Zeitpunkt;
 * sunLimit: so tief muss die Sonne stehen (Planeten sieht man schon in der Dämmerung).
 */
export function tonight(night, v, { minAlt = 20, after = 0, sunLimit = night.level } = {}) {
  const alt = altitudes(night, v), { t, sun } = night, n = t.length, dark = sun.map(s => night.level !== null && s <= sunLimit);
  const max = Math.max(...alt), min = Math.min(...alt), base = { max, min, alts: alt, windows: [] };
  const top = f => { let b = -1; for (let i = 0; i < n; i++) if (dark[i] && f(i) && (b < 0 || alt[i] > alt[b])) b = i; return b; };
  const open = i => t[i] >= after - 6 * 60e3, full = top(() => true); let b = top(open);
  if (max < 0) return { ...base, ok: false, reason: 'nie' };
  if (full < 0) return { ...base, ok: false, reason: 'hell' };
  if (alt[full] < 0) return { ...base, ok: false, reason: 'tag' };
  if (b < 0 || (alt[b] < minAlt && t[full] < after && alt[full] > alt[b] + 2)) return { ...base, ok: false, reason: 'vorbei' };
  const windows = [];
  for (let i = 0; i < n; i++) if (dark[i] && open(i) && alt[i] >= minAlt) {
    let j = i, k = i; while (j + 1 < n && dark[j + 1] && alt[j + 1] >= minAlt) { j++; if (alt[j] > alt[k]) k = j; }
    windows.push({ from: t[i], to: t[j], top: k }); i = j;
  }
  const live = windows.filter(w => w.to >= after); if (windows.length && !live.length) return { ...base, ok: false, reason: 'vorbei' };
  // Fast genauso gut, aber früher: dann lieber abends als um sechs Uhr morgens
  const early = live.find(w => alt[w.top] >= alt[b] - 10); if (early) b = early.top;
  const M = skyMatrix(t[b], night.lat, night.lon), moon = moonENU(t[b], night.lat, night.lon);
  return { ...base, windows: live, t: t[b], alt: alt[b], az: altAz(mul(M, v)).az, ok: alt[b] >= minAlt, reason: alt[b] < minAlt ? 'tief' : '',
    moon: { up: moon.enu[2] > 0, illum: moon.illum, sep: sepDeg(mulT(M, moon.enu), v) } };
}
/** Mondauf- und -untergang: der Mond wandert, daher Position zu jedem Zeitpunkt neu */
export function moonRiseSet(night) {
  if (night.moonRS) return night.moonRS;
  const { t, lat, lon } = night, a = t.map(x => moonENU(x, lat, lon).enu[2]), z = -.014; let rise = null, set = null;
  for (let i = 1; i < a.length; i++) {
    const f = t[i - 1] + (t[i] - t[i - 1]) * (z - a[i - 1]) / (a[i] - a[i - 1]);
    if (a[i - 1] < z && a[i] >= z) rise ??= f;
    if (a[i - 1] >= z && a[i] < z) set ??= f;
  }
  return night.moonRS = { rise, set, always: Math.min(...a) > z, never: Math.max(...a) < z };
}
/** Die laufende Nacht, nach Sonnenaufgang die kommende */
export function currentNight(ms, lat, lon) {
  const n = makeNight(ms, lat, lon);
  return n.sunrise && ms > n.sunrise ? makeNight(ms + 12 * H, lat, lon) : n;
}
/** Auf-/Untergang in den 24 h der Nacht */
export function riseSet(night, v, h0 = -.567) {
  const a = altitudes(night, v), { t } = night; let rise = null, set = null;
  for (let i = 1; i < a.length; i++) {
    const f = t[i - 1] + (t[i] - t[i - 1]) * (h0 - a[i - 1]) / (a[i] - a[i - 1]);
    if (a[i - 1] < h0 && a[i] >= h0 && rise === null) rise = f;
    if (a[i - 1] >= h0 && a[i] < h0 && set === null) set = f;
  }
  return { rise, set, always: Math.min(...a) > h0, never: Math.max(...a) < h0 };
}
let cache = null;
function yearNights(year, lat, lon) {
  const k = `${year}|${lat.toFixed(1)}|${lon.toFixed(1)}`;
  if (cache?.k !== k) cache = { k, n: [...Array(12)].map((_, m) => makeNight(Date.UTC(year, m, 15, 20), lat, lon, 15)) };
  return cache.n;
}
/** Je Monat: größte Höhe am dunklen Abend (Dämmerungsende bis Mitternacht Sonnenzeit) */
export function months(v, year, lat, lon) {
  const alt = yearNights(year, lat, lon).map(n => {
    const a = altitudes(n, v); let b = -90;
    for (let i = 0; i <= a.length / 2; i++) if (n.sun[i] <= -12) b = Math.max(b, a[i]);
    return b;
  });
  const top = Math.max(...alt), best = alt.map(a => a >= 15 && a >= top - 8);
  return { alt, best, top };
}
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export function monthText(best) {
  if (best.every(Boolean)) return 'das ganze Jahr';
  if (!best.some(Boolean)) return 'nie gut';
  const out = [];
  for (let i = 0; i < 12; i++) if (best[i] && !best[(i + 11) % 12]) { let j = i; while (best[(j + 1) % 12]) j++; out.push(i === j ? MON[i] : `${MON[i]} bis ${MON[j % 12]}`); }
  return out.join(' und ');
}
/** Womit sieht man das? */
export function gear(mag) {
  if (mag <= 3) return { k: 'auge', t: 'Mit bloßem Auge, auch in der Stadt' };
  if (mag <= 4.5) return { k: 'auge', t: 'Mit bloßem Auge am Stadtrand' };
  if (mag <= 6) return { k: 'dunkel', t: 'Mit bloßem Auge nur bei sehr dunklem Himmel' };
  if (mag <= 9) return { k: 'glas', t: 'Mit einem Fernglas, nicht mit bloßem Auge' };
  return { k: 'tele', t: 'Nur mit einem Teleskop' };
}
