import { forget, forgetQuestion, memoryRows, slotId, parseId, caseIdOf, qty, BOTTLE_D, pileOf, moveCase, undoMoveCase, norm, esc, suggestionsFor, fieldValue, ficheRows, isCustomKey, mergeChamps, splitChampValues, champsChanges, FICHE_FIXED, suggestionRow, fillPlan, suggestionList, FICHE_STANDARD, findKnownWine, inheritableFields, inheritableCustomKeys, clamp, placeLost, undoPlaceLost, realRecordCount, totalBottles, normalizeConfig, stepProblem, problemText, newRackKey, findFreeSpot } from './lib.js';
import { getApiKey, cleanApiKey, setApiKey, clearApiKey } from './scan.js';
import { canRecord, checkScanKey, markHand, runScan, runVoice, showCorrectionsList, showScanSettings, showVoiceZone, startVoice, stopVoice, voice } from './autofill.js';
import { exportData, restoreCopy, showCopies } from './backup.js';
import { correctionDraft, correctionSnapshot, dropCorrection, getMemory, learnFromSave, restoreCorrections, saveMemory } from './corrections.js';
import { getCatalogue } from './catalogue.js';
import { WINE_FIELDS, addToCase, capacityOf, isCasesRack, locText, removeBottles, styleOf, wineOf } from './cases.js';
import { getFiche, isShown, nameOf } from './fiche.js';
import { DEV, TYPES, allBottles, bottleAt, colNo, config, deleteRecord, rackName, persistBatch, records, saveRecord, saved, typeOf, writeConfig } from './data.js';
import { clearDemo, seedDemo } from './demo.js';
import { clearPart, confirmConfigChange, pickStyle, removeRack, showAddRack, showConfig, showLayoutMenu, showInstall, showInventory, showMenu, showRackTools, showSettings, showSoon, showWelcome, stepTool } from './menu.js';
import { BOTTLE_OUT, adjust, bottleLocal, caseLocal, clampView, dFor, dMax, focusCase, focusSlot, hideHero, highlighted, inRack, presentBottle, racks, rebuildBottles, restV, rk, selRing, setHighlight, setPicked, showRack, slotWorld, startAdjust, view, viewW } from './scene.js';
import { startLayout } from './layout.js';
import { runSearch } from './search.js';
import { pick } from './touch.js';
import { offerUndo, offerUndoAction } from './undo.js';
import { checkForUpdate } from './updates.js';
import { $, EXCEL_NOTICE_KEY, WELCOME_KEY, ask, choose, setFlag, toast } from './util.js';

export let selected = null;
export let lastSlot = null;
export let mode = null;
export let draftPhoto = null;

export async function onTap(cx, cy) {
  const hit = pick(cx, cy);
  if (!hit) { if (!mode && !$('sheet').hidden) closeSheet(); return; }
  if (hit.type === 'rack') { closeSheet(); showRack(hit.key); return; }
  await tapSlot(hit);
}
let slotBusy = false;
export async function tapSlot(hit) {
  const id = slotId(hit.key, hit.c, hit.r), inCases = racks[hit.key]?.isCases;
  if (!mode) return inCases ? (hit.id ? selectBottle(hit.id) : showCase(id)) : selectSlot(hit.key, hit.c, hit.r);
  if (slotBusy) return;
  slotBusy = true;
  try {
    if (mode.type === 'move-case') return await moveCaseTo(id, inCases);

    const src = bottleAt(mode.source.id);
    if (!src) { endMode(); return toast('Cette bouteille n\'est plus dans la cave'); }

    const freeSource = () => (parseId(src.id).u ? removeBottles([src.id], '', { undo: false }) : deleteRecord(src.id));
    if (inCases) {
      if (mode.type === 'move' && caseIdOf(src.id) === id) return toast('Cette bouteille est déjà dans cette case');
      const n = mode.type === 'copy' ? qty(mode.source) : qty(src);
      const added = await addToCase(id, src, n); if (!added) return;
      if (mode.type === 'move') {
        if (!await freeSource()) {
          const undone = await persistBatch([], added.map((b) => b.id));
          return toast(undone ? 'Déplacement impossible : rien n\'a changé' : 'Déplacement incomplet : la bouteille est maintenant aux deux places, retirez-en une');
        }
        endMode(); refresh(); selectBottle(added[0].id); saved('Bouteille déplacée');
      } else { mode.added += n; updateBanner(); refresh(); saved(n > 1 ? `${n} bouteilles ajoutées dans cette case` : 'Enregistrée ici aussi'); }
      return;
    }
    if (bottleAt(id)) return toast('Il y a déjà une bouteille enregistrée ici');
    const copy = { ...src, quantite: mode.type === 'copy' ? qty(mode.source) : src.quantite, id, ajout: Date.now() };
    delete copy.demo; delete copy.pile;
    if (!await saveRecord(copy)) return;
    if (mode.type === 'move') {
      if (!await freeSource()) {
        const undone = await deleteRecord(id);
        return toast(undone ? 'Déplacement impossible : rien n\'a changé' : 'Déplacement incomplet : la bouteille est maintenant aux deux places, retirez-en une');
      }
      endMode(); refresh(); selectSlot(hit.key, hit.c, hit.r); saved('Bouteille déplacée');
    } else { mode.added++; updateBanner(); refresh(); saved('Enregistrée ici aussi'); }
  } finally { slotBusy = false; }
}
export function refresh() { rebuildBottles(); if ($('search').value.trim()) runSearch(false); }

