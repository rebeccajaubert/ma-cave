import { FICHE_FIXED, MAX_CUSTOM, MAX_LABEL, addCustomField, customFieldCount, esc, hasFieldLabel, isCustomKey, moveField, removeCustomField, renameField, resetFiche, setFieldVisible, setNameField } from './lib.js';
import { getFiche, saveFiche } from './fiche.js';
import { openSheet } from './sheet.js';
import { $, ask, toast } from './util.js';

const BLOCKED = 'Impossible d\'enregistrer sur cet appareil (stockage bloqué)';

function toolLabel(act, label, visible) {
  if (act === 'fiche-eye') return `« ${label} » ${visible ? 'affichée, toucher pour cacher' : 'cachée, toucher pour afficher'}`;
  if (act === 'fiche-up') return `Monter « ${label} »`;
  if (act === 'fiche-down') return `Descendre « ${label} »`;
  if (act === 'fiche-del') return `Retirer « ${label} »`;
  return null;
}

function toolButton(act, text, x, extra = '', cls = 'btn') {
  return `<button type="button" class="${cls}" data-act="${act}" aria-label="${esc(toolLabel(act, x.label, x.visible))}"${extra}>${text}</button>`;
}

function fieldRow(f, x, i) {
  const fixed = FICHE_FIXED.includes(x.key);
  const label = `<input class="fed-label" data-label value="${esc(x.label)}" maxlength="${MAX_LABEL}" aria-label="Nom du champ « ${esc(x.label)} »" autocomplete="off">`;
  if (fixed) return `<div class="fed-row" data-key="${esc(x.key)}">${label}<p class="fed-fixed">Affichée, toujours là</p></div>`;
  const tools = [
    toolButton('fiche-eye', x.visible ? '👁 Affichée' : 'Cachée', x, ` aria-pressed="${x.visible}"`),
    toolButton('fiche-up', '▲', x, i <= FICHE_FIXED.length ? ' disabled' : ''),
    toolButton('fiche-down', '▼', x, i >= f.fields.length - 1 ? ' disabled' : ''),
    isCustomKey(x.key) ? toolButton('fiche-del', 'Retirer', x, '', 'btn danger') : '',
  ].join('');
  const inName = x.visible ? `<label class="fed-check"><input type="checkbox" data-act="fiche-name"${f.nom.includes(x.key) ? ' checked' : ''}> Dans le nom</label>` : '';
  return `<div class="fed-row${x.visible ? '' : ' off'}" data-key="${esc(x.key)}">${label}<div class="fed-tools">${tools}</div>${inName}</div>`;
}

function addZone(f) {
  if (customFieldCount(f) >= MAX_CUSTOM) return `<p class="help">Vous avez ajouté ${MAX_CUSTOM} champs, le maximum. Retirez-en un pour en ajouter un autre.</p>`;
  return `<form id="ficheAddForm" class="fed-add" autocomplete="off">
      <label>Ajouter un champ (par exemple « Cuvée »)<input name="label" maxlength="${MAX_LABEL}" enterkeyhint="done"></label>
      <button type="button" class="btn primary" data-act="fiche-add">+ Ajouter un champ</button>
    </form>`;
}

function editorHtml() {
  const f = getFiche();
  return `<div id="ficheEd">
    <p class="help">Choisissez les champs de vos fiches : touchez un nom pour le changer, « Affichée » pour cacher un champ, ▲ ▼ pour changer l'ordre. Rien de ce qui est écrit dans vos fiches n'est effacé.</p>
    <div class="list fed">${f.fields.map((x, i) => fieldRow(f, x, i)).join('')}</div>
    ${addZone(f)}
    <div class="btns">
      <button type="button" class="btn block" data-act="fiche-reset">Revenir à la fiche d'origine</button>
      <button type="button" class="btn block" data-act="settings">Retour aux réglages</button>
    </div>
  </div>`;
}

export function showFicheEditor() {
  openSheet('Ma fiche', editorHtml(), true);
}

function redraw(focusKey, focusAct) {
  const body = $('sheetBody');
  if (!$('ficheEd')) return;
  const scroll = body.scrollTop;
  body.innerHTML = editorHtml();
  body.scrollTop = scroll;
  if (!focusAct) return;
  const scope = focusKey ? [...body.querySelectorAll('.fed-row')].find((r) => r.dataset.key === focusKey) : body;
  const find = (act) => scope?.querySelector(`[data-act="${act}"]`);
  const el = find(focusAct);
  const target = el?.disabled ? find(focusAct === 'fiche-up' ? 'fiche-down' : 'fiche-up') : el;
  if (target && !target.disabled) target.focus({ preventScroll: true });
}

