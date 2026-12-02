// Géométrie de la cave et limites : emprises, voûte, dehors, chevauchement, passage (et coins), porte, voûte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, footprint, passageZone, vault, layoutProblems, stepProblem, problemText } from '../js/lib.js';

const base = normalizeConfig(null);
const withRack = (k, r, over = {}) => normalizeConfig({ ...base, ...over, racks: { ...base.racks, [k]: r } });

test('footprint / passageZone : quatre orientations', () => {
  assert.deepEqual(footprint(base.racks.G), { x0: -2.6, x1: -2.2, z0: -1.8, z1: 1.8 });
  assert.deepEqual(passageZone(base.racks.G), { x0: -2.2, x1: -1.6, z0: -1.8, z1: 1.8 });
  const B = { style: 'alveoles', cols: 10, rows: 3, px: -1.2, pz: -2.9, dir: '+z', flip: false };
  assert.deepEqual(footprint(B), { x0: -2.2, x1: -0.2, z0: -3.3, z1: -2.9 });
  assert.deepEqual(passageZone({ ...B, dir: '-z' }), { x0: -2.2, x1: -0.2, z0: -3.5, z1: -2.9 });   // face tournée vers le fond
});
test('défaut et anciens réglages convertis : aucun problème', () => {
  assert.deepEqual(layoutProblems(base), []);
  assert.deepEqual(layoutProblems(normalizeConfig({ rev: 3, entree: 'fond', racks: { G: { style: 'cases', cols: 6, rows: 5, x: 0.3, z: 1.2 }, IG: { style: 'cases', cols: 6, rows: 5, x: 0.2 }, ID: { style: 'metal', cols: 36, rows: 15, x: 0.2 }, D: { style: 'metal', cols: 36, rows: 15, z: -2 } } })), []);
  assert.ok(Math.abs(vault(base).s - 0.74) < 1e-9); assert.ok(Math.abs(vault(base).rise - 2.6) < 1e-9);   // demi-cercle d'aujourd'hui
});
test('chaque limite', () => {
  const kinds = (c) => layoutProblems(c).map((p) => `${p.kind}:${p.keys.join('+')}`);
  assert.ok(kinds({ ...base, racks: { ...base.racks, IG: { ...base.racks.IG, px: 0 } } }).includes('chevauchement:ID+IG'));
  assert.ok(kinds({ ...base, racks: { ...base.racks, G: { ...base.racks.G, px: -2.8 } } }).includes('dehors:G'));
  assert.ok(kinds({ ...base, racks: { ...base.racks, G: { ...base.racks.G, px: -1.0 } } }).some((k) => k.startsWith('passage:') && k.includes('G')));
  assert.ok(kinds(withRack('C5', { style: 'alveoles', cols: 5, rows: 3, px: 0, pz: 2.9, dir: '-z', flip: false })).includes('porte:C5'));
  assert.ok(kinds({ ...base, cave: { ...base.cave, hauteur: 2.0 } }).includes('voute:G'));
});
test('coins en L : un passage peut buter sur 40 cm contre un casier perpendiculaire, à son bout seulement', () => {
  const A = { style: 'alveoles', cols: 30, rows: 5, px: -2.2, pz: -0.3, dir: '+x', flip: false };   // z de −3,3 à 2,7
  const B = { style: 'alveoles', cols: 10, rows: 3, px: -1.2, pz: -2.9, dir: '+z', flip: false };   // contre le mur du fond
  assert.deepEqual(layoutProblems({ ...base, racks: { A, B } }), []);
  assert.ok(layoutProblems({ ...base, racks: { A, B: { ...B, pz: -2.5 } } }).some((p) => p.kind === 'passage'));
});
test('stepProblem : refuse de créer ou d\'aggraver, permet de réparer', () => {
  const bad = { ...base, racks: { ...base.racks, IG: { ...base.racks.IG, px: 0 } } };
  assert.equal(stepProblem(base, bad).kind, 'chevauchement');
  assert.equal(stepProblem(bad, { ...bad, racks: { ...bad.racks, IG: { ...bad.racks.IG, px: 0.1 } } }).kind, 'chevauchement');   // pire
  assert.equal(stepProblem(bad, { ...bad, racks: { ...bad.racks, IG: { ...bad.racks.IG, px: -0.1 } } }), null);   // mieux
  const longer = normalizeConfig({ ...base, racks: { ...base.racks, G: { ...base.racks.G, cols: 13 } } });   // 7,8 m dans 6,6 m
  assert.equal(stepProblem(base, longer).kind, 'dehors');
});
test('problemText nomme le casier', () => {
  assert.match(problemText({ kind: 'dehors', keys: ['G'], amount: 0.1 }, base), /« Mur gauche » sortirait de la cave/);
  assert.match(problemText({ kind: 'passage', keys: ['G'], amount: 0.1 }, base), /60 cm de passage devant « Mur gauche »/);
});

test('vault : voûte aplatie quand la hauteur baisse (3,34 m → 2,9 m)', () => {
  const v = vault({ ...base, cave: { ...base.cave, hauteur: 2.9 } });
  assert.ok(Math.abs(v.s - 1.23) < 0.01, String(v.s)); assert.ok(Math.abs(v.s + v.rise - 2.9) < 1e-9);
});
test('ancien réglage avec un mur écarté du mur : la voûte reste un demi-cercle, sans problème', () => {
  const c = normalizeConfig({ rev: 3, racks: { G: { style: 'cases', cols: 6, rows: 5, x: 0.3 }, IG: { style: 'cases', cols: 6, rows: 5 }, ID: { style: 'metal', cols: 36, rows: 15 }, D: { style: 'metal', cols: 36, rows: 15 } } });
  const v = vault(c);
  assert.ok(Math.abs(v.rise - 2.6) < 1e-9, `flèche ${v.rise}`);   // demi-cercle de 2,60 m, comme avant l'éditeur
  assert.deepEqual(layoutProblems(c), []);
});
