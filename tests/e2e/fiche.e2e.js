import { describe, test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launch, serve } from './navigateur.mjs';
import { normalizeConfig, DEFAULT_FICHE, addCustomField, renameField, setFieldVisible, moveField, removeCustomField, resetFiche, setNameField } from '../../js/lib.js';

const HELPERS = `
  window.__until = async (cond, timeout = 20000) => { const t0 = Date.now(); for (;;) { const v = await cond(); if (v) return v; if (Date.now() - t0 > timeout) throw new Error('délai dépassé : ' + cond); await new Promise((r) => setTimeout(r, 30)); } };
  window.__answer = (id = 'dialogOk') => { setTimeout(async () => { await window.__until(() => !document.getElementById('dialog').hidden); document.getElementById(id).click(); }, 0); };
  window.__formNames = () => [...document.getElementById('form').elements].filter((e) => e.name && e.type !== 'submit').map((e) => e.name);
  window.__search = (text) => { const i = document.getElementById('search'); i.value = text; i.dispatchEvent(new Event('input', { bubbles: true })); return [...document.querySelectorAll('#results [data-goto] .n')].map((n) => n.textContent); };
`;
const chrome = findChrome();
const skip = chrome ? false : 'Chrome introuvable (variable CHROME_BIN)';
const CONFIG = normalizeConfig(null);
const DEFAULT_NAMES = ['nom', 'quantite', 'millesime', 'apogee', 'appellation', 'region', 'cepage', 'prix', 'note', 'commentaire'];
const CUVEE = setNameField(addCustomField(DEFAULT_FICHE, 'Cuvée'), 'x1', true);