export function selectSlot(key, c, r) {
  if (!inRack(key, c, r)) return toast('Cet emplacement n\'existe plus avec les dimensions actuelles');
  if (racks[key].isCases) return showCase(slotId(key, c, r));
  hideHero();
  const id = slotId(key, c, r); selected = { key, c, r, id }; lastSlot = selected;
  focusSlot(key, c, r);
  slotWorld(key, c, r, selRing.position).addScaledVector(racks[key].normal, BOTTLE_OUT + 0.005);
  selRing.quaternion.copy(racks[key].group.quaternion); selRing.scale.setScalar(racks[key].ringS); selRing.visible = true;
  const b = bottleAt(id);
  presentBottle(b, key, c, r);
  if (b) showCard(b); else showUnknown(id);
}
function selectBottle(id) {
  const b = bottleAt(id); if (!b) return;
  const { k, c, r } = parseId(id), pos = racks[k]?.isCases ? bottleLocal(b) : null;
  hideHero();
  selected = { key: k, c, r, id, caseId: caseIdOf(id) }; lastSlot = selected;
  if (pos) {
    focusCase(k, c, r);
    racks[k].group.localToWorld(selRing.position.set(pos[0], pos[1], 0)).addScaledVector(racks[k].normal, BOTTLE_OUT + 0.005);
    selRing.quaternion.copy(racks[k].group.quaternion); selRing.scale.setScalar(BOTTLE_D / 0.18); selRing.visible = true;
    presentBottle(b, k, c, r);
  } else {

    selRing.visible = false;
    if (racks[k] && (view.mode !== 'rack' || view.key !== k)) showRack(k);
  }
  showCard(b);
}
function showCase(caseId, hl = null) {
  const { k, c, r } = parseId(caseId);
  if (!inRack(k, c, r)) return toast('Cet emplacement n\'existe plus avec les dimensions actuelles');
  hideHero(); selRing.visible = false;
  selected = { key: k, c, r, id: caseId, caseId }; lastSlot = selected;
  if (view.mode !== 'rack' || view.key !== k) showRack(k);
  if (hl) setHighlight(hl);
  const pile = pileOf(allBottles(), caseId), cap = capacityOf(caseId), groups = new Map();
  for (const b of pile) { const g = `${norm(nameOf(b))}|${b.millesime || ''}`; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(b); }
  const lost = bottleAt(caseId);
  openSheet(`${rackName(k)} · colonne ${colNo(k, c)} · rangée ${r + 1}`, `
    <div class="list">${[...groups.values()].map((g) => `<button class="row" data-hl="${g.map((b) => b.id).join(',')}"><span class="dot" style="background:${typeOf(g[0]).css}"></span>
      <span class="main"><div class="n">${esc(nameOf(g[0]) || 'Sans nom')}</div><div class="s">${esc(isShown('appellation') ? g[0].appellation || '' : '')}</div></span>
      <span class="y">${esc(isShown('millesime') ? g[0].millesime || '' : '')} <small>×${g.length}</small></span></button>`).join('') || '<div class="empty">Cette case est vide.</div>'}</div>
    ${lost ? `<p class="help"><b>À ranger :</b> ${qty(lost)} × ${esc(nameOf(lost) || 'Sans nom')}${lost.millesime && isShown('millesime') ? ' ' + esc(lost.millesime) : ''} (il n'y avait plus de place dans cette case).</p>
      <div class="btns"><button class="btn" data-act="lost-place">Les ranger dans cette case</button><button class="btn danger" data-act="lost-remove">Les retirer</button></div>` : ''}
    ${pile.length > cap ? `<p class="help"><b>${pile.length - cap} bouteille${pile.length - cap > 1 ? 's' : ''} de trop</b> pour cette case : ${pile.length - cap > 1 ? 'elles ne sont pas dessinées' : 'elle n\'est pas dessinée'}. Déplacez-en ou agrandissez la case.</p>
      <div class="btns"><button class="btn" data-act="over-show">Voir la bouteille en trop</button></div>` : ''}
    <p class="help">${pile.length} bouteille${pile.length > 1 ? 's' : ''} · ${Math.max(0, cap - pile.length)} place${cap - pile.length > 1 ? 's' : ''} libre${cap - pile.length > 1 ? 's' : ''}.${pile.length ? ' Touchez une bouteille dans la case pour voir sa fiche, ou une ligne pour la repérer.' : ''}</p>
    <div class="btns"><button class="btn primary block" data-act="add">Ajouter des bouteilles</button>
      ${pile.length ? '<button class="btn block" data-act="move-case">Déplacer cette case</button><button class="btn danger block" data-act="clear-case">Vider cette case</button>' : ''}</div>`);

  focusCase(k, c, r, Math.max(window.innerHeight * 0.4, window.innerHeight - $('sheet').offsetHeight));
}
export function goTo(id, ids = '') {
  const { k, c, r, u } = parseId(id), list = ids ? ids.split(',') : [id];

  setPicked(true); setHighlight(list);

  if (u && (list.length === 1 || !racks[k]?.isCases)) return selectBottle(id);
  if (racks[k]?.isCases) return showCase(caseIdOf(id), list);
  selectSlot(k, c, r);
}

export let scanToken = 0;
export function newScanToken() { return ++scanToken; }

export function openSheet(title, html, tall = false) {
  stopVoice(false);
  $('sheetTitle').textContent = title; $('sheetBody').innerHTML = html;
  $('sheet').classList.remove('cave');
  $('sheet').classList.toggle('tall', tall); $('sheet').hidden = false; $('sheetBody').scrollTop = 0;
  $('results').hidden = true;
}
export function closeSheet() {
  scanToken++; stopVoice(false);
  const had = selected; $('sheet').hidden = true; $('sheetBody').innerHTML = ''; hideHero(); selRing.visible = false; selected = null;

  if (had && !$('search').value.trim() && highlighted.length) setHighlight([]);
  if (had && view.mode === 'rack') {

    const rack = racks[view.key];
    if (rack.isCases) { view.d = Math.min(dFor(Math.min(rack.W, viewW(rack))), dMax(rack)); view.u = caseLocal(rack, had.c, had.r)[0]; }
    view.v = restV(rack); clampView();
  }
}
$('sheetClose').onclick = closeSheet;

function showUnknown(id) {
  openSheet('Bouteille non enregistrée', `<div class="loc">${locText(id)}</div>
    <p class="help">Cet emplacement n'a pas encore de fiche : la bouteille n'a donc pas d'étiquette et n'apparaît pas dans le casier.</p>
    <div class="btns"><button class="btn primary block" data-act="add">Enregistrer cette bouteille</button></div>`);
}
const SHORT_LABEL = { apogee: 'À boire', prix: 'Prix', note: 'Note' };
function detailLabel({ key, label }) {
  const standard = FICHE_STANDARD.find((x) => x.key === key);
  return standard && standard.label === label ? SHORT_LABEL[key] || label : label;
}
function showCard(b) {
  const t = typeOf(b), q = qty(b), f = [];
  const add = (k, v) => v && f.push(`<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`);
  add(getFiche().fields.find((x) => x.key === 'couleur').label, t.nom);
  for (const row of ficheRows(getFiche(), b)) if (row.key !== 'commentaire') add(detailLabel(row), row.value);
  add('Quantité', q > 1 ? `${q} bouteilles dans cette ${styleOf(parseId(b.id).k).lieu}` : '');
  const undrawn = parseId(b.id).u && !bottleLocal(b);
  openSheet(`${nameOf(b) || 'Sans nom'}${b.millesime && isShown('millesime') ? ' · ' + b.millesime : ''}`, `
    <div class="loc">${locText(b.id)}</div>
    ${undrawn ? '<p class="help">Cette bouteille n\'est pas dessinée dans la maquette : sa case n\'a plus assez de places (ou le rangement a changé). Vous pouvez la déplacer ou la retirer.</p>' : ''}
    ${b.photo ? `<img class="photo" src="${esc(b.photo)}" alt="Étiquette">` : ''}
    <dl class="facts">${f.join('')}</dl>
    ${b.commentaire && isShown('commentaire') ? `<p class="note">${esc(b.commentaire)}</p>` : ''}
    <div class="btns">
      <button class="btn primary block" data-act="edit">Modifier la fiche</button>
      <button class="btn" data-act="copy">J'ai la même ailleurs</button>
      <button class="btn" data-act="move">Déplacer</button>
      <button class="btn danger block" data-act="drink">${q > 1 ? `J'ai bu une bouteille (il en restera ${q - 1})` : 'Bouteille bue : la retirer'}</button>
      ${q > 1 ? `<button class="btn danger block" data-act="remove">Vider cette ${styleOf(parseId(b.id).k).lieu} (${q} bouteilles)</button>` : ''}
    </div>`);
}

function showForm(id, draft = null) {
  scanToken++;
  const { k: fk, u: fu } = parseId(id), inCase = isCasesRack(fk), st = styleOf(fk);

  const existing = inCase && !fu ? null : bottleAt(id), b = draft ?? existing ?? { couleur: 'rouge', quantite: inCase ? 1 : st.defaut };
  draftPhoto = b.photo || null;
  const hasKey = !!getApiKey(), fiche = getFiche(), label = (k) => esc(fiche.fields.find((x) => x.key === k).label);
  const known = allBottles().filter((x) => x.id !== id), shown = fiche.fields.filter((x) => x.visible && !FICHE_FIXED.includes(x.key));
  const datalist = (key) => `<datalist id="${listId(key)}">${suggestionsFor(known, key).slice(0, 200).map((x) => `<option value="${esc(x)}"></option>`).join('')}</datalist>`;
  openSheet(existing ? 'Modifier la fiche' : inCase ? 'Ajouter des bouteilles' : 'Nouvelle fiche', `
    <form id="form" data-id="${id}"${existing ? ' data-edit="1"' : ''} autocomplete="off">
      <div class="loc">${locText(id)}</div>
      <div class="field">Remplir automatiquement
        <div class="autofill">
          <button type="button" class="btn" data-act="photo"><span class="ico" aria-hidden="true">📷</span>${draftPhoto ? 'Changer la photo' : 'Photo de l\'étiquette'}</button>
          ${hasKey ? `<button type="button" class="btn" data-act="voice" id="voiceBtn"><span class="ico" aria-hidden="true">🎤</span><span class="lbl">${b._voice ? 'Reparler' : 'Parler'}</span></button>` : ''}
        </div>
        ${hasKey ? '<p class="help">Ce que vous photographiez ou dites est envoyé à Google pour remplir la fiche.</p>' : ''}
        <div id="photoZone">${draftPhoto ? `<img class="photo" src="${esc(draftPhoto)}" alt="">` : ''}</div>
        ${draftPhoto ? `<div class="btns">${hasKey ? '<button type="button" class="btn" data-act="scan">Lire l\'étiquette</button>' : ''}<button type="button" class="btn danger" data-act="nophoto">Retirer la photo</button></div>` : ''}
        <div id="voiceZone"></div>
        <div id="scanStatus" class="scan" role="status" aria-live="polite">${hasKey ? '' : 'Astuce : activez « Lecture automatique » (menu, « Réglages ») pour remplir la fiche à partir d\'une photo ou de la voix.'}</div>
      </div>
      <label>${label('nom')}<input name="nom" value="${esc(fieldValue(b, 'nom'))}" placeholder="Château Margaux" required aria-controls="suggest"></label>
      <ul id="suggest" class="suggest" aria-label="Vins déjà connus" hidden></ul>
      <div class="field">${label('couleur')}
        <div class="chips" id="chips">${Object.entries(TYPES).map(([k, t]) =>
          `<button type="button" class="chip${(b.couleur || 'rouge') === k ? ' on' : ''}" data-couleur="${k}"><span class="dot" style="background:${t.css}"></span>${t.nom}</button>`).join('')}</div>
      </div>
      ${st.unique || (inCase && fu) ? '<input type="hidden" name="quantite" value="1">' : `<div class="field">${inCase ? 'Nombre de bouteilles à ajouter (en haut de la pile)' : `Nombre de bouteilles dans cette ${st.lieu}`}
        <div class="stepper">
          <button type="button" class="btn" data-step="-1" aria-label="Une bouteille de moins">−</button>
          <input name="quantite" value="${qty(b)}" inputmode="numeric" pattern="[0-9]*" maxlength="2" aria-label="Nombre de bouteilles">
          <button type="button" class="btn" data-step="1" aria-label="Une bouteille de plus">+</button>
        </div>
      </div>`}
      ${shown.map((x) => fieldHtml(x, b)).join('')}
      ${shown.map((x) => x.key).filter(hasList).map(datalist).join('')}
      <div class="btns">
        <button type="button" class="btn" data-act="cancel">Annuler</button>
        <button type="submit" name="after" value="save" class="btn primary">Enregistrer</button>
        <button type="submit" name="after" value="more" class="btn block">Enregistrer, puis ranger la même ailleurs</button>
      </div>
    </form>`, true);
  if (b._touched) $('form').dataset.colorTouched = '1';

  if (b._hand) $('form').dataset.hand = b._hand;
  if (b._auto) $('form').dataset.auto = b._auto;
  if (b._voice) showVoiceZone(b._voice, '', { hidden: canRecord() });
  if (draft) restoreCorrections($('form'), draft);
}
const LISTED = ['appellation', 'region', 'cepage'];
const FIELD_ATTRS = {
  millesime: 'inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="2015"',
  apogee: 'placeholder="2030"',
  appellation: 'list="dl-appellation" placeholder="Margaux"',
  region: 'list="dl-region" placeholder="Bordeaux"',
  cepage: 'list="dl-cepage" placeholder="Cabernet…"',
  prix: 'inputmode="decimal"',
  note: 'inputmode="decimal"',
};
const hasList = (key) => LISTED.includes(key) || isCustomKey(key);
const listId = (key) => (isCustomKey(key) ? `dl-champ_${key}` : `dl-${key}`);
function fieldHtml(x, b) {
  const label = esc(x.label), value = esc(fieldValue(b, x.key));
  if (x.key === 'commentaire') return `<label>${label}<textarea name="commentaire" placeholder="Offerte par…, à ouvrir pour…">${value}</textarea></label>`;
  if (isCustomKey(x.key)) return `<label>${label}<input name="champ_${x.key}" list="${listId(x.key)}" value="${value}"></label>`;
  return `<label>${label}<input name="${x.key}" ${FIELD_ATTRS[x.key] || ''} value="${value}"></label>`;
}
function formDraft() {
  const f = $('form'); if (!f) return null;
  const { fields, champs } = splitChampValues(Object.fromEntries(new FormData(f).entries()));
  const d = { ...fields, champs };
  d.couleur = f.querySelector('.chip.on')?.dataset.couleur || 'rouge';
  d._touched = f.dataset.colorTouched === '1';
  d._hand = f.dataset.hand || ''; d._auto = f.dataset.auto || ''; d._voice = $('voiceText')?.value || '';
  Object.assign(d, correctionDraft(f));
  return d;
}
function redrawForm(d) {
  const scroll = $('sheetBody').scrollTop;
  showForm($('form').dataset.id, { ...d, photo: draftPhoto });
  $('sheetBody').scrollTop = scroll;
}
export const reselect = () => !selected ? closeSheet()
  : parseId(selected.id).u && bottleAt(selected.id) ? selectBottle(selected.id)
  : selected.caseId && racks[selected.key]?.isCases ? showCase(selected.caseId)
  : selected.caseId ? closeSheet()
  : selectSlot(selected.key, selected.c, selected.r);
export const setChip = (couleur) => $('chips')?.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c.dataset.couleur === couleur));

export function prefillFromKnown(form) {
  const id = form.dataset.id, year = form.elements.millesime?.value || '';
  const known = findKnownWine(allBottles().filter((x) => x.id !== id), form.elements.nom?.value, year);
  if (!known) return;
  const inherit = inheritableFields(known, year);
  for (const key of inheritableCustomKeys(getFiche())) inherit[`champ_${key}`] = fieldValue(known, key);
  let n = 0;
  for (const k of Object.keys(inherit)) {
    const el = form.elements[k]; if (k !== 'couleur' && el && inherit[k] && !el.value.trim()) { el.value = inherit[k]; n++; }
  }
  if (inherit.couleur && !form.dataset.colorTouched && !bottleAt(id)) { setChip(inherit.couleur); n++; }
  if (n) toast(`Infos reprises de « ${nameOf(known)} »`);
}

const SUGGEST_DELAY_MS = 120;
const BLUR_HIDE_MS = 300;
const SMALL_VIEW_PX = 520;
const SUGGEST_ROWS = 6;
const SUGGEST_ROWS_SMALL = 4;
let suggestSeq = 0;
let suggested = [];
const formName = (key) => (isCustomKey(key) ? `champ_${key}` : key);
const isNomInput = (el) => el?.name === 'nom' && el.form?.id === 'form';

export function hideSuggest() {
  suggestSeq++; suggested = [];
  const ul = $('suggest'); if (!ul) return;
  ul.hidden = true; ul.innerHTML = '';
}
function bringNomToTop(form) {
  const label = form.elements.nom?.closest('label'), body = $('sheetBody');
  if (label) body.scrollTop += label.getBoundingClientRect().top - body.getBoundingClientRect().top;
}
function showSuggest(form, text) {
  const fiche = getFiche(), id = form.dataset.id;
  const small = (globalThis.visualViewport?.height ?? window.innerHeight) < SMALL_VIEW_PX;
  const found = suggestionList(allBottles().filter((x) => x.id !== id), getCatalogue(), text, fiche, small ? SUGGEST_ROWS_SMALL : SUGGEST_ROWS);
  if (!found.length) return hideSuggest();
  suggested = found;
  const ul = $('suggest'), opening = ul.hidden;
  ul.innerHTML = found.map((entry, i) => {
    const { title, detail } = suggestionRow(entry, fiche);
    return `<li><button type="button" data-sug="${i}"><b>${esc(title)}</b>${detail ? `<small>${esc(detail)}</small>` : ''}</button></li>`;
  }).join('');
  ul.hidden = false;
  if (opening) bringNomToTop(form);
}
function scheduleSuggest(input) {
  const form = input.form, text = input.value;
  if (form.dataset.edit) return;
  if (norm(text).replace(/[^a-z0-9]/g, '').length < 2) return hideSuggest();
  const seq = ++suggestSeq;
  setTimeout(() => { if (seq === suggestSeq && $('form') === form && document.activeElement === input) showSuggest(form, text); }, SUGGEST_DELAY_MS);
}
function acceptSuggestion(i) {
  const entry = suggested[i], form = $('form'); if (!entry || !form) return;
  const fiche = getFiche(), values = {};
  for (const el of form.elements) if (el.name) values[el.name.replace(/^champ_(?=x)/, '')] = el.value;
  const { fields, couleur } = fillPlan(entry, fiche, { values, couleurTouched: !!form.dataset.colorTouched || !!bottleAt(form.dataset.id) });
  hideSuggest();
  const auto = (form.dataset.auto || '').split(',').filter(Boolean);
  for (const [key, value] of Object.entries(fields)) {
    const el = form.elements[formName(key)]; if (!el) continue;
    el.value = value; el.classList.add('filled'); setTimeout(() => el.classList.remove('filled'), 1500);
    dropCorrection(form, key);
  }
  form.dataset.auto = auto.filter((k) => !Object.keys(fields).map(formName).includes(k)).join(',');
  if (couleur) setChip(couleur);
  form.dataset.picked = fields.nom;
  toast(`Infos reprises de « ${suggestionRow(entry, fiche).title} »`);
  const all = [...form.elements], after = all.slice(all.indexOf(form.elements.nom) + 1);
  const next = after.find((el) => el.name && !['hidden', 'submit', 'button'].includes(el.type) && !el.value.trim());
  if (next) next.focus(); else form.elements.nom.blur();
}
$('sheetBody').addEventListener('input', (e) => { if (isNomInput(e.target)) scheduleSuggest(e.target); });
$('sheetBody').addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isNomInput(e.target) && !$('suggest')?.hidden) { e.preventDefault(); hideSuggest(); }
});
$('sheetBody').addEventListener('focusout', (e) => {
  if (!isNomInput(e.target) && !e.target.closest?.('#suggest')) return;
  setTimeout(() => {
    const ul = $('suggest'), now = document.activeElement;
    if (ul && !ul.hidden && !ul.contains(now) && !isNomInput(now)) hideSuggest();
  }, BLUR_HIDE_MS);
});
for (const type of ['pointerdown', 'mousedown']) $('sheetBody').addEventListener(type, (e) => { if (e.target.closest?.('#suggest')) e.preventDefault(); });

$('sheetBody').addEventListener('click', async (e) => {
  const sug = e.target.closest('[data-sug]');
  if (sug) { acceptSuggestion(+sug.dataset.sug); return; }
  const styleChip = e.target.closest('[data-style]');
  if (styleChip) { pickStyle(styleChip); return; }
  const tstep = e.target.closest('[data-tstep]');
  if (tstep) { stepTool(tstep); return; }
  const chip = e.target.closest('[data-couleur]');
  if (chip) { setChip(chip.dataset.couleur); $('form').dataset.colorTouched = '1'; markHand($('form'), 'couleur'); return; }
  const step = e.target.closest('[data-step]');
  if (step) { const el = $('form').elements.quantite; el.value = clamp(qty({ quantite: el.value }) + (+step.dataset.step), 1, 99); markHand($('form'), 'quantite'); return; }
  const row = e.target.closest('[data-goto]');
  if (row) { goTo(row.dataset.goto, row.dataset.ids); return; }
  const hl = e.target.closest('[data-hl]');
  if (hl) { setHighlight(hl.dataset.hl.split(',')); return; }
  const act = e.target.closest('[data-act]')?.dataset.act; if (!act) return;
  const id = selected?.id, b = id && bottleAt(id);
  if (['add', 'edit', 'remove', 'drink', 'copy', 'move'].includes(act) && (!id || (act !== 'add' && !b))) return closeSheet();
  if (act === 'add' || act === 'edit') showForm(id);
  else if (act === 'cancel') reselect();
  else if (act === 'photo') $('photoInput').click();
  else if (act === 'nophoto') { const d = formDraft(); draftPhoto = null; redrawForm(d); }
  else if (act === 'scan') runScan();
  else if (act === 'voice') { if (voice) stopVoice(true); else startVoice(); }
  else if (act === 'voice-text') runVoice({ text: $('voiceText')?.value || '' });
  else if ((act === 'drink' || act === 'remove') && parseId(id).u) {
    if (!await ask(`Retirer « ${nameOf(b)} » de la cave ? Sa fiche sera supprimée, et les bouteilles posées dessus descendront d'une place.`, 'Retirer')) return;
    if (await removeBottles([id], 'Bouteille retirée')) { if (racks[parseId(id).k]?.isCases) showCase(caseIdOf(id)); else closeSheet(); }
  }
  else if (act === 'move-case') {
    const caseId = selected?.caseId, n = caseId ? pileOf(allBottles(), caseId).length : 0; if (!n) return;
    mode = { type: 'move-case', from: caseId, n };
    $('bannerQty').hidden = true; updateBanner(); $('banner').hidden = false; closeSheet();
  }
  else if (act === 'clear-case') {
    const caseId = selected?.caseId, pile = caseId ? pileOf(allBottles(), caseId) : [], lost = caseId && bottleAt(caseId);
    const n = pile.length + (lost ? qty(lost) : 0); if (!n) return;
    if (!await ask(`Vider cette case ? ${n} bouteille${n > 1 ? 's seront retirées' : ' sera retirée'} de la cave.`, 'Vider')) return;
    if (await removeBottles([...pile.map((b) => b.id).reverse(), ...(lost ? [lost.id] : [])], 'Case vidée')) showCase(caseId);
  }
  else if (act === 'lost-place') {
    const caseId = selected?.caseId, lost = caseId && bottleAt(caseId); if (!lost) return;
    const { put, remove } = placeLost(allBottles(), lost, capacityOf(caseId));
    if (!put.length) return toast('Cette case est pleine : retirez ou déplacez d\'abord des bouteilles');

    if (!await persistBatch(put, remove)) return;
    const recs = put.filter((b) => b.id !== lost.id), q = qty(lost), n = recs.length;
    refresh(); showCase(caseId, recs.map((b) => b.id)); saved(n < q ? `${n} rangées, ${q - n} encore à ranger` : `${n} bouteille${n > 1 ? 's rangées' : ' rangée'}`);
    offerUndoAction(n > 1 ? 'Bouteilles rangées' : 'Bouteille rangée', async () => {
      const u = undoPlaceLost([...records.values()], lost, { put, remove });
      if (!u) return toast('Annulation impossible : ces bouteilles ont été modifiées depuis');
      if (!await persistBatch(u.put, u.remove)) return;
      refresh(); if (selected?.caseId === caseId) showCase(caseId); saved('Annulé : bouteilles remises « à ranger »');
    });
  }
  else if (act === 'lost-remove') {
    const caseId = selected?.caseId, lost = caseId && bottleAt(caseId); if (!lost) return;
    if (!await ask(qty(lost) > 1 ? `Retirer ces ${qty(lost)} bouteilles « ${nameOf(lost) || 'Sans nom'} » de la cave ?` : `Retirer la bouteille « ${nameOf(lost) || 'Sans nom'} » de la cave ?`, 'Retirer')) return;
    if (!await deleteRecord(lost.id)) return;
    refresh(); showCase(caseId); offerUndo('Bouteilles retirées', [lost]);
  }
  else if (act === 'over-show') {
    const pile = selected?.caseId ? pileOf(allBottles(), selected.caseId) : []; if (pile.length) selectBottle(pile[pile.length - 1].id);
  }
  else if (act === 'drink' && qty(b) > 1) { const after = { ...b, quantite: qty(b) - 1 }; if (await saveRecord(after)) { refresh(); reselect(); offerUndo('Une bouteille de moins', [b], [after]); } }
  else if (act === 'drink' || act === 'remove') {
    if (!await ask(`Retirer « ${nameOf(b)} » de la cave ? Sa fiche sera supprimée.`)) return;
    if (!await deleteRecord(id)) return;
    refresh(); closeSheet(); offerUndo('Bouteille retirée', [b]);
  }
  else if (act === 'copy' || act === 'move') startMode(act, b);
  else if (act === 'inventory') showInventory();
  else if (act === 'config') showConfig();
  else if (act === 'layout') {
    if (!await leaveConfigForm('changer la disposition')) return;
    endMode(); showLayoutMenu();
  }
  else if (act === 'rack-add') { if (await leaveConfigForm('ajouter un casier')) showAddRack(); }
  else if (act === 'rack-remove') { const k = e.target.closest('[data-rack]')?.dataset.rack; if (await leaveConfigForm('retirer un casier')) await removeRack(k); }
  else if (act === 'open-rack') { const k = e.target.closest('[data-rack]')?.dataset.rack; if (racks[k]) { closeSheet(); showRack(k); } }
  else if (act === 'layout-entree' || act === 'layout-dimensions' || act === 'layout-casiers') { closeSheet(); startLayout(act.slice(7)); }
  else if (act === 'export') exportData();
  else if (act === 'import') $('importInput').click();
  else if (act === 'snapshots') showCopies();
  else if (act === 'snap-restore') await restoreCopy(e.target.closest('[data-snap]')?.dataset.snap);
  else if (act === 'install') showInstall();
  else if (act === 'menu') showMenu();
  else if (act === 'settings') showSettings();
  else if (act === 'config-focus') showConfig(e.target.closest('[data-rack]')?.dataset.rack);
  else if (act === 'adjust') {
    const k = e.target.closest('[data-rack]')?.dataset.rack;

    if (racks[k]?.isCases) { closeSheet(); endMode(); $('results').hidden = true; startAdjust(k); }
  }
  else if (act === 'rack-tools') { const k = e.target.closest('[data-rack]')?.dataset.rack; if (racks[k]) { showRack(k); showRackTools(k); } }
  else if (act === 'scan-settings') showScanSettings();
  else if (act === 'clear-col' || act === 'clear-row' || act === 'clear-rack') await clearPart(act);
  else if (act === 'soon') showSoon();
  else if (act === 'update-check') await checkForUpdate({ manual: true });
  else if (act === 'help') showWelcome();
  else if (act === 'welcome-ok') { setFlag(WELCOME_KEY); setFlag(EXCEL_NOTICE_KEY); closeSheet(); }
  else if (act === 'inv-filter') showInventory(e.target.closest('[data-color]')?.dataset.color || '');
  else if (act === 'scan-save') {
    const key = cleanApiKey($('scanKey').value);
    if (!key) return toast('Collez la clé en entier (elle fait une quarantaine de caractères)');
    try { setApiKey(key); } catch { return toast('Impossible d\'enregistrer la clé sur cet appareil'); }
    await checkScanKey(key, { keep: true });
  }
  else if (act === 'scan-test') {
    const key = cleanApiKey($('scanKey').value) || getApiKey();
    if (!key) return toast('Collez d\'abord la clé');
    await checkScanKey(key, { keep: key === getApiKey() });
  }
  else if (act === 'scan-clear') { if (await ask('Désactiver la lecture automatique et effacer la clé de cet appareil ?', 'Désactiver')) { clearApiKey(); showScanSettings(); } }
  else if (act === 'corr-list') showCorrectionsList();
  else if (act === 'corr-forget') {

    const row = memoryRows(getMemory())[+e.target.closest('[data-i]')?.dataset.i];
    if (!row) return showCorrectionsList();
    if (!await ask(forgetQuestion(row), 'Oublier')) return;
    if (!saveMemory(forget(getMemory(), row.champ, row.entendu))) return toast('Impossible d\'enregistrer sur cet appareil : la correction est gardée');
    showCorrectionsList();
  }
  else if (act === 'demo' && DEV) {

    const real = realRecordCount([...records.values()]);
    if (real && !await ask(`Vous avez déjà ${real} vraie(s) fiche(s). Des bouteilles d'exemple vont se mélanger aux vôtres dans la cave.\n\nVos fiches ne sont pas modifiées : les exemples ne vont que dans les places vides, et « Retirer les bouteilles d'exemple » les enlève toutes.`, 'Ajouter quand même')) return;
    await seedDemo(); refresh(); showSettings(); toast('Bouteilles d\'exemple ajoutées');
  }
  else if (act === 'cleardemo') {
    const n = totalBottles([...records.values()].filter((b) => b.demo));
    if (!await ask(`Retirer les ${n} bouteille(s) d'exemple ? Vos vraies fiches ne sont pas touchées.`, 'Retirer')) return;
    const removed = await clearDemo(); refresh(); showSettings();
    if (removed.length) offerUndo('Exemples retirés', removed);
  }
});

