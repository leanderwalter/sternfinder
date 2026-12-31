// Zeichnet den Himmel auf ein Canvas.
import { cat, starName, starVec } from './catalog.js';
import { drawBg } from './bg.js';
import { drawArt } from './art.js';
import { visible, pickDeep } from './deep.js';
import { dso, title } from './dso.js';
import { refraction, sepDeg, D2R, R2D, dot, mul, mulT, fromAltAz, altAz, norm180, PLANETS } from './astro.js';
const { sin, cos, tan, hypot, max, min, abs, PI } = Math;
export const view = { f: [0, 1, 0], u: [0, 0, 1], fov: 75, camera: false, camFov: 65, zoom: 1, video: null };
export const layers = { guide: true, art: true, lines: true, names: true, milky: true, dso: true, sats: true, ground: true };
const COLORS = ['#a9c4ff', '#dfe8ff', '#fff6e6', '#ffdca8', '#ffb27a'];
const DC = { g: '255,238,214', k: '255,232,178', o: '170,200,255', n: '255,120,140', r: '130,170,255', p: '110,235,215', s: '255,170,120', d: '0,0,0' };
let spr = null, deepLim = 0, lastM = null, lastAb = [0, 0, 0], moonImg = null, cv, g, W = 0, H = 0, dpr = 1, S = 1, hits = [], r3, f3, u3;

export function initSky(canvas) { cv = canvas; g = cv.getContext('2d'); moonImg = new Image(); moonImg.src = 'img/mond.png'; resize(); addEventListener('resize', resize); globalThis.visualViewport?.addEventListener('resize', resize); }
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
function radial(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), q = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [p, col] of stops) q.addColorStop(p, col); x.fillStyle = q; x.fillRect(0, 0, 128, 128); return c;
}
function sprites() {
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',');
  return { star: COLORS.map(h => radial([[0, '#fff'], [.09, '#fff'], [.13, `rgba(${rgb(h)},.95)`], [.2, `rgba(${rgb(h)},.34)`], [.42, `rgba(${rgb(h)},.09)`], [1, `rgba(${rgb(h)},0)`]])),
    dso: Object.fromEntries(Object.entries(DC).map(([k, c]) => [k, radial(k === 'g' ? [[0, `rgba(${c},.95)`], [.12, `rgba(${c},.6)`], [.4, `rgba(${c},.22)`], [1, `rgba(${c},0)`]] : k === 'p' ? [[0, `rgba(${c},.35)`], [.45, `rgba(${c},.55)`], [.62, `rgba(${c},.8)`], [.8, `rgba(${c},.25)`], [1, `rgba(${c},0)`]] : [[0, `rgba(${c},.6)`], [.35, `rgba(${c},.38)`], [.7, `rgba(${c},.12)`], [1, `rgba(${c},0)`]])])) };
}
/**
 * s: { M: J2000->ENU, planets:[{name,enu,mag}], sun, moon:{enu,illum}, own:[{id,name,v}], target:{enu,name}|null, sunAlt, time }
 */
