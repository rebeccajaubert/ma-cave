// Tests de bout en bout de l'éditeur de cave, dans un vrai Chrome (sans écran) au format iPhone : `npm run test:e2e`.
// Ils couvrent ce que les tests unitaires ne voient pas : l'interface, la scène 3D, le démarrage, les sauvegardes.
// Chaque test repart d'un téléphone neuf, dans l'état choisi (réglage v4 ou v5, fiches). Sans Chrome (variable CHROME_BIN
// pour en indiquer un), les tests sont sautés. Ils ne font pas partie de `npm test` : ils sont plus lents.
import { describe, test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launch, serve } from './navigateur.mjs';
import { normalizeConfig, layoutProblems } from '../../js/lib.js';

/**
 * Aides installées dans chaque page AVANT son démarrage. On n'attend jamais une durée fixe : le serveur GitHub dessine en
 * logiciel et va plus lentement. `__until` attend qu'une condition soit vraie, `__settle` que la caméra ait fini de bouger,
 * `__answer` clique un bouton du dialogue dès qu'il s'affiche.
 */
const HELPERS = `
  window.__until = async (cond, timeout = 20000) => { const t0 = Date.now(); for (;;) { const v = await cond(); if (v) return v; if (Date.now() - t0 > timeout) throw new Error('délai dépassé : ' + cond); await new Promise((r) => setTimeout(r, 30)); } };
  window.__frames = 0; (function tick() { window.__frames++; requestAnimationFrame(tick); })();
  window.__settle = async () => {
    // La caméra ne bouge qu'à chaque image affichée : elle est arrivée quand sa position reste la même pendant 8 images
    // vraiment dessinées (et non 8 vérifications rapprochées pendant que le navigateur saute des images).
    const S = await import('./js/scene.js'); let last = '', n = 0, frames = window.__frames;
    await window.__until(() => {
      if (window.__frames === frames) return false;   // aucune nouvelle image : on ne conclut rien
      frames = window.__frames; const p = S.camera.position.toArray().map((v) => v.toFixed(5)).join();
      n = p === last ? n + 1 : 0; last = p; return n >= 8;
    }, 30000);
  };
  window.__answer = (id = 'dialogOk') => { setTimeout(async () => { await window.__until(() => !document.getElementById('dialog').hidden); document.getElementById(id).click(); }, 0); };
`;
const chrome = findChrome();
const skip = chrome ? false : 'Chrome introuvable (variable CHROME_BIN)';
const DEFAULT = normalizeConfig(null);
const withC5 = (extra = {}) => normalizeConfig({ ...DEFAULT, prochain: 6, racks: { ...DEFAULT.racks, C5: { style: 'caisses', cols: 3, rows: 2, px: 0, pz: -2.9, dir: '+z', flip: false, nom: 'Fond', ...extra } } });

// Sur GitHub (E2E_REQUIRED), l'absence de Chrome est un échec : jamais un faux « tout est vert »
test('Chrome est disponible quand les tests de bout en bout sont exigés', { skip: !process.env.E2E_REQUIRED }, () => { assert.ok(chrome, 'Chrome introuvable'); });

