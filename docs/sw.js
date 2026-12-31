// Offline-Cache. Bei jeder Änderung an den Dateien VERSION erhöhen.
const VERSION = 'sternfinder-10', TILES = 'sf-kacheln-1';
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'js/app.js', 'js/astro.js', 'js/plan.js', 'js/catalog.js', 'js/sensors.js', 'js/sky.js', 'js/bg.js', 'js/art.js', 'js/deep.js', 'js/dso.js', 'js/sat.js',
  'data/stars.bin', 'data/names.json', 'data/constellations.json', 'data/wmm2025.json', 'lizenzen.txt', 'data/ephem.bin', 'data/dso.json', 'data/figures.json', 'data/figures.bin', 'data/sats.json', 'img/milchstrasse.jpg', 'img/mond.png', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
const fill = () => caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' }))));
self.addEventListener('install', e => e.waitUntil(fill().then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => /^(sternfinder|sf-kacheln)-/.test(x) && x !== VERSION && x !== TILES).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Andere Seiten derselben Adresse (github.io) können den Cache löschen: beim Start prüfen und auffüllen
  if (e.request.mode === 'navigate') e.waitUntil(caches.open(VERSION).then(c => c.keys()).then(k => k.length < FILES.length && fill()).catch(() => {}));
  if (e.request.url.includes('/data/deep/')) { // Sternkacheln beim ersten Ansehen merken
    e.respondWith(caches.open(TILES).then(async c => { const m = await c.match(e.request); if (m) return m; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; })); return;
  }
  e.respondWith(caches.open(VERSION).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('./')) || fetch(e.request)));
});
