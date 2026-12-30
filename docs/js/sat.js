// Satelliten: SGP4 (nur erdnahe Bahnen, Umlauf unter 225 min) nach Vallado et al. 2006, WGS-72.
import { D2R, R2D, gmst, enuMatrix, mul, sunDate, altAz, observer } from './astro.js';
const { sin, cos, sqrt, abs, atan2, PI } = Math, TAU = 2 * PI;
const MU = 398600.8, RE = 6378.135, XKE = 60 / sqrt(RE ** 3 / MU), J2 = .001082616, J3 = -.00000253881, J4 = -.00000165597, J32 = J3 / J2;
/** el: { epoch (ms), n (Umläufe/Tag), e, i, raan, argp, M (Grad), bstar } */
export function sgp4init(el) {
  const no0 = el.n * TAU / 1440, e = el.e, inc = el.i * D2R, argpo = el.argp * D2R, mo = el.M * D2R, bs = el.bstar;
  const om = 1 - e * e, rt = sqrt(om), ci = cos(inc), ci2 = ci * ci, ci4 = ci2 * ci2, si = sin(inc), c41 = 3 * ci2 - 1, c42 = 1 - 5 * ci2;
  const ak = (XKE / no0) ** (2 / 3), d1 = .75 * J2 * c41 / (rt * om); let del = d1 / (ak * ak);
  const ad = ak * (1 - del * del - del * (1 / 3 + 134 * del * del / 81)); del = d1 / (ad * ad);
  const no = no0 / (1 + del), ao = (XKE / no) ** (2 / 3), po = ao * om, rp = ao * (1 - e), simp = rp < 220 / RE + 1;
  let sf = 78 / RE + 1, qz = (42 / RE) ** 4; const per = (rp - 1) * RE;
  if (per < 156) { sf = per < 98 ? 20 : per - 78; qz = ((120 - sf) / RE) ** 4; sf = sf / RE + 1; }
  const pi2 = 1 / (po * po), ts = 1 / (ao - sf), eta = ao * e * ts, et2 = eta * eta, ee = e * eta, ps = abs(1 - et2), co = qz * ts ** 4, co1 = co / ps ** 3.5;
  const cc2 = co1 * no * (ao * (1 + 1.5 * et2 + ee * (4 + et2)) + .375 * J2 * ts / ps * c41 * (8 + 3 * et2 * (8 + et2))), cc1 = bs * cc2, cc3 = e > 1e-4 ? -2 * co * ts * J32 * no * si / e : 0, x1 = 1 - ci2;
  const cc4 = 2 * no * co1 * ao * om * (eta * (2 + .5 * et2) + e * (.5 + 2 * et2) - J2 * ts / (ao * ps) * (-3 * c41 * (1 - 2 * ee + et2 * (1.5 - .5 * ee)) + .75 * x1 * (2 * et2 - ee * (1 + et2)) * cos(2 * argpo)));
  const cc5 = 2 * co1 * ao * om * (1 + 2.75 * (et2 + ee) + ee * et2), t1 = 1.5 * J2 * pi2 * no, t2 = .5 * t1 * J2 * pi2, t3 = -.46875 * J4 * pi2 * pi2 * no;
  const mdot = no + .5 * t1 * rt * c41 + .0625 * t2 * rt * (13 - 78 * ci2 + 137 * ci4), adot = -.5 * t1 * c42 + .0625 * t2 * (7 - 114 * ci2 + 395 * ci4) + t3 * (3 - 36 * ci2 + 49 * ci4);
  const xh = -t1 * ci, ndot = xh + (.5 * t2 * (4 - 19 * ci2) + 2 * t3 * (3 - 7 * ci2)) * ci, s = { ...el, no, e, inc, argpo, mo, bs, nodeo: el.raan * D2R, ci, si, c41, x1, x7: 7 * ci2 - 1, cc1, cc4, cc5, eta, simp, mdot, adot, ndot };
  Object.assign(s, { omg: bs * cc3 * cos(argpo), xmc: e > 1e-4 ? -2 / 3 * co * bs / ee : 0, ndc: 3.5 * om * xh * cc1, t2c: 1.5 * cc1, xlc: -.25 * J32 * si * (3 + 5 * ci) / (abs(1 + ci) > 1.5e-12 ? 1 + ci : 1.5e-12), ayc: -.5 * J32 * si, dmo: (1 + eta * cos(mo)) ** 3, smo: sin(mo) });
  if (!simp) { const c = cc1 * cc1, d2 = 4 * ao * ts * c, q = d2 * ts * cc1 / 3, d3 = (17 * ao + sf) * q, d4 = .5 * q * ao * ts * (221 * ao + 31 * sf) * cc1; Object.assign(s, { d2, d3, d4, t3c: d2 + 2 * c, t4c: .25 * (3 * d3 + cc1 * (12 * d2 + 10 * c)), t5c: .2 * (3 * d4 + 12 * cc1 * d3 + 6 * d2 * d2 + 15 * c * (2 * d2 + c)) }); }
  return s;
}
/** Ort in km (TEME), t = Minuten seit Epoche; null = Bahn nicht mehr gültig */
export function sgp4(s, t) {
  const xm = s.mo + s.mdot * t, ar = s.argpo + s.adot * t, t2 = t * t; let mm = xm, am0 = ar, node = s.nodeo + s.ndot * t + s.ndc * t2, ta = 1 - s.cc1 * t, te = s.bs * s.cc4 * t, tl = s.t2c * t2;
  if (!s.simp) { const q = s.omg * t + s.xmc * ((1 + s.eta * cos(xm)) ** 3 - s.dmo); mm = xm + q; am0 = ar - q; const t3 = t2 * t, t4 = t3 * t; ta -= s.d2 * t2 + s.d3 * t3 + s.d4 * t4; te += s.bs * s.cc5 * (sin(mm) - s.smo); tl += s.t3c * t3 + t4 * (s.t4c + t * s.t5c); }
  const am = (XKE / s.no) ** (2 / 3) * ta * ta; let em = s.e - te; if (em >= 1 || em < -.001 || am < .95) return null; em = Math.max(em, 1e-6);
  mm += s.no * tl; const ax = em * cos(am0), q = 1 / (am * (1 - em * em)), ay = em * sin(am0) + q * s.ayc, xl = mm + am0 + node + q * s.xlc * ax, u = (xl - node) % TAU;
  let E = u, sE, cE; for (let k = 0; k < 10; k++) { sE = sin(E); cE = cos(E); let d = (u - ay * cE + ax * sE - E) / (1 - cE * ax - sE * ay); d = Math.max(-.95, Math.min(.95, d)); E += d; if (abs(d) < 1e-12) break; }
  sE = sin(E); cE = cos(E); const ec = ax * cE + ay * sE, es = ax * sE - ay * cE, el2 = ax * ax + ay * ay, pl = am * (1 - el2); if (pl < 0) return null;
  const rl = am * (1 - ec), be = sqrt(1 - el2), k = es / (1 + be), su0 = am / rl * (sE - ay - ax * k), cu0 = am / rl * (cE - ax + ay * k), s2 = 2 * cu0 * su0, c2 = 1 - 2 * su0 * su0, p1 = .5 * J2 / pl, p2 = p1 / pl;
  const r = rl * (1 - 1.5 * p2 * be * s.c41) + .5 * p1 * s.x1 * c2, su = atan2(su0, cu0) - .25 * p2 * s.x7 * s2, nd = node + 1.5 * p2 * s.ci * s2, ic = s.inc + 1.5 * p2 * s.ci * s.si * c2;
  if (r < 1) return null; const cn = cos(nd), sn = sin(nd), cs = cos(su), ss = sin(su), c = cos(ic), R = r * RE;
  return [(-sn * c * ss + cn * cs) * R, (cn * c * ss + sn * cs) * R, sin(ic) * ss * R];
}
/** Richtung (Ost/Nord/Oben), Entfernung km, Höhe km, von der Sonne beschienen? */
export function satState(s, ms, lat, lon, sun = sunDate(ms).v, E = enuMatrix(ms, lat, lon, gmst(ms)), O = observer(lat, lon, gmst(ms))) {
  const r = sgp4(s, (ms - s.epoch) / 60000); if (!r) return null;
  const e = mul(E, [r[0] - O[0], r[1] - O[1], r[2] - O[2]]), d = Math.hypot(...e), k = r[0] * sun[0] + r[1] * sun[1] + r[2] * sun[2];
  const lit = k > 0 || Math.hypot(r[0] - k * sun[0], r[1] - k * sun[1], r[2] - k * sun[2]) > 6378;
  // Phasenwinkel für die Helligkeit (Kugelmodell)
  const toSun = mul(E, sun), ph = Math.acos(Math.max(-1, Math.min(1, -(e[0] * toSun[0] + e[1] * toSun[1] + e[2] * toSun[2]) / d)));
  const mag = s.std === undefined ? null : s.std + 5 * Math.log10(d / 1000) - 2.5 * Math.log10(Math.max(1e-3, sin(ph) + (PI - ph) * cos(ph)));
  return { enu: e.map(x => x / d), dist: d, height: Math.hypot(...r) - 6371, lit, mag };
}
/** Sichtbare Überflüge: über 10°, Satellit im Sonnenlicht, Himmel dunkel genug (Sonne unter -6°) */
export function passes(s, from, days, lat, lon) {
  const out = []; let cur = null, sunT = -1e18, dark = false, sun = null;
  for (let t = from, end = from + days * 864e5; t < end;) {
    if (!dark || t - sunT > 3e5) { sunT = t; sun = sunDate(t).v; dark = mul(enuMatrix(t, lat, lon), sun)[2] < sin(-6 * D2R); }
    if (!dark && !cur) { t += 3e4; continue; }
    const x = satState(s, t, lat, lon, sun); if (!x) break;
    if (dark && x.lit && x.enu[2] > sin(10 * D2R)) { const a = altAz(x.enu); cur ||= { from: t, azFrom: a.az, alt: -1 }; if (a.alt > cur.alt) Object.assign(cur, { alt: a.alt, az: a.az, top: t, mag: x.mag }); Object.assign(cur, { to: t, azTo: a.az, shadow: false }); }
    else if (cur) { cur.shadow = !x.lit; if (cur.to - cur.from >= 6e4 && cur.alt >= 15) out.push(cur); cur = null; }
    t += cur || x.enu[2] > -.1 ? 1e4 : 6e4;
  }
  return out;
}
const DE = { 25544: ['ISS', 'Internationale Raumstation', -1.8], 48274: ['Tiangong', 'Chinesische Raumstation', -.5], 20580: ['Hubble', 'Hubble-Weltraumteleskop', 2.2] };
export const sats = { list: [], at: 0 };
export function setSats(rows, at) {
  const list = rows.map(([name, id, epoch, n, e, i, raan, argp, M, bstar]) => {
    const d = DE[id]; return sgp4init({ id, name: d?.[0] || name.replace(/ R\/B.*/, ' (Raketenstufe)'), long: d?.[1] || (/R\/B/.test(name) ? 'Raketenstufe' : /DEB/.test(name) ? 'Trümmerteil' : 'Satellit'), std: d?.[2], top: !!d, epoch, n, e, i, raan, argp, M, bstar });
  }).filter(s => s.n * 1 > 6.4).sort((a, b) => (b.top - a.top) || (a.std ?? 9) - (b.std ?? 9) || a.id - b.id);
  sats.list = list; sats.at = at; // erst zum Schluss: scheitert eine Zeile, bleibt der alte Stand samt Alter
}
export const compact = j => j.map(o => [o.OBJECT_NAME, o.NORAD_CAT_ID, Date.parse(o.EPOCH + (/[Z+]/.test(o.EPOCH) ? '' : 'Z')), o.MEAN_MOTION, o.ECCENTRICITY, o.INCLINATION, o.RA_OF_ASC_NODE, o.ARG_OF_PERICENTER, o.MEAN_ANOMALY, o.BSTAR]);
