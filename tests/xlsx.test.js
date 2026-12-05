import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { readSpreadsheet, readZip, parseCsv, decodeCsv, SheetFileError } from '../js/xlsx.js';
import { makeXlsx, makeZip } from './helpers/makeXlsx.js';

const inflate = async (data, size) => new Uint8Array(inflateRawSync(data, { maxOutputLength: Math.max(1, size + 1) }));
const quick = async (label, run) => {
  const t = performance.now();
  await run();
  assert.ok(performance.now() - t < 500, `${label} : ${Math.round(performance.now() - t)} ms`);
};
const read = (bytes, name = 'cave.xlsx') => readSpreadsheet(bytes, name, inflate);
const sheetXml = (rows) => `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`;
const failsWith = async (promise, kind) => {
  await assert.rejects(promise, (e) => e instanceof SheetFileError && e.kind === kind && typeof e.message === 'string' && e.message.length > 0);
};

const twoSheets = [
  { name: 'Rouges', rows: [['Nom', 'Millésime', 'Prix'], ['Château Léoville', 2023, 27.5], ['Côte-Rôtie', null, 41], ['Crémant', 2019, null]] },
  { name: 'Blancs & Rosés', rows: [['Domaine', 'Année'], ['Chablis', 2021]] },
];

for (const deflate of [false, true]) {
  test(`xlsx ${deflate ? 'compressé' : 'non compressé'} : deux feuilles, accents, nombres, cases vides`, async () => {
    const { sheets } = await read(makeXlsx(twoSheets, { deflate }));
    assert.deepEqual(sheets.map((s) => s.name), ['Rouges', 'Blancs & Rosés']);
    assert.deepEqual(sheets[0].rows, [
      ['Nom', 'Millésime', 'Prix'],
      ['Château Léoville', '2023', '27.5'],
      ['Côte-Rôtie', '', '41'],
      ['Crémant', '2019', ''],
    ]);
    assert.deepEqual(sheets[1].rows, [['Domaine', 'Année'], ['Chablis', '2021']]);
  });
}

test('xlsx : chaînes en ligne (inlineStr) comme chaînes partagées', async () => {
  const { sheets } = await read(makeXlsx(twoSheets, { inlineStrings: true, deflate: true }));
  assert.equal(sheets[0].rows[1][0], 'Château Léoville');
  assert.equal(sheets[1].name, 'Blancs & Rosés');
});

test('xlsx : trou dans les références de cases (A9 puis D9), lignes gardées à leur place', async () => {
  const xml = sheetXml('<row r="9"><c r="A9" t="inlineStr"><is><t>x</t></is></c><c r="D9"><v>4</v></c></row>');
  const { sheets } = await read(makeXlsx([{ name: 'F', xml }]));
  assert.equal(sheets[0].rows.length, 9);
  for (let i = 0; i < 8; i++) assert.deepEqual(sheets[0].rows[i], ['', '', '', '']);
  assert.deepEqual(sheets[0].rows[8], ['x', '', '', '4']);
});

test('xlsx : en-tête en ligne 8 sous des lignes de titre, rendu tel quel', async () => {
  const rows = [['Ma cave de vins'], [], ['Inventaire 2024'], [], [], [], [], ['Nom', 'Couleur', 'Année'], ['Pommard', 'Rouge', 2015]];
  const { sheets } = await read(makeXlsx([{ name: 'Cave', rows }]));
  assert.deepEqual(sheets[0].rows[0], ['Ma cave de vins', '', '']);
  assert.deepEqual(sheets[0].rows[7], ['Nom', 'Couleur', 'Année']);
  assert.deepEqual(sheets[0].rows[8], ['Pommard', 'Rouge', '2015']);
});

test('xlsx : entités décodées, texte enrichi concaténé, balises gardées en texte brut', async () => {
  const shared = '<?xml version="1.0"?><sst><si><t>Moët &amp; Chandon &lt;brut&gt; &quot;Impérial&quot; &apos;NV&apos; &#233;&#xE8;</t></si>'
    + '<si><r><rPr><b/></rPr><t>Saint-</t></r><r><t xml:space="preserve">Émilion</t></r><rPh><t>ZZZ</t></rPh></si>'
    + '<si><t>&lt;script&gt;alert(1)&lt;/script&gt;</t></si><si><t>ligne_x000D__x000A_suite</t></si></sst>';
  const xml = sheetXml('<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c><c r="E1" t="s"><v>99</v></c></row>');
  const { sheets } = await read(makeXlsx([{ name: 'F', xml }], { parts: { 'xl/sharedStrings.xml': shared } }));
  assert.deepEqual(sheets[0].rows[0], ['Moët & Chandon <brut> "Impérial" \'NV\' éè', 'Saint-Émilion', '<script>alert(1)</script>', 'ligne\r\nsuite']);
});

