// Tests du dictionnaire de départ (js/vocab.js, généré par scripts/build-vocab.mjs).
// Une entrée fausse serait imposée automatiquement à l'utilisateur : on vérifie la propreté de la liste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VOCAB, VOCAB_SOURCES } from '../js/vocab.js';
import { normKey } from '../js/lib.js';

test('vocab : quatre listes non vides, sources citées', () => {
  for (const k of ['nom', 'appellation', 'region', 'cepage']) assert.ok(VOCAB[k].length > 0, k);
  assert.match(VOCAB_SOURCES, /SIRENE/); assert.match(VOCAB_SOURCES, /INAO/); assert.match(VOCAB_SOURCES, /Wikidata/);
});

test('vocab : aucun doublon après normalisation', () => {
  for (const [k, l] of Object.entries(VOCAB)) assert.equal(new Set(l.map(normKey)).size, l.length, k);
});

test('vocab : ni forme juridique ni nom tout en majuscules', () => {
  for (const n of VOCAB.nom) { assert.ok(!/^(SCEA|EARL|GAEC|SARL|SAS|GFA)\b/i.test(n), n); assert.notEqual(n, n.toUpperCase(), n); }
});

test('vocab : repères connus présents, orthographe de référence', () => {
  for (const n of ['Château Talbot', 'Château Margaux', 'Château Pichon Longueville Comtesse de Lalande']) assert.ok(VOCAB.nom.includes(n), n);
  for (const a of ['Saint-Julien', 'Chablis', 'Châteauneuf-du-Pape']) assert.ok(VOCAB.appellation.includes(a), a);
  assert.ok(!VOCAB.appellation.some((a) => /beurre|fromage|crème/i.test(a)), 'produits non viticoles');
  for (const c of ['Merlot', 'Cabernet Sauvignon', 'Chardonnay']) assert.ok(VOCAB.cepage.includes(c), c);
});