$('sheetBody').addEventListener('change', (e) => {
  if (e.target.form?.id !== 'form' || !['nom', 'millesime'].includes(e.target.name)) return;
  if (e.target.name === 'nom' && e.target.value === e.target.form.dataset.picked) return;
  prefillFromKnown(e.target.form);
});
$('sheetBody').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (e.target.id === 'form') {
    const id = e.target.dataset.id, old = bottleAt(id), more = e.submitter?.value === 'more';
    const d = Object.fromEntries(Object.entries(formDraft()).filter(([k]) => !k.startsWith('_')));
    for (const k in d) if (k !== 'champs') d[k] = String(d[k]).trim();
    d.champs = Object.fromEntries(Object.entries(d.champs).map(([k, v]) => [k, String(v).trim()]));
    if (!d.nom) return toast('Indiquez au moins le nom');
    const snap = correctionSnapshot(e.target);
    if (isCasesRack(parseId(id).k)) { await submitCaseForm(id, d, more, snap); return; }
    const rec = { ...old, ...d, champs: mergeChamps(old?.champs, d.champs), quantite: qty(d), id, photo: draftPhoto, ajout: old?.ajout || Date.now() };
    delete rec.vide; delete rec.demo; if (rec.champs === undefined) delete rec.champs;
    if (!await saveRecord(rec)) return;
    learnFromSave(snap, rec);
    refresh(); const { k, c, r } = parseId(id); selectSlot(k, c, r); saved('Fiche enregistrée');
    if (more) startMode('copy', rec);
  } else if (e.target.id === 'configForm') {
    const d = Object.fromEntries(new FormData(e.target).entries()), racksIn = {};

    for (const k of Object.keys(rk)) racksIn[k] = { ...rk[k], style: d[`${k}_style`], cols: d[`${k}_cols`], rows: d[`${k}_rows`], nom: d[`${k}_nom`] ?? rk[k].nom };

    const next = normalizeConfig({ ...config, nom: (d.nom || '').trim(), racks: racksIn });

    const p = stepProblem(config, next);
    if (p) {
      if (await choose(`${problemText(p, next)}. Agrandissez la cave ou déplacez le casier (« Changer la disposition »).`, { ok: 'Changer la disposition', cancel: 'Retour' }) === 'ok') { endMode(); showLayoutMenu(); }
      return;
    }
    if (!await confirmConfigChange(next)) return;
    try { writeConfig(next); } catch { return toast('Impossible d\'enregistrer le réglage sur cet appareil (stockage bloqué)'); }
    location.reload();
  } else if (e.target.id === 'rackAddForm') {

    const d = Object.fromEntries(new FormData(e.target).entries()), key = newRackKey(config, [...records.keys()]);
    const rack = normalizeConfig({ ...config, racks: { [key]: { style: d.NEW_style, cols: d.NEW_cols, rows: d.NEW_rows, nom: d.NEW_nom, px: 0, pz: 0, dir: '+x', flip: false } } }).racks[key];
    const spot = findFreeSpot(config, rack, key);
    if (!spot) {
      if (await choose('Pas de place libre pour ce casier. Agrandissez la cave ou déplacez un casier (« Changer la disposition »), ou choisissez un casier plus petit.', { ok: 'Changer la disposition', cancel: 'Retour' }) === 'ok') showLayoutMenu();
      return;
    }
    closeSheet(); endMode(); startLayout('casiers', { add: { key, rack: { ...rack, ...spot } } });
  }
});
async function leaveConfigForm(what) {
  const f = $('configForm'); if (!f) return true;
  const changed = (f.elements.nom.value.trim() || config.nom) !== config.nom
    || Object.keys(rk).some((k) => ['style', 'cols', 'rows'].some((x) => String(f.elements[`${k}_${x}`]?.value ?? '') !== String(rk[k][x]))
      || (f.elements[`${k}_nom`]?.value ?? '').trim() !== (rk[k].nom || ''));
  return !changed || ask(`Vos changements de cet écran (texte au sol, casiers) ne sont pas encore appliqués. Les abandonner pour ${what} ?`, 'Les abandonner', 'Rester ici');
}