// Chien de garde : quoi qu'il arrive, la suite s'arrête (et dit où elle s'est figée) au lieu de bloquer un job pendant des heures
let current = '(avant le premier test)';
describe('éditeur de cave (Chrome, format iPhone)', { skip }, () => {
  let web, browser, page;
  const dog = setTimeout(() => { console.error(`\nDÉLAI GLOBAL DÉPASSÉ pendant : ${current}\n${page?.debug() ?? ''}`); browser?.kill(); process.exit(1); }, Number(process.env.E2E_WATCHDOG_MS) || 8 * 60 * 1000);
  dog.unref();
  before(async () => { web = await serve(); browser = await launch(chrome); page = browser.page; await page.send('Page.addScriptToEvaluateOnNewDocument', { source: HELPERS }); });
  after(async () => { await browser?.close(); web?.server.close(); });
  afterEach(() => { assert.deepEqual(page.logs.splice(0), [], 'aucune erreur dans la console de la page'); });
  beforeEach((t) => { page.logs.length = 0; current = t.name; });

  /**
   * Prépare un téléphone neuf puis démarre l'app. `ls` : contenu du localStorage (objets, écrits en JSON) ; `records` :
   * fiches. `bare` : rien d'autre que ce qui est donné (sinon la bienvenue et les exemples sont écartés).
   */
  async function setup({ ls = {}, records = [], bare = false } = {}) {
    await page.goto(`${web.url}/vide`, { ready: false });
    await page.run(async (ls, records, bare) => {
      localStorage.clear(); sessionStorage.clear();
      for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      if (!bare) for (const k of ['cave-bienvenue', 'cave-demo', 'cave-demo-v4']) localStorage.setItem(k, '1');
      localStorage.setItem('cave-dernier-rappel', String(Date.now()));   // pas de rappel de sauvegarde
      const { openStore } = await import('/js/db.js'); const s = await openStore(); await s.replaceAll(records);
    }, ls, records, bare);
    await page.goto(`${web.url}/?debug`);
  }
  const ls = (k) => page.run((k) => localStorage.getItem(k), k);
  const stored = async (k) => JSON.parse(await ls(k));
  /** Contenu de la base, trié, pour comparer « avant » et « après » octet pour octet. */
  const signature = () => page.run(async () => JSON.stringify((await window.__cave.store.getAll()).sort((a, b) => a.id.localeCompare(b.id))));
  const toast = () => page.run(() => document.getElementById('toast').textContent);
  /** Clique « OK » (ou un autre bouton) du dialogue dès qu'il s'affiche : à lancer avant l'action qui l'ouvre. */
  const answerDialog = (id = 'dialogOk') => page.run((id) => window.__answer(id), id);

  // ---------- Démarrage et mise à jour ----------
  test('un téléphone qui n\'a que la v4 (la cave du père) est relu tel quel : rien n\'est écrit, rien ne bouge', async () => {
    const v4 = { nom: 'Test Papa', rev: 3, entree: 'fond', racks: { G: { style: 'cases', cols: 6, rows: 5, z: 1.2, x: 0.3, colW: [0.5, 0.6, 0.6, 0.7, 0.6, 0.6] }, IG: { style: 'cases', cols: 6, rows: 5, x: -0.2 }, ID: { style: 'metal', cols: 36, rows: 15, x: -0.2, z: 0.5 }, D: { style: 'metal', cols: 36, rows: 15, z: -1 } } };
    const records = [{ id: 'G:1:2:aaa1', pile: 0, nom: 'Margaux', couleur: 'rouge', ajout: 1 }, { id: 'G:1:2:aaa2', pile: 1, nom: 'Margaux', couleur: 'rouge', ajout: 2 }, { id: 'IG:5:0:bbb1', pile: 0, nom: 'Yquem', couleur: 'liquoreux', ajout: 3 }, { id: 'ID:3:2', nom: 'Chablis', couleur: 'blanc', quantite: 1, ajout: 4 }, { id: 'D:35:14', nom: 'Bollinger', couleur: 'bulles', quantite: 1, ajout: 5 }];
    await setup({ ls: { 'cave-config-v4': JSON.stringify(v4) }, records });
    const seen = await page.run(async () => {
      const S = await import('./js/scene.js'), D = await import('./js/data.js'), r4 = (v) => Math.round(v * 1e4) / 1e4;
      return { racks: Object.fromEntries(Object.entries(S.racks).map(([k, r]) => [k, [r4(r.group.position.x), r4(r.group.position.z), r4(r.group.rotation.y), r.flip, r4(r.W), r4(r.H)]])),
        cols: [...D.records.keys()].sort().map((id) => id + '→' + D.colNo(id.split(':')[0], +id.split(':')[1])), nav: [...document.querySelectorAll('#nav button')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()), navHtml: [...document.querySelectorAll('#nav button')].map((b) => b.innerHTML) };
    });
    // Positions, rotations et tailles des quatre casiers : identiques à ce que dessinait la version d'avant l'éditeur
    assert.deepEqual(seen.racks, { G: [-1.9, 1.2, 1.5708, false, 3.6, 1.9], IG: [-0.7, 0, -1.5708, true, 3.6, 1.9], ID: [0.3, 0.5, 1.5708, false, 3.24, 1.65], D: [2.2, -1, -1.5708, true, 3.24, 1.65] });
    assert.deepEqual(seen.cols, ['D:35:14→1', 'G:1:2:aaa1→5', 'G:1:2:aaa2→5', 'ID:3:2→33', 'IG:5:0:bbb1→1']);   // entrée au fond : numéros inversés
    assert.deepEqual(seen.nav, ['Vue d\'ensemble', 'Mur gauche', 'Îlot gauche', 'Îlot droit', 'Mur droit']);
    assert.deepEqual(seen.navHtml, ['Vue<br>d\'ensemble', 'Mur<br>gauche', 'Îlot<br>gauche', 'Îlot<br>droit', 'Mur<br>droit'], 'le nom passe à la ligne après son premier mot, comme avant');
    assert.equal(await ls('cave-config-v5'), null, 'rien n\'est écrit au démarrage');
    assert.equal(JSON.parse(await ls('cave-config-v4')).nom, 'Test Papa');
    assert.equal(await signature(), JSON.stringify([...records].sort((a, b) => a.id.localeCompare(b.id))), 'aucune fiche n\'a changé');
  });

  test('premier lancement : le réglage par défaut est écrit en v5', async () => {
    await setup({ bare: true });
    assert.deepEqual(await stored('cave-config-v5'), DEFAULT);
    assert.equal(await ls('cave-config-v4'), null);
    assert.equal(await page.run(() => document.getElementById('sheetTitle').textContent), 'Bienvenue dans Ma Cave');
  });

  test('des fiches sans aucun réglage (très ancien téléphone) : l\'ancien rangement en alvéoles est gardé', async () => {
    const records = [{ id: 'G:3:2', nom: 'Vieille bouteille', couleur: 'rouge', quantite: 1, ajout: 1 }];
    await setup({ records });
    const v5 = await stored('cave-config-v5');
    assert.equal(v5.racks.G.style, 'alveoles'); assert.equal(v5.racks.G.cols, 12);
    assert.equal(await signature(), JSON.stringify(records));
  });

  // ---------- Casiers tournés ----------
  test('toucher une place d\'un casier ouvre la bonne colonne et la bonne rangée, pour les 4 orientations et les 2 sens', async () => {
    const racks = {}; let n = 1;
    for (const dir of ['+x', '-x', '+z', '-z']) for (const flip of [false, true]) { racks[`C${n}`] = { style: 'alveoles', cols: 6, rows: 4, px: (n - 4) * 0.3, pz: ((n % 3) - 1) * 0.5, dir, flip }; n++; }
    await setup({ ls: { 'cave-config-v5': { ...DEFAULT, racks } } });
    // Une évaluation courte par casier (jamais tout dans une seule : une requête a 30 s au plus pour répondre)
    const keys = await page.run(async () => Object.keys((await import('./js/scene.js')).racks));
    const result = [];
    for (const key of keys) result.push(await page.run(async (k) => {
      const S = await import('./js/scene.js'), T = await import('./js/touch.js');
      S.showRack(k); await window.__settle();
      const bad = []; let checked = 0;
      for (const [c, r] of [[0, 0], [5, 0], [0, 3], [5, 3], [2, 1], [3, 2]]) {
        const v = S.slotWorld(k, c, r).clone().project(S.camera), x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
        if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) continue;
        checked++; const hit = T.pick(x, y);
        if (!hit || hit.type !== 'slot' || hit.key !== k || hit.c !== c || hit.r !== r) bad.push(`${c},${r} → ${JSON.stringify(hit)}`);
      }
      return { k, checked, bad };
    }, key));
    for (const { k, checked, bad } of result) { assert.ok(checked >= 5, `${k} : seulement ${checked} places mesurées`); assert.deepEqual(bad, [], k); }
  });

  test('casier tourné rempli : recherche, bouteille en gros plan, fiche, et « Vider la colonne 1 » vide bien la colonne affichée 1', async () => {
    const records = []; for (let c = 0; c < 6; c++) for (let r = 0; r < 4; r++) if ((c + r) % 2 === 0) records.push({ id: `C5:${c}:${r}`, nom: c === 0 ? 'Margaux' : `Vin ${c}`, couleur: 'rouge', quantite: 2, ajout: 1 + c });
    await setup({ ls: { 'cave-config-v5': withC5({ style: 'alveoles', cols: 6, rows: 4, flip: true }) }, records });
    const seen = await page.run(async () => {
      const S = await import('./js/scene.js'), D = await import('./js/data.js'), M = await import('./js/menu.js'), Sh = await import('./js/sheet.js');
      const input = document.getElementById('search'); input.value = 'Margaux'; input.dispatchEvent(new Event('input', { bubbles: true })); await window.__until(() => S.racks.C5.rings.count > 0);
      const anneaux = S.racks.C5.rings.count; input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true }));
      S.showRack('C5'); await window.__settle();
      const v = S.slotWorld('C5', 0, 0).clone().project(S.camera);
      await Sh.onTap((v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight); await window.__until(() => !document.getElementById('sheet').hidden && S.heroAnim);
      const fiche = document.getElementById('sheetTitle').textContent, loc = document.querySelector('#sheetBody .loc')?.textContent, hero = !!S.heroAnim;
      Sh.closeSheet(); M.showRackTools('C5');
      document.getElementById('toolCol').value = '1'; document.querySelector('[data-act="clear-col"]').click(); await window.__until(() => !document.getElementById('dialog').hidden);
      const confirm = document.getElementById('dialogText').textContent; document.getElementById('dialogOk').click(); await window.__until(() => D.records.size === 10);
      return { anneaux, fiche, loc, hero, confirm, reste: [...new Set([...D.records.keys()].filter((id) => id.startsWith('C5:')).map((id) => +id.split(':')[1]))].sort() };
    });
    assert.equal(seen.anneaux, 2); assert.equal(seen.fiche, 'Margaux'); assert.ok(seen.hero, 'la bouteille sort en gros plan');
    assert.match(seen.loc, /colonne 6 depuis la gauche · rangée 1/);   // retourné : la colonne d'index 0 est la n° 6 vue de face
    assert.match(seen.confirm, /Vider la colonne 1 \(Fond\) \? 2 fiche\(s\)/);
    assert.deepEqual(seen.reste, [0, 1, 2, 3, 4], 'la colonne n° 1 (index 5) est vidée, pas une autre');
  });

  // ---------- Éditeur : dimensions ----------
  /** Ouvre l'éditeur par les écrans, comme l'utilisateur : Rangement de la cave → Changer la disposition → ce qu'on veut changer. */
  const openEditor = (which) => page.run(async (which) => {
    const M = await import('./js/menu.js'); M.showConfig();
    const S = await import('./js/scene.js');
    document.querySelector('[data-act="layout"]').click(); await window.__until(() => document.querySelector(`[data-act="layout-${which}"]`));
    document.querySelector(`[data-act="layout-${which}"]`).click(); await window.__until(() => S.layoutMode);
    return { mode: S.layoutMode?.kind, bar: !document.getElementById('layoutBar').hidden };
  }, which);

  test('dimensions : − / +, valeur tapée, refus qui nomme le casier, Annuler, puis Enregistrer sans toucher aux fiches', async () => {
    const records = Array.from({ length: 40 }, (_, i) => ({ id: `ID:${i % 36}:${i % 15}`, nom: `Vin ${i}`, couleur: 'rouge', quantite: 1, ajout: i }));
    await setup({ ls: { 'cave-config-v5': DEFAULT }, records });
    const before = await signature();
    assert.deepEqual(await openEditor('dimensions'), { mode: 'dimensions', bar: true });
    const edit = await page.run(async () => {
      const S = await import('./js/scene.js'), click = (sel) => document.querySelector(`#layoutBar ${sel}`).click(), set = (dim, v) => { const i = document.querySelector(`[data-ldimval="${dim}"]`); i.value = v; i.dispatchEvent(new Event('change', { bubbles: true })); };
      click('[data-ldim="largeur"][data-dir="1"]'); click('[data-ldim="largeur"][data-dir="1"]'); click('[data-ldim="longueur"][data-dir="-1"]'); click('[data-ldim="hauteur"][data-dir="1"]');
      const afterButtons = { ...S.shown.cave, G: S.shown.racks.G.px, D: S.shown.racks.D.px, Gz: S.shown.racks.G.pz };
      set('hauteur', '2,2'); const refus = document.getElementById('toast').textContent, hauteurApresRefus = S.shown.cave.hauteur;
      set('hauteur', '2,9'); const aplatie = S.shown.cave.hauteur;
      set('largeur', 'abc'); const illisible = document.getElementById('toast').textContent;
      return { afterButtons, refus, hauteurApresRefus, aplatie, illisible, champ: document.querySelector('[data-ldimval="largeur"]').value };
    });
    assert.deepEqual(edit.afterButtons, { largeur: 5.4, longueur: 6.5, hauteur: 3.44, G: -2.3, D: 2.3, Gz: -0.05 });   // les murs suivent ; l'entrée ne bouge pas
    assert.match(edit.refus, /toucherait la voûte/); assert.equal(edit.hauteurApresRefus, 3.44);   // refusé : rien ne change
    assert.equal(edit.aplatie, 2.9); assert.match(edit.illisible, /écrivez des mètres/); assert.equal(edit.champ, '5,40 m');
    // Annuler : tout revient, rien n'est écrit
    await page.run(() => document.getElementById('layoutCancel').click());
    assert.deepEqual(await page.run(async () => { const S = await import('./js/scene.js'); return { cave: S.shown.cave, mode: S.layoutMode, bar: document.getElementById('layoutBar').hidden }; }), { cave: DEFAULT.cave, mode: null, bar: true });
    assert.deepEqual(await stored('cave-config-v5'), DEFAULT);
    // Enregistrer : écrit, recharge, et les fiches sont identiques
    await openEditor('dimensions');
    await page.run(() => { for (const [dim, d] of [['largeur', 1], ['largeur', 1], ['longueur', -1], ['hauteur', 1]]) document.querySelector(`#layoutBar [data-ldim="${dim}"][data-dir="${d}"]`).click(); });
    await page.reloadBy(() => document.getElementById('layoutDone').click());
    const v5 = await stored('cave-config-v5');
    assert.deepEqual(v5.cave, { largeur: 5.4, longueur: 6.5, hauteur: 3.44 }); assert.deepEqual(layoutProblems(normalizeConfig(v5)), []);
    assert.equal(await signature(), before, 'les fiches sont identiques à l\'octet près');
  });

  // ---------- Éditeur : casiers ----------
  test('casiers : toucher un casier le choisit, les boutons le déplacent, un tour impossible est refusé, Annuler remet tout', async () => {
    await setup({ ls: { 'cave-config-v5': DEFAULT } });
    assert.deepEqual(await openEditor('casiers'), { mode: 'casiers', bar: true });
    await page.run(() => window.__settle());   // la caméra se place
    // Un vrai clic sur le mur gauche, comme un doigt : il est choisi (en or)
    const pt = await page.run(async () => { const S = await import('./js/scene.js'), v = S.racks.G.group.localToWorld(S.racks.G.group.position.clone().set(0, 1, -0.2)).project(S.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; });
    await page.click(pt.x, pt.y);
    const sel = await page.run(async () => { const S = await import('./js/scene.js'); return { sel: S.layoutMode.sel, text: document.getElementById('layoutText').textContent }; });
    assert.equal(sel.sel, 'G'); assert.match(sel.text, /« Mur gauche » · en long · à 1,50 m de l'entrée/);
    const moved = await page.run(async () => {
      const S = await import('./js/scene.js'), click = (sel) => document.querySelector(`#layoutBar ${sel}`).click(), toast = () => document.getElementById('toast').textContent;
      click('[data-lstep="x"][data-dir="1"]'); click('[data-lstep="x"][data-dir="1"]'); click('[data-lstep="z"][data-dir="1"]');
      const pos = [S.shown.racks.G.px, S.shown.racks.G.pz]; click('[data-lturn]');
      const apresTour = { dir: S.shown.racks.G.dir, toast: toast() };
      // L'îlot : « Avec celui de derrière » déplace les deux côtés ensemble
      document.querySelector('[data-lpick="IG"]') || click('[data-llist]'); document.querySelector('[data-lpick="IG"]').click();
      const pair = document.querySelector('[data-lpair]'); const visible = !pair.hidden; pair.click();
      click('[data-lstep="x"][data-dir="1"]');
      return { pos, apresTour, visible, ilot: [S.shown.racks.IG.px, S.shown.racks.ID.px], text: document.getElementById('layoutText').textContent };
    });
    assert.deepEqual(moved.pos, [-2, 0.1]);   // 2 × « Droite » (vers le centre) et « ▼ Vers l'entrée » : l'entrée est devant (+z)
 assert.equal(moved.apresTour.dir, '+x'); assert.match(moved.apresTour.toast, /^« Mur gauche » et « Îlot, côté gauche » se chevaucheraient$/);
    assert.ok(moved.visible); assert.deepEqual(moved.ilot, [-0.4, 0.6]); assert.match(moved.text, /« Îlot gauche » et « Îlot droit »/);
    await page.run(() => document.getElementById('layoutCancel').click());
    assert.deepEqual(await page.run(async () => { const S = await import('./js/scene.js'); return [S.shown.racks.G.px, S.shown.racks.G.pz, S.shown.racks.IG.px]; }), [-2.2, 0, -0.5]);
    assert.deepEqual(await stored('cave-config-v5'), DEFAULT, 'rien n\'a été écrit');
  });

  test('ajouter un casier par le formulaire : placé, nommé (HTML inoffensif), enregistré, bouteille dedans, liste « Casiers ▴ »', async () => {
    await setup({ ls: { 'cave-config-v5': DEFAULT } });
    const name = 'Sous l\'<escalier> & "cave"';
    const added = await page.run(async (name) => {
      const M = await import('./js/menu.js'), S = await import('./js/scene.js'); M.showConfig();
      document.querySelector('[data-act="rack-add"]').click(); await window.__until(() => document.getElementById('rackAddForm'));
      const form = document.getElementById('rackAddForm'); form.elements.NEW_nom.value = name;
      form.querySelector('[data-style="caisses"]').click(); form.elements.NEW_cols.value = '3'; form.elements.NEW_rows.value = '2';
      form.requestSubmit(); await window.__until(() => S.layoutMode?.sel);
      return { mode: S.layoutMode?.kind, sel: S.layoutMode?.sel, rack: S.shown.racks.C5 && { style: S.shown.racks.C5.style, nom: S.shown.racks.C5.nom }, avant: Object.keys(S.shown.racks) };
    }, name);
    assert.equal(added.mode, 'casiers'); assert.equal(added.sel, 'C5'); assert.deepEqual(added.rack, { style: 'caisses', nom: name });
    assert.deepEqual(await stored('cave-config-v5'), DEFAULT, 'pas encore enregistré');
    await page.reloadBy(() => document.getElementById('layoutDone').click());
    const v5 = await stored('cave-config-v5');
    assert.equal(v5.racks.C5.nom, name); assert.equal(v5.prochain, 6); assert.deepEqual(layoutProblems(normalizeConfig(v5)), []);
    // Barre du bas : cinq casiers → « Casiers ▴ » ; le nom est du texte, jamais du HTML
    const ui = await page.run(async () => {
      const Sh = await import('./js/sheet.js'); const nav = [...document.querySelectorAll('#nav button')].map((b) => b.innerText.replace(/\s+/g, ' ').trim());
      document.querySelector('#nav [data-view="list"]').click(); await window.__until(() => document.querySelector('[data-act="open-rack"]'));
      const list = document.getElementById('sheetBody').innerText, balises = document.querySelectorAll('#sheetBody b, #sheetBody escalier, #nav b').length;
      document.querySelector('[data-act="open-rack"][data-rack="C5"]').click(); await window.__settle();
      Sh.selectSlot('C5', 0, 1); await window.__until(() => document.querySelector('#sheetBody .loc'));
      const loc = document.querySelector('#sheetBody .loc')?.textContent;
      document.querySelector('#sheetBody .btn.primary')?.click(); await window.__until(() => document.getElementById('form'));
      const titre = document.getElementById('sheetTitle').textContent, locForm = document.querySelector('#sheetBody .loc')?.textContent;
      const form = document.getElementById('form'); form.elements.nom.value = 'Château Test Caisse'; form.elements.quantite.value = '3'; form.requestSubmit(); await window.__until(async () => (await window.__cave.store.getAll()).some((b) => b.id === 'C5:0:1'));
      const rec = (await window.__cave.store.getAll()).find((b) => b.id === 'C5:0:1');
      return { nav, list, balises, loc, locForm, titre, rec: rec && { nom: rec.nom, quantite: rec.quantite } };
    });
    assert.deepEqual(ui.nav, ['Vue d\'ensemble', 'Casiers ▴']); assert.ok(ui.list.includes(name)); assert.equal(ui.balises, 0);
    assert.ok(ui.loc.includes(name) && ui.locForm.includes(name), `la ligne d'emplacement porte le nom tel quel : ${ui.loc} · ${ui.locForm}`);
    assert.equal(ui.titre, 'Nouvelle fiche');
    assert.deepEqual(ui.rec, { nom: 'Château Test Caisse', quantite: 3 });
  });

  test('retirer un casier : refusé avec des bouteilles (3 choix), permis une fois vide, puis « Annuler » le remet', async () => {
    await setup({ ls: { 'cave-config-v5': withC5() }, records: [{ id: 'C5:1:1', nom: 'Cahors', couleur: 'rouge', quantite: 6, ajout: 1 }] });
    const refus = await page.run(async () => {
      const M = await import('./js/menu.js'); M.showConfig();
      document.querySelector('[data-act="rack-remove"][data-rack="C5"]').click(); await window.__until(() => !document.getElementById('dialog').hidden);
      const dialog = document.getElementById('dialogText').textContent, boutons = ['dialogOk', 'dialogAlt', 'dialogCancel'].map((id) => document.getElementById(id).textContent);
      document.getElementById('dialogOk').click(); await window.__until(() => document.getElementById('sheetTitle').textContent.startsWith('Bouteilles'));
      return { dialog, boutons, titre: document.getElementById('sheetTitle').textContent, liste: document.getElementById('sheetBody').innerText.includes('Cahors') };
    });
    assert.match(refus.dialog, /« Fond » contient encore 6 bouteilles\./); assert.deepEqual(refus.boutons, ['Voir ces bouteilles', 'Vider le casier', 'Retour']);
    assert.equal(refus.titre, 'Bouteilles : Fond'); assert.ok(refus.liste);
    assert.ok((await stored('cave-config-v5')).racks.C5, 'rien n\'est retiré');
    // Vide : on le retire (après confirmation), le réglage perd C5 mais garde `prochain`
    await page.run(() => window.__cave.deleteRecord('C5:1:1'));
    await page.run(async () => { const M = await import('./js/menu.js'); M.showConfig(); });
    await answerDialog();
    await page.reloadBy(() => document.querySelector('[data-act="rack-remove"][data-rack="C5"]').click());
    const v5 = await stored('cave-config-v5');
    assert.deepEqual(Object.keys(v5.racks), ['G', 'IG', 'ID', 'D']); assert.equal(v5.prochain, 6);
    const undo = await page.run(() => ({ visible: !document.getElementById('undo').hidden, text: document.getElementById('undoText').textContent }));
    assert.deepEqual(undo, { visible: true, text: 'Casier « Fond » retiré' });
    await page.reloadBy(() => document.getElementById('undoBtn').click());
    assert.ok((await stored('cave-config-v5')).racks.C5, '« Annuler » remet le casier');
  });

  test('quitter l\'éditeur par la barre du bas après avoir ajouté un casier : rien d\'écrit, le casier provisoire disparaît de la scène', async () => {
    await setup({ ls: { 'cave-config-v5': DEFAULT } });
    const seen = await page.run(async () => {
      const L = await import('./js/layout.js'), S = await import('./js/scene.js'), lib = await import('./js/lib.js'), D = await import('./js/data.js');
      const rack = { style: 'alveoles', cols: 10, rows: 4, flip: false, nom: 'Provisoire' }, key = lib.newRackKey(D.config, []), spot = lib.findFreeSpot(D.config, rack, key);
      L.startLayout('casiers', { add: { key, rack: { ...rack, ...spot } } });
      const pendant = Object.keys(S.racks);
      document.querySelector('#nav [data-view="overview"]').click();
      return { pendant, apres: Object.keys(S.racks), shown: Object.keys(S.shown.racks), mode: S.layoutMode, nav: [...document.querySelectorAll('#nav button')].length };
    });
    assert.deepEqual(seen.pendant, ['G', 'IG', 'ID', 'D', 'C5']); assert.deepEqual(seen.apres, ['G', 'IG', 'ID', 'D']);
    assert.deepEqual(seen.shown, ['G', 'IG', 'ID', 'D']); assert.equal(seen.mode, null); assert.equal(seen.nav, 5);
    assert.deepEqual(await stored('cave-config-v5'), DEFAULT);
  });

  test('« Appliquer » un casier agrandi qui ne tient plus : refusé avec son nom, rien d\'écrit', async () => {
    await setup({ ls: { 'cave-config-v5': DEFAULT } });
    const before = await ls('cave-config-v5');
    const seen = await page.run(async () => {
      const M = await import('./js/menu.js'); M.showConfig();
      document.querySelector('[name="G_cols"]').value = '13';   // 7,8 m dans une cave de 6,6 m
      document.getElementById('configForm').requestSubmit(); await window.__until(() => !document.getElementById('dialog').hidden);
      const dialog = document.getElementById('dialogText').textContent, boutons = ['dialogOk', 'dialogCancel'].map((id) => document.getElementById(id).textContent);
      document.getElementById('dialogCancel').click(); return { dialog, boutons };
    });
    assert.match(seen.dialog, /Le casier « Mur gauche » sortirait de la cave/); assert.deepEqual(seen.boutons, ['Changer la disposition', 'Retour']);
    assert.equal(await ls('cave-config-v5'), before);
  });

  // ---------- Séparations ----------
  test('« Ajuster les séparations » : la séparation bouge, le réglage v5 garde les largeurs, rien d\'autre ne change', async () => {
    const records = [{ id: 'G:1:2:aaa1', pile: 0, nom: 'Margaux', couleur: 'rouge', ajout: 1 }, { id: 'G:3:0:ccc1', pile: 0, nom: 'Yquem', couleur: 'blanc', ajout: 2 }];
    await setup({ ls: { 'cave-config-v5': DEFAULT }, records });
    const seen = await page.run(async () => {
      const S = await import('./js/scene.js');
      S.startAdjust('G'); const g0 = [...S.racks.G.grid.colW];
      S.adjust.sel = { axis: 'col', i: 0 }; S.adjust.drag = { from: { x: 0, y: 0 }, sizes: [...g0], counts: new Map([['G:1:2', 1], ['G:3:0', 1]]) };
      S.dragSeparator({ x: 0.05, y: 0 }); const g1 = [...S.racks.G.grid.colW];
      await S.endAdjust(true);
      return { g0, g1, bar: document.getElementById('adjustBar').hidden, adjust: S.adjust };
    });
    assert.deepEqual(seen.g0, [0.6, 0.6, 0.6, 0.6, 0.6, 0.6]); assert.deepEqual(seen.g1, [0.65, 0.55, 0.6, 0.6, 0.6, 0.6]); assert.ok(seen.bar); assert.equal(seen.adjust, null);
    const v5 = await stored('cave-config-v5');
    assert.deepEqual(v5.racks.G.colW, [0.65, 0.55, 0.6, 0.6, 0.6, 0.6]); assert.deepEqual({ ...v5.racks.G, colW: undefined, rowH: undefined }, { ...DEFAULT.racks.G, colW: undefined, rowH: undefined });   // hauteurs de rangées : valeurs par défaut écrites avec les largeurs
    assert.deepEqual(v5.racks.G.rowH, [0.38, 0.38, 0.38, 0.38, 0.38]);
    assert.deepEqual(v5.cave, DEFAULT.cave);
    assert.equal(await signature(), JSON.stringify(records.sort((a, b) => a.id.localeCompare(b.id))));
  });

  // ---------- Sauvegarde et restauration ----------
  /** Envoie un fichier de sauvegarde dans l'app, comme le fait le sélecteur de fichier, et confirme le remplacement. */
  async function restoreFile(backup) {
    const loaded = page.nextLoad();
    await page.run(async (backup) => {
      const dt = new DataTransfer(); dt.items.add(new File([JSON.stringify(backup)], 'sauvegarde.json', { type: 'application/json' }));
      const input = document.getElementById('importInput'); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
      window.__answer();
    }, backup);
    await loaded; await page.ready();
  }
  test('restaurer une sauvegarde de la 1.0.0 : réglage converti en v5, fiche invalide écartée ; puis « Revenir en arrière »', async () => {
    await setup({ ls: { 'cave-config-v5': DEFAULT }, records: [{ id: 'G:0:0:zzz1', pile: 0, nom: 'Avant restauration', couleur: 'rouge', ajout: 1 }] });
    await restoreFile({ app: 'ma-cave', version: 2, appVersion: '1.0.0', date: '2026-11-20T10:00:00Z',
      config: { nom: 'Cave de test', rev: 3, entree: 'fond', racks: { G: { style: 'cases', cols: 6, rows: 5, colW: [0.5, 0.7, 0.6, 0.6, 0.6, 0.6] }, IG: { style: 'cases', cols: 6, rows: 5 }, ID: { style: 'metal', cols: 36, rows: 15 }, D: { style: 'metal', cols: 36, rows: 15 } } },
      bouteilles: [{ id: 'G:1:2:abc1', pile: 0, nom: 'Margaux', couleur: 'rouge', ajout: 1 }, { id: 'ID:3:2', nom: 'Chablis', couleur: 'blanc', quantite: 2, ajout: 2 }, { id: 'zz:1:1', nom: 'Invalide', ajout: 3 }] });
    const v5 = await stored('cave-config-v5');
    assert.equal(v5.nom, 'Cave de test'); assert.equal(v5.entree, 'fond'); assert.equal(v5.rev, 4); assert.deepEqual(v5.racks.G.colW, [0.5, 0.7, 0.6, 0.6, 0.6, 0.6]);
    assert.deepEqual(JSON.parse(await signature()).map((b) => b.id), ['G:1:2:abc1', 'ID:3:2']);
    // « Revenir en arrière » : la copie prise juste avant la restauration remet l'état d'avant
    const loaded = page.nextLoad();
    await page.run(async () => {
      const B = await import('./js/backup.js'), copy = B.copiesInfo.find((c) => c.raison === 'restauration');
      window.__answer();
      B.restoreCopy(String(copy.id)); return 'ok';
    });
    await loaded; await page.ready();
    assert.deepEqual(JSON.parse(await signature()).map((b) => b.id), ['G:0:0:zzz1']); assert.equal((await stored('cave-config-v5')).nom, DEFAULT.nom);
  });

  test('restaurer une sauvegarde de cette version avec un casier ajouté : le casier, son nom et sa bouteille reviennent', async () => {
    await setup({ ls: { 'cave-config-v5': DEFAULT } });
    await restoreFile({ app: 'ma-cave', version: 2, appVersion: '1.1.0', date: '2026-12-01T10:00:00Z', config: withC5({ nom: 'Fond <b>' }),
      bouteilles: [{ id: 'C5:1:1', nom: 'Caisse de Cahors', couleur: 'rouge', quantite: 6, ajout: 1 }, { id: 'G:0:0:q1', pile: 0, nom: 'Margaux', ajout: 2 }] });
    const seen = await page.run(async () => { const S = await import('./js/scene.js'); return { racks: Object.keys(S.racks), nav: [...document.querySelectorAll('#nav button')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()) }; });
    assert.deepEqual(seen.racks, ['G', 'IG', 'ID', 'D', 'C5']); assert.deepEqual(seen.nav, ['Vue d\'ensemble', 'Casiers ▴']);
    assert.equal((await stored('cave-config-v5')).racks.C5.nom, 'Fond <b>');
    assert.deepEqual(JSON.parse(await signature()).map((b) => b.id), ['C5:1:1', 'G:0:0:q1']);
  });
});
