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

// ---------- Relecture finale : voûte au-dessus des casiers, pas qui aggravent une limite ----------
import { straightWallHeight } from '../js/lib.js';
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
