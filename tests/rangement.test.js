// Tests du rangement de la cave : longueur de la cave d'un ancien réglage (conversion vers les dimensions de l'éditeur).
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

