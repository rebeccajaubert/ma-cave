// Tests du rangement de la cave : entrée, numéros de colonne depuis l'entrée, casiers décalés, longueur de la cave.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caveLength } from '../js/lib.js';

test('caveLength : longueur actuelle sans décalage, agrandie pour contenir un casier décalé', () => {
  const W = { G: 3.6, IG: 3.6, ID: 3.24, D: 3.24 };
  const racks = (z = {}) => Object.entries(W).map(([k, w]) => ({ W: w, z: z[k] || 0, island: k === 'IG' || k === 'ID' }));
  const base = Math.max(Math.max(3.6, 3.24) + 1.2, Math.max(3.6, 3.24) + 0.2 + 2.8);   // formule d'avant ce chantier
  assert.ok(Math.abs(caveLength(racks()) - base) < 1e-9);
  assert.ok(Math.abs(caveLength(racks({ G: 2 })) - (2 * (2 + 1.8 + 0.6))) < 1e-9);    // mur gauche avancé de 2 m
  assert.ok(Math.abs(caveLength(racks({ G: -2 })) - caveLength(racks({ G: 2 }))) < 1e-9);   // symétrique
});

import { layoutOk } from '../js/lib.js';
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
