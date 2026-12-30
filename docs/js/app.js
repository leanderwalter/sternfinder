import * as A from './astro.js';
import * as P from './plan.js';
import { cat, loadCatalog, starName, starVec, nearest, conAt, colorWord, helper, search } from './catalog.js';
import { sens, startSensors, updateView } from './sensors.js';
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
const st = { loc: (l => l && !l.guess ? l : HOME)(store.get('ort', null)), stars: withPinned(store.get('sterne', [])), sim: null, follow: false, sel: null, tab: 'sky', stream: null, M: null };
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
function prep(s) { let m, c; Object.defineProperty(s, 'con', { value: () => c ??= s.hipIdx() >= 0 ? cat.cons[cat.con[s.hipIdx()]] : conAt(ownVec(s)) }); Object.defineProperty(s, 'hipIdx', { value: () => m ??= (nearest(s.ra, s.dec)?.i ?? -1) }); return s; }
/** Einheitliche Sicht auf Stern, eigenen Stern, Sternbild, Planet, Mond */
function info(o) {
  if (o.type === 'own') {
    const s = ownRec(o.id); if (!s) return null; const i = s.hipIdx(), n = i >= 0 ? starName(i) : null;
    return { o, own: s, i, title: s.name, sub: [n && n.title !== s.name ? n.title : 'Mein Stern', `Sternbild ${s.con().de}`].join(' · '), v: () => ownVec(s), mag: i >= 0 ? cat.mag[i] / 100 : null };
  }
  if (o.type === 'star') { const n = starName(o.i); return { o, i: o.i, title: n.title, sub: `${n.title !== n.desig ? n.desig + ' · ' : ''}Sternbild ${cat.cons[cat.con[o.i]].de}`, v: () => starVec(o.i), mag: cat.mag[o.i] / 100 }; }
  if (o.type === 'con') { const c = cat.cons.find(c => c.id === o.id); return { o, con: c, title: c.de, sub: `Sternbild · ${c.la}`, v: () => c.v, mag: c.mag }; }
  if (o.type === 'planet') { const p = A.planet(o.name, now()); return { o, title: o.name, sub: 'Planet', v: t => A.planet(o.name, t).v, mag: p.mag, dist: p.dist }; }
  if (o.type === 'moon') return { o, title: 'Mond', sub: moonWord(A.moonDate(now())), v: t => A.mulT(A.skyMatrix(t, st.loc.lat, st.loc.lon), A.moonENU(t, st.loc.lat, st.loc.lon).enu), mag: -10 };
}
function moonWord(m) {
  const p = Math.round(m.illum * 100);
  return (m.illum < .03 ? 'Neumond' : m.illum > .97 ? 'Vollmond' : m.waxing ? 'zunehmend' : 'abnehmend') + `, ${p} % beleuchtet`;
}
const enuOf = (o, t = now()) => A.mul(A.skyMatrix(t, st.loc.lat, st.loc.lon), info(o).v(t));
const same = (a, b) => a && b && a.type === b.type && a.i === b.i && a.id === b.id && a.name === b.name;