let current = '(avant le premier test)';
describe('fiche modulable (Chrome, format iPhone)', { skip }, () => {
  let web, browser, page;
  const dog = setTimeout(() => { console.error(`\nDÉLAI GLOBAL DÉPASSÉ pendant : ${current}\n${page?.debug() ?? ''}`); browser?.kill(); process.exit(1); }, Number(process.env.E2E_WATCHDOG_MS) || 8 * 60 * 1000);
  dog.unref();
  before(async () => { web = await serve(); browser = await launch(chrome); page = browser.page; await page.send('Page.addScriptToEvaluateOnNewDocument', { source: HELPERS }); });
  after(async () => { await browser?.close(); web?.server.close(); });
  afterEach(() => { assert.deepEqual(page.logs.splice(0), [], 'aucune erreur dans la console de la page'); });
  beforeEach((t) => { page.logs.length = 0; current = t.name; });

  async function setup({ ls = {}, records = [] } = {}) {
    await page.goto(`${web.url}/vide`, { ready: false });
    await page.run(async (ls, records) => {
      localStorage.clear(); sessionStorage.clear();
      for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      for (const k of ['cave-bienvenue', 'cave-excel-annonce', 'cave-demo', 'cave-demo-v4']) localStorage.setItem(k, '1');
      localStorage.setItem('cave-dernier-rappel', String(Date.now()));
      const { openStore } = await import('/js/db.js'); const s = await openStore(); await s.replaceAll(records);
    }, { 'cave-config-v5': CONFIG, ...ls }, records);
    await page.goto(`${web.url}/?debug`);
  }
  const storedFiche = async () => JSON.parse(await page.run(() => localStorage.getItem('cave-fiche')));
  const allRecords = () => page.run(async () => (await window.__cave.store.getAll()).sort((a, b) => a.id.localeCompare(b.id)));
  async function restoreFile(backup) {
    const loaded = page.nextLoad();
    await page.run(async (backup) => {
      const dt = new DataTransfer(); dt.items.add(new File([JSON.stringify(backup)], 'sauvegarde.json', { type: 'application/json' }));
      const input = document.getElementById('importInput'); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
      window.__answer();
    }, backup);
    await loaded; await page.ready();
  }
  const openNewSlotForm = (k, c, r) => page.run(async (k, c, r) => {
    window.__cave.selectSlot(k, c, r); await window.__until(() => document.querySelector('#sheetBody [data-act="add"]'));
    document.querySelector('#sheetBody [data-act="add"]').click(); await window.__until(() => document.getElementById('form'));
    return window.__formNames();
  }, k, c, r);

  test('fiche d\'origine : les champs du formulaire sont ceux d\'avant et la fiche enregistrée n\'a pas de « champs »', async () => {
    await setup();
    assert.deepEqual(await openNewSlotForm('ID', 0, 0), DEFAULT_NAMES);
    const seen = await page.run(async () => {
      const f = document.getElementById('form'); f.elements.nom.value = 'Chablis'; f.elements.millesime.value = '2020'; f.elements.prix.value = '12'; f.requestSubmit();
      await window.__until(async () => (await window.__cave.store.getAll()).some((b) => b.id === 'ID:0:0'));
      const M = await import('./js/menu.js'); M.showMenu();
      return { soon: !!document.querySelector('[data-act="soon"]') };
    });
    const [rec] = await allRecords();
    assert.deepEqual({ ...rec, ajout: 0 }, { id: 'ID:0:0', nom: 'Chablis', couleur: 'rouge', quantite: 1, millesime: '2020', apogee: '', appellation: '', region: '', cepage: '', prix: '12', note: '', commentaire: '', photo: null, ajout: 0 });
    assert.ok(seen.soon, '« À boire bientôt » est dans le menu');
  });

  test('un champ « Cuvée » dans le nom : saisi, relu, affiché, cherché, et deux cuvées d\'un même vin restent séparées', async () => {
    const twins = [{ id: 'G:1:1:a1', pile: 0, nom: 'Meursault', millesime: '2019', couleur: 'blanc', champs: { x1: 'Charmes' }, ajout: 1 }, { id: 'G:1:1:a2', pile: 1, nom: 'Meursault', millesime: '2019', couleur: 'blanc', champs: { x1: 'Perrières' }, ajout: 2 }];
    await setup({ ls: { 'cave-fiche': CUVEE }, records: twins });
    const names = await page.run(async () => {
      window.__cave.selectSlot('G', 0, 0); await window.__until(() => document.querySelector('#sheetBody [data-act="add"]'));
      document.querySelector('#sheetBody [data-act="add"]').click(); await window.__until(() => document.getElementById('form'));
      return window.__formNames();
    });
    assert.deepEqual(names, [...DEFAULT_NAMES, 'champ_x1']);
    const seen = await page.run(async () => {
      const f = document.getElementById('form'); f.elements.nom.value = 'Pommard'; f.elements.millesime.value = '2018'; f.elements.champ_x1.value = 'Les Charmots'; f.requestSubmit();
      const rec = await window.__until(async () => (await window.__cave.store.getAll()).find((b) => b.nom === 'Pommard'));
      const Sh = await import('./js/sheet.js'); Sh.goTo(rec.id); await window.__until(() => document.querySelector('#sheetBody [data-act="edit"]'));
      const title = document.getElementById('sheetTitle').textContent;
      const facts = [...document.querySelectorAll('#sheetBody .facts dt')].map((dt) => `${dt.textContent}=${dt.nextElementSibling.textContent}`);
      document.querySelector('#sheetBody [data-act="edit"]').click(); await window.__until(() => document.getElementById('form'));
      const reread = document.getElementById('form').elements.champ_x1.value;
      document.querySelector('#sheetBody [data-act="cancel"]').click();
      const found = window.__search('charmots'), meursault = window.__search('meursault'); window.__search('');
      window.__cave.selectSlot('G', 1, 1); await window.__until(() => document.querySelector('#sheetBody [data-hl]'));
      const caseRows = [...document.querySelectorAll('#sheetBody [data-hl] .n')].map((n) => n.textContent);
      return { rec, title, facts, reread, found, meursault, caseRows };
    });
    assert.deepEqual(seen.rec.champs, { x1: 'Les Charmots' });
    assert.equal(seen.title, 'Pommard – Les Charmots · 2018');
    assert.ok(seen.facts.includes('Cuvée=Les Charmots'), seen.facts.join(' | '));
    assert.equal(seen.reread, 'Les Charmots');
    assert.deepEqual(seen.found, ['Pommard – Les Charmots']);
    assert.deepEqual(seen.meursault.sort(), ['Meursault – Charmes', 'Meursault – Perrières']);
    assert.deepEqual(seen.caseRows.sort(), ['Meursault – Charmes', 'Meursault – Perrières']);
  });

  test('un champ caché garde sa valeur à l\'enregistrement et n\'est pas affiché ; sans « À boire » le menu n\'a pas « À boire bientôt »', async () => {
    const layout = setFieldVisible(setFieldVisible(DEFAULT_FICHE, 'prix', false), 'apogee', false);
    await setup({ ls: { 'cave-fiche': layout }, records: [{ id: 'ID:0:0', nom: 'Chablis', couleur: 'blanc', quantite: 1, prix: '30', apogee: '2030', ajout: 1 }] });
    const seen = await page.run(async () => {
      window.__cave.selectSlot('ID', 0, 0); await window.__until(() => document.querySelector('#sheetBody [data-act="edit"]'));
      const facts = [...document.querySelectorAll('#sheetBody .facts dt')].map((dt) => dt.textContent);
      document.querySelector('#sheetBody [data-act="edit"]').click(); await window.__until(() => document.getElementById('form'));
      const names = window.__formNames();
      const f = document.getElementById('form'); f.elements.commentaire.value = 'Pour Noël'; f.requestSubmit();
      await window.__until(async () => (await window.__cave.store.getAll()).find((b) => b.commentaire === 'Pour Noël'));
      const M = await import('./js/menu.js'); M.showMenu();
      return { facts, names, soon: !!document.querySelector('[data-act="soon"]') };
    });
    assert.ok(!seen.facts.includes('Prix') && !seen.facts.includes('À boire'), seen.facts.join(' | '));
    assert.ok(!seen.names.includes('prix') && !seen.names.includes('apogee'));
    const [rec] = await allRecords();
    assert.equal(rec.prix, '30'); assert.equal(rec.apogee, '2030'); assert.equal(rec.commentaire, 'Pour Noël');
    assert.equal(seen.soon, false);
  });

  test('sauvegarde : la disposition et les « champs » reviennent ; sans « fiche » ou avec une « fiche » illisible, rien ne casse', async () => {
    const records = [{ id: 'G:0:0:c1', pile: 0, nom: 'Pommard', couleur: 'rouge', champs: { x1: 'Les Charmots' }, ajout: 1 }];
    await setup({ ls: { 'cave-fiche': CUVEE }, records });
    const backup = JSON.parse(await page.run(async () => {
      let blob = null; const make = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
      URL.createObjectURL = (b) => { blob = b; return make.call(URL, b); }; HTMLAnchorElement.prototype.click = () => {};
      try { const B = await import('./js/backup.js'); await B.exportData(); } finally { URL.createObjectURL = make; HTMLAnchorElement.prototype.click = click; }
      return blob.text();
    }));
    assert.deepEqual(backup.fiche, CUVEE);

    await setup();
    assert.equal(await page.run(() => localStorage.getItem('cave-fiche')), null);
    await restoreFile(backup);
    assert.deepEqual(await storedFiche(), CUVEE);
    assert.deepEqual((await allRecords()).map((b) => b.champs), [{ x1: 'Les Charmots' }]);
    assert.equal(await page.run(() => document.querySelector('#search') && window.__search('charmots')[0]), 'Pommard – Les Charmots');
    await page.run(() => window.__search(''));

    const { fiche, ...withoutFiche } = backup;
    await restoreFile({ ...withoutFiche, bouteilles: [{ id: 'ID:0:0', nom: 'Sans disposition', couleur: 'blanc', quantite: 1, ajout: 2 }] });
    assert.deepEqual(await storedFiche(), CUVEE, 'une sauvegarde sans « fiche » laisse la disposition telle quelle');

    await restoreFile({ ...backup, fiche: 'junk', bouteilles: [{ id: 'G:0:0:j1', pile: 0, nom: 'Bizarre', couleur: 'rouge', millesime: '2015', champs: 'text', ajout: 3 }] });
    assert.deepEqual(await storedFiche(), CUVEE);
    const seen = await page.run(async () => {
      const found = window.__search('bizarre'); window.__search('');
      const Sh = await import('./js/sheet.js'); Sh.goTo('G:0:0:j1'); await window.__until(() => document.querySelector('#sheetBody [data-act="edit"]'));
      const title = document.getElementById('sheetTitle').textContent;
      document.querySelector('#sheetBody [data-act="edit"]').click(); await window.__until(() => document.getElementById('form'));
      const f = document.getElementById('form'); const x1 = f.elements.champ_x1.value; f.elements.commentaire.value = 'relue'; f.requestSubmit();
      const rec = await window.__until(async () => (await window.__cave.store.getAll()).find((b) => b.commentaire === 'relue'));
      return { found, title, x1, rec };
    });
    assert.deepEqual(seen.found, ['Bizarre']); assert.equal(seen.title, 'Bizarre · 2015'); assert.equal(seen.x1, '');
    assert.equal('champs' in seen.rec, false, 'des « champs » illisibles ne sont pas recopiés lettre par lettre');
  });

  for (const junk of ['not json', '{"fields":5}']) {
    test(`« cave-fiche » illisible (${junk}) : l'app démarre avec la fiche d'origine`, async () => {
      await setup({ ls: { 'cave-fiche': junk } });
      assert.deepEqual(await openNewSlotForm('ID', 0, 0), DEFAULT_NAMES);
      assert.deepEqual(await page.run(async () => (await import('./js/fiche.js')).getFiche()), DEFAULT_FICHE);
    });
  }

  test('un nom de champ piégé s\'affiche comme du texte dans la fiche de la bouteille', async () => {
    const trap = '<img src=x onerror="window.__xss=1">';
    await setup({ ls: { 'cave-fiche': addCustomField(DEFAULT_FICHE, trap) }, records: [{ id: 'ID:0:0', nom: 'Chablis', couleur: 'blanc', quantite: 1, champs: { x1: 'Vieilles vignes' }, ajout: 1 }] });
    const seen = await page.run(async () => {
      window.__cave.selectSlot('ID', 0, 0); await window.__until(() => document.querySelector('#sheetBody [data-act="edit"]'));
      await new Promise((r) => setTimeout(r, 300));
      const facts = [...document.querySelectorAll('#sheetBody .facts dt')].map((dt) => `${dt.textContent}=${dt.nextElementSibling.textContent}`);
      return { xss: window.__xss, facts, imgs: document.querySelectorAll('#sheetBody .facts img').length };
    });
    assert.equal(seen.xss, undefined);
    assert.equal(seen.imgs, 0);
    assert.ok(seen.facts.includes(`${trap}=Vieilles vignes`), seen.facts.join(' | '));
  });

  test('case : changer la cuvée d\'une bouteille ne propose que les bouteilles de la même ligne', async () => {
    const bottle = (i, x1) => ({ id: `G:1:1:b${i}`, pile: i, nom: 'Pommard', millesime: '2018', couleur: 'rouge', champs: { x1 }, ajout: i + 1 });
    const records = [bottle(0, 'Les Charmots'), bottle(1, 'Clos'), bottle(2, 'Les Charmots'), bottle(3, 'Clos'), bottle(4, 'Les Charmots')];
    await setup({ ls: { 'cave-fiche': CUVEE }, records });
    const dialog = await page.run(async () => {
      const Sh = await import('./js/sheet.js'); Sh.goTo('G:1:1:b0'); await window.__until(() => document.querySelector('#sheetBody [data-act="edit"]'));
      document.querySelector('#sheetBody [data-act="edit"]').click(); await window.__until(() => document.getElementById('form'));
      const f = document.getElementById('form'); f.elements.champ_x1.value = 'Les Charmots VV'; f.requestSubmit();
      await window.__until(() => !document.getElementById('dialog').hidden);
      const text = document.getElementById('dialogText').textContent; document.getElementById('dialogOk').click();
      await window.__until(async () => (await window.__cave.store.getAll()).filter((b) => b.champs?.x1 === 'Les Charmots VV').length === 3);
      return text;
    });
    assert.match(dialog, /aux 2 autres bouteilles/);
    assert.deepEqual((await allRecords()).map((b) => `${b.id}=${b.champs.x1}`), ['G:1:1:b0=Les Charmots VV', 'G:1:1:b1=Clos', 'G:1:1:b2=Les Charmots VV', 'G:1:1:b3=Clos', 'G:1:1:b4=Les Charmots VV']);
  });

  test('écran « Ma fiche » : ajouter, renommer, cacher, déplacer, retirer avec confirmation, revenir à l\'origine', async () => {
    await setup();
    await page.run(async () => {
      const M = await import('./js/menu.js'); M.showSettings();
      document.querySelector('[data-act="fiche"]').click(); await window.__until(() => document.getElementById('ficheEd'));
    });
    const act = (fn, ...args) => page.run(fn, ...args);
    const row = (key) => `#ficheEd .fed-row[data-key="${key}"]`;

    await act(() => { const f = document.getElementById('ficheAddForm'); f.elements.label.value = '  Cuvée  '; document.querySelector('[data-act="fiche-add"]').click(); });
    const added = addCustomField(DEFAULT_FICHE, 'Cuvée');
    assert.deepEqual(await storedFiche(), added);

    await act((sel) => { const i = document.querySelector(`${sel} [data-label]`); i.focus(); i.value = 'Domaine'; i.dispatchEvent(new Event('change', { bubbles: true })); }, row('nom'));
    const renamed = renameField(added, 'nom', 'Domaine');
    assert.deepEqual(await storedFiche(), renamed);

    await page.send('Page.bringToFront');
    const box = await act(async (sel) => {
      let node = null, last = '';
      const r = await window.__until(async () => {
        await new Promise((res) => setTimeout(res, 50));
        const i = document.querySelector(`${sel} [data-label]`); i.scrollIntoView({ block: 'center', behavior: 'instant' }); i.focus(); i.value = '';
        const b = i.getBoundingClientRect(), s = `${b.left},${b.top}`;
        const settled = i === node && s === last && document.getAnimations().length === 0; node = i; last = s;
        return settled && document.activeElement === i && document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2) === i && b;
      });
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, row('region'));
    await page.click(box.x, box.y);
    assert.deepEqual(await act((sel) => { const i = document.querySelector(`${sel} [data-label]`); return { value: i.value, focused: document.activeElement === i }; }, row('region')), { value: '', focused: true }, 'toucher le champ en cours d\'écriture ne le remet pas');
    assert.deepEqual(await storedFiche(), renamed, 'rien n\'est écrit');
    await act((sel) => { const i = document.querySelector(`${sel} [data-label]`); i.value = 'Région'; i.blur(); }, row('region'));

    const refused = await act(async (sel) => {
      const i = document.querySelector(`${sel} [data-label]`); i.focus(); i.value = ' CUVEE '; i.dispatchEvent(new Event('change', { bubbles: true }));
      return { value: i.value, toast: document.getElementById('toast').textContent };
    }, row('prix'));
    assert.deepEqual(refused, { value: 'Prix (€)', toast: 'Un autre champ porte déjà ce nom' });
    assert.deepEqual(await storedFiche(), renamed, 'un nom déjà pris n\'est pas enregistré');

    await act((sel) => document.querySelector(`${sel} [data-act="fiche-eye"]`).click(), row('prix'));
    const hidden = setFieldVisible(renamed, 'prix', false);
    assert.deepEqual(await storedFiche(), hidden);

    await act((sel) => document.querySelector(`${sel} [data-act="fiche-up"]`).click(), row('x1'));
    const moved = moveField(hidden, 'x1', -1);
    assert.deepEqual(await storedFiche(), moved);
    assert.deepEqual(moved.fields.slice(-2).map((x) => x.key), ['x1', 'commentaire']);

    await act((sel) => { window.__answer('dialogCancel'); document.querySelector(`${sel} [data-act="fiche-del"]`).click(); }, row('x1'));
    await act(() => window.__until(() => document.getElementById('dialog').hidden));
    assert.deepEqual(await storedFiche(), moved, '« Annuler » garde le champ');
    await act((sel) => { window.__answer(); document.querySelector(`${sel} [data-act="fiche-del"]`).click(); }, row('x1'));
    await act(() => window.__until(() => !document.querySelector('#ficheEd .fed-row[data-key="x1"]')));
    const removed = removeCustomField(moved, 'x1');
    assert.deepEqual(await storedFiche(), removed);

    await act(() => { const f = document.getElementById('ficheAddForm'); f.elements.label.value = 'Lieu-dit'; document.querySelector('[data-act="fiche-add"]').click(); });
    const withLieu = addCustomField(removed, 'Lieu-dit');
    assert.deepEqual(await storedFiche(), withLieu);

    await act(() => { window.__answer(); document.querySelector('[data-act="fiche-reset"]').click(); });
    await act(() => window.__until(() => document.querySelector('#ficheEd .fed-row[data-key="nom"] [data-label]').value !== 'Domaine'));
    const reset = await storedFiche();
    assert.deepEqual(reset, resetFiche(withLieu));
    assert.deepEqual(reset.fields.slice(-1), [{ key: 'x2', label: 'Lieu-dit', visible: false }], 'le champ ajouté est caché, pas effacé');
    assert.equal(reset.next, 3, 'la clé du champ retiré n\'est pas réutilisée');
    assert.equal(await act((sel) => document.querySelector(`${sel} [data-act="fiche-eye"]`).textContent, row('x2')), 'Cachée');
  });
});
