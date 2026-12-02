// « Changer la disposition », en direct sur la maquette : l'entrée, les dimensions de la cave, les casiers (déplacer,
// tourner, placer un casier ajouté). On travaille sur une copie du réglage, dessinée par la scène (`setShown`) : chaque
// appui se voit tout de suite ; « Enregistrer » écrit tout le réglage d'un coup puis recharge, « Annuler » remet la copie
// d'avant. Aucune fiche n'est touchée : les bouteilles sont dessinées dans le groupe de leur casier et le suivent.
// Chaque changement passe par stepProblem (lib.js) : il est refusé, avec un message qui nomme le casier, s'il fait sortir
// un casier, le fait chevaucher un autre, bouche un passage ou l'entrée, ou le fait toucher la voûte.
import { moveRacks, rotateRacks, keepInside, resizeCave, backPartner, stepProblem, problemText, rackLabel, racksFromEntrance, parseMeters, footprint, normalOf, esc } from './lib.js';
import { config, writeConfig } from './data.js';
import { adjust, applyViewOffset, endAdjust, layoutMode, paintChosen, setLayoutMode, setShown, showOverview, shown } from './scene.js';
import { $, toast } from './util.js';

const copy = (c) => JSON.parse(JSON.stringify(c));
const HELP = {
  entree: 'Touchez le côté de l\'entrée : le texte au sol et la flèche « Entrée » changent de bout.',
  dimensions: 'Largeur, longueur et hauteur sous le haut de la voûte. Les casiers contre un mur le suivent.',
  casiers: 'Touchez un casier sur la maquette (ou « Choisir dans la liste »), puis déplacez-le ou tournez-le.',
};
const DIM_LABEL = { largeur: 'Largeur', longueur: 'Longueur', hauteur: 'Hauteur' };
/** « 5,20 m » : mètres au centimètre, à la française. */
const m2 = (v) => `${v.toFixed(2).replace('.', ',')} m`;

/** Casiers déplacés par le choix en cours : le casier choisi, et celui de derrière si « Avec celui de derrière ». */
function targets() {
  const lm = layoutMode; if (!lm?.sel || !shown.racks[lm.sel]) return [];
  const partner = lm.pair ? backPartner(shown, lm.sel) : null;
  return partner ? [lm.sel, partner] : [lm.sel];
}
/** Où est le casier choisi, dit depuis l'entrée (« « Fond » · en travers · à 4,2 m de l'entrée »). */
function whereText() {
  const ks = targets(); if (!ks.length) return '';
  const r = shown.racks[ks[0]], f = footprint(r), e = shown.entree === 'fond' ? -1 : 1, hz = shown.cave.longueur / 2;
  const dist = Math.max(0, hz - Math.max(e * f.z0, e * f.z1));   // du mur d'entrée au bout le plus proche du casier
  const names = ks.map((k) => `« ${rackLabel(shown, k).replace(', côté', '')} »`).join(' et ');
  const where = dist < 0.05 ? 'contre le mur de l\'entrée' : `à ${m2(dist).replace(',00', '')} de l'entrée`;
  return `${names} · ${normalOf(r.dir).z === 0 ? 'en long' : 'en travers'} · ${where}`;
}
/** Met le bandeau à jour : lignes du sous-mode, boutons actifs, valeurs, liste des casiers. */
function paint() {
  const lm = layoutMode; paintChosen(lm ? targets() : []); if (!lm) return;
  $('layoutText').textContent = lm.sel ? whereText() : HELP[lm.kind];
  document.querySelectorAll('#layoutBar [data-for]').forEach((row) => {
    row.hidden = !row.dataset.for.split(' ').includes(lm.kind) || (row.id === 'layoutRacks' && !lm.list);
  });
  document.querySelectorAll('#layoutBar [data-lentree]').forEach((b) => b.classList.toggle('on', b.dataset.lentree === shown.entree));
  document.querySelectorAll('#layoutBar [data-ldimval]').forEach((el) => { if (document.activeElement !== el) el.value = m2(shown.cave[el.dataset.ldimval]); });
  document.querySelectorAll('#layoutBar [data-lstep], #layoutBar [data-lturn]').forEach((b) => { b.disabled = !lm.sel; });
  const pairBtn = document.querySelector('#layoutBar [data-lpair]'), partner = lm.sel ? backPartner(shown, lm.sel) : null;
  if (pairBtn) { pairBtn.hidden = !partner; pairBtn.classList.toggle('on', !!lm.pair); pairBtn.textContent = lm.pair ? 'Seulement celui-ci' : 'Avec celui de derrière'; }
  // Liste des casiers (noms tapés par l'utilisateur : échappés)
  $('layoutRacks').innerHTML = racksFromEntrance(shown).map((k) => `<button data-lpick="${k}" class="${k === lm.sel ? 'on' : ''}">${esc(rackLabel(shown, k).replace(', côté', ''))}</button>`).join('');
}

