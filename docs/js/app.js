import * as A from './astro.js';
import * as P from './plan.js';
import { cat, loadCatalog, starName, starVec, nearest, conAt, colorWord, helper, search, fold, ALIAS } from './catalog.js';
import { sens, startSensors, updateView, lockAlign, resetAlign, turn } from './sensors.js';
import { initBg } from './bg.js';
import { initArt } from './art.js';
import { onTile, nearestDeep } from './deep.js';
import { initDso, dso, byId, title, desig, dsoGear, BEST } from './dso.js';
import { sats, setSats, compact, satState, passes } from './sat.js';
import * as Sky from './sky.js';
const $ = s => document.querySelector(s), { view } = Sky;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const de = (n, d = 1) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };
const HOME = { lat: 47.698, lon: 9.062, name: 'Insel Reichenau' };
// Fest eingebauter Stern von der Urkunde: immer in der Liste, nicht löschbar
const PINNED = { id: 'urkunde', name: 'Salimba', note: '', ra: (18 + 15 / 60 + 15.8 / 3600) * 15, dec: 54 + 8 / 60 + 27.4 / 3600 };
const isPinned = s => A.sepDeg(A.vec(s.ra, s.dec), A.vec(PINNED.ra, PINNED.dec)) < 5 / 3600;
/** Selbst gespeicherte Fassung (mit Notiz) behalten, sonst die eingebaute; immer an erster Stelle */
const withPinned = l => { const p = l.find(isPinned); return [p || { ...PINNED }, ...l.filter(s => s !== p && !isPinned(s))]; };
const CITIES = { 'Insel Reichenau': [HOME.lat, HOME.lon], Konstanz: [47.66, 9.18], München: [48.14, 11.58], Berlin: [52.52, 13.4], Hamburg: [53.55, 9.99], Köln: [50.94, 6.96], 'Frankfurt am Main': [50.11, 8.68], Stuttgart: [48.78, 9.18], Leipzig: [51.34, 12.37], Wien: [48.21, 16.37], Zürich: [47.37, 8.54], London: [51.51, -.13], Paris: [48.86, 2.35], Madrid: [40.42, -3.7], Rom: [41.9, 12.5], Athen: [37.98, 23.73], 'New York': [40.71, -74.01], 'San Francisco': [37.77, -122.42], Bangkok: [13.76, 100.5], Tokio: [35.68, 139.69], Kapstadt: [-33.92, 18.42], Sydney: [-33.87, 151.21] };
/** Gespeichertes nur übernehmen, wenn es die richtige Form hat */
const fin = Number.isFinite, r2 = x => Math.round(x * 100) / 100;
function loadStars() {
  const raw = store.get('sterne', []), l = withPinned((Array.isArray(raw) ? raw : []).filter(s => s && typeof s.id === 'string' && typeof s.name === 'string' && fin(s.ra) && fin(s.dec) && Math.abs(s.dec) <= 90)), ids = new Set();
  l.forEach((s, i) => { if (ids.has(s.id)) s.id = `${s.id}-${i}`; ids.add(s.id); }); return l;
}
const camFov = () => { const v = +store.get('kameraFov', 65); return v >= 50 && v <= 85 ? v : 65; };
const loadLoc = l => l && !l.guess && fin(l.lat) && fin(l.lon) && Math.abs(l.lat) <= 90 && Math.abs(l.lon) <= 180 ? { lat: r2(l.lat), lon: r2(l.lon), name: String(l.name || 'Mein Standort') } : HOME;
const st = { loc: loadLoc(store.get('ort', null)), stars: loadStars(), sim: null, follow: false, sel: null, tab: 'sky', stream: null, M: null };
const now = () => st.sim ?? Date.now();

// ---------- Zeiten ----------
const hm = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const dm = t => new Date(t).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
function when(t) {
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); const d = new Date(t); d.setHours(0, 0, 0, 0); const n = Math.round((d - d0) / 864e5);
  return (n === 0 ? 'heute' : n === 1 ? 'morgen' : dm(t) + ',') + ' um ' + hm(t);
}
const im = az => 'im ' + A.direction(az);

// ---------- Objekte ----------
const ownRec = id => st.stars.find(s => s.id === id);
const ownVec = s => { if (!s._v) Object.defineProperty(s, '_v', { value: s.hipIdx() >= 0 ? starVec(s.hipIdx()) : A.vec(s.ra, s.dec), configurable: true }); return s._v; };
function prep(s) { let m, c; Object.defineProperty(s, 'con', { value: () => c ??= s.hipIdx() >= 0 ? cat.cons[cat.con[s.hipIdx()]] : conAt(ownVec(s)) }); Object.defineProperty(s, 'hipIdx', { value: () => m ??= s.deep ? -1 : (nearest(s.ra, s.dec)?.i ?? -1) }); return s; }
/** Einheitliche Sicht auf Stern, eigenen Stern, Sternbild, Planet, Mond */
function info(o) {
  if (o.type === 'own') {
    const s = ownRec(o.id); if (!s) return null; const i = s.hipIdx(), n = i >= 0 ? starName(i) : null;
    return { o, own: s, i, title: s.name, sub: [n && n.title !== s.name ? n.title : 'Mein Stern', `Sternbild ${s.con().de}`].join(' · '), v: () => ownVec(s), mag: i >= 0 ? cat.mag[i] / 100 : s.mag ?? null };
  }
  if (o.type === 'star') { const n = starName(o.i); return { o, i: o.i, title: n.title, sub: `${n.title !== n.desig ? n.desig + ' · ' : ''}Sternbild ${cat.cons[cat.con[o.i]].de}`, v: () => starVec(o.i), mag: cat.mag[o.i] / 100 }; }
  if (o.type === 'con') { const c = cat.cons.find(c => c.id === o.id); return { o, con: c, title: c.de, sub: `Sternbild · ${c.la}`, v: () => c.v, mag: c.mag }; }
  if (o.type === 'deep') { const v = A.vec(o.ra, o.dec); return { o, title: 'Schwacher Stern', sub: `${de(o.mag)} mag · Sternbild ${conAt(v).de}`, v: () => v, mag: o.mag }; }
  if (o.type === 'dso') { const d = byId(o.id); return d && { o, dso: d, title: title(d), sub: [d.type, desig(d)].filter(Boolean).join(' · '), v: () => d.v, mag: d.mag }; }
  if (o.type === 'sat') { const s = sats.list.find(s => s.id === o.id); return s && { o, sat: s, title: s.name, sub: s.long, enu: t => A.refract(satState(s, t, st.loc.lat, st.loc.lon)?.enu || [0, 0, -1]), v: t => A.mulT(A.skyMatrix(t, st.loc.lat, st.loc.lon), satState(s, t, st.loc.lat, st.loc.lon)?.enu || [0, 0, -1]), mag: s.std ?? 4 }; }
  if (o.type === 'planet') { const p = A.planet(o.name, now()); return { o, title: o.name, sub: 'Planet', v: t => A.planet(o.name, t).v, mag: p.mag, dist: p.dist }; }
  if (o.type === 'moon') return { o, title: 'Mond', sub: moonWord(A.moonDate(now())), enu: t => A.refract(A.moonENU(t, st.loc.lat, st.loc.lon).enu), v: t => A.mulT(A.skyMatrix(t, st.loc.lat, st.loc.lon), A.moonENU(t, st.loc.lat, st.loc.lon).enu), mag: -10 };
}
function moonWord(m) {
  const p = Math.round(m.illum * 100);
  return (m.illum < .03 ? 'Neumond' : m.illum > .97 ? 'Vollmond' : m.waxing ? 'zunehmend' : 'abnehmend') + `, ${p} % beleuchtet`;
}
const enuOf = (o, t = now()) => { const f = info(o); return f.enu ? f.enu(t) : A.apparent(f.v(t), t, st.loc.lat, st.loc.lon); };
const same = (a, b) => a && b && a.type === b.type && a.i === b.i && a.id === b.id && a.name === b.name && a.ra === b.ra;

