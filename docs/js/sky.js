// Zeichnet den Himmel auf ein Canvas.
import { cat, starName, starVec } from './catalog.js';
import { D2R, R2D, dot, mul, mulT, fromAltAz, altAz, norm180, PLANETS } from './astro.js';
const { sin, cos, tan, hypot, max, min, abs, PI } = Math;
export const view = { f: [0, 1, 0], u: [0, 0, 1], fov: 75, camera: false, camFov: 65, zoom: 1, video: null };
export const layers = { lines: true, names: true, ground: true };
const COLORS = ['#a9c4ff', '#dfe8ff', '#fff6e6', '#ffdca8', '#ffb27a'];
let glow = null, cv, g, W = 0, H = 0, dpr = 1, S = 1, hits = [], r3, f3, u3;

export function initSky(canvas) { cv = canvas; g = cv.getContext('2d'); resize(); addEventListener('resize', resize); globalThis.visualViewport?.addEventListener('resize', resize); }
export function resize() {
  dpr = min(3, devicePixelRatio || 1); const b = cv.getBoundingClientRect(); W = b.width; H = b.height;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
}
export const size = () => ({ W, H });
export function lookAt(alt, az) { alt = max(-89, min(89.5, alt)); view.f = fromAltAz(alt, az); view.u = fromAltAz(alt + 90, az); }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Brennweite in px; im Kameramodus passend zum (mit object-fit: cover) gezeigten Bild */
function scale() {
  if (view.camera) {
    const v = view.video, vw = v?.videoWidth || 9, vh = v?.videoHeight || 16, cover = max(W / vw, H / vh);
    return max(vw, vh) * cover / 2 / tan(view.camFov * D2R / 2) * view.zoom;
  }
  return max(W, H) / 2 / (2 * tan(view.fov * D2R / 4));
}
export const effFov = () => view.camera ? 2 * Math.atan(max(W, H) / 2 / S) * R2D : view.fov;
/** Ost/Nord/Oben -> Bildschirm; null = hinter dem Betrachter */
export function project(e) {
  const z = dot(e, view.f), k = view.camera ? (z > .05 ? S / z : 0) : (z > -.8 ? 2 * S / (1 + z) : 0);
  return k ? [W / 2 + dot(e, r3) * k, H / 2 - dot(e, view.u) * k] : null;
}
export function unproject(x, y) {
  const X = (x - W / 2) / S, Y = (H / 2 - y) / S; let a, b, z;
  if (view.camera) { const n = hypot(X, Y, 1); a = X / n; b = Y / n; z = 1 / n; } else { const q = X * X + Y * Y; a = 4 * X / (4 + q); b = 4 * Y / (4 + q); z = (4 - q) / (4 + q); }
  return [0, 1, 2].map(i => a * r3[i] + b * view.u[i] + z * view.f[i]);
}
function sprite() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), q = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(220,232,255,.55)'); q.addColorStop(.25, 'rgba(190,210,255,.18)'); q.addColorStop(1, 'rgba(160,190,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); return c;
}
/**
 * s: { M: J2000->ENU, planets:[{name,enu,mag}], sun, moon:{enu,illum}, own:[{id,name,v}], target:{enu,name}|null, sunAlt, time }
 */
