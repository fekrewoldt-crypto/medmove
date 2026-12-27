// MedMove service worker: shell + assets cached for offline study.
const CACHE = 'medmove-v14';
const ASSETS = [
  './', './index.html', './css/styles.css', './icon.svg', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/icon-maskable-512.png',
  './js/app.js', './js/utils.js', './js/ai.js',
  './js/core/concepts.js', './js/core/store.js', './js/core/srs.js', './js/core/mastery.js',
  './js/core/recommend.js', './js/core/lab.js', './js/core/lounge.js', './js/core/diagnostics.js', './js/core/osce.js', './js/core/exams.js', './js/core/cards.js',
  './js/data/cases.js', './js/data/viva.js', './js/data/labs.js', './js/data/lounge-map.js', './js/data/caseLibrary.js',
  './js/sim/dka.js', './js/sim/ana.js', './js/sim/heart.js', './js/sim/respiratory.js', './js/sim/renal.js',
  './js/ui/body.js', './js/ui/pwa.js',
  './js/views/home.js', './js/views/intro.js', './js/views/room.js', './js/views/score.js',
  './js/views/learn.js', './js/views/heart.js', './js/views/progress.js',
  './js/views/labs.js', './js/views/labShell.js', './js/views/lounge.js', './js/views/lesson.js', './js/views/diagnostics.js', './js/views/osce.js', './js/views/exams.js', './js/views/plan.js', './js/views/cases.js',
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
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('medmove-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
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
      }).catch(() => (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()));
    })
  );
});