// ---------- Nachtplanung ----------
let nightC = null;
function night() { const t = now(), k = `${Math.floor(t / 3e5)}|${st.loc.lat}|${st.loc.lon}`; if (nightC?.k !== k) nightC = { k, n: P.currentNight(t, st.loc.lat, st.loc.lon) }; return nightC.n; }
function plan(o) {
  const n = night(), f = info(o), mid = n.darkFrom ? (n.darkFrom + n.darkTo) / 2 : n.t[n.t.length >> 1], v = f.v(mid);
  // Nur die echte Uhr schneidet Vergangenes ab, nicht die verschobene
  const r = Date.now(), after = r >= n.t[0] && r <= n.t.at(-1) ? r : 0, planet = o.type === 'planet';
  // Helle Sterne sieht man schon in der Dämmerung
  const bright = ['star', 'own'].includes(o.type) && f.mag !== null ? f.mag <= 1.5 ? -8 : f.mag <= 3 ? -12 : -18 : -18;
  const b = P.tonight(n, v, planet ? { minAlt: 10, after, sunLimit: -6 } : { after, sunLimit: Math.max(n.level ?? -18, bright) }), rs = o.type === 'moon' ? P.moonRiseSet(n) : P.riseSet(n, v);
  let head, long = '';
  if (b.reason === 'hell') head = 'Heute wird es nicht dunkel genug';
  else if (b.reason === 'nie') head = 'Von deinem Standort aus nie zu sehen';
  else if (b.reason === 'tag') head = 'Steht zurzeit nur am Tag oder in der hellen Dämmerung am Himmel';
  else if (b.reason === 'vorbei') head = 'Für diese Nacht vorbei';
  else if (b.reason === 'tief') { head = `Nur tief am Horizont, höchstens ${Math.round(b.alt)}° hoch`; long = `Am höchsten ${when(b.t)} ${im(b.az)}.`; }
  else { const jetzt = b.t <= Date.now() + 6e4 && st.sim === null; const w = jetzt ? A.altAz(enuOf(o)) : b; head = `${jetzt ? 'Am besten jetzt' : 'Am besten ' + when(b.t)}, ${Math.round(w.alt)}° hoch ${im(w.az)}`; long = `Gut zu sehen ${b.windows.map(w => w.from - Date.now() < 6e4 && st.sim === null ? `jetzt bis ${hm(w.to)}` : `von ${hm(w.from)} bis ${hm(w.to)}`).join(' und wieder ')} Uhr.`; }
  if (b.moon?.up && b.moon.illum > .5 && (f.mag ?? 9) > 2.5 && o.type !== 'moon') long += ` Der Mond (${Math.round(b.moon.illum * 100)} %) hellt den Himmel dann auf.`;
  return { ...b, rs, head, long };
}
function nowLine(o) {
  if (o.type === 'sat') {
    const s = info(o).sat, x = satState(s, now(), st.loc.lat, st.loc.lon); if (!x) return 'Bahndaten sind veraltet'; if (Math.abs(now() - s.epoch) > 14 * 864e5) return st.sim ? 'Für diese Zeit gibt es keine genauen Bahndaten' : 'Bahndaten sind veraltet';
    const a = A.altAz(x.enu), dark = A.mul(A.enuMatrix(now(), st.loc.lat, st.loc.lon), A.sunDate(now()).v)[2] < -.1;
    return a.alt < 0 ? `${st.sim ? 'Zu dieser Zeit' : 'Gerade'} nicht über deinem Himmel (${Math.round(x.dist).toLocaleString('de-DE')} km weg)` : `${st.sim ? 'Zu dieser Zeit ' : ''}${Math.round(a.alt)}° hoch ${im(a.az)}, ${Math.round(x.dist).toLocaleString('de-DE')} km weg` + (!x.lit ? ', im Erdschatten unsichtbar' : dark ? st.sim ? ', dann sichtbar' : ', jetzt sichtbar' : ', aber es ist zu hell');
  }
  const a = A.altAz(enuOf(o)), t = st.sim ? 'Zu dieser Zeit' : 'Jetzt';
  if (a.alt > 0) return `${t} ${Math.round(a.alt)}° hoch ${im(a.az)}` + (o.type !== 'moon' && A.mul(A.enuMatrix(now(), st.loc.lat, st.loc.lon), A.sunDate(now()).v)[2] > -.1 ? ', aber es ist zu hell' : '');
  let up = 0; for (let k = 1; k <= 300 && !up; k++) if (enuOf(o, now() + k * 3e5)[2] > 0) { const h = j => enuOf(o, now() + j * 3e5)[2], a0 = h(k - 1), a1 = h(k); up = now() + (k - 1 + a0 / (a0 - a1)) * 3e5; }
  return up ? `${t} unter dem Horizont, geht ${when(up)} auf` : 'Bleibt hier immer unter dem Horizont';
}

