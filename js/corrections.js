// Correction des noms compris par Gemini (voix et photo) : sources (mémoire, cave, dictionnaire), zones sous les
// champs de la fiche, mémoire des corrections. Les décisions sont dans lib.js (testées) ; ici, on branche.
import { markHand } from './autofill.js';
import { CORR_FIELDS, buildIndex, correctOutput, corrHtml, forget, memoryMap, normKey, readMemory, recordFill, saveLessons } from './lib.js';
import { allBottles } from './data.js';
import { $ } from './util.js';

export { CORR_FIELDS };
/** Clé du localStorage où est gardée la mémoire des corrections (à part des fiches, comme le réglage de la cave). */
export const CORR_KEY = 'cave-corrections';

/** Mémoire des corrections de l'appareil ; illisible ou stockage bloqué : mémoire vide, jamais d'erreur. */
export function getMemory() {
  try { return readMemory(localStorage.getItem(CORR_KEY)); } catch { return readMemory(null); }
}
/**
 * Enregistre la mémoire des corrections.
 * @param {object} mem
 * @returns {boolean} false si le stockage est bloqué (la correction ne sera simplement pas retenue)
 */
export function saveMemory(mem) {
  try { localStorage.setItem(CORR_KEY, JSON.stringify(readMemory(mem))); return true; } catch { return false; }
}

// ---------- Dictionnaire de départ (chargé à la demande) ----------
// vocab.js pèse ~280 Ko : jamais chargé au démarrage, seulement à la première lecture (photo ou voix).
let dict = null;          // index par champ, une fois construits
let dictLoading = null;   // chargement en cours (promesse partagée)
const DICT_WAIT_MS = 4000;

/**
 * Lance le chargement du dictionnaire (sans attendre). Un échec (hors ligne, fichier bloqué) n'est pas une erreur :
 * on corrige alors avec la mémoire et la cave seules, et on réessaiera à la lecture suivante.
 * @returns {Promise<object|null>}
 */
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
/** Le dictionnaire, en attendant au plus quelques secondes : une connexion lente ne doit pas bloquer la fiche. */
function waitDict() {
  return Promise.race([preloadDict(), new Promise((r) => setTimeout(() => r(null), DICT_WAIT_MS))]);
}

/**
 * Corrige sur place la réponse de Gemini avant qu'elle n'entre dans la fiche.
 * @param {object} out réponse de Gemini (modifiée)
 * @param {string[]} fields champs que la lecture va remplir (jamais un champ tapé à la main)
 * @param {string} excludeId fiche en cours de modification (ses anciennes valeurs ne servent pas de référence)
 * @returns {Promise<Record<string, object>>} rapprochement de chaque champ concerné, y compris `aucune`
 *   (pour garder ce que Gemini avait compris) ; seuls `sure` et `doute` sont montrés
 */
export async function correctOut(out, fields, excludeId) {
  const todo = (fields || []).filter((f) => CORR_FIELDS.includes(f) && String(out?.[f] ?? '').trim());
  if (!todo.length) return {};
  try {
    const d = await waitDict(), mem = getMemory();
    const bottles = allBottles().filter((b) => !b.demo && b.id !== excludeId);
    return correctOutput(out, todo, (f) => ({ memory: memoryMap(mem, f), cave: buildIndex(bottles.map((b) => b[f])), dict: d?.[f] }));
  } catch (e) {
    console.error(e);   // une correction ratée ne doit jamais empêcher de remplir la fiche
    return {};
  }
}