async function submitCaseForm(id, d, more, snap) {
  const wineWith = (champs) => wineOf({ ...d, champs, photo: draftPhoto });
  if (!parseId(id).u) {
    const wine = wineWith(mergeChamps(undefined, d.champs));
    const n = qty(d), added = await addToCase(id, wine, n); if (!added) return;
    learnFromSave(snap, wine);
    refresh(); showCase(id, added.map((b) => b.id)); saved(n > 1 ? `${n} bouteilles ajoutées` : 'Bouteille ajoutée');
    if (more) startMode('copy', added[0]);
    return;
  }
  const old = bottleAt(id); if (!old) return closeSheet();
  const champs = mergeChamps(old.champs, d.champs), rec = { ...old, ...wineWith(champs), id, pile: old.pile };
  delete rec.demo; if (!champs) delete rec.champs;
  const champEdits = champsChanges(old.champs, rec.champs);
  const changed = WINE_FIELDS.filter((f) => (f === 'champs' ? Object.keys(champEdits).length > 0 : (rec[f] ?? '') !== (old[f] ?? '')));
  const twins = pileOf(allBottles(), caseIdOf(id)).filter((x) => x.id !== id && norm(nameOf(x)) === norm(nameOf(old)) && (x.millesime || '') === (old.millesime || ''));
  let others = [];
  if (changed.length && twins.length && await ask(`Appliquer aussi ces changements aux ${twins.length} autre${twins.length > 1 ? 's' : ''} bouteille${twins.length > 1 ? 's' : ''} identique${twins.length > 1 ? 's' : ''} (même vin, même millésime) de cette case ?`, 'Oui, à toutes', 'Non, celle-ci')) {
    others = twins.map((x) => {
      const y = { ...x }; for (const f of changed) y[f] = f === 'champs' ? mergeChamps(x.champs, champEdits) : rec[f];
      if (y.champs === undefined) delete y.champs; delete y.demo; return y;
    });
  }
  if (!await persistBatch([rec, ...others], [])) return;
  learnFromSave(snap, rec);
  refresh(); selectBottle(id); saved(others.length ? `${others.length + 1} fiches enregistrées` : 'Fiche enregistrée');
  if (more) startMode('copy', rec);
}

