import { markHand } from './autofill.js';
import { CORR_FIELDS, buildIndex, correctOutput, corrHtml, forget, memoryMap, normKey, readMemory, recordFill, saveLessons } from './lib.js';
import { allBottles } from './data.js';
import { $ } from './util.js';

export { CORR_FIELDS };
const CORR_KEY = 'cave-corrections';

export function getMemory() {
  try { return readMemory(localStorage.getItem(CORR_KEY)); } catch { return readMemory(null); }
}
export function saveMemory(mem) {
  try { localStorage.setItem(CORR_KEY, JSON.stringify(readMemory(mem))); return true; } catch { return false; }
}

let dict = null;
let dictLoading = null;
const DICT_WAIT_MS = 4000;

export function preloadDict() {
  if (dict) return Promise.resolve(dict);
  if (!dictLoading) {
    dictLoading = import('./vocab.js').then((m) => {
      const idx = {};
      for (const f of CORR_FIELDS) idx[f] = buildIndex(m.VOCAB?.[f] || []);
      dict = idx; return idx;
    }).catch((e) => { console.warn('Dictionnaire de départ indisponible', e); return null; })
      .finally(() => { dictLoading = null; });
  }
  return dictLoading;
}
function waitDict() {
  return Promise.race([preloadDict(), new Promise((r) => setTimeout(() => r(null), DICT_WAIT_MS))]);
}

export async function correctOut(out, fields, excludeId) {
  const todo = (fields || []).filter((f) => CORR_FIELDS.includes(f) && String(out?.[f] ?? '').trim());
  if (!todo.length) return {};
  try {
    const d = await waitDict(), mem = getMemory();
    const bottles = allBottles().filter((b) => !b.demo && b.id !== excludeId);
    return correctOutput(out, todo, (f) => ({ memory: memoryMap(mem, f), cave: buildIndex(bottles.map((b) => b[f])), dict: d?.[f] }));
  } catch (e) {
    console.error(e);
    return {};
  }
}

const readJSON = (s) => { try { const o = JSON.parse(s || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
const listOf = (s) => (s ? s.split(',').filter(Boolean) : []);
function stateOf(form) {
  return { heard: readJSON(form.dataset.heard), notes: readJSON(form.dataset.notes), chosen: listOf(form.dataset.chosen), wrote: readJSON(form.dataset.wrote) };
}
function setState(form, s) {
  form.dataset.heard = JSON.stringify(s.heard); form.dataset.notes = JSON.stringify(s.notes); form.dataset.chosen = s.chosen.join(',');
  form.dataset.wrote = JSON.stringify(s.wrote || {});
}

function drawZone(form, champ, note) {
  form.querySelector(`.corr[data-for="${champ}"]`)?.remove();
  const el = form.elements[champ], label = el?.closest('label');
  if (!label) return;
  const row = label.parentElement?.classList.contains('two') ? label.parentElement : null;
  const html = corrHtml(champ, note, row ? label.firstChild?.textContent.trim() : '');
  if (!html) return;
  const zone = document.createElement('div');
  zone.className = 'corr'; zone.dataset.for = champ; zone.innerHTML = html;

  let after = row || label;
  if (row) {
    const order = [...row.querySelectorAll('[name]')].map((x) => x.name);
    while (after.nextElementSibling?.classList.contains('corr') && order.indexOf(after.nextElementSibling.dataset.for) < order.indexOf(champ)) after = after.nextElementSibling;
  }
  after.after(zone);
}
const flash = (el) => { if (!el) return; el.classList.add('filled'); setTimeout(() => el.classList.remove('filled'), 1500); };

export function showCorrections(form, notes, cleared = []) {
  const s = recordFill(stateOf(form), notes, cleared), shown = {};
  setState(form, s);
  for (const f of [...cleared, ...Object.keys(notes || {})]) {
    drawZone(form, f, s.notes[f]);
    if (s.notes[f]) { shown[f] = s.notes[f]; if (s.notes[f].etat === 'sure') flash(form.elements[f]); }
  }
  return shown;
}

export function restoreCorrections(form, draft) {
  if (!form || !draft) return;
  const s = { heard: readJSON(draft._heard), notes: readJSON(draft._notes), chosen: listOf(draft._chosen), wrote: readJSON(draft._wrote) };
  setState(form, s);
  for (const [f, note] of Object.entries(s.notes)) drawZone(form, f, note);
}

export function correctionDraft(form) {
  return { _heard: form?.dataset.heard || '', _notes: form?.dataset.notes || '', _chosen: form?.dataset.chosen || '', _wrote: form?.dataset.wrote || '' };
}

export function correctionSnapshot(form) {
  const s = form ? stateOf(form) : { heard: {}, chosen: [], wrote: {} };
  return { heard: s.heard, chosen: s.chosen, wrote: s.wrote };
}

export function dropCorrection(form, champ) {
  if (!form || !CORR_FIELDS.includes(champ)) return;
  form.querySelector(`.corr[data-for="${champ}"]`)?.remove();
  const s = stateOf(form);
  if (!s.notes[champ] && !s.chosen.includes(champ)) return;
  delete s.notes[champ]; s.chosen = s.chosen.filter((c) => c !== champ);
  setState(form, s);
}

export async function learnFromSave(snapshot, rec) {
  try {

    const d = dict || (Object.keys(snapshot?.heard || {}).length ? await waitDict() : null);
    const inDict = (f, v) => !!d?.[f]?.byKey.has(normKey(v));
    saveMemory(saveLessons(getMemory(), snapshot, rec, inDict));
  } catch (e) { console.error(e); }
}

$('sheetBody').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act="corr-pick"], [data-act="corr-keep"]'), form = btn?.closest('form');
  if (!btn || form?.id !== 'form') return;
  const champ = btn.dataset.for, el = form.elements[champ], s = stateOf(form), note = s.notes[champ];
  if (!el || !note) { btn.closest('.corr')?.remove(); return; }
  if (btn.dataset.act === 'corr-pick') {
    const v = note.propositions?.[+btn.dataset.i]; if (typeof v !== 'string') return;
    el.value = v; flash(el);
    s.notes[champ] = { ...note, valeur: v, etat: 'choisi' }; s.wrote[champ] = v;
    if (!s.chosen.includes(champ)) s.chosen.push(champ);
    setState(form, s); drawZone(form, champ, s.notes[champ]);

    markHand(form, champ);

    el.dispatchEvent(new Event('change', { bubbles: true }));
  } else {

    el.value = note.entendu;
    delete s.notes[champ]; s.chosen = s.chosen.filter((c) => c !== champ); s.wrote[champ] = note.entendu;
    setState(form, s); drawZone(form, champ, null);

    markHand(form, champ);
    saveMemory(forget(getMemory(), champ, note.entendu));
  }
});
