import { bottlesText, esc, nextCount, stockCount, stockDetail, stockGroups, stockSplit, stockSummary, winesText } from './lib.js';
import { getCatalogue, catalogueLoaded, updateCatalogue } from './catalogue.js';
import { getFiche } from './fiche.js';
import { openSheet } from './sheet.js';
import { $, toast } from './util.js';
import { TYPES } from './data.js';

const PAGE = 40;
let shown = PAGE;
let outShown = PAGE;
let outOpen = false;
let grouped = { list: null, fiche: null, text: null };

function lineHtml(r) {
  const css = TYPES[r.couleur]?.css;
  return `<button type="button" class="row" data-act="stock-open" data-id="${esc(r.id)}"><span class="dot${css ? '' : ' blank'}"${css ? ` style="background:${css}"` : ''} aria-hidden="true"></span>
    <span class="main"><div class="n">${esc(r.title || 'Sans nom')}</div>${r.detail ? `<div class="s">${esc(r.detail)}</div>` : ''}</span>
    <span class="y">${r.count === '' ? '<small>?</small>' : `×${esc(r.count)}`}</span></button>`;
}

function groupHtml(g) {
  return `<section class="stock-group"><h3 class="stock-head">${esc(g.name)}<small>${esc(winesText(g.wines))}${g.bottles ? ` · ${esc(bottlesText(g.bottles))}` : ''}</small></h3>
    <div class="list">${g.rows.map(lineHtml).join('')}</div></section>`;
}

function firstGroups(groups, limit) {
  const out = [];
  let wines = 0;
  for (const g of groups) {
    if (wines >= limit) break;
    out.push(g);
    wines += g.wines;
  }
  return { groups: out, wines };
}

function groupsFor(text) {
  const list = getCatalogue(), fiche = getFiche();
  if (grouped.list !== list || grouped.fiche !== fiche || grouped.text !== text) {
    const { main, out } = stockSplit(list, text);
    grouped = { list, fiche, text, main: stockGroups(main, fiche), out: stockGroups(out, fiche), mainCount: main.length, outCount: out.length };
  }
  return grouped;
}

function pageHtml(groups, total, limit, act) {
  const page = firstGroups(groups, limit);
  const rest = total - page.wines;
  const more = rest > 0 ? `<button type="button" class="btn block" data-act="${act}">Voir la suite (${winesText(rest)} de plus)</button>` : '';
  return `${page.groups.map(groupHtml).join('')}${more}`;
}

function outHtml(g) {
  if (!g.outCount) return '';
  if (!outOpen) return `<button type="button" class="btn block" data-act="stock-out">Plus en stock (${g.outCount})</button>`;
  return `<h3 class="stock-out">Plus en stock</h3><p class="help">Ces vins n'ont plus de bouteille. Ils restent proposés quand vous remplissez une fiche.</p>
    ${pageHtml(g.out, g.outCount, outShown, 'stock-out-more')}
    <button type="button" class="btn block" data-act="stock-out">Cacher les vins plus en stock</button>`;
}

function listHtml(text) {
  const searching = !!text.trim();
  const g = groupsFor(text);
  if (!g.mainCount && !g.outCount) return `<div class="empty">${searching ? 'Aucun vin ne correspond à cette recherche.' : 'Aucun vin dans l\'inventaire.'}</div>`;
  const none = g.mainCount ? '' : `<div class="empty">${searching ? 'Aucun vin ne correspond à cette recherche.' : 'Plus aucune bouteille en stock.'}</div>`;
  return `${none}${pageHtml(g.main, g.mainCount, shown, 'stock-more')}${outHtml(g)}`;
}

function summaryText() {
  const s = stockSummary(getCatalogue());
  const parts = [winesText(s.wines), bottlesText(s.bottles)];
  if (s.unknown) parts.push(`nombre inconnu pour ${winesText(s.unknown)}`);
  if (s.out) parts.push(`${winesText(s.out)} plus en stock`);
  return parts.join(' · ');
}

function redrawList() {
  const box = $('stockList');
  if (box) box.innerHTML = listHtml($('stockSearch')?.value || '');
}

export function showStock(text = '', keep = false) {
  if (!keep) { shown = PAGE; outShown = PAGE; outOpen = false; }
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

let lastSearch = '', lastScroll = 0;

function backToList() {
  showStock(lastSearch, true);
  $('sheetBody').scrollTop = lastScroll;
}

$('sheetBody').addEventListener('click', (ev) => {
  const btn = ev.target.closest('button[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  if (act === 'stock') showStock();
  else if (act === 'stock-back') backToList();
  else if (act === 'stock-more') { shown += PAGE; redrawList(); }
  else if (act === 'stock-out') { outOpen = !outOpen; outShown = PAGE; redrawList(); }
  else if (act === 'stock-out-more') { outShown += PAGE; redrawList(); }
  else if (act === 'stock-open') {
    const e = findEntry(btn.dataset.id);
    lastSearch = $('stockSearch')?.value || '';
    lastScroll = $('sheetBody').scrollTop;
    if (e) showDetail(e);
  } else if (act === 'stock-plus') adjust(btn.dataset.id, 1);
  else if (act === 'stock-minus') adjust(btn.dataset.id, -1);
});

$('sheetBody').addEventListener('input', (ev) => {
  if (ev.target.id !== 'stockSearch') return;
  shown = PAGE;
  outShown = PAGE;
  redrawList();
});
