// Blickrichtung aus Lagesensor + Kompass.
// iOS: alpha hat keinen festen Nordbezug, webkitCompassHeading ist magnetisch und nur bei flach
// gehaltenem Gerät eindeutig. Daher: Nord-Versatz bei flacher Haltung bestimmen, danach trägt der Kreisel.
import { D2R, R2D, norm180, norm360 } from './astro.js';
const { sin, cos, hypot } = Math;
export const sens = { on: false, has: false, north: false, accuracy: null, offset: 0, cal: 0, calAlt: 0, locked: false, decl: 0, f: [0, 1, 0], u: [0, 0, 1] };
let compass = false, raw = null, lastT = 0, absolute = false;

/** Geräteachsen in Ost/Nord/Oben: rechts x, oben y, aus dem Bildschirm z */
export function axes(a, b, g) {
  a *= D2R; b *= D2R; g *= D2R;
  const cA = cos(a), sA = sin(a), cB = cos(b), sB = sin(b), cG = cos(g), sG = sin(g);
  return { x: [cA * cG - sA * sB * sG, cG * sA + cA * sB * sG, -cB * sG], y: [-cB * sA, cA * cB, sB], z: [cA * sG + cG * sA * sB, sA * sG - cA * cG * sB, cB * cG] };
}
export const turn = (v, deg) => { const o = deg * D2R, c = cos(o), s = sin(o); return [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]]; };

export function onOrientation(e, now = performance.now()) {
  if (e.alpha == null || e.beta == null) return;
  if (absolute && e.type !== 'deviceorientationabsolute') return;
  if (e.type === 'deviceorientationabsolute') absolute = true;
  const dt = Math.min(1, (now - lastT) / 1000); lastT = now;
  raw = { a: e.alpha, b: e.beta, g: e.gamma }; sens.has = true;
  if (typeof e.webkitCompassHeading === 'number') {
    sens.accuracy = e.webkitCompassAccuracy;
    const flat = Math.abs(e.beta) < 50 && Math.abs(e.gamma) < 40, semi = e.beta >= 50 && e.beta < 75 && Math.abs(e.gamma) < 25;
    if (!sens.locked && e.webkitCompassAccuracy >= 0 && (flat || (semi && !sens.north))) {
      const off = e.webkitCompassHeading + e.alpha;
      const d = norm180(off - sens.offset);
      if (!sens.north) sens.offset = norm360(off);
      else sens.offset = norm360(sens.offset + d * Math.min(1, dt / (Math.abs(d) > 15 ? .4 : 1.5) * Math.min(1, 12 / Math.max(5, e.webkitCompassAccuracy)))); // ungenaue Werte zählen weniger
      if (flat) { if (!sens.north) sens.cal = sens.calAlt = 0; sens.north = compass = true; } // Handkorrektur galt nur für den geratenen Norden
    }
  } else if (absolute || e.absolute) { sens.offset = 0; sens.north = compass = true; }
}
/** Von Hand ausgerichtet: ab jetzt trägt nur noch der Kreisel, der ungenaue Kompass redet nicht mehr mit */
export function lockAlign(dAz, dAlt, sure = true) { sens.cal = norm180(sens.cal + dAz); sens.calAlt = Math.max(-15, Math.min(15, sens.calAlt + dAlt)); if (sure || sens.north) sens.locked = sens.north = true; }
export function resetAlign(lost) { sens.cal = 0; sens.calAlt = 0; sens.locked = false; if (lost) compass = false; if (!compass) sens.north = false; }
/** Pro Bild aufrufen: geglättete Blickrichtung f und Bildschirm-oben u */
export function updateView() {
  if (!raw) return false;
  const A = axes(raw.a, raw.b, raw.g), yaw = sens.offset + sens.decl + sens.cal;
  const ang = (globalThis.screen?.orientation?.angle ?? globalThis.orientation ?? 0) * D2R;
  const up = A.y.map((v, i) => v * cos(ang) + A.x[i] * sin(ang));
  const f0 = turn(A.z.map(v => -v), yaw), u0 = turn(up, yaw), cp = cos(sens.calAlt * D2R), sp = sin(sens.calAlt * D2R), h = hypot(f0[0], f0[1]) || 1, R = [f0[1] / h, -f0[0] / h, 0], tilt = v => { const c = [R[1] * v[2], -R[0] * v[2], R[0] * v[1] - R[1] * v[0]], q = (R[0] * v[0] + R[1] * v[1]) * (1 - cp); return v.map((x, i) => x * cp + c[i] * sp + R[i] * q); }, f = tilt(f0), u = tilt(u0);
  const diff = hypot(...f.map((v, i) => v - sens.f[i])) + hypot(...u.map((v, i) => v - sens.u[i]));
  const k = Math.min(1, .1 + diff * 5);
  let F = sens.f.map((v, i) => v + (f[i] - v) * k), U = sens.u.map((v, i) => v + (u[i] - v) * k);
  if (diff > 1.5) { F = f; U = u; }
  const n = hypot(...F); F = F.map(v => v / n);
  const d = F[0] * U[0] + F[1] * U[1] + F[2] * U[2]; U = U.map((v, i) => v - d * F[i]);
  const m = hypot(...U); sens.f = F; sens.u = U.map(v => v / m);
  return true;
}
/** Muss aus einem Fingertipp heraus aufgerufen werden (iOS). */
export async function startSensors() {
  if (sens.on) return 'ok';
  const D = globalThis.DeviceOrientationEvent;
  if (!D) return 'fehlt';
  if (typeof D.requestPermission === 'function') {
    try { if (await D.requestPermission() !== 'granted') return 'abgelehnt'; } catch { return 'abgelehnt'; }
  }
  if ('ondeviceorientationabsolute' in globalThis) addEventListener('deviceorientationabsolute', onOrientation);
  addEventListener('deviceorientation', onOrientation);
  sens.on = true;
  await new Promise(r => { const t0 = Date.now(), w = () => sens.has || Date.now() - t0 > 1500 ? r() : setTimeout(w, 50); w(); });
  if (!sens.has) { removeEventListener('deviceorientation', onOrientation); removeEventListener('deviceorientationabsolute', onOrientation); sens.on = false; return 'fehlt'; }
  return 'ok';
}
