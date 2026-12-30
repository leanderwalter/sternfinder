// Reine Rechenfunktionen, ohne DOM (im Test mit Node benutzbar).
export const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const { sin, cos, tan, asin, acos, atan2, sqrt, hypot, abs, floor, PI } = Math;
export const norm360 = x => ((x % 360) + 360) % 360;
export const norm180 = x => norm360(x + 180) - 180;
export const jd = ms => ms / 86400000 + 2440587.5;
const centuries = ms => (jd(ms) - 2451545) / 36525;
const centuriesTT = ms => centuries(ms + 69200);

export function vec(raDeg, decDeg) {
  const a = raDeg * D2R, d = decDeg * D2R, c = cos(d);
  return [c * cos(a), c * sin(a), sin(d)];
}
export function toRaDec([x, y, z]) { return { ra: norm360(atan2(y, x) * R2D), dec: atan2(z, hypot(x, y)) * R2D }; }
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const mul = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
export const mulT = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
export function matmul(a, b) {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return r;
}
export function sepDeg(a, b) {
  const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return atan2(hypot(...c), dot(a, b)) * R2D;
}

/** Präzession J2000 -> Datum (IAU 1976) */
export function precession(ms) {
  const T = centuries(ms), s = D2R / 3600;
  const ze = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * s;
  const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * s;
  const th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * s;
  const cz = cos(ze), sz = sin(ze), cZ = cos(z), sZ = sin(z), ct = cos(th), st = sin(th);
  return [cz * cZ * ct - sz * sZ, -sz * cZ * ct - cz * sZ, -cZ * st,
    cz * sZ * ct + sz * cZ, -sz * sZ * ct + cz * cZ, -sZ * st,
    cz * st, -sz * st, ct];
}
export function gmst(ms) {
  const d = jd(ms) - 2451545, T = d / 36525;
  return norm360(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T);
}
/** Nutation (Hauptglieder, unter 1″ genau): Länge und Schiefe in Grad */
export function nutation(ms) {
  const T = centuries(ms), O = (125.04452 - 1934.136261 * T) * D2R, L = (280.4665 + 36000.7698 * T) * D2R * 2, l = (218.3165 + 481267.8813 * T) * D2R * 2;
  return { psi: (-17.2 * sin(O) - 1.32 * sin(L) - .23 * sin(l) + .21 * sin(2 * O)) / 3600, eps: (9.2 * cos(O) + .57 * cos(L) + .1 * cos(l) - .09 * cos(2 * O)) / 3600 };
}
/** Wahre Sternzeit in Grad */
export const gast = ms => gmst(ms) + nutation(ms).psi * cos(OBL(ms));
/** J2000 -> wahrer Äquator des Datums (Präzession + Nutation) */
export function trueMatrix(ms) {
  const n = nutation(ms), e = OBL(ms), E = e + n.eps * D2R, p = n.psi * D2R, cp = cos(p), sp = sin(p), c = cos(e), s = sin(e), C = cos(E), S = sin(E);
  return matmul([cp, -sp * c, -sp * s, sp * C, cp * C * c + S * s, cp * C * s - S * c, sp * S, cp * S * c - C * s, cp * S * s + C * c], precession(ms));
}
/** Jährliche Aberration: Erdgeschwindigkeit / c als J2000-Vektor, wird zum Richtungsvektor addiert */
export function aberration(ms) {
  const T = centuries(ms), M = (357.52911 + 35999.05029 * T) * D2R, l = (280.46646 + 36000.76983 * T + 1.914602 * sin(M) - 1.397 * T) * D2R, w = (102.93735 + .32 * T) * D2R, k = 20.49552 / 3600 * D2R, e = .016708;
  const x = k * (sin(l) - e * sin(w)), y = k * (-cos(l) + e * cos(w)), o = 23.43929 * D2R; return [x, y * cos(o), y * sin(o)];
}
/** Lichtbrechung in Grad für die wahre Höhe (Sæmundsson, 10 °C, 1010 hPa); unter dem Horizont auslaufend */
export function refraction(alt) {
  const h = Math.max(-1, alt), r = 1.02 / tan((h + 10.3 / (h + 5.11)) * D2R) / 60; return alt < -1 ? r * Math.max(0, (alt + 3) / 2) : Math.max(0, r);
}
export function refract(e) {
  const c = hypot(e[0], e[1]), h = atan2(e[2], c) * R2D, r = refraction(h); if (!r || c < 1e-6) return e;
  const a = (h + r) * D2R, k = cos(a) / c; return [e[0] * k, e[1] * k, sin(a)];
}
/** J2000-Richtung -> scheinbare Richtung am Himmel (Ost/Nord/Oben), wie man sie wirklich sieht */
export function apparent(v, ms, lat, lon, M = skyMatrix(ms, lat, lon), air = true) {
  const b = aberration(ms), w = [v[0] + b[0], v[1] + b[1], v[2] + b[2]], n = hypot(...w), e = mul(M, w.map(x => x / n)); return air ? refract(e) : e;
}
/** Beobachter in km, gleiches System wie die Sternzeit lst0 (Greenwich, Grad) */
export function observer(lat, lon, g0) {
  const p = lat * D2R, L = (g0 + lon) * D2R, f = 1 / 298.257223563, e2 = f * (2 - f), N = 6378.137 / sqrt(1 - e2 * sin(p) ** 2); return [N * cos(p) * cos(L), N * cos(p) * sin(L), N * (1 - e2) * sin(p)];
}
/** Äquator des Datums -> Ost/Nord/Oben */
export function enuMatrix(ms, lat, lon, g0 = gast(ms)) {
  const L = (g0 + lon) * D2R, p = lat * D2R;
  const cL = cos(L), sL = sin(L), cp = cos(p), sp = sin(p);
  return [-sL, cL, 0, -sp * cL, -sp * sL, cp, cp * cL, cp * sL, sp];
}
/** J2000 -> Ost/Nord/Oben */
export const skyMatrix = (ms, lat, lon) => matmul(enuMatrix(ms, lat, lon), trueMatrix(ms));
export function altAz(enu) { return { alt: atan2(enu[2], hypot(enu[0], enu[1])) * R2D, az: norm360(atan2(enu[0], enu[1]) * R2D) }; }
export function fromAltAz(alt, az) { const a = alt * D2R, z = az * D2R; return [cos(a) * sin(z), cos(a) * cos(z), sin(a)]; }

