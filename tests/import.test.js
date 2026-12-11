import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  guessPlan, applyPlan, colorFromText, dedupeWines, layoutForPlan, wineToRecord, catalogueId,
  searchCatalogue, mergeCatalogue, stockCount, nextCount, stockSummary, stockSplit, stockGroups, stockLine, stockRow, stockDetail, catalogueFromBackup, catalogueToKeep, warmCatalogueIndex, normalizeFiche, addCustomField, DEFAULT_FICHE,
  displayName, setNameField, setFieldVisible, suggestionRow, fillPlan, suggestionList,
  inflateRaw, canInflate, winesText, importErrorMessage, importSummary, importDoneMessage, planWithRefusals, setColumnRole,
  rolePickerOptions, nameRuleText, previewLines, importPreview, MAX_CUSTOM, withGuessedSheets, columnSamples, importResultMessage, layoutAfterUndo, announcementDue,
  remapCatalogueChamps, renameField, restoredFiche, keptText, asideText, importHeadline, importReplacedMessage, replaceQuestion, bottlesText,
} from '../js/lib.js';
import { deflateRawSync } from 'node:zlib';

const HEADER = ['Référence', 'Domaine', 'Couleur', 'Région', 'Appellation', 'Classement', 'Parcellaire', 'Millésime', 'Format', 'Stock 31/12/2025', 'Achats 2026', 'Écart'];
const blank = () => HEADER.map(() => '');
const stock = {
  name: 'Stock',
  rows: [
    ['Inventaire de la cave', ...blank().slice(1)],
    blank(),
    ['Inventaire', 'Cave', 'Janvier 2026', ...blank().slice(3)],
    blank(), blank(), blank(), blank(),
    HEADER,
    ['R1', 'Domaine des Tilleuls', 'Rouge', 'Bourgogne', 'Gevrey-Chambertin', '1er Cru', 'Les Cazetiers', '2019', '75 cl', '6', '0', '0'],
    ['R2', 'Domaine des Tilleuls', 'Rouge', 'Bourgogne', 'Gevrey-Chambertin', '1er Cru', 'Clos Saint-Jacques', '2019', '75 cl', '3', '0', '0'],
    blank(),
    ['R3', 'Château Lamarque-Vieux', 'Rosé', 'Provence', 'Côtes de Provence', '', '', 'NV', '75 cl', '12', '', ''],
    ['R4', 'Maison Perlière', 'Champagne', 'Champagne', 'Champagne', '', '', '45123', 'Magnum', '2', '', ''],
    ['Total', '', '', '', '', '', '', '', '', '23', '', ''],
    ['', 'Total', '', '', '', '', '', '', '', '23', '', ''],
  ],
};
const achats = {
  name: 'Achats 2026',
  rows: [
    ['Facture', 'Fournisseur', 'Domaine', 'Millésime', 'Parcellaire', 'Quantité', 'PU HT'],
    ['F001', 'Cavavin Sud', 'Domaine des Tilleuls', '2019', 'Les Cazetiers', '6', ' 27,5 € '],
    ['F002', 'Cavavin Sud', 'Clos des Ormes', '2021', '', '12', 'gratuit'],
  ],
};
const factures = { name: 'Factures', rows: [['Facture', 'Fournisseur', 'Quantité', 'PU HT'], ['F001', 'Cavavin Sud', '6', '27,5']] };
const sorties = {
  name: 'Sorties',
  rows: [['Date de sortie', 'Domaine', 'Millésime', 'Quantité sortie', 'Facture', 'Écart'], ['45200', 'Domaine des Tilleuls', '2019', '1', 'F009', '0']],
};
const SHEETS = [stock, achats, factures, sorties];

const roleOf = (sheet, header) => sheet.columns.find((c) => c.header === header)?.role;
const withAchats = () => {
  const plan = guessPlan(SHEETS);
  return { ...plan, sheets: plan.sheets.map((s, i) => (i === 1 ? { ...s, use: true } : s)) };
};

test('guessPlan : trouve la ligne d\'en-tête sous les lignes de titre', () => {
  const plan = guessPlan(SHEETS);
  assert.equal(plan.sheets[0].index, 0);
  assert.equal(plan.sheets[0].headerRow, 7);
  assert.equal(plan.sheets[1].headerRow, 0);
});

test('guessPlan : rôles des colonnes de l\'inventaire', () => {
  const s = guessPlan(SHEETS).sheets[0];
  assert.equal(roleOf(s, 'Domaine'), 'nom');
  assert.equal(roleOf(s, 'Couleur'), 'couleur');
  assert.equal(roleOf(s, 'Région'), 'region');
  assert.equal(roleOf(s, 'Appellation'), 'appellation');
  assert.equal(roleOf(s, 'Millésime'), 'millesime');
  for (const h of ['Classement', 'Parcellaire', 'Format']) assert.equal(roleOf(s, h), 'custom', h);
  for (const h of ['Référence', 'Stock 31/12/2025', 'Achats 2026', 'Écart']) assert.equal(roleOf(s, h), '', h);
  assert.deepEqual(s.columns.map((c) => c.index), HEADER.map((_, i) => i));
  assert.equal(s.use, true);
});

test('guessPlan : feuilles utilisées ou non', () => {
  const plan = guessPlan(SHEETS);
  assert.deepEqual(plan.sheets.map((s) => s.use), [true, false, false, false]);
  assert.deepEqual(plan.sheets.map((s) => s.history), [false, true, true, true]);
  const a = plan.sheets[1];
  assert.equal(roleOf(a, 'Domaine'), 'nom');
  assert.equal(roleOf(a, 'PU HT'), 'prix');
  assert.equal(roleOf(a, 'Quantité'), 'quantite');
  assert.equal(roleOf(a, 'Fournisseur'), '');
  assert.equal(roleOf(plan.sheets[3], 'Quantité sortie'), '');
  assert.deepEqual(plan.nomKeys, ['Parcellaire']);
});

test('guessPlan : synonymes, majuscules et feuille sans en-tête', () => {
  const plan = guessPlan([
    { name: 'a', rows: [['CHATEAU', 'MILLESIME', 'Type', 'Cépages', 'Prix', 'Note', 'À boire jusqu\'en', 'Remarques', 'Cuvée', 'AOC']] },
    { name: 'b', rows: [['1', '2', '3'], ['4', '5', '6']] },
    { name: 'c', rows: [] },
    { name: 'd', rows: [['Producteur', 'Lieu-dit', 'Climat', 'Domaine']] },
  ]);
  const s = plan.sheets[0];
  assert.deepEqual(s.columns.map((c) => c.role), ['nom', 'millesime', 'couleur', 'cepage', 'prix', 'note', 'apogee', 'commentaire', 'custom', 'appellation']);
  assert.equal(plan.sheets[1].use, false);
  assert.equal(plan.sheets[2].use, false);
  assert.equal(plan.sheets[3].use, true);
  assert.equal(roleOf(plan.sheets[3], 'Domaine'), '');
  assert.deepEqual(plan.nomKeys, ['Cuvée', 'Lieu-dit', 'Climat']);
});

test('guessPlan : sans colonne reconnue comme cuvée, nomKeys est vide', () => {
  assert.deepEqual(guessPlan([{ name: 'a', rows: [['Domaine', 'Millésime', 'Format']] }]).nomKeys, []);
});

test('applyPlan : lignes de total et lignes vides ignorées, valeurs nettoyées', () => {
  const plan = withAchats();
  const { wines, skipped } = applyPlan(SHEETS, plan);
  assert.equal(skipped, 3);
  assert.deepEqual(wines.map((w) => w.nom), ['Domaine des Tilleuls', 'Domaine des Tilleuls', 'Château Lamarque-Vieux', 'Maison Perlière', 'Domaine des Tilleuls', 'Clos des Ormes']);
  const [w1, , w3, w4, w5, w6] = wines;
  assert.deepEqual(w1, {
    nom: 'Domaine des Tilleuls', couleur: 'rouge', millesime: '2019', appellation: 'Gevrey-Chambertin', region: 'Bourgogne',
    cepage: '', apogee: '', prix: '', note: '', commentaire: '',
    champs: { Classement: '1er Cru', Parcellaire: 'Les Cazetiers', Format: '75 cl' },
    quantite: '', comptage: '',
  });
  assert.equal(w3.couleur, 'rose');
  assert.equal(w3.millesime, '');
  assert.deepEqual(w3.champs, { Format: '75 cl' });
  assert.equal(w4.couleur, 'bulles');
  assert.equal(w4.millesime, '2023');
  assert.equal(w5.prix, '27.5');
  assert.equal(w5.millesime, '2019');
  assert.deepEqual(w5.champs, { Parcellaire: 'Les Cazetiers' });
  assert.equal(w6.prix, '');
});

test('applyPlan : années, prix et notes', () => {
  const sheets = [{ name: 'a', rows: [
    ['Nom', 'Millésime', 'Apogée', 'Prix', 'Note'],
    ['A', '2023', '2028-2032', '12', '16,5'],
    ['B', 'Vers 1998 ', 'garde', 'abc', '17/20'],
    ['C', '1850', '2150', '1 234,50 €', '-'],
  ] }];
  const { wines } = applyPlan(sheets, guessPlan(sheets));
  assert.deepEqual(wines.map((w) => [w.millesime, w.apogee, w.prix, w.note]), [
    ['2023', '2032', '12', '16.5'],
    ['1998', '', '', '17'],
    ['', '', '1234.5', ''],
  ]);
});

test('applyPlan : seules les feuilles utilisées sont lues', () => {
  assert.equal(applyPlan(SHEETS, guessPlan(SHEETS)).wines.length, 4);
  assert.equal(applyPlan(SHEETS, withAchats()).wines.length, 6);
});

test('colorFromText : table des couleurs', () => {
  const table = {
    Rouge: 'rouge', BLANC: 'blanc', 'Rosé': 'rose', ROSE: 'rose', Champagne: 'bulles', 'Crémant': 'bulles',
    effervescent: 'bulles', 'Pétillant': 'bulles', Mousseux: 'bulles', Bulles: 'bulles', Moelleux: 'liquoreux',
    Liquoreux: 'liquoreux', doux: 'liquoreux', Orange: 'autre', autre: 'autre', inconnu: '', '': '', 'vin rouge': 'rouge',
  };
  for (const [text, want] of Object.entries(table)) assert.equal(colorFromText(text), want, text);
  assert.equal(colorFromText(null), '');
});

const wine = (o) => ({ nom: '', couleur: '', millesime: '', appellation: '', region: '', cepage: '', apogee: '', prix: '', note: '', commentaire: '', champs: {}, ...o });

test('dedupeWines : le même vin sur deux feuilles ne fait qu\'une entrée, complétée', () => {
  const a = wine({ nom: 'Domaine des Tilleuls', millesime: '2019', champs: { Parcellaire: 'Les Cazetiers' } });
  const b = wine({ nom: 'DOMAINE DES TILLEULS', millesime: '2019', appellation: 'Gevrey-Chambertin', prix: '27.5', champs: { Parcellaire: 'les cazetiers', Format: '75 cl' } });
  const out = dedupeWines([a, b], ['Parcellaire']);
  assert.equal(out.length, 1);
  assert.equal(out[0].nom, 'Domaine des Tilleuls');
  assert.equal(out[0].appellation, 'Gevrey-Chambertin');
  assert.equal(out[0].prix, '27.5');
  assert.deepEqual(out[0].champs, { Parcellaire: 'Les Cazetiers', Format: '75 cl' });
  assert.equal(a.appellation, '');
  assert.deepEqual(a.champs, { Parcellaire: 'Les Cazetiers' });
});

