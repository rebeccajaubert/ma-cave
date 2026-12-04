import { champsOf, parseId, pushToPile, newBottleId, removeFromPile, STYLES, DEFAULT_STYLE, esc, colOrigin } from './lib.js';
import { allBottles, colNo, rackName, persistBatch, records } from './data.js';
import { inRack, racks, rk } from './scene.js';
import { refresh } from './sheet.js';
import { offerUndo } from './undo.js';
import { toast } from './util.js';

export const isCasesRack = (k) => rk[k]?.style === 'cases';
export function capacityOf(caseId) { const { k, c, r } = parseId(caseId); return inRack(k, c, r) && racks[k].isCases ? racks[k].places[c][r].length : 0; }
export const WINE_FIELDS = ['nom', 'couleur', 'millesime', 'apogee', 'appellation', 'region', 'cepage', 'prix', 'note', 'commentaire', 'champs', 'photo'];
export const wineOf = (b) => Object.fromEntries(WINE_FIELDS.filter((f) => (f === 'champs' ? champsOf(b) : b[f]) !== undefined).map((f) => [f, f === 'champs' ? { ...champsOf(b) } : b[f]]));
export async function addToCase(caseId, wine, n, extra = {}) {
  let ranks;
  try { ranks = pushToPile(allBottles(), caseId, n, capacityOf(caseId)); } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    toast(e.cause ? `Il ne reste que ${e.cause} place${e.cause > 1 ? 's' : ''} dans cette case` : 'Cette case est pleine');
    return null;
  }
  const now = Date.now(), base = newBottleId(caseId);
  const list = ranks.map((pile, i) => ({ ...wineOf(wine), ...extra, id: base + i.toString(36), pile, ajout: now }));
  return await persistBatch(list, []) ? list : null;
}
export async function removeBottles(ids, label, { undo = true } = {}) {
  let work = allBottles(); const puts = new Map(), removed = [];
  for (const id of ids) {
    const now = work.find((x) => x.id === id); if (!now) continue;
    removed.push(now);
    const { put, remove } = removeFromPile(work, id);
    for (const p of put) puts.set(p.id, p);
    for (const r of remove) puts.delete(r);
    work = work.filter((x) => !remove.includes(x.id)).map((x) => puts.get(x.id) || x);
  }
  if (!removed.length) return true;
  if (!await persistBatch([...puts.values()], removed.map((b) => b.id))) return false;
  refresh(); if (undo) offerUndo(label, removed);
  return true;
}

export const styleOf = (k) => STYLES[rk[k]?.style] || STYLES[DEFAULT_STYLE];
export function locText(id) {
  const { k, c, r, u } = parseId(id), b = u && records.get(id);

  const inPile = b ? ` · <b>${(b.pile ?? 0) + 1}<sup>e</sup></b> bouteille en partant du coin en bas à droite` : '';
  const from = rk[k] && colOrigin(rk[k]) === 'gauche' ? 'depuis la gauche' : 'depuis l\'entrée';
  return `<b>${esc(rackName(k))}</b> · ${styleOf(k).lieu} en colonne <b>${colNo(k, c)}</b> ${from} · rangée <b>${r + 1}</b> depuis le bas${inPile}`;
}
export function locShort(id) {
  const { k, c, r } = parseId(id);
  return `${rackName(k)} · col. ${colNo(k, c)} · rang ${r + 1}`;
}
