import { isNewerVersion } from './lib.js';
import { mode } from './sheet.js';
import { $, APP_FILES, APP_VERSION, ask, toast } from './util.js';

async function latestVersion() {
  try {
    const res = await fetch(`version.js?v=${Date.now()}`, { cache: 'no-store' });
    return res.ok ? (/APP_VERSION\s*=\s*'([^']+)'/.exec(await res.text())?.[1] || null) : null;
  } catch { return null; }
}
export async function checkForUpdate({ manual = false } = {}) {
  if (manual) toast('Recherche d\'une mise à jour…');
  const latest = await latestVersion();
  if (!latest) { if (manual) toast('Pas de réseau : impossible de vérifier les mises à jour'); return; }
  if (!isNewerVersion(latest, APP_VERSION)) { if (manual) toast(`Vous avez la dernière version (${APP_VERSION})`); return; }
  if (manual) {
    if (await ask(`Une nouvelle version (${latest}) est disponible. La télécharger maintenant ? Vos bouteilles et réglages sont conservés.`, 'Mettre à jour')) forceUpdate(latest);
    return;
  }
  $('updateText').textContent = `Nouvelle version ${latest} disponible`;
  $('updateBar').hidden = false;
  $('updateBtn').onclick = () => forceUpdate(latest);
}
async function forceUpdate(expected) {
  $('updateBar').hidden = true; toast('Mise à jour en cours…');
  const results = await Promise.all(APP_FILES.map((f) => fetch(f, { cache: 'reload' }).then((r) => r.ok).catch(() => false)));
  if (results.includes(false)) return toast('Mise à jour impossible : vérifiez la connexion et réessayez');
  try {
    if ('caches' in self) for (const k of await caches.keys()) await caches.delete(k);
    for (const reg of (await navigator.serviceWorker?.getRegistrations?.()) || []) await reg.unregister();
    sessionStorage.setItem('cave-maj-attendue', expected || '');
  } catch (e) { console.error(e); }
  location.replace(`./?maj=${Date.now()}`);
}

navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data?.type !== 'nouvelle-version') return;
  e.ports?.[0]?.postMessage('ok');
  if (e.data.version && !isNewerVersion(e.data.version, APP_VERSION)) return;

  const busy = !$('sheet').hidden || mode || !$('dialog').hidden || !$('banner').hidden || $('search').value.trim()
    || document.querySelector('[data-scanning]') || ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)
    || document.body.classList.contains('adjusting');
  if (!busy) { location.reload(); return; }
  $('updateText').textContent = `Nouvelle version ${e.data.version || ''} prête`;
  $('updateBtn').onclick = () => location.reload();
  $('updateBar').hidden = false;
});

const UPDATE_CHECK_EVERY = 2 * 60 * 1000;
let lastUpdateCheck = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || ['localhost', '127.0.0.1'].includes(location.hostname)) return;
  if (Date.now() - lastUpdateCheck < UPDATE_CHECK_EVERY) return;
  lastUpdateCheck = Date.now();
  navigator.serviceWorker?.getRegistration().then((reg) => reg?.update()).catch(() => {});
  checkForUpdate();
});