test('dedupeWines : deux cuvées ou deux millésimes restent distincts', () => {
  const out = dedupeWines([
    wine({ nom: 'Domaine des Tilleuls', millesime: '2019', champs: { Parcellaire: 'Les Cazetiers' } }),
    wine({ nom: 'Domaine des Tilleuls', millesime: '2019', champs: { Parcellaire: 'Clos Saint-Jacques' } }),
    wine({ nom: 'Domaine des Tilleuls', millesime: '2020', champs: { Parcellaire: 'Clos Saint-Jacques' } }),
    wine({ nom: 'Domaine des Tilleuls', millesime: '2019', appellation: 'Chablis', champs: { Parcellaire: 'Clos Saint-Jacques' } }),
    wine({ nom: 'Domaine des Tilleuls', millesime: '2019', appellation: 'Pommard', champs: { Parcellaire: 'Clos Saint-Jacques' } }),
  ], ['Parcellaire']);
  assert.equal(out.length, 5);
});

test('dedupeWines : l\'inventaire et les achats cochés donnent les vins sans doublon', () => {
  const out = dedupeWines(applyPlan(SHEETS, withAchats()).wines);
  assert.equal(out.length, 5);
  assert.equal(out[0].prix, '27.5');
  assert.equal(out[0].champs.Fournisseur, undefined);
});

test('dedupeWines : deux formats du même vin restent deux vins', () => {
  const out = dedupeWines([
    wine({ nom: 'Vincent Pinard', millesime: '2023', champs: { Parcellaire: 'Charlouise', Format: '150cl' }, quantite: '3' }),
    wine({ nom: 'Vincent Pinard', millesime: '2023', champs: { Parcellaire: 'Charlouise', Format: '75cl' }, quantite: '144' }),
    wine({ nom: 'Vincent Pinard', millesime: '2023', appellation: 'Sancerre', champs: { Parcellaire: 'Charlouise' } }),
  ]);
  assert.deepEqual(out.map((w) => [w.champs.Format, w.quantite]), [['150cl', '3'], ['75cl', '144'], [undefined, undefined]]);
});

test('dedupeWines : un vin complété par un autre qui en dit plus, même plus loin dans la liste', () => {
  const out = dedupeWines([
    wine({ nom: 'A', millesime: '2019' }),
    wine({ nom: 'A', millesime: '2019', appellation: 'Givry' }),
    wine({ nom: 'A', millesime: '2019', appellation: 'Givry', couleur: 'rouge' }),
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].couleur, 'rouge');
});

const planWith = (customs, extra = {}) => ({
  sheets: [{ index: 0, use: true, headerRow: 0, columns: [{ index: 0, header: 'Domaine', role: 'nom' }, ...customs.map((h, i) => ({ index: i + 1, header: h, role: 'custom' }))] }],
  nomKeys: [],
  ...extra,
});

test('layoutForPlan : ajoute les champs, réutilise un champ existant, renomme Nom', () => {
  const start = addCustomField(DEFAULT_FICHE, 'Parcellaire');
  const before = JSON.stringify(start);
  const { fiche, keys } = layoutForPlan(start, planWith(['Classement', 'parcellaire', 'Format'], { nomKeys: ['parcellaire'] }));
  assert.equal(JSON.stringify(start), before);
  assert.deepEqual(keys, { Classement: 'x2', parcellaire: 'x1', Format: 'x3' });
  assert.equal(fiche.fields.find((x) => x.key === 'nom').label, 'Domaine');
  assert.equal(fiche.fields.find((x) => x.key === 'x2').label, 'Classement');
  assert.deepEqual(fiche.nom, ['x1']);
  assert.equal(displayName(fiche, { nom: 'Domaine des Tilleuls', champs: { x1: 'Les Cazetiers' } }), 'Domaine des Tilleuls – Les Cazetiers');
});

test('layoutForPlan : s\'arrête sans bruit à 12 champs', () => {
  const headers = Array.from({ length: 13 }, (_, i) => `Champ ${i + 1}`);
  const { fiche, keys } = layoutForPlan(DEFAULT_FICHE, planWith(headers));
  assert.equal(Object.keys(keys).length, 12);
  assert.equal(keys['Champ 13'], undefined);
  assert.equal(fiche.fields.filter((x) => /^x/.test(x.key)).length, 12);
});

test('layoutForPlan : une colonne Nom garde le libellé standard s\'il est identique, feuilles non utilisées ignorées', () => {
  const plan = { sheets: [
    { index: 0, use: true, headerRow: 0, columns: [{ index: 0, header: 'Nom / Domaine / Château', role: 'nom' }] },
    { index: 1, use: false, headerRow: 0, columns: [{ index: 0, header: 'Domaine', role: 'nom' }, { index: 1, header: 'Format', role: 'custom' }] },
  ], nomKeys: [] };
  const { fiche, keys } = layoutForPlan(normalizeFiche({}), plan);
  assert.equal(fiche.fields[0].label, 'Nom / Domaine / Château');
  assert.deepEqual(keys, {});
  assert.deepEqual(layoutForPlan(DEFAULT_FICHE, planWith(['RÉGION'])).keys, { 'RÉGION': 'region' });
});

test('wineToRecord : une colonne rattachée à un champ standard le remplit s\'il est vide', () => {
  const r = wineToRecord(wine({ nom: 'A', champs: { 'RÉGION': 'Loire' } }), { 'RÉGION': 'region' }, 'i', 1);
  assert.equal(r.region, 'Loire');
  assert.deepEqual(r.champs, {});
});

test('wineToRecord et catalogueId : clés de fiche, identifiant stable', () => {
  const w = wine({ nom: 'Domaine des Tilleuls', couleur: 'rouge', millesime: '2019', champs: { Classement: '1er Cru', Parcellaire: 'Les Cazetiers', Perdu: 'x' } });
  const keys = { Classement: 'x2', Parcellaire: 'x1' };
  const r = wineToRecord(w, keys, 'imp1', 1000);
  assert.deepEqual(r, {
    id: r.id, nom: 'Domaine des Tilleuls', couleur: 'rouge', millesime: '2019', appellation: '', region: '', cepage: '', apogee: '',
    prix: '', note: '', commentaire: '', champs: { x2: '1er Cru', x1: 'Les Cazetiers' }, quantite: '', source: 'excel', importId: 'imp1', ajout: 1000,
  });
  assert.equal(typeof r.id, 'string');
  assert.equal(r.id, catalogueId({ ...r, champs: { x1: 'Les Cazetiers', x2: '1er Cru' } }));
  assert.equal(r.id, wineToRecord({ ...w, nom: ' DOMAINE des Tilleuls ' }, keys, 'imp2', 2000).id);
  assert.notEqual(r.id, catalogueId({ ...r, millesime: '2020' }));
  assert.notEqual(r.id, catalogueId({ ...r, champs: { x1: 'Clos Saint-Jacques', x2: '1er Cru' } }));
});

const entry = (nom, o = {}) => ({ id: nom, nom, couleur: '', millesime: '', appellation: '', champs: {}, ...o });

test('searchCatalogue : préfixes sans accents, sur plusieurs champs', () => {
  const list = [entry('Château Margaux', { millesime: '2015' }), entry('Domaine Marguerite'), entry('Château Latour', { appellation: 'Pauillac' }), entry('Clos X', { champs: { x1: 'Margelles' } })];
  assert.deepEqual(searchCatalogue(list, 'chat marg').map((e) => e.nom), ['Château Margaux']);
  assert.deepEqual(searchCatalogue(list, 'PAUIL').map((e) => e.nom), ['Château Latour']);
  assert.deepEqual(searchCatalogue(list, 'margaux 2015').map((e) => e.nom), ['Château Margaux']);
  assert.deepEqual(searchCatalogue(list, 'marge').map((e) => e.nom), ['Clos X']);
  assert.deepEqual(searchCatalogue(list, 'argaux'), []);
  assert.deepEqual(searchCatalogue(list, 'c'), []);
  assert.deepEqual(searchCatalogue(list, ' '), []);
});

test('searchCatalogue : classement et limite', () => {
  const list = [entry('Vieux Château Bel-Air'), entry('Château Bel-Air Grand Vin'), entry('Château Bel-Air'), entry('Domaine X', { appellation: 'Château-Chalon' }), entry('Château Belle-Vue')];
  assert.deepEqual(searchCatalogue(list, 'chateau bel').map((e) => e.nom), ['Château Bel-Air', 'Château Belle-Vue', 'Château Bel-Air Grand Vin', 'Vieux Château Bel-Air']);
  assert.deepEqual(searchCatalogue(list, 'chat').map((e) => e.nom), ['Château Bel-Air', 'Château Belle-Vue', 'Château Bel-Air Grand Vin', 'Vieux Château Bel-Air', 'Domaine X']);
  assert.equal(searchCatalogue(list, 'chat', 2).length, 2);
  const many = Array.from({ length: 20 }, (_, i) => entry(`Clos ${String(i).padStart(2, '0')}`));
  assert.equal(searchCatalogue(many, 'clos').length, 8);
});

test('searchCatalogue : 5000 vins en moins de 50 ms', () => {
  const list = Array.from({ length: 5000 }, (_, i) => entry(`Château Numéro ${i} Grand Cru Classé`, { appellation: 'Saint-Émilion', millesime: String(1990 + (i % 30)), champs: { x1: `Cuvée ${i}`, x2: 'Magnum' } }));
  searchCatalogue(list, 'chat');
  for (const q of ['ch', 'cha', 'chat', 'chate', 'chateau num 4999', 'saint em 2010', 'zzz']) {
    const t = performance.now();
    searchCatalogue(list, q);
    assert.ok(performance.now() - t < 50, q);
  }
  assert.deepEqual(searchCatalogue(list, 'chateau num 4999').map((e) => e.nom), ['Château Numéro 4999 Grand Cru Classé']);
});

test('mergeCatalogue : doublons ignorés, plafond', () => {
  const cur = [entry('a'), entry('b')];
  const r = mergeCatalogue(cur, [entry('b'), entry('c'), entry('c'), entry('d'), entry('e')], 4);
  assert.deepEqual(r.list.map((e) => e.id), ['a', 'b', 'c', 'd']);
  assert.equal(r.added, 2);
  assert.equal(r.dropped, 1);
  assert.equal(cur.length, 2);
  const d = mergeCatalogue([], [entry('a')]);
  assert.equal(d.added, 1);
  assert.equal(d.dropped, 0);
});

