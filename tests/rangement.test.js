// Tests du rangement de la cave : entrée, numéros de colonne depuis l'entrée, casiers décalés, longueur de la cave.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG, colNumber, colIndex, caveLength } from '../js/lib.js';

test('normalizeConfig : ancien réglage → disposition actuelle (entrée devant, rien de décalé)', () => {
  const c = normalizeConfig({ rev: 3, racks: DEFAULT_CONFIG.racks });
  assert.equal(c.entree, 'avant'); assert.equal(c.ilotX, undefined);   // ilotX n'est plus écrit (voir x par casier)
  for (const k of ['G', 'IG', 'ID', 'D']) assert.equal(c.racks[k].z, undefined);   // rien de décalé : réglage inchangé
  assert.equal(normalizeConfig(null).entree, 'avant');
});

test('normalizeConfig : entrée, décalages bornés et arrondis au centimètre, stable', () => {
  const c = normalizeConfig({ rev: 3, entree: 'fond', ilotX: 5, racks: { G: { style: 'cases', cols: 6, rows: 5, z: 1.234 }, D: { style: 'metal', cols: 36, rows: 15, z: -9 }, IG: { style: 'cases', cols: 6, rows: 5, z: 'x' } } });
  assert.equal(c.entree, 'fond'); assert.equal(c.ilotX, undefined);
  assert.equal(c.racks.IG.x, 1.1); assert.equal(c.racks.ID.x, 1.1);   // ancien ilotX (borné) reporté sur les deux côtés de l'îlot
  assert.equal(c.racks.G.z, 1.23); assert.equal(c.racks.D.z, -4); assert.equal(c.racks.IG.z, undefined);
  assert.equal(normalizeConfig({ entree: 'cote' }).entree, 'avant');
  assert.deepEqual(normalizeConfig(c), c);
});

test('colNumber / colIndex : colonne 1 = la plus proche de l\'entrée', () => {
  assert.equal(colNumber(0, 36, 'avant'), 1); assert.equal(colNumber(35, 36, 'avant'), 36);
  assert.equal(colNumber(0, 36, 'fond'), 36); assert.equal(colNumber(35, 36, 'fond'), 1);
  for (const e of ['avant', 'fond']) for (const c of [0, 7, 35]) assert.equal(colIndex(colNumber(c, 36, e), 36, e), c);
});

test('caveLength : longueur actuelle sans décalage, agrandie pour contenir un casier décalé', () => {
  const W = { G: 3.6, IG: 3.6, ID: 3.24, D: 3.24 };
  const racks = (z = {}) => Object.entries(W).map(([k, w]) => ({ W: w, z: z[k] || 0, island: k === 'IG' || k === 'ID' }));
  const base = Math.max(Math.max(3.6, 3.24) + 1.2, Math.max(3.6, 3.24) + 0.2 + 2.8);   // formule d'avant ce chantier
  assert.ok(Math.abs(caveLength(racks()) - base) < 1e-9);
  assert.ok(Math.abs(caveLength(racks({ G: 2 })) - (2 * (2 + 1.8 + 0.6))) < 1e-9);    // mur gauche avancé de 2 m
  assert.ok(Math.abs(caveLength(racks({ G: -2 })) - caveLength(racks({ G: 2 }))) < 1e-9);   // symétrique
});

