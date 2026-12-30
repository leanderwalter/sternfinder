// Offline-Cache. Bei jeder Änderung an den Dateien VERSION erhöhen.
const VERSION = 'sternfinder-3', TILES = 'sf-kacheln-1';
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'js/app.js', 'js/astro.js', 'js/plan.js', 'js/catalog.js', 'js/sensors.js', 'js/sky.js', 'js/bg.js', 'js/deep.js', 'js/dso.js', 'js/sat.js',
  'data/stars.bin', 'data/names.json', 'data/constellations.json', 'data/wmm2025.json', 'lizenzen.txt', 'data/ephem.bin', 'data/dso.json', 'data/sats.json', 'img/milchstrasse.jpg', 'img/mond.png', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('sternfinder-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.url.includes('/data/deep/')) { // Sternkacheln beim ersten Ansehen merken
    e.respondWith(caches.open(TILES).then(async c => { const m = await c.match(e.request); if (m) return m; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; })); return;
  }
  e.respondWith(caches.open(VERSION).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('./')) || fetch(e.request)));
});