test('catalogueFromBackup : refuse les données abîmées', () => {
  for (const raw of [null, undefined, {}, 'x', 3]) assert.equal(catalogueFromBackup(raw), null);
  assert.deepEqual(catalogueFromBackup([1, null, 'x', { nom: { a: 1 }, id: 'z' }, { nom: 'Sans id' }]), []);
  const out = catalogueFromBackup([
    { id: 'a', nom: 'Château A', couleur: 'rouge', millesime: '2019', champs: 'x', pirate: '<script>', source: 'excel', importId: 'i1', ajout: 5 },
    { id: 'b', nom: 'B', champs: { x1: 'ok', x2: 3, x3: { a: 1 }, autre: 'non' }, prix: 12 },
  ]);
  assert.deepEqual(out[0], { id: 'a', nom: 'Château A', couleur: 'rouge', millesime: '2019', appellation: '', region: '', cepage: '', apogee: '', prix: '', note: '', commentaire: '', champs: {}, quantite: '', source: 'excel', importId: 'i1', ajout: 5 });
  assert.deepEqual(out[1].champs, { x1: 'ok' });
  assert.equal(out[1].prix, '');
  assert.equal(out[1].ajout, 0);
  assert.equal(Object.getPrototypeOf(catalogueFromBackup([{ id: 'c', nom: 'C', champs: JSON.parse('{"__proto__":{"x":1}}') }])[0].champs), Object.prototype);
});

const rolesOf = (header) => {
  const s = guessPlan([{ name: 'a', rows: [header] }]).sheets[0];
  return Object.fromEntries(s.columns.map((c) => [c.header, c.role]));
};

test('guessPlan : chaque rôle va à la meilleure colonne', () => {
  const a = rolesOf(['Nom du fournisseur', 'Domaine', 'Millésime', 'Couleur']);
  assert.equal(a.Domaine, 'nom');
  assert.equal(a['Nom du fournisseur'], '');
  assert.equal(rolesOf(['Type de contenant', 'Domaine', 'Couleur'])['Type de contenant'], '');
  assert.equal(rolesOf(['Type de contenant', 'Domaine', 'Couleur']).Couleur, 'couleur');
  const b = rolesOf(['Année d\'achat', 'Domaine', 'Millésime']);
  assert.equal(b.Millésime, 'millesime');
  assert.equal(b['Année d\'achat'], '');
  const c = rolesOf(['Domaine', 'Prix total', 'Prix unitaire']);
  assert.equal(c['Prix unitaire'], 'prix');
  assert.equal(c['Prix total'], '');
  const d = rolesOf(['Domaine', 'Prix unitaire', 'Prix total']);
  assert.equal(d['Prix unitaire'], 'prix');
  assert.equal(d['Prix total'], '');
  const e = rolesOf(['Domaine', 'Stock 31/12/2025', 'PU HT', 'Quantité sortie', 'À boire jusqu\'en']);
  assert.deepEqual(e, { Domaine: 'nom', 'Stock 31/12/2025': '', 'PU HT': 'prix', 'Quantité sortie': '', 'À boire jusqu\'en': 'apogee' });
});

test('guessPlan : la ligne d\'en-tête est celle qui reconnaît le plus de champs', () => {
  const a = guessPlan([{ name: 'a', rows: [
    ['Domaine Dupont – inventaire', '', 'Janvier 2026', 'Page 1'],
    [],
    ['Référence', 'Domaine', 'Couleur', 'Millésime', 'Appellation'],
    ['R1', 'Domaine Dupont', 'Rouge', '2019', 'Morgon'],
  ] }]);
  assert.equal(a.sheets[0].headerRow, 2);
  const b = guessPlan([{ name: 'a', rows: [
    ['Inventaire', 'Stock au 31/12/2025', 'Cave principale'],
    ['Domaine', 'Couleur', 'Millésime'],
  ] }]);
  assert.equal(b.sheets[0].headerRow, 1);
  const c = guessPlan([{ name: 'a', rows: [['Domaine', 'Couleur', 'Millésime'], ['Domaine', 'Couleur', 'Millésime']] }]);
  assert.equal(c.sheets[0].headerRow, 0);
});

test('guessPlan : nomKeys ignore les feuilles non utilisées', () => {
  const plan = guessPlan([
    { name: 'a', rows: [['Domaine', 'Millésime', 'Format']] },
    { name: 'b', rows: [['Cuvée', 'Facture', 'Écart', 'Date de sortie']] },
  ]);
  assert.equal(plan.sheets[1].use, false);
  assert.deepEqual(plan.nomKeys, []);
});

test('dedupeWines : la couleur fait partie de l\'identité', () => {
  const out = dedupeWines([
    wine({ nom: 'Domaine X', millesime: '2019', appellation: 'Sancerre', couleur: 'blanc' }),
    wine({ nom: 'Domaine X', millesime: '2019', appellation: 'Sancerre', couleur: 'rouge' }),
  ]);
  assert.equal(out.length, 2);
});

const setOf = (list) => list.map((w) => `${w.appellation}/${w.couleur}`).sort();

test('dedupeWines : un vin incomplet ne rejoint qu\'un seul candidat, quel que soit l\'ordre', () => {
  const blank = wine({ nom: 'Domaine X', millesime: '2019', couleur: 'rouge' });
  const chablis = wine({ nom: 'Domaine X', millesime: '2019', appellation: 'Chablis', couleur: 'blanc' });
  const pommard = wine({ nom: 'Domaine X', millesime: '2019', appellation: 'Pommard', couleur: 'rouge' });
  const one = dedupeWines([blank, chablis, pommard]);
  const two = dedupeWines([chablis, pommard, blank]);
  assert.deepEqual(setOf(one), ['Chablis/blanc', 'Pommard/rouge']);
  assert.deepEqual(setOf(two), setOf(one));
  const noColour = wine({ nom: 'Domaine X', millesime: '2019', appellation: '' });
  assert.deepEqual(setOf(dedupeWines([noColour, chablis, pommard])), ['/', 'Chablis/blanc', 'Pommard/rouge']);
  assert.deepEqual(setOf(dedupeWines([pommard, noColour, chablis])), ['/', 'Chablis/blanc', 'Pommard/rouge']);
  const half = wine({ nom: 'Domaine X', millesime: '2019', appellation: 'Pommard' });
  assert.deepEqual(setOf(dedupeWines([half, chablis, pommard])), ['Chablis/blanc', 'Pommard/rouge']);
});

test('catalogueId : couleur incluse, valeurs vides de champs ignorées', () => {
  const base = { nom: 'A', millesime: '2019', appellation: 'Sancerre', couleur: 'blanc', champs: { x1: 'Cuvée' } };
  assert.notEqual(catalogueId(base), catalogueId({ ...base, couleur: 'rouge' }));
  assert.equal(catalogueId(base), catalogueId({ ...base, champs: { x2: '', x1: 'Cuvée', x3: '  ' } }));
});

test('wineToRecord : une colonne rattachée à un champ standard est nettoyée', () => {
  const sheets = [{ name: 'a', rows: [['Domaine', 'Couleur', 'Prix (€)', 'Millésime'], ['A', 'Rouge', '27,5 €', 'NV']] }];
  const plan = { sheets: [{ index: 0, use: true, headerRow: 0, columns: [
    { index: 0, header: 'Domaine', role: 'nom' },
    ...['Couleur', 'Prix (€)', 'Millésime'].map((header, i) => ({ index: i + 1, header, role: 'custom' })),
  ] }], nomKeys: [] };
  const { fiche, keys } = layoutForPlan(DEFAULT_FICHE, plan);
  assert.deepEqual(keys, { Couleur: 'couleur', 'Prix (€)': 'prix', 'Millésime': 'millesime' });
  assert.equal(fiche.fields.filter((x) => /^x/.test(x.key)).length, 0);
  const r = wineToRecord(applyPlan(sheets, plan).wines[0], keys, 'i', 1);
  assert.equal(r.couleur, 'rouge');
  assert.equal(r.prix, '27.5');
  assert.equal(r.millesime, '');
});

test('applyPlan : plan abîmé toléré', () => {
  const sheets = [{ name: 'a', rows: [['Domaine'], ['A']] }];
  assert.deepEqual(applyPlan(sheets, { sheets: [{ index: 0, use: true, headerRow: 0 }] }), { wines: [], skipped: 1, merged: 0 });
  assert.deepEqual(applyPlan(sheets, { sheets: [{ index: 0, use: true, headerRow: '0', columns: [{ index: 0, header: 'Domaine', role: 'nom' }] }] }), { wines: [], skipped: 0, merged: 0 });
  assert.deepEqual(applyPlan(sheets, { sheets: [{ index: 0, use: true, headerRow: 0.5, columns: [{ index: 0, header: 'Domaine', role: 'nom' }] }] }), { wines: [], skipped: 0, merged: 0 });
});

test('en-têtes nommés comme des propriétés d\'objet', () => {
  const headers = ['constructor', 'toString', '__proto__'];
  const sheets = [{ name: 'a', rows: [['Domaine', ...headers], ['A', 'c', 't', 'p'], ['A', '', '', 'q']] }];
  const plan = { sheets: [{ index: 0, use: true, headerRow: 0, columns: [
    { index: 0, header: 'Domaine', role: 'nom' }, ...headers.map((header, i) => ({ index: i + 1, header, role: 'custom' })),
  ] }], nomKeys: [] };
  const [w] = dedupeWines(applyPlan(sheets, plan).wines);
  assert.deepEqual(Object.keys(w.champs), headers);
  assert.equal(w.champs.__proto__ === 'p' || Object.getOwnPropertyDescriptor(w.champs, '__proto__')?.value === 'p', true);
  const { keys } = layoutForPlan(DEFAULT_FICHE, plan);
  assert.deepEqual(Object.keys(keys), headers);
  const r = wineToRecord(w, keys, 'i', 1);
  assert.deepEqual(Object.values(r.champs).sort(), ['c', 'p', 't']);
});

test('layoutForPlan : ne remplace pas le libellé choisi par « Nom »', () => {
  const plan = (header) => ({ sheets: [{ index: 0, use: true, headerRow: 0, columns: [{ index: 0, header, role: 'nom' }] }], nomKeys: [] });
  const renamed = layoutForPlan(DEFAULT_FICHE, plan('Producteur')).fiche;
  assert.equal(layoutForPlan(renamed, plan('Nom')).fiche.fields[0].label, 'Producteur');
  assert.equal(layoutForPlan(renamed, plan('PRODUCTEUR')).fiche.fields[0].label, 'Producteur');
  assert.equal(layoutForPlan(renamed, plan('Domaine')).fiche.fields[0].label, 'Producteur');
  assert.equal(layoutForPlan(DEFAULT_FICHE, plan('nom')).fiche.fields[0].label, 'Nom / Domaine / Château');
});

test('catalogueToKeep : nettoie, enlève les doublons et plafonne', () => {
  for (const raw of [null, undefined, {}, 'x']) assert.equal(catalogueToKeep(raw), null);
  assert.deepEqual(catalogueToKeep([]), []);
  const out = catalogueToKeep([{ id: 'a', nom: 'A' }, { id: 'a', nom: 'A bis' }, { nom: 'Sans id' }, { id: 'b', nom: 'B', pirate: 1 }]);
  assert.deepEqual(out.map((e) => e.id), ['a', 'b']);
  assert.equal(out[0].nom, 'A');
  assert.equal('pirate' in out[1], false);
  const many = Array.from({ length: 5100 }, (_, i) => ({ id: `v${i}`, nom: `Vin ${i}` }));
  assert.equal(catalogueToKeep(many).length, 5000);
});