$('photoInput').addEventListener('change', async (e) => {
  const file = e.target.files[0]; e.target.value = ''; if (!file || !$('form')) return;
  try {
    const d = formDraft();
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); }));
    const s = Math.min(1, 900 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    draftPhoto = c.toDataURL('image/jpeg', 0.78);
    redrawForm(d);
  } catch { return toast('Impossible de lire cette photo'); }
  runScan();
});

function startMode(type, b) {
  if (!b) return;
  mode = { type, source: { ...b }, added: 0 };
  $('bannerQty').hidden = type !== 'copy';
  updateBanner(); $('banner').hidden = false; closeSheet();
}
function updateBanner() {
  if (!mode) return;

  $('bannerDone').textContent = mode.type === 'move-case' ? 'Annuler' : 'Terminé';
  if (mode.type === 'move-case') { $('bannerText').textContent = `Touchez la case où déplacer ${mode.n > 1 ? `ces ${mode.n} bouteilles` : 'cette bouteille'}`; return; }
  const nom = nameOf(mode.source) || 'cette bouteille';
  $('bannerText').textContent = mode.type === 'copy'
    ? `Touchez chaque emplacement où ranger aussi « ${nom} »${mode.added ? ` (${mode.added} ajouté${mode.added > 1 ? 's' : ''})` : ''}`
    : `Touchez le nouvel emplacement de « ${nom} »`;
  $('bannerQtyVal').textContent = qty(mode.source);
}
function endMode() { mode = null; $('banner').hidden = true; }

