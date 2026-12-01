// Casiers libres : retrait, noms, géométrie des colonnes d'un casier tourné, dimensions et murs, anciens réglages.
// Ces tests complètent tests/editeur-*.test.js par les cas que l'interface appelle directement.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, rackLabel, removeRackPlan, totalBottles, rackYaw, normalOf, colCenterX, columnAt, colNumber, rackGrid,
  resizeCave, layoutProblems, stepProblem, footprint, passageZone } from '../js/lib.js';

const base = normalizeConfig(null);
const withC5 = (extra = {}) => normalizeConfig({ ...base, prochain: 6, racks: { ...base.racks, C5: { style: 'alveoles', cols: 5, rows: 3, px: 0, pz: -2.9, dir: '+z', flip: false, nom: 'Fond', ...extra } } });

// ---------- Noms ----------
test('rackLabel : sans nom, un casier ajouté s\'appelle « Casier N » (jamais sa clé technique)', () => {
  assert.equal(rackLabel(withC5({ nom: '' }), 'C5'), 'Casier 5');
  assert.equal(rackLabel(withC5(), 'C5'), 'Fond');
  assert.equal(rackLabel(base, 'G'), 'Mur gauche');   // les casiers d'origine gardent leurs noms
});

// ---------- Retirer un casier ----------
test('removeRackPlan : refusé tant qu\'il reste une bouteille, y compris hors dimensions ou « à ranger »', () => {
  const cfg = withC5();
  const list = [{ id: 'C5:9:9' }, { id: 'C5:0:0', aRanger: true, quantite: 3 }, { id: 'ID:1:1' }, { id: 'C5:1:1', vide: true }];
  const plan = removeRackPlan(cfg, list, 'C5');
  assert.equal(plan.ok, false); assert.equal(plan.why, 'bouteilles');
  assert.deepEqual(plan.bottles.map((b) => b.id).sort(), ['C5:0:0', 'C5:9:9']);   // la fiche « vide » ne compte pas
  assert.equal(removeRackPlan(cfg, list, 'ID').ok, false);
});
test('removeRackPlan : un casier d\'origine plein est refusé aussi, avec une bouteille de case maçonnée (clé à 4 parties)', () => {
  const plan = removeRackPlan(base, [{ id: 'D:3:2', quantite: 1 }, { id: 'G:1:1:aaa', pile: 0 }, { id: 'IG:0:0:bbb', pile: 0 }], 'G');
  assert.equal(plan.ok, false); assert.equal(plan.why, 'bouteilles'); assert.deepEqual(plan.bottles.map((b) => b.id), ['G:1:1:aaa']);
  assert.equal(removeRackPlan(base, [{ id: 'D:3:2', quantite: 1 }], 'D').why, 'bouteilles');
});
test('removeRackPlan : le nombre de bouteilles annoncé tient compte des quantités, et seulement de ce casier', () => {
  const list = [{ id: 'C5:0:0', quantite: 4 }, { id: 'C5:1:0', quantite: 2 }, { id: 'ID:0:0', quantite: 9 }, { id: 'G:0:0:a', pile: 0 }];
  assert.equal(totalBottles(removeRackPlan(withC5(), list, 'C5').bottles), 6);
});
test('removeRackPlan : un casier vide se retire, sans toucher aux autres ni réutiliser sa clé', () => {
  const cfg = withC5(), plan = removeRackPlan(cfg, [{ id: 'G:0:0:a', pile: 0 }], 'C5');
  assert.equal(plan.ok, true);
  assert.deepEqual(Object.keys(plan.next.racks), ['G', 'IG', 'ID', 'D']);
  assert.deepEqual(plan.next.racks.G, cfg.racks.G); assert.equal(plan.next.prochain, 6);   // C5 ne sera jamais redonné
  assert.ok(cfg.racks.C5, 'le réglage de départ n\'est pas modifié');
});
test('removeRackPlan : jamais le dernier casier, ni un casier inconnu', () => {
  const one = { ...base, racks: { G: base.racks.G } };
  assert.deepEqual(removeRackPlan(one, [], 'G'), { ok: false, why: 'dernier', bottles: [] });
  assert.equal(removeRackPlan(base, [], 'C9').why, 'inconnu');
});