// ---------- Nachtplanung ----------
let nightC = null;
function night() { const t = now(), k = `${Math.floor(t / 3e5)}|${st.loc.lat}|${st.loc.lon}`; if (nightC?.k !== k) nightC = { k, n: P.currentNight(t, st.loc.lat, st.loc.lon) }; return nightC.n; }
function plan(o) {
  const n = night(), f = info(o), mid = n.darkFrom ? (n.darkFrom + n.darkTo) / 2 : n.t[n.t.length >> 1], v = f.v(mid);
  // Nur die echte Uhr schneidet Vergangenes ab, nicht die verschobene
  const r = Date.now(), after = r >= n.t[0] && r <= n.t.at(-1) ? r : 0, planet = o.type === 'planet';
  const b = P.tonight(n, v, planet ? { minAlt: 10, after, sunLimit: -6 } : { after }), rs = o.type === 'moon' ? P.moonRiseSet(n) : P.riseSet(n, v);
  let head, long = '';
  if (b.reason === 'hell') head = 'Heute wird es nicht dunkel genug';
  else if (b.reason === 'nie') head = 'Von deinem Standort aus nie zu sehen';
  else if (b.reason === 'tag') head = 'Steht zurzeit nur bei Tageslicht am Himmel';
  else if (b.reason === 'vorbei') head = 'Für diese Nacht vorbei';
  else if (b.reason === 'tief') { head = `Nur tief am Horizont, höchstens ${Math.round(b.alt)}° hoch`; long = `Am höchsten ${when(b.t)} ${im(b.az)}.`; }
  else { const jetzt = Math.abs(b.t - now()) < 6e5 && st.sim === null; head = `${jetzt ? 'Am besten jetzt' : 'Am besten ' + when(b.t)}, ${Math.round(b.alt)}° hoch ${im(b.az)}`; long = `Gut zu sehen ${b.windows.map(w => w.from - Date.now() < 6e5 && st.sim === null ? `jetzt bis ${hm(w.to)}` : `von ${hm(w.from)} bis ${hm(w.to)}`).join(' und wieder ')} Uhr.`; }
  if (b.moon?.up && b.moon.illum > .5 && (f.mag ?? 9) > 2.5 && o.type !== 'moon') long += ` Der Mond (${Math.round(b.moon.illum * 100)} %) hellt den Himmel dann auf.`;
  return { ...b, rs, head, long };
}
function nowLine(o) {
  const a = A.altAz(enuOf(o)), t = st.sim ? 'Zu dieser Zeit' : 'Jetzt';
  if (a.alt > 0) return `${t} ${Math.round(a.alt)}° hoch ${im(a.az)}` + (o.type !== 'moon' && A.mul(A.enuMatrix(now(), st.loc.lat, st.loc.lon), A.sunDate(now()).v)[2] > -.1 ? ', aber es ist zu hell' : '');
  const rs = plan(o).rs; if (rs.never) return 'Bleibt hier immer unter dem Horizont';
  return `${t} unter dem Horizont` + (rs.rise && rs.rise > now() ? `, geht ${when(rs.rise)} auf` : '');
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
function showOnSky(o, t) { closeSheet(); if (t !== undefined) setSim(t); go('sky'); setSel(o); aim(o); if (t !== undefined && st.follow && Math.abs(t - Date.now()) > 6e5) toast(`Himmel um ${hm(t)} Uhr`); }
function frame(ts) {
  requestAnimationFrame(frame);
  if (st.tab !== 'sky' || document.hidden || $('#sheet').open) return;
  if (st.follow && updateView()) { view.f = sens.f; view.u = sens.u; dirty = true; }
  if (!dirty && ts - lastDraw < (st.sel ? 33 : 1000)) return;
  dirty = false; lastDraw = ts;
  const t = now(), { lat, lon } = st.loc, M = st.M = A.skyMatrix(t, lat, lon);
  if (!bodies || Math.abs(bodies.t - t) > 2e4 || bodies.l !== st.loc) bodies = { t, l: st.loc, sun: A.mulT(A.precession(t), A.sunDate(t).v), pl: A.PLANETS.map(name => ({ name, ...A.planet(name, t) })) };
  const sun = A.mul(M, bodies.sun), sel = st.sel && info(st.sel);
  Sky.draw({ M, time: ts, sun, sunAlt: Math.asin(sun[2]) * A.R2D, moon: A.moonENU(t, lat, lon), cross: st.follow,
    planets: bodies.pl.map(p => ({ name: p.name, mag: p.mag, enu: A.mul(M, p.v) })), own: st.stars.map(s => ({ id: s.id, name: s.name, i: s.hipIdx(), v: ownVec(s) })),
    card: cardBox(), target: sel ? { enu: A.mul(M, sel.v(t)), con: sel.con?.id, id: sel.own?.id } : null });
  if (ts - cardT > 200) { cardT = ts; liveCard(); hints(); chip(); }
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
    if (g.d < 4) t = e[2] < 0 ? 'Genau hier, aber hinter dem Horizont' : 'Genau in der Bildmitte';
    else { const p = []; if (Math.abs(g.dAz) >= 2 && Math.abs(A.altAz(e).alt) < 85) p.push(`${r(g.dAz)}° nach ${g.dAz > 0 ? 'rechts' : 'links'}`); if (Math.abs(g.dAlt) >= 2) p.push(`${r(g.dAlt)}° ${g.dAlt > 0 ? 'höher' : 'tiefer'}`); t = p.join(', ') || 'Fast da'; }
  }
  if ($('#cGo').textContent !== t) $('#cGo').textContent = t;
}
/** Zum Ausrichten taugt nur, was man sicher erkennt und was nicht fast senkrecht steht */
function canAlign(o) { const a = A.altAz(enuOf(o)).alt; return o.type !== 'con' && (info(o).mag ?? 9) < 2.5 && a > 3 && a < 70; }
function align() {
  if (Date.now() - alignT > 60000) { alignT = Date.now(); $('#cAlign').textContent = 'Jetzt im Kreis'; toast(`Halte den Kreis in der Bildmitte genau auf ${info(st.sel).title} am echten Himmel. Dann „Jetzt im Kreis“ tippen.`, 7000); return; }
  alignT = 0; $('#cAlign').textContent = 'Kompass ausrichten';
  sens.cal = A.norm180(sens.cal + A.altAz(enuOf(st.sel)).az - A.altAz(view.f).az); dirty = true; toast('Ausgerichtet. Gilt, bis du die App verlässt.');
}
function hints() {
  const h = $('#hint'); let t = '';
  if (!$('#timePanel').hidden) t = '';
  else if (st.follow && !sens.north && sens.accuracy < 0 && sens.accuracy !== null) t = 'Der Kompass liefert keine Richtung. Prüfe in den iPhone-Einstellungen: Datenschutz, Ortungsdienste, Systemdienste, Kompasskalibrierung.';
  else if (st.follow && !sens.north) t = 'Halte das Handy kurz flach wie einen Kompass, dann wieder hoch zum Himmel.';
  else if (st.follow && sens.accuracy > 25) t = `Kompass ungenau (±${Math.round(sens.accuracy)}°). Bewege das Handy in einer Acht, weg von Metall.`;
  else if (sens.cal && st.follow) t = `Von Hand ausgerichtet (${sens.cal > 0 ? '+' : '−'}${Math.abs(Math.round(sens.cal))}°) <button data-a="uncal">Zurücksetzen</button>`;
  if (h.dataset.t !== t) { h.dataset.t = t; h.innerHTML = t; h.hidden = !t; }
}
async function follow(on) {
  if (on) {
    const r = await startSensors();
    if (r !== 'ok') { toast(r === 'abgelehnt' ? 'Bewegungssensor nicht erlaubt. App schließen, neu öffnen und „Erlauben“ tippen.' : 'Kein Bewegungssensor gefunden. Du kannst den Himmel mit dem Finger ziehen.', 5000); on = false; }
    else setDecl();
  }
  st.follow = on; wake(); $('#gyroBtn').setAttribute('aria-pressed', on); $('#start').hidden = on || !touch; dirty = true;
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
      if (!camWant || st.tab !== 'sky') { s.getTracks().forEach(t => t.stop()); if (!view.camera) camWant = false; return; }
      stopStream(); st.stream = s; v.srcObject = s; view.zoom = 1; v.style.transform = ''; await v.play().catch(() => {});
    } catch (e) { camera(false); toast(e.name === 'NotAllowedError' ? 'Kamera nicht erlaubt. In den iPhone-Einstellungen freigeben.' : 'Kamera lässt sich nicht öffnen.', 5000); return; }
  } else stopStream();
  view.video = v; view.camera = on; view.camFov = store.get('kameraFov', 65); $('#sky').classList.toggle('cam', on); $('#camBtn').setAttribute('aria-pressed', on); dirty = true;
  if (on && sens.north && !store.get('kameraTipp', 0)) { store.set('kameraTipp', 1); toast('Passt es nicht genau? Schieb die Sternkarte mit dem Finger seitlich zurecht, z. B. auf den Mond.', 6000); }
}
function stopStream() { st.stream?.getTracks().forEach(t => t.stop()); st.stream = null; $('#video').srcObject = null; }
let lock = null;
async function wake() { // Bildschirm nur wach halten, solange man den Himmel mit dem Handy absucht
  const want = () => st.follow && st.tab === 'sky' && !document.hidden;
  if (!want()) { lock?.release().catch(() => {}); lock = null; return; }
  if (lock && !lock.released) return;
  try { const l = await navigator.wakeLock?.request('screen'); if (want()) lock = l; else l?.release(); } catch { lock = null; }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (view.camera) stopStream(); sens.north = false; sens.cal = 0; return; } // iOS vergibt danach einen neuen Nullpunkt
  if (newVersion && !st.follow && !$('#sheet').open) { location.reload(); return; }
  swReg?.update().catch(() => {}); dirty = true; wake(); if (view.camera && st.tab === 'sky') camera(true); if (st.tab !== 'sky') render(); });
