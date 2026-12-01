// Opérations de l'éditeur : déplacer, tourner, changer les dimensions, casiers dos à dos, première place libre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, moveRacks, rotateRacks, resizeCave, backPartner, findFreeSpot, layoutProblems, colNumber } from '../js/lib.js';

const base = normalizeConfig(null);

test('moveRacks : dit depuis l\'entrée', () => {
  assert.equal(moveRacks(base, ['G'], 'z', 1).racks.G.pz, 0.1);
  assert.equal(moveRacks({ ...base, entree: 'fond' }, ['G'], 'z', 1).racks.G.pz, -0.1);
  assert.deepEqual([moveRacks(base, ['IG', 'ID'], 'x', 1).racks.IG.px, moveRacks(base, ['IG', 'ID'], 'x', 1).racks.ID.px], [-0.4, 0.6]);
  assert.equal(base.racks.G.pz, 0);   // pas de mutation
});
test('rotateRacks : quart de tour, colonne 0 reste au même bout, deux casiers dos à dos restent dos à dos', () => {
  const r1 = rotateRacks(base, ['G']); assert.equal(r1.racks.G.dir, '+z'); assert.equal(r1.racks.G.flip, false);
  const r4 = [1, 2, 3, 4].reduce((c) => rotateRacks(c, ['G']), base); assert.deepEqual(r4.racks.G, base.racks.G);
  const island = rotateRacks(base, ['IG', 'ID']); assert.equal(backPartner(island, 'IG'), 'ID');
  assert.equal(colNumber(rotateRacks(rotateRacks(base, ['G']), ['G']).racks.G, 0, 'avant'), 6);
});
test('resizeCave : les casiers contre un mur le suivent ; seul le mur du fond bouge', () => {
  const w = resizeCave(base, 'largeur', 0.1);
  assert.deepEqual([w.cave.largeur, w.racks.G.px, w.racks.D.px, w.racks.IG.px], [5.3, -2.25, 2.25, -0.5]);
  assert.deepEqual(layoutProblems(resizeCave(base, 'largeur', -0.1)), []);
  assert.equal(resizeCave(base, 'longueur', 0.2).racks.G.pz, 0.1);                       // l'entrée (devant) ne bouge pas
  assert.equal(resizeCave({ ...base, entree: 'fond' }, 'longueur', 0.2).racks.G.pz, -0.1);
  const far = { ...base, racks: { ...base.racks, C5: { style: 'alveoles', cols: 5, rows: 3, px: 0, pz: -2.9, dir: '+z', flip: false } } };
  assert.equal(resizeCave(far, 'longueur', 0.2).racks.C5.pz, -3.0);                       // contre le mur du fond : il suit
  assert.equal(resizeCave(base, 'hauteur', 0.1).racks.G.px, -2.2);
  assert.equal(resizeCave({ ...base, cave: { ...base.cave, largeur: 10 } }, 'largeur', 0.1).cave.largeur, 10);   // borne
});
test('backPartner : les deux côtés de l\'îlot', () => {
  assert.equal(backPartner(base, 'IG'), 'ID'); assert.equal(backPartner(base, 'ID'), 'IG'); assert.equal(backPartner(base, 'G'), null);
});
test('findFreeSpot : contre le mur gauche d\'abord, côté entrée ; null s\'il n\'y a pas de place', () => {
  const r = { style: 'alveoles', cols: 5, rows: 3, flip: false };
  const p = findFreeSpot(base, r, 'C5');
  assert.deepEqual([p.px, p.dir], [-2.2, '+x']); assert.ok(p.pz > 1.8);
  assert.deepEqual(layoutProblems({ ...base, racks: { ...base.racks, C5: { ...r, ...p } } }), []);
  assert.equal(findFreeSpot(base, { ...r, cols: 40 }, 'C5'), null);   // 8 m : ne tient nulle part
});
test('findFreeSpot : entrée au fond, le mur gauche de qui entre est le mur x positif', () => {
  const p = findFreeSpot({ ...base, entree: 'fond' }, { style: 'alveoles', cols: 5, rows: 3, flip: false }, 'C5');
  assert.deepEqual([p.px, p.dir], [2.2, '-x']); assert.ok(p.pz < -1.8);
});
import { keepInside, footprint } from '../js/lib.js';
test('keepInside : un casier tourné qui dépasse revient dans la cave (le plus petit glissement)', () => {
  const turned = rotateRacks(base, ['G']);                 // 3,6 m en travers, à 40 cm du mur : il dépasse à gauche
  const f0 = footprint(turned.racks.G); assert.ok(f0.x0 < -2.6);
  const kept = keepInside(turned, ['G']), f = footprint(kept.racks.G);
  assert.ok(f.x0 >= -2.6 - 1e-9 && f.x1 <= 2.6 + 1e-9); assert.equal(f.x0, -2.6);   // collé au mur, sans aller plus loin
  assert.equal(kept.racks.G.dir, turned.racks.G.dir);
  assert.deepEqual(keepInside(base, ['G']), base);         // déjà dedans : rien ne bouge
});