async function moveCaseTo(to, inCases) {
  if (!inCases) return toast('Touchez une case maçonnée : dans un casier métallique, chaque place n\'a qu\'une bouteille');
  const from = mode.from;
  if (to === from) return toast('C\'est la même case : touchez la case d\'arrivée');
  const all = allBottles(), src = pileOf(all, from), dst = pileOf(all, to);
  if (!src.length) { endMode(); return toast('Cette case est vide'); }
  const capFrom = capacityOf(from), capTo = capacityOf(to), n = src.length, s = (k) => (k > 1 ? 's' : '');
  let how = 'stack';
  if (dst.length) {
    const free = Math.max(0, capTo - dst.length), canStack = n <= free, canSwap = n <= capTo && dst.length <= capFrom;
    if (!canStack && !canSwap) return toast(`Pas assez de place dans cette case (${free} place${s(free)} libre${s(free)}) : choisissez-en une autre`);
    const msg = `Cette case contient déjà ${dst.length} bouteille${s(dst.length)}.\n\n`
      + (canStack ? `Empiler : vos ${n} bouteille${s(n)} vont par-dessus.` : `Pas assez de place pour empiler (${free} place${s(free)} libre${s(free)} pour ${n} bouteille${s(n)}).`)
      + (canSwap ? '\nÉchanger : chaque case prend le contenu de l\'autre.' : '\nÉchange impossible : un des deux contenus ne tient pas dans l\'autre case.');
    const labels = canStack && canSwap ? { ok: 'Empiler', alt: 'Échanger les deux cases' } : { ok: canStack ? 'Empiler' : 'Échanger les deux cases' };
    const choice = await choose(msg, labels);
    if (!choice) return;
    how = (choice === 'alt' || !canStack) ? 'swap' : 'stack';
  }
  let op;
  try { op = moveCase(allBottles(), from, to, how, { capFrom, capTo }); } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    return toast(`Cette case n'a que ${e.cause.free} place${s(e.cause.free)} libre${s(e.cause.free)} pour ${e.cause.need} bouteille${s(e.cause.need)}`);
  }
  if (!await persistBatch(op.put, op.remove)) return;
  endMode(); refresh();
  showCase(to, op.put.filter((b) => caseIdOf(b.id) === to).map((b) => b.id));
  const lost = bottleAt(from) ? ' (les bouteilles « à ranger » restent dans l\'ancienne case)' : '';
  const label = how === 'swap' ? 'Cases échangées' : `${n} bouteille${s(n)} déplacée${s(n)}`;
  saved(label + lost);
  offerUndoAction(label, async () => {
    const u = undoMoveCase(allBottles(), op);
    if (!u) return toast('Annulation impossible : une des deux cases a changé depuis');
    if (!await persistBatch(u.put, u.remove)) return;
    refresh(); if ([from, to].includes(selected?.caseId)) showCase(from);
    saved('Annulé : les cases sont comme avant');
  });
}
$('bannerDone').onclick = endMode;

$('banner').addEventListener('click', (e) => {
  const s = e.target.closest('[data-bstep]'); if (!s || !mode) return;
  mode.source.quantite = clamp(qty(mode.source) + (+s.dataset.bstep), 1, 99); updateBanner();
});