let swReg = null, newVersion = false;
function registerSW() {
  const sw = navigator.serviceWorker; if (!sw) return; const had = !!sw.controller;
  sw.register('sw.js').then(r => { swReg = r; }).catch(() => {}); sw.addEventListener('controllerchange', () => { newVersion = had; });
}

// Gesten
function gestures() {
  const c = $('#canvas'), pts = new Map(); let moved = 0, pinch = 0, down = 0;
  const pan = (dx, dy) => {
    const a = A.altAz(view.f), k = Sky.effFov() / Math.max(Sky.size().W, Sky.size().H), kx = k / Math.max(.15, Math.cos(a.alt * A.D2R));
    if (view.camera) { sens.cal = A.norm180(sens.cal - dx * kx); return; }
    if (st.follow) follow(false);
    Sky.lookAt(a.alt + dy * k, a.az - dx * kx);
  };
  const zoom = f => {
    if (view.camera) { view.zoom = Math.max(1, Math.min(6, view.zoom * f)); $('#video').style.transform = `scale(${view.zoom})`; } else view.fov = Math.max(4, Math.min(130, view.fov / f));
  };
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) { moved = 0; down = Date.now(); } else { moved = 99; pinch = dist(); } $('#timePanel').hidden = true; });
  c.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (pts.size === 1) { moved += Math.hypot(dx, dy); if (moved < 10) return; p.x = e.clientX; p.y = e.clientY; pan(dx, dy); }
    else if (pts.size === 2) { p.x = e.clientX; p.y = e.clientY; const d = dist(); if (pinch) zoom(d / pinch); pinch = d; }
    dirty = true;
  });
  const up = e => { if (!pts.delete(e.pointerId)) return; if (e.type === 'pointerup' && moved < 10 && Date.now() - down < 600) { const r = c.getBoundingClientRect(), o = Sky.pick(e.clientX - r.left, e.clientY - r.top); setSel(o); } };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0015)); dirty = true; }, { passive: false });
  document.addEventListener('gesturestart', e => e.preventDefault());
}

