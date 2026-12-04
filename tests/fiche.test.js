import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FICHE_STANDARD, FICHE_FIXED, MAX_CUSTOM, MAX_LABEL, DEFAULT_FICHE, normalizeFiche,
  addCustomField, renameField, setFieldVisible, moveField, removeCustomField, setNameField,
  isCustomKey, fieldValue, mergeChamps, splitChampValues, displayName, ficheRows, searchText,
  fillableFields, isFieldVisible, ficheFromBackup, suggestionsFor, suggestions, champsChanges,
  resetFiche, customFieldCount, hasFieldLabel, champsOf, inheritableCustomKeys,
} from '../js/lib.js';

const keys = (f) => f.fields.map((x) => x.key);
const labelOf = (f, key) => f.fields.find((x) => x.key === key).label;

test('fiche : la liste standard, dans l\'ordre prévu', () => {
  assert.deepEqual(FICHE_STANDARD.map((x) => x.key), ['nom', 'couleur', 'millesime', 'apogee', 'appellation', 'region', 'cepage', 'prix', 'note', 'commentaire']);
  assert.equal(FICHE_STANDARD[0].label, 'Nom / Domaine / Château');
  assert.equal(FICHE_STANDARD[3].label, 'À boire jusqu\'en');
  assert.deepEqual(FICHE_FIXED, ['nom', 'couleur']);
  assert.equal(MAX_CUSTOM, 12);
  assert.equal(MAX_LABEL, 40);
});

test('fiche : la fiche par défaut montre tout et ne compose pas le nom', () => {
  assert.equal(DEFAULT_FICHE.v, 1);
  assert.equal(DEFAULT_FICHE.next, 1);
  assert.deepEqual(DEFAULT_FICHE.nom, []);
  assert.deepEqual(keys(DEFAULT_FICHE), FICHE_STANDARD.map((x) => x.key));
  assert.ok(DEFAULT_FICHE.fields.every((x) => x.visible === true));
});

test('normalizeFiche : tout ce qui n\'est pas un objet donne la fiche par défaut', () => {
  for (const raw of [undefined, null, 'x', 42, [], {}]) assert.deepEqual(normalizeFiche(raw), DEFAULT_FICHE);
  const copie = normalizeFiche(undefined);
  copie.fields[0].label = 'Autre';
  assert.equal(DEFAULT_FICHE.fields[0].label, 'Nom / Domaine / Château');
});

test('normalizeFiche : nom et couleur restent en tête et visibles', () => {
  const f = normalizeFiche({ fields: [
    { key: 'prix', visible: true },
    { key: 'couleur', visible: false },
    { key: 'nom', visible: false },
    { key: 'cepage', visible: false },
  ] });
  assert.deepEqual(keys(f).slice(0, 4), ['nom', 'couleur', 'prix', 'cepage']);
  assert.equal(f.fields[0].visible, true);
  assert.equal(f.fields[1].visible, true);
  assert.equal(f.fields[3].visible, false);
  assert.equal(keys(f).length, FICHE_STANDARD.length);
});

test('normalizeFiche : clés standard inconnues ou en double écartées, manquantes ajoutées visibles', () => {
  const f = normalizeFiche({ fields: [{ key: 'inconnu' }, { key: 'region' }, { key: 'region', visible: false }] });
  assert.ok(!keys(f).includes('inconnu'));
  assert.equal(keys(f).filter((k) => k === 'region').length, 1);
  assert.equal(f.fields.find((x) => x.key === 'region').visible, true);
  assert.equal(f.fields.find((x) => x.key === 'prix').visible, true);
});

test('normalizeFiche : un champ sans visible: false est visible', () => {
  const f = normalizeFiche({ fields: [{ key: 'prix' }, { key: 'note', visible: false }] });
  assert.equal(f.fields.find((x) => x.key === 'prix').visible, true);
  assert.equal(f.fields.find((x) => x.key === 'note').visible, false);
});

test('normalizeFiche : champs personnalisés, clés valides, sans doublon, 12 au plus', () => {
  const f = normalizeFiche({ fields: [{ key: 'x1', label: 'A' }, { key: 'x1', label: 'B' }, { key: '<b>', label: 'C' }, { key: 'x', label: 'D' }] });
  assert.deepEqual(keys(f).filter((k) => isCustomKey(k)), ['x1']);
  assert.equal(labelOf(f, 'x1'), 'A');
  const beaucoup = normalizeFiche({ fields: Array.from({ length: 13 }, (_, i) => ({ key: `x${i + 1}`, label: `C${i + 1}` })) });
  const customs = keys(beaucoup).filter((k) => isCustomKey(k));
  assert.equal(customs.length, 12);
  assert.ok(!customs.includes('x13'));
});

