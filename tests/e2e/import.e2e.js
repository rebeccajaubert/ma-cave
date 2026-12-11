import { describe, test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findChrome, launch, serve } from './navigateur.mjs';
import { makeXlsx } from '../helpers/makeXlsx.js';
import { DEFAULT_FICHE, addCustomField, catalogueId, importErrorMessage, importResultMessage, layoutAfterUndo, normalizeConfig, renameField, restoredFiche, setNameField } from '../../js/lib.js';

const HELPERS = `
  window.__until = async (cond, timeout = 20000) => { const t0 = Date.now(); for (;;) { const v = await cond(); if (v) return v; if (Date.now() - t0 > timeout) throw new Error('délai dépassé : ' + cond); await new Promise((r) => setTimeout(r, 30)); } };
  window.__sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  window.__answer = (id = 'dialogOk') => { setTimeout(async () => { await window.__until(() => !document.getElementById('dialog').hidden); document.getElementById(id).click(); }, 0); };
  window.__dialog = async (id = 'dialogOk') => { await window.__until(() => !document.getElementById('dialog').hidden); const text = document.getElementById('dialogText').textContent; document.getElementById(id).click(); await window.__until(() => document.getElementById('dialog').hidden || document.getElementById('dialogText').textContent !== text); return text; };
  window.__feedFile = (file) => { const dt = new DataTransfer(); dt.items.add(file); const i = document.getElementById('excelInput'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); };
  window.__feed = (name, b64, type = '') => window.__feedFile(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name, { type }));
  window.__confirm = () => window.__until(() => document.getElementById('excelConfirm'));
  window.__message = async () => (await window.__until(() => document.querySelector('#excelMessage .scan'))).textContent;
  window.__importNow = (mode = 'add') => document.querySelector('#excelConfirm [data-act="excel-import"][data-mode="' + mode + '"]').click();
  window.__detail = () => { document.querySelector('#excelConfirm [data-act="excel-detail"]').click(); return window.__until(() => document.querySelector('#excelConfirm.xl-detail')); };
  window.__simple = () => { document.querySelector('#excelConfirm [data-act="excel-simple"]').click(); return window.__until(() => document.querySelector('#excelConfirm.xl-simple')); };
  window.__catalogue = () => new Promise((res, rej) => {
    const r = indexedDB.open('cave-catalogue');
    r.onerror = () => rej(r.error);
    r.onsuccess = () => { const db = r.result; const q = db.transaction('vins').objectStore('vins').getAll(); q.onsuccess = () => { db.close(); res(q.result.sort((a, b) => a.id.localeCompare(b.id))); }; q.onerror = () => rej(q.error); };
  });
  window.__fiche = () => JSON.parse(localStorage.getItem('cave-fiche'));
  window.__openNew = async () => {
    window.__cave.selectSlot('ID', 0, 0); await window.__until(() => document.querySelector('#sheetBody [data-act="add"]'));
    document.querySelector('#sheetBody [data-act="add"]').click(); return window.__until(() => document.getElementById('form'));
  };
  window.__typeNom = async (text, wait = 400) => {
    const i = document.getElementById('form').elements.nom; i.focus(); i.value = text; i.dispatchEvent(new Event('input', { bubbles: true }));
    await window.__sleep(wait);
    const ul = document.getElementById('suggest');
    return ul.hidden ? [] : [...ul.querySelectorAll('[data-sug] b')].map((b) => b.textContent);
  };
  window.__clicks = 0; window.__countClicks = () => document.getElementById('excelInput').addEventListener('click', (e) => { window.__clicks++; e.preventDefault(); });
`;
const chrome = findChrome();
const skip = chrome ? false : 'Chrome introuvable (variable CHROME_BIN)';
const CONFIG = normalizeConfig(null);
const b64 = (bytes) => Buffer.from(bytes).toString('base64');

const TITLES = [['Inventaire de ma cave'], [], ['Mise à jour : janvier 2025'], [], ['Les vins sont classés par région'], [], []];
const HEADER = ['Domaine', 'Parcellaire', 'Appellation', 'Région', 'Millésime', 'Couleur', 'Classement', 'Quantité', 'Prix', 'À boire jusqu\'en'];
const OWNER_SHEETS = [
  { name: 'Cave', rows: [...TITLES, HEADER,
    ['Château Margaux', '', 'Margaux', 'Bordeaux', 2015, 'Rouge', 'Premier grand cru classé', 3, 450, 2045],
    ['Domaine Leflaive', 'Les Pucelles', 'Puligny-Montrachet', 'Bourgogne', 2018, 'Blanc', 'Premier cru', 2, 180, 2030],
    ['Château Lynch-Bages', '', 'Pauillac', 'Bordeaux', 2016, 'Rouge', 'Cinquième grand cru classé', 6, 95, 2040],
    [],
    ['Total', '', '', '', '', '', '', 11, '', '']] },
  { name: 'Cave (suite)', rows: [...TITLES, HEADER,
    ['Château d\'Yquem', '', 'Sauternes', 'Bordeaux', 2009, 'Liquoreux', 'Premier cru supérieur', 1, 300, 2060],
    ['Domaine de la Janasse', 'Vieilles Vignes', 'Châteauneuf-du-Pape', 'Vallée du Rhône', 2017, 'Rouge', '', 2, 55, 2032]] },
  { name: 'Achats 2024', rows: [...TITLES, HEADER,
    ['Château Margaux', '', 'Margaux', 'Bordeaux', 2015, 'Rouge', 'Premier grand cru classé', 1, 460, 2045],
    ['Château Latour', '', 'Pauillac', 'Bordeaux', 2010, 'Rouge', 'Premier grand cru classé', 6, 600, 2050]] },
  { name: 'Factures', rows: [['Facture', 'Date', 'Fournisseur', 'Montant'], ['F-001', '12/03/2024', 'Cave Dupont', 1250]] },
];
const OWNER = b64(makeXlsx(OWNER_SHEETS, { deflate: true }));
const IMPORTED_FICHE = setNameField(addCustomField(addCustomField(renameField(DEFAULT_FICHE, 'nom', 'Domaine'), 'Parcellaire'), 'Classement'), 'x1', true);
const OWNER_WINES = ['Château d\'Yquem', 'Château Lynch-Bages', 'Château Margaux', 'Domaine de la Janasse', 'Domaine Leflaive'];
const OWNER_HEADLINE = 'J\'ai trouvé 5 vins · 14 bouteilles dans 2 feuilles.';
const OWNER_SUMMARY = '5 vins trouvés dans 2 feuilles. 2 lignes ignorées, sans nom de vin (lignes vides, titres, frais, totaux).';

const entry = (fields) => {
  const e = { nom: '', couleur: '', millesime: '', apogee: '', appellation: '', region: '', cepage: '', prix: '', note: '', commentaire: '', champs: {}, quantite: '', source: 'excel', importId: 'excel-1', ajout: 1, ...fields };
  return { ...e, id: catalogueId(e) };
};
const FIRST = ['Clos', 'Domaine', 'Château', 'Mas', 'Maison'], SECOND = ['Bel', 'Haut', 'Grand', 'Petit', 'Vieux', 'Saint', 'Beau', 'Mont'];
const bigCatalogue = (n) => Array.from({ length: n }, (_, i) => entry({ nom: `${FIRST[i % 5]} ${SECOND[Math.floor(i / 5) % 8]}-Air ${i}`, millesime: String(1990 + (i % 30)), appellation: ['Margaux', 'Pauillac', 'Chablis', 'Pomerol'][i % 4], couleur: 'rouge', champs: { x1: `Cuvée ${i % 50}` } }));

