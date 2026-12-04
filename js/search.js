import { norm, parseId, qty, caseIdOf, esc, racksFromEntrance, rackLabel, searchText, STYLES } from './lib.js';
import { stopVoice } from './autofill.js';
import { locShort } from './cases.js';
import { allBottles, bottleAt, config, typeOf } from './data.js';
import { getFiche, isShown, nameOf } from './fiche.js';
import { endLayout } from './layout.js';
import { adjust, endAdjust, layoutMode, hideHero, highlighted, inRack, picked, setHighlight, setPicked, showOverview, showRack } from './scene.js';
import { closeSheet, goTo, newScanToken, openSheet } from './sheet.js';
import { $ } from './util.js';

function haystack(b) { return norm(`${searchText(getFiche(), b)} ${typeOf(b).nom}`); }
export function sortBottles(a, b) { return norm(a.nom).localeCompare(norm(b.nom)) || String(a.millesime).localeCompare(String(b.millesime)) || a.id.localeCompare(b.id); }
export function groupRows(list) {
  const out = [], seen = new Map();
  for (const b of list) {
    if (!parseId(b.id).u) { out.push({ b, ids: [b.id], n: qty(b) }); continue; }
    const key = `${caseIdOf(b.id)}|${norm(nameOf(b))}|${b.millesime || ''}`, g = seen.get(key);
    if (g) { g.ids.push(b.id); g.n++; } else { const ng = { b, ids: [b.id], n: 1 }; seen.set(key, ng); out.push(ng); }
  }
  return out;
}
function outOfLayout(id) { const { k, c, r } = parseId(id); return !inRack(k, c, r); }
export function rowHtml({ b, ids, n }) {
  return `<button class="row" data-goto="${b.id}" data-ids="${ids.join(',')}"><span class="dot" style="background:${typeOf(b).css}"></span>
    <span class="main"><div class="n">${esc(nameOf(b) || 'Sans nom')}</div><div class="s">${esc(b.appellation && isShown('appellation') ? b.appellation + ' — ' : '')}${esc(locShort(b.id))}${b.aRanger ? ' · <b>à ranger</b>' : ''}${outOfLayout(b.id) ? ' · <b>hors du rangement actuel</b>' : ''}</div></span>
    <span class="y">${esc(isShown('millesime') ? b.millesime || '' : '')}${n > 1 ? ` <small>×${n}</small>` : ''}</span></button>`;
}
export function runSearch(show = true) {
  const q = norm($('search').value.trim()); $('searchClear').hidden = !q;
  if (!q) { setPicked(false); setHighlight([]); $('results').hidden = true; return; }
  const words = q.split(/\s+/);
  const found = allBottles().filter((b) => { const h = haystack(b); return words.every((w) => h.includes(w)); }).sort(sortBottles);

  if (show) setPicked(false);

  setHighlight(picked ? highlighted.filter((id) => bottleAt(id)) : found.map((b) => b.id));
  if (!show) return;
  const rows = groupRows(found);
  $('results').innerHTML = rows.length ? rows.slice(0, 80).map(rowHtml).join('') + (rows.length > 80 ? `<div class="empty">… et ${rows.length - 80} autres</div>` : '')
    : '<div class="empty">Aucune bouteille enregistrée ne correspond</div>';

  if (!$('sheet').hidden) { stopVoice(false); newScanToken(); }
  $('results').hidden = false; $('sheet').hidden = true; hideHero();
}
$('search').addEventListener('input', () => runSearch());
$('search').addEventListener('focus', () => { if ($('search').value.trim()) runSearch(); });
$('search').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('search').blur(); });
$('searchClear').onclick = () => { $('search').value = ''; runSearch(); };
$('results').addEventListener('click', (e) => {
  const row = e.target.closest('[data-goto]'); if (!row) return;
  $('search').blur(); $('results').hidden = true;
  goTo(row.dataset.goto, row.dataset.ids);
});

function buildNav(cfg) {
  const nav = $('nav');
  nav.querySelectorAll('[data-view]:not([data-view="overview"])').forEach((b) => b.remove());

  const add = (view, text, wrap = true) => {
    const b = document.createElement('button'); b.dataset.view = view;
    const [first, ...rest] = text.split(' '); b.append(first);
    if (wrap && rest.length) b.append(document.createElement('br'), rest.join(' ')); else if (rest.length) b.append(' ' + rest.join(' '));
    nav.appendChild(b);
  };
  const keys = racksFromEntrance(cfg);

  if (keys.length > 4) add('list', 'Casiers ▴', false);
  else for (const k of keys) add(k, rackLabel(cfg, k).replace(', côté', ''));
}
function showRackList() {
  openSheet('Casiers', `<div class="list">${racksFromEntrance(config).map((k) => `<button class="row" data-act="open-rack" data-rack="${k}">
      <span class="main"><div class="n">${esc(rackLabel(config, k))}</div><div class="s">${esc((STYLES[config.racks[k].style] || STYLES.alveoles).nom)}</div></span><span class="y">›</span></button>`).join('')}</div>`, true);
}
buildNav(config);
document.addEventListener('cave-racks', (e) => buildNav(e.detail));
$('nav').addEventListener('click', (e) => {
  const v = e.target.closest('button')?.dataset.view; if (!v) return;
  if (adjust) endAdjust(false);
  if (layoutMode) endLayout(false);
  closeSheet(); $('results').hidden = true;
  if (v === 'overview') showOverview(); else if (v === 'list') showRackList(); else showRack(v);
});