test('normalizeFiche : libellés rognés, coupés à 40, jamais vides', () => {
  const f = normalizeFiche({ fields: [
    { key: 'x1', label: '  <b>Cuvée</b>  ' },
    { key: 'x2', label: 'a'.repeat(60) },
    { key: 'x3', label: '' },
    { key: 'x4', label: 'Lieu   de    garde' },
    { key: 'prix', label: '   ' },
    { key: 'note', label: 42 },
  ] });
  assert.equal(labelOf(f, 'x1'), '<b>Cuvée</b>');
  assert.equal(labelOf(f, 'x2'), 'a'.repeat(40));
  assert.equal(labelOf(f, 'x3'), 'Champ');
  assert.equal(labelOf(f, 'x4'), 'Lieu de garde');
  assert.equal(labelOf(f, 'prix'), 'Prix (€)');
  assert.equal(labelOf(f, 'note'), 'Note (/20)');
});

test('normalizeFiche : next dépasse toujours le plus grand numéro personnalisé', () => {
  assert.equal(normalizeFiche({ fields: [{ key: 'x7' }] }).next, 8);
  assert.equal(normalizeFiche({ next: 20, fields: [{ key: 'x2' }] }).next, 20);
  assert.equal(normalizeFiche({ next: 'abc', fields: [] }).next, 1);
  assert.equal(normalizeFiche({ next: -4, fields: [] }).next, 1);
});

test('normalizeFiche : nom ne garde que des clés existantes non fixes', () => {
  const f = normalizeFiche({ fields: [{ key: 'x1' }], nom: ['x1', 'nom', 'couleur', 'inconnu', 'x9', 'x1', 'cepage', 42] });
  assert.deepEqual(f.nom, ['x1', 'cepage']);
  assert.deepEqual(normalizeFiche({ nom: 'x1' }).nom, []);
});

test('addCustomField, removeCustomField : la clé d\'un champ supprimé n\'est jamais réutilisée', () => {
  let f = DEFAULT_FICHE;
  f = addCustomField(f, 'Cuvée');
  f = addCustomField(f, 'Lieu');
  f = addCustomField(f, 'Offert par');
  assert.deepEqual(keys(f).filter(isCustomKey), ['x1', 'x2', 'x3']);
  f = setNameField(f, 'x2', true);
  assert.deepEqual(f.nom, ['x2']);
  f = removeCustomField(f, 'x2');
  assert.ok(!keys(f).includes('x2'));
  assert.deepEqual(f.nom, []);
  assert.equal(f.next, 4);
  f = addCustomField(f, 'Autre');
  assert.deepEqual(keys(f).filter(isCustomKey), ['x1', 'x3', 'x4']);
  assert.equal(f.next, 5);
  assert.equal(DEFAULT_FICHE.next, 1);
  assert.equal(DEFAULT_FICHE.fields.length, FICHE_STANDARD.length);
});

test('addCustomField : refuse le 13e champ', () => {
  let f = DEFAULT_FICHE;
  for (let i = 0; i < MAX_CUSTOM; i++) f = addCustomField(f, `C${i}`);
  assert.equal(f.fields.filter((x) => isCustomKey(x.key)).length, MAX_CUSTOM);
  assert.deepEqual(addCustomField(f, 'Un de trop'), f);
});

test('addCustomField : libellé vide devient « Champ »', () => {
  assert.equal(labelOf(addCustomField(DEFAULT_FICHE, '  '), 'x1'), 'Champ');
});

test('removeCustomField : ne retire jamais un champ standard', () => {
  assert.deepEqual(removeCustomField(DEFAULT_FICHE, 'prix'), DEFAULT_FICHE);
  assert.deepEqual(removeCustomField(DEFAULT_FICHE, 'nom'), DEFAULT_FICHE);
});

test('renameField : renomme un champ, libellé vide = libellé standard', () => {
  let f = renameField(DEFAULT_FICHE, 'prix', '  Prix d\'achat ');
  assert.equal(labelOf(f, 'prix'), 'Prix d\'achat');
  f = renameField(f, 'prix', '');
  assert.equal(labelOf(f, 'prix'), 'Prix (€)');
  assert.deepEqual(renameField(DEFAULT_FICHE, 'inconnu', 'X'), DEFAULT_FICHE);
});