// ---------- Himmel ----------
let alignT = 0, dirty = true, lastDraw = 0, bodies = null, cardT = 0;
function setSel(o) { st.sel = o; dirty = true; renderCard(); }
function aim(o) { // Karte auf das Objekt richten (ohne Sensor)
  const a = A.altAz(enuOf(o)); if (!st.follow) {
    view.fov = o.type === 'con' ? 75 : Math.min(view.fov, 60);
    // in die freie Fläche zwischen Kopfzeile und Karte setzen
    const c = $('#card'), s = $('#start'), { W, H } = Sky.size(), top = s.hidden ? 60 : s.getBoundingClientRect().bottom, off = c.hidden || H < 480 && W > H ? 0 : Math.max(0, H / 2 - (top + c.getBoundingClientRect().top) / 2);
    Sky.lookAt(a.alt - off * view.fov / Math.max(W, H), a.az);
  } dirty = true;
}
function showOnSky(o, t) { closeSheet(); if (!info(o)) { toast('Dieses Objekt ist nicht mehr in den Bahndaten.'); return; } if (t !== undefined) setSim(t); go('sky'); setSel(o); aim(o); if (t !== undefined && st.follow && Math.abs(t - Date.now()) > 6e5) toast(`Himmel um ${hm(t)} Uhr`); }
function frame(ts) {
  requestAnimationFrame(frame);
  if (st.tab !== 'sky' || document.hidden || $('#sheet').open) return;
  if (st.follow && updateView()) { view.f = sens.f; view.u = sens.u; dirty = true; }
  if (!dirty && ts - lastDraw < (st.sel ? 33 : satsUp ? 200 : 1000)) return;
  dirty = false; lastDraw = ts;
  const t = now(), { lat, lon } = st.loc, M = st.M = A.skyMatrix(t, lat, lon);
  if (!bodies || Math.abs(bodies.t - t) > 2e4 || bodies.l !== st.loc) bodies = { t, l: st.loc, ab: A.aberration(t), pl: A.PLANETS.map(name => ({ name, ...A.planet(name, t) })) };
  const E = A.enuMatrix(t, lat, lon), sunV = A.sunDate(t).v, sun = A.refract(A.mul(E, sunV)), sel = st.sel && info(st.sel), sunAlt = Math.asin(sun[2]) * A.R2D, moon = A.moonENU(t, lat, lon); moon.enu = A.refract(moon.enu);
  const sa = Sky.layers.sats ? skySats(t, sunAlt, sunV) : []; satsUp = sa.length > 0;
  const mid = st.follow && !st.sel ? conAt(Sky.skyAt() || A.mulT(M, view.f)) : null; if (hotC !== mid?.id) { hotC = mid?.id; dirty = true; }
  dirty = Sky.draw({ M, time: ts, hot: hotC, sun, ab: bodies.ab, sunAlt, moon, sats: sa, track: sel?.sat ? satTrack(sel.sat, t) : null, cross: st.follow,
    planets: bodies.pl.map(p => ({ name: p.name, mag: p.mag, enu: A.apparent(p.v, t, lat, lon, M) })), own: st.stars.map(s => ({ id: s.id, name: s.name, i: s.hipIdx(), v: ownVec(s) })),
    card: cardBox(), top: topBox(), guide: guideTo(t, M), target: sel ? { enu: sel.enu ? sel.enu(t) : A.apparent(sel.v(t), t, lat, lon, M), dso: sel.dso?.id, sat: !!sel.sat, con: sel.con?.id, id: sel.own?.id } : null });
  if (ts - cardT > 200) { cardT = ts; aimTag(mid); liveCard(); hints(); chip(); }
}
let hotC;
/** Unterkante dessen, was oben über dem Himmel liegt: dort soll kein Pfeil verschwinden */
const topBox = () => Math.max(0, ...['#hint', '#timePanel'].map(q => { const e = $(q); return e.hidden ? 0 : e.offsetTop + e.offsetHeight; }));
const guideTo = (t, M) => { const s = st.stars.find(isPinned); return s && { id: s.id, name: s.name, enu: A.apparent(ownVec(s), t, st.loc.lat, st.loc.lon, M) }; };
/** Beim Schwenken: Name dessen, was im Kreis steht; antippen öffnet es */
let tagO = null;
function aimTag(con) {
  const e = $('#aimTag'); tagO = con ? Sky.centre() || { type: 'con', id: con.id } : null; const f = tagO && info(tagO); e.hidden = !f; if (!f) return;
  const t = f.title, s = tagO.type === 'con' ? 'Sternbild' : f.sub; if (e.dataset.t !== t + s) { e.dataset.t = t + s; e.firstChild.textContent = t; e.lastChild.textContent = s; }
}
let satsUp = false, trackC = null;
/** Nur was man sehen könnte: von der Sonne beschienen bei dunklem Himmel; Raumstationen immer */
function skySats(t, sunAlt, sun) {
  const g0 = A.gmst(t), E = A.enuMatrix(t, st.loc.lat, st.loc.lon, g0), O = A.observer(st.loc.lat, st.loc.lon, g0), out = [];
  for (const s of sats.list) {
    const sel = st.sel?.type === 'sat' && st.sel.id === s.id; if (Math.abs(t - s.epoch) > 14 * 864e5 || (!s.top && !sel && sunAlt > -4)) continue;
    const x = satState(s, t, st.loc.lat, st.loc.lon, sun, E, O); if (x && (sel || (x.enu[2] > 0 && (s.top || x.lit)))) out.push({ id: s.id, name: s.name, top: s.top, lit: x.lit, enu: A.refract(x.enu) });
  }
  return out;
}
function satTrack(s, t) {
  if (trackC?.s === s && Math.abs(trackC.t - t) < 1e4) return trackC.r; const r = [], t0 = Math.floor(t / 6e4) * 6e4;
  for (let k = -18; k <= 24; k++) { const T = t0 + k * 2e4, x = satState(s, T, st.loc.lat, st.loc.lon); if (x) r.push({ enu: A.refract(x.enu), lit: x.lit, label: T % 12e4 === 0 && x.enu[2] > 0 ? hm(T) : '' }); }
  trackC = { s, t, r }; return r;
}
/** Sichtbare Überflüge der Raumstationen in den nächsten 7 Tagen */
let passC = null;
const satOld = s => Math.abs(Date.now() - s.epoch) > 14 * 864e5, OLD = 'Die Bahndaten sind zu alt für Überflugzeiten. Mit Internet holt die App neue.';
function stationPasses(s) {
  if (satOld(s)) return [];
  const t0 = Math.floor(Date.now() / 6e5) * 6e5, k = `${t0}|${st.loc.lat}|${st.loc.lon}|${sats.at}`; if (passC?.k !== k) passC = { k, m: new Map() };
  if (!passC.m.has(s.id)) passC.m.set(s.id, passes(s, t0, 7, st.loc.lat, st.loc.lon).filter(p => p.to > Date.now())); return passC.m.get(s.id);
}
const passRow = (s, p) => `<li><button class="item" data-pass='${esc(JSON.stringify({ o: { type: 'sat', id: s.id }, t: p.top }))}'><span class="g"><b>${esc(s.name)}</b><span class="sm dim">${A.direction(p.azFrom)} nach ${A.direction(p.azTo)}${p.shadow ? ', verschwindet im Erdschatten' : ''}</span></span><span class="r"><span class="good">${dm(p.from)}, ${hm(p.from)}</span><br>${Math.max(1, Math.round((p.to - p.from) / 6e4))} min, bis ${Math.round(p.alt)}° hoch</span></button></li>`;
const satAge = () => { const d = (Date.now() - sats.at) / 864e5; return d > 5 ? ` Die Bahndaten sind ${Math.round(d)} Tage alt; mit Internet holt die App neue.` : ''; };
const goodRow = x => Array.isArray(x) && typeof x[0] === 'string' && Number.isInteger(x[1]) && x[1] > 0 && x.length === 10 && x.slice(2).every(fin);
async function refreshSats() {
  const fresh = (at, h) => { const d = Date.now() - at; return d >= 0 && d < h * 36e5; }; // Zeitpunkte aus der Zukunft (verstellte Uhr) zählen nicht
  if (fresh(sats.at, 12) || navigator.onLine === false || fresh(store.get('bahnenVersuch', 0), 2)) return; store.set('bahnenVersuch', Date.now());
  try { const r = await fetch('https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=json', { credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) return; const rows = compact(await r.json()).filter(goodRow).slice(0, 1000); if (rows.length < 20) return; const at = Date.now(); setSats(rows, at); store.set('bahnen', { at, rows }); if (st.sel && !info(st.sel)) setSel(null); dirty = true; if (st.tab !== 'sky') render(); } catch { /* offline: alte Bahnen weiter nutzen */ }
}
function cardBox() { const c = $('#card'); return c.hidden ? null : { l: c.offsetLeft, t: c.offsetTop, r: c.offsetLeft + c.offsetWidth }; }
function chip() {
  const c = $('#timeChip'), l = st.loc.name, x = st.sim ? `${dm(st.sim)} ${hm(st.sim)}` : `${hm(Date.now())} · ${l}`;
  if (c.textContent !== x) c.textContent = x; c.classList.toggle('sim', !!st.sim);
}
function setSim(t) {
  st.sim = t === null || Math.abs(t - Date.now()) < 6e4 ? null : t; dirty = true; bodies = null;
  const d = new Date(now()); $('#timeInput').value = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  $('#timeRange').value = Math.max(-720, Math.min(720, Math.round((now() - Date.now()) / 6e4))); chip();
}
function renderCard() {
  alignT = 0;
  if (st.sel) $('#aimTag').hidden = true;
  const c = $('#card'), f = st.sel && info(st.sel); c.hidden = !f; if (!f) return;
  c.innerHTML = `<button class="x" aria-label="Auswahl schließen" data-a="unsel">✕</button><h3>${esc(f.title)}</h3><div class="sm dim">${esc(f.sub)}</div><div class="sm" id="cNow"></div><p class="go" id="cGo"></p>
  <div class="row"><button class="btn small grow" data-a="detail">Wann &amp; Details</button><button class="btn small grow" data-a="aim" id="cAim">Zentrieren</button><button class="btn small grow" data-a="align" id="cAlign" hidden>Kompass ausrichten</button></div>`;
  liveCard();
}
let nowC = { k: '', t: '' };
function liveCard() {
  if (!st.sel || $('#card').hidden || !$('#cGo')) return;
  const k = JSON.stringify(st.sel) + Math.floor(now() / 15e3) + st.loc.lat + st.loc.lon; if (nowC.k !== k) nowC = { k, t: nowLine(st.sel) };
  if ($('#cNow').textContent !== nowC.t) $('#cNow').textContent = nowC.t;
  $('#cAim').hidden = st.follow; $('#cAlign').hidden = !(st.follow && st.sim === null && canAlign(st.sel)); let t = '';
  if (st.follow) {
    const e = enuOf(st.sel), g = Sky.guide(e), r = n => Math.round(Math.abs(n));
    if (g.d < Math.min(4, 40 * Sky.effFov() / Math.max(Sky.size().W, Sky.size().H))) t = e[2] < 0 ? 'Genau hier, aber hinter dem Horizont' : 'Genau in der Bildmitte';
    else if (view.u[2] < 0 && view.f[2] > .5) t = 'Kippe das Handy wieder etwas nach vorn';
    else { const p = []; if (Math.abs(g.dAz) >= 2 && Math.abs(A.altAz(e).alt) < 85) p.push(`${r(g.dAz)}° nach ${g.dAz > 0 ? 'rechts' : 'links'}`); if (Math.abs(g.dAlt) >= 2) p.push(`${r(g.dAlt)}° ${g.dAlt > 0 ? 'höher' : 'tiefer'}`); t = p.join(', ') || 'Fast da'; }
  }
  if ($('#cGo').textContent !== t) $('#cGo').textContent = t;
}
/** Zum Ausrichten taugt nur, was man sicher erkennt und was nicht fast senkrecht steht */
function canAlign(o) {
  if (['con', 'dso', 'sat', 'deep'].includes(o.type)) return false;
  if (sunUp() && (o.type !== 'moon' || A.sepDeg(enuOf(o), realSun()) < 40)) return false; // tagsüber niemanden Richtung Sonne suchen lassen
  const a = A.altAz(enuOf(o)).alt; return (info(o).mag ?? 9) < 2.5 && a > 3 && a < 70; }
function align() {
  if (!st.sel || !canAlign(st.sel)) return;
  if (Date.now() - alignT > 60000) { alignT = Date.now(); $('#cAlign').textContent = 'Jetzt im Kreis'; toast(`Halte den Kreis in der Bildmitte genau auf ${info(st.sel).title} am echten Himmel. Dann „Jetzt im Kreis“ tippen.`, 7000); return; }
  alignT = 0; $('#cAlign').textContent = 'Kompass ausrichten';
  const a = A.altAz(enuOf(st.sel)), b = A.altAz(view.f); lockAlign(A.norm180(a.az - b.az), a.alt - b.alt); dirty = true; toast('Ausgerichtet. Gilt, bis du die App verlässt.');
}
/** Sonnenschutz: zählt immer die echte Uhrzeit, auch wenn eine andere eingestellt ist */
let sunC = { t: 0 };
function realSun() {
  const t = Date.now(), k = st.loc.lat + '|' + st.loc.lon; if (sunC.k !== k || Math.abs(t - sunC.t) > 5000) sunC = { k, t, e: A.refract(A.mul(A.enuMatrix(t, st.loc.lat, st.loc.lon), A.sunDate(t).v)) };
  return sunC.e;
}
const sunUp = () => realSun()[2] > -.015;
function sunNear() {
  if (!sunUp()) return false; const s = realSun(); if (st.follow && (A.sepDeg(view.f, s) < 25 || A.sepDeg(turn(view.f, -sens.cal), s) < 25 + Math.abs(sens.calAlt))) return true; // auch ohne Handkorrektur prüfen
  if (!st.sel || st.sim !== null) return false; if (!info(st.sel)) return false; const e = enuOf(st.sel); return e[2] > 0 && A.sepDeg(e, s) < 25;
}
function hints() {
  const h = $('#hint'); let t = '';
  const far = st.follow && Math.abs(A.norm180(st.loc.lon + new Date().getTimezoneOffset() / 4)) > 45, day = st.follow && sunUp() ? 'Es ist Tag: Fernglas und Teleskop erst nach Sonnenuntergang benutzen, nie zur Sonne richten.' : '';
  if (sunNear()) t = '<b>Achtung, Sonne in der Nähe.</b> Nie hineinschauen, schon gar nicht mit Fernglas oder Teleskop. Das kann sofort die Augen schädigen.';
  else if (!$('#timePanel').hidden) t = '';
  else if (far) t = 'Der Standort passt nicht zur Zeitzone deines Handys. Stell ihn ein, sonst stimmen Himmel und Sonnenwarnung nicht. <button data-a="loc">Standort</button>';
  else if (st.follow && !sens.north && sens.accuracy < 0 && sens.accuracy !== null) t = 'Der Kompass liefert keine Richtung. Prüfe in den iPhone-Einstellungen: Datenschutz, Ortungsdienste, Systemdienste, Kompasskalibrierung.';
  else if (st.follow && !sens.north) t = 'Halte das Handy kurz flach wie einen Kompass, dann wieder hoch zum Himmel.';
  else if (st.follow && !sens.locked && sens.accuracy > 25) t = `Kompass ungenau (±${Math.round(sens.accuracy)}°). Bewege das Handy in einer Acht, weg von Metall.`;
  else if (st.follow && st.sim !== null) t = `Du siehst den Himmel von ${dm(st.sim)}, ${hm(st.sim)}, nicht von jetzt. <button data-a="unsim">Zurück zu jetzt</button>`;
  else if (sens.locked && st.follow) t = `Von Hand ausgerichtet <button data-a="uncal">Zurücksetzen</button>`;
  if (day && !t.startsWith('<b>') && $('#timePanel').hidden) t += (t ? '<br>' : '') + day;
  if (h.dataset.t !== t) { h.dataset.t = t; h.innerHTML = t; h.hidden = !t; placeToast(); }
}
async function follow(on) {
  if (on) {
    const r = await startSensors();
    if (r !== 'ok') { toast(r === 'abgelehnt' ? 'Bewegungssensor nicht erlaubt. App schließen, neu öffnen und „Erlauben“ tippen.' : 'Kein Bewegungssensor gefunden. Du kannst den Himmel mit dem Finger ziehen.', 5000); on = false; }
    else setDecl();
  }
  st.follow = on; wake(); $('#gyroBtn').setAttribute('aria-pressed', on); $('#start').hidden = on || !touch; dirty = true; if (!on) $('#aimTag').hidden = true;
  if (!on) { const a = A.altAz(view.f); Sky.lookAt(a.alt, a.az); }
  return on;
}
let camWant = false;
async function camera(on) {
  camWant = on; const v = $('#video');
  if (on) {
    if (!navigator.mediaDevices?.getUserMedia) { toast('Kamera geht nur über eine sichere Adresse (https).', 5000); camWant = false; return; }
    const f = st.follow || follow(true); // Sensorfreigabe braucht den Fingertipp, daher vor der Kamera anstoßen
    if (!await f) { camWant = false; return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (!camWant || st.tab !== 'sky' || document.hidden) { s.getTracks().forEach(t => t.stop()); if (!view.camera) camWant = false; return; }
      stopStream(); st.stream = s; v.srcObject = s; view.zoom = 1; v.style.transform = ''; 
      // Erst sichtbar machen, dann abspielen: Safari kann ein verstecktes Video hängen lassen, dann bliebe die Karte stehen
      s.getVideoTracks()[0].onended = () => { if (st.stream === s) { camera(false); toast('Die Kamera wurde beendet. Tippe auf „Kamera“, um sie wieder zu starten.', 5000); } };
      v.play().catch(e => { if (st.stream === s && e.name !== 'AbortError') toast('Das Kamerabild startet nicht. Tippe noch einmal auf „Kamera“.', 5000); });
    } catch (e) { camera(false); toast(e.name === 'NotAllowedError' ? 'Kamera nicht erlaubt. In den iPhone-Einstellungen freigeben.' : 'Kamera lässt sich nicht öffnen.', 5000); return; }
  } else stopStream();
  view.video = v; view.camera = on; view.camFov = camFov(); $('#sky').classList.toggle('cam', on); $('#camBtn').setAttribute('aria-pressed', on); dirty = true;
  if (on && sens.north && st.sim === null && !sunUp() && !store.get('kameraTipp', 0)) { store.set('kameraTipp', 1); toast('Passt es nicht genau? Schieb die Sternkarte mit dem Finger zurecht, z. B. auf den Mond.', 6000); }
}
function stopStream() { st.stream?.getTracks().forEach(t => t.stop()); st.stream = null; $('#video').srcObject = null; }
let lock = null;
async function wake() { // Bildschirm nur wach halten, solange man den Himmel mit dem Handy absucht
  const want = () => st.follow && st.tab === 'sky' && !document.hidden;
  if (!want()) { lock?.release().catch(() => {}); lock = null; return; }
  if (lock && !lock.released) return;
  try { const l = await navigator.wakeLock?.request('screen'); if (want() && (!lock || lock.released)) lock = l; else l?.release(); } catch { lock = null; }
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); stopStream(); resetAlign(true); return; } // iOS vergibt danach einen neuen Nullpunkt
  if (newVersion && !st.follow && !$('#sheet').open) { location.reload(); return; }
  if (st.sim !== null && Date.now() - hiddenAt > 18e5) { setSim(null); toast('Zeit wieder auf jetzt gestellt'); }
  syncStars(); refreshSats(); swReg?.update().catch(() => {}); dirty = true; wake(); if (view.camera && st.tab === 'sky') camera(true); if (st.tab !== 'sky') render(); });
