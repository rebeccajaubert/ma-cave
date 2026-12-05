export const $ = (id) => document.getElementById(id);

if (['scene', 'sheet', 'nav', 'dialog', 'undoBtn', 'updateBtn'].some((id) => !$(id))) {

  let retried = true; try { retried = !!sessionStorage.getItem('cave-reload'); sessionStorage.setItem('cave-reload', '1'); } catch { retried = true; }
  if (!retried) location.reload();
  throw new Error('Page incomplète (ancienne version en cache)');
}
try { sessionStorage.removeItem('cave-reload'); } catch { }
export const WELCOME_KEY = 'cave-bienvenue';
export const EXCEL_NOTICE_KEY = 'cave-excel-annonce';
export const EXCEL_TRIED_KEY = 'cave-excel-essai';
export function hasFlag(key) { try { return !!localStorage.getItem(key); } catch { return false; } }
export function setFlag(key) { try { localStorage.setItem(key, '1'); } catch { } }
export const APP_VERSION = self.APP_VERSION || '?';
export const APP_FILES = self.APP_FILES || [];

export function ask(message, okLabel = 'Continuer', cancelLabel = 'Annuler') {
  return new Promise((res) => {
    $('dialogText').textContent = message; $('dialogOk').textContent = okLabel; $('dialogCancel').textContent = cancelLabel; $('dialog').hidden = false;
    if ($('dialogAlt')) $('dialogAlt').hidden = true;
    const done = (v) => { $('dialog').hidden = true; $('dialogOk').onclick = $('dialogCancel').onclick = null; res(v); };
    $('dialogOk').onclick = () => done(true); $('dialogCancel').onclick = () => done(false);
  });
}
export async function choose(message, { ok, alt = null, cancel = 'Annuler' }) {

  if (!alt || !$('dialogAlt')) return (await ask(message, ok, cancel)) ? 'ok' : null;
  return new Promise((res) => {
    const box = $('dialogBox'), altBtn = $('dialogAlt');
    $('dialogText').textContent = message; $('dialogOk').textContent = ok; altBtn.textContent = alt; $('dialogCancel').textContent = cancel;
    altBtn.hidden = false; box.classList.add('three'); $('dialog').hidden = false;
    const done = (v) => {
      $('dialog').hidden = true; altBtn.hidden = true; box.classList.remove('three');
      $('dialogOk').onclick = $('dialogCancel').onclick = altBtn.onclick = null; res(v);
    };
    $('dialogOk').onclick = () => done('ok'); altBtn.onclick = () => done('alt'); $('dialogCancel').onclick = () => done(null);
  });
}
export function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2000); }