test('xlsx : formules lues depuis leur valeur en cache, vides sans valeur, erreurs vides', async () => {
  const xml = sheetXml('<row r="1"><c r="A1"><v>27</v></c><c r="B1"><f>A1*2</f><v>54</v></c><c r="C1" t="str"><f>A1&amp;"x"</f><v>27x</v></c>'
    + '<c r="D1"><f>1+1</f></c><c r="E1" t="e"><f>1/0</f><v>#DIV/0!</v></c><c r="F1"><v>27.499999999999996</v></c><c r="G1" t="b"><v>1</v></c></row>');
  const { sheets } = await read(makeXlsx([{ name: 'F', xml }]));
  assert.deepEqual(sheets[0].rows[0], ['27', '54', '27x', '', '', '27.5', '1']);
});

test('xlsx : lignes et cases sans référence lues dans l\'ordre, préfixe d\'espace de noms accepté', async () => {
  const xml = '<x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:sheetData>'
    + '<x:row><x:c t="inlineStr"><x:is><x:t>a</x:t></x:is></x:c><x:c><x:v>1</x:v></x:c></x:row>'
    + '<x:row><x:c/><x:c t="inlineStr"><x:is><x:t> b </x:t></x:is></x:c></x:row></x:sheetData></x:worksheet>';
  const { sheets } = await read(makeXlsx([{ name: 'F', xml }]));
  assert.deepEqual(sheets[0].rows, [['a', '1'], ['', 'b']]);
});

test('xlsx : feuille masquée ignorée seulement s\'il reste une feuille visible', async () => {
  const both = await read(makeXlsx([{ name: 'Cachée', hidden: true, rows: [['x']] }, { name: 'Visible', rows: [['y']] }]));
  assert.deepEqual(both.sheets.map((s) => s.name), ['Visible']);
  const alone = await read(makeXlsx([{ name: 'Cachée', hidden: true, rows: [['x']] }]));
  assert.deepEqual(alone.sheets.map((s) => s.name), ['Cachée']);
});

test('xlsx : une feuille sans aucune case remplie est écartée', async () => {
  const { sheets } = await read(makeXlsx([{ name: 'Vide', rows: [['  ', '']] }, { name: 'Pleine', rows: [['a']] }]));
  assert.deepEqual(sheets.map((s) => s.name), ['Pleine']);
});

test('xlsx : lignes vides en fin de feuille retirées, lignes complétées à la plus large', async () => {
  const { sheets } = await read(makeXlsx([{ name: 'F', rows: [['a'], ['b', 'c', 'd'], [''], [' ', null]] }]));
  assert.deepEqual(sheets[0].rows, [['a', '', ''], ['b', 'c', 'd']]);
});

test('xlsx : au plus 20000 lignes par feuille', async () => {
  const rows = Array.from({ length: 25000 }, (_, i) => [`Vin ${i}`, i]);
  const { sheets } = await read(makeXlsx([{ name: 'Grande', rows }], { deflate: true }));
  assert.equal(sheets[0].rows.length, 20000);
  assert.deepEqual(sheets[0].rows[19999], ['Vin 19999', '19999']);
});

test('xlsx : case très loin à droite ignorée sans créer des milliers de colonnes', async () => {
  const xml = sheetXml('<row r="1"><c r="A1"><v>1</v></c><c r="XFD1"><v>2</v></c></row><row r="1048576"><c r="A1048576"><v>3</v></c></row>');
  const { sheets } = await read(makeXlsx([{ name: 'F', xml }]));
  assert.deepEqual(sheets[0].rows, [['1']]);
});

test('signature .xls (ancien Excel) : « old »', async () => {
  const bytes = new Uint8Array(4096);
  bytes.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  await failsWith(read(bytes, 'cave.xls'), 'old');
  await failsWith(read(bytes, 'cave.xlsx'), 'old');
  await failsWith(read(makeZip({ 'Index/Document.iwa': 'x' }), 'cave.numbers'), 'old');
});

test('octets au hasard nommés .xlsx : « format »', async () => {
  const bytes = Uint8Array.from({ length: 5000 }, (_, i) => (i * 37 + 11) & 255);
  await failsWith(read(bytes, 'cave.xlsx'), 'format');
  await failsWith(read(new Uint8Array(0), 'cave.xlsx'), 'format');
});

test('zip tronqué : « format »', async () => {
  const bytes = makeXlsx(twoSheets, { deflate: true });
  await failsWith(read(bytes.subarray(0, Math.floor(bytes.length / 2))), 'format');
  await failsWith(read(bytes.subarray(0, bytes.length - 5)), 'format');
});

test('zip sans classeur (autre document renommé .xlsx) : « format »', async () => {
  await failsWith(read(makeZip({ 'word/document.xml': '<w/>' })), 'format');
});