/** In einem anderen Tab gespeicherte Sterne übernehmen, statt sie zu überschreiben */
function syncStars() { const n = loadStars(); if (JSON.stringify(n) === JSON.stringify(st.stars)) return; st.stars = n; if (cat.n) n.forEach(prep); if (st.sel && !info(st.sel)) setSel(null); dirty = true; if (cat.n) render(); }
addEventListener('storage', e => { if (e.key === 'sterne') syncStars(); });
let swReg = null, newVersion = false;
function registerSW() {
  const sw = navigator.serviceWorker; if (!sw) return; const had = !!sw.controller;
  sw.register('sw.js').then(r => { swReg = r; }).catch(() => {}); sw.addEventListener('controllerchange', () => { newVersion = had; });
}

// Gesten
function gestures() {
  const c = $('#canvas'), pts = new Map(); let moved = 0, pinch = 0, down = 0, multi = false;
  const pan = (dx, dy) => {
    const a = A.altAz(view.f), k = Sky.effFov() / Math.max(Sky.size().W, Sky.size().H), kx = k / Math.max(.15, Math.cos(a.alt * A.D2R));
    if (view.camera) { // auch bei schräg gehaltenem Handy entlang des Horizonts verschieben
      const f = view.f, u = view.u, x = f[0] * u[1] - f[1] * u[0], n = Math.hypot(x, u[2]) || 1, c = u[2] / n, s = x / n; lockAlign(-(dx * c + dy * s) * kx, (dy * c - dx * s) * k, false); return;
    }
    if (st.follow) follow(false);
    Sky.lookAt(a.alt + dy * k, a.az - dx * kx);
  };
  const zoom = f => {
    if (view.camera) { view.zoom = Math.max(1, Math.min(6, view.zoom * f)); $('#video').style.transform = `scale(${view.zoom})`; } else view.fov = Math.max(1.5, Math.min(130, view.fov / f));
  };
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) { moved = 0; multi = false; down = Date.now(); } else { moved = 99; multi = true; pinch = dist(); } $('#timePanel').hidden = true; });
  c.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (pts.size === 1) { if (multi) return; moved += Math.hypot(dx, dy); if (moved < 10) return; p.x = e.clientX; p.y = e.clientY; pan(dx, dy); }
    else if (pts.size === 2) { p.x = e.clientX; p.y = e.clientY; const d = dist(); if (pinch) zoom(d / pinch); pinch = d; }
    dirty = true;
  });
  const up = e => { if (!pts.delete(e.pointerId)) return; if (e.type === 'pointerup' && moved < 10 && Date.now() - down < 600) { const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, o = Sky.pick(x, y) || (!st.sel && Sky.layers.art && Sky.effFov() > 12 ? { type: 'con', id: conAt(Sky.skyAt(x, y)).id } : null); setSel(o); } };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0015)); dirty = true; }, { passive: false });
  document.addEventListener('gesturestart', e => e.preventDefault());
}

// ---------- Standort ----------
function setDecl() { sens.decl = A.declination(st.loc.lat, st.loc.lon, Date.now(), cat.wmm); }
let locN = 0;
function setLoc(l) { locN++; st.loc = l = { ...l, lat: r2(l.lat), lon: r2(l.lon) }; store.set('ort', l); setDecl(); bodies = null; nightC = null; dirty = true; chip(); render(); }
function locate(quiet) {
  if (!navigator.geolocation) { if (!quiet) toast('Standort nicht verfügbar. Wähle eine Stadt.'); return Promise.resolve(false); }
  const n = locN; // wählt man inzwischen selbst einen Ort, gilt der
  return new Promise(r => navigator.geolocation.getCurrentPosition(p => { if (n !== locN) return r(false); setLoc({ lat: p.coords.latitude, lon: p.coords.longitude, name: 'Mein Standort' }); r(true); },
    () => { if (n === locN) toast(`Standort nicht freigegeben. Ich rechne mit ${st.loc.name}.`, 4000); r(false); }, { timeout: 15000, maximumAge: 6e5 }));
}