const OBL = ms => (23.4392911 - 0.0130042 * centuries(ms)) * D2R;
function eclToEq(lonDeg, latDeg, eps) {
  const v = vec(lonDeg, latDeg);
  return [v[0], v[1] * cos(eps) - v[2] * sin(eps), v[1] * sin(eps) + v[2] * cos(eps)];
}
/** Sonne, Äquator des Datums (ca. 0,01 Grad) */
export function sunDate(ms) {
  const T = centuriesTT(ms);
  const M = (357.52911 + 35999.05029 * T) * D2R;
  const L = 280.46646 + 36000.76983 * T + (1.914602 - 0.004817 * T) * sin(M) + 0.019993 * sin(2 * M) + 0.000289 * sin(3 * M);
  const lon = L - 0.00569 - 0.00478 * sin((125.04 - 1934.136 * T) * D2R);
  return { v: eclToEq(lon, 0, OBL(ms)), lon: norm360(lon) };
}
// ---------- JPL-Tabellen (2026 bis 2040), siehe tools/build_ephem.mjs ----------
const EPH = {};
export function setEphem(buf) {
  let o = 0; for (const name of ['Mond', 'Merkur', 'Venus', 'Mars', 'Jupiter', 'Saturn']) { const [jd0, dt, n] = new Float64Array(buf, o, 3); EPH[name] = { jd0, dt, n, d: new Float32Array(buf, o + 24, n * 4) }; o += 24 + n * 16; }
}
/** Lagrange-Interpolation über 6 Stützstellen; null außerhalb der Tabelle */
function ephem(name, ms) {
  const E = EPH[name]; if (!E) return null; const x = (jd(ms) - E.jd0) / E.dt, i = floor(x) - 2; if (i < 0 || i + 5 >= E.n) return null;
  const r = [0, 0, 0, 0]; for (let a = 0; a < 6; a++) { let w = 1; for (let b = 0; b < 6; b++) if (b !== a) w *= (x - i - b) / (a - b); for (let c = 0; c < 4; c++) r[c] += w * E.d[(i + a) * 4 + c]; }
  const n = hypot(r[0], r[1], r[2]); return { v: [r[0] / n, r[1] / n, r[2] / n], dist: r[3] };
}
/** Mond geozentrisch, Äquator des Datums: JPL-Tabelle, sonst gekürzte Meeus-Reihe (unter 0,1 Grad) */
export function moonDate(ms) {
  const j = ephem('Mond', ms); if (!j) return moonSeries(ms);
  const b = aberration(ms), w = mul(trueMatrix(ms), j.v.map((x, i) => x + b[i])), n = hypot(...w), v = w.map(x => x / n), sun = sunDate(ms), e = OBL(ms), c = dot(v, sun.v);
  const lon = atan2(v[1] * cos(e) + v[2] * sin(e), v[0]) * R2D, phase = norm360(lon - sun.lon);
  return { v, dist: j.dist * 149597870.7, illum: (1 - c) / 2, waxing: phase < 180, phase };
}
function moonSeries(ms) {
  const T = centuriesTT(ms);
  const Lp = 218.3164477 + 481267.88123421 * T, D = (297.8501921 + 445267.1114034 * T) * D2R,
    M = (357.5291092 + 35999.0502909 * T) * D2R, Mp = (134.9633964 + 477198.8675055 * T) * D2R,
    F = (93.272095 + 483202.0175233 * T) * D2R;
  const lt = [[0, 0, 1, 0, 6.288774], [2, 0, -1, 0, 1.274027], [2, 0, 0, 0, .658314], [0, 0, 2, 0, .213618], [0, 1, 0, 0, -.185116],
    [0, 0, 0, 2, -.114332], [2, 0, -2, 0, .058793], [2, -1, -1, 0, .057066], [2, 0, 1, 0, .053322], [2, -1, 0, 0, .045758],
    [0, 1, -1, 0, -.040923], [1, 0, 0, 0, -.03472], [0, 1, 1, 0, -.030383], [2, 0, 0, -2, .015327], [0, 0, 1, 2, -.012528], [0, 0, 1, -2, .01098],
    [4, 0, -1, 0, .010675], [0, 0, 3, 0, .010034], [4, 0, -2, 0, .008548], [2, 1, -1, 0, -.007888], [2, 1, 0, 0, -.006766], [1, 0, -1, 0, -.005163]];
  const bt = [[0, 0, 0, 1, 5.128122], [0, 0, 1, 1, .280602], [0, 0, 1, -1, .277693], [2, 0, 0, -1, .173237], [2, 0, -1, 1, .055413],
    [2, 0, -1, -1, .046271], [2, 0, 0, 1, .032573], [0, 0, 2, 1, .017198], [2, 0, 1, -1, .009266], [0, 0, 2, -1, .008822], [2, -1, 0, -1, .008216], [2, 0, -2, -1, .004324], [2, 0, 1, 1, .0042]];
  const s = (t, f) => t.reduce((a, [d, m, mp, ff, k]) => a + k * f(d * D + m * M + mp * Mp + ff * F), 0);
  const lon = Lp + s(lt, sin), lat = s(bt, sin);
  const dist = 385000.56 - 20905.355 * cos(Mp) - 3699.111 * cos(2 * D - Mp) - 2955.968 * cos(2 * D) - 569.925 * cos(2 * Mp);
  const nut = -0.00478 * sin((125.04 - 1934.136 * T) * D2R);
  const v = eclToEq(lon + nut, lat, OBL(ms));
  const sun = sunDate(ms), el = acos(Math.max(-1, Math.min(1, dot(v, sun.v)))) * R2D;
  return { v, dist, illum: (1 - cos(el * D2R)) / 2, waxing: norm360(lon - sun.lon) < 180, phase: norm360(lon - sun.lon) };
}
/** Mond topozentrisch in Ost/Nord/Oben (mit Parallaxe) */
export function moonENU(ms, lat, lon) {
  const m = moonDate(ms), O = observer(lat, lon, gast(ms)), e = mul(enuMatrix(ms, lat, lon), m.v.map((x, i) => x - O[i] / m.dist)), n = hypot(...e);
  return { ...m, enu: e.map(x => x / n) };
}