test('données compressées abîmées : « format »', async () => {
  const bytes = makeXlsx(twoSheets, { deflate: true });
  const broken = bytes.slice();
  for (let i = 40; i < 200; i++) broken[i] ^= 0x5a;
  await failsWith(read(broken), 'format');
});

test('fichier de plus de 15 Mo : « size »', async () => {
  await failsWith(read(new Uint8Array(16 * 1024 * 1024)), 'size');
});

test('entrée de zip annonçant 2 Go : « format » sans décompresser', async () => {
  let calls = 0;
  const counting = async (d) => { calls++; return inflate(d); };
  const bytes = makeXlsx(twoSheets, { deflate: true, declaredSizes: { 'xl/worksheets/sheet1.xml': 2 * 1024 ** 3 } });
  await failsWith(readSpreadsheet(bytes, 'cave.xlsx', counting), 'format');
  assert.equal(calls, 0);
  assert.throws(() => readZip(bytes), (e) => e instanceof SheetFileError && e.kind === 'format');
});

test('un inflate qui ignore la taille déclarée et rend plus est refusé : « format »', async () => {
  const bytes = makeXlsx(twoSheets, { deflate: true, declaredSizes: { 'xl/worksheets/sheet1.xml': 10 } });
  await failsWith(readSpreadsheet(bytes, 'cave.xlsx', async (d) => new Uint8Array(inflateRawSync(d))), 'format');
});

test('un inflate reçoit la taille déclarée et s\'arrête au-delà : bombe de 50 Mo annoncée à 10 octets refusée sans tout allouer', async () => {
  const bomb = { name: 'Bombe', xml: sheetXml('<row r="1"><c r="A1"><v>1</v></c></row>') + ' '.repeat(50 * 1024 * 1024) };
  const bytes = makeXlsx([bomb], { deflate: true, declaredSizes: { 'xl/worksheets/sheet1.xml': 10 } });
  assert.ok(bytes.length < 200 * 1024);
  const limits = [], outcomes = [];
  const watched = async (d, size) => {
    limits.push(size);
    try { const out = await inflate(d, size); outcomes.push(out.length); return out; } catch (e) { outcomes.push(e.code); throw e; }
  };
  await failsWith(readSpreadsheet(bytes, 'cave.xlsx', watched), 'format');
  assert.ok(limits.includes(10));
  assert.ok(outcomes.includes('ERR_BUFFER_TOO_LARGE'));
  assert.ok(outcomes.every((o) => typeof o !== 'number' || o <= 1024 * 1024));
});

test('feuille finissant par 50000 « <row » sans « > » : lue en temps linéaire', async () => {
  const xml = sheetXml('<row r="1"><c r="A1"><v>1</v></c></row>').replace('</sheetData></worksheet>', '') + '<row '.repeat(50000);
  await quick('<row', async () => assert.deepEqual((await read(makeXlsx([{ name: 'F', xml }], { deflate: true }))).sheets[0].rows, [['1']]));
});

test('case contenant 80000 « <v » sans « > » : lue en temps linéaire', async () => {
  const xml = sheetXml(`<row r="1"><c r="A1"><v>1</v></c><c r="B1">${'<v '.repeat(80000)}</c></row>`);
  await quick('<v', async () => assert.deepEqual((await read(makeXlsx([{ name: 'F', xml }], { deflate: true }))).sheets[0].rows, [['1']]));
});

test('chaînes partagées avec 80000 « <t » ou « <si » sans « > » : lues en temps linéaire', async () => {
  const xml = sheetXml('<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>2</v></c></row>');
  for (const junk of ['<si><t>ok</t>' + '<t '.repeat(80000) + '</si>', '<si><t>ok</t></si>' + '<si '.repeat(80000)]) {
    const shared = `<?xml version="1.0"?><sst>${junk}</sst>`;
    await quick(junk.slice(-4), async () => assert.deepEqual((await read(makeXlsx([{ name: 'F', xml }], { deflate: true, parts: { 'xl/sharedStrings.xml': shared } }))).sheets[0].rows, [['ok', '2']]));
  }
});

test('feuille ne contenant que des blancs : « empty »', async () => {
  await failsWith(read(makeXlsx([{ name: 'F', rows: [['', '   '], [null, ' ']] }])), 'empty');
  await failsWith(read(new TextEncoder().encode('\n ; \n'), 'cave.csv'), 'empty');
});

