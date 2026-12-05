import { isValidId, realRecordCount, totalBottles, copiesToDrop, esc, DAY_MS, memoryFromBackup, restoredFiche, catalogueToKeep, remapCatalogueChamps } from './lib.js';
import { catalogueBackupPart, catalogueCount, getCatalogue, replaceCatalogue } from './catalogue.js';
import { getFiche, saveFiche } from './fiche.js';
import { getMemory, saveMemory } from './corrections.js';
import { openCopies } from './db.js';
import { CONFIG_KEY, config, persist, records, store, writeConfig } from './data.js';
import { last } from './scene.js';
import { openSheet } from './sheet.js';
import { $, APP_VERSION, ask, toast } from './util.js';

export async function exportData() {

  const data = JSON.stringify({ app: 'ma-cave', version: 2, appVersion: APP_VERSION, date: new Date().toISOString(), config, bouteilles: [...records.values()], corrections: getMemory(), fiche: getFiche(), ...catalogueBackupPart() });
  const name = `ma-cave-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([data], name, { type: 'application/json' });

  const done = () => { try { localStorage.setItem(BACKUP_KEY, String(Date.now())); } catch { } };
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Sauvegarde Ma Cave' }); done(); toast('Sauvegarde faite'); return; } } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000); done(); toast('Sauvegarde téléchargée');
}
$('importInput').addEventListener('change', async (e) => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  let d;
  try { d = JSON.parse(await file.text()); if (!Array.isArray(d.bouteilles)) throw new Error('format'); } catch { return toast('Ce fichier n\'est pas une sauvegarde valide'); }
  await restoreData(d, 'cette sauvegarde');
});
async function restoreData(d, what) {
  const list = (Array.isArray(d.bouteilles) ? d.bouteilles : []).filter((b) => b && !b.vide && isValidId(b.id))
    .map((b) => ({ ...b, ...(b.pile != null ? { pile: Math.max(0, parseInt(b.pile) || 0) } : {}),
      photo: typeof b.photo === 'string' && b.photo.startsWith('data:image/') ? b.photo : null }));
  if (!store) return toast('Stockage indisponible : impossible de restaurer');
  const current = [...records.values()], real = realRecordCount(current);

  const count = (l) => { const n = totalBottles(l.filter((b) => !b.demo && !b.vide)); return `${n} bouteille${n > 1 ? 's' : ''}${l.some((b) => b.demo) ? ', plus des exemples' : ''}`; };
  const incoming = catalogueToKeep(d.catalogue), keep = real || catalogueCount() > 0;
  const wines = (n) => n ? `${n} vin${n > 1 ? 's' : ''}` : 'vide';
  const replacesCatalogue = incoming && (incoming.length || catalogueCount());
  const warn = [real ? `Le contenu actuel de ce téléphone (${count(current)}) sera remplacé.` : 'Le rangement et les fiches de ce téléphone seront remplacés.',
    replacesCatalogue ? `Votre catalogue de vins (${wines(catalogueCount())}) sera remplacé par celui de ${what} (${wines(incoming.length)}).` : '',
    keep ? 'Une copie de l\'état actuel est gardée (menu, « Réglages », « Revenir en arrière »).' : ''].filter(Boolean).join(' ');
  if (!await ask(`Revenir à ${what} : ${count(list)} ?\n\n${warn}`, 'Remplacer')) return;
  if (keep && !await takeCopy({ raison: 'restauration' }, config, current)) return toast('Impossible de copier l\'état actuel : rien n\'a été remplacé');
  const oldConfig = lsGet(CONFIG_KEY);
  if (d.config) {
    try { writeConfig(d.config); } catch { return toast('Impossible d\'enregistrer le réglage sur cet appareil : rien n\'a été restauré'); }
  }
  if (!await persist((st) => st.replaceAll(list))) {

    if (d.config) { if (oldConfig !== null) lsSet(CONFIG_KEY, oldConfig); else try { localStorage.removeItem(CONFIG_KEY); } catch { } }
    return;
  }

  const mem = memoryFromBackup(getMemory(), d.corrections);
  if (mem && !saveMemory(mem)) {
    console.warn('Mémoire des corrections non restaurée (stockage bloqué)');

    await ask('Bouteilles restaurées, mais pas les corrections retenues (stockage plein ou bloqué). L\'application va se recharger.', 'OK', 'Fermer');
  }
  const previousFiche = getFiche(), layout = restoredFiche(previousFiche, d.fiche);
  const ficheSaved = !!layout && saveFiche(layout);
  if (layout && !ficheSaved) {
    console.warn('Disposition de la fiche non restaurée (stockage bloqué)');
    await ask('Bouteilles restaurées, mais pas la disposition de la fiche (stockage plein ou bloqué). L\'application va se recharger.', 'OK', 'Fermer');
  }
  const catalogueReplaced = !!replacesCatalogue && await replaceCatalogue(incoming);
  const keptCatalogueFits = catalogueReplaced || !ficheSaved || await fitCatalogueToFiche(previousFiche, layout);
  if ((replacesCatalogue && !catalogueReplaced) || !keptCatalogueFits) {
    console.warn('Catalogue de vins non restauré (stockage bloqué)');
    await ask('Vos bouteilles sont restaurées, mais pas votre catalogue de vins (stockage plein ou bloqué). L\'application va se recharger.', 'OK', 'Fermer');
  }
  location.reload();
}

async function fitCatalogueToFiche(previousFiche, layout) {
  const kept = getCatalogue(), remapped = remapCatalogueChamps(kept, previousFiche, layout);
  return JSON.stringify(remapped) === JSON.stringify(kept) || replaceCatalogue(remapped);
}

const KEEP_COPIES = 4;
export const VERSION_KEY = 'cave-version-lancee';
export const BACKUP_KEY = 'cave-derniere-sauvegarde';
export const REMINDER_KEY = 'cave-dernier-rappel';
export let copiesInfo = [];
export let storageProtected = null;
export function setStorageProtected(v) { storageProtected = v; }
export const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };

export async function takeCopy(info, cfg, list) {
  let copies;
  try { copies = await openCopies(); } catch (e) { console.error(e); return false; }
  const date = new Date().toISOString();

  const write = () => copies.add({ app: 'ma-cave', version: 2, ...info, date, config: cfg, bouteilles: list, corrections: getMemory(), fiche: getFiche(), ...catalogueBackupPart() },
    { ...info, date, n: totalBottles(list.filter((b) => !b.demo && !b.vide)) }, (ids) => copiesToDrop(ids, KEEP_COPIES));
  try { await write(); } catch (e) {
    console.error(e);
    try { await copies.trim((ids) => copiesToDrop(ids, 1)); await write(); } catch (e2) { console.error(e2); await loadCopiesInfo(copies); return false; }
  }
  await loadCopiesInfo(copies);
  return true;
}
export async function loadCopiesInfo(copies) {
  try {
    copiesInfo = (await (copies || await openCopies()).summaries()).sort((a, b) => b.id - a.id);
  } catch (e) { console.error(e); copiesInfo = []; }
}
function copyLabel(c) {
  const d = new Date(c.date), when = `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  const why = c.raison === 'restauration' ? 'Avant une restauration' : `Avant la version ${c.vers || '?'}`;
  return { why, sub: `${when} · ${c.n} bouteille${c.n > 1 ? 's' : ''}` };
}
export function showCopies() {
  openSheet('Revenir en arrière', `
    <p class="help">Ce téléphone garde une copie de vos bouteilles avant chaque nouvelle version de l'application et avant chaque restauration (les ${KEEP_COPIES} plus récentes). Touchez une copie pour y revenir.</p>
    <div class="list">${copiesInfo.length ? copiesInfo.map((c) => { const l = copyLabel(c); return `<button class="row" data-act="snap-restore" data-snap="${esc(String(c.id))}">
      <span class="main"><div class="n">${esc(l.why)}</div><div class="s">${esc(l.sub)}</div></span></button>`; }).join('') : '<div class="empty">Aucune copie pour l\'instant.</div>'}</div>
    <p class="help">Ces copies restent sur ce téléphone : elles ne remplacent pas « Sauvegarder mes données », qui protège aussi d'une perte du téléphone.</p>
    <div class="btns"><button class="btn block" data-act="settings">Retour</button></div>`, true);
}
export async function restoreCopy(id) {
  let copy;
  try { copy = await (await openCopies()).get(Number(id)); } catch (e) { console.error(e); }
  if (!copy) return toast('Copie introuvable');
  await restoreData(copy, `la copie « ${copyLabel(copy).why.toLowerCase()} »`);
}
export function lastBackupText() {
  const last = Number(lsGet(BACKUP_KEY)), days = last ? Math.floor((Date.now() - last) / DAY_MS) : null;
  return days === null ? 'jamais' : days < 1 ? 'aujourd\'hui' : days < 2 ? 'hier' : `il y a ${days} jours`;
}
export function storageLine() {
  return `Stockage protégé par l'iPhone : <b>${storageProtected ? 'oui' : 'non'}</b>${storageProtected ? '' : ' (ouvrez l\'app depuis son icône sur l\'écran d\'accueil)'}`;
}