function apply(layout, focusKey, focusAct) {
  if (!saveFiche(layout)) { toast(BLOCKED); return false; }
  redraw(focusKey, focusAct);
  return true;
}

function addField() {
  const input = $('ficheAddForm')?.elements.label; if (!input) return;
  const label = input.value.replace(/\s+/g, ' ').trim();
  const f = getFiche();
  if (!label) { toast('Écrivez d\'abord le nom du champ'); input.focus(); return; }
  if (customFieldCount(f) >= MAX_CUSTOM) { toast(`${MAX_CUSTOM} champs ajoutés au plus`); return; }
  if (hasFieldLabel(f, label)) { toast('Ce champ existe déjà'); input.focus(); return; }
  if (apply(addCustomField(f, label))) {
    $('ficheAddForm')?.elements.label.focus({ preventScroll: true });
    toast('Champ ajouté');
  }
}

async function removeField(key) {
  const x = getFiche().fields.find((y) => y.key === key); if (!x) return;
  if (!await ask(`Retirer le champ « ${x.label} » ? Ce qui est écrit dans les fiches est gardé dans la sauvegarde mais n'est plus affiché.`, 'Retirer')) return;
  if (apply(removeCustomField(getFiche(), key))) toast('Champ retiré');
}

async function resetLayout() {
  if (!await ask('Revenir à la fiche d\'origine ? Les champs reprennent leur nom et leur ordre de départ. Les champs que vous avez ajoutés seront cachés, pas effacés : vous pourrez les réafficher. Ce qui est écrit dans vos fiches est gardé.', 'Revenir')) return;
  if (apply(resetFiche(getFiche()), null, 'fiche-reset')) toast('Fiche d\'origine rétablie');
}

function rename(input) {
  const key = input.closest('.fed-row')?.dataset.key; if (!key) return;
  const before = getFiche().fields.find((x) => x.key === key);
  if (before && input.value === before.label) return;
  const next = renameField(getFiche(), key, input.value);
  const wanted = next.fields.find((x) => x.key === key)?.label;
  if (hasFieldLabel(getFiche(), wanted, key)) { input.value = before?.label || ''; toast('Un autre champ porte déjà ce nom'); return; }
  if (!saveFiche(next)) { toast(BLOCKED); input.value = before?.label || ''; return; }
  const after = next.fields.find((x) => x.key === key);
  if (!after) return;
  input.value = after.label;
  input.setAttribute('aria-label', `Nom du champ « ${after.label} »`);
  input.closest('.fed-row').querySelectorAll('button[data-act]').forEach((b) => b.setAttribute('aria-label', toolLabel(b.dataset.act, after.label, after.visible)));
}

function savePendingRename(e) {
  const input = document.activeElement;
  if (input?.matches?.('#ficheEd [data-label]') && e?.target !== input) rename(input);
}

for (const type of ['pointerdown', 'click']) document.addEventListener(type, savePendingRename, true);
window.addEventListener('pagehide', savePendingRename);

$('sheetBody').addEventListener('click', async (e) => {
  if (!e.target.closest('#ficheEd, [data-act="fiche"]')) return;
  const btn = e.target.closest('button[data-act]'); if (!btn) return;
  const act = btn.dataset.act, key = btn.closest('.fed-row')?.dataset.key;
  if (act === 'fiche') showFicheEditor();
  else if (act === 'fiche-add') addField();
  else if (act === 'fiche-reset') await resetLayout();
  else if (!key) return;
  else if (act === 'fiche-eye') { const x = getFiche().fields.find((y) => y.key === key); if (x) apply(setFieldVisible(getFiche(), key, !x.visible), key, act); }
  else if (act === 'fiche-up' || act === 'fiche-down') apply(moveField(getFiche(), key, act === 'fiche-up' ? -1 : 1), key, act);
  else if (act === 'fiche-del') await removeField(key);
});

$('sheetBody').addEventListener('change', (e) => {
  if (!e.target.closest('#ficheEd')) return;
  if (e.target.matches('[data-label]')) rename(e.target);
  else if (e.target.matches('[data-act="fiche-name"]')) {
    const key = e.target.closest('.fed-row')?.dataset.key; if (!key) return;
    if (!apply(setNameField(getFiche(), key, e.target.checked), key, 'fiche-name')) e.target.checked = !e.target.checked;
  }
});

$('sheetBody').addEventListener('submit', (e) => {
  if (e.target.id !== 'ficheAddForm') return;
  e.preventDefault();
  addField();
});
