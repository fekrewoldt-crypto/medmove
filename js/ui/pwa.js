// PWA helpers: install button, offline pill, online/offline state.
import { toast } from '../utils.js';

let deferredPrompt = null;
let initialized = false;

export function isStandalone() {
  return (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    (typeof navigator !== 'undefined' && navigator.standalone === true);
}

export function initPWA() {
  if (initialized) return;
  initialized = true;
  const pill = document.getElementById('offlinePill');
  const installBtn = document.getElementById('installBtn');

  const setOnline = (online) => {
    if (pill) {
      pill.hidden = online;
      pill.textContent = online ? '' : 'Offline: sims work, AI paused';
    }
    document.body.classList.toggle('is-offline', !online);
  };
  setOnline(typeof navigator === 'undefined' ? true : navigator.onLine !== false);
  window.addEventListener('offline', () => setOnline(false));
  window.addEventListener('online', () => {
    setOnline(true);
    toast('good', 'Back online', 'Live AI is available again.', 2500);
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.hidden = false;
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    if (installBtn) installBtn.hidden = true;
    toast('good', 'MedMove installed', 'Open it from your home screen, even offline.');
  });
  if (installBtn) {
    installBtn.hidden = !deferredPrompt;
    installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      const ev = deferredPrompt;
      deferredPrompt = null;
      installBtn.hidden = true;
      try { ev.prompt(); await ev.userChoice; } catch { /* ignore */ }
    });
  }
}