// Entrée au fond : on regarde la cave depuis l'autre bout ; ce qui était à gauche est à droite. Les clés (G, IG,
// ID, D) des fiches ne changent jamais : seuls les noms affichés et l'ordre de la barre du bas suivent l'entrée.
import { mirrorRack, rackLabel, rackOrderFromEntrance, RACK_NAMES } from '../js/lib.js';
test('mirrorRack / rackLabel / rackOrderFromEntrance : gauche et droite vus depuis l\'entrée', () => {
  for (const k of ['G', 'IG', 'ID', 'D']) { assert.equal(mirrorRack(k, 'avant'), k); assert.equal(rackLabel(k, 'avant'), RACK_NAMES[k]); }
  assert.equal(mirrorRack('G', 'fond'), 'D'); assert.equal(mirrorRack('IG', 'fond'), 'ID');
  assert.equal(rackLabel('G', 'fond'), 'Mur droit'); assert.equal(rackLabel('ID', 'fond'), RACK_NAMES.IG);
  assert.deepEqual(rackOrderFromEntrance('avant'), ['G', 'IG', 'ID', 'D']);
  assert.deepEqual(rackOrderFromEntrance('fond'), ['D', 'ID', 'IG', 'G']);   // de gauche à droite pour qui entre au fond
});

// ---------- Disposition en direct ----------
import { stepOffset, layoutConfig } from '../js/lib.js';
test('stepOffset : pas de 10 cm, borné, arrondi', () => {
  assert.equal(stepOffset(0, 0.1, 4), 0.1); assert.equal(stepOffset(0.3, -0.1, 4), 0.2);
  assert.equal(stepOffset(3.95, 0.1, 4), 4); assert.equal(stepOffset(4, 0.1, 4), 4);
  assert.equal(stepOffset(-1.1, -0.1, 1.1), -1.1);
});
test('layoutConfig : seule la disposition change', () => {
  const c = normalizeConfig({ rev: 3, nom: 'X', racks: { G: { style: 'cases', cols: 6, rows: 5, colW: [0.5, 0.6, 0.6, 0.6, 0.6, 0.6] } } });
  const n = layoutConfig(c, { entree: 'fond', x: { IG: -0.3, ID: -0.3 }, z: { G: 0.5, IG: 0, ID: 0, D: -1 } });
  assert.equal(n.entree, 'fond'); assert.equal(n.racks.IG.x, -0.3); assert.equal(n.racks.ID.x, -0.3); assert.equal(n.racks.G.z, 0.5); assert.equal(n.racks.D.z, -1);
  assert.equal(n.racks.IG.z, undefined); assert.equal(n.nom, 'X'); assert.deepEqual(n.racks.G.colW, c.racks.G.colW);
  assert.deepEqual(layoutConfig(c, { entree: 'avant', x: {}, z: {} }), c);   // rien de changé : réglage identique
});