// ---------- Casier tourné : la face, les colonnes et leur numéro suivent la géométrie réelle ----------
test('rackYaw : la face du casier (+z local) regarde bien vers sa direction', () => {
  for (const dir of ['+x', '-x', '+z', '-z']) {
    const t = rackYaw(dir), n = normalOf(dir);
    assert.ok(Math.abs(Math.sin(t) - n.x) < 1e-9 && Math.abs(Math.cos(t) - n.z) < 1e-9, dir);
  }
});
test('columnAt / colCenterX : on retrouve la colonne touchée, tailles inégales, dans les deux sens', () => {
  const g = rackGrid({ style: 'cases', cols: 5, rows: 2, colW: [0.3, 0.9, 0.5, 0.7, 0.6] });
  for (const flip of [false, true]) {
    for (let c = 0; c < 5; c++) assert.equal(columnAt(g, flip, colCenterX(g, flip, c)), c, `flip=${flip} c=${c}`);
    assert.ok(colCenterX(g, flip, 0) * (flip ? -1 : 1) < 0, 'colonne 0 : à gauche (flip faux) ou à droite (flip vrai) de qui regarde la face');
    assert.equal(columnAt(g, flip, -99) + columnAt(g, flip, 99), 4);   // hors du casier : bornée à la première / dernière colonne
  }
});
test('numéro de colonne affiché = ce qu\'on voit, pour les 4 orientations, les 2 sens et les 2 entrées', () => {
  for (const entree of ['avant', 'fond']) for (const dir of ['+x', '-x', '+z', '-z']) for (const flip of [false, true]) {
    const rack = { style: 'alveoles', cols: 6, rows: 2, px: 0.7, pz: -0.4, dir, flip }, g = rackGrid(rack), th = rackYaw(dir);
    // Position réelle (x, z) du centre de la colonne c : rotation du groupe autour de y (comme Three.js) puis position du groupe
    const world = (c) => { const x = colCenterX(g, flip, c); return { x: rack.px + x * Math.cos(th), z: rack.pz - x * Math.sin(th) }; };
    const byNumber = Array.from({ length: 6 }, (_, i) => i + 1).map((n) => world([...Array(6).keys()].find((c) => colNumber(rack, c, entree) === n)));
    const n = normalOf(dir), e = entree === 'fond' ? -1 : 1;
    // en long : le numéro 1 est le plus près de l'entrée ; en travers : le numéro 1 est le plus à gauche de qui regarde la face
    const along = n.z === 0, axis = along ? { x: 0, z: -e } : { x: n.z, z: -n.x };
    const s = byNumber.map((p) => p.x * axis.x + p.z * axis.z);
    for (let i = 1; i < s.length; i++) assert.ok(s[i] > s[i - 1] + 1e-9, `${entree} ${dir} flip=${flip} : les numéros ne suivent pas la position`);
  }
});

// ---------- Dimensions : les murs, les limites ----------
test('resizeCave : entrée au fond, le mur du fond est de l\'autre côté et son casier le suit', () => {
  const cfg = normalizeConfig({ ...base, entree: 'fond', racks: { ...base.racks, C5: { style: 'alveoles', cols: 5, rows: 3, px: 0, pz: 2.9, dir: '-z', flip: false } } });
  const longer = resizeCave(cfg, 'longueur', 0.2);
  assert.equal(longer.cave.longueur, 6.8);
  assert.equal(longer.racks.C5.pz, 3.0);    // collé au mur du fond (+z quand l'entrée est au fond) : il le suit
  assert.equal(longer.racks.G.pz, -0.1);    // l'entrée (−z) ne bouge pas : G garde sa distance à l'entrée
  assert.deepEqual(layoutProblems(longer), []);
});
test('resizeCave : on ne peut pas rétrécir la cave jusqu\'à boucher un passage (3,00 m passe, 2,90 m non)', () => {
  const ok = resizeCave(base, 'largeur', -2.2), tooNarrow = resizeCave(ok, 'largeur', -0.1);
  assert.equal(ok.cave.largeur, 3); assert.deepEqual(layoutProblems(ok), []);
  assert.equal(tooNarrow.cave.largeur, 2.9);
  assert.equal(stepProblem(ok, tooNarrow)?.kind, 'passage');
});
test('footprint / passageZone : casier tourné vers -x (le mur droit d\'origine)', () => {
  assert.deepEqual(footprint(base.racks.D), { x0: 2.2, x1: 2.6, z0: -1.62, z1: 1.62 });
  assert.deepEqual(passageZone(base.racks.D), { x0: 1.6, x1: 2.2, z0: -1.62, z1: 1.62 });
});

// ---------- Anciens réglages ----------
test('conversion : l\'ancien décalage de l\'îlot (ilotX) va sur les deux côtés, un x propre l\'emporte', () => {
  const c = normalizeConfig({ rev: 3, ilotX: 0.4, racks: { IG: { style: 'cases', cols: 6, rows: 5, x: -0.1 }, ID: { style: 'metal', cols: 36, rows: 15 } } });
  assert.equal(c.racks.IG.px, -0.6);   // −0,50 + x (−0,10) : ilotX ne remplace pas un x déjà réglé
  assert.equal(c.racks.ID.px, 0.9);    //  0,50 + ilotX (0,40)
  assert.equal(c.ilotX, undefined);
});