// ---------- Seiten ----------
function go(t) { st.tab = t; placeToast(); document.body.dataset.tab = t; wake(); if (view.camera) { if (t !== 'sky') stopStream(); else if (!st.stream) camera(true); } document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x.id === t)); document.querySelectorAll('#nav button').forEach(b => { b.classList.toggle('on', b.dataset.tab === t); b.setAttribute('aria-current', b.dataset.tab === t ? 'page' : 'false'); }); if (t === 'sky') { Sky.resize(); dirty = true; } else render(); }
const item = (o, title, sub, right = '') => `<li><button class="item" data-o='${esc(JSON.stringify(o))}'><span class="g"><b>${esc(title)}</b><span class="sm dim">${sub}</span></span><span class="r">${right}</span></button></li>`;
const best = p => p.ok ? `<span class="good">${hm(p.t)} Uhr</span><br>${Math.round(p.alt)}° ${A.direction(p.az)}` : `<span class="dim">${{ hell: 'zu hell', nie: 'nie sichtbar', tag: 'nur am Tag', vorbei: 'vorbei', tief: `nur ${Math.round(p.alt)}° hoch` }[p.reason]}</span>`;
const locLine = () => `<button class="btn small" data-a="loc">Standort: ${esc(st.loc.name)} · ändern</button>${tzNote()}`;
// Uhrzeiten sind Handyzeit; bei fernen Orten ausdrücklich dazusagen
const tzNote = () => Math.abs(A.norm180(st.loc.lon + new Date(now()).getTimezoneOffset() / 4)) > 45 ? `<p class="sm dim" style="margin-top:8px">Alle Uhrzeiten sind die Zeit auf deinem Handy, nicht die Ortszeit dort.</p>` : '';
const simLine = () => st.sim ? `<p><button class="btn small gold" data-a="unsim">Zeit verschoben: ${dm(st.sim)} ${hm(st.sim)} · Zurück zu jetzt</button></p>` : '';
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), touch = matchMedia('(pointer: coarse)').matches;
function render() { ({ mine: rMine, today: rToday, cons: rCons })[st.tab]?.(); }
function rMine() {
  $('#mine').innerHTML = `<h1>Meine Sterne</h1>${simLine()}
  <p class="dim">So siehst du sie heute Nacht von hier aus:</p>${locLine()}
  ${ios && !standalone ? `<div class="banner">Lege die App zuerst auf den Home-Bildschirm: Teilen-Symbol, dann „Zum Home-Bildschirm“. Sterne, die du hier in Safari speicherst, erscheinen dort nicht, und Safari kann sie nach einigen Tagen ohne Nutzung löschen.</div>` : ''}
  <ul class="list">${st.stars.map(s => { const o = { type: 'own', id: s.id }; return item(o, s.name, esc(info(o).sub), best(plan(o))); }).join('')}</ul>
  <p style="margin-top:20px"><button class="btn primary wide" data-a="add">Stern hinzufügen</button></p>`;
}
function rToday() {
  const n = night(), t = now(), m = A.moonDate(n.darkFrom ? (n.darkFrom + n.darkTo) / 2 : t), rows = l => `<ul class="list">${l.join('')}</ul>`;
  const lv = { '-18': 'Richtig dunkel', '-12': 'Fast dunkel', '-6': 'Nur dämmrig' }[n.level];
  const pl = A.PLANETS.map(name => ({ type: 'planet', name })), cs = cat.cons.filter(c => c.rank < 3).map(c => ({ o: { type: 'con', id: c.id }, c })).map(x => ({ ...x, p: plan(x.o) })).filter(x => x.p.ok && x.p.alt > 30).map(x => ({ ...x, now: mon(x.c.v).best[new Date(t).getMonth()] })).sort((a, b) => a.c.rank - b.c.rank || b.now - a.now || b.p.alt - a.p.alt).slice(0, 10);
  $('#today').innerHTML = `<h1>${st.sim ? 'Nacht vom ' + dm(n.t[0]) : 'Heute Nacht'}</h1>${simLine()}
  <p class="big">${n.level === null ? 'Heute wird es hier nicht dunkel.' : n.darkFrom && n.darkTo ? `${lv} von ${hm(n.darkFrom)} bis ${hm(n.darkTo)} Uhr.` : `${lv} die ganze Nacht.`} ${m.illum > .6 ? `Der Mond ist zu ${Math.round(m.illum * 100)} % hell und überstrahlt schwache Sterne, solange er am Himmel steht.` : m.illum < .25 ? 'Der Mond stört kaum: gut für schwache Sterne.' : `Mond ${Math.round(m.illum * 100)} % beleuchtet.`}</p>
  <p class="sm dim">${n.sunset ? `Sonnenuntergang ${hm(n.sunset)}${n.sunrise ? `, Aufgang ${hm(n.sunrise)}` : ''}. ` : ''}Ob Wolken da sind, weiß die App nicht. Fernglas und Teleskop nie in die Nähe der Sonne richten: Das kann sofort die Augen schädigen.</p>${locLine()}
  ${st.stars.length ? `<h2>Meine Sterne</h2>${rows(st.stars.map(s => { const o = { type: 'own', id: s.id }; return item(o, s.name, esc(gearOf(info(o))), best(plan(o))); }))}` : ''}
  <h2>Mond und Planeten</h2>${rows([{ type: 'moon' }, ...pl].map(o => { const f = info(o), p = plan(o); return item(o, f.title, o.type === 'moon' ? moonWord(m) : f.mag < 1 ? 'hell, mit bloßem Auge' : 'mit bloßem Auge', o.type === 'moon' ? moonTimes(p) : best(p)); }))}
  <h2>Raumstationen: ${st.sim ? 'Überflüge ab heute' : 'sichtbare Überflüge'}</h2>${(() => { const l = sats.list.filter(s => s.std < 0).flatMap(s => stationPasses(s).map(p => ({ s, p }))).sort((a, b) => a.p.from - b.p.from); return l.length ? rows(l.slice(0, 6).map(x => passRow(x.s, x.p))) + `<p class="sm dim" style="margin-top:8px">Sieht aus wie ein heller Stern, der zügig und ohne Blinken zieht.${satAge()}</p>` : `<p class="dim">${sats.list.some(s => s.std < 0 && !satOld(s)) ? `In den nächsten 7 Tagen ist hier keiner bei dunklem Himmel zu sehen.${satAge()}` : OLD}</p>`; })()}
  <h2>Nebel, Haufen und Galaxien</h2>${(() => { const l = BEST.map(byId).filter(Boolean).map(d => ({ d, o: { type: 'dso', id: d.id } })).map(x => ({ ...x, p: plan(x.o) })).filter(x => x.p.ok && x.p.alt > 30).slice(0, 8); return l.length ? rows(l.map(x => item(x.o, title(x.d), `${x.d.type}. ${dsoGear(x.d)}`, best(x.p)))) : '<p class="dim">Für diese Nacht keine mehr.</p>'; })()}
  <h2>Sternbilder, die heute hoch stehen</h2>${cs.length ? rows(cs.map(x => item(x.o, x.c.de, `Beste Zeit: ${mText(x.c.v)}`, best(x.p)))) : '<p class="dim">Für diese Nacht keine mehr.</p>'}`;
}
const dayOf = t => new Date(t).toDateString(), nextDay = t => dayOf(t) !== dayOf(now()) && new Date(t).getHours() >= 6 ? dayOf(t) === dayOf(now() + 864e5) && !st.sim ? 'morgen ' : dm(t) + ' ' : '';
const moonTimes = () => { const { rise, set, always } = P.moonRiseSet(night()); return [rise && [rise, 'Aufgang'], set && [set, 'Untergang']].filter(Boolean).sort((a, b) => a[0] - b[0]).map(([t, w]) => `${w} ${nextDay(t)}${hm(t)}`).join('<br>') || (always ? 'immer oben' : 'nicht zu sehen'); };
const mon = v => P.months(v, new Date(now()).getFullYear(), st.loc.lat, st.loc.lon), mText = v => P.monthText(mon(v).best);
const gearOf = f => f.mag === null ? 'Helligkeit unbekannt' : P.gear(f.mag).t;
function seasonTip(p) {
  const n = night(); if (p.t < n.darkFrom + 15 * 6e4) return ' Zurzeit schaust du am besten gleich nach Einbruch der Dunkelheit.';
  return p.t > (n.darkFrom + n.darkTo) / 2 && p.t - Date.now() > 36e5 ? ' Zurzeit musst du später in der Nacht schauen.' : '';
}
let conQ = '';
function rCons() {
  const M = new Date(now()).getMonth(), L = cat.cons.map(c => { const m = mon(c.v); return { c, m, g: !m.best.some(Boolean) ? 2 : m.best[M] ? 0 : 1 }; });
  $('#cons').innerHTML = `<h1>Sternbilder</h1><p class="dim">Zu jedem Sternbild steht, in welchen Monaten es abends am höchsten steht.</p>${locLine()}<label for="cq">Suchen</label><input id="cq" type="search" value="${esc(conQ)}" placeholder="z. B. Orion oder Löwe" autocomplete="off"><div id="cl"></div>`;
  const list = () => { const q = fold(conQ.trim()); $('#cl').innerHTML = ['Diesen Monat am besten', 'In anderen Monaten besser', 'Von hier kaum oder nie zu sehen'].map((h, g) => { const r = L.filter(x => x.g === g && (!q || [x.c.de, x.c.la, ALIAS[x.c.id] || ''].some(w => fold(w).includes(q)))).sort((a, b) => a.c.rank - b.c.rank || a.c.de.localeCompare(b.c.de, 'de')); return r.length ? `<h2>${h}</h2><ul class="list">${r.map(x => item({ type: 'con', id: x.c.id }, x.c.de, esc(x.c.la) + (x.c.rank === 1 ? ' · auffällig' : ''), g === 2 ? (x.m.top > 0 ? `höchstens ${Math.round(x.m.top)}° hoch` : 'nie') : P.monthText(x.m.best))).join('')}</ul>` : ''; }).join('') || '<p class="dim" style="margin-top:20px">Kein Sternbild gefunden.</p>'; };
  $('#cq').oninput = e => { conQ = e.target.value; list(); }; list();
}