/**
 * Ouvre le réglage, sous-mode `kind`, sur la vue d'ensemble. `opts.add` : un casier ajouté ({ key, rack }), posé dans la
 * copie de travail et déjà choisi ; il n'existe qu'après « Enregistrer ».
 * @param {'entree'|'dimensions'|'casiers'} kind
 * @param {{add?: {key: string, rack: object}}} [opts]
 */
export function startLayout(kind = 'casiers', opts = {}) {
  if (adjust) endAdjust(false);
  if (layoutMode) return;
  // On repart du réglage enregistré (des séparations ont pu être réglées depuis le démarrage)
  const start = copy(config);
  const lm = { kind, sel: null, pair: false, list: false, added: opts.add?.key || null };
  if (opts.add) { start.racks[opts.add.key] = opts.add.rack; lm.sel = opts.add.key; }
  setLayoutMode(lm); setShown(start);
  showOverview();
  document.body.classList.add('adjusting', 'laying'); $('layoutBar').hidden = false; $('layoutActions').hidden = false;
  paint(); applyViewOffset();
}
/** Choix d'un casier (toucher sur la maquette, ou liste), seulement dans le sous-mode « casiers ». */
export function layoutPick(k) {
  const lm = layoutMode; if (!lm || lm.kind !== 'casiers' || !shown.racks[k]) return;
  if (lm.sel !== k) lm.pair = false;
  lm.sel = k; lm.list = false; paint();
}
/** Applique un changement s'il ne crée ni n'aggrave aucun problème ; sinon dit pourquoi. */
function tryChange(next) {
  const p = stepProblem(shown, next);
  if (p) return toast(problemText(p, next));
  if (JSON.stringify(next) === JSON.stringify(shown)) return toast('C\'est la limite de ce côté');
  setShown(next); paint();
}
/** Termine le réglage : `save` écrit tout puis recharge (noms et numéros suivent partout) ; sinon on remet tout. */
export function endLayout(save) {
  const lm = layoutMode; if (!lm) return;
  if (save) {
    const next = copy(shown);
    if (lm.added) next.prochain = Math.max(Number(next.prochain) || 5, Number(lm.added.slice(1)) + 1);
    try { writeConfig(next); } catch { toast('Impossible d\'enregistrer le réglage sur cet appareil (stockage bloqué)'); return; }   // le mode reste ouvert
    location.reload(); return;
  }
  setLayoutMode(null); setShown(copy(config));   // le réglage enregistré : un casier ajouté pendant le réglage disparaît
  paintChosen([]);
  document.body.classList.remove('adjusting', 'laying'); $('layoutBar').hidden = true; $('layoutActions').hidden = true; applyViewOffset();
}

$('layoutBar').addEventListener('click', (e) => {
  const b = e.target.closest('button'), lm = layoutMode; if (!b || !lm) return;
  const d = Number(b.dataset.dir), ks = targets();
  if (b.dataset.lentree) { if (b.dataset.lentree !== shown.entree) tryChange({ ...copy(shown), entree: b.dataset.lentree === 'fond' ? 'fond' : 'avant' }); }
  else if (b.dataset.ldim) tryChange(resizeCave(shown, b.dataset.ldim, d * 0.1));
  else if (b.dataset.lpick) layoutPick(b.dataset.lpick);
  else if (b.hasAttribute('data-llist')) { lm.list = !lm.list; paint(); }
  else if (b.hasAttribute('data-lpair')) { lm.pair = !lm.pair; paint(); }
  else if (!ks.length) toast('Choisissez d\'abord un casier');
  else if (b.dataset.lstep) tryChange(moveRacks(shown, ks, b.dataset.lstep, d));
  else if (b.hasAttribute('data-lturn')) tryChange(keepInside(rotateRacks(shown, ks), ks));   // tourné, puis ramené entre les murs
});
// Dimension tapée au clavier (« 5,3 ») : appliquée quand on quitte le champ ou qu'on valide
$('layoutBar').addEventListener('change', (e) => {
  const dim = e.target.dataset?.ldimval; if (!dim || !layoutMode) return;
  const v = parseMeters(e.target.value);
  if (v === null) { toast(`${DIM_LABEL[dim]} : écrivez des mètres, par exemple 5,3`); paint(); return; }
  tryChange(resizeCave(shown, dim, v - shown.cave[dim])); paint();
});
// « Entrée » (ou « OK » du clavier de l'iPhone) valide le champ : il perd le focus, ce qui déclenche « change »
$('layoutBar').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset?.ldimval) e.target.blur(); });
$('layoutDone').onclick = () => endLayout(true);
$('layoutCancel').onclick = () => endLayout(false);
