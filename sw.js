// MedMove service worker: shell + assets cached for offline study.
const CACHE = 'medmove-v22';
const ASSETS = [
  './', './index.html', './css/styles.css', './icon.svg', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/icon-maskable-512.png',
  './js/app.js', './js/utils.js', './js/ai.js',
  './assets/fonts/space-grotesk-latin-wght-normal.woff2', './assets/fonts/manrope-latin-wght-normal.woff2',
  './js/core/concepts.js', './js/core/store.js', './js/core/srs.js', './js/core/mastery.js',
  './js/core/recommend.js', './js/core/lab.js', './js/core/viz.js', './js/core/lounge.js', './js/core/diagnostics.js', './js/core/osce.js', './js/core/exams.js', './js/core/cards.js', './js/core/ward.js',
  './js/core/shift.js', './js/core/drill.js', './js/core/dose.js',
  './js/data/cases.js', './js/data/viva.js', './js/data/labs.js', './js/data/lounge-map.js', './js/data/caseLibrary.js',
  './js/data/shift.js', './js/data/drill.js', './js/data/catalog.js',
  './js/sim/dka.js', './js/sim/ana.js', './js/sim/heart.js', './js/sim/respiratory.js', './js/sim/renal.js',
  './js/ui/body.js', './js/ui/pwa.js', './js/ui/jump.js',
  './js/views/home.js', './js/views/intro.js', './js/views/room.js', './js/views/score.js',
  './js/views/learn.js', './js/views/heart.js', './js/views/progress.js',
  './js/views/labs.js', './js/views/labShell.js', './js/views/lounge.js', './js/views/lesson.js', './js/views/diagnostics.js', './js/views/osce.js', './js/views/exams.js', './js/views/plan.js', './js/views/map.js', './js/views/ward.js',
  './js/views/shift.js', './js/views/drill.js', './js/views/dose.js',
  './js/views/cases.js', './js/views/practice.js',
  './content/questions/cardio.json', './content/questions/endocrine.json', './content/questions/heme.json', './content/questions/immune-clinical.json', './content/questions/neuro.json', './content/questions/renal.json', './content/questions/resp.json',
  './content/osce/history.json',
  './content/osce/examination.json',
  './content/osce/communication.json',
  './content/manifest.json', './content/diagnostics/abg.json', './content/diagnostics/ecg.json', './content/diagnostics/cbc.json', './content/diagnostics/electrolytes.json', './content/diagnostics/urinalysis.json',
  './content/lounge/manifest.json',
  './content/lounge/lessons/resp-alveolar-ventilation.json', './content/lounge/lessons/resp-gas-exchange.json',
  './content/lounge/lessons/renal-nephron.json', './content/lounge/lessons/renal-gfr.json',
  './content/lounge/lessons/endo-glucose-homeostasis.json', './content/lounge/lessons/neuro-action-potential.json',
  './content/lounge/lessons/cardiac-output-basics.json',
  './content/lounge/glossary/physiology-terms.json', './content/lounge/pathways/foundations-of-human-physiology.json',
  './assets/diagrams/cardio-cardiac-cycle.svg', './assets/diagrams/cardio-conduction.svg', './assets/diagrams/cardio-frank-starling.svg', './assets/diagrams/cardio-hemodynamics.svg', './assets/diagrams/endo-glucose-feedback.svg', './assets/diagrams/endo-insulin.svg', './assets/diagrams/endo-islets.svg', './assets/diagrams/heme-components.svg', './assets/diagrams/heme-hemostasis.svg', './assets/diagrams/heme-indices.svg', './assets/diagrams/heme-lineage.svg', './assets/diagrams/heme-oxygen.svg', './assets/diagrams/heme-rbc-indices.svg', './assets/diagrams/neuro-action-potential.svg', './assets/diagrams/neuro-propagation.svg', './assets/diagrams/neuro-reflex.svg', './assets/diagrams/neuro-synapse.svg', './assets/diagrams/renal-adh.svg', './assets/diagrams/renal-aldosterone.svg', './assets/diagrams/renal-glomerular.svg', './assets/diagrams/renal-nephron.svg', './assets/diagrams/renal-tubular.svg', './assets/diagrams/resp-alveolar-exchange.svg', './assets/diagrams/resp-oxygen-curve.svg', './assets/diagrams/resp-ventilation.svg', './assets/diagrams/resp-vq.svg'
];

self.addEventListener('install', (e) => {
  // Cache each asset on its own: one transient failure must not leave the app with no offline support.
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(ASSETS.map((url) => c.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('medmove-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function putInCache(request, response) {
  if (response && response.ok) {
    const copy = response.clone();
    caches.open(CACHE).then((c) => c.put(request, copy));
  }
  return response;
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  const sameOrigin = url.origin === self.location.origin;

  // Pages: network first so a deploy is picked up, falling back to the cached shell when offline.
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then((res) => putInCache(e.request, res))
        .catch(() => caches.match(e.request).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // Content JSON: serve the cached copy immediately and refresh it in the background when online.
  if (sameOrigin && /\/content\/.*\.json$/.test(url.pathname)) {
    const refresh = fetch(e.request).then((res) => putInCache(e.request, res)).catch(() => null);
    e.waitUntil(refresh);
    e.respondWith(caches.match(e.request).then((hit) => hit || refresh.then((res) => res || Response.error())));
    return;
  }

  // Static assets: cache first; anything not cached yet is fetched and stored for next time.
  e.respondWith(
    caches.match(e.request).then((hit) => {
      if (hit) return hit;
      return fetch(e.request)
        .then((res) => putInCache(e.request, res))
        .catch(() => Response.error());
    })
  );
});
