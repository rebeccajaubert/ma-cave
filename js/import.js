import { MAX_CUSTOM, asideText, canInflate, columnSamples, esc, guessPlan, hasStockInfo, importErrorMessage, importPreview, importReplacedMessage, importResultMessage, inflateRaw, keptText, layoutAfterUndo, replaceQuestion, rolePickerOptions, setColumnRole, stockSummary, winesText, withGuessedSheets, withoutRepeats } from './lib.js';
import { MAX_FILE, SheetFileError, readSpreadsheet } from './xlsx.js';
import { analyseStructure, getApiKey, scanErrorMessage } from './scan.js';
import { addToCatalogue, catalogueCount, catalogueLoaded, clearCatalogue, getCatalogue, removeFromCatalogue, replaceCatalogue, updateCatalogue } from './catalogue.js';
import { getFiche, saveFiche } from './fiche.js';
import { closeSheet, openSheet } from './sheet.js';
import { offerUndoAction } from './undo.js';
import { $, EXCEL_NOTICE_KEY, EXCEL_TRIED_KEY, WELCOME_KEY, ask, setFlag, toast } from './util.js';
import { TYPES } from './data.js';

const { Uint8Array: Bytes } = globalThis;
const TITLE = 'Importer mon fichier';
const NOTHING_IMPORTED = 'rien n\'a été importé.';
const ALREADY = 'Ces vins sont déjà dans votre catalogue.';

let job = null;
let importing = false;

const UNAVAILABLE = 'Le catalogue n\'est pas disponible sur ce téléphone pour le moment (stockage bloqué). L\'import est impossible.';

export function startExcelImport() {
  if (!catalogueLoaded()) { showMessage('err', UNAVAILABLE, ''); return; }
  setFlag(EXCEL_NOTICE_KEY);
  $('excelInput').click();
}

const isZip = (bytes) => bytes[0] === 0x50 && bytes[1] === 0x4b;

async function readSheets(file) {
  if (file.size > MAX_FILE) throw new SheetFileError('size');
  const bytes = new Bytes(await file.arrayBuffer());
  if (isZip(bytes) && !canInflate()) throw new SheetFileError('unzip');
  return (await readSpreadsheet(bytes, file.name, inflateRaw)).sheets;
}

function busyHtml(text, extra = '') {
  return `<div id="excelBusy"><p class="scan busy">${esc(text)}</p>${extra}</div>`;
}

function showMessage(kind, text, buttons) {
  openSheet(TITLE, `<div id="excelMessage"><p class="scan ${kind}">${esc(text)}</p>
    <div class="btns">${buttons}<button class="btn block" data-act="excel-cancel">Fermer</button></div></div>`, true);
}

const retryButton = '<button class="btn primary block" data-act="excel-start">Choisir un autre fichier</button>';
const catalogueButton = '<button class="btn block" data-act="catalogue">Voir mon catalogue</button>';
const inventoryButton = '<button class="btn primary block" data-act="stock">Ouvrir mon inventaire</button>';

$('excelInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  setFlag(EXCEL_TRIED_KEY);
  const mine = { name: file.name, sheets: null, plan: null, refused: new Set(), aiNote: '', keyless: !getApiKey(), view: null, scroll: 0, detail: false };
  job = mine;
  openSheet(TITLE, busyHtml('Je lis votre fichier…'), true);
  try {
    mine.sheets = await readSheets(file);
    if (job !== mine || !$('excelBusy')) { release(mine); return; }
    await analyse(mine);
  } catch (err) {
    if (!(err instanceof SheetFileError)) console.warn(err);
    if (job === mine && $('excelBusy')) showMessage('err', importErrorMessage(err instanceof SheetFileError ? err.kind : 'format'), retryButton);
  }
});

function release(mine) {
  if (job === mine) job = null;
  mine.sheets = null;
}

async function analyse(mine) {
  const key = getApiKey();
  mine.keyless = !key;
  if (!key) { mine.plan = guessPlan(mine.sheets); showConfirm(); return; }
  openSheet(TITLE, busyHtml('Je regarde votre fichier…',
    '<p class="help">Pour comprendre votre fichier, les noms des feuilles, les noms de colonnes et quelques lignes sont envoyés à Google.</p><div class="btns"><button class="btn block" data-act="excel-noai">Sans l\'IA</button></div>'), true);
  let plan = null, note = '';
  try {
    plan = await analyseStructure({ sheets: mine.sheets, apiKey: key });
  } catch (err) {
    note = scanErrorMessage(err, 'excel');
  }
  if (mine.plan) return;
  if (job !== mine || !$('excelBusy')) { release(mine); return; }
  const guess = guessPlan(mine.sheets);
  mine.plan = plan ? withoutRepeats(mine.sheets, withGuessedSheets(plan, guess)) : guess;
  mine.aiNote = plan ? '' : note || scanErrorMessage(null, 'excel');
  showConfirm();
}