test('warmCatalogueIndex : ne change rien aux résultats et tolère une liste abîmée', () => {
  const list = Object.freeze([Object.freeze({ id: 'a', nom: 'Château Margaux', champs: {} }), Object.freeze({ id: 'b', nom: 'Pétrus', champs: {} })]);
  const before = searchCatalogue(list, 'mar', 5).map((e) => e.id);
  assert.doesNotThrow(() => warmCatalogueIndex(list));
  assert.deepEqual(searchCatalogue(list, 'mar', 5).map((e) => e.id), before);
  for (const raw of [null, undefined, {}, 'x']) assert.doesNotThrow(() => warmCatalogueIndex(raw));
});

const CUVEE_FICHE = setNameField(addCustomField(DEFAULT_FICHE, 'Cuvée'), 'x1', true);
const pick = { id: 'p', nom: 'Château Lagune', couleur: 'blanc', millesime: '2018', appellation: 'Haut-Médoc', region: 'Bordeaux', cepage: '', apogee: '2030', prix: '25', note: '', commentaire: 'Cadeau', champs: { x1: 'Grand Vin' }, source: 'excel' };

test('suggestionRow : nom selon la fiche, puis millésime et appellation', () => {
  assert.deepEqual(suggestionRow(pick, CUVEE_FICHE), { title: 'Château Lagune – Grand Vin', detail: '2018 · Haut-Médoc' });
  assert.deepEqual(suggestionRow({ nom: 'Pétrus' }, DEFAULT_FICHE), { title: 'Pétrus', detail: '' });
  assert.deepEqual(suggestionRow({ nom: 'Pétrus', appellation: 'Pomerol' }, DEFAULT_FICHE), { title: 'Pétrus', detail: 'Pomerol' });
  assert.deepEqual(suggestionRow(pick, setFieldVisible(DEFAULT_FICHE, 'millesime', false)), { title: 'Château Lagune', detail: 'Haut-Médoc' });
  assert.deepEqual(suggestionRow({ nom: '<b>X</b>' }, DEFAULT_FICHE).title, '<b>X</b>');
});

test('fillPlan : ne remplit que les champs vides et visibles, nom remplacé', () => {
  const plan = fillPlan(pick, CUVEE_FICHE, { values: { nom: 'cha', millesime: '2020', region: '  ' }, couleurTouched: false });
  assert.deepEqual(plan, {
    fields: { nom: 'Château Lagune', appellation: 'Haut-Médoc', region: 'Bordeaux', commentaire: 'Cadeau', x1: 'Grand Vin' },
    couleur: 'blanc',
  });
});

test('fillPlan : couleur touchée ou inconnue jamais changée, champs cachés jamais remplis', () => {
  const hidden = setFieldVisible(setFieldVisible(CUVEE_FICHE, 'prix', false), 'x1', false);
  const plan = fillPlan(pick, hidden, { values: {}, couleurTouched: true });
  assert.equal(plan.couleur, '');
  assert.equal('prix' in plan.fields, false);
  assert.equal('x1' in plan.fields, false);
  assert.equal(fillPlan({ ...pick, couleur: 'violet' }, DEFAULT_FICHE, { values: {} }).couleur, '');
  assert.equal(fillPlan({ ...pick, couleur: '' }, DEFAULT_FICHE, {}).couleur, '');
});

test('fillPlan : vin abîmé ou état absent tolérés', () => {
  assert.deepEqual(fillPlan({ nom: 'Pétrus', champs: 'x', prix: 12 }, CUVEE_FICHE), { fields: { nom: 'Pétrus', prix: '12' }, couleur: '' });
  assert.deepEqual(fillPlan(null, DEFAULT_FICHE, null), { fields: {}, couleur: '' });
});

test('suggestionList : bouteilles placées d\'abord, sans doublon, plafonnée', () => {
  const placed = [
    { id: 'A:0:0', nom: 'Chablis', millesime: '2020', ajout: 1 },
    { id: 'A:0:1', nom: 'chablis', millesime: '2020', ajout: 5, appellation: 'Chablis 1er cru' },
    { id: 'A:0:2', nom: 'Chablis', millesime: '2021', ajout: 2 },
    { id: 'A:0:3', nom: 'Pomerol', ajout: 3 },
  ];
  const catalogue = [
    { id: 'c1', nom: 'Chablis', millesime: '2020', champs: {} },
    { id: 'c2', nom: 'Chablis', millesime: '2019', champs: {} },
    { id: 'c3', nom: 'Château Lagune', millesime: '2018', champs: {} },
  ];
  const got = suggestionList(placed, catalogue, 'cha', DEFAULT_FICHE);
  assert.deepEqual(got.map((e) => e.id), ['A:0:1', 'A:0:2', 'c3']);
  assert.deepEqual(suggestionList(placed, catalogue, 'cha', DEFAULT_FICHE, 2).map((e) => e.id), ['A:0:1', 'A:0:2']);
  assert.deepEqual(suggestionList(placed, catalogue, 'c', DEFAULT_FICHE), []);
  assert.deepEqual(suggestionList(placed, catalogue, 'zzz', DEFAULT_FICHE), []);
});

test('suggestionList : nom composé selon la fiche, listes vides ou abîmées tolérées', () => {
  const placed = [{ id: 'A:0:0', nom: 'Lagune', champs: { x1: 'Grand Vin' } }];
  const catalogue = [{ id: 'c1', nom: 'Lagune', champs: { x1: 'Second' } }, { id: 'c2', nom: 'Lagune', champs: { x1: 'Grand Vin' } }];
  assert.deepEqual(suggestionList(placed, catalogue, 'lag', CUVEE_FICHE).map((e) => e.id), ['A:0:0', 'c1']);
  assert.deepEqual(suggestionList([], [], 'lag', DEFAULT_FICHE), []);
  assert.deepEqual(suggestionList(undefined, null, 'lag', DEFAULT_FICHE), []);
  assert.equal(suggestionList(Array.from({ length: 20 }, (_, i) => ({ id: `A:0:${i}`, nom: `Lagune ${i}` })), [], 'lag', DEFAULT_FICHE).length, 6);
});

const talbot = { id: 'B:0:0', nom: 'Château Talbot', couleur: 'rouge', millesime: '2016', appellation: 'Saint-Julien', region: 'Bordeaux', cepage: 'Cabernet', apogee: '2028', prix: '55', note: '18', commentaire: 'Offerte par Marie', champs: { x1: 'Cavavin' } };
const TWO_CUSTOM = addCustomField(DEFAULT_FICHE, 'Fournisseur');

test('fillPlan : autre millésime saisi, ni apogée ni prix ni note ni commentaire d\'une bouteille placée', () => {
  const plan = fillPlan(talbot, TWO_CUSTOM, { values: { nom: 'tal', millesime: '2010' }, couleurTouched: false });
  assert.deepEqual(plan, { fields: { nom: 'Château Talbot', appellation: 'Saint-Julien', region: 'Bordeaux', cepage: 'Cabernet', x1: 'Cavavin' }, couleur: 'rouge' });
});

test('fillPlan : apogée et prix seulement pour le même millésime, saisi ou repris', () => {
  const same = fillPlan(talbot, DEFAULT_FICHE, { values: { millesime: ' 2016 ' } }).fields;
  assert.equal(same.apogee, '2028'); assert.equal(same.prix, '55'); assert.equal('millesime' in same, false);
  const filled = fillPlan(talbot, DEFAULT_FICHE, { values: { millesime: '' } }).fields;
  assert.equal(filled.millesime, '2016'); assert.equal(filled.apogee, '2028'); assert.equal(filled.prix, '55');
  const hiddenYear = fillPlan(talbot, setFieldVisible(DEFAULT_FICHE, 'millesime', false), { values: {} }).fields;
  assert.equal('apogee' in hiddenYear, false); assert.equal('prix' in hiddenYear, false);
  const typedPrice = fillPlan(talbot, DEFAULT_FICHE, { values: { millesime: '2016', prix: '40' } }).fields;
  assert.equal('prix' in typedPrice, false);
});

test('fillPlan : note et commentaire seulement depuis le catalogue', () => {
  const placed = fillPlan(talbot, DEFAULT_FICHE, { values: { millesime: '2016' } }).fields;
  assert.equal('note' in placed, false); assert.equal('commentaire' in placed, false);
  const excel = fillPlan({ ...talbot, source: 'excel' }, DEFAULT_FICHE, { values: { millesime: '2016' } }).fields;
  assert.equal(excel.note, '18'); assert.equal(excel.commentaire, 'Offerte par Marie');
  const typed = fillPlan({ ...talbot, source: 'excel' }, DEFAULT_FICHE, { values: { millesime: '2016', commentaire: 'à moi' } }).fields;
  assert.equal('commentaire' in typed, false);
  const hidden = fillPlan({ ...talbot, source: 'excel' }, setFieldVisible(DEFAULT_FICHE, 'note', false), { values: { millesime: '2016' } }).fields;
  assert.equal('note' in hidden, false);
});

test('suggestionList : deux millésimes au plus par vin, noms vides ignorés', () => {
  const placed = ['2015', '2016', '2017', '2018'].map((y, i) => ({ id: `A:0:${i}`, nom: 'Talbot', millesime: y, ajout: i }));
  const catalogue = [{ id: 'c0', nom: '', appellation: 'Talbotière', champs: {} }, { id: 'c1', nom: 'Talbot', millesime: '2019', champs: {} }, { id: 'c2', nom: 'Talbotin', champs: {} }];
  assert.deepEqual(suggestionList(placed, catalogue, 'talb', DEFAULT_FICHE).map((e) => e.id), ['A:0:3', 'A:0:2', 'c2']);
});

test('inflateRaw : décompresse un contenu deflate', async () => {
  const text = 'Domaine des Tilleuls '.repeat(500);
  const out = await inflateRaw(new Uint8Array(deflateRawSync(Buffer.from(text))), text.length);
  assert.equal(new TextDecoder().decode(out), text);
});

test('inflateRaw : bombe de décompression arrêtée dès que la taille annoncée est dépassée', async () => {
  const bomb = new Uint8Array(deflateRawSync(Buffer.alloc(50 * 1024 * 1024)));
  const heap = process.memoryUsage().arrayBuffers;
  await assert.rejects(inflateRaw(bomb, 10));
  assert.ok(process.memoryUsage().arrayBuffers - heap < 8 * 1024 * 1024);
});

test('inflateRaw : données abîmées ou outil absent refusés', async () => {
  await assert.rejects(inflateRaw(new Uint8Array([1, 2, 3, 4, 5]), 100));
  await assert.rejects(inflateRaw(new Uint8Array([1]), 100, null));
  assert.equal(canInflate(), true);
  assert.equal(canInflate(null), false);
  assert.equal(canInflate(class { constructor() { throw new TypeError('format inconnu'); } }), false);
});

