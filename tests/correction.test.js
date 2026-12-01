// Tests de la correction des noms : clés de comparaison, distance, casse d'affichage, rapprochement (lib.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normKey, soundKey, editDistance, displayCase, GENERIC_HEADS, buildIndex, matchValue, correctField, MATCH_MAX, MEMORY_MAX, readMemory, memoryMap, learn, forget, mergeMemory } from '../js/lib.js';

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

test('editDistance : avec une limite, s\'arrête à limite + 1', () => {
  assert.equal(editDistance('talbot', 'margaux', 2), 3);
  assert.equal(editDistance('talbo', 'talbot', 2), 1);
  assert.equal(editDistance('a', 'abcdef', 1), 2);
  assert.equal(editDistance('merlto', 'merlot', 1), 1);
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

// ---------- Rapprochement d'une valeur ----------

const cave = (l) => buildIndex(l), dict = (l) => buildIndex(l);
test('matchValue : faute courte corrigée d\'après la cave', () => {
  const m = matchValue('Château Talbo', { cave: cave(['Château Talbot']) });
  assert.deepEqual([m.etat, m.valeur, m.source], ['sure', 'Château Talbot', 'cave']);
});
test('matchValue : faute de la voix rattrapée par le son', () => {
  assert.equal(matchValue('Château Tal Beau', { dict: dict(['Château Talbot']) }).valeur, 'Château Talbot');
});
test('matchValue : « Talbot » seul retrouve « Château Talbot »', () => {
  assert.equal(matchValue('Talbot', { cave: cave(['Château Talbot']) }).etat, 'sure');
});
test('matchValue : un nom connu exact n\'est jamais remplacé par son voisin', () => {
  const d = dict(['Château Lagrange', 'Château La Grange']);
  assert.equal(matchValue('Château Lagrange', { dict: d }).etat, 'aucune');
  assert.equal(matchValue('Château Margaux', { dict: dict(['Château Margaux', 'Château Marquis de Terme']) }).etat, 'aucune');
});
test('matchValue : deux voisins → propositions, pas de correction', () => {
  const m = matchValue('Château Lagrang', { dict: dict(['Château Lagrange', 'Château La Grange']) });
  assert.equal(m.etat, 'doute'); assert.equal(m.valeur, 'Château Lagrang');
  // R18 : seul le voisin dans l'écart normal est montré ; « La Grange » (2 lettres) n'est pas proposé, mais il
  // empêche toujours la correction seule
  assert.deepEqual(m.propositions, ['Château Lagrange']);
  // Avec la cave, les deux restent proposés (comportement de la cave inchangé)
  const c = matchValue('Château Lagrang', { cave: cave(['Château Lagrange', 'Château La Grange']) });
  assert.deepEqual([c.etat, new Set(c.propositions)], ['doute', new Set(['Château Lagrange', 'Château La Grange'])]);
});
test('matchValue : un vin absent du dictionnaire n\'est pas imposé', () => {
  // « Lafont » (réel, absent) entre deux voisins aussi proches : proposé, jamais imposé
  const m = matchValue('Château Lafont', { dict: dict(['Château Lafon', 'Château Lafond']) });
  assert.notEqual(m.etat, 'sure');
  assert.deepEqual(new Set(m.propositions), new Set(['Château Lafon', 'Château Lafond']));
});
test('matchValue : Domaine X n\'est jamais changé seul en Château X', () => {
  assert.notEqual(matchValue('Domaine Leflaive', { dict: dict(['Château Leflaive']) }).etat, 'sure');
});
test('matchValue : la mémoire passe avant une vieille faute de la cave', () => {
  const memory = new Map([[normKey('Château Talbo'), 'Château Talbot']]);
  const m = matchValue('Château Talbo', { memory, cave: cave(['Château Talbo']) });
  assert.deepEqual([m.etat, m.valeur, m.source], ['sure', 'Château Talbot', 'memoire']);
});
test('matchValue : correspondance exacte → graphie de la cave', () => {
  const m = matchValue('chateau talbot', { cave: cave(['Château Talbot']) });
  assert.deepEqual([m.etat, m.valeur], ['aucune', 'Château Talbot']);
});
test('matchValue : la cave passe avant le dictionnaire', () => {
  assert.equal(matchValue('Bourgone', { cave: cave(['Bourgogne']), dict: dict(['Bourgogne']) }).source, 'cave');
});
test('matchValue : valeur vide → rien', () => {
  assert.equal(matchValue('   ', { dict: dict(['Bordeaux']) }).etat, 'aucune');
});
test('matchValue : nom SIRENE en majuscules affiché proprement', () => {
  assert.equal(matchValue('Chateau de la Rivierre', { dict: dict(['CHATEAU DE LA RIVIERE']) }).valeur, 'Chateau de la Riviere');
});
test('correctField : cépages corrigés un par un', () => {
  const m = correctField('cepage', 'Merlot, Cabernet Sovignon', { dict: dict(['Merlot', 'Cabernet Sauvignon', 'Cabernet Franc']) });
  assert.deepEqual([m.etat, m.valeur], ['sure', 'Merlot, Cabernet Sauvignon']);
});

// Cas laissés au réalisateur par la consigne (choix documentés dans lib.js).
test('matchValue : correction sûre → les autres candidats restent proposés, sans le gagnant', () => {
  // « talbas » est à 2 lettres de « talbo » : assez loin pour ne pas empêcher la correction, mais proposé
  const m = matchValue('Château Talbo', { dict: dict(['Château Talbot', 'Château Talbas']) });
  assert.deepEqual([m.etat, m.valeur, m.propositions], ['sure', 'Château Talbot', ['Château Talbas']]);
});
test('matchValue : rien d\'approchant → valeur entendue telle quelle', () => {
  const m = matchValue('Pétrus', { cave: cave(['Château Talbot']), dict: dict(['Bourgogne']) });
  assert.deepEqual([m.etat, m.valeur, m.propositions, m.source], ['aucune', 'Pétrus', [], null]);
});
test('matchValue : au plus MATCH_MAX propositions, sans doublon', () => {
  // Sans la cave : cinq candidats à égalité dans le dictionnaire → doute, trois gardés
  const d = matchValue('Malbeck', { dict: dict(['Malbek', 'Malbecq', 'Malbecc', 'Malbecque', 'Malbecs']) });
  assert.equal(d.etat, 'doute');
  assert.equal(d.propositions.length, MATCH_MAX);
  // Avec la cave (règle R13 : la cave d'abord) : « Malbec » retenu, les voisins du dictionnaire proposés,
  // la variante « MALBEC » du dictionnaire écartée (même nom que la cave)
  const m = matchValue('Malbeck', { cave: cave(['Malbec']), dict: dict(['MALBEC', 'Malbek', 'Malbecq', 'Malbecc', 'Malbecque']) });
  assert.deepEqual([m.etat, m.valeur], ['sure', 'Malbec']);
  assert.equal(m.propositions.length, MATCH_MAX);
  assert.ok(!m.propositions.map(normKey).includes('malbec'));
  assert.equal(new Set(m.propositions.map(normKey)).size, m.propositions.length);
});
test('correctField : cépages sans correction → texte entendu gardé tel quel', () => {
  const m = correctField('cepage', 'Merlot et Syrah', { dict: dict(['Merlot', 'Syrah']) });
  assert.deepEqual([m.etat, m.valeur], ['aucune', 'Merlot et Syrah']);
});
test('correctField : cépage douteux → propositions pour tout le champ', () => {
  // Choisir une proposition remplit tout le champ : elle doit garder les autres cépages.
  const m = correctField('cepage', 'Merlot, Malbeck', { dict: dict(['Merlot', 'Malbec', 'Malbek']) });
  assert.deepEqual([m.etat, m.valeur, m.entendu], ['doute', 'Merlot, Malbeck', 'Merlot, Malbeck']);
  assert.deepEqual(new Set(m.propositions), new Set(['Merlot, Malbec', 'Merlot, Malbek']));
});
test('correctField : autre champ → rapprochement simple', () => {
  assert.equal(correctField('nom', 'Château Talbo', { cave: cave(['Château Talbot']) }).valeur, 'Château Talbot');
});

// Revue, ronde 1 : noms courts, noms tronqués, cave et dictionnaire à égalité.
test('matchValue : nom court de même son → jamais corrigé seul', () => {
  const cas = [['Cot', 'Cos'], ['Château O', 'Château Haut'], ['Château Pé', 'Château Pez'], ['Château Gai', 'Château Gay'], ['Syra', 'Syrah']];
  for (const [entendu, connu] of cas) assert.notEqual(matchValue(entendu, { dict: dict([connu]) }).etat, 'sure', entendu);
  // R18 : sur un nom court (écart toléré nul), le voisin du dictionnaire n'est plus proposé ; celui de la cave l'est toujours
  const m = matchValue('Syra', { dict: dict(['Syrah']) });
  assert.deepEqual([m.etat, m.propositions], ['aucune', []]);
  const c = matchValue('Syra', { cave: cave(['Syrah']) });
  assert.deepEqual([c.etat, c.propositions], ['doute', ['Syrah']]);
});
test('matchValue : un nom tronqué n\'est pas imposé à son voisin', () => {
  // « Lafite » peut être « Lafite Rothschild » (tronqué) aussi bien qu'une faute pour « Lafitte » : deux vins réels.
  const m = matchValue('Château Lafite', { dict: dict(['Château Lafitte', 'Château Lafite Rothschild']) });
  assert.equal(m.etat, 'doute');
  assert.deepEqual(new Set(m.propositions), new Set(['Château Lafitte', 'Château Lafite Rothschild']));
  assert.equal(matchValue('Talbot', { dict: dict(['Château Talbot']) }).etat, 'sure');
});
// Règle R13 (revue de la tâche 5) : « utiliser d'abord les noms déjà dans la cave ». À égalité avec un voisin du
// dictionnaire, le nom de la cave l'emporte ; le voisin reste proposé.
test('matchValue : cave et dictionnaire à égalité sur deux noms différents → la cave l\'emporte', () => {
  const m = matchValue('Château Talbo', { cave: cave(['Château Talbot']), dict: dict(['Château Talbos']) });
  assert.deepEqual([m.etat, m.valeur, m.propositions], ['sure', 'Château Talbot', ['Château Talbos']]);
});
test('matchValue : la cave d\'abord, même avec un voisin du dictionnaire au mot de tête différent', () => {
  const m = matchValue('Château Talbo', { cave: cave(['Château Talbot']), dict: dict(['Château Talbot', 'Domaine Calbo', 'Château Arbo']) });
  assert.deepEqual([m.etat, m.valeur], ['sure', 'Château Talbot']);
  assert.ok(m.propositions.includes('Domaine Calbo'));
  assert.ok(!m.propositions.includes('Château Talbot'));
});
test('matchValue : deux noms de la cave proches → toujours un doute ; un « Domaine » n\'est jamais imposé à un « Château »', () => {
  assert.equal(matchValue('Château Lafont', { cave: cave(['Château Lafon', 'Château Lafond']) }).etat, 'doute');
  assert.equal(matchValue('Château Lafont', { dict: dict(['Château Lafon', 'Château Lafond']) }).etat, 'doute');
  assert.notEqual(matchValue('Château Calbo', { cave: cave(['Domaine Calbo']) }).etat, 'sure');
  assert.notEqual(matchValue('Château de Meursault', { cave: cave(['Château Talbot', 'Château Lagrange']), dict: dict(['Château de Boursault']) }).etat, 'sure');
});
// R16 : la cave d'abord ne passe jamais devant un nom plus long qui commence comme ce qui a été entendu.
test('matchValue : la cave d\'abord, sauf devant un nom tronqué possible (même du dictionnaire)', () => {
  const m = matchValue('Château Lafite', { cave: cave(['Château Lafitte']), dict: dict(['Château Lafite Rothschild']) });
  assert.equal(m.etat, 'doute');
  assert.deepEqual(new Set(m.propositions), new Set(['Château Lafitte', 'Château Lafite Rothschild']));
  // Un nom qui commence par « Talbo » sans être « Talbo … » n'est pas un nom tronqué : la cave l'emporte toujours
  const t = matchValue('Château Talbo', { cave: cave(['Château Talbot']), dict: dict(['Château Talbot', 'Château Talbot Lamothe', 'Domaine Calbo']) });
  assert.deepEqual([t.etat, t.valeur], ['sure', 'Château Talbot']);
  // … mais « Château Talbo Lamothe » commence par tous les mots entendus : concurrent, donc doute
  assert.equal(matchValue('Château Talbo', { cave: cave(['Château Talbot']), dict: dict(['Château Talbo Lamothe']) }).etat, 'doute');
});
// Mesuré et écarté (R13 b) : sans la cave, un voisin du dictionnaire au mot de tête différent reste un concurrent.
// L'ignorer faisait passer les remplacements à tort de 0,93 % à 1,77 % (« Château Gaillard » → « Château Maillard »).
test('matchValue : dictionnaire seul, un voisin au mot de tête différent empêche encore la correction seule', () => {
  assert.equal(matchValue('Château Talbo', { dict: dict(['Château Talbot', 'Domaine Calbo']) }).etat, 'doute');
});

// Revue de la tâche 4 : avec le vrai dictionnaire (9 000 domaines), un vin absent était remplacé par un voisin
// à 2 lettres (« Meursault » → « Boursault »). Le dictionnaire ne corrige donc seul qu'à 1 lettre près ou au même son.
test('matchValue : dictionnaire à 2 lettres → seulement proposé', () => {
  const m = matchValue('Château de Meursault', { dict: dict(['Château de Boursault']) });
  assert.deepEqual([m.etat, m.valeur, m.propositions], ['doute', 'Château de Meursault', ['Château de Boursault']]);
  assert.equal(matchValue('Château Beychavele', { dict: dict(['Château Beychevelle']) }).etat, 'doute');
});
test('matchValue : dictionnaire à 1 lettre ou au même son → toujours corrigé seul', () => {
  const a = matchValue('Château Margeaux', { dict: dict(['Château Margaux']) });
  assert.deepEqual([a.etat, a.valeur], ['sure', 'Château Margaux']);
  const b = matchValue('Sancère', { dict: dict(['Sancerre']) });
  assert.deepEqual([b.etat, b.valeur], ['sure', 'Sancerre']);
});
test('matchValue : la cave corrige toujours seule à 2 lettres', () => {
  const m = matchValue('Château Beychavele', { cave: cave(['Château Beychevelle']) });
  assert.deepEqual([m.etat, m.valeur, m.source], ['sure', 'Château Beychevelle', 'cave']);
});

test('learn : retient une faute corrigée à la main', () => {
  const m = learn(readMemory(null), { champ: 'nom', entendu: 'Château Talbo', enregistre: 'Château Talbot' }, 1);
  assert.equal(memoryMap(m, 'nom').get('chateau talbo'), 'Château Talbot');
});
test('learn : ne retient pas un autre vin retapé', () => {
  const m = learn(readMemory(null), { champ: 'nom', entendu: 'Château Margaux', enregistre: 'Château Talbot' }, 1);
  assert.equal(m.items.length, 0);
});
test('learn : choisi dans les propositions → retenu même si éloigné', () => {
  assert.equal(learn(readMemory(null), { champ: 'nom', entendu: 'Pichon Baron', enregistre: 'Château Pichon Longueville Baron', choisi: true }, 1).items.length, 1);
});
test('learn : jamais une valeur du dictionnaire', () => {
  assert.equal(learn(readMemory(null), { champ: 'nom', entendu: 'Château Lagrange', enregistre: 'Château La Grange', dansDico: true }, 1).items.length, 0);
});
test('learn : enregistrer X efface « X → … »', () => {
  let m = learn(readMemory(null), { champ: 'nom', entendu: 'Château Talbo', enregistre: 'Château Talbot' }, 1);
  m = learn(m, { champ: 'nom', entendu: 'Château Talbo', enregistre: 'Château Talbo' }, 2);
  assert.equal(m.items.length, 0);
});
test('readMemory : illisible ou mal formé → vide, sans erreur', () => {
  for (const raw of ['{', '[]', '{"v":2,"items":[]}', { v: 1, items: [{ champ: 'prix', entendu: 'a', mot: 'b' }] }, 42]) assert.deepEqual(readMemory(raw).items, []);
});
test('mergeMemory : la sauvegarde l\'emporte, rien n\'est perdu', () => {
  const a = learn(readMemory(null), { champ: 'nom', entendu: 'Talbo', enregistre: 'Talbot' }, 1);
  const b = learn(readMemory(null), { champ: 'region', entendu: 'Bourgone', enregistre: 'Bourgogne' }, 2);
  assert.equal(mergeMemory(a, b).items.length, 2);
});
test('learn : bornée à MEMORY_MAX, les plus anciennes tombent', () => {
  let m = readMemory(null);
  for (let i = 0; i <= MEMORY_MAX; i++) m = learn(m, { champ: 'nom', entendu: `Talbo${i}x`, enregistre: `Talbo${i}`, choisi: true }, i);
  assert.equal(m.items.length, MEMORY_MAX); assert.ok(!m.items.some((x) => x.date === 0));
});
test('forget : oublie une entrée, sans muter', () => {
  const m = learn(readMemory(null), { champ: 'nom', entendu: 'Château Talbo', enregistre: 'Château Talbot' }, 1);
  assert.equal(forget(m, 'nom', 'Château Talbo').items.length, 0);
  assert.equal(m.items.length, 1);
});

test('learn : deux vins du même type ne sont pas pris pour une faute', () => {
  assert.equal(learn(readMemory(null), { champ: 'nom', entendu: 'Château Marquis', enregistre: 'Château Margaux' }, 1).items.length, 0);
  assert.equal(learn(readMemory(null), { champ: 'nom', entendu: 'Château Latour', enregistre: 'Château Lafon' }, 1).items.length, 0);
  assert.equal(learn(readMemory(null), { champ: 'nom', entendu: 'Talbo', enregistre: 'Château Talbot' }, 1).items.length, 1);
});
test('readMemory : normalise entendu', () => {
  const m = readMemory({ v: 1, items: [{ champ: 'nom', entendu: 'Château X', mot: 'Château Y', date: 1 }] });
  assert.equal(memoryMap(m, 'nom').get('chateau x'), 'Château Y');
  assert.equal(forget(m, 'nom', 'Château X').items.length, 0);
});
test('mergeMemory : borné, et other l\'emporte même plus ancien', () => {
  let a = readMemory(null);
  for (let i = 0; i < MEMORY_MAX; i++) a = learn(a, { champ: 'nom', entendu: `Talbo${i}x`, enregistre: `Talbo${i}`, choisi: true }, 100 + i);
  const b = learn(readMemory(null), { champ: 'nom', entendu: 'Talbo5x', enregistre: 'Autre', choisi: true }, 1);
  const c = learn(readMemory(null), { champ: 'region', entendu: 'Bourgone', enregistre: 'Bourgogne' }, 1000);
  assert.equal(memoryMap(mergeMemory(a, b), 'nom').get('talbo5x'), 'Autre');
  assert.equal(mergeMemory(a, c).items.length, MEMORY_MAX);
});

// ---------- Correction dans la fiche (voix et photo) ----------
import { CORR_FIELDS, correctOutput, pickSet, recordFill, saveLessons, corrHtml, fillMessage } from '../js/lib.js';

const srcCave = (vals) => (f) => ({ cave: buildIndex(vals[f] || []) });

test('correctOutput : corrige sur place les champs sûrs, garde les douteux, ignore les autres champs', () => {
  const out = { nom: 'Château Talbo', appellation: 'Saint-Julien', millesime: '2016', region: '', commentaire: 'Talbo' };
  const notes = correctOutput(out, ['nom', 'appellation', 'millesime', 'region', 'commentaire'], srcCave({ nom: ['Château Talbot'], appellation: ['Saint-Julien'] }));
  assert.equal(out.nom, 'Château Talbot');
  assert.equal(notes.nom.etat, 'sure');
  assert.equal(notes.nom.entendu, 'Château Talbo');
  // Un champ juste est suivi (`aucune`) : ce que Gemini avait compris doit être connu pour apprendre à l'enregistrement
  assert.equal(notes.appellation.etat, 'aucune');
  assert.equal(out.millesime, '2016');
  assert.equal(out.commentaire, 'Talbo');
  assert.deepEqual(Object.keys(notes).sort(), ['appellation', 'nom']);
});

test('correctOutput : un champ absent de la liste (tapé à la main) n\'est jamais touché', () => {
  const out = { nom: 'Château Talbo' };
  const notes = correctOutput(out, ['appellation'], srcCave({ nom: ['Château Talbot'] }));
  assert.equal(out.nom, 'Château Talbo');
  assert.deepEqual(notes, {});
});

test('correctOutput : sans dictionnaire (non chargé), la mémoire et la cave corrigent quand même', () => {
  const mem = learn(readMemory(null), { champ: 'nom', entendu: 'Talbo', enregistre: 'Château Talbot' }, 1);
  const out = { nom: 'Talbo' };
  const notes = correctOutput(out, ['nom'], (f) => ({ memory: memoryMap(mem, f), cave: buildIndex([]), dict: undefined }));
  assert.equal(out.nom, 'Château Talbot');
  assert.equal(notes.nom.source, 'memoire');
});

test('correctOutput : une source qui plante ne modifie rien à moitié', () => {
  const out = { nom: 'Château Talbo', appellation: 'Margo' };
  assert.throws(() => correctOutput(out, ['nom', 'appellation'], (f) => { if (f === 'appellation') throw new Error('x'); return { cave: buildIndex(['Château Talbot']) }; }));
  assert.equal(out.nom, 'Château Talbo');
});

test('pickSet : seulement les champs réellement écrits (non vides)', () => {
  const notes = { nom: { etat: 'sure' }, region: { etat: 'doute' }, cepage: { etat: 'aucune' } };
  assert.deepEqual(Object.keys(pickSet(notes, { nom: 'X', cepage: '', millesime: '2016' })), ['nom']);
});

test('recordFill : retient ce qui a été compris, remplace les notes des champs réécrits, oublie les champs vidés', () => {
  const m = (entendu, etat) => ({ entendu, valeur: entendu, etat, propositions: [], source: null });
  let s = recordFill({ heard: {}, notes: {}, chosen: [] }, { nom: m('Talbo', 'sure'), region: m('Bordo', 'aucune') });
  assert.deepEqual(s.heard, { nom: 'Talbo', region: 'Bordo' });
  assert.deepEqual(Object.keys(s.notes), ['nom']);
  s = { ...s, chosen: ['nom'] };
  s = recordFill(s, { nom: m('Talbot', 'aucune'), cepage: m('Merlo', 'doute') }, ['region']);
  assert.deepEqual(s.heard, { nom: 'Talbot', cepage: 'Merlo' });
  assert.deepEqual(Object.keys(s.notes), ['cepage']);
  assert.deepEqual(s.chosen, []);
});

test('saveLessons : apprend la faute corrigée à la main, oublie ce qui est enregistré tel quel', () => {
  let mem = learn(readMemory(null), { champ: 'appellation', entendu: 'Saint Julian', enregistre: 'Saint-Julien' }, 1);
  mem = learn(mem, { champ: 'region', entendu: 'Bordeaux', enregistre: 'Bordeau' }, 1);   // fausse correction ancienne
  const rec = { nom: 'Château Talbot', appellation: 'Saint-Juliène', region: 'Bordeaux', cepage: '' };
  const next = saveLessons(mem, { heard: { nom: 'Château Talbo' }, chosen: [] }, rec, () => false, 5);
  assert.equal(memoryMap(next, 'nom').get(normKey('Château Talbo')), 'Château Talbot');
  // Région tapée à la main « Bordeaux » : « Bordeaux → … » est oublié
  assert.equal(memoryMap(next, 'region').size, 0);
  // Appellation tapée : rien appris, l'ancienne entrée (autre clé) gardée
  assert.equal(memoryMap(next, 'appellation').get(normKey('Saint Julian')), 'Saint-Julien');
});

test('saveLessons : jamais une valeur du dictionnaire, et une proposition choisie est retenue', () => {
  const inDict = (champ, v) => champ === 'nom' && normKey(v) === 'chateau lagrange';
  let next = saveLessons(readMemory(null), { heard: { nom: 'Château Lagrange' }, chosen: [] }, { nom: 'Château Lagrang' }, inDict, 1);
  assert.equal(memoryMap(next, 'nom').size, 0);
  next = saveLessons(readMemory(null), { heard: { nom: 'Tal Beau' }, chosen: ['nom'] }, { nom: 'Château Talbot' }, () => false, 1);
  assert.equal(memoryMap(next, 'nom').get(normKey('Tal Beau')), 'Château Talbot');
});

test('corrHtml : textes exacts, tout passe par esc, boutons type=button', () => {
  const sure = corrHtml('nom', { entendu: 'Talbo <b>', valeur: 'Château Talbot', etat: 'sure', propositions: ['Talboux "x"'] });
  assert.ok(sure.includes('Corrigé (j&#39;avais compris « Talbo &lt;b&gt; »)'));
  assert.ok(sure.includes('Remettre « Talbo &lt;b&gt; »'));
  assert.ok(sure.includes('Talboux &quot;x&quot;'));
  assert.ok(sure.includes('data-act="corr-pick" data-for="nom" data-i="0"'));
  assert.ok(!sure.includes('<b>'));
  assert.ok([...sure.matchAll(/<button/g)].length === [...sure.matchAll(/<button type="button"/g)].length);
  const doute = corrHtml('region', { entendu: 'Bordo', valeur: 'Bordo', etat: 'doute', propositions: ['Bordeaux', 'Bord'] }, 'Région');
  assert.ok(doute.includes('Région : Vouliez-vous dire ?'));
  assert.ok(doute.includes('Non, garder « Bordo »'));
  assert.equal([...doute.matchAll(/corr-pick/g)].length, 2);
  const choisi = corrHtml('nom', { entendu: 'Talbo', valeur: 'Château Talbot', etat: 'choisi', propositions: ['A'] });
  assert.ok(choisi.includes('Corrigé (j&#39;avais compris « Talbo »)'));
  assert.ok(!choisi.includes('corr-pick'));
  assert.equal(corrHtml('nom', { entendu: 'x', etat: 'aucune', propositions: [] }), '');
  assert.ok(CORR_FIELDS.includes('cepage'));
});

test('saveLessons : cépages appris un par un, puis corrigés un par un', () => {
  const mem = saveLessons(readMemory(null), { heard: { cepage: 'Merlo, Malbeck' }, chosen: [] }, { cepage: 'Merlot, Malbec' }, () => false, 1);
  assert.equal(memoryMap(mem, 'cepage').get('merlo'), 'Merlot');
  assert.equal(memoryMap(mem, 'cepage').get('malbeck'), 'Malbec');
  const m = correctField('cepage', 'Merlo, Malbeck', { memory: memoryMap(mem, 'cepage') });
  assert.deepEqual([m.etat, m.valeur], ['sure', 'Merlot, Malbec']);
});
test('saveLessons : cépages en nombre différent → rien appris ; cépages tapés → leurs entrées oubliées', () => {
  let mem = saveLessons(readMemory(null), { heard: { cepage: 'Merlo, Malbeck' }, chosen: [] }, { cepage: 'Merlot' }, () => false, 1);
  assert.equal(memoryMap(mem, 'cepage').size, 0);
  mem = learn(readMemory(null), { champ: 'cepage', entendu: 'Merlo', enregistre: 'Merlot' }, 1);
  mem = learn(mem, { champ: 'cepage', entendu: 'Syrah', enregistre: 'Syrha' }, 1);
  mem = saveLessons(mem, { heard: {}, chosen: [] }, { cepage: 'Merlo et Syrah' }, () => false, 2);
  assert.equal(memoryMap(mem, 'cepage').size, 0);
});

test('fillMessage : « corrigés » seulement s\'il y a une correction sûre ; sinon doutes ; sinon message ordinaire', () => {
  assert.equal(fillMessage('voix', { nom: { etat: 'doute' }, region: { etat: 'sure' } }), 'Fiche remplie : des noms ont été corrigés. Vérifiez avant d\'enregistrer.');
  assert.equal(fillMessage('photo', { nom: { etat: 'sure' } }), 'Étiquette lue : des noms ont été corrigés. Vérifiez avant d\'enregistrer.');
  assert.equal(fillMessage('voix', { nom: { etat: 'doute' } }), 'Fiche remplie : certains noms sont à vérifier (propositions sous le champ). Vérifiez avant d\'enregistrer.');
  assert.equal(fillMessage('photo', { nom: { etat: 'doute' } }), 'Étiquette lue : certains noms sont à vérifier (propositions sous le champ). Vérifiez avant d\'enregistrer.');
  assert.equal(fillMessage('voix', {}), 'Fiche remplie : vérifiez les champs avant d\'enregistrer.');
  assert.equal(fillMessage('photo', {}), 'Étiquette lue : vérifiez les champs avant d\'enregistrer.');
});

// ---------- Sauvegardes et « Corrections retenues » (réglages) ----------
import { memoryRows, memoryFromBackup, forgetQuestion, corrListHtml, CORR_NAMES } from '../js/lib.js';

const mem3 = { v: 1, items: [
  { champ: 'nom', entendu: 'talbo', mot: 'Château Talbot', date: 200 },
  { champ: 'cepage', entendu: 'merlo', mot: 'Merlot', date: 300 },
  { champ: 'region', entendu: 'bordo', mot: 'Bordeaux', date: 200 },
] };

test('memoryRows : les plus récentes d\'abord, à date égale la dernière apprise d\'abord', () => {
  assert.deepEqual(memoryRows(mem3).map((r) => r.entendu), ['merlo', 'bordo', 'talbo']);
});
test('memoryRows : mémoire illisible → liste vide, jamais d\'erreur', () => {
  assert.deepEqual(memoryRows('oops'), []);
  assert.deepEqual(memoryRows(null), []);
});
test('CORR_NAMES : un nom lisible pour chaque champ corrigé', () => {
  assert.deepEqual(Object.keys(CORR_NAMES).sort(), [...CORR_FIELDS].sort());
});
test('forgetQuestion : dit ce que l\'app ne corrigera plus', () => {
  // `entendu` est une clé normalisée : montrée en casse de nom (les accents perdus ne reviennent pas)
  assert.equal(forgetQuestion({ entendu: 'chateau talbo', mot: 'Château Talbot' }), 'Oublier cette correction ? L\'app ne corrigera plus « Chateau Talbo » en « Château Talbot ».');
});
test('corrListHtml : une ligne par correction, textes échappés, bouton « Oublier » numéroté', () => {
  const html = corrListHtml([{ champ: 'nom', entendu: 'x<b>', mot: 'Y & "Z"', date: 1 }, { champ: 'cepage', entendu: 'merlo', mot: 'Merlot', date: 0 }]);
  assert.ok(!html.includes('<b>'));
  assert.ok(html.includes('X&lt;b&gt;') && html.includes('Y &amp;'));
  assert.ok(html.includes('« Merlo » → « Merlot »'));
  assert.ok(html.includes('data-act="corr-forget" data-i="0"') && html.includes('data-act="corr-forget" data-i="1"'));
  assert.ok(html.includes('Nom') && html.includes('Cépage') && html.includes('Oublier'));
});
test('corrListHtml : liste vide → phrase courte', () => {
  assert.match(corrListHtml([]), /Aucune correction retenue pour l'instant\./);
  assert.ok(!corrListHtml([]).includes('corr-forget'));
});
test('memoryFromBackup : fichier sans corrections (ancienne sauvegarde) → rien à écrire', () => {
  assert.equal(memoryFromBackup(mem3, undefined), null);
  assert.equal(memoryFromBackup(mem3, null), null);
});
test('memoryFromBackup : corrections abîmées ou vides → rien à écrire, mémoire de l\'appareil intacte', () => {
  assert.equal(memoryFromBackup(mem3, 'oops'), null);
  assert.equal(memoryFromBackup(mem3, { v: 9, items: [{}] }), null);
  assert.equal(memoryFromBackup(mem3, { v: 1, items: [] }), null);
});
test('memoryFromBackup : corrections du fichier ajoutées, le fichier l\'emporte à clé égale', () => {
  const file = { v: 1, items: [{ champ: 'nom', entendu: 'Talbo', mot: 'Talbot', date: 50 }, { champ: 'appellation', entendu: 'pauyac', mot: 'Pauillac', date: 60 }] };
  const m = memoryFromBackup(mem3, file);
  assert.equal(m.items.length, 4);
  assert.equal(m.items.find((it) => it.entendu === 'talbo').mot, 'Talbot');
  assert.ok(m.items.some((it) => it.entendu === 'merlo'));
});

// ---------- Revue finale ----------
test('saveLessons (R17) : une correction de l\'app enregistrée telle quelle n\'apprend rien', () => {
  // La cave a « Château Simon », la photo lit « Château Simone » (un vin réel), corrigé seul en « Château Simon »
  const snap = { heard: { nom: 'Château Simone' }, chosen: [], wrote: { nom: 'Château Simon' } };
  assert.equal(saveLessons(readMemory(null), snap, { nom: 'Château Simon' }, () => false, 1).items.length, 0);
  // Retapé par l'utilisateur (autre valeur que celle écrite par l'app) : appris
  const typed = saveLessons(readMemory(null), { heard: { nom: 'Château Talbo' }, chosen: [], wrote: { nom: 'Château Talbo' } }, { nom: 'Château Talbot' }, () => false, 1);
  assert.equal(memoryMap(typed, 'nom').get('chateau talbo'), 'Château Talbot');
  // Proposition choisie : appris, même identique à la valeur écrite
  const chosen = saveLessons(readMemory(null), { heard: { nom: 'Château Simone' }, chosen: ['nom'], wrote: { nom: 'Château Simon' } }, { nom: 'Château Simon' }, () => false, 1);
  assert.equal(memoryMap(chosen, 'nom').get('chateau simone'), 'Château Simon');
});
test('saveLessons (R17) : enregistré tel quel oublie toujours les entrées sur cette valeur', () => {
  const mem = learn(readMemory(null), { champ: 'nom', entendu: 'Château Simon', enregistre: 'Château Simone' }, 1);
  const next = saveLessons(mem, { heard: { nom: 'Château Simone' }, chosen: [], wrote: { nom: 'Château Simon' } }, { nom: 'Château Simon' }, () => false, 2);
  assert.equal(memoryMap(next, 'nom').size, 0);
});
test('saveLessons (R17) : cépages, seul le cépage retapé est appris', () => {
  // L'app avait corrigé « Merlo » en « Merlot » (sûr) et gardé « Malbeck » (douteux) ; l'utilisateur retape « Malbec »
  const snap = { heard: { cepage: 'Merlo, Malbeck' }, chosen: [], wrote: { cepage: 'Merlot, Malbeck' } };
  const mem = saveLessons(readMemory(null), snap, { cepage: 'Merlot, Malbec' }, () => false, 1);
  assert.equal(memoryMap(mem, 'cepage').get('merlo'), undefined);
  assert.equal(memoryMap(mem, 'cepage').get('malbeck'), 'Malbec');
});
test('recordFill (R17) : garde ce que l\'app a écrit, oublié avec le champ vidé', () => {
  const m = { entendu: 'Château Simone', valeur: 'Château Simon', etat: 'sure', propositions: [], source: 'cave' };
  let s = recordFill({ heard: {}, notes: {}, chosen: [] }, { nom: m });
  assert.deepEqual(s.wrote, { nom: 'Château Simon' });
  s = recordFill(s, {}, ['nom']);
  assert.deepEqual(s.wrote, {});
});
test('matchValue (R18) : un vrai nom absent du dictionnaire ne déclenche pas de question', () => {
  // Voisins lointains ou au mot de tête différent : écartés, le nom entendu est gardé sans « Vouliez-vous dire ? »
  assert.equal(matchValue('Château Gloria', { dict: dict(['Gloria Ferrer Caves & Vineyards', 'Domaine Gloria']) }).etat, 'aucune');
  assert.equal(matchValue('Château Simone', { dict: dict(['Domaine Simone', 'Château Simonet Lamarque']) }).etat, 'aucune');
  // Le même voisin au même mot de tête, dans l'écart normal : toujours proposé
  assert.deepEqual(matchValue('Château Lagrang', { dict: dict(['Château Lagrange', 'Domaine Lagrange']) }).propositions, ['Château Lagrange']);
  // Gardés : Lafon / Lafond, Lafite / Lafitte (et nom tronqué), Meursault / Boursault
  const lafont = matchValue('Château Lafont', { dict: dict(['Château Lafon', 'Château Lafond']) });
  assert.deepEqual([lafont.etat, new Set(lafont.propositions)], ['doute', new Set(['Château Lafon', 'Château Lafond'])]);
  const lafite = matchValue('Château Lafite', { dict: dict(['Château Lafitte', 'Château Lafite Rothschild']) });
  assert.deepEqual([lafite.etat, new Set(lafite.propositions)], ['doute', new Set(['Château Lafitte', 'Château Lafite Rothschild'])]);
  assert.equal(matchValue('Château de Meursault', { dict: dict(['Château de Boursault']) }).etat, 'doute');
});
test('learn (revue finale) : en-tête retiré comme dans les index, sans changer le résultat', () => {
  assert.equal(learn(readMemory(null), { champ: 'nom', entendu: 'Château Margaux', enregistre: 'Château Marquis' }, 1).items.length, 0);
  assert.equal(learn(readMemory(null), { champ: 'nom', entendu: 'Château Talbo', enregistre: 'Château Talbot' }, 1).items.length, 1);
  // Un mot seul n'a pas d'en-tête : « Champagne » tout court reste comparé en entier
  assert.equal(learn(readMemory(null), { champ: 'appellation', entendu: 'Champagn', enregistre: 'Champagne' }, 1).items.length, 1);
});