// ---------- Blätter ----------
function sheet(html) { const d = $('#sheet'); $('#sheetBody').innerHTML = `<button class="x" data-a="close" aria-label="Schließen">✕</button>${html}`; if (!d.open) d.showModal(); $('#sheetBody').focus({ preventScroll: true }); d.scrollTop = 0; }
function closeSheet() { if ($('#sheet').open) $('#sheet').close(); dirty = true; }
function detail(o) {
  const f = info(o); if (!f) return; st.cur = o; if (f.sat) return satDetail(f); const p = plan(o), v = f.v(now()), rd = A.toRaDec(v), i = f.i ?? -1, moving = o.type === 'planet' || o.type === 'moon';
  const m = moving ? null : mon(v), M = new Date(now()).getMonth(), rows = [];
  if (f.con) { rows.push(['Hellster Stern', `${starName(f.con.top).title} (${de(f.con.mag)} mag)`]); }
  else if (f.dso) { const d = f.dso; rows.push(['Art', d.type], ['Womit sehen', dsoGear(d)]); if (d.mag !== null) rows.push(['Helligkeit', `${de(d.mag)} mag (gesamt)`]); if (d.a) rows.push(['Größe am Himmel', `${de(d.a, d.a < 10 ? 1 : 0)}′${d.a >= 20 ? `, etwa ${de(d.a / 31)}-mal so breit wie der Vollmond` : ''}`]); }
  else if (o.type !== 'moon') { rows.push(['Womit sehen', f.mag === null ? 'Unbekannt. Im Katalog steht hier kein Stern, also ist er wohl nur mit Teleskop zu sehen.' : P.gear(f.mag).t]); if (f.mag !== null) rows.push(['Helligkeit', `${de(f.mag)} mag`]); }
  if (i >= 0) { if (cat.ly[i]) rows.push(['Entfernung', `ca. ${Math.round(cat.ly[i]).toLocaleString('de-DE')} Lichtjahre`]); const c = colorWord(i); if (c) rows.push(['Farbe', c]); if (cat.hip[i]) rows.push(['Katalog', `HIP ${cat.hip[i]}${cat.hd[i] ? `, HD ${cat.hd[i]}` : ''}`]); }
  const eq = f.own || f.dso || (o.type === 'deep' ? o : { ra: cat.ra[i], dec: cat.dec[i] });
  if (!f.con && !moving && (f.mag ?? 9) > 4.5) {
    const h = helper(v, i), near = h.deg < 6; rows.push(['Hilfsstern', `${esc(starName(h.i).title)} (${de(cat.mag[h.i] / 100)} mag), ${de(h.deg)}° entfernt. ${near ? 'Beide passen zusammen in ein übliches Fernglasbild (6 bis 7°).' : 'Von dort aus weitersuchen.'}`]);
  }
  if (f.dist) rows.push(['Entfernung', `${de(f.dist * 149.6, 0)} Mio. km`]);
  if (!f.con && !moving) rows.push(['Koordinaten', `${A.fmtRa(eq.ra)}<br>${A.fmtDec(eq.dec)}`]);
  if (!moving) { const L = Math.round(90 - Math.abs(rd.dec)); rows.push(['Zu sehen von', L < 1 ? 'nur einer Erdhalbkugel' : `überall ${rd.dec > 0 ? 'nördlich' : 'südlich'} von ${L}° ${rd.dec > 0 ? 'Süd' : 'Nord'}`]); }
  const n = i >= 0 ? starName(i) : null;
  sheet(`<h1>${esc(f.title)}</h1><p class="dim">${esc(f.sub)}</p>${f.own?.note ? `<p style="white-space:pre-line">${esc(f.own.note)}</p>` : ''}
  ${n?.official ? `<p class="sm dim">Offizieller Name der Internationalen Astronomischen Union${n.latin ? ` (dort: ${esc(n.latin)})` : ''}.</p>` : ''}
  <p class="big">${esc(o.type === 'moon' ? nowLine(o) : p.head)}.</p><p class="dim">${esc(o.type === 'moon' ? '' : p.long)} ${o.type === 'moon' ? '' : esc(nowLine(o)) + '.'}${p.rs.always ? ' Geht hier nie unter.' : ''}</p>${sunUp() ? '<p class="sm dim">Gerade ist es Tag. Fernglas und Teleskop erst nach Sonnenuntergang benutzen, nie in die Nähe der Sonne richten.</p>' : ''}
  <div class="acts"><button class="btn primary" data-a="show">Am Himmel zeigen</button>${p.t && p.alt > 0 && o.type !== 'moon' && Math.abs(p.t - now()) > 6e5 ? `<button class="btn" data-a="showbest" data-t="${p.t}">Ansicht um ${hm(p.t)}</button>` : ''}</div>
  ${m ? `<h2>Beste Monate: ${P.monthText(m.best)}</h2><div class="months" role="img" aria-label="Größte Höhe am Abend je Monat">${m.alt.map((a, k) => `<div class="${m.best[k] ? 'best' : ''} ${k === M ? 'now' : ''}"><i style="height:${Math.max(0, a) / 90 * 88}px"></i>${'JFMAMJJASOND'[k]}</div>`).join('')}</div><p class="sm dim">Balken: größte Höhe abends bis Mitternacht.${m.best.some(Boolean) && !m.best[M] && p.ok ? seasonTip(p) : ''}</p>` : ''}
  <dl>${rows.map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')}</dl>
  ${f.own ? `<div class="acts"><button class="btn" data-a="edit">Bearbeiten</button>${isPinned(f.own) ? '' : '<button class="btn warn" data-a="del">Löschen</button>'}</div>` : ['star', 'deep'].includes(o.type) ? `<div class="acts"><button class="btn" data-a="save">${n?.official ? 'Zu meinen Sternen' : 'Benennen und speichern'}</button></div>` : ''}`);
}
function satDetail(f) {
  const s = f.sat, x = satState(s, now(), st.loc.lat, st.loc.lon), l = stationPasses(s);
  sheet(`<h1>${esc(f.title)}</h1><p class="dim">${esc(f.sub)}</p><p class="big">${esc(nowLine(f.o))}.</p>
  <div class="acts"><button class="btn primary" data-a="show">Am Himmel zeigen</button></div>
  <h2>Sichtbare Überflüge, nächste 7 Tage</h2>${l.length ? `<ul class="list">${l.slice(0, 10).map(p => passRow(s, p)).join('')}</ul>` : `<p class="dim">${satOld(s) ? OLD : 'Keiner bei dunklem Himmel und im Sonnenlicht.'}</p>`}
  <dl>${x ? `<dt>Flughöhe</dt><dd>${Math.round(x.height).toLocaleString('de-DE')} km</dd>` : ''}<dt>Umlauf</dt><dd>${Math.round(1440 / s.n)} Minuten</dd><dt>Katalog</dt><dd>NORAD ${esc(s.id)}</dd></dl>
  <p class="sm dim">Für die nächsten ein bis zwei Tage meist auf Sekunden genau, danach ungenauer. Nach Bahnmanövern können Zeiten deutlich abweichen, bis neue Bahndaten geladen sind.${satAge()}</p>`);
}
function layerSheet() {
  const L = [['guide', `Pfeil zu ${esc(st.stars.find(isPinned)?.name || PINNED.name)}`, 'Zeigt immer die Richtung, auch über dem Kamerabild'], ['art', 'Sternbild-Figuren', 'Tiere und Gestalten, auch über dem Kamerabild'], ['lines', 'Sternbildlinien'], ['names', 'Namen'], ['milky', 'Milchstraße'], ['dso', 'Nebel, Haufen, Galaxien'], ['sats', 'Satelliten', 'ISS, Tiangong und rund 150 helle Satelliten'], ['ground', 'Boden und Horizont']];
  sheet(`<h1>Anzeige</h1>${L.map(([k, t, s]) => `<label class="tog"><span>${t}${s ? `<small>${s}</small>` : ''}</span><input type="checkbox" data-l="${k}"${Sky.layers[k] ? ' checked' : ''}></label>`).join('')}<p class="sm dim" style="margin-top:14px">Zieh mit zwei Fingern auf, um näher heranzugehen: Dann erscheinen bis zu 2,5 Millionen Sterne. Schwache Sterne lädt die App dabei aus dem Internet nach und merkt sie sich.</p>`);
  document.querySelectorAll('[data-l]').forEach(e => { e.onchange = () => { Sky.layers[e.dataset.l] = e.checked; store.set('ebenen', Sky.layers); dirty = true; }; });
}
function form(init = {}) {
  const edit = init.id ? init : null; let cur = init.ra !== undefined ? { ra: init.ra, dec: init.dec } : null, neg = init.dec < 0;
  sheet(`<h1>${edit ? 'Stern bearbeiten' : 'Stern hinzufügen'}</h1>
  <label for="fT">Koordinaten von der Urkunde</label><textarea id="fT" rows="2" maxlength="500" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder='z. B. 18H 36M 56.3S  +38° 47&apos; 1.3"'></textarea>
  <p class="sm dim" style="margin:6px 0 0">Tipp: Feld gedrückt halten, „Automatisch ausfüllen“ oder „Text scannen“ wählen und die Kamera auf die Urkunde halten.</p>
  <div class="six"><span>RA</span>${['H', 'M', 'S'].map((u, i) => `<div class="f"><input id="r${i}" inputmode="decimal" autocomplete="off" aria-label="Rektaszension ${['Stunden', 'Minuten', 'Sekunden'][i]}"><i>${u.toLowerCase()}</i></div>`).join('')}</div>
  <div class="six"><div class="sg"><button id="sg" type="button" aria-label="Vorzeichen der Deklination">+</button></div>${['°', '′', '″'].map((u, i) => `<div class="f"><input id="d${i}" inputmode="decimal" autocomplete="off" aria-label="Deklination ${['Grad', 'Bogenminuten', 'Bogensekunden'][i]}"><i>${u}</i></div>`).join('')}</div>
  <div id="fR"></div>
  <div id="fN" hidden><label for="fName">Name</label><input id="fName" maxlength="60" autocomplete="off" value="${esc(init.name)}"></div>
  <label for="fNote">Notiz (freiwillig)</label><textarea id="fNote" rows="2" maxlength="500">${esc(init.note)}</textarea>
  <div class="acts"><button class="btn primary wide" id="fSave" disabled>Speichern</button></div>`);
  let hit = null, official = null, deep = null;
  const F = ['r0', 'r1', 'r2', 'd0', 'd1', 'd2'].map(i => $('#' + i)), num = e => { const t = e.value.trim().replace(',', '.'); return t === '' ? 0 : /^\d+(\.\d+)?$/.test(t) ? +t : NaN; };
  const fill = c => { const r = A.splitRa(c.ra), d = A.splitDec(c.dec); neg = d.neg; [r.h, r.m, de(r.s), d.d, d.m, de(d.s)].forEach((v, i) => F[i].value = v); sg(); };
  const sg = () => { $('#sg').textContent = neg ? '−' : '+'; };
  const upd = (err, dp) => {
    const R = $('#fR'); hit = official = null; deep = dp || null;
    if (!cur) { R.innerHTML = err ? `<div class="res err">${err}</div>` : ''; $('#fN').hidden = true; $('#fSave').disabled = true; return; }
    hit = deep ? null : nearest(cur.ra, cur.dec);
    if (!dp) { const q = cur, h = hit; nearestDeep(q.ra, q.dec).then(d => { if (cur === q && R.isConnected && d && d.sec + 3 < (h?.sec ?? 99)) upd('', d); }); } // schwächere Sterne aus den Kacheln
    const n = hit && starName(hit.i), c = hit ? cat.cons[cat.con[hit.i]] : conAt(A.vec(cur.ra, cur.dec)), mag = hit && cat.mag[hit.i] / 100;
    if (n?.official) official = n.proper;
    R.innerHTML = `<div class="res"><b>${A.fmtRa(cur.ra)} &nbsp; ${A.fmtDec(cur.dec)}</b><br>${hit ? `Gefunden: ${esc(n.title)}${n.title !== n.desig ? ` (${esc(n.desig)})` : ''} im Sternbild ${c.de}. ${de(mag)} mag: ${P.gear(mag).t.toLowerCase().replace('fernglas', 'Fernglas').replace('teleskop', 'Teleskop').replace('auge', 'Auge').replace('himmel', 'Himmel').replace('stadt', 'Stadt')}.` : deep ? `Gefunden: ein Stern mit ${de(deep.mag)} mag im Sternbild ${c.de}. ${P.gear(deep.mag).t}.` : `Im Sternbild ${c.de}. An dieser Stelle steht kein Stern aus dem Katalog; ich merke mir den Punkt am Himmel. Vergleiche die Zahlen noch einmal mit der Urkunde.`}${official ? `<br><span class="gold">Dieser Stern heißt offiziell ${esc(official)}. Der Name bleibt.</span>` : ''}</div>`;
    $('#fN').hidden = !!official; $('#fName').placeholder = n && !n.official && n.proper ? n.proper : 'z. B. der Name auf der Urkunde'; $('#fSave').disabled = !official && !$('#fName').value.trim();
  };
  const MSG = { leer: '', format: 'Das kann ich noch nicht lesen. Beispiel: 18H 36M 56.3S +38° 47\' 1.3"', dec: 'Es fehlt noch der zweite Teil (Deklination, mit °).', 'ra-range': 'Rektaszension passt nicht: Stunden 0 bis 23, Minuten und Sekunden 0 bis 59.', 'dec-range': 'Deklination passt nicht: höchstens 90°, Minuten und Sekunden 0 bis 59.' };
  $('#fT').oninput = e => { if (!e.target.value.trim()) return fromF(); const r = A.parseCoords(e.target.value); if (r.error) { cur = null; upd(MSG[r.error]); } else { cur = r; fill(r); upd(); } };
  const fromF = () => {
    $('#fT').value = ''; const v = F.map(num); if (F[0].value.trim() === '' || F[3].value.trim() === '') { cur = null; return upd(''); }
    const ok = v[0] < 24 && v[1] < 60 && v[2] < 60, r = !ok ? { error: 'ra-range' } : !(v[4] < 60 && v[5] < 60) ? { error: 'dec-range' } : A.checkCoords((v[0] + v[1] / 60 + v[2] / 3600) * 15, (neg ? -1 : 1) * (v[3] + v[4] / 60 + v[5] / 3600));
    cur = r.error ? null : r; upd(MSG[r.error]);
  };
  F.forEach(e => e.oninput = fromF); $('#sg').onclick = () => { neg = !neg; sg(); fromF(); };
  $('#fName').oninput = () => { $('#fSave').disabled = !cur || (!official && !$('#fName').value.trim()); };
  $('#fSave').onclick = () => {
    const name = official || $('#fName').value.trim(); if (!cur || !name) return;
    if (edit && isPinned(edit) && !isPinned(cur)) { toast(`Die Koordinaten von ${edit.name} sind fest eingebaut. Lege für andere einen neuen Stern an.`, 5000); return; }
    const s = prep({ id: edit?.id || 's' + Date.now().toString(36), name, note: $('#fNote').value.trim(), ra: cur.ra, dec: cur.dec, ...(deep ? { deep: true, mag: deep.mag } : {}) });
    const dup = st.stars.find(x => x.id !== edit?.id && ((official && x.hipIdx() === s.hipIdx()) || A.sepDeg(A.vec(x.ra, x.dec), A.vec(s.ra, s.dec)) < 5 / 3600));
    if (dup) { toast(`Den hast du schon als „${dup.name}“ gespeichert.`); return; }
    const next = withPinned(edit ? st.stars.map(x => x.id === s.id ? s : x) : [...st.stars, s]); next.forEach(x => x.hipIdx || prep(x));
    if (!store.set('sterne', next)) { toast('Speichern hat nicht geklappt. Ist der private Modus an?', 5000); return; }
    st.stars = next; navigator.storage?.persist?.(); render(); if (st.sel) renderCard(); toast(`${name} gespeichert`); detail({ type: 'own', id: s.id });
  };
  if (cur) { fill(cur); upd(); }
}
function locSheet() {
  sheet(`<h1>Standort</h1><p class="dim">Davon hängt ab, wo ein Stern gerade steht. Der Standort bleibt auf deinem Gerät.</p>
  <div class="acts"><button class="btn primary wide" data-a="gps">Meinen Standort verwenden</button></div>
  <label for="lc">Oder Stadt wählen</label><select id="lc"><option value="">Bitte wählen</option>${Object.keys(CITIES).map(c => `<option${c === st.loc.name ? ' selected' : ''}>${c}</option>`).join('')}</select>
  <div class="row"><div><label for="la">Breite (Süd negativ)</label><input id="la" inputmode="text" value="${de(st.loc.lat, 2)}"></div><div><label for="lo">Länge (West negativ)</label><input id="lo" inputmode="text" value="${de(st.loc.lon, 2)}"></div></div>
  <div class="acts"><button class="btn wide" data-a="locset">Werte übernehmen</button></div>
  <h2>Wie genau ist das?</h2><p class="sm dim">Berechnete Positionen: Sterne besser als 0,001°, Mond, Sonne und Planeten besser als 0,01° (gegen JPL und USNO geprüft). Satelliten hängen von frischen Bahndaten ab: Rechne mit einigen Zehntel Grad, nach ein paar Tagen mit mehr. Dicht am Horizont schwankt die Lichtbrechung mit dem Wetter um bis zu 0,1° oder mehr. Ungenau ist der Kompass im Handy: oft 5 bis 10° daneben, bei Metall mehr. Abhilfe: nachts den Mond oder einen hellen Stern antippen und „Kompass ausrichten“. Bist du über 50 km vom gewählten Ort entfernt, stell den Standort um.</p>
  <h2>Kamera-Bildwinkel</h2><p class="sm dim">Nur ändern, wenn Sterne am Bildrand nicht passen, obwohl die Mitte stimmt.</p><input type="range" id="cf" min="50" max="85" step="1" value="${camFov()}" aria-label="Kamera-Bildwinkel"><p class="sm" id="cfv">${camFov()}°</p>
  <h2>Datenschutz</h2><p class="sm dim">Sterne, Notizen, Standort und Kamerabild bleiben auf deinem Gerät. Den Standort speichert die App auf etwa 1 km gerundet. Die App liegt bei GitHub Pages, neue Satellitenbahnen kommen von CelesTrak. Beide sehen dabei technisch deine IP-Adresse, wie jede Website.</p>
  <h2>Quellen</h2><p class="sm dim">Sterne: HYG v4.1 und ATHYG v3.2 mit Tycho-2 und Gaia (CC BY-SA 4.0). Nebel und Galaxien: OpenNGC (CC BY-SA 4.0). Sternbild-Figuren: Johan Meuris, Stellarium (Free Art License). Milchstraße und Mond: NASA/Goddard Scientific Visualization Studio. Satelliten: CelesTrak; die App holt neue Bahndaten direkt von dort, dein Standort wird dabei nicht gesendet. Sternbilder: d3-celestial (BSD). Offizielle Namen: IAU-Katalog, Stand 2022. Missweisung: World Magnetic Model 2025 (NOAA). Mond und Planeten: JPL Horizons. <a href="lizenzen.txt" target="_blank" rel="noopener">Lizenzen</a></p>`);
  $('#lc').onchange = e => { const c = CITIES[e.target.value]; if (c) { setLoc({ lat: c[0], lon: c[1], name: e.target.value }); closeSheet(); } };
  $('#cf').oninput = e => { view.camFov = +e.target.value; store.set('kameraFov', view.camFov); $('#cfv').textContent = view.camFov + '°'; };
}
function searchSheet() {
  sheet(`<h1>Suchen</h1><label for="sq">Stern, Sternbild, Planet, Nebel, ISS oder Katalognummer</label><input id="sq" type="search" autocomplete="off" autofocus placeholder="z. B. Wega, Orion, ISS, M31"><ul class="list" id="sl"></ul>`);
  const run = () => { const q = $('#sq').value.trim().toLowerCase(), m = s => s.toLowerCase().includes(q);
    const own = st.stars.filter(s => !q || m(s.name)).map(s => ({ o: { type: 'own', id: s.id }, l: s.name, s: 'Mein Stern' })), pl = [...A.PLANETS.map(name => ({ o: { type: 'planet', name }, l: name, s: 'Planet' })), { o: { type: 'moon' }, l: 'Mond', s: 'Mond' }].filter(x => !q || m(x.l) || (x.l === 'Venus' && q.length > 3 && ['abendstern', 'morgenstern'].some(m)));
    const qq = q.replace(/\s+/g, ''), ds = q.length < 2 ? [] : dso.map(d => ({ d, r: [d.id, d.alt].some(x => x && x.toLowerCase() === qq) ? 0 : [d.name, d.en].some(x => x && m(x)) ? 1 : 9 })).filter(x => x.r < 9).sort((a, b) => a.r - b.r).slice(0, 12).map(({ d }) => ({ o: { type: 'dso', id: d.id }, l: title(d), s: [d.type, desig(d)].filter(Boolean).join(' · ') }));
    const sa = sats.list.filter(s => q ? m(s.name) || m(s.long) : s.std < 0).slice(0, 8).map(s => ({ o: { type: 'sat', id: s.id }, l: s.name, s: s.long }));
    const r = [...own, ...pl, ...sa, ...search(q), ...ds]; $('#sl').innerHTML = r.map(x => item(x.o, x.l, esc(x.s))).join('').replaceAll('data-o=', 'data-find=') || '<li class="dim" style="padding:16px 0">Nichts gefunden.</li>'; };
  $('#sq').oninput = run; run(); $('#sq').focus();
}
/** Kurze Hinweise unter die Warnung setzen, nie darüber */
function placeToast() { const e = $('#toast'), h = $('#hint'); e.style.top = st.tab === 'sky' && e.parentNode === document.body && !h.hidden ? `${Math.round(h.getBoundingClientRect().bottom + 8)}px` : ''; }
let toastT; function toast(t, ms = 2800) { const e = $('#toast'), host = $('#sheet').open ? $('#sheet') : document.body; if (e.parentNode !== host) host.append(e); e.textContent = t; placeToast(); e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), ms); }