test('readZip : entrées stockées et compressées, avec leur taille', () => {
  const stored = readZip(makeZip({ 'a.txt': 'bonjour' }));
  assert.deepEqual([...stored.keys()], ['a.txt']);
  assert.equal(stored.get('a.txt').method, 0);
  assert.equal(stored.get('a.txt').size, 7);
  assert.equal(new TextDecoder().decode(stored.get('a.txt').data), 'bonjour');
  const packed = readZip(makeZip({ 'é.xml': 'x'.repeat(1000) }, { deflate: true }));
  assert.equal(packed.get('é.xml').method, 8);
  assert.equal(packed.get('é.xml').size, 1000);
  assert.equal(new TextDecoder().decode(inflateRawSync(packed.get('é.xml').data)), 'x'.repeat(1000));
  assert.throws(() => readZip(new Uint8Array(100)), SheetFileError);
});

test('parseCsv : point-virgule, virgule ou tabulation selon la première ligne', () => {
  assert.deepEqual(parseCsv('Nom;Prix\nPommard;12,5\n'), [['Nom', 'Prix'], ['Pommard', '12,5']]);
  assert.deepEqual(parseCsv('Nom,Prix\r\nPommard,12.5'), [['Nom', 'Prix'], ['Pommard', '12.5']]);
  assert.deepEqual(parseCsv('Nom\tPrix\tAnnée\nPommard\t12,5\t2015'), [['Nom', 'Prix', 'Année'], ['Pommard', '12,5', '2015']]);
  assert.deepEqual(parseCsv('"a,b;c";d;e\nx;y;z'), [['a,b;c', 'd', 'e'], ['x', 'y', 'z']]);
});

test('parseCsv : guillemets doublés, retours à la ligne dans une case, BOM retiré', () => {
  assert.deepEqual(parseCsv('﻿Nom;Note\n"Château ""Le Pin""";"très bon\nà garder"\n'), [['Nom', 'Note'], ['Château "Le Pin"', 'très bon\nà garder']]);
  assert.deepEqual(parseCsv('a;b\r\n;\r\nc;'), [['a', 'b'], ['', ''], ['c', '']]);
  assert.deepEqual(parseCsv('un seul\nmot'), [['un seul'], ['mot']]);
  assert.deepEqual(parseCsv('"pas fermé;x'), [['pas fermé;x']]);
});

test('decodeCsv : UTF-8 (avec BOM), sinon windows-1252, UTF-16 avec BOM', () => {
  assert.equal(decodeCsv(new Uint8Array([0xef, 0xbb, 0xbf, 0x43, 0xc3, 0xa9])), 'Cé');
  assert.equal(decodeCsv(new Uint8Array([0x52, 0x6f, 0x73, 0xe9])), 'Rosé');
  assert.equal(decodeCsv(new Uint8Array([0x80])), '€');
  assert.equal(decodeCsv(new Uint8Array([0xff, 0xfe, 0x41, 0x00, 0xe9, 0x00])), 'Aé');
});

test('readSpreadsheet : csv, tsv et txt lus comme du texte, une feuille nommée d\'après le fichier', async () => {
  const csv = new Uint8Array([...new TextEncoder().encode('Nom;Couleur\n'), 0x52, 0x6f, 0x73, 0xe9, 0x3b, 0x72, 0x6f, 0x73, 0xe9, 0x0a]);
  const { sheets } = await readSpreadsheet(csv, 'Ma cave.CSV', inflate);
  assert.deepEqual(sheets, [{ name: 'Ma cave', text: true, rows: [['Nom', 'Couleur'], ['Rosé', 'rosé']] }]);
  const tsv = await readSpreadsheet(new TextEncoder().encode(' a \tb\n<script>x</script>\t'), 'liste.tsv', inflate);
  assert.deepEqual(tsv.sheets[0].rows, [['a', 'b'], ['<script>x</script>', '']]);
  const txt = await readSpreadsheet(new TextEncoder().encode('x,y'), 'liste.txt', inflate);
  assert.deepEqual(txt.sheets[0].rows, [['x', 'y']]);
});

test('readSpreadsheet : csv de 25000 lignes limité à 20000', async () => {
  const text = Array.from({ length: 25000 }, (_, i) => `Vin ${i};${i}`).join('\n');
  const { sheets } = await readSpreadsheet(new TextEncoder().encode(text), 'cave.csv', inflate);
  assert.equal(sheets[0].rows.length, 20000);
});

test('readSpreadsheet : fichier d\'un autre type (image) : « format »', async () => {
  await failsWith(readSpreadsheet(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]), 'photo.png', inflate), 'format');
});

test('readSpreadsheet : les feuilles d\'un .xlsx ne sont pas marquées comme du texte', async () => {
  const { sheets } = await readSpreadsheet(makeXlsx([{ name: 'Cave', rows: [['Nom', 'Couleur'], ['A', 'rouge']] }]), 'cave.xlsx', inflate);
  assert.deepEqual(sheets, [{ name: 'Cave', rows: [['Nom', 'Couleur'], ['A', 'rouge']] }]);
});