export function draw(s) {
  if (!W) return;
  r3 = cross(view.f, view.u); S = scale(); hits = []; spr ||= sprites();
  const M = s.M, fov = effFov(), cam = view.camera, low = cam ? .8 : .35; // low: unter dem Horizont; mit Kamera kräftiger, damit es auch im Zimmer zu sehen ist
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const R = mulT(M, r3), U = mulT(M, view.u), F = mulT(M, view.f), up = [M[6], M[7], M[8]]; lastM = M;
  // Aberration ist für alle Sterne derselbe kleine Zusatzvektor, die Lichtbrechung hebt Richtung Zenit an
  const ab = lastAb = s.ab || [0, 0, 0], bR = dot(ab, R), bU = dot(ab, U), bF = dot(ab, F), uR = r3[2], uU = view.u[2], uF = view.f[2];
  const bend = a => a < -.053 ? 0 : refraction(Math.asin(a) * R2D) * D2R / Math.sqrt(1 - a * a);
  const bg = !cam && drawBg({ W, H, S, R, U, F, up, sun: mulT(M, s.sun), sunAlt: s.sunAlt, mw: layers.milky ? 1 : 0, ground: layers.ground });
  if (bg) { /* Hintergrund liegt im WebGL-Canvas darunter */ } else if (!cam) {
    const day = max(0, min(1, (s.sunAlt + 14) / 16)), q = g.createLinearGradient(0, 0, 0, H), mix = (a, b) => a.map((v, i) => Math.round(v + (b[i] - v) * day)).join(',');
    q.addColorStop(0, `rgb(${mix([7, 11, 26], [34, 62, 112])})`); q.addColorStop(1, `rgb(${mix([15, 22, 44], [66, 98, 146])})`); g.fillStyle = q; g.fillRect(0, 0, W, H);
  }
  const art = drawArt({ W, H, S, R, U, F, up, ab, fov, cam, on: layers.art, hot: [s.target?.con, s.hot] });
  if (cam && !art) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 0, W, H); } // sonst dunkelt die Figuren-Ebene ab
  // Kamera-Achsen in den Katalograum drehen, dann reichen drei Skalarprodukte je Stern
  const P = v => {
    let z = dot(v, F) + bF, a = dot(v, R) + bR, b = dot(v, U) + bU; const h = dot(v, up), q = bend(h); if (q) { z += q * (uF - h * z); a += q * (uR - h * a); b += q * (uU - h * b); }
    const k = cam ? (z > .05 ? S / z : 0) : (z > -.8 ? 2 * S / (1 + z) : 0); return k ? [W / 2 + a * k, H / 2 - b * k] : null;
  };
  const inb = (p, m = 0) => p && p[0] > -m && p[0] < W + m && p[1] > -m && p[1] < H + m;
  const below = v => dot(v, up) < 0;

  if (!cam && !bg && layers.ground) ground();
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
    g.globalAlpha = below(c.v) ? low : 1; if (cam) { g.strokeStyle = 'rgba(0,0,0,.42)'; g.lineWidth = 4.5; g.stroke(); }
    g.strokeStyle = hi ? 'rgba(255,205,120,.95)' : cam ? 'rgba(255,255,255,.95)' : 'rgba(132,160,226,.42)'; g.lineWidth = hi ? 2.2 : cam ? 1.6 : 1.1; g.stroke();
  }
  g.globalAlpha = 1;
  // Nebel, Haufen, Galaxien
  const dl = [], limD = fov > 60 ? 5.2 : 5.2 + 6 * Math.log2(60 / fov) / 2.2;
  if (layers.dso) for (const o of dso) {
    const big = o.a / 60 * D2R * S, sel = s.target?.dso === o.id; if (!sel && ((o.mag ?? 11.5) > limD || (o.mag === null && big < 14))) continue;
    const p = P(o.v); if (!inb(p, 60)) continue; const dim = below(o.v), n = P([o.v[0], o.v[1], o.v[2] + .001]), ang = n ? Math.atan2(n[1] - p[1], n[0] - p[0]) : 0, rx = max(o.t === 'g' || o.t === 'o' ? 5 : 6, min(big / 2, 400)) * (o.t === 'o' ? 1 : 1.35), ry = o.a && o.b ? max(3, rx * max(.22, o.b / o.a)) : rx;
    g.save(); g.translate(...p); g.rotate(ang - (o.pa || 0) * D2R); g.globalAlpha = (dim ? .3 : 1) * (cam ? .9 : rx > 80 ? .4 : rx > 25 ? .6 : .85);
    if (o.t === 'o' || o.t === 'd') { g.strokeStyle = o.t === 'o' ? 'rgba(170,200,255,.75)' : 'rgba(190,170,150,.6)'; g.lineWidth = 1.1; g.setLineDash([3, 3.5]); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.stroke(); }
    else { g.drawImage(spr.dso[o.t], -rx, -ry, 2 * rx, 2 * ry); if (o.t === 'k' && rx < 30) { g.strokeStyle = 'rgba(255,232,178,.5)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, rx * .8, 0, 7); g.stroke(); } }
    g.restore(); dl.push([p, o, dim, min(rx, 60)]); hits.push([...p, (o.mag ?? 8) - 1, { type: 'dso', id: o.id }]);
  }
  g.globalAlpha = 1;
  // Sterne
  const lim = max(4.6, min(14, (cam ? 5 : 5.7) + 5 * Math.log10(65 / fov))), L = lim * 100, cl = cos(min(179, Math.atan(hypot(W, H) / max(W, H) * tan(min(fov, 150) * D2R / 2)) * R2D + (fov > 100 ? 40 : 3)) * D2R);
  const { x, y, z, mag, ci } = cat, k0 = cam ? 1.5 : 1;
  const labels = []; deepLim = lim;
  // Größe folgt der Helligkeit; helle Sterne mit weichem Hof
  const star = (px, py, m, c, dim) => {
    const r = (.5 + max(0, lim - m) * .36) * k0; g.globalAlpha = (dim ? cam ? .8 : .3 : 1) * min(1, (cam ? .6 : .4) + (lim - m) * .27);
    if (r < 1) { g.fillStyle = COLORS[c]; g.fillRect(px - r, py - r, 2 * r, 2 * r); } else { const q = min(r, 4.6) * (m < 2.5 && !dim ? 8.5 : 7); g.drawImage(spr.star[c], px - q, py - q, 2 * q, 2 * q); }
  };
  if (lim > 8.2) for (const o of visible(F, Math.acos(max(-1, min(1, cl))) * R2D)) for (let i = 0; i < o.n && o.m[i] <= lim; i++) {
    const vx = o.x[i], vy = o.y[i], vz = o.z[i]; let d = vx * F[0] + vy * F[1] + vz * F[2] + bF; if (d < cl) continue;
    let a = vx * R[0] + vy * R[1] + vz * R[2] + bR, b = vx * U[0] + vy * U[1] + vz * U[2] + bU; const h = vx * up[0] + vy * up[1] + vz * up[2], q = bend(h); if (q) { d += q * (uF - h * d); a += q * (uR - h * a); b += q * (uU - h * b); }
    const k = cam ? S / d : 2 * S / (1 + d), px = W / 2 + a * k, py = H / 2 - b * k; if (px < -4 || px > W + 4 || py < -4 || py > H + 4) continue; star(px, py, o.m[i], o.ci[i], h < 0);
  }
  for (let i = 0; i < cat.n && mag[i] <= L; i++) {
    let d = x[i] * F[0] + y[i] * F[1] + z[i] * F[2] + bF; if (d < cl) continue;
    let a = x[i] * R[0] + y[i] * R[1] + z[i] * R[2] + bR, b = x[i] * U[0] + y[i] * U[1] + z[i] * U[2] + bU; const h = x[i] * up[0] + y[i] * up[1] + z[i] * up[2], q = bend(h); if (q) { d += q * (uF - h * d); a += q * (uR - h * a); b += q * (uU - h * b); }
    const k = cam ? S / d : 2 * S / (1 + d), px = W / 2 + a * k, py = H / 2 - b * k;
    if (px < -9 || px > W + 9 || py < -9 || py > H + 9) continue;
    const m = mag[i] / 100, dim = h < 0;
    const c = ci[i] === 32767 ? 1 : ci[i] < 0 ? 0 : ci[i] < 300 ? 1 : ci[i] < 700 ? 2 : ci[i] < 1200 ? 3 : 4;
    star(px, py, m, c, dim);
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
    const p = project(o.enu); if (!inb(p, 20)) continue; const a = o.enu[2] < 0 ? low : 1; g.globalAlpha = a;
    g.fillStyle = { Mars: '#ff9d73', Venus: '#fffbe8', Jupiter: '#ffe6c4', Saturn: '#f3d99b', Merkur: '#d8d3cb' }[o.name]; g.beginPath(); g.arc(...p, max(3, 5 - o.mag * .5), 0, 7); g.fill(); g.globalAlpha = 1;
    const box = text(o.name, ...p, `600 13px ${SANS}`, '#ffe0b8', { dx: 11, a }); hits.push([...p, -7, { type: 'planet', name: o.name }, box]);
  }
  const stars = big => { for (const [px, py, i, dim] of labels) { if (big !== (mag[i] < 130)) continue; if (s.own.some(o => o.i === i)) continue; const n = starName(i).short; if (n) text(n, px, py, `400 12px ${SANS}`, 'rgba(214,224,248,.85)', { a: dim ? low : 1 }); } };
  // Satelliten: helle immer beschriftet, Bahn des ausgewählten eingezeichnet
  if (s.track) { g.lineWidth = 1.6; for (let i = 1; i < s.track.length; i++) { const a = project(s.track[i - 1].enu), b = project(s.track[i].enu); if (!a || !b || hypot(a[0] - b[0], a[1] - b[1]) > W) continue; g.strokeStyle = s.track[i].lit ? 'rgba(150,255,205,.85)' : 'rgba(150,255,205,.25)'; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); if (s.track[i].label) text(s.track[i].label, ...b, `500 11px ${SANS}`, '#a9f5d2', { dx: 7 }); } }
  for (const o of s.sats) {
    const p = project(o.enu); if (!inb(p, 10)) continue; const a = o.enu[2] < 0 ? .35 : o.lit ? 1 : .5; g.globalAlpha = a; g.fillStyle = '#9dffd2'; g.beginPath(); g.arc(...p, o.top ? 4 : 1.8, 0, 7); g.fill(); if (o.top) { g.strokeStyle = 'rgba(157,255,210,.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(p[0] - 11, p[1]); g.lineTo(p[0] - 5, p[1]); g.moveTo(p[0] + 5, p[1]); g.lineTo(p[0] + 11, p[1]); g.stroke(); } g.globalAlpha = 1;
    const box = o.top || fov < 35 ? text(o.name, ...p, `${o.top ? 600 : 400} ${o.top ? 13 : 11}px ${SANS}`, '#a9f5d2', { dx: o.top ? 15 : 7, a }) : null; hits.push([...p, o.top ? -7 : 3, { type: 'sat', id: o.id }, box]);
  }
  stars(true);
  if (layers.names) for (const [p, o, dim, r] of dl) if (o.name && (o.mag ?? 9) < limD - .6 || fov < 25) text(title(o), ...p, `400 12px ${SANS}`, 'rgba(255,214,214,.9)', { dx: r * .8 + 5, a: dim ? low : 1 });
  if (layers.names) for (const c of cat.cons) {
    if (dot(c.v, F) < cl || (fov > 90 && c.rank > 2) || c.id === s.hot) continue; const p = P(c.v); if (!inb(p)) continue;
    text(c.de, ...p, `italic 500 ${c.rank === 1 ? 15 : 13}px ${SERIF}`, tc === c.id ? '#ffd592' : cam ? '#fff' : 'rgba(158,182,240,.9)', { center: true, a: below(c.v) ? low : 1 }); hits.push([...p, 6, { type: 'con', id: c.id }]);
  }
  stars(false);
  // Pfeil am Rand der freien Fläche, der zum Ziel zeigt; away = Pfeil, dem er ausweicht
  const c = s.card, seen = p => inb(p, -20) && !(c && p[1] > c.t && p[0] > c.l && p[0] < c.r);
  const arrow = (enu, away) => {
    const a = dot(enu, r3), b = dot(enu, view.u), n = hypot(a, b) || 1, dx = a / n, dy = -b / n;
    const top = max(H > 480 ? 150 : 90, s.top + 24), bot = c && H > 480 ? H - c.t + 30 : H > 480 ? 250 : 90, cy = (top + H - bot) / 2, kx = (W / 2 - (dx > 0 && H <= 480 && W > H ? 190 : 40)) / (abs(dx) || 1e-6), ky = max(12, (H - top - bot) / 2) / (abs(dy) || 1e-6); let q = max(30, min(kx, ky));
    if (away && hypot(W / 2 + dx * q - away[0], cy + dy * q - away[1]) < 80) q = max(30, q - 80);
    const ax = W / 2 + dx * q, ay = cy + dy * q;
    g.save(); g.translate(ax, ay); g.rotate(Math.atan2(dy, dx)); g.beginPath(); g.moveTo(20, 0); g.lineTo(-10, -13); g.lineTo(-4, 0); g.lineTo(-10, 13); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = 'rgba(4,7,18,.75)'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#ffc56b'; g.fill(); g.restore(); return [ax, ay];
  };
  let main = null;
  if (s.target) {
    const p = project(s.target.enu), t = (s.time % 1800) / 1800;
    if (seen(p)) { if (!s.target.con && !s.target.sat) { g.strokeStyle = '#ffc56b'; g.lineWidth = 2; g.beginPath(); g.arc(...p, 20, 0, 7); g.stroke(); g.globalAlpha = 1 - t; g.beginPath(); g.arc(...p, 20 + 18 * t, 0, 7); g.stroke(); g.globalAlpha = 1; } }
    else main = arrow(s.target.enu);
  }
  // Ständiger Wegweiser zum Stern der Urkunde
  if (s.guide && layers.guide && s.target?.id !== s.guide.id) {
    const e = s.guide.enu, p = project(e), o = { type: 'own', id: s.guide.id };
    if (seen(p) && p[1] > max(56, s.top) && (H < 480 || p[1] < H - 84)) { g.strokeStyle = 'rgba(4,7,18,.6)'; g.lineWidth = 5; g.beginPath(); g.arc(...p, 20, 0, 7); g.stroke(); g.strokeStyle = '#ffc56b'; g.lineWidth = 2; g.stroke(); }
    else {
      const [x, y] = arrow(e, main), t = `noch ${Math.round(Math.acos(max(-1, min(1, dot(view.f, e)))) * R2D)}°${e[2] < 0 ? ', unter dem Horizont' : ''}`;
      const line = (t, dy, font, col) => { g.font = font; const w = g.measureText(t).width, l = max(8, min(W - 8 - w, x - w / 2)); g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = 'rgba(4,7,18,.8)'; g.strokeText(t, l, y + dy); g.fillStyle = col; g.fillText(t, l, y + dy); return [l, l + w]; };
      let n = s.guide.name; g.font = `600 16px ${SERIF}`; while (n.length > 2 && g.measureText(n).width > 150) n = n.replace(/…$/, '').slice(0, -1) + '…';
      const a = line(n, 30, `600 16px ${SERIF}`, '#ffd592'), b = line(t, 47, `500 12px ${SANS}`, '#fff'); hits.push([x, y, -9, o, [min(a[0], b[0], x - 22), y - 22, max(a[1], b[1], x + 22), y + 56]]);
    }
  }
  if (s.cross) { g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.arc(W / 2, H / 2, 26, 0, 7); g.stroke(); }

  return art === 2;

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
    // Mondnorden zeigt fast genau zum Pol der Ekliptik
    const pole = mul(M, [0, -.39777, .91748]), e = dot(pole, m.enu), n = pole.map((v, i) => v - e * m.enu[i]), na = Math.atan2(-dot(n, view.u), dot(n, r3)) + PI / 2, dim = m.enu[2] < 0 ? .35 : 1;
    const face = () => { if (moonImg?.complete && moonImg.naturalWidth) { g.save(); g.rotate(na - a); g.drawImage(moonImg, -r, -r, 2 * r, 2 * r); g.restore(); } else { g.fillStyle = '#f3f1e6'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); } };
    g.save(); g.translate(...p); if (m.enu[2] > 0 && !cam) { const q = r * (2.2 + 2.5 * m.illum); g.globalAlpha = .55 * m.illum; g.drawImage(spr.dso.k, -q, -q, 2 * q, 2 * q); }
    g.rotate(a); g.globalAlpha = dim; g.fillStyle = '#1b2236'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.globalAlpha = dim * .13; face();
    g.globalAlpha = dim; g.beginPath(); g.arc(0, 0, r, -PI / 2, PI / 2); g.ellipse(0, 0, abs(1 - 2 * m.illum) * r, r, 0, PI / 2, -PI / 2, m.illum < .5); g.clip(); face(); g.restore();
  }
}
/** Auffälligstes Objekt im Kreis in der Bildmitte */
export function centre() {
  let b = null, bs = 1e9; for (const [x, y, m, o] of hits) { const d = hypot(x - W / 2, y - H / 2); if (d > 30 || o.type === 'con' || (o.type === 'star' && m > 1.6) || (o.type === 'dso' && m > 4) || (o.type === 'sat' && m > 0)) continue; const s = d + m * 4; if (s < bs) { bs = s; b = o; } } return b;
}
/** Richtung unter einem Bildpunkt im Katalogsystem */
export const skyAt = (px = W / 2, py = H / 2) => lastM && unbend(unproject(px, py));
/** Gezeichnete Richtung zurück in den Katalog: Lichtbrechung und Aberration abziehen */
function unbend(e) {
  const { alt, az } = altAz(e); let h = alt; for (let k = 0; k < 6; k++) h = alt - refraction(h);
  const v = mulT(lastM, fromAltAz(h, az)).map((x, i) => x - lastAb[i]), n = hypot(...v); return v.map(x => x / n);
}
/** Was liegt unter dem Finger? */
export function pick(px, py) {
  let b = null, bs = 1e9;
  for (const [x, y, m, o, q] of hits) { const d = q && px >= q[0] && px <= q[2] && py >= q[1] - 6 && py <= q[3] + 6 ? 0 : hypot(x - px, y - py); if (d > 30) continue; const s = d + max(-4, m) * 4; if (s < bs) { bs = s; b = o; } }
  if (!b && deepLim > 8.2 && lastM) { const d = pickDeep(unbend(unproject(px, py)), 22 / S * R2D, deepLim); if (d) b = { type: 'deep', ...d }; }
  return b;
}
/** Abstand Bildmitte -> Ziel und Drehhinweis */
export function guide(enu) {
  const a = altAz(view.f), t = altAz(enu), d = Math.acos(max(-1, min(1, dot(view.f, enu)))) * R2D;
  return { d, dAz: norm180(t.az - a.az), dAlt: t.alt - a.alt };
}