test('setFieldVisible : masque et montre, sauf nom et couleur', () => {
  assert.deepEqual(setFieldVisible(DEFAULT_FICHE, 'nom', false), DEFAULT_FICHE);
  assert.deepEqual(setFieldVisible(DEFAULT_FICHE, 'couleur', false), DEFAULT_FICHE);
  const f = setFieldVisible(DEFAULT_FICHE, 'prix', false);
  assert.equal(f.fields.find((x) => x.key === 'prix').visible, false);
  assert.equal(setFieldVisible(f, 'prix', true).fields.find((x) => x.key === 'prix').visible, true);
});

test('moveField : échange avec le voisin sans passer au-dessus de couleur', () => {
  const f = moveField(DEFAULT_FICHE, 'prix', -1);
  assert.deepEqual(keys(f).slice(6, 9), ['prix', 'cepage', 'note']);
  assert.deepEqual(keys(moveField(DEFAULT_FICHE, 'millesime', -1)), keys(DEFAULT_FICHE));
  assert.deepEqual(keys(moveField(DEFAULT_FICHE, 'commentaire', 1)), keys(DEFAULT_FICHE));
  assert.deepEqual(keys(moveField(DEFAULT_FICHE, 'nom', 1)), keys(DEFAULT_FICHE));
  const bas = moveField(DEFAULT_FICHE, 'apogee', 1);
  assert.deepEqual(keys(bas).slice(2, 5), ['millesime', 'appellation', 'apogee']);
});

test('setNameField : ajoute ou retire un champ du nom affiché, jamais nom ni couleur', () => {
  let f = addCustomField(DEFAULT_FICHE, 'Cuvée');
  f = setNameField(f, 'x1', true);
  f = setNameField(f, 'appellation', true);
  assert.deepEqual(f.nom, ['appellation', 'x1']);
  assert.deepEqual(setNameField(f, 'nom', true).nom, ['appellation', 'x1']);
  assert.deepEqual(setNameField(f, 'couleur', true).nom, ['appellation', 'x1']);
  assert.deepEqual(setNameField(f, 'inconnu', true).nom, ['appellation', 'x1']);
  assert.deepEqual(setNameField(f, 'appellation', false).nom, ['x1']);
});

test('isCustomKey, fieldValue : lecture d\'une valeur standard ou personnalisée', () => {
  assert.equal(isCustomKey('x12'), true);
  assert.equal(isCustomKey('x'), false);
  assert.equal(isCustomKey('prix'), false);
  assert.equal(isCustomKey('<b>'), false);
  const b = { nom: 'A', prix: 12, champs: { x1: 'Les Charmots' } };
  assert.equal(fieldValue(b, 'x1'), 'Les Charmots');
  assert.equal(fieldValue(b, 'prix'), '12');
  assert.equal(fieldValue(b, 'region'), '');
  assert.equal(fieldValue(b, 'x2'), '');
  assert.equal(fieldValue({ nom: 'A' }, 'x1'), '');
});

test('mergeChamps : retire les valeurs vides, garde les autres', () => {
  assert.equal(mergeChamps(undefined, { x1: '' }), undefined);
  assert.equal(mergeChamps({}, {}), undefined);
  assert.deepEqual(mergeChamps({ x1: 'a', x2: 'b' }, { x1: '' }), { x2: 'b' });
  assert.deepEqual(mergeChamps({ x1: 'a' }, { x2: 'c' }), { x1: 'a', x2: 'c' });
  assert.deepEqual(mergeChamps({ x9: 'caché' }, { x1: 'a' }), { x9: 'caché', x1: 'a' });
  assert.deepEqual(mergeChamps({ x1: 'a' }, { x1: 'b' }), { x1: 'b' });
});

test('splitChampValues : sépare les champs personnalisés du formulaire', () => {
  assert.deepEqual(splitChampValues({ nom: 'A', champ_x1: 'Les Charmots' }), { fields: { nom: 'A' }, champs: { x1: 'Les Charmots' } });
  assert.deepEqual(splitChampValues({ nom: 'A' }), { fields: { nom: 'A' }, champs: {} });
});

const pommard = { nom: 'Pommard', prix: 45, note: 17, region: 'Bourgogne', couleur: 'rouge', champs: { x1: 'Les Charmots', x2: 'Cadeau' } };