// ---------- Standort ----------
function setDecl() { sens.decl = A.declination(st.loc.lat, st.loc.lon, Date.now(), cat.wmm); }
function setLoc(l) { st.loc = l; store.set('ort', l); setDecl(); bodies = null; nightC = null; dirty = true; chip(); render(); }
function locate(quiet) {
  if (!navigator.geolocation) { if (!quiet) toast('Standort nicht verfügbar. Wähle eine Stadt.'); return Promise.resolve(false); }
  return new Promise(r => navigator.geolocation.getCurrentPosition(p => { setLoc({ lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3), name: 'Mein Standort' }); r(true); },
    () => { toast(`Standort nicht freigegeben. Ich rechne mit ${st.loc.name}.`, 4000); r(false); }, { timeout: 15000, maximumAge: 6e5 }));
}

// ---------- Seiten ----------
function go(t) { st.tab = t; document.body.dataset.tab = t; wake(); if (view.camera) { if (t !== 'sky') stopStream(); else if (!st.stream) camera(true); } document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x.id === t)); document.querySelectorAll('#nav button').forEach(b => { b.classList.toggle('on', b.dataset.tab === t); b.setAttribute('aria-current', b.dataset.tab === t ? 'page' : 'false'); }); if (t === 'sky') { Sky.resize(); dirty = true; } else render(); }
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
  ${ios && !standalone ? `<div class="banner">Lege die App zuerst auf den Home-Bildschirm: Teilen-Symbol, dann „Zum Home-Bildschirm“. Sterne, die du hier in Safari speicherst, erscheinen dort nicht.</div>` : ''}
  <ul class="list">${st.stars.map(s => { const o = { type: 'own', id: s.id }; return item(o, s.name, esc(info(o).sub), best(plan(o))); }).join('')}</ul>
  <p style="margin-top:20px"><button class="btn primary wide" data-a="add">Stern hinzufügen</button></p>`;
}
function rToday() {
  const n = night(), t = now(), m = A.moonDate(n.darkFrom ? (n.darkFrom + n.darkTo) / 2 : t), rows = l => `<ul class="list">${l.join('')}</ul>`;
  const lv = { '-18': 'Richtig dunkel', '-12': 'Fast dunkel', '-6': 'Nur dämmrig' }[n.level];
  const pl = A.PLANETS.map(name => ({ type: 'planet', name })), cs = cat.cons.filter(c => c.rank < 3).map(c => ({ o: { type: 'con', id: c.id }, c })).map(x => ({ ...x, p: plan(x.o) })).filter(x => x.p.ok && x.p.alt > 30).sort((a, b) => a.c.rank - b.c.rank || b.p.alt - a.p.alt).slice(0, 10);
  $('#today').innerHTML = `<h1>${st.sim ? 'Nacht vom ' + dm(n.t[0]) : 'Heute Nacht'}</h1>${simLine()}
  <p class="big">${n.level === null ? 'Heute wird es hier nicht dunkel.' : `${lv} von ${hm(n.darkFrom)} bis ${hm(n.darkTo)} Uhr.`} ${m.illum > .6 ? `Der Mond ist zu ${Math.round(m.illum * 100)} % hell und überstrahlt schwache Sterne, solange er am Himmel steht.` : m.illum < .25 ? 'Der Mond stört kaum: gut für schwache Sterne.' : `Mond ${Math.round(m.illum * 100)} % beleuchtet.`}</p>
  <p class="sm dim">${n.sunset ? `Sonnenuntergang ${hm(n.sunset)}, Aufgang ${hm(n.sunrise)}. ` : ''}Ob Wolken da sind, weiß die App nicht.</p>${locLine()}
  ${st.stars.length ? `<h2>Meine Sterne</h2>${rows(st.stars.map(s => { const o = { type: 'own', id: s.id }; return item(o, s.name, esc(gearOf(info(o))), best(plan(o))); }))}` : ''}
  <h2>Mond und Planeten</h2>${rows([{ type: 'moon' }, ...pl].map(o => { const f = info(o), p = plan(o); return item(o, f.title, o.type === 'moon' ? moonWord(m) : f.mag < 1 ? 'hell, mit bloßem Auge' : 'mit bloßem Auge', o.type === 'moon' ? moonTimes(p) : best(p)); }))}
  <h2>Sternbilder, die heute hoch stehen</h2>${cs.length ? rows(cs.map(x => item(x.o, x.c.de, `Beste Zeit: ${mText(x.c.v)}`, best(x.p)))) : '<p class="dim">Für diese Nacht keine mehr.</p>'}`;
}
const moonTimes = () => { const { rise, set, always } = P.moonRiseSet(night()); return [rise && `Aufgang ${hm(rise)}`, set && `Untergang ${hm(set)}`].filter(Boolean).join('<br>') || (always ? 'immer oben' : 'nicht zu sehen'); };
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
  const list = () => { const q = conQ.trim().toLowerCase(); $('#cl').innerHTML = ['Diesen Monat am besten', 'In anderen Monaten besser', 'Von hier kaum oder nie zu sehen'].map((h, g) => { const r = L.filter(x => x.g === g && (!q || x.c.de.toLowerCase().includes(q) || x.c.la.toLowerCase().includes(q))).sort((a, b) => a.c.rank - b.c.rank || a.c.de.localeCompare(b.c.de, 'de')); return r.length ? `<h2>${h}</h2><ul class="list">${r.map(x => item({ type: 'con', id: x.c.id }, x.c.de, esc(x.c.la) + (x.c.rank === 1 ? ' · auffällig' : ''), g === 2 ? (x.m.top > 0 ? `höchstens ${Math.round(x.m.top)}° hoch` : 'nie') : P.monthText(x.m.best))).join('')}</ul>` : ''; }).join('') || '<p class="dim" style="margin-top:20px">Kein Sternbild gefunden.</p>'; };
  $('#cq').oninput = e => { conQ = e.target.value; list(); }; list();
}

// ---------- Blätter ----------
function sheet(html) { const d = $('#sheet'); $('#sheetBody').innerHTML = `<button class="x" data-a="close" aria-label="Schließen">✕</button>${html}`; if (!d.open) d.showModal(); $('#sheetBody').focus({ preventScroll: true }); d.scrollTop = 0; }
function closeSheet() { if ($('#sheet').open) $('#sheet').close(); dirty = true; }
function detail(o) {
  const f = info(o); if (!f) return; st.cur = o; const p = plan(o), v = f.v(now()), rd = A.toRaDec(v), i = f.i ?? -1, moving = o.type === 'planet' || o.type === 'moon';
  const m = moving ? null : mon(v), M = new Date(now()).getMonth(), rows = [];
  if (f.con) { rows.push(['Hellster Stern', `${starName(f.con.top).title} (${de(f.con.mag)} mag)`]); }
  else if (o.type !== 'moon') { rows.push(['Womit sehen', f.mag === null ? 'Unbekannt. Im Katalog steht hier kein Stern, also ist er wohl nur mit Teleskop zu sehen.' : P.gear(f.mag).t]); if (f.mag !== null) rows.push(['Helligkeit', `${de(f.mag)} mag`]); }
  if (i >= 0) { if (cat.ly[i]) rows.push(['Entfernung', `ca. ${Math.round(cat.ly[i]).toLocaleString('de-DE')} Lichtjahre`]); const c = colorWord(i); if (c) rows.push(['Farbe', c]); if (cat.hip[i]) rows.push(['Katalog', `HIP ${cat.hip[i]}${cat.hd[i] ? `, HD ${cat.hd[i]}` : ''}`]); }
  if (!f.con && !moving && (f.mag ?? 9) > 4.5) {
    const h = helper(v, i), near = h.deg < 6; rows.push(['Hilfsstern', `${esc(starName(h.i).title)} (${de(cat.mag[h.i] / 100)} mag), ${de(h.deg)}° entfernt. ${near ? 'Beide passen zusammen in ein übliches Fernglasbild (6 bis 7°).' : 'Von dort aus weitersuchen.'}`]);
  }
  if (f.dist) rows.push(['Entfernung', `${de(f.dist * 149.6, 0)} Mio. km`]);
  if (!f.con && !moving) rows.push(['Koordinaten', `${A.fmtRa(f.own ? f.own.ra : cat.ra[i])}<br>${A.fmtDec(f.own ? f.own.dec : cat.dec[i])}`]);
  if (!moving) { const L = Math.round(90 - Math.abs(rd.dec)); rows.push(['Zu sehen von', L < 1 ? 'nur einer Erdhalbkugel' : `überall ${rd.dec > 0 ? 'nördlich' : 'südlich'} von ${L}° ${rd.dec > 0 ? 'Süd' : 'Nord'}`]); }
  const n = i >= 0 ? starName(i) : null;
  sheet(`<h1>${esc(f.title)}</h1><p class="dim">${esc(f.sub)}</p>${f.own?.note ? `<p style="white-space:pre-line">${esc(f.own.note)}</p>` : ''}
  ${n?.official ? `<p class="sm dim">Offizieller Name der Internationalen Astronomischen Union${n.latin ? ` (dort: ${esc(n.latin)})` : ''}.</p>` : ''}
  <p class="big">${esc(o.type === 'moon' ? nowLine(o) : p.head)}.</p><p class="dim">${esc(o.type === 'moon' ? '' : p.long)} ${o.type === 'moon' ? '' : esc(nowLine(o)) + '.'}${p.rs.always ? ' Geht hier nie unter.' : ''}</p>
  <div class="acts"><button class="btn primary" data-a="show">Am Himmel zeigen</button>${p.t && p.alt > 0 && o.type !== 'moon' && Math.abs(p.t - now()) > 6e5 ? `<button class="btn" data-a="showbest" data-t="${p.t}">So steht er um ${hm(p.t)}</button>`.replace('er um', f.con ? 'es um' : 'er um') : ''}</div>
  ${m ? `<h2>Beste Monate: ${P.monthText(m.best)}</h2><div class="months" role="img" aria-label="Größte Höhe am Abend je Monat">${m.alt.map((a, k) => `<div class="${m.best[k] ? 'best' : ''} ${k === M ? 'now' : ''}"><i style="height:${Math.max(0, a) / 90 * 88}px"></i>${'JFMAMJJASOND'[k]}</div>`).join('')}</div><p class="sm dim">Balken: wie hoch ${f.con ? 'es' : 'er'} abends bis Mitternacht steigt.${m.best.some(Boolean) && !m.best[M] && p.ok ? seasonTip(p) : ''}</p>` : ''}
  <dl>${rows.map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')}</dl>
  ${f.own ? `<div class="acts"><button class="btn" data-a="edit">Bearbeiten</button>${isPinned(f.own) ? '' : '<button class="btn warn" data-a="del">Löschen</button>'}</div>` : o.type === 'star' ? `<div class="acts"><button class="btn" data-a="save">${n.official ? 'Zu meinen Sternen' : 'Benennen und speichern'}</button></div>` : ''}`);
}
function form(init = {}) {
  const edit = init.id ? init : null; let cur = init.ra !== undefined ? { ra: init.ra, dec: init.dec } : null, neg = init.dec < 0;
  sheet(`<h1>${edit ? 'Stern bearbeiten' : 'Stern hinzufügen'}</h1>
  <label for="fT">Koordinaten von der Urkunde</label><textarea id="fT" rows="2" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder='z. B. 18H 36M 56.3S  +38° 47&apos; 1.3"'></textarea>
  <p class="sm dim" style="margin:6px 0 0">Tipp: Feld gedrückt halten, „Automatisch ausfüllen“ oder „Text scannen“ wählen und die Kamera auf die Urkunde halten.</p>
  <div class="six"><span>RA</span>${['H', 'M', 'S'].map((u, i) => `<div class="f"><input id="r${i}" inputmode="decimal" autocomplete="off" aria-label="Rektaszension ${['Stunden', 'Minuten', 'Sekunden'][i]}"><i>${u.toLowerCase()}</i></div>`).join('')}</div>
  <div class="six"><div class="sg"><button id="sg" type="button" aria-label="Vorzeichen der Deklination">+</button></div>${['°', '′', '″'].map((u, i) => `<div class="f"><input id="d${i}" inputmode="decimal" autocomplete="off" aria-label="Deklination ${['Grad', 'Bogenminuten', 'Bogensekunden'][i]}"><i>${u}</i></div>`).join('')}</div>
  <div id="fR"></div>
  <div id="fN" hidden><label for="fName">Name</label><input id="fName" maxlength="60" autocomplete="off" value="${esc(init.name)}"></div>
  <label for="fNote">Notiz (freiwillig)</label><textarea id="fNote" rows="2" maxlength="500">${esc(init.note)}</textarea>
  <div class="acts"><button class="btn primary wide" id="fSave" disabled>Speichern</button></div>`);
  let hit = null, official = null;
  const F = ['r0', 'r1', 'r2', 'd0', 'd1', 'd2'].map(i => $('#' + i)), num = e => { const t = e.value.trim().replace(',', '.'); return t === '' ? 0 : /^\d+(\.\d+)?$/.test(t) ? +t : NaN; };
  const fill = c => { const r = A.splitRa(c.ra), d = A.splitDec(c.dec); neg = d.neg; [r.h, r.m, de(r.s), d.d, d.m, de(d.s)].forEach((v, i) => F[i].value = v); sg(); };
  const sg = () => { $('#sg').textContent = neg ? '−' : '+'; };
  const upd = err => {
    const R = $('#fR'); hit = official = null;
    if (!cur) { R.innerHTML = err ? `<div class="res err">${err}</div>` : ''; $('#fN').hidden = true; $('#fSave').disabled = true; return; }
    hit = nearest(cur.ra, cur.dec); const n = hit && starName(hit.i), c = hit ? cat.cons[cat.con[hit.i]] : conAt(A.vec(cur.ra, cur.dec)), mag = hit && cat.mag[hit.i] / 100;
    if (n?.official) official = n.proper;
    R.innerHTML = `<div class="res"><b>${A.fmtRa(cur.ra)} &nbsp; ${A.fmtDec(cur.dec)}</b><br>${hit ? `Gefunden: ${esc(n.title)}${n.title !== n.desig ? ` (${esc(n.desig)})` : ''} im Sternbild ${c.de}. ${de(mag)} mag: ${P.gear(mag).t.toLowerCase().replace('fernglas', 'Fernglas').replace('teleskop', 'Teleskop').replace('auge', 'Auge').replace('himmel', 'Himmel').replace('stadt', 'Stadt')}.` : `Im Sternbild ${c.de}. An dieser Stelle steht kein Stern aus dem Katalog; ich merke mir den Punkt am Himmel.`}${official ? `<br><span class="gold">Dieser Stern heißt offiziell ${esc(official)}. Der Name bleibt.</span>` : ''}</div>`;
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
    const s = prep({ id: edit?.id || 's' + Date.now().toString(36), name, note: $('#fNote').value.trim(), ra: cur.ra, dec: cur.dec });
    const dup = !edit && st.stars.find(x => (official && x.hipIdx() === s.hipIdx()) || A.sepDeg(A.vec(x.ra, x.dec), A.vec(s.ra, s.dec)) < 5 / 3600);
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
  <h2>Wie genau ist das?</h2><p class="sm dim">Die berechneten Positionen stimmen auf wenige Hundertstel Grad, knapp über dem Horizont auf etwa ein halbes Grad. Ungenau ist der Kompass im Handy: oft 5 bis 10° daneben, bei Metall mehr. Abhilfe: Mond oder hellen Stern antippen und „Kompass ausrichten“. Bist du über 50 km vom gewählten Ort entfernt, stell den Standort um.</p>
  <h2>Kamera-Bildwinkel</h2><p class="sm dim">Nur ändern, wenn Sterne am Bildrand nicht passen, obwohl die Mitte stimmt.</p><input type="range" id="cf" min="50" max="85" step="1" value="${store.get('kameraFov', 65)}" aria-label="Kamera-Bildwinkel"><p class="sm" id="cfv">${store.get('kameraFov', 65)}°</p>
  <h2>Quellen</h2><p class="sm dim">Sterne: HYG-Datenbank v4.1 (CC BY-SA 4.0). Sternbilder: d3-celestial (BSD). Offizielle Namen: IAU-Katalog, Stand 2022. Missweisung: World Magnetic Model 2025 (NOAA). Planetenbahnen: JPL. <a href="lizenzen.txt" target="_blank" rel="noopener">Lizenzen</a></p>`);
  $('#lc').onchange = e => { const c = CITIES[e.target.value]; if (c) { setLoc({ lat: c[0], lon: c[1], name: e.target.value }); closeSheet(); } };
  $('#cf').oninput = e => { view.camFov = +e.target.value; store.set('kameraFov', view.camFov); $('#cfv').textContent = view.camFov + '°'; };
}
function searchSheet() {
  sheet(`<h1>Suchen</h1><label for="sq">Stern, Sternbild, Planet oder HIP-Nummer</label><input id="sq" type="search" autocomplete="off" autofocus placeholder="z. B. Wega, Orion, Jupiter"><ul class="list" id="sl"></ul>`);
  const run = () => { const q = $('#sq').value.trim().toLowerCase(), m = s => s.toLowerCase().includes(q);
    const own = st.stars.filter(s => !q || m(s.name)).map(s => ({ o: { type: 'own', id: s.id }, l: s.name, s: 'Mein Stern' })), pl = [...A.PLANETS.map(name => ({ o: { type: 'planet', name }, l: name, s: 'Planet' })), { o: { type: 'moon' }, l: 'Mond', s: 'Mond' }].filter(x => !q || m(x.l));
    const r = [...own, ...pl, ...search(q)]; $('#sl').innerHTML = r.map(x => item(x.o, x.l, esc(x.s))).join('').replaceAll('data-o=', 'data-find=') || '<li class="dim" style="padding:16px 0">Nichts gefunden.</li>'; };
  $('#sq').oninput = run; run(); $('#sq').focus();
}
let toastT; function toast(t, ms = 2800) { const e = $('#toast'), host = $('#sheet').open ? $('#sheet') : document.body; if (e.parentNode !== host) host.append(e); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), ms); }