function skipAi() {
  if (!job?.sheets || job.plan) return;
  job.plan = guessPlan(job.sheets);
  showConfirm();
}

function computeView() {
  job.view = importPreview({ sheets: job.sheets, plan: job.plan, refused: job.refused, fiche: getFiche(), catalogueIds: getCatalogue().map((e) => e.id) });
}

function sheetRow(s, i, use, count) {
  return `<label class="xl-check"><input type="checkbox" data-act="excel-sheet" data-sheet="${i}"${use ? ' checked' : ''}>
    <span><b>${esc(s.name)}</b><small>${esc(count ? winesText(count) : 'aucun vin reconnu')}</small></span></label>`;
}

function columnRow(c) {
  const field = c.custom ? `<label class="xl-check small"><input type="checkbox" data-act="excel-field" data-col="${c.i}"${c.state === 'refused' ? '' : ' checked'}><span>Ajouter à la fiche</span></label>` : '';
  return `<div class="xl-col ${esc(c.state)}"><div class="xl-col-head"><div class="xl-col-t"><b>${esc(c.source)}</b><span>${esc(c.text)}</span></div>
    <button type="button" class="btn" data-act="excel-role" data-col="${c.i}">Changer</button></div>${field}</div>`;
}

function columnList(title, columns) {
  return columns.length ? `<h3>${title}</h3><div class="list xl-list">${columns.map(columnRow).join('')}</div>` : '';
}

function previewRow(p) {
  return `<div class="row"><span class="main"><div class="n">${esc(p.title)}</div>${p.detail ? `<div class="s">${esc(p.detail)}</div>` : ''}</span></div>`;
}

const IMPORTED = ['standard', 'new', 'existing', 'stock'];

function exampleRow(r) {
  const css = TYPES[r.couleur]?.css;
  return `<div class="row"><span class="dot${css ? '' : ' blank'}"${css ? ` style="background:${css}"` : ''} aria-hidden="true"></span>
    <span class="main"><div class="n">${esc(r.title)}</div>${r.detail ? `<div class="s">${esc(r.detail)}</div>` : ''}</span>${r.count === '' ? '' : `<span class="y">×${esc(r.count)}</span>`}</div>`;
}

function importButtons(count) {
  const cancel = '<button type="button" class="btn block" data-act="excel-cancel">Annuler</button>';
  if (!count) return `<div class="btns">${cancel}</div>`;
  const have = catalogueCount();
  if (!have) return `<div class="btns"><button type="button" class="btn primary block" data-act="excel-import" data-mode="add">Importer</button>${cancel}</div>`;
  return `<p class="help">Vous avez déjà ${esc(winesText(have))} dans votre inventaire.</p>
    <div class="btns"><button type="button" class="btn primary block" data-act="excel-import" data-mode="replace">Remplacer mon inventaire par ce fichier</button>
    <button type="button" class="btn block" data-act="excel-import" data-mode="add">Ajouter seulement les nouveaux vins</button>${cancel}</div>`;
}

function simpleHtml() {
  const v = job.view, count = v.wines.length;
  const aside = asideText(v.setAside);
  return `<div id="excelConfirm" class="xl-simple">
    ${job.aiNote ? `<p class="xl-note">${esc(job.aiNote)}</p>` : ''}
    <p class="xl-sum">${esc(v.headline)}</p>
    ${count ? `<div class="list xl-preview">${v.examples.map(exampleRow).join('')}</div>
    <p class="help">${esc(keptText(v.keptLabels))}</p>` : '<p class="scan err">Je n\'ai trouvé aucun vin. Touchez « Corriger ce que j\'ai compris » pour cocher la feuille de vos vins.</p>'}
    ${aside ? `<p class="help">${esc(aside)}</p>` : ''}
    ${importButtons(count)}
    <div class="btns"><button type="button" class="btn block" data-act="excel-detail">Corriger ce que j'ai compris</button></div>
  </div>`;
}