test('importErrorMessage : un message simple par sorte d\'erreur', () => {
  assert.equal(importErrorMessage('old'), 'Ce type de fichier (ancien Excel .xls, Numbers…) ne peut pas être lu. Ouvrez-le dans Excel ou Numbers et enregistrez-le en .xlsx ou en .csv.');
  assert.equal(importErrorMessage('format'), 'Je n\'arrive pas à lire ce fichier. Est-ce bien un fichier Excel (.xlsx) ou CSV ?');
  assert.equal(importErrorMessage('size'), 'Ce fichier est trop gros (plus de 15 Mo). Gardez seulement la feuille de vos vins, enregistrez, puis réessayez.');
  assert.equal(importErrorMessage('empty'), 'Ce fichier est vide : je n\'y trouve aucune case remplie.');
  assert.equal(importErrorMessage('unzip'), 'Votre téléphone est trop ancien pour lire un fichier Excel. Enregistrez-le en CSV depuis Excel (Fichier → Enregistrer sous → CSV) et réessayez.');
  assert.equal(importErrorMessage('autre'), importErrorMessage('format'));
  assert.equal(importErrorMessage('toString'), importErrorMessage('format'));
  assert.equal(importErrorMessage(undefined), importErrorMessage('format'));
});

test('winesText, importSummary, importDoneMessage : textes exacts', () => {
  assert.deepEqual([0, 1, 2].map(winesText), ['aucun vin', '1 vin', '2 vins']);
  const one = { sheets: [{ use: true }, { use: false }] }, two = { sheets: [{ use: true }, { use: true }] };
  assert.equal(importSummary(one, { count: 99, skipped: 12 }), '99 vins trouvés. 12 lignes ignorées, sans nom de vin (lignes vides, titres, frais, totaux).');
  assert.equal(importSummary(two, { count: 1, skipped: 1 }), '1 vin trouvé dans 2 feuilles. 1 ligne ignorée, sans nom de vin (lignes vides, titres, frais, totaux).');
  assert.equal(importSummary(one, { count: 5, skipped: 0, known: 2 }), '5 vins trouvés. 2 sont déjà dans votre catalogue.');
  assert.equal(importSummary(one, { count: 5, skipped: 0, known: 1 }), '5 vins trouvés. 1 est déjà dans votre catalogue.');
  assert.equal(importSummary(one, { count: 5, skipped: 0, known: 5 }), '5 vins trouvés. Ils sont tous déjà dans votre catalogue.');
  assert.equal(importSummary(one, { count: 0, skipped: 4 }), 'Je n\'ai trouvé aucun vin à importer.');
  assert.equal(importSummary(one, { count: 138, skipped: 25, merged: 277 }), '138 vins trouvés. 277 lignes regroupées avec d\'autres : le même vin revenait plusieurs fois. 25 lignes ignorées, sans nom de vin (lignes vides, titres, frais, totaux).');
  assert.equal(importSummary(one, { count: 2, merged: 1 }), '2 vins trouvés. 1 ligne regroupée avec une autre : le même vin revenait plusieurs fois.');
  assert.equal(importSummary(null, null), 'Je n\'ai trouvé aucun vin à importer.');
  assert.equal(importDoneMessage(99), '99 vins ajoutés à votre catalogue.');
  assert.equal(importDoneMessage(1, 0), '1 vin ajouté à votre catalogue.');
  assert.equal(importDoneMessage(3, 1), '3 vins ajoutés à votre catalogue. 1 n\'a pas pu être ajouté : le catalogue est plein (5000 vins au plus).');
  assert.equal(importDoneMessage(5000, 120), '5000 vins ajoutés à votre catalogue. 120 n\'ont pas pu être ajoutés : le catalogue est plein (5000 vins au plus).');
});

test('planWithRefusals : colonnes refusées ignorées partout, sans toucher au plan d\'origine', () => {
  const plan = guessPlan(SHEETS);
  const before = JSON.stringify(plan);
  const out = planWithRefusals(plan, ['Parcellaire', 'Fournisseur']);
  assert.equal(JSON.stringify(plan), before);
  assert.equal(roleOf(out.sheets[0], 'Parcellaire'), '');
  assert.equal(roleOf(out.sheets[1], 'Parcellaire'), '');
  assert.equal(roleOf(out.sheets[1], 'Fournisseur'), '');
  assert.equal(roleOf(out.sheets[0], 'Classement'), 'custom');
  assert.equal(roleOf(out.sheets[0], 'Domaine'), 'nom');
  assert.deepEqual(out.nomKeys, []);
  assert.deepEqual(planWithRefusals(null, null), { sheets: [], nomKeys: [] });
});

test('setColumnRole : un rôle de la fiche par colonne, nom affiché suivi', () => {
  const plan = guessPlan(SHEETS);
  const before = JSON.stringify(plan);
  const a = setColumnRole(plan, 'Format', 'millesime');
  assert.equal(JSON.stringify(plan), before);
  assert.equal(roleOf(a.sheets[0], 'Format'), 'millesime');
  assert.equal(roleOf(a.sheets[0], 'Millésime'), '');
  const b = setColumnRole(plan, 'Parcellaire', 'custom', 'Cuvée');
  assert.equal(b.sheets[0].columns.find((c) => c.source === 'Parcellaire').header, 'Cuvée');
  assert.equal(b.sheets[1].columns.find((c) => c.source === 'Parcellaire').role, 'custom');
  assert.deepEqual(b.nomKeys, ['Cuvée']);
  const c = setColumnRole(b, 'Parcellaire', '');
  assert.equal(c.sheets[0].columns.find((x) => x.source === 'Parcellaire').role, '');
  assert.deepEqual(c.nomKeys, []);
  const d = setColumnRole(c, 'Parcellaire', 'custom');
  assert.equal(d.sheets[0].columns.find((x) => x.source === 'Parcellaire').header, 'Parcellaire');
  const e = setColumnRole(plan, 'Référence', 'custom', '');
  assert.equal(roleOf(e.sheets[0], 'Référence'), 'custom');
  assert.deepEqual(e.nomKeys, ['Parcellaire']);
});

test('rolePickerOptions : ignorer, chaque champ de la fiche, nouveau champ', () => {
  const f = addCustomField(DEFAULT_FICHE, 'Cuvée');
  const opts = rolePickerOptions(f);
  assert.deepEqual(opts[0], { role: '', label: 'Ignorer cette colonne' });
  assert.deepEqual(opts[1], { role: 'nom', label: 'Nom / Domaine / Château' });
  assert.ok(opts.some((o) => o.role === 'millesime' && o.label === 'Millésime'));
  assert.deepEqual(opts.at(-4), { role: 'custom', label: 'Cuvée', header: 'Cuvée' });
  assert.deepEqual(opts.at(-3), { role: 'custom', label: 'Nouveau champ…', header: '' });
  assert.deepEqual(opts.slice(-2).map((o) => o.role), ['quantite', 'comptage']);
});

test('nameRuleText : nom et champs du nom visibles', () => {
  assert.equal(nameRuleText(DEFAULT_FICHE), 'Nom affiché : Nom / Domaine / Château');
  const f = setNameField(addCustomField(DEFAULT_FICHE, 'Parcellaire'), 'x1', true);
  assert.equal(nameRuleText(f), 'Nom affiché : Nom / Domaine / Château – Parcellaire');
  assert.equal(nameRuleText(setFieldVisible(f, 'x1', false)), 'Nom affiché : Nom / Domaine / Château');
});

test('previewLines : trois vins au plus, nom affiché et détail', () => {
  const f = setNameField(addCustomField(DEFAULT_FICHE, 'Parcellaire'), 'x1', true);
  const wines = [1, 2, 3, 4].map((i) => ({ nom: `Domaine ${i}`, millesime: '2019', appellation: 'Gevrey', champs: { Parcellaire: `P${i}` } }));
  assert.deepEqual(previewLines(wines, f, { Parcellaire: 'x1' }), [1, 2, 3].map((i) => ({ title: `Domaine ${i} – P${i}`, detail: '2019 · Gevrey' })));
  assert.deepEqual(previewLines(null, f, {}), []);
});

test('importPreview : résumé, feuilles, colonnes et fiche calculés ensemble', () => {
  const plan = guessPlan(SHEETS);
  const p = importPreview({ sheets: SHEETS, plan, fiche: DEFAULT_FICHE, importId: 'i1', now: 5 });
  assert.equal(p.wines.length, 4);
  assert.equal(p.skipped, 3);
  assert.equal(p.summary, '4 vins trouvés. 3 lignes ignorées, sans nom de vin (lignes vides, titres, frais, totaux).');
  assert.equal(importPreview({ sheets: SHEETS, plan: withAchats(), fiche: DEFAULT_FICHE }).summary, '5 vins trouvés dans 2 feuilles. 1 ligne regroupée avec une autre : le même vin revenait plusieurs fois. 3 lignes ignorées, sans nom de vin (lignes vides, titres, frais, totaux).');
  assert.deepEqual(p.perSheet, [4, 2, 0, 1]);
  assert.equal(p.nameRule, 'Nom affiché : Domaine – Parcellaire');
  assert.equal(p.layoutChanged, true);
  assert.equal(p.fresh, 4);
  assert.equal(p.headline, 'J\'ai trouvé 4 vins dans la feuille « Stock ».');
  assert.equal(keptText(p.keptLabels), 'Pour chaque vin, je garde : Domaine, couleur, millésime, appellation, région, classement, parcellaire et format.');
  assert.equal(asideText(p.setAside), 'Feuilles laissées de côté (historique, achats, comparaisons…) : « Achats 2026 », « Factures », « Sorties ».');
  assert.deepEqual(p.examples[0], { title: 'Domaine des Tilleuls – Les Cazetiers', detail: '2019 · Gevrey-Chambertin · Bourgogne', count: '', couleur: 'rouge' });
  assert.ok(p.records.every((r) => r.importId === 'i1' && r.ajout === 5 && r.source === 'excel'));
  assert.deepEqual(p.preview[0], { title: 'Domaine des Tilleuls – Les Cazetiers', detail: '2019 · Gevrey-Chambertin' });
  const col = (s) => p.columns.find((c) => c.source === s);
  assert.equal(col('Domaine').text, '→ Domaine');
  assert.equal(col('Classement').text, '→ nouveau champ « Classement »');
  assert.equal(col('Référence').state, 'off');
  assert.equal(col('Fournisseur'), undefined);
  assert.equal(p.columns.filter((c) => c.source === 'Domaine').length, 1);
});