const ACT = {
  align, close: closeSheet, unsim: () => { setSim(null); render(); }, unsel: () => setSel(null), detail: () => detail(st.sel), aim: () => aim(st.sel), uncal: () => resetAlign(), add: () => form(), loc: locSheet,
  show: () => showOnSky(st.cur), showbest: b => showOnSky(st.cur, +b.dataset.t), edit: () => form(ownRec(st.cur.id)), save: () => { if (st.cur.type === 'deep') return form({ ra: st.cur.ra, dec: st.cur.dec }); const i = st.cur.i, n = starName(i); form({ ra: cat.ra[i], dec: cat.dec[i], name: n.official ? '' : n.proper }); },
  del: b => { if (b.dataset.sure) { const s = ownRec(st.cur.id); st.stars = st.stars.filter(x => x !== s); store.set('sterne', st.stars); if (same(st.sel, st.cur)) setSel(null); closeSheet(); render(); toast(`${s.name} gelöscht`); } else { b.dataset.sure = 1; b.textContent = 'Wirklich löschen?'; } },
  gps: async b => { b.disabled = true; b.textContent = 'Suche Standort …'; if (await locate()) { closeSheet(); toast('Standort übernommen'); } else { b.disabled = false; b.textContent = 'Meinen Standort verwenden'; } },
  locset: () => { const f = s => parseFloat($(s).value.replace(',', '.').replace('−', '-')), lat = f('#la'), lon = f('#lo'); if (!(Math.abs(lat) <= 89.9 && Math.abs(lon) <= 180)) return toast('Breite −89 bis 89, Länge −180 bis 180.'); setLoc({ lat, lon, name: `${de(lat)}°, ${de(lon)}°` }); closeSheet(); },
};
function wire() {
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.a) ACT[b.dataset.a]?.(b); else if (b.dataset.tab) go(b.dataset.tab); else if (b.dataset.o) detail(JSON.parse(b.dataset.o)); else if (b.dataset.find) showOnSky(JSON.parse(b.dataset.find)); else if (b.dataset.pass) { const p = JSON.parse(b.dataset.pass); showOnSky(p.o, p.t); }
  });
  $('#sheet').addEventListener('click', e => { if (e.target !== $('#sheet')) return; if ($('#fSave') && [...document.querySelectorAll('#sheet input, #sheet textarea')].some(x => x.value.trim())) return; closeSheet(); }); // Eingetipptes nicht durch einen Tipp daneben verlieren
  $('#start').onclick = () => camera(true); $('#gyroBtn').onclick = () => { if (st.follow) { if (view.camera) camera(false); follow(false); } else follow(true); };
  $('#camBtn').onclick = () => camera(!view.camera); $('#searchBtn').onclick = searchSheet; $('#layBtn').onclick = layerSheet; $('#aimTag').onclick = () => { if (tagO) { setSel(tagO); $('#aimTag').hidden = true; } };
  $('#redBtn').onclick = e => { const r = $('#red'); r.hidden = !r.hidden; document.documentElement.classList.toggle('red', !r.hidden); e.currentTarget.setAttribute('aria-pressed', !r.hidden); };
  $('#timeChip').onclick = () => { $('#timePanel').hidden = !$('#timePanel').hidden; setSim(st.sim); };
  $('#timeRange').oninput = e => { const t = Date.now() + e.target.value * 6e4; st.sim = Math.abs(+e.target.value) < 5 ? null : t; bodies = null; dirty = true; const d = new Date(now()); $('#timeInput').value = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
  $('#timeInput').onchange = e => { const t = new Date(e.target.value).getTime(); if (t) setSim(t); }; $('#timeNow').onclick = () => { setSim(null); $('#timePanel').hidden = true; };
}
(async () => {
  const extra = async (f, kind, use) => { try { const r = await fetch(f); if (r.ok) use(await r[kind]()); } catch (e) { console.warn(f, e); } };
  const more = [extra('data/ephem.bin', 'arrayBuffer', A.setEphem), extra('data/dso.json', 'json', initDso), extra('data/sats.json', 'json', d => { const s = store.get('bahnen', null), ok = s && Array.isArray(s.rows) && s.at > d.at && s.at <= Date.now() + 36e5 && s.rows.filter(goodRow); setSats(ok?.length >= 20 ? ok : d.rows, ok?.length >= 20 ? s.at : d.at); })];
  try { await loadCatalog(); await Promise.all(more); } catch (e) { console.error(e); registerSW(); $('#loading').innerHTML = '<div>Der Sternkatalog konnte nicht geladen werden. Prüfe die Internetverbindung.<br><br><button class="btn">Neu laden</button></div>'; $('#loading button').onclick = () => location.reload(); return; }
  st.stars.forEach(prep); Object.assign(Sky.layers, store.get('ebenen', {})); if (!store.get('figurenStandard', 0)) { Sky.layers.art = true; store.set('figurenStandard', 1); store.set('ebenen', Sky.layers); } /* Figuren sind Standard: einmalig auch bei früher abgeschaltetem Schalter */ const redraw = () => { dirty = true; }; onTile(redraw); initBg($('#bg'), redraw); initArt($('#art'), redraw).catch(e => console.warn('Figuren', e)); Sky.initSky($('#canvas')); for (const w of [window, window.visualViewport]) w?.addEventListener('resize', () => { dirty = true; }); gestures(); wire(); setDecl(); Sky.lookAt(35, 180); $('#start').hidden = !touch; chip(); $('#loading').remove(); document.body.dataset.tab = 'sky'; requestAnimationFrame(frame); setTimeout(registerSW, 500); setTimeout(refreshSats, 1500);
})();