test('displayName : ajoute les champs choisis, un par un, séparés par « – »', () => {
  let f = addCustomField(DEFAULT_FICHE, 'Cuvée');
  f = setNameField(f, 'x1', true);
  assert.equal(displayName(f, pommard), 'Pommard – Les Charmots');
  assert.equal(displayName(f, { nom: 'Pommard', champs: { x1: '' } }), 'Pommard');
  assert.equal(displayName(f, { nom: 'Pommard' }), 'Pommard');
  assert.equal(displayName(setFieldVisible(f, 'x1', false), pommard), 'Pommard');
  assert.equal(displayName(f, { champs: { x1: '' } }), '');
  assert.equal(displayName(DEFAULT_FICHE, pommard), 'Pommard');
});

test('displayName : un champ standard peut compléter le nom', () => {
  const f = setNameField(DEFAULT_FICHE, 'millesime', true);
  assert.equal(displayName(f, { nom: 'Pommard', millesime: 2015 }), 'Pommard – 2015');
});

test('ficheRows : champs visibles et remplis, dans l\'ordre, avec unités', () => {
  let f = addCustomField(DEFAULT_FICHE, 'Cuvée');
  f = addCustomField(f, 'Offert par');
  f = setFieldVisible(f, 'region', false);
  const rows = ficheRows(f, pommard);
  assert.deepEqual(rows.map((r) => r.key), ['prix', 'note', 'x1', 'x2']);
  assert.deepEqual(rows[0], { key: 'prix', label: 'Prix (€)', value: '45 €' });
  assert.deepEqual(rows[1], { key: 'note', label: 'Note (/20)', value: '17 / 20' });
  assert.deepEqual(rows[2], { key: 'x1', label: 'Cuvée', value: 'Les Charmots' });
  assert.deepEqual(ficheRows(f, { nom: 'A', couleur: 'rouge' }), []);
  assert.deepEqual(ficheRows(setFieldVisible(f, 'x1', false), pommard).map((r) => r.key), ['prix', 'note', 'x2']);
});

test('searchText : contient les valeurs visibles, pas celles des champs cachés', () => {
  let f = addCustomField(DEFAULT_FICHE, 'Cuvée');
  f = setFieldVisible(f, 'region', false);
  const t = searchText(f, pommard);
  assert.ok(t.includes('Pommard'));
  assert.ok(t.includes('Les Charmots'));
  assert.ok(t.includes('45'));
  assert.ok(!t.includes('Bourgogne'));
  assert.ok(!t.includes('rouge'));
});

test('fillableFields : seuls les champs visibles peuvent être remplis par l\'IA', () => {
  let f = addCustomField(DEFAULT_FICHE, 'Cuvée');
  f = addCustomField(f, 'Lieu');
  f = setFieldVisible(f, 'prix', false);
  f = setFieldVisible(f, 'x2', false);
  assert.deepEqual(fillableFields(f), {
    standard: ['millesime', 'apogee', 'appellation', 'region', 'cepage', 'note', 'commentaire'],
    custom: [{ key: 'x1', label: 'Cuvée' }],
  });
});

test('ficheFromBackup : null si ce n\'est pas une fiche, sinon la fiche normalisée', () => {
  assert.equal(ficheFromBackup(undefined), null);
  assert.equal(ficheFromBackup(null), null);
  assert.equal(ficheFromBackup({}), null);
  assert.equal(ficheFromBackup({ fields: 'x' }), null);
  assert.equal(ficheFromBackup([]), null);
  let f = addCustomField(DEFAULT_FICHE, 'Cuvée');
  f = setFieldVisible(f, 'prix', false);
  f = setNameField(f, 'x1', true);
  f = moveField(f, 'note', -1);
  assert.deepEqual(ficheFromBackup(JSON.parse(JSON.stringify(f))), f);
  assert.deepEqual(ficheFromBackup({ fields: [] }), DEFAULT_FICHE);
});

test('normalizeFiche : un JSON relu du disque avec tous les champs standard une seule fois et nom vide', () => {
  const f = normalizeFiche(JSON.parse('{"v":1,"fields":[{"key":"prix"}],"nom":["zz"]}'));
  assert.deepEqual(keys(f).slice().sort(), FICHE_STANDARD.map((s) => s.key).sort());
  assert.equal(keys(f).filter((k) => k === 'prix').length, 1);
  assert.deepEqual(f.nom, []);
});