// ---------- Étape 1 : décalages de côté (x) et limites ----------
import { layoutOk } from '../js/lib.js';
test('normalizeConfig : x de chaque casier, borné, écrit seulement s\'il existe ; ilotX ne remplace pas un x déjà réglé', () => {
  const c = normalizeConfig({ rev: 3, racks: { G: { style: 'cases', cols: 6, rows: 5, x: 0.25 }, D: { style: 'metal', cols: 36, rows: 15, x: -9 } } });
  assert.equal(c.racks.G.x, 0.25); assert.equal(c.racks.D.x, -2.2); assert.equal(c.racks.IG.x, undefined);
  const m = normalizeConfig({ rev: 3, ilotX: 0.4, racks: { IG: { style: 'cases', cols: 6, rows: 5, x: -0.1 }, ID: { style: 'metal', cols: 36, rows: 15 } } });
  assert.equal(m.racks.IG.x, -0.1); assert.equal(m.racks.ID.x, 0.4);
  assert.deepEqual(normalizeConfig(c), c);
});
test('layoutOk : pas dans la voûte, 60 cm de passage, côtés de l\'îlot sans chevauchement', () => {
  const x = (o) => ({ G: 0, IG: 0, ID: 0, D: 0, ...o });
  assert.equal(layoutOk(x({})), true);
  assert.equal(layoutOk(x({ G: -0.1 })), false);              // mur gauche dans la voûte
  assert.equal(layoutOk(x({ D: 0.1 })), false);               // mur droit dans la voûte
  assert.equal(layoutOk(x({ G: 1.1 })), true);                // allée gauche réduite à 60 cm tout juste
  assert.equal(layoutOk(x({ G: 1.2 })), false);               // moins de 60 cm
  assert.equal(layoutOk(x({ IG: -1.1, ID: -1.1 })), true);    // tout l'îlot contre le mur gauche, 60 cm gardés
  assert.equal(layoutOk(x({ IG: -1.2, ID: -1.2 })), false);
  assert.equal(layoutOk(x({ IG: 0.2 })), true);               // côté gauche collé au côté droit
  assert.equal(layoutOk(x({ IG: 0.3 })), false);              // ils se chevaucheraient
  assert.equal(layoutOk(x({ IG: -0.5, ID: 0.5 })), true);     // ils peuvent s'écarter
});
import { layoutProblem } from '../js/lib.js';
test('layoutProblem : dit quelle limite est atteinte', () => {
  const x = (o) => ({ G: 0, IG: 0, ID: 0, D: 0, ...o });
  assert.equal(layoutProblem(x({})), null);
  assert.equal(layoutProblem(x({ G: -0.1 })), 'voute');
  assert.equal(layoutProblem(x({ G: 1.2 })), 'passage');
  assert.equal(layoutProblem(x({ IG: 0.3 })), 'ilot');
});
test('normalizeConfig : un mur ne peut pas être enregistré dans la voûte (G.x ≥ 0, D.x ≤ 0)', () => {
  const c = normalizeConfig({ rev: 3, racks: { G: { style: 'cases', cols: 6, rows: 5, x: -0.3 }, D: { style: 'metal', cols: 36, rows: 15, x: 0.4 } } });
  assert.equal(c.racks.G.x, undefined); assert.equal(c.racks.D.x, undefined);
});

// ---------- Relecture finale : voûte au-dessus des casiers, pas qui aggravent une limite ----------
import { straightWallHeight, stepProblem } from '../js/lib.js';
test('straightWallHeight : la voûte passe toujours au-dessus des casiers, où qu\'ils soient', () => {
  const R = 2.6;
  // Murs à 2,2 m du centre, hauts de 1,9 m : hauteur du petit mur droit sous la voûte (formule d'avant)
  const before = Math.max(0.3, 1.9 + 0.1 - Math.sqrt(R * R - 2.2 * 2.2));
  assert.ok(Math.abs(straightWallHeight(R, [{ x: 2.2, top: 1.9 }]) - before) < 1e-9);
  // Îlot haut de 2,56 m poussé contre un mur (face à 1,6 m du centre) : la voûte se relève pour le couvrir
  const h = straightWallHeight(R, [{ x: 2.2, top: 1.2 }, { x: 1.6, top: 2.56 }]);
  assert.ok(h + Math.sqrt(R * R - 1.6 * 1.6) >= 2.56 + 0.1 - 1e-9);
  assert.equal(straightWallHeight(R, [{ x: 0.5, top: 0.5 }]), 0.3);   // jamais moins que 30 cm
});
test('stepProblem : un pas ne peut aggraver aucune limite, mais peut réparer un réglage déjà hors limites', () => {
  const x = (o) => ({ G: 0, IG: 0, ID: 0, D: 0, ...o });
  assert.equal(stepProblem(x({}), x({ G: 0.1 })), null);
  assert.equal(stepProblem(x({ G: 1.1 }), x({ G: 1.2 })), 'passage');          // passage sous 60 cm : refusé
  assert.equal(stepProblem(x({ G: 1.3 }), x({ G: 1.2 })), null);               // déjà trop étroit : élargir est permis
  assert.equal(stepProblem(x({ G: 1.3 }), x({ G: 1.4 })), 'passage');          // le rétrécir encore : refusé
  assert.equal(stepProblem(x({ G: 1.3 }), x({ G: 1.3, IG: 0.3 })), 'ilot');   // créer un chevauchement : refusé
  assert.equal(stepProblem(x({}), x({ D: 0.1 })), 'voute');
});