test('importPreview : refus, catalogue déjà connu et fiche pleine', () => {
  const plan = guessPlan(SHEETS);
  const first = importPreview({ sheets: SHEETS, plan, fiche: DEFAULT_FICHE });
  const again = importPreview({ sheets: SHEETS, plan, fiche: first.fiche, catalogueIds: first.records.map((r) => r.id) });
  assert.equal(again.fresh, 0);
  assert.equal(again.layoutChanged, false);
  assert.match(again.summary, /Ils sont tous déjà dans votre catalogue\.$/);
  assert.equal(again.columns.find((c) => c.source === 'Classement').text, '→ champ « Classement » de votre fiche');
  const refused = importPreview({ sheets: SHEETS, plan, fiche: DEFAULT_FICHE, refused: ['Parcellaire'] });
  assert.equal(refused.columns.find((c) => c.source === 'Parcellaire').state, 'refused');
  assert.equal(refused.nameRule, 'Nom affiché : Domaine');
  assert.ok(!refused.fiche.fields.some((x) => x.label === 'Parcellaire'));
  assert.ok(refused.records.every((r) => !Object.values(r.champs).includes('Les Cazetiers')));
  let full = DEFAULT_FICHE;
  for (let i = 0; i < MAX_CUSTOM - 1; i++) full = addCustomField(full, `Champ ${i}`);
  const crowded = importPreview({ sheets: SHEETS, plan, fiche: full });
  assert.deepEqual(crowded.columns.filter((c) => c.state === 'full').map((c) => c.source), ['Parcellaire', 'Format']);
  assert.equal(crowded.columns.find((c) => c.source === 'Classement').state, 'new');
});

test('withGuessedSheets : une feuille refusée par l\'IA garde les colonnes devinées, décochée', () => {
  const guess = guessPlan(SHEETS);
  const ai = { sheets: [guess.sheets[0], { index: 1, use: false, headerRow: 0, columns: [] }, { index: 2, use: false, headerRow: 0, columns: [] }], nomKeys: ['Parcellaire'] };
  const out = withGuessedSheets(ai, guess);
  assert.deepEqual(out.sheets[0], guess.sheets[0]);
  assert.deepEqual(out.sheets[1], { ...guess.sheets[1], use: false });
  assert.deepEqual(out.sheets[2], { ...guess.sheets[2], use: false });
  assert.equal(out.sheets.length, 3);
  assert.deepEqual(out.nomKeys, ['Parcellaire']);
});

test('columnSamples : premières valeurs distinctes, feuilles utilisées d\'abord', () => {
  const plan = guessPlan(SHEETS);
  assert.deepEqual(columnSamples(SHEETS, plan, 'Domaine'), ['Domaine des Tilleuls', 'Château Lamarque-Vieux', 'Maison Perlière']);
  assert.deepEqual(columnSamples(SHEETS, plan, 'Parcellaire', 5), ['Les Cazetiers', 'Clos Saint-Jacques']);
  assert.deepEqual(columnSamples(SHEETS, plan, 'Inconnue'), []);
  assert.deepEqual(columnSamples(null, null, 'Domaine'), []);
});

test('importResultMessage : catalogue plein, rien ajouté ou ajout partiel', () => {
  assert.deepEqual(importResultMessage(2, 0), { full: true, text: 'Votre catalogue est plein (5000 vins) : je n\'ai rien ajouté. Videz-le dans Réglages → Mon catalogue puis réimportez.' });
  assert.deepEqual(importResultMessage(5120, 5000), { full: false, text: '5000 vins ajoutés à votre catalogue. 120 n\'ont pas pu être ajoutés : le catalogue est plein (5000 vins au plus).' });
  assert.deepEqual(importResultMessage(3, 3), { full: false, text: '3 vins ajoutés à votre catalogue.' });
  assert.deepEqual(importResultMessage(1, 1), { full: false, text: '1 vin ajouté à votre catalogue.' });
});

test('layoutAfterUndo : fiche d\'avant, sans réutiliser une clé de champ déjà donnée', () => {
  const previous = DEFAULT_FICHE;
  const current = addCustomField(addCustomField(DEFAULT_FICHE, 'Cuvée'), 'Classement');
  const back = layoutAfterUndo(previous, current);
  assert.deepEqual(back.fields, previous.fields);
  assert.equal(back.next, 3);
  assert.equal(addCustomField(back, 'Autre').fields.at(-1).key, 'x3');
  assert.equal(layoutAfterUndo({ ...current, next: 9 }, DEFAULT_FICHE).next, 9);
});

test('announcementDue : seulement pour qui a déjà l\'app, n\'a pas vu l\'annonce, sans catalogue', () => {
  assert.equal(announcementDue({ welcomed: false, seen: false, hasCatalogue: false, loaded: true }), false);
  assert.equal(announcementDue({ welcomed: true, seen: false, hasCatalogue: false, loaded: true }), true);
  assert.equal(announcementDue({ welcomed: true, seen: true, hasCatalogue: false, loaded: true }), false);
  assert.equal(announcementDue({ welcomed: true, seen: false, hasCatalogue: true, loaded: true }), false);
});

test('announcementDue : jamais quand le catalogue n\'a pas pu être chargé, ou sans l\'information', () => {
  assert.equal(announcementDue({ welcomed: true, seen: false, hasCatalogue: false, loaded: false }), false);
  assert.equal(announcementDue({ welcomed: true, seen: false, hasCatalogue: false }), false);
});

test('années : sans lookbehind, une plage donne ses deux bouts, un nombre trop long rien', () => {
  const sheets = [{ name: 'a', rows: [
    ['Nom', 'Millésime', 'Apogée'],
    ['A', '2015-2030', '2015-2030'],
    ['B', '12015', '120301'],
    ['C', 'récolte 1998', 'avant 2040 !'],
  ] }];
  const { wines } = applyPlan(sheets, guessPlan(sheets));
  assert.deepEqual(wines.map((w) => [w.millesime, w.apogee]), [['2015', '2030'], ['', ''], ['1998', '2040']]);
});

test('années : un numéro de date Excel devient son année, les autres nombres rien', () => {
  const sheets = [{ name: 'a', rows: [
    ['Nom', 'Millésime', 'Apogée'],
    ['A', '45123', '47849'],
    ['B', '19999', '80001'],
    ['C', '45123,5', '123'],
  ] }];
  const { wines } = applyPlan(sheets, guessPlan(sheets));
  assert.deepEqual(wines.map((w) => [w.millesime, w.apogee]), [['2023', '2031'], ['', ''], ['', '']]);
});

test('note : sur 20 seulement, une note sur 100 est laissée de côté', () => {
  const sheets = [{ name: 'a', rows: [['Nom', 'Millésime', 'Note'], ['A', '2015', '92'], ['B', '2015', '17/20'], ['C', '2015', '20'], ['D', '2015', '0'], ['E', '2015', '15,5'], ['F', '2015', '20.5']] }];
  const { wines } = applyPlan(sheets, guessPlan(sheets));
  assert.deepEqual(wines.map((w) => w.note), ['', '17', '20', '0', '15.5', '']);
});

const nomPlan = (columns) => ({ sheets: [{ index: 0, use: true, headerRow: 0, columns: columns.map(([header, role], index) => ({ index, header, role })) }], nomKeys: [] });

test('layoutForPlan : Nom renommé seulement s\'il porte encore son libellé d\'origine et sans doublon', () => {
  assert.equal(layoutForPlan(DEFAULT_FICHE, nomPlan([['Domaine', 'nom'], ['Millésime', 'millesime']])).fiche.fields[0].label, 'Domaine');
  const withDomaine = addCustomField(DEFAULT_FICHE, 'Domaine');
  const kept = layoutForPlan(withDomaine, nomPlan([['Domaine', 'nom'], ['Millésime', 'millesime']])).fiche;
  assert.equal(kept.fields[0].label, 'Nom / Domaine / Château');
  assert.equal(kept.fields.filter((x) => x.label === 'Domaine').length, 1);
  const chateau = renameField(DEFAULT_FICHE, 'nom', 'Château');
  assert.equal(layoutForPlan(chateau, nomPlan([['Domaine', 'nom']])).fiche.fields[0].label, 'Château');
  const both = layoutForPlan(DEFAULT_FICHE, nomPlan([['Domaine', 'nom'], ['domaine', 'custom']])).fiche;
  assert.equal(both.fields.filter((x) => x.label.toLowerCase() === 'domaine').length, 1);
});

test('importPreview : la colonne du nom annonce le libellé qui sera vraiment utilisé', () => {
  const sheets = [{ name: 'a', rows: [['Domaine', 'Millésime', 'Appellation'], ['A', '2015', 'Margaux']] }];
  const col = (fiche) => importPreview({ sheets, plan: guessPlan(sheets), fiche }).columns.find((c) => c.source === 'Domaine').text;
  assert.equal(col(DEFAULT_FICHE), '→ Domaine');
  assert.equal(col(renameField(DEFAULT_FICHE, 'nom', 'Château')), '→ Château');
  assert.equal(col(addCustomField(DEFAULT_FICHE, 'Domaine')), '→ Nom / Domaine / Château');
});

test('remapCatalogueChamps : les champs suivent leur nom d\'une fiche à l\'autre, sans toucher au reste', () => {
  const from = addCustomField(addCustomField(addCustomField(DEFAULT_FICHE, 'Parcellaire'), 'Classement'), 'Format');
  const to = addCustomField(addCustomField(DEFAULT_FICHE, 'CLASSEMENT'), 'Parcellaire');
  const list = [
    { id: 'a', nom: 'A', millesime: '2015', champs: { x1: 'Les Pucelles', x2: 'Premier cru', x3: 'Magnum' } },
    { id: 'b', nom: 'B', champs: {} },
    { id: 'c', nom: 'C', champs: { x9: 'orphelin' } },
  ];
  const before = JSON.stringify(list);
  const out = remapCatalogueChamps(list, from, to);
  assert.equal(JSON.stringify(list), before);
  assert.deepEqual(out, [
    { id: 'a', nom: 'A', millesime: '2015', champs: { x2: 'Les Pucelles', x1: 'Premier cru' } },
    { id: 'b', nom: 'B', champs: {} },
    { id: 'c', nom: 'C', champs: {} },
  ]);
  assert.deepEqual(remapCatalogueChamps(list, from, from), [list[0], list[1], { id: 'c', nom: 'C', champs: {} }]);
  assert.deepEqual(remapCatalogueChamps(null, from, to), []);
  assert.deepEqual(remapCatalogueChamps([{ id: 'd', nom: 'D', champs: 'abîmé' }], from, to), [{ id: 'd', nom: 'D', champs: {} }]);
});

test('restoredFiche : la fiche restaurée ne réutilise jamais une clé déjà donnée', () => {
  const current = addCustomField(addCustomField(addCustomField(DEFAULT_FICHE, 'A'), 'B'), 'C');
  const incoming = addCustomField(DEFAULT_FICHE, 'Cuvée');
  const out = restoredFiche(current, incoming);
  assert.deepEqual(out.fields, incoming.fields);
  assert.equal(out.next, 4);
  assert.equal(restoredFiche(DEFAULT_FICHE, { ...incoming, next: 9 }).next, 9);
  assert.equal(restoredFiche(current, null), null);
});

const STOCK_SHEET = {
  name: 'Inventaire',
  rows: [
    ['Domaine', 'Millésime', 'Stock 31/12/2025', 'Achats 2026', 'Stock théorique', 'Stock physique'],
    ['Denis Carre', '2024', '36', '0', '36', '36'],
    ['Chicotot', '2022', '25', '0', '21', '17'],
    ['Eric Forest', '2024', '0', '6', '6', ''],
    ['Pinard', '2023', '0', '0', '-2', ''],
  ],
};