test('mergeChamps : une valeur undefined ou null dans les nouvelles ne supprime pas l\'ancienne', () => {
  assert.deepEqual(mergeChamps({ x1: 'a', x2: 'b' }, { x1: undefined, x2: null }), { x1: 'a', x2: 'b' });
  assert.deepEqual(mergeChamps({ x1: 'a', x2: 'b' }, { x1: '', x2: 'c' }), { x2: 'c' });
  assert.equal(mergeChamps({ x1: 'a' }, { x1: '' }), undefined);
});

test('normalizeFiche : une clé personnalisée de plus de 6 chiffres est écartée, l\'ajout reste possible', () => {
  const huge = `x${'9'.repeat(400)}`;
  const f = normalizeFiche({ fields: [{ key: huge, label: 'Énorme' }, { key: 'x1234567', label: 'Trop long' }, { key: 'x999999', label: 'Limite' }] });
  assert.ok(!keys(f).includes(huge));
  assert.ok(!keys(f).includes('x1234567'));
  assert.ok(keys(f).includes('x999999'));
  assert.ok(Number.isFinite(f.next));
  const g = addCustomField(normalizeFiche({ fields: [{ key: huge, label: 'Énorme' }] }), 'Cuvée');
  assert.ok(keys(g).includes('x1'));
  assert.equal(labelOf(g, 'x1'), 'Cuvée');
});

test('suggestionsFor : les valeurs d\'un champ personnalisé, les plus fréquentes d\'abord', () => {
  const list = [
    { nom: 'A', champs: { x1: 'Cave Dupont' } },
    { nom: 'B', champs: { x1: 'Salon' } },
    { nom: 'C', champs: { x1: ' Salon ' } },
    { nom: 'D' },
    { nom: 'E', champs: { x1: '' } },
    { nom: 'F', champs: { x1: 'Anniversaire' } },
  ];
  assert.deepEqual(suggestionsFor(list, 'x1'), ['Salon', 'Anniversaire', 'Cave Dupont']);
});

test('suggestionsFor : pour un champ standard, même résultat que suggestions', () => {
  const list = [{ region: 'Bordeaux' }, { region: 'Loire' }, { region: 'bordeaux' }, { region: '' }, {}];
  assert.deepEqual(suggestionsFor(list, 'region'), suggestions(list, 'region'));
});

test('mergeChamps : un champ caché garde sa valeur quand le formulaire n\'envoie que les champs visibles', () => {
  assert.deepEqual(mergeChamps({ x1: 'caché', x2: 'ancien' }, { x2: 'nouveau' }), { x1: 'caché', x2: 'nouveau' });
});

test('mergeChamps : une fiche sans champs personnalisés reste sans la clé champs', () => {
  const old = { nom: 'Margaux' };
  const merged = mergeChamps(old.champs, {});
  assert.equal(merged, undefined);
  const rec = { ...old, champs: merged };
  if (rec.champs === undefined) delete rec.champs;
  assert.ok(!('champs' in rec));
});

test('normalizeFiche : next ne dépasse jamais 999999', () => {
  assert.equal(normalizeFiche({ next: 5e9, fields: [] }).next, 999999);
  assert.equal(normalizeFiche({ next: Number.MAX_SAFE_INTEGER, fields: [] }).next, 999999);
  const g = addCustomField(normalizeFiche({ next: 5e9, fields: [] }), 'Cuvée');
  assert.ok(keys(g).includes('x999999'));
});

test('champsChanges : seulement les champs personnalisés modifiés, une valeur effacée devient vide', () => {
  assert.deepEqual(champsChanges({ x1: 'a', x2: 'b', x3: 'c' }, { x1: 'a', x2: 'B', x4: 'd' }), { x2: 'B', x3: '', x4: 'd' });
  assert.deepEqual(champsChanges(undefined, undefined), {});
  assert.deepEqual(champsChanges({ x1: 'a', x2: 'b' }, { x2: 'b', x1: 'a' }), {});
});

test('champsChanges : appliqué à une bouteille identique, ses champs cachés restent', () => {
  const twin = { x1: 'a', x5: 'propre au jumeau' };
  assert.deepEqual(mergeChamps(twin, champsChanges({ x1: 'a' }, { x1: 'z' })), { x1: 'z', x5: 'propre au jumeau' });
});