const ACT = {
  align, close: closeSheet, unsim: () => { setSim(null); render(); }, unsel: () => setSel(null), detail: () => detail(st.sel), aim: () => aim(st.sel), uncal: () => { sens.cal = 0; }, add: () => form(), loc: locSheet,
  show: () => showOnSky(st.cur), showbest: b => showOnSky(st.cur, +b.dataset.t), edit: () => form(ownRec(st.cur.id)), save: () => { const i = st.cur.i, n = starName(i); form({ ra: cat.ra[i], dec: cat.dec[i], name: n.official ? '' : n.proper }); },
  del: b => { if (b.dataset.sure) { const s = ownRec(st.cur.id); st.stars = st.stars.filter(x => x !== s); store.set('sterne', st.stars); if (same(st.sel, st.cur)) setSel(null); closeSheet(); render(); toast(`${s.name} gelöscht`); } else { b.dataset.sure = 1; b.textContent = 'Wirklich löschen?'; } },
  gps: async b => { b.disabled = true; b.textContent = 'Suche Standort …'; if (await locate()) { closeSheet(); toast('Standort übernommen'); } else { b.disabled = false; b.textContent = 'Meinen Standort verwenden'; } },
  locset: () => { const f = s => parseFloat($(s).value.replace(',', '.').replace('−', '-')), lat = f('#la'), lon = f('#lo'); if (!(Math.abs(lat) <= 89.9 && Math.abs(lon) <= 180)) return toast('Breite −89 bis 89, Länge −180 bis 180.'); setLoc({ lat, lon, name: `${de(lat)}°, ${de(lon)}°` }); closeSheet(); },
};
function wire() {
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.a) ACT[b.dataset.a]?.(b); else if (b.dataset.tab) go(b.dataset.tab); else if (b.dataset.o) detail(JSON.parse(b.dataset.o)); else if (b.dataset.find) showOnSky(JSON.parse(b.dataset.find));
  });
  $('#sheet').addEventListener('click', e => { if (e.target === $('#sheet')) closeSheet(); });
  $('#start').onclick = () => follow(true); $('#gyroBtn').onclick = () => { if (st.follow) { if (view.camera) camera(false); follow(false); } else follow(true); };
  $('#camBtn').onclick = () => camera(!view.camera); $('#searchBtn').onclick = searchSheet;
  $('#redBtn').onclick = e => { const r = $('#red'); r.hidden = !r.hidden; document.documentElement.classList.toggle('red', !r.hidden); e.currentTarget.setAttribute('aria-pressed', !r.hidden); };
  $('#timeChip').onclick = () => { $('#timePanel').hidden = !$('#timePanel').hidden; setSim(st.sim); };
  $('#timeRange').oninput = e => { const t = Date.now() + e.target.value * 6e4; st.sim = Math.abs(+e.target.value) < 5 ? null : t; bodies = null; dirty = true; const d = new Date(now()); $('#timeInput').value = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
  $('#timeInput').onchange = e => { const t = new Date(e.target.value).getTime(); if (t) setSim(t); }; $('#timeNow').onclick = () => { setSim(null); $('#timePanel').hidden = true; };
}
(async () => {
  try { await loadCatalog(); } catch (e) { console.error(e); registerSW(); $('#loading').innerHTML = '<div>Der Sternkatalog konnte nicht geladen werden. Prüfe die Internetverbindung.<br><br><button class="btn" onclick="location.reload()">Neu laden</button></div>'; return; }
  st.stars.forEach(prep); Sky.initSky($('#canvas')); for (const w of [window, window.visualViewport]) w?.addEventListener('resize', () => { dirty = true; }); gestures(); wire(); setDecl(); Sky.lookAt(35, 180); $('#start').hidden = !touch; chip(); $('#loading').remove(); document.body.dataset.tab = 'sky'; requestAnimationFrame(frame); setTimeout(registerSW, 500);
})();