test('stock : « Stock théorique » et « Stock physique » donnent le nombre de bouteilles', () => {
  const s = guessPlan([STOCK_SHEET]).sheets[0];
  assert.equal(roleOf(s, 'Stock théorique'), 'quantite');
  assert.equal(roleOf(s, 'Stock physique'), 'comptage');
  assert.equal(roleOf(s, 'Stock 31/12/2025'), '');
  assert.equal(roleOf(s, 'Achats 2026'), '');
});

test('stock : « Quantité », « Nb bouteilles » ou « Stock » d\'une liste de vins donnent le nombre de bouteilles', () => {
  for (const h of ['Quantité', 'Qté', 'Nb bouteilles', 'Nombre de bouteilles', 'Bouteilles', 'Stock']) assert.equal(rolesOf(['Domaine', 'Millésime', h])[h], 'quantite', h);
  assert.deepEqual(rolesOf(['Domaine', 'Millésime', 'Stock 31/12/2025', 'Quantité au 31/12/2025']), { Domaine: 'nom', 'Millésime': 'millesime', 'Stock 31/12/2025': '', 'Quantité au 31/12/2025': '' });
  const r = rolesOf(['Domaine', 'Stock 31/12/2025', 'Stock théorique', 'Stock physique', 'Quantité sortie']);
  assert.deepEqual(r, { Domaine: 'nom', 'Stock 31/12/2025': '', 'Stock théorique': 'quantite', 'Stock physique': 'comptage', 'Quantité sortie': '' });
});

test('stock : le comptage passe avant le calcul, sinon le calcul, sinon inconnu', () => {
  const p = importPreview({ sheets: [STOCK_SHEET], plan: guessPlan([STOCK_SHEET]), fiche: DEFAULT_FICHE });
  const by = Object.fromEntries(p.records.map((r) => [r.nom, r.quantite]));
  assert.deepEqual(by, { 'Denis Carre': '36', Chicotot: '17', 'Eric Forest': '6', Pinard: '0' });
});

test('stock : les colonnes de comptabilité ne sont pas gardées', () => {
  const p = importPreview({ sheets: [STOCK_SHEET], plan: guessPlan([STOCK_SHEET]), fiche: DEFAULT_FICHE });
  const forest = p.records.find((r) => r.nom === 'Eric Forest');
  assert.equal(forest.extras, undefined);
  assert.deepEqual(Object.keys(forest).sort(), ['ajout', 'apogee', 'appellation', 'cepage', 'champs', 'commentaire', 'couleur', 'id', 'importId', 'millesime', 'nom', 'note', 'prix', 'quantite', 'region', 'source']);
});

test('stock : la quantité d\'une feuille d\'historique ne s\'additionne pas', () => {
  const histo = { name: 'Achats', rows: [['Domaine', 'Millésime', 'Quantité', 'Stock théorique'], ['Denis Carre', '2024', '12', '99']] };
  const sheets = [STOCK_SHEET, histo];
  const plan = guessPlan(sheets);
  plan.sheets[1].columns.find((c) => c.header === 'Stock théorique').role = '';
  const p = importPreview({ sheets, plan, fiche: DEFAULT_FICHE });
  assert.equal(p.records.find((r) => r.nom === 'Denis Carre').quantite, '36');
});

test('stock : colonnes devinées gardées quand l\'IA ne connaît pas leur rôle', () => {
  const guess = guessPlan([STOCK_SHEET]);
  const ai = { sheets: [{ ...guess.sheets[0], columns: guess.sheets[0].columns.map((c) => (['quantite', 'comptage'].includes(c.role) ? { ...c, role: '' } : c)) }], nomKeys: [] };
  const out = withGuessedSheets(ai, guess);
  assert.equal(roleOf(out.sheets[0], 'Stock physique'), 'comptage');
  assert.equal(roleOf(out.sheets[0], 'Stock théorique'), 'quantite');
  assert.equal(roleOf(out.sheets[0], 'Achats 2026'), '');
});

test('catalogue : quantité et informations lues depuis une sauvegarde, abîmées nettoyées', () => {
  const out = catalogueFromBackup([
    { id: 'a', nom: 'A', quantite: '6', extras: [{ label: 'Achats', valeur: '3' }, { label: 'x', valeur: 3 }, 'y', { label: '', valeur: 'z' }] },
    { id: 'b', nom: 'B', quantite: -4, extras: 'non' },
    { id: 'c', nom: 'C', quantite: 12 },
    { id: 'd', nom: 'D' },
  ]);
  assert.deepEqual(out.map((e) => e.quantite), ['6', '', '12', '']);
  assert.deepEqual(out[0].extras, [{ label: 'Achats', valeur: '3' }]);
  assert.equal(out[1].extras, undefined);
  assert.equal(out[3].extras, undefined);
});

test('mergeCatalogue : un vin déjà importé reçoit ses quantités, sans écraser une quantité existante', () => {
  const old = { id: 'a', nom: 'A', quantite: '', extras: [] };
  const kept = { id: 'k', nom: 'K', quantite: '4', extras: [] };
  const incoming = [{ id: 'a', nom: 'A', quantite: '6', extras: [{ label: 'x', valeur: '1' }] }, { id: 'k', nom: 'K', quantite: '9', extras: [] }];
  const r = mergeCatalogue([old, kept], incoming);
  assert.deepEqual(r.enriched, ['a']);
  assert.equal(r.list[0].quantite, '6');
  assert.equal(r.list[1].quantite, '4');
  assert.equal(r.added, 0);
});

test('inventaire : nombre de bouteilles connu ou inconnu, ajustement, total', () => {
  assert.equal(stockCount({ quantite: '6' }), 6);
  assert.equal(stockCount({ quantite: '0' }), 0);
  for (const q of ['', undefined, null, 'x', '-2']) assert.equal(stockCount({ quantite: q }), null);
  assert.equal(nextCount({ quantite: '6' }, 1), '7');
  assert.equal(nextCount({ quantite: '0' }, -1), '0');
  assert.equal(nextCount({ quantite: '' }, 1), '1');
  assert.deepEqual(stockSummary([{ quantite: '6' }, { quantite: '' }, { quantite: '0' }, { quantite: '4' }]), { wines: 3, bottles: 10, out: 1, unknown: 1 });
  assert.deepEqual(stockSummary(null), { wines: 0, bottles: 0, out: 0, unknown: 0 });
});

test('inventaire : vins épuisés à part, sauf en recherche ; ligne et fiche sans informations de comptabilité', () => {
  const a = { id: 'a', nom: 'Zorn', millesime: '2019', region: 'Alsace', couleur: 'blanc', quantite: '3', extras: [{ label: 'Achats', valeur: '2' }] };
  const b = { id: 'b', nom: 'Angélus', millesime: '2015', region: 'Bordeaux', couleur: 'rouge', quantite: '' };
  const c = { id: 'c', nom: 'Angélus', millesime: '2010', region: 'Bordeaux', couleur: 'rouge', quantite: '0' };
  const split = stockSplit([a, b, c], '');
  assert.deepEqual(split.main.map((e) => e.id), ['a', 'b']);
  assert.deepEqual(split.out.map((e) => e.id), ['c']);
  assert.deepEqual(stockSplit([a, b, c], 'angel').main.map((e) => e.id).sort(), ['b', 'c']);
  assert.deepEqual(stockSplit([a, b, c], 'alsace').main.map((e) => e.id), ['a']);
  assert.deepEqual(stockSplit([a, b, c], 'a').main.map((e) => e.id), ['a', 'b']);
  assert.deepEqual(stockSplit('x', ''), { main: [], out: [] });
  assert.deepEqual(stockRow(a, DEFAULT_FICHE), { title: 'Zorn', detail: '2019 · Alsace', count: '3' });
  const d = stockDetail(a, DEFAULT_FICHE);
  assert.equal(d.couleur, 'blanc');
  assert.equal(d.extras, undefined);
  assert.ok(d.rows.some((r) => r.key === 'millesime' && r.value === '2019'));
});

test('inventaire : groupé par domaine, majuscules confondues, trié, avec bouteilles', () => {
  let f = addCustomField(addCustomField(addCustomField(DEFAULT_FICHE, 'Classement'), 'Parcellaire'), 'Format');
  f = setNameField(f, 'x2', true);
  const list = [
    { id: '1', nom: 'Vincent pinard', couleur: 'rouge', millesime: '2023', appellation: 'Sancerre', champs: { x2: 'Charlouise', x3: '150cl' }, quantite: '3' },
    { id: '2', nom: 'Denis Carre', couleur: 'rouge', millesime: '2021', appellation: 'Pommard', champs: { x1: '1er Cru', x2: 'Les Charmots', x3: '75cl' }, quantite: '35' },
    { id: '3', nom: 'Denis Carre', couleur: 'rouge', millesime: '2015', appellation: 'Pommard', champs: { x1: '1er Cru', x2: 'Les Charmots', x3: '75 cl' }, quantite: '10' },
    { id: '4', nom: 'Vincent Pinard', couleur: 'rouge', millesime: '2023', appellation: 'Sancerre', champs: { x2: 'Charlouise', x3: '75cl' }, quantite: '' },
    { id: '5', nom: 'Domaine des Tours', couleur: 'rouge', millesime: '2010', appellation: 'VDP Vaucluse', champs: { x1: 'Merlot Syrah' }, quantite: '1' },
  ];
  const groups = stockGroups(list, f);
  assert.deepEqual(groups.map((g) => [g.name, g.wines, g.bottles]), [['Denis Carre', 2, 45], ['Domaine des Tours', 1, 1], ['Vincent pinard', 2, 3]]);
  assert.deepEqual(groups[0].rows, [
    { id: '3', title: 'Les Charmots 2015', detail: 'Pommard · 1er Cru', count: '10', couleur: 'rouge' },
    { id: '2', title: 'Les Charmots 2021', detail: 'Pommard · 1er Cru', count: '35', couleur: 'rouge' },
  ]);
  assert.deepEqual(groups[1].rows[0], { id: '5', title: 'VDP Vaucluse 2010', detail: 'Merlot Syrah', count: '1', couleur: 'rouge' });
  assert.deepEqual(groups[2].rows.map((r) => [r.title, r.detail, r.count]), [['Charlouise 2023', 'Sancerre', ''], ['Charlouise 2023', 'Sancerre · 150cl', '3']]);
  assert.deepEqual(stockLine({ id: 'z', nom: 'Haut Simard', millesime: '1966' }, DEFAULT_FICHE), { id: 'z', title: 'Haut Simard 1966', detail: '', count: '', couleur: '' });
  assert.equal(stockLine({ id: 'h', nom: 'A', millesime: '2019', appellation: 'Givry' }, setFieldVisible(DEFAULT_FICHE, 'millesime', false)).title, 'Givry');
  assert.deepEqual(stockGroups(null, DEFAULT_FICHE), []);
  assert.deepEqual(stockGroups([{ id: 'n', nom: '' }, 'x'], DEFAULT_FICHE).map((g) => g.name), ['Sans nom']);
});