function detailHtml() {
  const v = job.view, count = v.wines.length;
  const columns = v.columns.map((c, i) => ({ ...c, i }));
  const full = columns.filter((c) => c.state === 'full').map((c) => c.source);
  const back = '<div class="btns"><button type="button" class="btn primary block" data-act="excel-simple">Retour au résumé</button></div>';
  return `<div id="excelConfirm" class="xl-detail">
    <p class="xl-sum">${esc(v.summary)}</p>
    ${count ? `<h3>Par exemple</h3>
    <div class="list xl-preview">${v.preview.map(previewRow).join('')}</div>
    <p class="xl-name">${esc(v.nameRule)}</p>` : ''}
    ${back}
    <h3>Les feuilles du fichier</h3>
    <p class="help small">Cochez seulement les feuilles qui listent les vins que vous avez aujourd'hui.</p>
    <div class="list xl-list">${job.sheets.map((s, i) => sheetRow(s, i, !!v.plan.sheets[i]?.use, v.perSheet[i])).join('')}</div>
    ${columns.length ? '<p class="help small">Touchez « Changer » si une colonne est mal comprise.</p>' : ''}
    ${columnList('Les colonnes importées', columns.filter((c) => IMPORTED.includes(c.state)))}
    ${full.length ? `<p class="help warn">Ignorées : trop de champs (${MAX_CUSTOM} champs ajoutés au plus) : ${esc(full.join(', '))}.</p>` : ''}
    ${columnList('Les colonnes non importées', columns.filter((c) => !IMPORTED.includes(c.state)))}
    ${job.keyless ? '<p class="help small">Astuce : avec la lecture automatique (clé Google), je comprends mieux les fichiers inhabituels.</p>' : ''}
    ${back}
  </div>`;
}

const confirmHtml = () => (job.detail ? detailHtml() : simpleHtml());

function showConfirm(scroll = 0) {
  computeView();
  openSheet(job.detail ? 'Corriger ce que j\'ai compris' : 'Voici ce que j\'ai compris', confirmHtml(), true);
  $('sheetBody').scrollTop = scroll;
}

function setDetail(on) {
  if (!job?.view) return;
  job.detail = on;
  showConfirm();
}

function redrawConfirm() {
  if (!$('excelConfirm')) return;
  showConfirm($('sheetBody').scrollTop);
}

function toggleSheet(i, use) {
  job.plan = { ...job.plan, sheets: job.plan.sheets.map((s, k) => (k === i ? { ...s, use } : s)) };
  redrawConfirm();
}

function toggleField(i, on) {
  const c = job.view.columns[i];
  if (!c) return;
  if (on) job.refused.delete(c.header);
  else job.refused.add(c.header);
  redrawConfirm();
}

function showRolePicker(i) {
  const c = job?.view?.columns[i];
  if (!c) return;
  job.scroll = $('sheetBody').scrollTop;
  const samples = columnSamples(job.sheets, job.plan, c.source);
  const current = (o) => o.role === c.role && (o.role !== 'custom' || o.header === c.header);
  const label = (o) => (o.role === 'custom' && !o.header ? `Nouveau champ « ${c.source} »` : o.label);
  const buttons = rolePickerOptions(getFiche()).map((o, k) =>
    `<button type="button" class="btn block${current(o) ? ' primary' : ''}" data-act="excel-pick" data-col="${i}" data-opt="${k}"${current(o) ? ' aria-current="true"' : ''}>${esc(label(o))}</button>`).join('');
  openSheet(`Colonne « ${c.source} »`, `<div id="excelRoles">
    <p class="help">Que contient cette colonne ?${samples.length ? ` Par exemple : ${esc(samples.join(' · '))}` : ''}</p>
    <div class="btns">${buttons}</div>
    <div class="btns"><button type="button" class="btn block" data-act="excel-back">Retour</button></div></div>`, true);
}

function pickRole(i, k) {
  const c = job?.view?.columns[i], o = rolePickerOptions(getFiche())[k];
  if (!c || !o) return;
  job.refused.delete(c.header);
  if (o.role === 'custom') job.refused.delete(o.header || c.source);
  job.plan = setColumnRole(job.plan, c.source, o.role, o.role === 'custom' ? o.header || c.source : '');
  showConfirm(job.scroll);
}

