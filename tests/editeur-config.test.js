// Réglage v5 de l'éditeur de cave : clés libres, positions absolues, dimensions, noms, colonnes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG, isValidId, readStoredConfig, newRackKey, rackLabel, racksFromEntrance,
  colNumber, colIndex, colOrigin, parseMeters, rackLimits, caveLength, straightWallHeight, rackGrid } from '../js/lib.js';

test('défaut : la cave de Verdelot, aux dimensions d\'aujourd\'hui', () => {
  const c = normalizeConfig(null);
  assert.equal(c.rev, 4); assert.equal(c.prochain, 5);
  assert.deepEqual(c.cave, { largeur: 5.2, longueur: 6.6, hauteur: 3.34 });
  assert.deepEqual(Object.keys(c.racks), ['G', 'IG', 'ID', 'D']);
  assert.deepEqual([c.racks.G.px, c.racks.G.pz, c.racks.G.dir, c.racks.G.flip], [-2.2, 0, '+x', false]);
  assert.deepEqual([c.racks.IG.px, c.racks.IG.dir, c.racks.IG.flip], [-0.5, '-x', true]);
  assert.deepEqual([c.racks.ID.px, c.racks.ID.dir, c.racks.ID.flip], [0.5, '+x', false]);
  assert.deepEqual([c.racks.D.px, c.racks.D.dir, c.racks.D.flip], [2.2, '-x', true]);
  assert.deepEqual(normalizeConfig(c), c);   // stable
});

test('ancien réglage (v4) : positions absolues et dimensions qu\'il a aujourd\'hui', () => {
  const v4 = { rev: 3, entree: 'fond', racks: { G: { style: 'cases', cols: 6, rows: 5, x: 0.3, z: 1.2 }, IG: { style: 'cases', cols: 6, rows: 5, x: 0.2 }, ID: { style: 'metal', cols: 36, rows: 15, x: 0.2 }, D: { style: 'metal', cols: 36, rows: 15, z: -2 } } };
  const c = normalizeConfig(v4);
  assert.equal(c.entree, 'fond');
  assert.deepEqual([c.racks.G.px, c.racks.G.pz], [-1.9, 1.2]);
  assert.deepEqual([c.racks.IG.px, c.racks.ID.px, c.racks.D.px, c.racks.D.pz], [-0.3, 0.7, 2.2, -2]);
  const W = (k) => rackGrid(c.racks[k]).W;
  const len = caveLength([{ W: W('G'), z: 1.2, island: false }, { W: W('IG'), z: 0, island: true }, { W: W('ID'), z: 0, island: true }, { W: W('D'), z: -2, island: false }]);
  assert.equal(c.cave.largeur, 5.2); assert.ok(Math.abs(c.cave.longueur - len) < 0.005);
  // hauteur d'aujourd'hui : mêmes points que wallHeight() de scene.js (îlot : max(face, dos) et +4 cm)
  const sw = straightWallHeight(2.6, [{ x: 1.9, top: 0.12 + 1.9 }, { x: 0.3, top: 0.12 + 1.9 + 0.04 }, { x: 0.7, top: 0.12 + 1.65 + 0.04 }, { x: 2.2, top: 0.12 + 1.65 }]);
  assert.equal(c.cave.hauteur, Math.ceil((2.6 + sw) * 100 - 1e-9) / 100);
  assert.equal(c.racks.G.x, undefined); assert.equal(c.racks.G.z, undefined);   // anciens décalages non réécrits
  assert.deepEqual(normalizeConfig(c), c);
});

test('réglage v4 d\'origine (rien de déplacé) : exactement les dimensions par défaut', () => {
  const v4 = { rev: 3, entree: 'avant', racks: { G: { style: 'cases', cols: 6, rows: 5 }, IG: { style: 'cases', cols: 6, rows: 5 }, ID: { style: 'metal', cols: 36, rows: 15 }, D: { style: 'metal', cols: 36, rows: 15 } } };
  assert.deepEqual(normalizeConfig(v4), { ...DEFAULT_CONFIG, nom: DEFAULT_CONFIG.nom });
  assert.deepEqual(normalizeConfig({ ...v4, racks: { ...v4.racks, G: { ...v4.racks.G, x: -0.3 } }, }).racks.G.px, -2.2);   // un mur ne recule pas dans la voûte
});

