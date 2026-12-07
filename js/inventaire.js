import { esc, nextCount, stockCount, stockDetail, stockList, stockRow, stockSummary, winesText } from './lib.js';
import { getCatalogue, catalogueLoaded, updateCatalogue } from './catalogue.js';
import { getFiche } from './fiche.js';
import { openSheet } from './sheet.js';
import { $, toast } from './util.js';
import { TYPES } from './data.js';

const PAGE = 40;
let shown = PAGE;

const bottlesText = (n) => `${n} ${n > 1 ? 'bouteilles' : 'bouteille'}`;

function rowHtml(e) {
  const r = stockRow(e, getFiche());
  return `<button type="button" class="row" data-act="stock-open" data-id="${esc(e.id)}"><span class="main"><div class="n">${esc(r.title || 'Sans nom')}</div>${r.detail ? `<div class="s">${esc(r.detail)}</div>` : ''}</span>
    <span class="y">${r.count === '' ? '<small>?</small>' : `×${esc(r.count)}`}</span></button>`;
}

function listHtml(text) {
  const found = stockList(getCatalogue(), text, getFiche());
  if (!found.length) return `<div class="empty">${text.trim() ? 'Aucun vin ne correspond à cette recherche.' : 'Aucun vin dans l\'inventaire.'}</div>`;
  const more = found.length > shown ? `<button type="button" class="btn block" data-act="stock-more">Voir la suite (${found.length - shown} vins de plus)</button>` : '';
  return `<div class="list">${found.slice(0, shown).map(rowHtml).join('')}</div>${more}`;
}

function summaryText() {
  const s = stockSummary(getCatalogue());
  const unknown = s.wines - s.counted;
  return `${winesText(s.wines)} · ${bottlesText(s.bottles)}${unknown ? ` · nombre inconnu pour ${winesText(unknown)}` : ''}`;
}

function redrawList() {
  const box = $('stockList');
  if (box) box.innerHTML = listHtml($('stockSearch')?.value || '');
}

export function showStock(text = '') {
  shown = PAGE;
  if (!catalogueLoaded() || !getCatalogue().length) {
    openSheet('Mon inventaire', `<div id="stockScreen"><div class="empty">Votre inventaire est vide. Importez votre fichier Excel : vos vins et le nombre de bouteilles arriveront ici.</div>
      <div class="btns"><button type="button" class="btn primary block" data-act="excel-start">Importer mon fichier Excel</button><button type="button" class="btn block" data-act="menu">Retour</button></div></div>`, true);
    return;
  }
  openSheet('Mon inventaire', `<div id="stockScreen"><p class="help" id="stockSum">${esc(summaryText())}</p>
    <input id="stockSearch" class="stock-search" type="search" placeholder="Chercher un vin…" value="${esc(text)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-label="Chercher un vin">
    <div id="stockList">${listHtml(text)}</div>
    <p class="help">Cet inventaire vient de votre fichier Excel. Il est séparé de la cave : les bouteilles n'y sont pas rangées.</p>
    <div class="btns"><button type="button" class="btn block" data-act="menu">Retour</button></div></div>`, true);
}

function findEntry(id) {
  return getCatalogue().find((e) => e.id === id) || null;
}

function countHtml(e) {
  const n = stockCount(e);
  return `<div class="stock-count"><button type="button" class="btn" data-act="stock-minus" data-id="${esc(e.id)}" aria-label="Une bouteille de moins">−</button>
    <div class="stock-n"><b>${n === null ? '?' : n}</b><span>${n === null ? 'nombre inconnu' : n > 1 ? 'bouteilles' : 'bouteille'}</span></div>
    <button type="button" class="btn" data-act="stock-plus" data-id="${esc(e.id)}" aria-label="Une bouteille de plus">+</button></div>`;
}

function showDetail(e) {
  const d = stockDetail(e, getFiche());
  const colour = TYPES[d.couleur]?.nom || '';
  const facts = [...(colour ? [['Couleur', colour]] : []), ...d.rows.filter((r) => r.key !== 'commentaire').map((r) => [r.label, r.value])];
  const note = d.rows.find((r) => r.key === 'commentaire');
  openSheet(d.title || 'Sans nom', `<div id="stockDetail" data-id="${esc(e.id)}">
    <div id="stockCountBox">${countHtml(e)}</div>
    <dl class="facts">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    ${note ? `<p class="note">${esc(note.value)}</p>` : ''}
    ${d.extras.length ? `<h3>Autres informations de votre fichier</h3><dl class="facts">${d.extras.map((x) => `<dt>${esc(x.label)}</dt><dd>${esc(x.valeur)}</dd>`).join('')}</dl>` : ''}
    <div class="btns"><button type="button" class="btn block" data-act="stock-back">Retour à l'inventaire</button></div></div>`, true);
}

let adjusting = false;

async function adjust(id, delta) {
  if (adjusting) return;
  const e = findEntry(id);
  if (!e) return;
  adjusting = true;
  try {
    if (!await updateCatalogue([{ ...e, quantite: nextCount(e, delta) }])) { toast('Impossible d\'enregistrer : stockage plein ou bloqué'); return; }
    const box = $('stockCountBox');
    const fresh = findEntry(id);
    if (box && fresh && $('stockDetail')?.dataset.id === id) box.innerHTML = countHtml(fresh);
  } finally {
    adjusting = false;
  }
}

let lastSearch = '';

$('sheetBody').addEventListener('click', (ev) => {
  const btn = ev.target.closest('button[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  if (act === 'stock') showStock();
  else if (act === 'stock-back') showStock(lastSearch);
  else if (act === 'stock-more') { shown += PAGE; redrawList(); }
  else if (act === 'stock-open') {
    const e = findEntry(btn.dataset.id);
    lastSearch = $('stockSearch')?.value || '';
    if (e) showDetail(e);
  } else if (act === 'stock-plus') adjust(btn.dataset.id, 1);
  else if (act === 'stock-minus') adjust(btn.dataset.id, -1);
});

$('sheetBody').addEventListener('input', (ev) => {
  if (ev.target.id !== 'stockSearch') return;
  shown = PAGE;
  redrawList();
});
