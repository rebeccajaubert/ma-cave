// Tests de la correction des noms : clés de comparaison, distance, casse d'affichage (lib.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normKey, soundKey, editDistance, displayCase, GENERIC_HEADS } from '../js/lib.js';

test('normKey : accents, casse, ponctuation, Saint', () => {
  assert.equal(normKey('  Château  Pichon-Longueville  '), 'chateau pichon longueville');
  assert.equal(normKey("St-Émilion"), 'saint emilion');
  assert.equal(normKey("Château de l'Hospital"), 'chateau de l hospital');
  assert.equal(normKey('Ste Croix'), 'sainte croix');
});

test('soundKey : les fautes de la voix donnent la même clé', () => {
  assert.equal(soundKey('Château Tal Beau'), soundKey('Château Talbot'));
  assert.equal(soundKey('Sovignon'), soundKey('Sauvignon'));
  assert.equal(soundKey('Pouilly Fumé'), soundKey('Pouilli Fumer'));
  assert.notEqual(soundKey('Chablis'), soundKey('Cablis'));
  assert.notEqual(soundKey('Chambertin'), soundKey('Cambertin'));
  assert.equal(soundKey('Chateau Talbot'), soundKey('Château Tal Beau'));
  assert.notEqual(soundKey('Château Margaux'), soundKey('Château Marquis'));
});

test('editDistance : insertion, substitution, transposition', () => {
  assert.equal(editDistance('talbo', 'talbot'), 1);
  assert.equal(editDistance('merlto', 'merlot'), 1);
  assert.equal(editDistance('', 'abc'), 3);
  assert.equal(editDistance('abc', 'abc'), 0);
  assert.equal(editDistance('abc', 'axc'), 1);
});

test('displayCase : majuscules par mot, petits mots en minuscules', () => {
  assert.equal(displayCase('CHATEAU DE LA RIVIERE'), 'Chateau de la Riviere');
  assert.equal(displayCase("chateau de l'hospital"), "Chateau de l'Hospital");
  assert.equal(displayCase('les Carmes Haut-Brion'), 'Les Carmes Haut-Brion');
  assert.equal(displayCase('PICHON-LONGUEVILLE'), 'Pichon-Longueville');
});

test('GENERIC_HEADS : mots génériques de tête', () => {
  assert.ok(GENERIC_HEADS.includes('chateau') && GENERIC_HEADS.includes('cellier'));
});