export function draw(s) {
  if (!W) return;
  r3 = cross(view.f, view.u); S = scale(); hits = []; glow ||= sprite();
  const M = s.M, fov = effFov(), cam = view.camera;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  if (!cam) {
    const day = max(0, min(1, (s.sunAlt + 14) / 16)), q = g.createLinearGradient(0, 0, 0, H), mix = (a, b) => a.map((v, i) => Math.round(v + (b[i] - v) * day)).join(',');
    q.addColorStop(0, `rgb(${mix([7, 11, 26], [34, 62, 112])})`); q.addColorStop(1, `rgb(${mix([15, 22, 44], [66, 98, 146])})`); g.fillStyle = q; g.fillRect(0, 0, W, H);
  } else { g.fillStyle = 'rgba(5,8,20,.18)'; g.fillRect(0, 0, W, H); }
  // Kamera-Achsen in den Katalograum drehen, dann reichen drei Skalarprodukte je Stern
  const R = mulT(M, r3), U = mulT(M, view.u), F = mulT(M, view.f), up = [M[6], M[7], M[8]];
  const P = v => { const z = v[0] * F[0] + v[1] * F[1] + v[2] * F[2], k = cam ? (z > .05 ? S / z : 0) : (z > -.8 ? 2 * S / (1 + z) : 0); return k ? [W / 2 + (v[0] * R[0] + v[1] * R[1] + v[2] * R[2]) * k, H / 2 - (v[0] * U[0] + v[1] * U[1] + v[2] * U[2]) * k] : null; };
  const inb = (p, m = 0) => p && p[0] > -m && p[0] < W + m && p[1] > -m && p[1] < H + m;
  const below = v => dot(v, up) < 0;

  if (!cam && layers.ground) ground();
  // Sternbildlinien
  const tc = s.target?.con;
  if (layers.lines) for (const c of cat.cons) {
    if (dot(c.v, F) < cos(min(180, fov * .7 + 40) * D2R)) continue;
    const hi = tc === c.id; g.beginPath();
    for (const l of c.seg) for (let i = 1; i < l.length; i++) {
      const a = P(l[i - 1]), b = P(l[i]); if (!a || !b || hypot(a[0] - b[0], a[1] - b[1]) > 4 * max(W, H)) continue;
      const d = hypot(b[0] - a[0], b[1] - a[1]), t = d > 16 ? 5 / d : 0;
      g.moveTo(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); g.lineTo(b[0] - (b[0] - a[0]) * t, b[1] - (b[1] - a[1]) * t);
    }
    g.globalAlpha = below(c.v) ? .35 : 1; g.strokeStyle = hi ? 'rgba(255,205,120,.95)' : cam ? 'rgba(160,190,255,.6)' : 'rgba(132,160,226,.42)'; g.lineWidth = hi ? 2 : 1.1; g.stroke();
  }
  g.globalAlpha = 1;
  // Sterne
  const lim = max(4.6, min(13, (cam ? 5 : 5.7) + 5 * Math.log10(65 / fov))), L = lim * 100, cl = cos(min(179, Math.atan(hypot(W, H) / max(W, H) * tan(min(fov, 150) * D2R / 2)) * R2D + (fov > 100 ? 40 : 3)) * D2R);
  const { x, y, z, mag, ci } = cat, k0 = cam ? 1.15 : 1;
  const labels = [];
  for (let i = 0; i < cat.n && mag[i] <= L; i++) {
    const d = x[i] * F[0] + y[i] * F[1] + z[i] * F[2]; if (d < cl) continue;
    const k = cam ? S / d : 2 * S / (1 + d), px = W / 2 + (x[i] * R[0] + y[i] * R[1] + z[i] * R[2]) * k, py = H / 2 - (x[i] * U[0] + y[i] * U[1] + z[i] * U[2]) * k;
    if (px < -9 || px > W + 9 || py < -9 || py > H + 9) continue;
    const m = mag[i] / 100, dim = x[i] * up[0] + y[i] * up[1] + z[i] * up[2] < 0, r = (.55 + max(0, lim - m) * .42) * k0;
    const c = ci[i] === 32767 ? 1 : ci[i] < 0 ? 0 : ci[i] < 300 ? 1 : ci[i] < 700 ? 2 : ci[i] < 1200 ? 3 : 4;
    g.globalAlpha = (dim ? .3 : 1) * min(1, .45 + (lim - m) * .25); g.fillStyle = COLORS[c];
    if (r < 1.1) g.fillRect(px - r, py - r, 2 * r, 2 * r); else { g.beginPath(); g.arc(px, py, min(r, 5), 0, 7); g.fill(); }
    if (m < 2 && !dim) { const q = 22 - m * 4; g.globalAlpha = .8; g.drawImage(glow, px - q, py - q, 2 * q, 2 * q); }
    hits.push([px, py, m, { type: 'star', i }]);
    if (layers.names && m < lim - 3.6 && labels.length < 40) labels.push([px, py, i, dim]);
  }
  g.globalAlpha = 1;
  if (layers.ground) horizon();
  // Beschriftung mit einfacher Kollisionsprüfung
  const boxes = []; g.textBaseline = 'middle';
  const text = (t, px, py, font, color, o = {}) => {
    g.font = font; if (o.max && g.measureText(t).width > o.max) { while (t && g.measureText(t + '…').width > o.max) t = t.slice(0, -1); t = t.trimEnd() + '…'; }
    const w = g.measureText(t).width, dx = o.dx ?? 9, bx = o.center ? px - w / 2 : o.max && px + dx + w > W - 6 ? px - dx - w : px + dx, b = [bx - 3, py - 9, bx + w + 3, py + 9];
    if (!o.force && boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) return null; boxes.push(b);
    g.globalAlpha = o.a ?? 1; if (cam) { g.strokeStyle = 'rgba(4,7,18,.7)'; g.lineWidth = 3; g.lineJoin = 'round'; g.strokeText(t, bx, py); } g.fillStyle = color; g.fillText(t, bx, py); g.globalAlpha = 1; return b;
  };
  const SANS = '-apple-system,system-ui,sans-serif', SERIF = 'ui-serif,"New York",Georgia,serif';
  // Ziel und eigene Sterne zuerst, damit ihr Name nie verdrängt wird
  for (const o of s.own) {
    const p = P(o.v); if (!inb(p, 20)) continue; const a = below(o.v) ? .5 : 1;
    g.globalAlpha = a; g.strokeStyle = g.fillStyle = '#ffc56b'; g.lineWidth = 1.6; g.beginPath(); g.arc(p[0], p[1], 9, 0, 7); g.stroke(); g.beginPath(); g.arc(p[0], p[1], 2.2, 0, 7); g.fill(); g.globalAlpha = 1;
    const box = text(o.name, ...p, `600 17px ${SERIF}`, '#ffd592', { dx: s.target?.id === o.id ? 27 : 15, force: true, a, max: W * .4 }); hits.push([...p, -9, { type: 'own', id: o.id }, box]);
  }
  if (s.moon) { const p = project(s.moon.enu); if (inb(p, 30)) { drawMoon(p, s.moon, s); const box = text('Mond', ...p, `500 13px ${SANS}`, '#e9edf7', { dx: 20, a: s.moon.enu[2] < 0 ? .4 : 1 }); hits.push([...p, -8, { type: 'moon' }, box]); } }
  if (s.sun) { const p = project(s.sun); if (inb(p, 40)) { g.globalAlpha = s.sun[2] < 0 ? .3 : 1; g.fillStyle = '#ffe39a'; g.beginPath(); g.arc(...p, 13, 0, 7); g.fill(); text('Sonne', ...p, `500 13px ${SANS}`, '#ffe9b5', { dx: 20, a: g.globalAlpha }); g.globalAlpha = 1; } }
  for (const o of s.planets) {
    const p = project(o.enu); if (!inb(p, 20)) continue; const a = o.enu[2] < 0 ? .35 : 1; g.globalAlpha = a;
    g.fillStyle = { Mars: '#ff9d73', Venus: '#fffbe8', Jupiter: '#ffe6c4', Saturn: '#f3d99b', Merkur: '#d8d3cb' }[o.name]; g.beginPath(); g.arc(...p, max(3, 5 - o.mag * .5), 0, 7); g.fill(); g.globalAlpha = 1;
    const box = text(o.name, ...p, `600 13px ${SANS}`, '#ffe0b8', { dx: 11, a }); hits.push([...p, -7, { type: 'planet', name: o.name }, box]);
  }
  const stars = big => { for (const [px, py, i, dim] of labels) { if (big !== (mag[i] < 130)) continue; if (s.own.some(o => o.i === i)) continue; const n = starName(i).short; if (n) text(n, px, py, `400 12px ${SANS}`, 'rgba(214,224,248,.85)', { a: dim ? .35 : 1 }); } };
  stars(true);
  if (layers.names) for (const c of cat.cons) {
    if (dot(c.v, F) < cl || (fov > 90 && c.rank > 2)) continue; const p = P(c.v); if (!inb(p)) continue;
    text(c.de, ...p, `italic 500 ${c.rank === 1 ? 15 : 13}px ${SERIF}`, tc === c.id ? '#ffd592' : 'rgba(158,182,240,.9)', { center: true, a: below(c.v) ? .35 : 1 }); hits.push([...p, 6, { type: 'con', id: c.id }]);
  }
  stars(false);
  // Ziel
  if (s.target) {
    const p = project(s.target.enu), t = (s.time % 1800) / 1800, c = s.card, vis = inb(p, -20) && !(c && p[1] > c.t && p[0] > c.l && p[0] < c.r);
    if (vis) { if (!s.target.con) { g.strokeStyle = '#ffc56b'; g.lineWidth = 2; g.beginPath(); g.arc(...p, 20, 0, 7); g.stroke(); g.globalAlpha = 1 - t; g.beginPath(); g.arc(...p, 20 + 18 * t, 0, 7); g.stroke(); g.globalAlpha = 1; } }
    else {
      const a = dot(s.target.enu, r3), b = dot(s.target.enu, view.u), n = hypot(a, b) || 1, dx = a / n, dy = -b / n;
      const top = H > 480 ? 150 : 90, bot = c && H > 480 ? H - c.t + 30 : H > 480 ? 250 : 90, cy = (top + H - bot) / 2, kx = (W / 2 - 40) / (abs(dx) || 1e-6), ky = (H - top - bot) / 2 / (abs(dy) || 1e-6), q = max(30, min(kx, ky)), ax = W / 2 + dx * q, ay = cy + dy * q;
      g.save(); g.translate(ax, ay); g.rotate(Math.atan2(dy, dx)); g.fillStyle = '#ffc56b'; g.beginPath(); g.moveTo(20, 0); g.lineTo(-10, -13); g.lineTo(-4, 0); g.lineTo(-10, 13); g.closePath(); g.fill(); g.restore();
    }
  }
  if (s.cross) { g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.arc(W / 2, H / 2, 26, 0, 7); g.stroke(); }

  function ground() {
    const a = r3[2], b = view.u[2], c = view.f[2]; g.fillStyle = 'rgba(9,20,22,.72)'; g.beginPath();
    if (abs(c) > .01) { const q = 2 * S / abs(c); if (c > 0) g.rect(0, 0, W, H); g.moveTo(W / 2 + 2 * S * a / c + q, H / 2 - 2 * S * b / c); g.arc(W / 2 + 2 * S * a / c, H / 2 - 2 * S * b / c, q, 0, 2 * PI); g.fill('evenodd'); }
    else { const n = hypot(a, b) || 1, nx = a / n, ny = -b / n, o = 9999; // Halbebene
      const cx = W / 2, cy = H / 2; g.moveTo(cx - ny * o, cy + nx * o); g.lineTo(cx + ny * o, cy - nx * o); g.lineTo(cx + ny * o - nx * o, cy - nx * o - ny * o); g.lineTo(cx - ny * o - nx * o, cy + nx * o - ny * o); g.fill(); }
  }
  function horizon() {
    g.strokeStyle = cam ? 'rgba(255,255,255,.55)' : 'rgba(140,190,180,.6)'; g.lineWidth = 1.4; g.beginPath(); let q = null;
    for (let az = 0; az <= 360; az += 3) { const p = project(fromAltAz(0, az)); if (p && q && hypot(p[0] - q[0], p[1] - q[1]) < max(W, H)) { g.moveTo(...q); g.lineTo(...p); } q = p; }
    g.stroke(); g.textBaseline = 'middle'; g.textAlign = 'center';
    ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'].forEach((t, i) => { const p = project(fromAltAz(0, i * 45)); if (!inb(p, 10)) return; g.font = `700 ${t.length === 1 ? 17 : 13}px -apple-system,system-ui,sans-serif`; g.fillStyle = 'rgba(6,12,20,.75)'; g.beginPath(); g.arc(p[0], p[1], 14, 0, 7); g.fill(); g.fillStyle = t === 'N' ? '#ff9b86' : '#cfe6df'; g.fillText(t, p[0], p[1] + .5); });
    g.textAlign = 'left';
  }
  function drawMoon(p, m, st) {
    const r = max(11, .26 * D2R * S), sun = st.sun ? [dot(st.sun, r3), -dot(st.sun, view.u)] : [1, 0], me = [dot(m.enu, r3), -dot(m.enu, view.u)];
    // Richtung zur Sonne entlang des Großkreises
    const c = dot(st.sun, m.enu), t = st.sun.map((v, i) => v - c * m.enu[i]), a = Math.atan2(-dot(t, view.u), dot(t, r3));
    g.save(); g.globalAlpha = m.enu[2] < 0 ? .35 : 1; g.translate(...p); g.rotate(a); g.fillStyle = '#39415a'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.fillStyle = '#f3f1e6'; g.beginPath(); g.arc(0, 0, r, -PI / 2, PI / 2); g.ellipse(0, 0, abs(1 - 2 * m.illum) * r, r, 0, PI / 2, -PI / 2, m.illum < .5); g.fill(); g.restore();
  }
}
/** Was liegt unter dem Finger? */
export function pick(px, py) {
  let b = null, bs = 1e9;
  for (const [x, y, m, o, q] of hits) { const d = q && px >= q[0] && px <= q[2] && py >= q[1] - 6 && py <= q[3] + 6 ? 0 : hypot(x - px, y - py); if (d > 30) continue; const s = d + max(-4, m) * 4; if (s < bs) { bs = s; b = o; } }
  return b;
}
/** Abstand Bildmitte -> Ziel und Drehhinweis */
export function guide(enu) {
  const a = altAz(view.f), t = altAz(enu), d = Math.acos(max(-1, min(1, dot(view.f, enu)))) * R2D;
  return { d, dAz: norm180(t.az - a.az), dAlt: t.alt - a.alt };
}
