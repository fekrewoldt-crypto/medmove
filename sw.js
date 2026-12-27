// MedMove service worker: shell + assets cached for offline study.
const CACHE = 'medmove-v3';
const ASSETS = [
  './', './index.html', './css/styles.css', './icon.svg', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/icon-maskable-512.png',
  './js/app.js', './js/utils.js', './js/ai.js',
  './js/data/cases.js', './js/data/viva.js',
  './js/sim/dka.js', './js/sim/ana.js', './js/sim/heart.js',
  './js/ui/body.js', './js/ui/pwa.js',
  './js/views/home.js', './js/views/intro.js', './js/views/room.js', './js/views/score.js',
  './js/views/learn.js', './js/views/heart.js', './js/views/progress.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    caches.match(e.request).then((hit) => {
      if (hit) return hit;
      return fetch(e.request).then((res) => {
        if (res.ok && url.origin === self.location.origin) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