test('rev 4 : un casier retiré n\'est pas recréé ; aucun casier n\'est jeté', () => {
  const c = normalizeConfig({ ...DEFAULT_CONFIG, racks: { D: DEFAULT_CONFIG.racks.D, C7: { style: 'alveoles', cols: 5, rows: 3, px: 0, pz: 40, dir: '+z', flip: false, nom: 'Fond' } } });
  assert.deepEqual(Object.keys(c.racks), ['D', 'C7']);
  assert.equal(c.racks.C7.pz, 3.3);   // borné dans la cave, pas supprimé
  assert.equal(c.racks.C7.nom, 'Fond');
});

test('isValidId : anciennes et nouvelles clés', () => {
  for (const id of ['G:0:0', 'IG:3:2:k9f', 'C5:0:1', 'C10:3:2:abc1']) assert.ok(isValidId(id), id);
  for (const id of ['g:0:0', 'ABCDEFG:0:0', 'C5:x:1', '5C:0:0', 'C5:0']) assert.ok(!isValidId(id), id);
});

test('readStoredConfig : v5, sinon v4, v3, v2', () => {
  const store = (o) => (k) => (k in o ? o[k] : null);
  assert.deepEqual(readStoredConfig(store({ 'cave-config-v4': 'A' })), { raw: 'A', key: 'cave-config-v4' });
  assert.deepEqual(readStoredConfig(store({ 'cave-config-v4': 'A', 'cave-config-v5': 'B' })), { raw: 'B', key: 'cave-config-v5' });
  assert.deepEqual(readStoredConfig(store({})), { raw: null, key: null });
  assert.deepEqual(readStoredConfig(() => { throw new Error('bloqué'); }), { raw: null, key: null });
});

test('newRackKey : jamais réutilisée, y compris d\'après les fiches', () => {
  assert.equal(newRackKey(normalizeConfig(null), []), 'C5');
  const c = { ...normalizeConfig(null), prochain: 6, racks: { C5: {}, C9: {} } };
  assert.equal(newRackKey(c, []), 'C10');
  assert.equal(newRackKey(normalizeConfig(null), ['C12:0:0', 'G:1:1']), 'C13');
});

test('rackLabel : nom tapé, sinon nom d\'origine vu depuis l\'entrée', () => {
  const c = normalizeConfig(null);
  assert.equal(rackLabel(c, 'G'), 'Mur gauche'); assert.equal(rackLabel({ ...c, entree: 'fond' }, 'G'), 'Mur droit');
  assert.equal(rackLabel({ ...c, racks: { ...c.racks, G: { ...c.racks.G, nom: 'Cave <1>' } } }, 'G'), 'Cave <1>');   // texte brut : esc() à l'affichage
});

test('racksFromEntrance : de gauche à droite pour qui entre', () => {
  const c = normalizeConfig(null);
  assert.deepEqual(racksFromEntrance(c), ['G', 'IG', 'ID', 'D']);
  assert.deepEqual(racksFromEntrance({ ...c, entree: 'fond' }), ['D', 'ID', 'IG', 'G']);
});

test('colNumber : en long 1 = près de l\'entrée ; en travers 1 = à gauche face au casier ; aller-retour', () => {
  const { G, D } = normalizeConfig(null).racks;
  assert.equal(colNumber(G, 0, 'avant'), 1); assert.equal(colNumber(G, 0, 'fond'), 6);
  assert.equal(colNumber(D, 0, 'avant'), 1);
  const across = { ...G, dir: '+z', flip: false }, acrossF = { ...G, dir: '-z', flip: true };
  assert.equal(colNumber(across, 0, 'avant'), 1); assert.equal(colNumber(acrossF, 0, 'fond'), 6);
  assert.equal(colNumber({ ...G, dir: '-x' }, 0, 'avant'), 6);   // G après deux quarts de tour : colonne 0 au fond
  for (const r of [G, D, across, acrossF, { ...D, dir: '+z' }]) for (const e of ['avant', 'fond']) for (const c of [0, 2, 5])
    assert.equal(colIndex(r, colNumber(r, c, e), e), c);
  assert.equal(colOrigin(G), 'entree'); assert.equal(colOrigin(across), 'gauche');
});

test('parseMeters et rackLimits', () => {
  assert.equal(parseMeters('5,3'), 5.3); assert.equal(parseMeters(' 5.30 m'), 5.3); assert.equal(parseMeters('abc'), null);
  assert.deepEqual(rackLimits('metal'), { cols: 88, rows: 21 }); assert.deepEqual(rackLimits('cases'), { cols: 13, rows: 6 });
});