test('isFieldVisible : vrai pour un champ visible, faux pour un champ caché ou inconnu', () => {
  const f = setFieldVisible(DEFAULT_FICHE, 'prix', false);
  assert.equal(isFieldVisible(f, 'millesime'), true);
  assert.equal(isFieldVisible(f, 'prix'), false);
  assert.equal(isFieldVisible(f, 'x9'), false);
});

test('resetFiche : champs standard d\'origine, champs ajoutés gardés mais cachés à la fin, sans réutiliser une clé', () => {
  let f = addCustomField(addCustomField(DEFAULT_FICHE, 'Cuvée'), 'Lieu-dit');
  f = setFieldVisible(renameField(f, 'nom', 'Domaine'), 'prix', false);
  f = setNameField(moveField(f, 'x1', -1), 'x1', true);
  const r = resetFiche(f);
  assert.deepEqual(r.fields, [...DEFAULT_FICHE.fields, { key: 'x1', label: 'Cuvée', visible: false }, { key: 'x2', label: 'Lieu-dit', visible: false }]);
  assert.deepEqual(r.nom, []);
  assert.equal(r.next, 3);
  assert.ok(keys(addCustomField(r, 'Parcelle')).includes('x3'));
  assert.deepEqual(resetFiche(removeCustomField(f, 'x2')).fields.slice(-1), [{ key: 'x1', label: 'Cuvée', visible: false }]);
  assert.equal(resetFiche(removeCustomField(f, 'x2')).next, 3);
  assert.deepEqual(resetFiche('n\'importe quoi'), DEFAULT_FICHE);
});

test('customFieldCount : compte les champs ajoutés', () => {
  assert.equal(customFieldCount(DEFAULT_FICHE), 0);
  let f = DEFAULT_FICHE;
  for (let i = 0; i < MAX_CUSTOM + 2; i++) f = addCustomField(f, `C${i}`);
  assert.equal(customFieldCount(f), MAX_CUSTOM);
  assert.equal(customFieldCount(null), 0);
});

test('hasFieldLabel : même nom sans tenir compte des majuscules, accents et espaces', () => {
  const f = addCustomField(DEFAULT_FICHE, 'Cuvée');
  assert.equal(hasFieldLabel(f, '  cuvee '), true);
  assert.equal(hasFieldLabel(f, 'RÉGION'), true);
  assert.equal(hasFieldLabel(f, 'Lieu-dit'), false);
  assert.equal(hasFieldLabel(f, '   '), false);
  assert.equal(hasFieldLabel(f, undefined), false);
});

test('hasFieldLabel : en renommant, le champ lui-même ne compte pas', () => {
  const f = addCustomField(DEFAULT_FICHE, 'Cuvée');
  assert.equal(hasFieldLabel(f, 'CUVEE', 'x1'), false);
  assert.equal(hasFieldLabel(f, 'Région', 'x1'), true);
  assert.equal(hasFieldLabel(f, 'cuvée', 'region'), true);
});

test('inheritableCustomKeys : les champs ajoutés repris d\'un vin connu, sauf ceux du nom', () => {
  const f = addCustomField(addCustomField(DEFAULT_FICHE, 'Cuvée'), 'Lieu-dit');
  assert.deepEqual(inheritableCustomKeys(f), ['x1', 'x2']);
  assert.deepEqual(inheritableCustomKeys(setNameField(f, 'x1', true)), ['x2']);
  assert.deepEqual(inheritableCustomKeys(DEFAULT_FICHE), []);
  assert.deepEqual(inheritableCustomKeys(null), []);
});

test('des champs illisibles (texte au lieu d\'un objet) sont lus comme absents', () => {
  const b = { nom: 'Pommard', champs: 'text' };
  assert.equal(fieldValue(b, 'x1'), '');
  assert.equal(fieldValue({ nom: 'A', champs: ['a'] }, 'x1'), '');
  assert.equal(champsOf(b), undefined);
  assert.equal(mergeChamps('text', {}), undefined);
  assert.deepEqual(mergeChamps('text', { x1: 'a' }), { x1: 'a' });
  assert.deepEqual(mergeChamps({ x1: 'a' }, 'text'), { x1: 'a' });
  assert.deepEqual(champsChanges('text', { x1: 'a' }), { x1: 'a' });
  assert.deepEqual(champsChanges({ x1: 'a' }, 'text'), { x1: '' });
  assert.equal(displayName(normalizeFiche({ nom: ['x1'], fields: [{ key: 'x1', label: 'Cuvée' }] }), b), 'Pommard');
  assert.equal(searchText(normalizeFiche(null), b), 'Pommard');
});