let current = '(avant le premier test)';
describe('import Excel et catalogue (Chrome, format iPhone)', { skip }, () => {
  let web, browser, page, dir;
  const dog = setTimeout(() => { console.error(`\nDÉLAI GLOBAL DÉPASSÉ pendant : ${current}\n${page?.debug() ?? ''}`); browser?.kill(); process.exit(1); }, Number(process.env.E2E_WATCHDOG_MS) || 8 * 60 * 1000);
  dog.unref();
  before(async () => { web = await serve(); browser = await launch(chrome); page = browser.page; dir = mkdtempSync(join(tmpdir(), 'ma-cave-xlsx-')); await page.send('Page.addScriptToEvaluateOnNewDocument', { source: HELPERS }); });
  after(async () => { await browser?.close(); web?.server.close(); if (dir) rmSync(dir, { recursive: true, force: true }); });
  afterEach(() => { assert.deepEqual(page.logs.splice(0), [], 'aucune erreur dans la console de la page'); });
  beforeEach((t) => { page.logs.length = 0; current = t.name; });

  async function setup({ ls = {}, records = [], catalogue = [], bare = false, remind = false, blocked = false } = {}) {
    await page.goto(`${web.url}/vide`, { ready: false });
    await page.run(async (ls, records, catalogue, opts) => {
      localStorage.clear(); sessionStorage.clear();
      for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      if (!opts.bare) for (const k of ['cave-bienvenue', 'cave-excel-annonce', 'cave-demo', 'cave-demo-v4']) localStorage.setItem(k, '1');
      if (!opts.remind) localStorage.setItem('cave-dernier-rappel', String(Date.now()));
      const { openStore } = await import('/js/db.js'); const s = await openStore(); await s.replaceAll(records);
      const request = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      const done = (tx) => new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
      await request(indexedDB.deleteDatabase('cave-catalogue'));
      const open = indexedDB.open('cave-catalogue', opts.blocked ? 2 : 1);
      open.onupgradeneeded = () => open.result.createObjectStore('vins', { keyPath: 'id' });
      const cat = await request(open);
      const tx = cat.transaction('vins', 'readwrite'); for (const e of catalogue) tx.objectStore('vins').put(e); await done(tx); cat.close();
      const openCopies = indexedDB.open('cave-a-vin-copies', 1);
      openCopies.onupgradeneeded = () => { openCopies.result.createObjectStore('copies', { keyPath: 'id', autoIncrement: true }); openCopies.result.createObjectStore('resumes', { keyPath: 'id' }); };
      const copies = await request(openCopies);
      const ctx = copies.transaction(['copies', 'resumes'], 'readwrite'); ctx.objectStore('copies').clear(); ctx.objectStore('resumes').clear(); await done(ctx); copies.close();
    }, { 'cave-config-v5': CONFIG, ...ls }, records, catalogue, { bare, remind, blocked });
    await page.goto(`${web.url}/?debug`);
  }
  const catalogueIds = async () => (await page.run(() => window.__catalogue())).map((e) => e.id);
  const allRecords = () => page.run(async () => (await window.__cave.store.getAll()).sort((a, b) => a.id.localeCompare(b.id)));
  const importOwner = () => page.run(async (file) => {
    window.__feed('Ma cave.xlsx', file); await window.__confirm(); window.__importNow();
    const message = await window.__message();
    return { message, toast: document.getElementById('toast').textContent, undo: document.getElementById('undo').hidden ? '' : document.getElementById('undoText').textContent };
  }, OWNER);
  async function exportBackup() {
    return JSON.parse(await page.run(async () => {
      let blob = null; const make = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
      URL.createObjectURL = (b) => { blob = b; return make.call(URL, b); }; HTMLAnchorElement.prototype.click = () => {};
      try { const B = await import('./js/backup.js'); await B.exportData(); } finally { URL.createObjectURL = make; HTMLAnchorElement.prototype.click = click; }
      return blob.text();
    }));
  }
  async function restoreFile(backup, answers = ['dialogOk']) {
    const loaded = page.nextLoad();
    const texts = page.run(async (backup, answers) => {
      const dt = new DataTransfer(); dt.items.add(new File([JSON.stringify(backup)], 'sauvegarde.json', { type: 'application/json' }));
      const input = document.getElementById('importInput'); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
      window.__restoreTexts = [];
      for (const id of answers) window.__restoreTexts.push(await window.__dialog(id));
      return window.__restoreTexts;
    }, backup, answers).catch(() => null);
    await loaded; await page.ready();
    return texts;
  }

  test('fichier du type de celui du propriétaire : écran de confirmation, import dans le catalogue, puis « Annuler »', async () => {
    await setup();
    const screen = await page.run(async (file) => {
      window.__calls = 0; window.fetch = async () => { window.__calls++; throw new Error('pas de réseau'); };
      window.__feed('Ma cave.xlsx', file); await window.__confirm();
      const c = document.getElementById('excelConfirm');
      const simple = {
        title: document.getElementById('sheetTitle').textContent,
        headline: c.querySelector('.xl-sum').textContent,
        help: [...c.querySelectorAll('p.help')].map((p) => p.textContent),
        examples: [...c.querySelectorAll('.xl-preview .row')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()),
        buttons: [...c.querySelectorAll('button')].map((b) => b.textContent),
        columns: c.querySelectorAll('.xl-col').length,
      };
      const d = await window.__detail();
      const detail = {
        title: document.getElementById('sheetTitle').textContent,
        summary: d.querySelector('.xl-sum').textContent,
        sheets: [...d.querySelectorAll('[data-act="excel-sheet"]')].map((b) => [b.closest('label').querySelector('b').textContent, b.checked, b.closest('label').querySelector('small').textContent]),
        added: [...d.querySelectorAll('.xl-col.new .xl-col-t')].map((x) => `${x.querySelector('b').textContent} ${x.querySelector('span').textContent}`),
        off: [...d.querySelectorAll('.xl-col.off .xl-col-t b')].map((b) => b.textContent),
        name: d.querySelector('.xl-name').textContent,
        importButtons: d.querySelectorAll('[data-act="excel-import"]').length,
        tip: !!d.textContent.includes('Astuce'),
      };
      await window.__simple();
      return { simple, detail, calls: window.__calls };
    }, OWNER);
    assert.equal(screen.simple.title, 'Voici ce que j\'ai compris');
    assert.equal(screen.simple.headline, OWNER_HEADLINE);
    assert.deepEqual(screen.simple.examples, ['Château Margaux 2015 · Margaux · Bordeaux ×3', 'Domaine Leflaive – Les Pucelles 2018 · Puligny-Montrachet · Bourgogne ×2', 'Château Lynch-Bages 2016 · Pauillac · Bordeaux ×6']);
    assert.deepEqual(screen.simple.help, [
      'Pour chaque vin, je garde : Domaine, couleur, millésime, à boire jusqu\'en, appellation, région, prix (€), parcellaire, classement et le nombre de bouteilles.',
      'Feuilles laissées de côté (historique, achats, comparaisons…) : « Achats 2024 », « Factures ».',
    ]);
    assert.deepEqual(screen.simple.buttons, ['Importer', 'Annuler', 'Corriger ce que j\'ai compris']);
    assert.equal(screen.simple.columns, 0, 'le détail des colonnes n\'est pas sur le premier écran');
    assert.equal(screen.detail.title, 'Corriger ce que j\'ai compris');
    assert.equal(screen.detail.summary, OWNER_SUMMARY);
    assert.deepEqual(screen.detail.sheets, [['Cave', true, '3 vins'], ['Cave (suite)', true, '2 vins'], ['Achats 2024', false, '2 vins'], ['Factures', false, 'aucun vin reconnu']]);
    assert.deepEqual(screen.detail.added, ['Parcellaire → nouveau champ « Parcellaire »', 'Classement → nouveau champ « Classement »']);
    assert.deepEqual(screen.detail.off, []);
    assert.equal(screen.detail.name, 'Nom affiché : Domaine – Parcellaire');
    assert.equal(screen.detail.importButtons, 0);
    assert.ok(screen.detail.tip, 'sans clé, l\'astuce de la lecture automatique est affichée');
    assert.equal(screen.calls, 0, 'sans clé, rien n\'est envoyé à Google');
    assert.equal(await page.run(() => window.__fiche()), null, 'rien n\'est écrit avant « Importer »');

    const done = await page.run(async () => {
      window.__importNow(); const message = await window.__message();
      return { message, toast: document.getElementById('toast').textContent, undo: document.getElementById('undoText').textContent, undoShown: !document.getElementById('undo').hidden, help: document.getElementById('excelMessage').textContent };
    });
    assert.equal(done.message, '5 vins ajoutés à votre catalogue.');
    assert.equal(done.toast, '5 vins ajoutés à votre catalogue.');
    assert.equal(done.undo, 'Import : 5 vins'); assert.ok(done.undoShown);
    assert.match(done.help, /« Ma fiche »/);
    assert.deepEqual(await page.run(() => window.__fiche()), IMPORTED_FICHE);
    const stored = await page.run(() => window.__catalogue());
    assert.deepEqual(stored.map((e) => e.nom).sort(), [...OWNER_WINES].sort());
    const margaux = stored.find((e) => e.nom === 'Château Margaux');
    assert.deepEqual({ ...margaux, importId: '', ajout: 0 }, { id: margaux.id, nom: 'Château Margaux', couleur: 'rouge', millesime: '2015', apogee: '2045', appellation: 'Margaux', region: 'Bordeaux', cepage: '', prix: '450', note: '', commentaire: '', champs: { x2: 'Premier grand cru classé' }, quantite: '3', source: 'excel', importId: '', ajout: 0 });
    assert.deepEqual(stored.find((e) => e.nom === 'Domaine Leflaive').champs, { x1: 'Les Pucelles', x2: 'Premier cru' });
    assert.equal(stored.find((e) => e.nom === 'Château d\'Yquem').couleur, 'liquoreux');
    assert.equal(stored.find((e) => e.nom === 'Domaine de la Janasse').region, 'Vallée du Rhône');
    assert.equal(new Set(stored.map((e) => e.importId)).size, 1);
    assert.deepEqual(await allRecords(), [], 'aucune bouteille n\'est créée');

    const undone = await page.run(async () => {
      document.getElementById('undoBtn').click();
      await window.__until(async () => (await window.__catalogue()).length === 0);
      await window.__until(() => document.getElementById('toast').textContent === 'Import annulé');
      return window.__fiche();
    });
    assert.deepEqual(undone, layoutAfterUndo(DEFAULT_FICHE, IMPORTED_FICHE));
    assert.deepEqual(undone.fields, DEFAULT_FICHE.fields);
    assert.equal(await page.run(async () => (await import('./js/catalogue.js')).catalogueCount()), 0);
  });

  test('« Annuler » l\'import après un changement dans « Ma fiche » garde ce changement', async () => {
    await setup({ catalogue: [entry({ nom: 'Chablis Moreau', millesime: '2020', couleur: 'blanc' })] });
    const before = await catalogueIds();
    const done = await importOwner();
    assert.equal(done.message, '5 vins ajoutés à votre catalogue.');
    const edited = renameField(IMPORTED_FICHE, 'x2', 'Rang');
    const after = await page.run(async (edited) => {
      const F = await import('./js/fiche.js'); F.saveFiche(edited);
      document.getElementById('undoBtn').click();
      await window.__until(async () => (await window.__catalogue()).length === 1);
      return window.__fiche();
    }, edited);
    assert.deepEqual(after, edited);
    assert.deepEqual(await catalogueIds(), before, 'seuls les vins de cet import sont retirés');
  });

  test('le même fichier importé deux fois : « déjà dans votre catalogue », rien ne change', async () => {
    await setup();
    await importOwner();
    const ids = await catalogueIds(), fiche = await page.run(() => window.__fiche());
    const second = await page.run(async (file) => {
      document.querySelector('#excelMessage [data-act="excel-cancel"]').click();
      window.__feed('Ma cave.xlsx', file); await window.__confirm();
      const c = document.getElementById('excelConfirm');
      const headline = c.querySelector('.xl-sum').textContent, have = c.querySelector('p.help:last-of-type').textContent;
      const buttons = [...c.querySelectorAll('[data-act="excel-import"]')].map((b) => b.textContent);
      const summary = (await window.__detail()).querySelector('.xl-sum').textContent;
      await window.__simple();
      window.__importNow('add'); return { headline, have, buttons, summary, message: await window.__message() };
    }, OWNER);
    assert.equal(second.headline, OWNER_HEADLINE);
    assert.equal(second.have, 'Vous avez déjà 5 vins dans votre inventaire.');
    assert.deepEqual(second.buttons, ['Remplacer mon inventaire par ce fichier', 'Ajouter seulement les nouveaux vins']);
    assert.equal(second.summary, `${OWNER_SUMMARY} Ils sont tous déjà dans votre catalogue.`);
    assert.equal(second.message, 'Ces vins sont déjà dans votre catalogue.');
    assert.deepEqual(await catalogueIds(), ids);
    assert.deepEqual(await page.run(() => window.__fiche()), fiche);
  });

  test('« Remplacer mon inventaire par ce fichier » : demande, remplace vins et nombres, nettoie l\'ancien import ; « Annuler » remet tout', async () => {
    const old = [
      entry({ nom: 'Château Margaux', millesime: '2015', couleur: 'rouge', quantite: '9', champs: { x9: 'Angel Wine' }, extras: [{ label: 'Achats 2026 · Facture', valeur: 'F1' }] }),
      entry({ nom: 'Domaine Jamet', millesime: '2013', couleur: 'rouge', quantite: '0' }),
    ];
    await setup({ catalogue: old });
    const before = await page.run(() => window.__catalogue());
    const refused = await page.run(async (file) => {
      window.__feed('Ma cave.xlsx', file); await window.__confirm();
      window.__importNow('replace');
      const text = await window.__dialog('dialogCancel');
      return { text, still: !!document.getElementById('excelConfirm') };
    }, OWNER);
    assert.deepEqual(refused, { text: 'Remplacer les 2 vins de votre inventaire par les 5 vins du fichier ? Les nombres de bouteilles seront ceux du fichier. Les bouteilles rangées dans la cave ne sont pas touchées.', still: true });
    assert.deepEqual(await page.run(() => window.__catalogue()), before, 'rien ne change tant que l\'on n\'a pas dit oui');
    const done = await page.run(async () => {
      window.__importNow('replace'); await window.__dialog('dialogOk');
      return { message: await window.__message(), undo: document.getElementById('undoText').textContent };
    });
    assert.deepEqual(done, { message: 'Votre inventaire est remplacé par votre fichier : 5 vins · 14 bouteilles.', undo: 'Inventaire remplacé' });
    const now = await page.run(() => window.__catalogue());
    assert.deepEqual(now.map((e) => e.nom).sort(), [...OWNER_WINES].sort());
    assert.equal(now.find((e) => e.nom === 'Château Margaux').quantite, '3');
    assert.ok(now.every((e) => !('extras' in e)), 'plus d\'informations de comptabilité');
    assert.deepEqual(await page.run(() => window.__fiche()), IMPORTED_FICHE);
    const undone = await page.run(async () => {
      document.getElementById('undoBtn').click();
      await window.__until(() => document.getElementById('toast').textContent === 'Inventaire remis comme avant');
      return { cat: await window.__catalogue(), fiche: window.__fiche() };
    });
    assert.deepEqual(undone.cat, before);
    assert.deepEqual(undone.fiche.fields, DEFAULT_FICHE.fields);

    const csv = Buffer.from('Domaine;Millésime;Appellation\r\nChâteau Fombrauge;2016;Saint-Émilion\r\n', 'utf8');
    const noCount = await page.run(async (data) => {
      document.querySelector('#excelMessage [data-act="excel-cancel"]')?.click();
      window.__feed('liste.csv', data, 'text/csv'); await window.__confirm();
      window.__importNow('replace');
      return window.__dialog('dialogCancel');
    }, b64(csv));
    assert.equal(noCount, 'Remplacer les 2 vins de votre inventaire par le vin du fichier ? Ce fichier n\'indique aucun nombre de bouteilles : ceux de votre inventaire seront effacés. Les bouteilles rangées dans la cave ne sont pas touchées.');
    assert.deepEqual(await page.run(() => window.__catalogue()), before);
  });

  test('suggestions dans la fiche après l\'import : remplir, ne pas écraser, millésime différent, aucun résultat', async () => {
    await setup();
    await importOwner();
    const seen = await page.run(async () => {
      document.querySelector('#excelMessage [data-act="excel-cancel"]').click();
      const f = await window.__openNew();
      f.elements.region.value = 'Médoc';
      const list = await window.__typeNom('chat marg');
      const label = document.querySelector('#form label').textContent;
      document.querySelector('#suggest [data-sug="0"]').click();
      const values = Object.fromEntries([...f.elements].filter((e) => e.name && e.type !== 'submit').map((e) => [e.name, e.value]));
      const chip = document.querySelector('#chips .chip.on')?.dataset.couleur;
      const hidden = document.getElementById('suggest').hidden;
      f.requestSubmit();
      const rec = await window.__until(async () => (await window.__cave.store.getAll()).find((b) => b.id === 'ID:0:0'));
      return { list, label, values, chip, hidden, rec };
    });
    assert.deepEqual(seen.list, ['Château Margaux']);
    assert.match(seen.label, /^Domaine/);
    assert.equal(seen.hidden, true);
    assert.equal(seen.chip, 'rouge');
    assert.deepEqual(seen.values, { nom: 'Château Margaux', quantite: '1', millesime: '2015', apogee: '2045', appellation: 'Margaux', region: 'Médoc', cepage: '', prix: '450', note: '', commentaire: '', champ_x1: '', champ_x2: 'Premier grand cru classé' });
    assert.deepEqual({ ...seen.rec, ajout: 0 }, { id: 'ID:0:0', nom: 'Château Margaux', couleur: 'rouge', quantite: 1, millesime: '2015', apogee: '2045', appellation: 'Margaux', region: 'Médoc', cepage: '', prix: '450', note: '', commentaire: '', photo: null, champs: { x2: 'Premier grand cru classé' }, ajout: 0 });

    const other = await page.run(async () => {
      window.__cave.selectSlot('ID', 1, 0); await window.__until(() => document.querySelector('#sheetBody [data-act="add"]'));
      document.querySelector('#sheetBody [data-act="add"]').click(); const f = await window.__until(() => document.getElementById('form'));
      f.elements.millesime.value = '2019';
      const none = await window.__typeNom('zzzz introuvable');
      const list = await window.__typeNom('leflaive');
      document.querySelector('#suggest [data-sug="0"]').click();
      return { none, list, nom: f.elements.nom.value, x1: f.elements.champ_x1.value, millesime: f.elements.millesime.value, apogee: f.elements.apogee.value, prix: f.elements.prix.value, appellation: f.elements.appellation.value };
    });
    assert.deepEqual(other.none, []);
    assert.deepEqual(other.list, ['Domaine Leflaive – Les Pucelles']);
    const { none, list, ...filled } = other;
    assert.deepEqual(filled, { nom: 'Domaine Leflaive', x1: 'Les Pucelles', millesime: '2019', apogee: '', prix: '', appellation: 'Puligny-Montrachet' });
  });

  test('suggestions : aucune liste en modifiant une bouteille, et un nom piégé s\'affiche comme du texte', async () => {
    const trap = '<img src=x onerror="window.__xss=1">Château Piège';
    await setup({ catalogue: [entry({ nom: trap, millesime: '2010', couleur: 'rouge' }), entry({ nom: 'Château Margaux', millesime: '2015', couleur: 'rouge' })], records: [{ id: 'ID:0:0', nom: 'Chablis', couleur: 'blanc', quantite: 1, ajout: 1 }] });
    const seen = await page.run(async () => {
      window.__cave.selectSlot('ID', 0, 0); await window.__until(() => document.querySelector('#sheetBody [data-act="edit"]'));
      document.querySelector('#sheetBody [data-act="edit"]').click(); await window.__until(() => document.getElementById('form'));
      const editing = await window.__typeNom('chat marg');
      document.querySelector('#sheetBody [data-act="cancel"]').click();
      window.__cave.selectSlot('ID', 1, 0); await window.__until(() => document.querySelector('#sheetBody [data-act="add"]'));
      document.querySelector('#sheetBody [data-act="add"]').click(); await window.__until(() => document.getElementById('form'));
      const list = await window.__typeNom('chat pie');
      return { editing, list, imgs: document.querySelectorAll('#suggest img').length, xss: window.__xss };
    });
    assert.deepEqual(seen.editing, []);
    assert.deepEqual(seen.list, ['<img src=x onerror="window.__xss=1">Château Piège']);
    assert.equal(seen.imgs, 0); assert.equal(seen.xss, undefined);
  });

  test('lecture de la structure par l\'IA (réponse simulée) : plan suivi, échantillon limité', async () => {
    const big = { name: `Notes très longues ${'n'.repeat(60)}`, rows: Array.from({ length: 40 }, (_, r) => Array.from({ length: 35 }, (_, c) => `L${r}C${c}-${'y'.repeat(50)}`)) };
    const file = b64(makeXlsx([...OWNER_SHEETS, big], { deflate: true }));
    const sheetPlan = (index) => ({ index, use: true, headerRow: 7, columns: [[0, 'nom'], [1, 'custom'], [2, 'appellation'], [3, 'region'], [4, 'millesime'], [5, 'couleur'], [6, ''], [7, ''], [8, 'prix'], [9, 'apogee']].map(([i, role]) => ({ index: i, role })), nameColumns: [1] });
    const answer = { sheets: [sheetPlan(0), sheetPlan(1), { index: 2, use: false, headerRow: 0, columns: [], nameColumns: [] }, { index: 3, use: false, headerRow: 0, columns: [], nameColumns: [] }, { index: 4, use: false, headerRow: 0, columns: [], nameColumns: [] }] };
    await setup({ ls: { 'cave-gemini-key': `AIza${'T'.repeat(35)}` } });
    const seen = await page.run(async (file, answer) => {
      window.__bodies = [];
      window.fetch = async (url, opts) => { window.__bodies.push({ url, body: opts.body, consent: document.querySelector('#excelBusy .help')?.textContent }); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } }); };
      window.__feed('Ma cave.xlsx', file);
      const note = (await window.__confirm()).querySelector('.xl-note')?.textContent ?? '';
      const c = await window.__detail();
      const seen = { consent: window.__bodies[0]?.consent, note, added: [...c.querySelectorAll('.xl-col.new .xl-col-t b')].map((b) => b.textContent), off: [...c.querySelectorAll('.xl-col.off .xl-col-t b')].map((b) => b.textContent), stock: [...c.querySelectorAll('.xl-col.stock .xl-col-t b')].map((b) => b.textContent), tip: c.textContent.includes('Astuce'), bodies: window.__bodies };
      await window.__simple();
      return seen;
    }, file, answer);
    assert.equal(seen.consent, 'Pour comprendre votre fichier, les noms des feuilles, les noms de colonnes et quelques lignes sont envoyés à Google.');
    assert.equal(seen.note, '');
    assert.deepEqual(seen.added, ['Parcellaire']);
    assert.deepEqual(seen.off.sort(), ['Classement']);
    assert.deepEqual(seen.stock, ['Quantité'], 'la colonne du nombre de bouteilles est reprise des règles quand l\'IA ne la donne pas');
    assert.equal(seen.tip, false);
    assert.equal(seen.bodies.length, 1);
    assert.match(seen.bodies[0].url, /^https:\/\/generativelanguage\.googleapis\.com\//);
    const sample = JSON.parse(JSON.parse(seen.bodies[0].body).contents[0].parts[1].text);
    assert.equal(sample.length, 5);
    for (const s of sample) {
      assert.ok(s.name.length <= 40, s.name);
      assert.ok(s.rows.length <= 12, `${s.name} : ${s.rows.length} lignes`);
      for (const row of s.rows) { assert.ok(row.length <= 30); for (const cell of row) assert.ok(cell.length <= 40, cell); }
    }
    assert.equal(sample[4].rows.length, 12); assert.equal(sample[4].rows[0].length, 30);
    assert.ok(!seen.bodies[0].body.includes('L12C0-'), 'aucune ligne au-delà de la douzième n\'est envoyée');
    const done = await page.run(async () => { window.__importNow(); return window.__message(); });
    assert.equal(done, '5 vins ajoutés à votre catalogue.');
    assert.deepEqual((await page.run(() => window.__fiche())).fields.filter((f) => /^x/.test(f.key)).map((f) => f.label), ['Parcellaire']);
  });

  test('IA : une réponse inexploitable donne la règle intégrée avec une ligne d\'explication ; « Sans l\'IA » n\'attend pas', async () => {
    await setup({ ls: { 'cave-gemini-key': `AIza${'T'.repeat(35)}` } });
    const junk = await page.run(async (file) => {
      window.__calls = 0;
      window.fetch = async () => { window.__calls++; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Voici votre fichier : bonne dégustation !' }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } }); };
      window.__feed('Ma cave.xlsx', file); const note = (await window.__confirm()).querySelector('.xl-note')?.textContent;
      const c = await window.__detail();
      const seen = { note, added: [...c.querySelectorAll('.xl-col.new .xl-col-t b')].map((b) => b.textContent), calls: window.__calls };
      await window.__simple();
      return seen;
    }, OWNER);
    assert.equal(junk.note, 'Je n\'ai pas pu lire la structure de votre fichier avec l\'IA : j\'utilise mes propres règles.');
    assert.deepEqual(junk.added, ['Parcellaire', 'Classement']);
    assert.equal(junk.calls, 1);

    const skipped = await page.run(async (file) => {
      document.querySelector('#excelConfirm [data-act="excel-cancel"]').click();
      window.fetch = (url, opts) => new Promise((res, rej) => opts.signal.addEventListener('abort', () => rej(new DOMException('arrêt', 'AbortError'))));
      window.__feed('Ma cave.xlsx', file);
      (await window.__until(() => document.querySelector('#excelBusy [data-act="excel-noai"]'))).click();
      const c = await window.__confirm();
      return { note: c.querySelector('.xl-note')?.textContent ?? '', summary: c.querySelector('.xl-sum').textContent };
    }, OWNER);
    assert.deepEqual(skipped, { note: '', summary: OWNER_HEADLINE });
  });

  test('fichiers impossibles à lire : un message en français pour chacun, le catalogue n\'est pas touché ; un CSV « ; » en windows-1252 s\'importe', async () => {
    const kept = entry({ nom: 'Chablis Moreau', millesime: '2020', couleur: 'blanc' });
    await setup({ catalogue: [kept] });
    const bomb = makeXlsx(OWNER_SHEETS, { deflate: true, declaredSizes: { 'xl/worksheets/sheet1.xml': 10 } });
    const random = Buffer.alloc(4096); for (let i = 0; i < random.length; i++) random[i] = (i * 7919 + 13) % 251;
    const cases = [
      ['ancien.xls', b64(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0])), 'old'],
      ['au-hasard.xlsx', b64(random), 'format'],
      ['vide.xlsx', b64(makeXlsx([{ name: 'Feuil1', rows: [] }])), 'empty'],
      ['bombe.xlsx', b64(bomb), 'format'],
    ];
    for (const [name, data, kind] of cases) {
      const message = await page.run(async (name, data) => {
        window.__feed(name, data); const m = await window.__message();
        document.querySelector('#excelMessage [data-act="excel-cancel"]').click(); await window.__until(() => !document.getElementById('excelMessage'));
        return m;
      }, name, data);
      assert.equal(message, importErrorMessage(kind), name);
      assert.deepEqual(await catalogueIds(), [kept.id], name);
    }
    const huge = await page.run(async () => {
      window.__feedFile(new File([new Uint8Array(15 * 1024 * 1024 + 1)], 'enorme.xlsx')); const m = await window.__message();
      document.querySelector('#excelMessage [data-act="excel-cancel"]').click(); return m;
    });
    assert.equal(huge, importErrorMessage('size'));
    assert.deepEqual(await catalogueIds(), [kept.id]);

    const csv = Buffer.from('Domaine;Millésime;Appellation;Couleur\r\nChâteau Fombrauge;2016;Saint-Émilion;Rouge\r\nDomaine Huët;2019;Vouvray;Blanc\r\n', 'latin1');
    const done = await page.run(async (data) => {
      window.__feed('cave.csv', data, 'text/csv'); const c = await window.__confirm();
      const preview = [...c.querySelectorAll('.xl-preview .n')].map((n) => n.textContent);
      window.__importNow('add'); return { preview, message: await window.__message() };
    }, b64(csv));
    assert.deepEqual(done.preview, ['Château Fombrauge', 'Domaine Huët']);
    assert.equal(done.message, '2 vins ajoutés à votre catalogue.');
    const stored = await page.run(() => window.__catalogue());
    assert.deepEqual(stored.map((e) => `${e.nom}|${e.appellation}|${e.couleur}`).sort(), ['Chablis Moreau||blanc', 'Château Fombrauge|Saint-Émilion|rouge', 'Domaine Huët|Vouvray|blanc']);
  });

  test('sauvegarde : le catalogue et la disposition reviennent ; sans « catalogue » ou avec un « catalogue » illisible, le catalogue reste', async () => {
    const wines = [entry({ nom: 'Château Margaux', millesime: '2015', couleur: 'rouge', champs: { x1: 'Grand vin' } }), entry({ nom: 'Domaine Leflaive', millesime: '2018', couleur: 'blanc' })];
    const layout = addCustomField(DEFAULT_FICHE, 'Classement');
    await setup({ ls: { 'cave-fiche': layout }, catalogue: wines, records: [{ id: 'ID:0:0', nom: 'Chablis', couleur: 'blanc', quantite: 1, ajout: 1 }] });
    const backup = await exportBackup();
    assert.deepEqual([...backup.catalogue].sort((a, b) => a.id.localeCompare(b.id)), [...wines].sort((a, b) => a.id.localeCompare(b.id)));
    assert.deepEqual(backup.fiche, layout);

    await setup();
    const texts = await restoreFile(backup);
    assert.match(texts[0], /Votre catalogue de vins \(vide\) sera remplacé par celui de cette sauvegarde \(2 vins\)\./);
    assert.deepEqual(await page.run(() => window.__catalogue()), [...wines].sort((a, b) => a.id.localeCompare(b.id)));
    assert.deepEqual(await page.run(() => window.__fiche()), layout);
    assert.deepEqual((await allRecords()).map((b) => b.nom), ['Chablis']);

    const { catalogue, ...old } = backup;
    const oldTexts = await restoreFile({ ...old, bouteilles: [{ id: 'ID:1:0', nom: 'Sans catalogue', couleur: 'rouge', quantite: 1, ajout: 2 }] });
    assert.doesNotMatch(oldTexts[0], /catalogue de vins/);
    assert.equal((await catalogueIds()).length, 2, 'une ancienne sauvegarde sans catalogue le laisse tel quel');
    assert.deepEqual((await allRecords()).map((b) => b.nom), ['Sans catalogue']);

    await restoreFile({ ...backup, catalogue: 'junk', bouteilles: [{ id: 'ID:2:0', nom: 'Catalogue abîmé', couleur: 'rouge', quantite: 1, ajout: 3 }] });
    assert.equal((await catalogueIds()).length, 2);
    assert.deepEqual((await allRecords()).map((b) => b.nom), ['Catalogue abîmé']);
  });

  test('restaurer une ancienne sauvegarde après un import : les suggestions remplissent toujours les bons champs', async () => {
    await setup();
    await importOwner();
    const oldFiche = addCustomField(DEFAULT_FICHE, 'Classement');
    await restoreFile({ app: 'ma-cave', version: 2, config: CONFIG, bouteilles: [], fiche: oldFiche });
    const fiche = await page.run(() => window.__fiche());
    assert.deepEqual(fiche, restoredFiche(IMPORTED_FICHE, oldFiche));
    assert.equal(fiche.next, 3, 'les clés x1 et x2 déjà données ne sont pas réutilisées');
    const stored = await page.run(() => window.__catalogue());
    assert.deepEqual(stored.find((e) => e.nom === 'Château Margaux').champs, { x1: 'Premier grand cru classé' });
    assert.deepEqual(stored.find((e) => e.nom === 'Domaine Leflaive').champs, { x1: 'Premier cru' });
    assert.equal(stored.length, 5);
    const seen = await page.run(async () => {
      const f = await window.__openNew();
      const list = await window.__typeNom('chat marg');
      document.querySelector('#suggest [data-sug="0"]').click();
      return { list, x1: f.elements.champ_x1.value, x2: !!f.elements.champ_x2 };
    });
    assert.deepEqual(seen, { list: ['Château Margaux'], x1: 'Premier grand cru classé', x2: false });
  });

  test('restauration chez quelqu\'un qui n\'a qu\'un catalogue : copie de sécurité avec le catalogue, puis « Revenir en arrière »', async () => {
    const mine = [entry({ nom: 'Château Margaux', millesime: '2015', couleur: 'rouge' }), entry({ nom: 'Domaine Leflaive', millesime: '2018', couleur: 'blanc' })];
    const theirs = [entry({ nom: 'Clos Rougeard', millesime: '2014', couleur: 'rouge' })];
    await setup({ catalogue: mine });
    const texts = await restoreFile({ app: 'ma-cave', version: 2, config: CONFIG, bouteilles: [{ id: 'ID:0:0', nom: 'Saumur', couleur: 'rouge', quantite: 1, ajout: 1 }], catalogue: theirs });
    assert.match(texts[0], /Votre catalogue de vins \(2 vins\) sera remplacé par celui de cette sauvegarde \(1 vin\)\. Une copie de l'état actuel est gardée/);
    assert.deepEqual(await catalogueIds(), theirs.map((e) => e.id));
    const copy = await page.run(async () => {
      const B = await import('./js/backup.js'); B.showCopies();
      const rows = [...document.querySelectorAll('[data-act="snap-restore"]')];
      const db = await new Promise((res) => { const r = indexedDB.open('cave-a-vin-copies'); r.onsuccess = () => res(r.result); });
      const all = await new Promise((res) => { const q = db.transaction('copies').objectStore('copies').getAll(); q.onsuccess = () => res(q.result); }); db.close();
      return { rows: rows.map((r) => r.querySelector('.n').textContent), catalogue: all.find((c) => c.raison === 'restauration')?.catalogue.map((e) => e.id).sort() };
    });
    assert.deepEqual(copy.rows, ['Avant une restauration']);
    assert.deepEqual(copy.catalogue, mine.map((e) => e.id).sort());
    const loaded = page.nextLoad();
    await page.run(() => { setTimeout(() => document.querySelector('[data-act="snap-restore"]').click(), 0); window.__answer(); });
    await loaded; await page.ready();
    assert.deepEqual(await catalogueIds(), mine.map((e) => e.id).sort());
    assert.deepEqual(await allRecords(), []);
  });

  test('restauration : si le catalogue ne peut pas être remplacé, les bouteilles sont restaurées et un message le dit', async () => {
    const mine = [entry({ nom: 'Château Margaux', millesime: '2015', couleur: 'rouge' })];
    await setup({ catalogue: mine });
    await page.run(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) { const r = put.apply(this, args); if (this.transaction.db.name === 'cave-catalogue') this.transaction.abort(); return r; };
    });
    const texts = await restoreFile({ app: 'ma-cave', version: 2, config: CONFIG, bouteilles: [{ id: 'ID:0:0', nom: 'Saumur', couleur: 'rouge', quantite: 1, ajout: 1 }], catalogue: [entry({ nom: 'Clos Rougeard', millesime: '2014', couleur: 'rouge' })] }, ['dialogOk', 'dialogOk']);
    assert.equal(texts[1], 'Vos bouteilles sont restaurées, mais pas votre catalogue de vins (stockage plein ou bloqué). L\'application va se recharger.');
    assert.deepEqual(await catalogueIds(), mine.map((e) => e.id));
    assert.deepEqual((await allRecords()).map((b) => b.nom), ['Saumur']);
    const logs = page.logs.splice(0);
    assert.equal(logs.length, 1, `l'échec simulé n'est noté qu'une fois : ${JSON.stringify(logs)}`);
  });

  test('premier lancement : le bloc Excel de la bienvenue ferme la bienvenue et ouvre le choix du fichier', async () => {
    await setup({ bare: true });
    const seen = await page.run(async () => {
      window.__countClicks();
      const block = document.querySelector('.xl-welcome');
      const text = block.textContent.replace(/\s+/g, ' ').trim();
      block.querySelector('[data-act="excel-start"]').click();
      return { text, clicks: window.__clicks, flags: ['cave-bienvenue', 'cave-excel-annonce', 'cave-excel-essai'].map((k) => localStorage.getItem(k)), closed: document.getElementById('sheet').hidden };
    });
    assert.equal(seen.text, 'Vous avez déjà une liste de vos vins dans Excel ? Importer mon Excel');
    assert.equal(seen.clicks, 1);
    assert.deepEqual(seen.flags, ['1', '1', null], '« Nouveau » reste tant qu\'aucun fichier n\'est choisi');
    assert.equal(seen.closed, true, 'la bienvenue est fermée');
    const chosen = await page.run(async (file) => { window.__feed('Ma cave.xlsx', file); await window.__confirm(); return localStorage.getItem('cave-excel-essai'); }, OWNER);
    assert.equal(chosen, '1');
  });

  test('utilisateur existant : l\'annonce une seule fois, jamais avec le rappel de sauvegarde, qui vient à l\'ouverture suivante', async () => {
    const records = [{ id: 'ID:0:0', nom: 'Chablis', couleur: 'blanc', quantite: 1, ajout: 1 }];
    await setup({ ls: { 'cave-bienvenue': '1' }, bare: true, remind: true, records });
    const first = await page.run(async () => {
      const text = await window.__dialog('dialogCancel');
      await window.__until(() => document.getElementById('toast').textContent.includes('Mes données'));
      await window.__sleep(300);
      return { text, toast: document.getElementById('toast').textContent, dialog: !document.getElementById('dialog').hidden, flag: localStorage.getItem('cave-excel-annonce'), reminder: localStorage.getItem('cave-dernier-rappel') };
    });
    assert.equal(first.text, 'Nouveau : vous pouvez importer votre liste de vins depuis Excel. Elle servira à remplir vos fiches plus vite.');
    assert.equal(first.toast, 'Vous le retrouverez dans le menu, « Mes données »');
    assert.equal(first.dialog, false, 'pas de rappel de sauvegarde à la même ouverture');
    assert.equal(first.flag, '1'); assert.equal(first.reminder, null);

    await page.goto(`${web.url}/?debug`);
    assert.match(await page.run(() => window.__dialog('dialogCancel')), /^Pensez à sauvegarder vos bouteilles/);
    await page.goto(`${web.url}/?debug`);
    assert.equal(await page.run(async () => { await window.__sleep(1200); return document.getElementById('dialog').hidden; }), true, 'ni annonce ni rappel ensuite');
  });

  test('annonce : « Importer mon Excel » ouvre « Mon catalogue », dont le bouton ouvre le choix du fichier ; pas d\'annonce avec un catalogue rempli', async () => {
    await setup({ ls: { 'cave-bienvenue': '1' }, bare: true });
    const seen = await page.run(async () => {
      window.__countClicks();
      const text = await window.__dialog('dialogOk');
      const screen = await window.__until(() => document.getElementById('catalogueScreen'));
      const first = screen.querySelector('.btns button');
      const button = { act: first.dataset.act, text: first.textContent, primary: first.classList.contains('primary') };
      const before = window.__clicks;
      first.click();
      return { text, button, before, after: window.__clicks, notice: localStorage.getItem('cave-excel-annonce'), essai: localStorage.getItem('cave-excel-essai') };
    });
    assert.match(seen.text, /^Nouveau : vous pouvez importer/);
    assert.deepEqual(seen.button, { act: 'excel-start', text: 'Importer mon fichier Excel', primary: true });
    assert.deepEqual([seen.before, seen.after], [0, 1], 'le choix du fichier ne s\'ouvre qu\'au toucher du bouton');
    assert.equal(seen.notice, '1');
    assert.equal(seen.essai, null);

    await setup({ ls: { 'cave-bienvenue': '1' }, bare: true, catalogue: [entry({ nom: 'Château Margaux', millesime: '2015', couleur: 'rouge' })] });
    assert.deepEqual(await page.run(async () => { await window.__sleep(1200); return [document.getElementById('dialog').hidden, localStorage.getItem('cave-excel-annonce')]; }), [true, null]);
  });

  test('catalogue bloqué : pas d\'annonce, et l\'import explique qu\'il est impossible', async () => {
    await setup({ ls: { 'cave-bienvenue': '1' }, bare: true, blocked: true });
    const seen = await page.run(async () => {
      await window.__sleep(1200);
      const dialog = !document.getElementById('dialog').hidden;
      const M = await import('./js/menu.js'); M.showMenu();
      document.querySelector('[data-act="excel-start"]').click();
      return { dialog, message: await window.__message(), flag: localStorage.getItem('cave-excel-annonce') };
    });
    assert.equal(seen.dialog, false);
    assert.equal(seen.flag, null);
    assert.equal(seen.message, 'Le catalogue n\'est pas disponible sur ce téléphone pour le moment (stockage bloqué). L\'import est impossible.');
    const logs = page.logs.splice(0);
    assert.ok(logs.length >= 1 && logs.every((l) => /VersionError|version/i.test(l)), logs.join(' | '));
  });

  test('menu : « Importer mon Excel » en tête de « Mes données » avec « Nouveau », un vrai toucher ouvre le choix du fichier', async () => {
    await setup();
    const menu = await page.run(async () => {
      const M = await import('./js/menu.js'); M.showMenu();
      const sec = [...document.querySelectorAll('#sheetBody .cave-sec')].find((s) => s.textContent === 'Mes données');
      const first = sec.nextElementSibling;
      return { act: first.dataset.act, text: first.querySelector('.crow-t').firstChild.textContent.trim(), tag: first.querySelector('.crow-new')?.textContent, sub: first.querySelector('small').textContent };
    });
    assert.deepEqual(menu, { act: 'excel-start', text: 'Importer mon Excel', tag: 'Nouveau', sub: 'Vos vins déjà notés dans un tableau' });
    const cancelled = await page.run(async () => {
      window.__countClicks(); document.querySelector('#sheetBody [data-act="excel-start"]').click();
      const M = await import('./js/menu.js'); M.showMenu();
      return { clicks: window.__clicks, tag: !!document.querySelector('[data-act="excel-start"] .crow-new') };
    });
    assert.deepEqual(cancelled, { clicks: 1, tag: true }, 'un choix de fichier abandonné garde « Nouveau »');
    await page.goto(`${web.url}/?debug`);
    await page.run(async () => { const M = await import('./js/menu.js'); M.showMenu(); });

    const path = join(dir, 'Ma cave.xlsx'); writeFileSync(path, Buffer.from(OWNER, 'base64'));
    await page.send('Page.bringToFront');
    await page.send('Page.setInterceptFileChooserDialog', { enabled: true });
    const original = page.onMessage;
    let timer;
    try {
      const opened = new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('le choix du fichier ne s\'est pas ouvert en 10 s après le toucher')), 10000);
        page.onMessage = function (data) { const m = JSON.parse(data); if (m.method === 'Page.fileChooserOpened') resolve(m.params); return original.call(this, data); };
      });
      const box = await page.run(async () => {
        await window.__until(async () => (await import('./js/catalogue.js')).catalogueLoaded());
        const b = document.querySelector('#sheetBody [data-act="excel-start"]'); b.scrollIntoView({ block: 'center', behavior: 'instant' });
        let last = '';
        const r = await window.__until(async () => { await window.__sleep(50); const x = b.getBoundingClientRect(), s = `${x.left},${x.top}`; const same = s === last; last = s; return same && document.getAnimations().length === 0 && document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2)?.closest('button') === b && x; });
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      await page.click(box.x, box.y);
      const chooser = await opened;
      await page.send('DOM.setFileInputFiles', { files: [path], backendNodeId: chooser.backendNodeId });
    } finally { clearTimeout(timer); page.onMessage = original; await page.send('Page.setInterceptFileChooserDialog', { enabled: false }); }
    const seen = await page.run(async () => {
      const c = await window.__confirm(); const summary = c.querySelector('.xl-sum').textContent;
      document.querySelector('#excelConfirm [data-act="excel-cancel"]').click();
      const M = await import('./js/menu.js'); M.showMenu();
      return { summary, tag: !!document.querySelector('[data-act="excel-start"] .crow-new'), essai: localStorage.getItem('cave-excel-essai') };
    });
    assert.deepEqual(seen, { summary: OWNER_HEADLINE, tag: false, essai: '1' });
  });

  test('« Mon catalogue » : « Vider le catalogue » demande, vide, et « Annuler » le remet', async () => {
    const wines = [entry({ nom: 'Château Margaux', millesime: '2015', couleur: 'rouge' }), entry({ nom: 'Domaine Leflaive', millesime: '2018', couleur: 'blanc' })];
    await setup({ catalogue: wines });
    const ids = wines.map((e) => e.id).sort();
    const screen = await page.run(async () => {
      const M = await import('./js/menu.js'); M.showMenu();
      const tag = !!document.querySelector('[data-act="excel-start"] .crow-new');
      M.showSettings();
      const row = document.querySelector('[data-act="catalogue"]'); const sub = row.querySelector('small').textContent; row.click();
      await window.__until(() => document.getElementById('catalogueScreen'));
      const sum = document.querySelector('#catalogueScreen .cave-sum').textContent;
      document.querySelector('[data-act="excel-clear"]').click();
      const refused = await window.__dialog('dialogCancel');
      return { tag, sub, sum, refused };
    });
    assert.deepEqual(screen, { tag: false, sub: '2 vins', sum: '2 vins dans le catalogue', refused: 'Retirer les 2 vins du catalogue ? Vos bouteilles et vos fiches ne sont pas touchées.' });
    assert.deepEqual(await catalogueIds(), ids);
    const emptied = await page.run(async () => {
      document.querySelector('[data-act="excel-clear"]').click(); await window.__dialog('dialogOk');
      await window.__until(async () => (await window.__catalogue()).length === 0);
      await window.__until(() => document.querySelector('#catalogueScreen .cave-sum').textContent === 'Le catalogue est vide');
      return { undo: document.getElementById('undoText').textContent, clear: !!document.querySelector('[data-act="excel-clear"]') };
    });
    assert.deepEqual(emptied, { undo: 'Catalogue vidé', clear: false });
    const back = await page.run(async () => {
      document.getElementById('undoBtn').click();
      await window.__until(() => document.getElementById('toast').textContent === 'Catalogue remis');
      return document.querySelector('#catalogueScreen .cave-sum').textContent;
    });
    assert.equal(back, '2 vins dans le catalogue');
    assert.deepEqual(await catalogueIds(), ids);
  });

  test('catalogue plein (5000 vins) : import refusé, la fiche ne change pas', async () => {
    await setup({ catalogue: bigCatalogue(5000) });
    const done = await importOwner();
    assert.equal(done.message, importResultMessage(5, 0).text);
    assert.equal(done.undo, '');
    assert.deepEqual(await page.run(async () => (await import('./js/fiche.js')).getFiche()), DEFAULT_FICHE);
    assert.equal((await catalogueIds()).length, 5000);
  });

  test('un fichier de plus de 5000 vins : 5000 ajoutés et le nombre de vins laissés de côté', async () => {
    const rows = [['Domaine', 'Millésime', 'Appellation'], ...Array.from({ length: 5003 }, (_, i) => [`Domaine numéro ${i}`, 2000 + (i % 20), 'Bordeaux'])];
    const file = b64(makeXlsx([{ name: 'Vins', rows }], { deflate: true }));
    await setup();
    const message = await page.run(async (file) => { window.__feed('gros.xlsx', file); await window.__confirm(); window.__importNow(); return window.__message(); }, file);
    assert.equal(message, importResultMessage(5003, 5000).text);
    assert.equal(message, '5000 vins ajoutés à votre catalogue. 3 n\'ont pas pu être ajoutés : le catalogue est plein (5000 vins au plus).');
    assert.equal((await catalogueIds()).length, 5000);
  });

  test('rapidité : avec 5000 vins au catalogue, chaque lettre tapée se cherche en moins de 100 ms', async () => {
    await setup({ catalogue: [...bigCatalogue(4999), entry({ nom: 'Château Margaux', millesime: '2015', couleur: 'rouge', appellation: 'Margaux' })] });
    const seen = await page.run(async () => {
      const C = await import('./js/catalogue.js'), L = await import('./js/lib.js'), F = await import('./js/fiche.js');
      await window.__until(() => C.catalogueCount() === 5000);
      const text = 'chateau marg', fiche = F.getFiche(), copy = C.getCatalogue().map((e) => ({ ...e }));
      let t = performance.now(); L.suggestionList([], copy, 'ch', fiche); const cold = performance.now() - t;
      await window.__sleep(300);
      const times = [];
      for (let n = 2; n <= text.length; n++) {
        t = performance.now(); C.findInCatalogue(text.slice(0, n), 6); L.suggestionList([], C.getCatalogue(), text.slice(0, n), fiche); times.push(performance.now() - t);
      }
      await window.__openNew();
      const list = await window.__typeNom('chat marg');
      return { cold, times, list };
    });
    console.log(`recherche dans 5000 vins : première ${seen.cold.toFixed(1)} ms, puis au plus ${Math.max(...seen.times).toFixed(1)} ms par lettre`);
    assert.ok(seen.cold < 100, `première recherche : ${seen.cold} ms`);
    assert.ok(Math.max(...seen.times) < 100, seen.times.join(', '));
    assert.equal(seen.list[0], 'Château Margaux');
  });
  test('« Mon inventaire » : les vins plus en stock s\'affichent 40 par 40', async () => {
    await setup({ catalogue: [entry({ nom: 'Château Margaux', millesime: '2015', couleur: 'rouge', quantite: '6' }), ...Array.from({ length: 45 }, (_, i) => entry({ nom: `Domaine épuisé ${i}`, millesime: '2010', couleur: 'blanc', quantite: '0' }))] });
    const seen = await page.run(async () => {
      const I = await import('./js/inventaire.js'); I.showStock();
      const rows = () => document.querySelectorAll('#stockList .row').length;
      document.querySelector('[data-act="stock-out"]').click();
      const first = { rows: rows(), more: document.querySelector('[data-act="stock-out-more"]')?.textContent };
      document.querySelector('[data-act="stock-out-more"]').click();
      return { first, all: rows(), more: !!document.querySelector('[data-act="stock-out-more"]') };
    });
    assert.deepEqual(seen, { first: { rows: 41, more: 'Voir la suite (5 vins de plus)' }, all: 46, more: false });
  });

  test('« Mon inventaire » : par domaine, vins épuisés repliés, recherche, fiche sans comptabilité, nombre de bouteilles modifiable et gardé', async () => {
    await setup({ catalogue: [
      entry({ nom: 'Château Margaux', millesime: '2015', couleur: 'rouge', appellation: 'Margaux', quantite: '6', extras: [{ label: 'Stock 31/12/2025', valeur: '8' }, { label: 'Achats 2026', valeur: '0' }] }),
      entry({ nom: 'Château Margaux', millesime: '2010', couleur: 'rouge', appellation: 'Margaux', quantite: '4' }),
      entry({ nom: 'Domaine Leflaive', millesime: '2020', couleur: 'blanc', region: 'Bourgogne', quantite: '' }),
      entry({ nom: 'Château Latour', millesime: '2010', couleur: 'rouge', appellation: 'Pauillac', quantite: '0' }),
    ] });
    const seen = await page.run(async () => {
      const I = await import('./js/inventaire.js'); I.showStock();
      const clean = (el) => el.innerText.replace(/\s+/g, ' ').trim();
      const view = () => ({ heads: [...document.querySelectorAll('#stockList .stock-head')].map(clean), rows: [...document.querySelectorAll('#stockList .row')].map(clean), dots: [...document.querySelectorAll('#stockList .row .dot')].map((d) => d.style.background) });
      const first = { sum: document.getElementById('stockSum').textContent, ...view(), outBtn: clean(document.querySelector('[data-act="stock-out"]')) };
      document.querySelector('[data-act="stock-out"]').click();
      const opened = view();
      const search = document.getElementById('stockSearch'); search.value = 'latour'; search.dispatchEvent(new Event('input', { bubbles: true }));
      const found = view();
      search.value = ''; search.dispatchEvent(new Event('input', { bubbles: true }));
      [...document.querySelectorAll('#stockList .row')].find((r) => r.textContent.includes('2015')).click();
      const detail = document.getElementById('stockDetail').textContent.replace(/\s+/g, ' ');
      document.querySelector('[data-act="stock-plus"]').click();
      await window.__until(() => document.querySelector('.stock-n b').textContent === '7');
      document.querySelector('[data-act="stock-minus"]').click();
      await window.__until(() => document.querySelector('.stock-n b').textContent === '6');
      document.querySelector('[data-act="stock-minus"]').click();
      await window.__until(() => document.querySelector('.stock-n b').textContent === '5');
      document.querySelector('[data-act="stock-back"]').click();
      const back = view();
      return { first, opened, found, detail, back, stored: (await window.__catalogue()).map((e) => [e.nom, e.millesime, e.quantite]) };
    });
    assert.equal(seen.first.sum, '3 vins · 10 bouteilles · nombre inconnu pour 1 vin · 1 vin plus en stock');
    assert.deepEqual(seen.first.heads, ['Château Margaux 2 vins · 10 bouteilles', 'Domaine Leflaive 1 vin']);
    assert.deepEqual(seen.first.rows, ['Margaux 2010 ×4', 'Margaux 2015 ×6', 'Domaine Leflaive 2020 ?']);
    assert.equal(seen.first.dots.length, 3);
    assert.ok(seen.first.dots.every(Boolean), 'chaque vin a sa pastille de couleur');
    assert.equal(seen.first.outBtn, 'Plus en stock (1)');
    assert.deepEqual(seen.opened.heads, ['Château Margaux 2 vins · 10 bouteilles', 'Domaine Leflaive 1 vin', 'Château Latour 1 vin']);
    assert.equal(seen.opened.rows.at(-1), 'Pauillac 2010 ×0');
    assert.deepEqual(seen.found.rows, ['Pauillac 2010 ×0'], 'la recherche trouve aussi les vins plus en stock');
    assert.doesNotMatch(seen.detail, /Stock 31\/12\/2025|Autres informations/);
    assert.match(seen.detail, /Millésime\s*2015/);
    assert.ok(seen.back.heads.includes('Château Latour 1 vin'), 'retour à la liste : « Plus en stock » reste ouvert');
    assert.ok(seen.stored.some(([nom, an, q]) => nom === 'Château Margaux' && an === '2015' && q === '5'), JSON.stringify(seen.stored));
  });
});
