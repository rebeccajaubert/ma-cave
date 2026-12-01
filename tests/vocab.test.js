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

// Revue de la tâche 4 : entrées qui ne sont pas des vins, relevées dans une première génération.
test('vocab : ni lieu, ni spiritueux, ni bâtiment ancien parmi les noms', () => {
  for (const n of ['Cilla del Cabildo', 'Casa de los Diezmos', 'Conjunto de quatro lagares cavados na rocha', 'Pennsylvania Renaissance Faire',
    'Ardèche', 'Domaine Prive Cognac', 'Domaine et Distillerie Brillouet', 'Mas et Fils']) assert.ok(!VOCAB.nom.includes(n), n);
  assert.ok(!VOCAB.nom.some((n) => /\b(cognac|distillerie|armagnac|calvados|brasserie|cidre)\b/i.test(n)), 'spiritueux');
});
test('vocab : ni raisin de table ni intrus parmi les cépages', () => {
  for (const c of ['Giulio Questi', 'Cépage de Table', 'Nuragus Di Cagliari Doc', 'Cécube', 'Flame Seedless', 'Ruby Roman', 'Red Globe',
    'Sultanine', 'Dattier de Beyrouth']) assert.ok(!VOCAB.cepage.includes(c), c);
});
test('vocab : ni forme juridique ni initiales au milieu ou à la fin d\'un nom', () => {
  for (const n of VOCAB.nom) assert.ok(!/\b(Scev|Scea|Earl|Gaec|Soc|Coop|Llc|Srl|Ltd|Limited|Jp|Jm|Mp)\b/.test(n), n);
  for (const n of ['Domaine Bh', 'Vignobles Jfb', 'Château Coutet Soc Civile']) assert.ok(!VOCAB.nom.includes(n), n);
});