test('stock : le même vin sur deux lignes d\'une feuille additionne ses bouteilles', () => {
  const sheet = { name: 'Cave', rows: [
    ['Domaine', 'Millésime', 'Format', 'Stock théorique', 'Stock physique'],
    ['Denis Carre', '2024', '75cl', '6', ''],
    ['Denis Carre', '2024', '75cl', '9', '4'],
    ['Denis Carre', '2024', '150cl', '2', ''],
    ['Zorn', '2020', '', '', ''],
    ['Zorn', '2020', '', '', ''],
  ] };
  const p = importPreview({ sheets: [sheet], plan: guessPlan([sheet]), fiche: DEFAULT_FICHE });
  assert.deepEqual(p.records.map((r) => [r.nom, Object.values(r.champs)[0] || '', r.quantite]), [['Denis Carre', '75cl', '10'], ['Denis Carre', '150cl', '2'], ['Zorn', '', '']]);
  const big = { name: 'Cave', rows: [['Domaine', 'Millésime', 'Stock théorique'], ['A', '2019', '900'], ['A', '2019', '800']] };
  assert.equal(importPreview({ sheets: [big], plan: guessPlan([big]), fiche: DEFAULT_FICHE }).headline, 'J\'ai trouvé 1 vin · 1\u00a0700 bouteilles dans la feuille « Cave ».');
  assert.match(p.summary, /2 lignes regroupées/);
  assert.equal(p.bottles, 12);
});

const INVENTAIRE = { name: 'Inventaire 2026', rows: [
  ['Domaine', 'Couleur', 'Millésime', 'Parcellaire', 'Format', 'Stock théorique', 'Stock physique'],
  ['Denis Carre', 'Rouge', '2015', 'Les Charmots', '75cl', '10', ''],
  ['Vincent Pinard', 'Rouge', '2023', 'Charlouise', '150cl', '6', '3'],
  ['Vincent Pinard', 'Rouge', '2023', 'Charlouise', '75cl', '144', ''],
  ['Mauro Veglio', 'Rouge', '2021', 'Gattera', '75cl', '0', '0'],
] };
const ANCIEN_STOCK = { name: 'Stock 31-12-2025', rows: [
  ['Domaine', 'Couleur', 'Millésime', 'Parcellaire', 'Format', 'Quantité au 31/12/2025', 'Stock restant après sorties'],
  ['Denis Carre', 'Rouge', '2015', 'Les Charmots', '75cl', '10', '10'],
  ['Vincent Pinard', 'Rouge', '2023', 'Charlouise', '75cl', '12', '12'],
] };
const ACHATS = { name: 'Achats 2026', rows: [
  ['Fournisseur', 'Facture', 'Date', 'Domaine', 'Millésime', 'Parcellaire', 'Quantité', 'PU HT', 'Notes'],
  ['Le Carré des Vins', 'FA1', '46033', 'Vincent Pinard', '2023', 'Charlouise', '132', '19', 'Remise fidélité'],
  ['Le Carré des Vins', 'FA1', '46033', 'Henri Gouges', '2022', 'Les Vaucrains', '6', '80', ''],
] };
const ECART = { name: 'Écart stock Cave', rows: [
  ['Statut', 'Domaine', 'Millésime', 'Parcellaire', 'Stock Cave officiel (AD)', 'Remarque'],
  ['Uniquement Cave', 'Champagne Guichard', '', 'Blanc de blanc', '4', 'Référence absente'],
] };

test('feuilles : seule la liste actuelle des vins est lue, l\'historique est laissé de côté', () => {
  const sheets = [INVENTAIRE, ACHATS, ANCIEN_STOCK, ECART];
  const plan = guessPlan(sheets);
  assert.deepEqual(plan.sheets.map((s) => s.use), [true, false, false, false]);
  const p = importPreview({ sheets, plan, fiche: DEFAULT_FICHE });
  assert.equal(p.wines.length, 4);
  assert.equal(p.bottles, 157);
  assert.deepEqual(p.usedSheets, ['Inventaire 2026']);
  assert.deepEqual(p.setAside, ['Achats 2026', 'Stock 31-12-2025', 'Écart stock Cave']);
  assert.ok(p.records.every((r) => !r.commentaire && !r.prix));
  assert.equal(p.headline, `J'ai trouvé 4 vins · 157 bouteilles dans la feuille « Inventaire 2026 ».`);
});

test('feuilles : une feuille de journal est reconnue à ses colonnes, même sans nom parlant', () => {
  const journal = { name: 'Feuil2', rows: [['Date', 'N° facture', 'Domaine', 'Millésime', 'Quantité'], ['46033', 'F1', 'Zorn', '2020', '6']] };
  const sorties = { name: 'Feuil3', rows: [['Date de sortie', 'Domaine', 'Millésime'], ['46033', 'Zorn', '2020']] };
  const plan = guessPlan([INVENTAIRE, journal, sorties]);
  assert.deepEqual(plan.sheets.map((s) => [s.use, s.history]), [[true, false], [false, true], [false, true]]);
});

test('feuilles : des feuilles qui se complètent (une par couleur) sont toutes lues', () => {
  const rouges = { name: 'Rouges', rows: [['Domaine', 'Millésime', 'Région'], ['A', '2019', ''], ['B', '2020', '']] };
  const blancs = { name: 'Blancs', rows: [['Domaine', 'Millésime', 'Région'], ['C', '2019', ''], ['A', '2019', '']] };
  assert.deepEqual(guessPlan([rouges, blancs]).sheets.map((s) => s.use), [true, true]);
  const copie = { name: 'Rouges (copie)', rows: rouges.rows };
  assert.deepEqual(guessPlan([rouges, copie]).sheets.map((s) => s.use), [true, false]);
});

test('feuilles : une seule feuille, même nommée « Achats », reste lue', () => {
  const seule = { name: 'Achats', rows: [['Domaine', 'Millésime', 'Facture', 'Date'], ['A', '2019', 'F1', '46033']] };
  assert.deepEqual(guessPlan([seule]).sheets.map((s) => s.use), [true]);
});

test('feuilles : après l\'IA, une feuille d\'historique est décochée, sauf si c\'est la seule', () => {
  const sheets = [INVENTAIRE, ACHATS];
  const guess = guessPlan(sheets);
  const ai = { sheets: [{ ...guess.sheets[0], use: true }, { ...guess.sheets[1], use: true, history: undefined }], nomKeys: [] };
  assert.deepEqual(withGuessedSheets(ai, guess).sheets.map((s) => s.use), [true, false]);
  const only = { sheets: [{ ...guess.sheets[0], use: false }, { ...guess.sheets[1], use: true }], nomKeys: [] };
  assert.deepEqual(withGuessedSheets(only, guess).sheets.map((s) => s.use), [false, true]);
});

test('inventaire : une seule lettre tapée garde toute la liste', () => {
  const list = [{ id: 'a', nom: 'Zorn' }, { id: 'b', nom: 'Angélus' }];
  assert.deepEqual(stockSplit(list, 'c').main.map((e) => e.id), ['a', 'b']);
  assert.deepEqual(stockSplit(list, ' ').main.map((e) => e.id), ['a', 'b']);
});

test('textes de l\'import : vins, bouteilles, feuilles, champs gardés', () => {
  assert.equal(importHeadline({ count: 0 }), 'Je n\'ai trouvé aucun vin à importer.');
  assert.equal(importHeadline({ count: 1, bottles: 1, counted: 1, usedSheets: ['A', 'B'] }), 'J\'ai trouvé 1 vin · 1 bouteille dans 2 feuilles.');
  assert.equal(importHeadline({ count: 3, bottles: 0, counted: 0, usedSheets: [] }), 'J\'ai trouvé 3 vins.');
  assert.equal(keptText(['Domaine', 'AOC', 'Couleur', 'le nombre de bouteilles']), 'Pour chaque vin, je garde : Domaine, AOC, couleur et le nombre de bouteilles.');
  assert.equal(keptText(['Nom']), 'Pour chaque vin, je garde : Nom.');
  assert.equal(keptText(['Nom', 'À boire jusqu\'en']), 'Pour chaque vin, je garde : Nom et à boire jusqu\'en.');
  assert.equal(keptText([]), '');
  assert.equal(asideText([]), '');
  assert.equal(bottlesText(0), '0 bouteille');
  assert.equal(importReplacedMessage(99, 1564), 'Votre inventaire est remplacé par votre fichier : 99 vins · 1\u00a0564 bouteilles.');
  assert.equal(importReplacedMessage(2, 0), 'Votre inventaire est remplacé par votre fichier : 2 vins.');
  assert.equal(importReplacedMessage(5000, 0, 200), 'Votre inventaire est remplacé par votre fichier : 5000 vins. 200 vins du fichier n\'ont pas pu être gardés : l\'inventaire en garde 5000 au plus.');
  assert.equal(importReplacedMessage(40, 0, 1), 'Votre inventaire est remplacé par votre fichier : 40 vins.');
  assert.equal(importReplacedMessage(5000, 0, 1), 'Votre inventaire est remplacé par votre fichier : 5000 vins. 1 vin du fichier n\'a pas pu être gardé : l\'inventaire en garde 5000 au plus.');
});

test('replaceQuestion : prévient quand le fichier n\'a pas de nombre de bouteilles ou dépasse 5000 vins', () => {
  const tail = 'Les bouteilles rangées dans la cave ne sont pas touchées.';
  assert.equal(replaceQuestion({ have: 138, coming: 99, counted: 80, haveCounts: true }), `Remplacer les 138 vins de votre inventaire par les 99 vins du fichier ? Les nombres de bouteilles seront ceux du fichier. ${tail}`);
  assert.equal(replaceQuestion({ have: 2, coming: 5, counted: 0, haveCounts: true }), `Remplacer les 2 vins de votre inventaire par les 5 vins du fichier ? Ce fichier n'indique aucun nombre de bouteilles : ceux de votre inventaire seront effacés. ${tail}`);
  assert.equal(replaceQuestion({ have: 2, coming: 5, counted: 0, haveCounts: false }), `Remplacer les 2 vins de votre inventaire par les 5 vins du fichier ? ${tail}`);
  assert.equal(replaceQuestion({ have: 1, coming: 1, counted: 1, haveCounts: false }), `Remplacer le vin de votre inventaire par le vin du fichier ? Les nombres de bouteilles seront ceux du fichier. ${tail}`);
  assert.equal(replaceQuestion({ have: 1, coming: 5200, counted: 5200, haveCounts: true }), `Remplacer le vin de votre inventaire par les 5000 premiers vins du fichier (sur 5200 : l'inventaire en garde 5000 au plus) ? Les nombres de bouteilles seront ceux du fichier. ${tail}`);
});

test('importPreview : avec un nombre de bouteilles, il est annoncé et les exemples en stock passent d\'abord', () => {
  const p = importPreview({ sheets: [INVENTAIRE], plan: guessPlan([INVENTAIRE]), fiche: DEFAULT_FICHE });
  assert.equal(p.keptLabels.at(-1), 'le nombre de bouteilles');
  assert.deepEqual(p.examples.map((e) => e.count), ['10', '3', '144']);
  const zero = { name: 'Cave', rows: [['Domaine', 'Millésime', 'Stock théorique'], ['A', '2019', '0'], ['B', '2019', '0'], ['C', '2019', '2']] };
  assert.deepEqual(importPreview({ sheets: [zero], plan: guessPlan([zero]), fiche: DEFAULT_FICHE }).examples.map((e) => e.title), ['C', 'A', 'B']);
});