// JPL-Bahnelemente (Standish, gültig 1800-2050): a, e, I, L, Perihel, Knoten + Änderung je Jahrhundert
const EL = {
  Merkur: [.38709927, .20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, .00000037, .00001906, -.00594749, 149472.67411175, .16047689, -.12534081],
  Venus: [.72333566, .00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, .0000039, -.00004107, -.0007889, 58517.81538729, .00268329, -.27769418],
  Erde: [1.00000261, .01671123, -.00001531, 100.46457166, 102.93768193, 0, .00000562, -.00004392, -.01294668, 35999.37244981, .32327364, 0],
  Mars: [1.52371034, .0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, .00001847, .00007882, -.00813131, 19140.30268499, .44441088, -.29257343],
  Jupiter: [5.202887, .04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -.00011607, -.00013253, -.00183714, 3034.74612775, .21252668, .20469106],
  Saturn: [9.53667594, .05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -.0012506, -.00050991, .00193609, 1222.49362201, -.41897216, -.28867794],
};
export const PLANETS = ['Merkur', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
function helio(name, T) {
  const E = EL[name], g = i => E[i] + E[i + 6] * T;
  const a = g(0), e = g(1), I = g(2) * D2R, w = (g(4) - g(5)) * D2R, O = g(5) * D2R, M = norm180(g(3) - g(4)) * D2R;
  let u = M + e * sin(M);
  for (let i = 0; i < 8; i++) u -= (u - e * sin(u) - M) / (1 - e * cos(u));
  const x = a * (cos(u) - e), y = a * sqrt(1 - e * e) * sin(u);
  const cw = cos(w), sw = sin(w), cO = cos(O), sO = sin(O), cI = cos(I), sI = sin(I);
  return [(cw * cO - sw * sO * cI) * x + (-sw * cO - cw * sO * cI) * y, (cw * sO + sw * cO * cI) * x + (-sw * sO + cw * cO * cI) * y, sw * sI * x + cw * sI * y];
}
/** Planet geozentrisch, J2000-Einheitsvektor + ungefähre Helligkeit */
export function planet(name, ms) {
  let T = centuriesTT(ms); const e = helio('Erde', T);
  let p = helio(name, T), d = p.map((x, i) => x - e[i]), D = hypot(...d);
  p = helio(name, T - D * .0057755 / 36525); d = p.map((x, i) => x - e[i]); D = hypot(...d); const J = ephem(name, ms); if (J) D = J.dist;
  const r = hypot(...p), R = hypot(...e), i = acos((r * r + D * D - R * R) / (2 * r * D)) * R2D, l = 5 * Math.log10(r * D);
  const mag = { Merkur: -.42 + .038 * i - .000273 * i * i + 2e-6 * i ** 3, Venus: -4.4 + .0009 * i + .000239 * i * i - 6.5e-7 * i ** 3, Mars: -1.52 + .016 * i, Jupiter: -9.4 + .005 * i, Saturn: -8.88 + .044 * i }[name] + l;
  const eps = 23.43928 * D2R, v = J ? J.v : [d[0] / D, (d[1] * cos(eps) - d[2] * sin(eps)) / D, (d[1] * sin(eps) + d[2] * cos(eps)) / D];
  const B = name === 'Saturn' ? abs(dot(v, vec(40.589, 83.537))) : 0; // Ringneigung macht Saturn heller
  return { v, mag: mag - 2.6 * B + 1.25 * B * B, dist: D };
}

/** Missweisung (Grad, Ost positiv) aus dem World Magnetic Model */
export function declination(lat, lon, ms, wmm) {
  const dt = 2000 + (jd(ms) - 2451545) / 365.25 - 2025;
  const a = 6378.137, b = 6356.7523, la = lat * D2R, lo = lon * D2R, sl = sin(la), cl = cos(la);
  const Nn = a * a / sqrt(a * a * cl * cl + b * b * sl * sl), X = Nn * cl, Z = Nn * b * b / (a * a) * sl;
  const r = hypot(X, Z), ph = atan2(Z, X), ct = sin(ph), st = Math.max(cos(ph), 1e-6);
  const P = [[1]], dP = [[0]];
  for (let n = 1; n <= 12; n++) {
    P[n] = []; dP[n] = [];
    for (let m = 0; m <= n; m++) {
      if (m === n) {
        const k = n === 1 ? 1 : sqrt((2 * n - 1) / (2 * n));
        P[n][m] = k * st * P[n - 1][m - 1]; dP[n][m] = k * (st * dP[n - 1][m - 1] + ct * P[n - 1][m - 1]);
      } else {
        const k = sqrt(n * n - m * m), q = n - 1 > m || n - 2 >= m ? sqrt((n - 1) ** 2 - m * m) : 0;
        const p2 = n >= 2 && m <= n - 2 ? P[n - 2][m] : 0, d2 = n >= 2 && m <= n - 2 ? dP[n - 2][m] : 0;
        P[n][m] = ((2 * n - 1) * ct * P[n - 1][m] - q * p2) / k;
        dP[n][m] = ((2 * n - 1) * (ct * dP[n - 1][m] - st * P[n - 1][m]) - q * d2) / k;
      }
    }
  }
  let Bt = 0, Bp = 0, Br = 0;
  for (const [n, m, g0, h0, gd, hd] of wmm) {
    const g = g0 + gd * dt, h = h0 + hd * dt, f = (6371.2 / r) ** (n + 2), c = cos(m * lo), s = sin(m * lo);
    Br += f * (n + 1) * (g * c + h * s) * P[n][m];
    Bt -= f * (g * c + h * s) * dP[n][m];
    Bp -= f * m * (-g * s + h * c) * P[n][m] / st;
  }
  const psi = la - ph; // geozentrisch -> geodätisch
  const N = -Bt * cos(psi) - Br * sin(psi);
  return atan2(Bp, N) * R2D;
}

// ---------- Koordinaten lesen ----------
const SUPER = { 'ʰ': 'H', 'ᵐ': 'M', 'ˢ': 'S', 'ʜ': 'H' };
function clean(t) {
  return t.replace(/[ʰᵐˢʜ]/g, c => SUPER[c]).replace(/[′’‘´`ʹ]/g, "'").replace(/''/g, '"').replace(/[″“”„ʺ]/g, '"')
    .replace(/[º˚]/g, '°').replace(/[−–—‐‑]/g, '-').replace(/＋/g, '+').replace(/[\u00a0\u2000-\u200b\n\r\t]/g, ' ')
    .replace(/(\d),(\d)/g, '$1.$2').toUpperCase()
    // Texterkennung: I oder l statt 1, O statt 0, wenn sie direkt an einer Ziffer kleben
    .replace(/(?<![A-ZÄÖÜ])[IL](?=[IL]?\d)|(?<=\d)[IL](?=[\s.\dIL°'"HMS]|$)/g, '1').replace(/(?<![A-ZÄÖÜ])O(?=\d)|(?<=\d)O(?=[\s.\d°'"HMS]|$)/g, '0')
    .replace(/STUNDEN|STUNDE|STD\b|HOURS?|HRS?\b/g, 'H').replace(/MINUTEN|MINUTES?|MIN\b/g, 'M').replace(/SEKUNDEN|SEKUNDE|SECONDS?|SEK\b|SEC\b/g, 'S')
    .replace(/GRAD|DEGREES?|DEG\b/g, '°');
}
const TOK = /([+-]?)\s*(\d+(?:\.\d+)?)\s*(?:(°|'|")|([HMSD])(?![A-ZÄÖÜ]))?/g;
const tokens = t => [...t.matchAll(TOK)].map(m => ({ sg: m[1], v: +m[2], u: m[3] || (m[4] === 'D' ? '°' : m[4]) || '', at: m.index, end: m.index + m[0].length }));
const HMS = [['H'], ['M', "'"], ['S', '"']], DMS = [['°'], ["'", 'M'], ['"', 'S']];
/** Verteilt Zahlen auf [groß, Minute, Sekunde]: erst nach Einheit, dann nach Reihenfolge. null = passt nicht. */
function slots(tk, units) {
  const r = [null, null, null];
  for (const t of tk) if (t.u) { const k = units.findIndex(u => u.includes(t.u)); if (k < 0 || r[k]) return null; r[k] = t; }
  for (const t of tk) if (!t.u) { const k = r.indexOf(null); if (k >= 0) r[k] = t; }
  return r[0] && !(r[2] && !r[1]) ? r : null;
}
const val = r => r.map(t => t?.v ?? 0);
/**
 * Liest RA/Dec aus freiem Text, z. B. "RA: 18H 36M 56.3S DEC: +38° 47' 1.3\"".
 * Die Reihenfolge der Einheiten ist egal. Ergebnis in Grad oder {error}.
 */
export function parseCoords(text) {
  const c0 = clean(text || ''); if (/[+-]S\d|\d[SB](?=[HM](?![A-Z]))|\dS\.\d|\dB(?!1950|2000)/.test(c0)) return { error: 'format' }; // S statt 5, B statt 8: lieber nachfragen als raten
  const t = c0
    .replace(/\(?(?:\b(?:EPOCHE?|EQUINOX)|ÄQUINOKTIUM)?\s*\b[JB](?:2000|1950)(?:\.0)?\b\)?/g, ' ').replace(/(?:\b(?:EPOCHE?|EQUINOX)|ÄQUINOKTIUM)\s*(?:2000|1950)(?:\.0)?/g, ' ')
    .replace(/\b(?:MINUS|SOUTH|SÜD(?:LICH)?)\s*(?=\d)/g, '-').replace(/\b(?:PLUS|NORTH|NORD|NÖRDLICH)\s*(?=\d)/g, '+')
    .replace(/(^|[^\d.\s])\s*S\s*(?=\d+(?:\.\d+)?\s*°)/g, '$1 -');
  if (!/\d/.test(t)) return { error: 'leer' };
  const lr = /(?:^|[^A-Z])(?:RA(?![A-Z])|R\.\s?A\.|REKTASZENSION|RIGHT ASCENSION|Α)/.exec(t), ld = /(?:^|[^A-Z])(?:DEC|DEK|DE(?![A-Z])|Δ)/.exec(t);
  const all = tokens(t); let R, D;
  if (lr && ld) {
    const [a, b] = lr.index < ld.index ? [lr.index, ld.index] : [ld.index, lr.index], one = all.filter(x => x.at >= a && x.at < b), two = all.filter(x => x.at >= b);
    [R, D] = lr.index < ld.index ? [one, two] : [two, one];
  } else {
    const h = all.findIndex(x => x.u === 'H'), deg = all.map((x, i) => x.u === '°' ? i : -1).filter(i => i >= 0), d = deg.at(-1) ?? -1;
    if (h >= 0) {
      R = []; D = [];
      for (const kind of [['M', "'"], ['S', '"']]) {
        const c = all.map((x, i) => ({ x, i })).filter(({ x }) => kind.includes(x.u));
        if (c.length > 2) return { error: 'format' };
        if (c.length === 2) { const raFirst = c[0].x.u !== c[1].x.u ? c[0].x.u === kind[0] : d < 0 || h < d; R.push(c[raFirst ? 0 : 1].x); D.push(c[raFirst ? 1 : 0].x); }
        else if (c.length) (c[0].x.u === kind[0] && !(d >= 0 && c[0].i > d && h < d) || c[0].x.u !== kind[0] && h < c[0].i && (d < 0 || c[0].i < d) ? R : D).push(c[0].x);
      }
      R.unshift(all[h]); if (d >= 0) D.unshift(all[d]);
      all.forEach((x, i) => { if (!x.u) (x.sg || (d >= 0 ? (h < d ? i > d : i > d && i < h) : i > h && (slots(R, HMS)?.[2] || i > h + 2)) ? D : R).push(x); });
    } else {
      const n = all.length, sg = all.findIndex((x, i) => i > 0 && x.sg);
      const cut = deg.length > 1 ? deg[1] : d > 0 ? d : d === 0 ? n : n === 6 ? 3 : n === 4 ? 2 : n === 2 ? 1 : sg;
      if (cut < 1) return { error: 'format' };
      R = all.slice(0, cut); D = all.slice(cut);
    }
  }
  if (!R.length) return { error: 'format' };
  const inDeg = R.some(x => x.u === '°') || (R.length === 1 && !R[0].u), r = slots(R, inDeg ? DMS : HMS);
  if (!r) return { error: 'format' };
  const ra = r[0].sg === '-' ? NaN : (inDeg ? mk('', ...val(r)) : hms(...val(r)));
  if (!D.length) return { error: 'dec' };
  const q = slots(D, DMS); if (!q) return { error: 'format' };
  const last = Math.max(...q.filter(Boolean).map(x => x.end));
  const south = !q[0].sg && /^\s*\(?(?:S|SOUTH|SÜD(?:LICH)?)(?![A-ZÄÖÜ])/.test(t.slice(last));
  return checkCoords(ra, mk(south ? '-' : q[0].sg, ...val(q)));
}
function mk(sg, d, m, s) { return m >= 60 || s >= 60 ? NaN : (sg === '-' ? -1 : 1) * (d + m / 60 + s / 3600); }
function hms(h, m, s) { return h >= 24 || m >= 60 || s >= 60 ? NaN : (h + m / 60 + s / 3600) * 15; }
export function checkCoords(ra, dec) {
  if (!(ra >= 0 && ra < 360)) return { error: 'ra-range' };
  if (!(dec >= -90 && dec <= 90)) return { error: 'dec-range' };
  return { ra, dec };
}
export function splitRa(ra) { let t = Math.round(norm360(ra) / 15 * 36000) % 864000; return { h: floor(t / 36000), m: floor(t % 36000 / 600), s: (t % 600) / 10 }; }
export function splitDec(dec) { const t = Math.round(abs(dec) * 36000); return { neg: dec < 0, d: floor(t / 36000), m: floor(t % 36000 / 600), s: (t % 600) / 10 }; }
const p2 = n => String(n).padStart(2, '0'), p1 = n => n.toFixed(1).padStart(4, '0').replace('.', ',');
export function fmtRa(ra) { const { h, m, s } = splitRa(ra); return `${p2(h)}h ${p2(m)}m ${p1(s)}s`; }
export function fmtDec(dec) { const { neg, d, m, s } = splitDec(dec); return `${neg ? '−' : '+'}${p2(d)}° ${p2(m)}′ ${p1(s)}″`; }
const DIRS = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
export const direction = az => DIRS[Math.round(norm360(az) / 45) % 8];