async function runImport(mode) {
  if (importing || !job?.view) return;
  const v = importPreview({ sheets: job.sheets, plan: job.plan, refused: job.refused, fiche: getFiche(), catalogueIds: getCatalogue().map((e) => e.id), importId: `excel-${Date.now()}`, now: Date.now() });
  if (!v.records.length) return;
  if (!catalogueLoaded()) { showMessage('err', `Le catalogue n'a pas pu être ouvert sur cet appareil : ${NOTHING_IMPORTED} Fermez l'application puis rouvrez-la.`, ''); return; }
  const replacing = mode === 'replace' && catalogueCount() > 0;
  if (!replacing && !v.fresh && !v.records.some(hasStockInfo)) { showMessage('ok', ALREADY, catalogueButton); return; }
  importing = true;
  try {
    if (replacing && !await askReplace(v)) return;
    for (const btn of $('sheetBody').querySelectorAll('[data-act="excel-import"]')) { btn.disabled = true; btn.textContent = 'Import en cours…'; }
    await (replacing ? saveReplace(v) : saveImport(v));
  } finally {
    importing = false;
  }
}

const uniqueCount = (records) => new Set(records.map((r) => r.id)).size;

function askReplace(v) {
  const cat = getCatalogue();
  const haveCounts = stockSummary(cat).unknown < cat.length;
  return ask(replaceQuestion({ have: cat.length, coming: uniqueCount(v.records), counted: v.counted, haveCounts }), 'Remplacer');
}

async function saveReplace(v) {
  const previous = getFiche(), before = [...getCatalogue()];
  if (v.layoutChanged && !saveFiche(v.fiche)) { showMessage('err', `Impossible d'enregistrer sur cet appareil (stockage bloqué) : ${NOTHING_IMPORTED}`, ''); return; }
  const savedLayout = JSON.stringify(getFiche());
  const putBack = () => { if (v.layoutChanged && JSON.stringify(getFiche()) === savedLayout) saveFiche(previous); };
  const undoLayout = () => { if (v.layoutChanged && JSON.stringify(getFiche()) === savedLayout) saveFiche(layoutAfterUndo(previous, getFiche())); };
  if (!await replaceCatalogue(v.records)) { putBack(); showMessage('err', `Le catalogue n'a pas pu être enregistré (stockage plein ou bloqué) : ${NOTHING_IMPORTED}`, ''); return; }
  job = null;
  const now = getCatalogue();
  const message = importReplacedMessage(now.length, stockSummary(now).bottles, uniqueCount(v.records) - now.length);
  showMessage('ok', message, `${inventoryButton}${catalogueButton}`);
  toast(message);
  offerUndoAction('Inventaire remplacé', async () => {
    if (!await replaceCatalogue(before)) { toast('Annulation impossible : le catalogue n\'a pas pu être modifié'); return; }
    undoLayout();
    toast('Inventaire remis comme avant');
    if ($('catalogueScreen')) showCatalogue();
  });
}

async function saveImport(v) {
  const previous = getFiche(), before = new Set(getCatalogue().map((e) => e.id));
  if (v.layoutChanged && !saveFiche(v.fiche)) { showMessage('err', `Impossible d'enregistrer sur cet appareil (stockage bloqué) : ${NOTHING_IMPORTED}`, ''); return; }
  const savedLayout = JSON.stringify(getFiche());
  const putBack = () => { if (v.layoutChanged && JSON.stringify(getFiche()) === savedLayout) saveFiche(previous); };
  const undoLayout = () => { if (v.layoutChanged && JSON.stringify(getFiche()) === savedLayout) saveFiche(layoutAfterUndo(previous, getFiche())); };
  const fresh = [...new Set(v.records.map((r) => r.id))].filter((id) => !before.has(id));
  const res = await addToCatalogue(v.records);
  if (!res) { putBack(); showMessage('err', `Le catalogue n'a pas pu être enregistré (stockage plein ou bloqué) : ${NOTHING_IMPORTED}`, ''); return; }
  const after = new Set(getCatalogue().map((e) => e.id));
  const added = fresh.filter((id) => after.has(id));
  if (!fresh.length && res.enriched) { showRefreshed(res, v, undoLayout); return; }
  if (!fresh.length) { putBack(); showMessage('ok', ALREADY, catalogueButton); return; }
  const result = importResultMessage(fresh.length, added.length);
  if (result.full) { putBack(); showMessage('err', result.text, catalogueButton); return; }
  job = null;
  const message = result.text;
  showMessage('ok', message, `${v.layoutChanged ? '<p class="help">Les colonnes choisies sont maintenant des champs de votre fiche (menu, « Réglages », « Ma fiche »).</p>' : ''}
    <p class="help">Quand vous écrirez un nom dans une fiche, je vous proposerai ces vins pour la remplir plus vite.</p>${inventoryButton}${catalogueButton}`);
  toast(message);
  offerUndoAction(`Import : ${winesText(added.length)}`, async () => {
    if (!await removeFromCatalogue(added)) { toast('Annulation impossible : le catalogue n\'a pas pu être modifié'); return; }
    undoLayout();
    toast('Import annulé');
    if ($('catalogueScreen')) showCatalogue();
  });
}