// ---------- État de correction du formulaire ----------
// Gardé dans le formulaire (data-heard, data-notes, data-chosen, data-wrote) pour survivre au redessin (photo prise ou
// retirée) via formDraft / restoreCorrections, et lu à l'enregistrement pour apprendre. `wrote` : ce que l'app a écrit
// dans chaque champ ; une correction enregistrée telle quelle n'apprend rien (voir saveLessons).
const readJSON = (s) => { try { const o = JSON.parse(s || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
const listOf = (s) => (s ? s.split(',').filter(Boolean) : []);
function stateOf(form) {
  return { heard: readJSON(form.dataset.heard), notes: readJSON(form.dataset.notes), chosen: listOf(form.dataset.chosen), wrote: readJSON(form.dataset.wrote) };
}
function setState(form, s) {
  form.dataset.heard = JSON.stringify(s.heard); form.dataset.notes = JSON.stringify(s.notes); form.dataset.chosen = s.chosen.join(',');
  form.dataset.wrote = JSON.stringify(s.wrote || {});
}

/** Zone d'un champ : sous le champ, ou sous la ligne quand deux champs sont côte à côte (avec le nom du champ). */
function drawZone(form, champ, note) {
  form.querySelector(`.corr[data-for="${champ}"]`)?.remove();
  const el = form.elements[champ], label = el?.closest('label');
  if (!label) return;
  const row = label.parentElement?.classList.contains('two') ? label.parentElement : null;
  const html = corrHtml(champ, note, row ? label.firstChild?.textContent.trim() : '');
  if (!html) return;
  const zone = document.createElement('div');
  zone.className = 'corr'; zone.dataset.for = champ; zone.innerHTML = html;   // corrHtml passe tout texte par esc
  // Deux zones sous une même ligne : dans l'ordre des champs (Région puis Cépage)
  let after = row || label;
  if (row) {
    const order = [...row.querySelectorAll('[name]')].map((x) => x.name);
    while (after.nextElementSibling?.classList.contains('corr') && order.indexOf(after.nextElementSibling.dataset.for) < order.indexOf(champ)) after = after.nextElementSibling;
  }
  after.after(zone);
}
const flash = (el) => { if (!el) return; el.classList.add('filled'); setTimeout(() => el.classList.remove('filled'), 1500); };

/**
 * Après un remplissage (voix ou photo) : garde ce que Gemini avait compris et dessine sous chaque champ corrigé
 * ou douteux sa zone (propositions, « Remettre »).
 * @param {HTMLFormElement} form
 * @param {Record<string, object>} notes rapprochements des seuls champs écrits (`pickSet`)
 * @param {string[]} [cleared] champs vidés par la lecture
 * @returns {Record<string, object>} zones affichées (corrections ou doutes), pour le message d'état (`fillMessage`)
 */
export function showCorrections(form, notes, cleared = []) {
  const s = recordFill(stateOf(form), notes, cleared), shown = {};
  setState(form, s);
  for (const f of [...cleared, ...Object.keys(notes || {})]) {
    drawZone(form, f, s.notes[f]);
    if (s.notes[f]) { shown[f] = s.notes[f]; if (s.notes[f].etat === 'sure') flash(form.elements[f]); }
  }
  return shown;
}

/**
 * Après un redessin du formulaire (`showForm(id, draft)`) : remet l'état gardé dans le brouillon et redessine les zones.
 * @param {HTMLFormElement} form
 * @param {{ _heard?: string, _notes?: string, _chosen?: string, _wrote?: string }} draft
 */
export function restoreCorrections(form, draft) {
  if (!form || !draft) return;
  const s = { heard: readJSON(draft._heard), notes: readJSON(draft._notes), chosen: listOf(draft._chosen), wrote: readJSON(draft._wrote) };
  setState(form, s);
  for (const [f, note] of Object.entries(s.notes)) drawZone(form, f, note);
}

/** État à garder dans le brouillon du formulaire (`formDraft`). */
export function correctionDraft(form) {
  return { _heard: form?.dataset.heard || '', _notes: form?.dataset.notes || '', _chosen: form?.dataset.chosen || '', _wrote: form?.dataset.wrote || '' };
}

/**
 * Instantané pris avant l'enregistrement (le formulaire disparaît ensuite).
 * @param {HTMLFormElement} form
 * @returns {{ heard: Record<string, string>, chosen: string[], wrote: Record<string, string> }}
 */
export function correctionSnapshot(form) {
  const s = form ? stateOf(form) : { heard: {}, chosen: [], wrote: {} };
  return { heard: s.heard, chosen: s.chosen, wrote: s.wrote };
}

/**
 * Champ tapé à la main : sa zone se ferme et un choix éventuel est oublié (ce n'est plus la proposition choisie).
 * Ce que Gemini avait compris reste gardé : c'est justement là qu'on apprend la faute.
 * @param {HTMLFormElement} form
 * @param {string} champ
 */
export function dropCorrection(form, champ) {
  if (!form || !CORR_FIELDS.includes(champ)) return;
  form.querySelector(`.corr[data-for="${champ}"]`)?.remove();
  const s = stateOf(form);
  if (!s.notes[champ] && !s.chosen.includes(champ)) return;
  delete s.notes[champ]; s.chosen = s.chosen.filter((c) => c !== champ);
  setState(form, s);
}

/**
 * Leçons d'un enregistrement réussi (à appeler après l'écriture). Attend le dictionnaire s'il est en chargement,
 * pour ne jamais retenir une valeur qui y figure ; indisponible, on apprend quand même (mémoire et cave).
 * @param {{ heard: Record<string, string>, chosen: string[] }} snapshot
 * @param {object} rec fiche enregistrée
 */
export async function learnFromSave(snapshot, rec) {
  try {
    // Fiche tapée entièrement à la main : rien de compris, le dictionnaire n'est pas utile (on ne le charge pas pour rien)
    const d = dict || (Object.keys(snapshot?.heard || {}).length ? await waitDict() : null);
    const inDict = (f, v) => !!d?.[f]?.byKey.has(normKey(v));
    saveMemory(saveLessons(getMemory(), snapshot, rec, inDict));
  } catch (e) { console.error(e); }   // la fiche est enregistrée : une leçon ratée n'est pas grave
}

// ---------- Choix dans une zone ----------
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
    // Choix explicite de l'utilisateur : comme un champ tapé, « Reparler » ne le remplacera plus (`chosen` sert à apprendre)
    markHand(form, champ);
    // Comme un nom choisi dans la liste : le reste de la fiche se pré-remplit si ce vin est connu (écouteur de sheet.js)
    el.dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    // « Remettre » / « Non, garder » : la valeur comprise est juste, on ne la corrigera plus
    el.value = note.entendu;
    delete s.notes[champ]; s.chosen = s.chosen.filter((c) => c !== champ); s.wrote[champ] = note.entendu;
    setState(form, s); drawZone(form, champ, null);
    // Comme une valeur tapée : « Reparler » ne doit pas reproposer la correction qu'on vient de refuser
    markHand(form, champ);
    saveMemory(forget(getMemory(), champ, note.entendu));
  }
});