function showRefreshed(res, v, undoLayout) {
  const message = `${winesText(res.enriched)} mis à jour avec le nombre de bouteilles de votre fichier.`;
  showMessage('ok', message, `${inventoryButton}${catalogueButton}`);
  toast(message);
  offerUndoAction(`Import : ${winesText(res.enriched)} mis à jour`, async () => {
    if (!await updateCatalogue(res.previous)) { toast('Annulation impossible : le catalogue n\'a pas pu être modifié'); return; }
    undoLayout();
    toast('Import annulé');
  });
}

export function showCatalogue() {
  const n = catalogueCount();
  openSheet('Mon catalogue', `<div id="catalogueScreen">
    <p class="cave-sum">${esc(!catalogueLoaded() ? 'Catalogue indisponible' : n ? `${winesText(n)} dans le catalogue` : 'Le catalogue est vide')}</p>
    <p class="cave-note">Importez la liste de vos vins depuis un fichier Excel (.xlsx) ou CSV. Quand vous écrirez un nom dans une fiche, je vous proposerai ces vins pour la remplir plus vite. Aucune bouteille n'est ajoutée à la cave.</p>
    ${catalogueLoaded() ? '' : `<p class="cave-note warn">${esc(UNAVAILABLE)}</p>`}
    <div class="btns">${catalogueLoaded() ? `<button type="button" class="btn ${n ? '' : 'primary '}block" data-act="excel-start">${n ? 'Importer un autre fichier' : 'Importer mon fichier Excel'}</button>` : ''}
      ${n ? '<button type="button" class="btn primary block" data-act="stock">Ouvrir mon inventaire</button>' : ''}
      ${n ? '<button type="button" class="btn block" data-act="excel-clear">Vider le catalogue</button>' : ''}
      <button type="button" class="btn block" data-act="settings">Retour aux réglages</button></div></div>`, true);
  $('sheet').classList.add('cave');
}

async function emptyCatalogue() {
  const n = catalogueCount();
  if (!n) return;
  const what = n > 1 ? `les ${n} vins` : 'le vin';
  if (!await ask(`Retirer ${what} du catalogue ? Vos bouteilles et vos fiches ne sont pas touchées.`, 'Vider')) return;
  const kept = [...getCatalogue()];
  if (!await clearCatalogue()) { toast('Impossible de vider le catalogue (stockage plein ou bloqué)'); return; }
  if ($('catalogueScreen')) showCatalogue();
  offerUndoAction('Catalogue vidé', async () => {
    toast(await replaceCatalogue(kept) ? 'Catalogue remis' : 'Annulation impossible : le catalogue n\'a pas pu être modifié');
    if ($('catalogueScreen')) showCatalogue();
  });
}

function startFrom(btn) {
  if (btn.dataset.welcome) {
    setFlag(WELCOME_KEY);
    setFlag(EXCEL_NOTICE_KEY);
    closeSheet();
  }
  startExcelImport();
}

$('sheetBody').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  if (act === 'catalogue') showCatalogue();
  else if (act === 'excel-start') startFrom(btn);
  else if (act === 'excel-noai') skipAi();
  else if (act === 'excel-role') showRolePicker(+btn.dataset.col);
  else if (act === 'excel-pick') pickRole(+btn.dataset.col, +btn.dataset.opt);
  else if (act === 'excel-back') { if (job?.plan) showConfirm(job.scroll); }
  else if (act === 'excel-import') await runImport(btn.dataset.mode);
  else if (act === 'excel-detail') setDetail(true);
  else if (act === 'excel-simple') setDetail(false);
  else if (act === 'excel-clear') await emptyCatalogue();
  else if (act === 'excel-cancel') { job = null; closeSheet(); }
});

$('sheetBody').addEventListener('change', (e) => {
  const box = e.target.closest?.('#excelConfirm input[type="checkbox"]');
  if (!box || !job?.view) return;
  if (box.dataset.act === 'excel-sheet') toggleSheet(+box.dataset.sheet, box.checked);
  else if (box.dataset.act === 'excel-field') toggleField(+box.dataset.col, box.checked);
});
