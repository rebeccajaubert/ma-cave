# Éditeur de cave — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dimensions de la cave réglables (largeur, longueur, hauteur sous la voûte) et casiers libres (ajouter, placer, tourner, retirer), sans réécrire aucune fiche.

**Architecture:** Le réglage passe au format v5 (`cave-config-v5`, `rev: 4`) : dimensions de la cave et, pour chaque casier (clé `G`, `IG`, `ID`, `D`, puis `C5`…), position absolue de sa face, orientation et sens des colonnes. Toute la géométrie (emprises, voûte, limites, déplacements, place libre) est pure, dans `js/lib.js`, testée. La scène dessine la cave et les casiers depuis le réglage ; l'éditeur sur la maquette quitte `scene.js` pour un nouveau module `js/layout.js`.

**Tech Stack:** JavaScript natif (modules ES), Three.js (`vendor/`), IndexedDB, `node --test`.

**Spec:** `docs/superpowers/specs/2026-11-30-editeur-de-cave-design.md`

## Global Constraints

- Branche `chantier/editeur`, worktree `../app_cave-editeur` ; ne jamais pousser ni publier sans accord ; une seule PR à la fin, pas de Release.
- Aucune fiche réécrite par la mise à jour ; identifiants `K:c:r` / `K:c:r:u` inchangés ; clé de casier `[A-Z][A-Z0-9]{0,5}`.
- `cave-config-v4` n'est jamais écrit ni effacé ; lecture v5 → v4 → v3 → v2.
- `scene.js` n'importe que `data.js` et `util.js` (et `lib.js`, `vendor/`) ; aucun module ne réassigne une variable d'un autre ; `tests/undeclared.test.js` jamais désactivé.
- Tout nom de casier (tapé par l'utilisateur) passe par `esc()` avant d'entrer dans du HTML.
- Safari iOS 15+ : pas de `structuredClone`, `Array.prototype.at`, `findLast`, `Object.hasOwn`.
- Constantes : passage 0,60 m ; profondeur de casier 0,40 m ; porte 1,00 m × 0,60 m ; marge sous la voûte 0,10 m ; mur droit ≥ 0,30 m ; flèche de voûte ≥ 0,30 m ; pas 0,10 m ; largeur 1,5–10 m, longueur 1,5–30 m, hauteur 1,6–6 m ; casier ≤ 8 m de long, ≤ 2,40 m de haut ; 12 casiers au plus à l'ajout, au moins 1.
- Défaut : largeur 5,20, longueur 6,60, hauteur 3,34 ; `G` (`px −2.2, dir '+x', flip false`), `IG` (`−0.5, '-x', true`), `ID` (`0.5, '+x', false`), `D` (`2.2, '-x', true`), `pz 0`.
- Textes en français, gros boutons (≥ 44 px), commentaires en français, JSDoc sur les exports ; `CHANGELOG.md` sous `## [Non publié]` sans changer le numéro ; README à jour ; nouveau fichier dans `APP_FILES` et dans la table d'import d'`index.html`.

## Review Focus

1. **Premier lancement du père** (seulement `cave-config-v4`) : le réglage est lu (pas de réinitialisation « 0.2.0 » en alvéoles), maquette identique, toutes les bouteilles visibles. → test `readStoredConfig` (tâche 2) et essai réel (tâche 8).
2. **Nom de casier contenant `<`, `"`, `&`** : affiché tel quel partout (bloc du réglage, barre du bas, liste, fiche, « Gérer »), jamais interprété. → test d'échappement des écrans (tâche 7, essai) et `grep` des usages de `rackName`.
3. **Quitter l'éditeur autrement** (bouton de la barre du bas, menu) après avoir ajouté un casier : rien d'écrit, le casier provisoire disparaît. → étape de vérification tâche 6.
4. **« Appliquer » qui agrandit un casier au point qu'il ne tient plus** : refusé avec le nom du casier, rien d'écrit. → test `stepProblem` sur un casier allongé (tâche 3) et essai (tâche 7).
5. **Casier tourné qui contient des bouteilles** : chaque bouteille reste dans sa case, toucher une place ouvre la bonne fiche, le numéro de colonne de la fiche correspond. → test `colNumber` après rotation (tâche 4) et essai (tâche 8).

---

### Task 1: Principes de relecture dans l'agent `code-reviewer`

**Files:**
- Modify: `.claude/agents/code-reviewer.md` (section « Méthode » et « Format de réponse »)

- [ ] **Step 1: Ajouter une section « Principes » avant « Méthode »**, texte exact :

```markdown
## Principes (demandés par l'utilisatrice, à appliquer à chaque relecture)
1. Dis d'abord si le changement **améliore la santé globale du code** : oui / non, en une phrase.
2. **Sépare les vrais problèmes** (Bloquant, Important) **des remarques de style facultatives** (Suggestions).
3. **La conception avant les détails** : est-ce la bonne approche ? Un défaut d'approche passe avant toute remarque de ligne.
4. **Un test manquant est bloquant**, pas un détail : toute logique pure nouvelle ou modifiée sans test dans `tests/` est « Bloquant ».
5. **Pas de perfectionnisme** : « mieux qu'avant » suffit, pas « parfait ». Ne bloque pas pour ce qui serait seulement plus élégant.
```

- [ ] **Step 2: Format de réponse** : remplacer la ligne « **Verdict** : une phrase. » par « **Santé du code** : améliorée oui / non, une phrase (principe 1). » suivie de « **Approche** : la bonne ? une phrase (principe 3). » ; dans « Tests et docs » de la liste de contrôle, ajouter « (absence = Bloquant, principe 4) ».

- [ ] **Step 3: Commit** — `git add .claude/agents/code-reviewer.md && git commit -m "Relecture : cinq principes dans l'agent code-reviewer"`

---

### Task 2: Réglage v5 — clés, identifiants, conversion, noms, colonnes

**Files:**
- Modify: `js/lib.js` (sections « Casiers et emplacements », « Dimensions de la cave », fin de fichier pour `colNumber`/noms)
- Create: `tests/editeur-config.test.js`
- Modify: `tests/lib.test.js` (tests `isValidId`, `normalizeConfig` défauts/bornes/v1/v3, `rackLimits`), `tests/rangement.test.js` (supprimer les tests de `x`/`z` décalés, `layoutConfig`, `stepOffset`, `mirrorRack`/`rackOrderFromEntrance` ; garder `caveLength`, `straightWallHeight`, `colNumber` réécrit)

**Interfaces:**
- Produces (tous exportés de `js/lib.js`) :
  - `CONFIG_REV = 4`, `CONFIG_KEYS = ['cave-config-v5', 'cave-config-v4', 'cave-config-v3', 'cave-config-v2']`
  - `LEGACY_RACKS = ['G', 'IG', 'ID', 'D']` (remplace `RACK_ORDER`, qui disparaît : un `grep RACK_ORDER js/` vide prouve que tout est passé au générique)
  - `RACK_DEPTH = 0.4`, `BASE = 0.12` (déplacé de `scene.js`, qui le réexporte), `CAVE_LIMITS = { largeur: [1.5, 10], longueur: [1.5, 30], hauteur: [1.6, 6] }`, `MAX_RACKS = 12`
  - `isValidId(id: string): boolean` — `/^[A-Z][A-Z0-9]{0,5}:\d+:\d+(:[a-z0-9]+)?$/`
  - `normalizeConfig(c: any): Config` — `Config = { nom, rev: 4, entree: 'avant'|'fond', prochain: number, cave: { largeur, longueur, hauteur }, racks: { [k]: Rack } }`, `Rack = { style, cols, rows, colW?, rowH?, px, pz, dir: '+x'|'-x'|'+z'|'-z', flip: boolean, nom? }`
  - `readStoredConfig(getItem: (k: string) => string|null): { raw: string|null, key: string|null }` — premier `CONFIG_KEYS` non vide
  - `rackLimits(style: string): { cols, rows }` — `floor(8 / w)`, `floor(2.4 / h)`
  - `newRackKey(config: Config, ids: string[]): string`
  - `rackLabel(config: Config, k: string): string` — `nom` s'il existe ; sinon nom d'origine de `G/IG/ID/D` vu depuis l'entrée (gauche/droite échangés au fond) ; sinon `k`
  - `racksFromEntrance(config: Config): string[]`
  - `colNumber(rack: Rack, c: number, entree): number`, `colIndex(rack: Rack, n: number, entree): number`, `colOrigin(rack: Rack): 'entree'|'gauche'`
  - `parseMeters(s: string): number|null` — « 5,3 », « 5.30 », « 5,3 m » → 5.3 ; illisible → null

- [ ] **Step 1: Écrire les tests** dans `tests/editeur-config.test.js` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG, isValidId, readStoredConfig, newRackKey, rackLabel, racksFromEntrance,
  colNumber, colIndex, colOrigin, parseMeters, rackLimits, caveLength, straightWallHeight, rackGrid } from '../js/lib.js';

test('défaut : la cave de Verdelot, aux dimensions d\'aujourd\'hui', () => {
  const c = normalizeConfig(null);
  assert.equal(c.rev, 4); assert.equal(c.prochain, 5);
  assert.deepEqual(c.cave, { largeur: 5.2, longueur: 6.6, hauteur: 3.34 });
  assert.deepEqual(Object.keys(c.racks), ['G', 'IG', 'ID', 'D']);
  assert.deepEqual([c.racks.G.px, c.racks.G.pz, c.racks.G.dir, c.racks.G.flip], [-2.2, 0, '+x', false]);
  assert.deepEqual([c.racks.IG.px, c.racks.IG.dir, c.racks.IG.flip], [-0.5, '-x', true]);
  assert.deepEqual([c.racks.ID.px, c.racks.ID.dir, c.racks.ID.flip], [0.5, '+x', false]);
  assert.deepEqual([c.racks.D.px, c.racks.D.dir, c.racks.D.flip], [2.2, '-x', true]);
  assert.deepEqual(normalizeConfig(c), c);   // stable
});

test('ancien réglage (v4) : positions absolues et dimensions qu\'il a aujourd\'hui', () => {
  const v4 = { rev: 3, entree: 'fond', racks: { G: { style: 'cases', cols: 6, rows: 5, x: 0.3, z: 1.2 }, IG: { style: 'cases', cols: 6, rows: 5, x: 0.2 }, ID: { style: 'metal', cols: 36, rows: 15, x: 0.2 }, D: { style: 'metal', cols: 36, rows: 15, z: -2 } } };
  const c = normalizeConfig(v4);
  assert.equal(c.entree, 'fond');
  assert.deepEqual([c.racks.G.px, c.racks.G.pz], [-1.9, 1.2]);
  assert.deepEqual([c.racks.IG.px, c.racks.ID.px, c.racks.D.px, c.racks.D.pz], [-0.3, 0.7, 2.2, -2]);
  const W = (k) => rackGrid(c.racks[k]).W;
  const len = caveLength([{ W: W('G'), z: 1.2, island: false }, { W: W('IG'), z: 0, island: true }, { W: W('ID'), z: 0, island: true }, { W: W('D'), z: -2, island: false }]);
  assert.equal(c.cave.largeur, 5.2); assert.ok(Math.abs(c.cave.longueur - len) < 0.005);
  // hauteur d'aujourd'hui : mêmes points que wallHeight() de scene.js (îlot : max(face, dos) et +4 cm)
  const sw = straightWallHeight(2.6, [{ x: 1.9, top: 0.12 + 1.9 }, { x: 0.3, top: 0.12 + 1.9 + 0.04 }, { x: 0.7, top: 0.12 + 1.65 + 0.04 }, { x: 2.2, top: 0.12 + 1.65 }]);
  assert.equal(c.cave.hauteur, Math.ceil((2.6 + sw) * 100 - 1e-9) / 100);
  assert.equal(c.racks.G.x, undefined); assert.equal(c.racks.G.z, undefined);   // anciens décalages non réécrits
  assert.deepEqual(normalizeConfig(c), c);
});

test('rev 4 : un casier retiré n\'est pas recréé ; aucun casier n\'est jeté', () => {
  const c = normalizeConfig({ ...DEFAULT_CONFIG, racks: { D: DEFAULT_CONFIG.racks.D, C7: { style: 'alveoles', cols: 5, rows: 3, px: 0, pz: 40, dir: '+z', flip: false, nom: 'Fond' } } });
  assert.deepEqual(Object.keys(c.racks), ['D', 'C7']);
  assert.equal(c.racks.C7.pz, 3.3);   // borné dans la cave, pas supprimé
  assert.equal(c.racks.C7.nom, 'Fond');
});

test('isValidId : anciennes et nouvelles clés', () => {
  for (const id of ['G:0:0', 'IG:3:2:k9f', 'C5:0:1', 'C10:3:2:abc1']) assert.ok(isValidId(id), id);
  for (const id of ['g:0:0', 'ABCDEFG:0:0', 'C5:x:1', '5C:0:0', 'C5:0']) assert.ok(!isValidId(id), id);
});

test('readStoredConfig : v5, sinon v4, v3, v2', () => {
  const store = (o) => (k) => (k in o ? o[k] : null);
  assert.deepEqual(readStoredConfig(store({ 'cave-config-v4': 'A' })), { raw: 'A', key: 'cave-config-v4' });
  assert.deepEqual(readStoredConfig(store({ 'cave-config-v4': 'A', 'cave-config-v5': 'B' })), { raw: 'B', key: 'cave-config-v5' });
  assert.deepEqual(readStoredConfig(store({})), { raw: null, key: null });
  assert.deepEqual(readStoredConfig(() => { throw new Error('bloqué'); }), { raw: null, key: null });
});

test('newRackKey : jamais réutilisée, y compris d\'après les fiches', () => {
  assert.equal(newRackKey(normalizeConfig(null), []), 'C5');
  const c = { ...normalizeConfig(null), prochain: 6, racks: { C5: {}, C9: {} } };
  assert.equal(newRackKey(c, []), 'C10');
  assert.equal(newRackKey(normalizeConfig(null), ['C12:0:0', 'G:1:1']), 'C13');
});

test('rackLabel : nom tapé, sinon nom d\'origine vu depuis l\'entrée', () => {
  const c = normalizeConfig(null);
  assert.equal(rackLabel(c, 'G'), 'Mur gauche'); assert.equal(rackLabel({ ...c, entree: 'fond' }, 'G'), 'Mur droit');
  assert.equal(rackLabel({ ...c, racks: { ...c.racks, G: { ...c.racks.G, nom: 'Cave <1>' } } }, 'G'), 'Cave <1>');   // texte brut : esc() à l'affichage
});

test('racksFromEntrance : de gauche à droite pour qui entre', () => {
  const c = normalizeConfig(null);
  assert.deepEqual(racksFromEntrance(c), ['G', 'IG', 'ID', 'D']);
  assert.deepEqual(racksFromEntrance({ ...c, entree: 'fond' }), ['D', 'ID', 'IG', 'G']);
});

test('colNumber : en long 1 = près de l\'entrée ; en travers 1 = à gauche face au casier ; aller-retour', () => {
  const { G, D } = normalizeConfig(null).racks;
  assert.equal(colNumber(G, 0, 'avant'), 1); assert.equal(colNumber(G, 0, 'fond'), 6);
  assert.equal(colNumber(D, 0, 'avant'), 1);
  const across = { ...G, dir: '+z', flip: false }, acrossF = { ...G, dir: '-z', flip: true };
  assert.equal(colNumber(across, 0, 'avant'), 1); assert.equal(colNumber(acrossF, 0, 'fond'), 6);
  assert.equal(colNumber({ ...G, dir: '-x' }, 0, 'avant'), 6);   // G après deux quarts de tour : colonne 0 au fond
  for (const r of [G, D, across, acrossF, { ...D, dir: '+z' }]) for (const e of ['avant', 'fond']) for (const c of [0, 2, 5])
    assert.equal(colIndex(r, colNumber(r, c, e), e), c);
  assert.equal(colOrigin(G), 'entree'); assert.equal(colOrigin(across), 'gauche');
});

test('parseMeters et rackLimits', () => {
  assert.equal(parseMeters('5,3'), 5.3); assert.equal(parseMeters(' 5.30 m'), 5.3); assert.equal(parseMeters('abc'), null);
  assert.deepEqual(rackLimits('metal'), { cols: 88, rows: 21 }); assert.deepEqual(rackLimits('cases'), { cols: 13, rows: 6 });
});
```

- [ ] **Step 2: Lancer** `node --test tests/editeur-config.test.js` — attendu : échecs (exports manquants).

- [ ] **Step 3: Implémenter dans `js/lib.js`.** Conversion d'un réglage `rev < 4` (ou sans `px` numérique) : places d'origine `{ G: [-2.2, '+x', false], IG: [-0.5, '-x', true], ID: [0.5, '+x', false], D: [2.2, '-x', true] }`, `px = base + x` (ancien `x`, `ilotX` pour l'îlot, mêmes bornes et même règle « un mur ne recule pas » qu'aujourd'hui), `pz = z` (borné ±4 comme aujourd'hui) ; casier d'origine absent → défaut. Dimensions absentes : `largeur 5.2`, `longueur = caveLength(...)` (arrondi au cm supérieur), `hauteur = ceilCm(2.6 + straightWallHeight(2.6, points d'aujourd'hui))` avec les mêmes points que `wallHeight()` de `scene.js` (face pour les murs, max(face, dos) et +0,04 pour l'îlot). `rev ≥ 4` : casiers tels quels (clés valides seulement), `px`/`pz` bornés à ±largeur/2, ±longueur/2, `dir` invalide → `'+x'`, `flip` booléen, `nom` coupé à 30 caractères (vide → absent). `prochain = max(5, prochain lu)`. `DEFAULT_CONFIG` écrit dans le nouveau format ; `LEGACY_CONFIG` reste dans l'ancien (converti à la lecture). Sens des colonnes : avec `n` la normale de `dir`, l'index croît vers `(n.z, −n.x)` si `flip` est faux, vers `(−n.z, n.x)` sinon ; `colNumber` en long compare ce sens à l'entrée (`+z` devant), en travers vaut `c + 1` si l'index croît vers la droite de qui regarde (`flip` faux), sinon `cols − c`. `racksFromEntrance` : tri par abscisse du centre d'emprise (× −1 au fond), puis par distance à l'entrée. Supprimer `RACK_ORDER`, `mirrorRack`, `rackOrderFromEntrance`, `layoutConfig`, `stepOffset`, `RACK_Z_MAX`, `RACK_X_MAX` seulement à la tâche 6 (quand plus aucun module ne les importe).

- [ ] **Step 4: Mettre à jour `tests/lib.test.js` et `tests/rangement.test.js`** selon « Files » ci-dessus ; lancer `npm test` — attendu : tous les tests de `lib`/`rangement`/`editeur-config` passent (l'interface peut être cassée jusqu'à la tâche 7 ; `undeclared` doit passer).

- [ ] **Step 5: Commit** — `git commit -am "Réglage v5 : clés libres, positions absolues, dimensions (lib)"` (ajouter le nouveau test avec `git add`).

---

### Task 3: Géométrie et limites

**Files:**
- Modify: `js/lib.js` (nouvelle section « Géométrie de la cave et limites ») ; supprimer `layoutOk`, `layoutProblem`, `layoutMargins` (et `stepProblem` est remplacé, même nom, nouvelle signature)
- Create: `tests/editeur-limites.test.js` ; supprimer de `tests/rangement.test.js` les tests `layoutOk`, `layoutProblem`, ancien `stepProblem`, « un mur ne peut pas être enregistré dans la voûte » (cas couvert par « dehors »)

**Interfaces:**
- Consumes: `Config`, `Rack`, `rackGrid`, `rackLabel` (tâche 2)
- Produces:
  - `footprint(rack: Rack): Rect` et `passageZone(rack: Rack): Rect`, `Rect = { x0, x1, z0, z1 }`
  - `vault(config: Config): { a, s, rise }` — `a = largeur/2`, `s` = hauteur du mur droit, `rise = hauteur − s`
  - `ceilingAt(config: Config, x: number): number`
  - `layoutProblems(config: Config): Problem[]` (dans l'ordre : dehors, chevauchement, passage, porte, voûte ; puis ordre des casiers), `Problem = { kind: 'dehors'|'chevauchement'|'passage'|'porte'|'voute', keys: string[], amount: number }` (`keys` triées ; `amount > 0`)
  - `stepProblem(before: Config, after: Config): Problem|null` — premier problème de `after` absent de `before` (même `kind` + `keys`) ou dont `amount` a grandi de plus de 1e-6
  - `problemText(p: Problem, config: Config): string`

- [ ] **Step 1: Écrire les tests** (`tests/editeur-limites.test.js`). Aide commune : `const base = normalizeConfig(null); const withRack = (k, r, over = {}) => normalizeConfig({ ...base, ...over, racks: { ...base.racks, [k]: r } });`.

```js
test('footprint / passageZone : quatre orientations', () => {
  assert.deepEqual(footprint(base.racks.G), { x0: -2.6, x1: -2.2, z0: -1.8, z1: 1.8 });
  assert.deepEqual(passageZone(base.racks.G), { x0: -2.2, x1: -1.6, z0: -1.8, z1: 1.8 });
  const B = { style: 'alveoles', cols: 10, rows: 3, px: -1.2, pz: -2.9, dir: '+z', flip: false };
  assert.deepEqual(footprint(B), { x0: -2.2, x1: -0.2, z0: -3.3, z1: -2.9 });
  assert.deepEqual(passageZone({ ...B, dir: '-z' }), { x0: -2.2, x1: -0.2, z0: -3.5, z1: -2.9 });   // face tournée vers le fond
});
test('défaut et anciens réglages convertis : aucun problème', () => {
  assert.deepEqual(layoutProblems(base), []);
  assert.deepEqual(layoutProblems(normalizeConfig({ rev: 3, entree: 'fond', racks: { G: { style: 'cases', cols: 6, rows: 5, x: 0.3, z: 1.2 }, IG: { style: 'cases', cols: 6, rows: 5, x: 0.2 }, ID: { style: 'metal', cols: 36, rows: 15, x: 0.2 }, D: { style: 'metal', cols: 36, rows: 15, z: -2 } } })), []);
  assert.ok(Math.abs(vault(base).s - 0.74) < 1e-9); assert.ok(Math.abs(vault(base).rise - 2.6) < 1e-9);   // demi-cercle d'aujourd'hui
});
test('chaque limite', () => {
  const kinds = (c) => layoutProblems(c).map((p) => `${p.kind}:${p.keys.join('+')}`);
  assert.ok(kinds({ ...base, racks: { ...base.racks, IG: { ...base.racks.IG, px: 0 } } }).includes('chevauchement:ID+IG'));
  assert.ok(kinds({ ...base, racks: { ...base.racks, G: { ...base.racks.G, px: -2.8 } } }).includes('dehors:G'));
  assert.ok(kinds({ ...base, racks: { ...base.racks, G: { ...base.racks.G, px: -1.0 } } }).some((k) => k.startsWith('passage:') && k.includes('G')));
  assert.ok(kinds(withRack('C5', { style: 'alveoles', cols: 5, rows: 3, px: 0, pz: 2.9, dir: '-z', flip: false })).includes('porte:C5'));
  assert.ok(kinds({ ...base, cave: { ...base.cave, hauteur: 2.0 } }).includes('voute:G'));
});
test('coins en L : un passage peut buter sur 40 cm contre un casier perpendiculaire, à son bout seulement', () => {
  const A = { style: 'alveoles', cols: 30, rows: 5, px: -2.2, pz: -0.3, dir: '+x', flip: false };   // z de −3,3 à 2,7
  const B = { style: 'alveoles', cols: 10, rows: 3, px: -1.2, pz: -2.9, dir: '+z', flip: false };   // contre le mur du fond
  assert.deepEqual(layoutProblems({ ...base, racks: { A, B } }), []);
  assert.ok(layoutProblems({ ...base, racks: { A, B: { ...B, pz: -2.5 } } }).some((p) => p.kind === 'passage'));
});
test('stepProblem : refuse de créer ou d\'aggraver, permet de réparer', () => {
  const bad = { ...base, racks: { ...base.racks, IG: { ...base.racks.IG, px: 0 } } };
  assert.equal(stepProblem(base, bad).kind, 'chevauchement');
  assert.equal(stepProblem(bad, { ...bad, racks: { ...bad.racks, IG: { ...bad.racks.IG, px: 0.1 } } }).kind, 'chevauchement');   // pire
  assert.equal(stepProblem(bad, { ...bad, racks: { ...bad.racks, IG: { ...bad.racks.IG, px: -0.1 } } }), null);   // mieux
  const longer = normalizeConfig({ ...base, racks: { ...base.racks, G: { ...base.racks.G, cols: 13 } } });   // 7,8 m dans 6,6 m
  assert.equal(stepProblem(base, longer).kind, 'dehors');
});
test('problemText nomme le casier', () => {
  assert.match(problemText({ kind: 'dehors', keys: ['G'], amount: 0.1 }, base), /« Mur gauche » sortirait de la cave/);
  assert.match(problemText({ kind: 'passage', keys: ['G'], amount: 0.1 }, base), /60 cm de passage devant « Mur gauche »/);
});
```

- [ ] **Step 2: Lancer** `node --test tests/editeur-limites.test.js` — attendu : échec.

- [ ] **Step 3: Implémenter.** Emprise : longueur `rackGrid(rack).W` centrée sur `(px, pz)` perpendiculairement à la normale, 0,40 m derrière la face. Voûte : points vérifiés = les deux extrémités en x de l'emprise, en écartant pour un casier en long (`dir` ±x) celles à moins de 1 cm d'un mur latéral ; hauteur à vérifier `t = BASE + H + 0,10` ; avec `f = √(1 − (x/a)²)`, besoin `(t − hauteur·f)/(1 − f)` (`f ≈ 1` : besoin `−∞` si `t ≤ hauteur`) ; `s = max(0,30, hauteur − a, besoins)` borné à `hauteur − 0,30` ; problème « voûte » si `t > (hauteur − 0,30) + 0,30·f`, `amount` = l'écart. Mesures : dehors = dépassement maximal ; chevauchement / porte = plus petit des deux recouvrements (x, z) ; passage = profondeur manquante (selon la normale) ; exception des coins : casier perpendiculaire dont le recouvrement, mesuré le long du casier, tient dans les 0,40 m d'un bout de la zone. Porte : `x ∈ [−0,5 ; 0,5]`, 0,60 m depuis le mur d'entrée (`+longueur/2` devant, `−longueur/2` au fond). Toucher (recouvrement ≤ 1e-6) n'est jamais un problème. Messages : `Le casier « X » sortirait de la cave` ; `« X » et « Y » se chevaucheraient` ; `Il faut garder 60 cm de passage devant « X »` ; `« X » boucherait l'entrée` ; `« X » toucherait la voûte`.

- [ ] **Step 4: Lancer** `npm test` — attendu : PASS.

- [ ] **Step 5: Commit** — `git commit -m "Limites générales : dehors, chevauchement, passage, porte, voûte (lib)"`

---

### Task 4: Opérations de l'éditeur (déplacer, tourner, dimensions, dos à dos, place libre)

**Files:**
- Modify: `js/lib.js`
- Create: `tests/editeur-operations.test.js`

**Interfaces:**
- Consumes: tâches 2–3
- Produces (toutes renvoient une **copie** ; jamais de mutation) :
  - `moveRacks(config, keys: string[], axis: 'x'|'z', dir: 1|-1): Config` — pas de 0,10 m dit depuis l'entrée (comme `layoutStep` aujourd'hui : `z`, +1 = vers l'entrée ; `x`, +1 = vers la droite de qui entre)
  - `rotateRacks(config, keys: string[]): Config` — quart de tour `'+x'→'+z'→'-x'→'-z'→'+x'` autour du centre des emprises réunies, au centimètre, `flip` inchangé
  - `resizeCave(config, dim: 'largeur'|'longueur'|'hauteur', delta: number): Config` — bornes `CAVE_LIMITS` ; règles « contre un mur, on suit le mur ; seul le mur du fond bouge »
  - `backPartner(config, k: string): string|null` — normale opposée, dos à moins de 0,30 m, recouvrement le long
  - `findFreeSpot(config, rack: Rack, key: string): { px, pz, dir }|null` — ordre : mur gauche (pour qui entre, face vers le centre), mur droit, mur du fond (face vers l'entrée), puis toute la cave ; le long d'un mur, du côté de l'entrée vers le fond ; pas de 0,10 m ; accepté si aucun problème ne mentionne `key`

- [ ] **Step 1: Écrire les tests** :

```js
test('moveRacks : dit depuis l\'entrée', () => {
  assert.equal(moveRacks(base, ['G'], 'z', 1).racks.G.pz, 0.1);
  assert.equal(moveRacks({ ...base, entree: 'fond' }, ['G'], 'z', 1).racks.G.pz, -0.1);
  assert.deepEqual([moveRacks(base, ['IG', 'ID'], 'x', 1).racks.IG.px, moveRacks(base, ['IG', 'ID'], 'x', 1).racks.ID.px], [-0.4, 0.6]);
  assert.equal(base.racks.G.pz, 0);   // pas de mutation
});
test('rotateRacks : quart de tour, colonne 0 reste au même bout, deux casiers dos à dos restent dos à dos', () => {
  const r1 = rotateRacks(base, ['G']); assert.equal(r1.racks.G.dir, '+z'); assert.equal(r1.racks.G.flip, false);
  const r4 = [1, 2, 3, 4].reduce((c) => rotateRacks(c, ['G']), base); assert.deepEqual(r4.racks.G, base.racks.G);
  const island = rotateRacks(base, ['IG', 'ID']); assert.equal(backPartner(island, 'IG'), 'ID');
  assert.equal(colNumber(rotateRacks(rotateRacks(base, ['G']), ['G']).racks.G, 0, 'avant'), 6);
});
test('resizeCave : les casiers contre un mur le suivent ; seul le mur du fond bouge', () => {
  const w = resizeCave(base, 'largeur', 0.1);
  assert.deepEqual([w.cave.largeur, w.racks.G.px, w.racks.D.px, w.racks.IG.px], [5.3, -2.25, 2.25, -0.5]);
  assert.deepEqual(layoutProblems(resizeCave(base, 'largeur', -0.1)), []);
  assert.equal(resizeCave(base, 'longueur', 0.2).racks.G.pz, 0.1);                       // l'entrée (devant) ne bouge pas
  assert.equal(resizeCave({ ...base, entree: 'fond' }, 'longueur', 0.2).racks.G.pz, -0.1);
  const far = { ...base, racks: { ...base.racks, C5: { style: 'alveoles', cols: 5, rows: 3, px: 0, pz: -2.9, dir: '+z', flip: false } } };
  assert.equal(resizeCave(far, 'longueur', 0.2).racks.C5.pz, -3.0);                       // contre le mur du fond : il suit
  assert.equal(resizeCave(base, 'hauteur', 0.1).racks.G.px, -2.2);
  assert.equal(resizeCave({ ...base, cave: { ...base.cave, largeur: 10 } }, 'largeur', 0.1).cave.largeur, 10);   // borne
});
test('backPartner : les deux côtés de l\'îlot', () => {
  assert.equal(backPartner(base, 'IG'), 'ID'); assert.equal(backPartner(base, 'ID'), 'IG'); assert.equal(backPartner(base, 'G'), null);
});
test('findFreeSpot : contre le mur gauche d\'abord, côté entrée ; null s\'il n\'y a pas de place', () => {
  const r = { style: 'alveoles', cols: 5, rows: 3, flip: false };
  const p = findFreeSpot(base, r, 'C5');
  assert.deepEqual([p.px, p.dir], [-2.2, '+x']); assert.ok(p.pz > 1.8);
  assert.deepEqual(layoutProblems({ ...base, racks: { ...base.racks, C5: { ...r, ...p } } }), []);
  assert.equal(findFreeSpot(base, { ...r, cols: 40 }, 'C5'), null);   // 8 m : ne tient nulle part
});
```

- [ ] **Step 2: Lancer** — attendu : échec. **Step 3: Implémenter** (contre un mur = emprise à ≤ 1 cm ; longueur : décalage `±delta/2` de tous les casiers vers l'entrée, puis ceux contre le mur du fond suivent ce mur). **Step 4: Lancer** `npm test` — PASS. **Step 5: Commit** — `git commit -m "Éditeur : déplacer, tourner, dimensions, dos à dos, place libre (lib)"`

---

### Task 5: Réglage enregistré (v5), démarrage, sauvegardes, « Annuler » du retrait

**Files:**
- Modify: `js/data.js` (`CONFIG_KEY = 'cave-config-v5'`, `loadConfig` via `readStoredConfig`, `rackName`, `colNo`, `colIdx`, `writeConfig`)
- Modify: `js/app.js:20-24` (`hasStoredConfig` via `readStoredConfig`), et au démarrage : proposer l'annulation d'un retrait de casier
- Modify: `js/backup.js` (rien d'autre que `CONFIG_KEY` ; vérifier que la restauration écrit `normalizeConfig(d.config)` en v5 et remet l'ancienne v5 en cas d'échec)

**Interfaces:**
- Produces (`js/data.js`) : `writeConfig(cfg: object): void` (normalise puis `localStorage.setItem(CONFIG_KEY, …)` ; laisse remonter l'exception) ; `rackName(k) = rackLabel(config, k)` ; `colNo(k, c) = colNumber(config.racks[k], c, config.entree)` ; `colIdx(k, n)` ; `UNDO_CONFIG_KEY = 'cave-config-annuler'` (sessionStorage : `{ label, previous }`).
- Produces (`js/app.js`) : au démarrage, si `sessionStorage[UNDO_CONFIG_KEY]` existe : le retirer, puis `offerUndoAction(label, run)` où `run` écrit `previous` dans `CONFIG_KEY` et recharge.

- [ ] **Step 1:** Remplacer les lectures directes de clés par `readStoredConfig((k) => localStorage.getItem(k))` dans `data.js` et `app.js` ; `grep -n "cave-config-v" js/` ne doit plus montrer que `data.js` (clé d'écriture) et `lib.js` (`CONFIG_KEYS`).
- [ ] **Step 2:** Remplacer chaque `localStorage.setItem(CONFIG_KEY, …)` de `scene.js`, `sheet.js`, `app.js`, `backup.js` par `writeConfig(…)` (même gestion d'erreur qu'aujourd'hui à chaque endroit).
- [ ] **Step 3: Vérifier** : `npm test` PASS (dont `undeclared`).
- [ ] **Step 4: Commit** — `git commit -am "Réglage enregistré en v5, lu depuis v4 sans rien réécrire"`

---

### Task 6: Scène générique et éditeur sur la maquette (`js/layout.js`)

**Files:**
- Modify: `js/scene.js` (géométrie, casiers, sections « Changer la disposition » déplacées)
- Create: `js/layout.js` (éditeur : sous-modes, bandeau, Annuler / Enregistrer)
- Modify: `index.html` (`#layoutBar` : lignes `entree`, `dimensions`, `casiers` ; `<nav>` réduit à « Vue d'ensemble » ; table d'import + `layout.js`), `css/style.css` (lignes du bandeau, liste de casiers), `version.js` (`APP_FILES` + `js/layout.js`), `js/util.js` (carte des modules), `js/app.js` (importer `layout.js` pour qu'il s'initialise)
- Modify: `js/lib.js` (supprimer `RACK_ORDER`, `mirrorRack`, `rackOrderFromEntrance`, `layoutConfig`, `stepOffset`, `RACK_Z_MAX`, `RACK_X_MAX` et leurs tests restants)

**Interfaces:**
- Consumes: tâches 2–5.
- Produces (`js/scene.js`, qui n'importe toujours que `data.js`, `util.js`, `lib.js`, `vendor/`) :
  - `shown: Config` (copie de travail ; égale à `config` hors réglage), `setShown(cfg: Config): void` (remplace la copie et redessine : cave, voûte, création/suppression des maillages de casiers ajoutés/retirés, positions, rotations, étiquettes)
  - `racks: { [k]: RackMesh }` (clés = `Object.keys(shown.racks)`), `layoutMode`, `setLayoutMode(v: object|null): void`, `paintChosen(keys: string[]): void` (meubles en or)
  - `BASE` réexporté de `lib.js`
- Produces (`js/layout.js`) : `startLayout(kind: 'entree'|'dimensions'|'casiers', opts?: { add?: { key: string, rack: Rack } }): void`, `endLayout(save: boolean): void`, `layoutPick(k: string): void` (pour `touch.js`)
- Orientation des maillages : `rotation.y` = `'+x'` π/2, `'-x'` −π/2, `'+z'` 0, `'-z'` π ; `flip` du réglage (plus de constante par clé).

- [ ] **Step 1: Scène générique.** Sol `largeur × longueur` ; voûte d'après `vault(shown)` (mur droit `s`, demi-ellipse `a` × `rise`) ; `fitDist` avec `hypot(largeur/2, longueur/2)` ; casiers construits pour chaque clé de `shown.racks` ; `rk` = `config.racks` pour les autres modules ; boucles sur `RACK_ORDER` remplacées par `Object.keys(racks)`.
- [ ] **Step 2: `js/layout.js`.** Reprend `startLayout`/`layoutStep`/`layoutEntree`/`endLayout` et le gestionnaire de `#layoutBar` : chaque appui calcule `next` avec les opérations de la tâche 4, `p = stepProblem(shown, next)` ; si `p` → `toast(problemText(p, next))`, sinon `setShown(next)`. Sous-modes : **entrée** (inchangé) ; **dimensions** (trois lignes `[−] valeur [+]`, champ texte `inputmode="decimal"` lu par `parseMeters`, `resizeCave`) ; **casiers** (texte « Touchez un casier », nom du casier choisi, ▲ ▼ ◀ ▶, **Tourner**, **Avec celui de derrière** visible si `backPartner` existe — il bascule la sélection entre le casier seul et la paire —, bouton **Liste** qui affiche une rangée de boutons de noms, `esc()`). Ajout (`opts.add`) : le casier est mis dans `shown` dès l'ouverture, choisi ; *Annuler* et toute sortie (barre du bas, menu) l'enlèvent. *Enregistrer* : `writeConfig({ ...shown, prochain: … })` puis `location.reload()` ; échec d'écriture : toast, le mode reste ouvert.
- [ ] **Step 3:** `npm test` — PASS (`undeclared` compris ; `grep -n "RACK_ORDER\|mirrorRack\|rackOrderFromEntrance" js/` vide).
- [ ] **Step 4: Vérifier dans le navigateur** (`npm run serve` dans le worktree, `http://localhost:8765/?debug`, format iPhone 375 × 812, cache forcé) : la cave par défaut est identique à `main` (capture avant/après) ; *Les dimensions* : largeur −/+ (murs suivent), longueur (l'entrée reste), hauteur (voûte s'aplatit), saisie « 5,5 » ; *Les casiers* : choisir, ▲ ▼ ◀ ▶, Tourner ×4 revient au départ, îlot « Avec celui de derrière », message de limite qui nomme le casier ; sortir par la barre du bas = Annuler. Console sans erreur.
- [ ] **Step 5: Commit** — `git add js/layout.js && git commit -am "Scène générique et éditeur sur la maquette : dimensions et casiers"`

---

### Task 7: Écrans — Rangement (nom, ajouter, retirer), barre du bas, gestes, recherche

**Files:**
- Modify: `js/menu.js` (`showConfig` : champ Nom, Retirer, + Ajouter un casier ; `showAddRack` ; `showRackBottles` ; `confirmConfigChange` générique ; `showLayoutMenu` : L'entrée / Les dimensions / Les casiers ; `layoutSummary` ; textes « depuis l'entrée » → `colOrigin`)
- Modify: `js/sheet.js` (actions `rack-add`, `rack-add-place`, `rack-remove`, `open-rack`, `layout-dimensions`, `layout-casiers` ; soumission de `configForm` générique avec `stepProblem` ; contrôle « changements non appliqués » générique)
- Modify: `js/search.js` (barre du bas générée : ≤ 4 casiers un bouton chacun, sinon « Casiers ▴ » ; écoute `cave-racks`), `js/touch.js` (cibles = tous les casiers ; en mode casiers, toucher = `layoutPick`), `js/cases.js` (`locText`/`locShort` : `esc(rackName(k))`, origine des colonnes), `js/demo.js` (`Object.keys(config.racks)`)

**Interfaces:**
- Consumes: `newRackKey`, `findFreeSpot`, `stepProblem`, `problemText`, `recordsIn`, `MAX_RACKS`, `startLayout(kind, { add })`, `writeConfig`, `UNDO_CONFIG_KEY`, `choose()` (util)

- [ ] **Step 1: Rangement.** Bloc de chaque casier : champ `name="${k}_nom"` (`value="${esc(nom)}"`, placeholder = nom automatique, `maxlength="30"`), bouton `data-act="rack-remove"`. En bas : `data-act="rack-add"` (caché si `MAX_RACKS` atteint, avec une phrase). « Appliquer » : `next` générique (garde `px`, `pz`, `dir`, `flip`, `colW`, `rowH`) ; `p = stepProblem(config, next)` → `choose(problemText(p, next) + ' Agrandissez la cave ou déplacez le casier.', { ok: 'Changer la disposition', cancel: 'Retour' })` (`ok` → `showLayoutMenu()`), rien d'écrit ; sinon `confirmConfigChange` puis `writeConfig` et rechargement.
- [ ] **Step 2: Ajouter.** `showAddRack()` : nom (proposé `Casier ${n}`), puces de type, colonnes, rangées, taille en mètres (comme les blocs), bouton **Placer sur la maquette** → `findFreeSpot` ; `null` → message « Pas de place libre : agrandissez la cave ou déplacez un casier » ; sinon `closeSheet(); startLayout('casiers', { add: { key: newRackKey(config, ids), rack } })`.
- [ ] **Step 3: Retirer.** `n = recordsIn(allBottles(), k)` (fiches hors dimensions et « à ranger » comprises) ; `n.length` → `choose(« « X » contient encore N bouteilles. Déplacez-les ou videz le casier avant de le retirer. », { ok: 'Voir ces bouteilles', alt: 'Vider le casier', cancel: 'Retour' })` → `showRackBottles(k)` / `showRack(k); showRackTools(k)`. Dernier casier → toast « Il faut garder au moins un casier ». Vide → `ask('Retirer le casier « X » ? Il est vide.', 'Retirer')` → `sessionStorage[UNDO_CONFIG_KEY] = { label: 'Casier « X » retiré', previous: config }`, `writeConfig` sans `k`, rechargement.
- [ ] **Step 4: Barre du bas et gestes.** Boutons générés de `racksFromEntrance(shown)` (noms via `textContent`, pas `innerHTML`) ; > 4 : « Casiers ▴ » → fiche « Casiers » (une grande ligne par casier, `data-act="open-rack"`). Événement `cave-racks` (détail : la copie de travail) envoyé par `setShown` pour refaire la barre pendant le réglage.
- [ ] **Step 5: Vérifier** `grep -n "rackName(" js/*.js` : chaque usage dans du HTML est dans `esc(…)` ; `npm test` PASS.
- [ ] **Step 6: Vérifier dans le navigateur** (format iPhone, `?debug`) : ajouter « Sous l'<escalier> » → placé, Enregistrer, nom affiché tel quel partout ; 5e casier → « Casiers ▴ » ; déplacer une bouteille vers le nouveau casier ; retirer un casier plein → refus et trois boutons ; le vider puis le retirer → « Annuler » après rechargement le remet ; « Appliquer » d'un casier trop long → refus, rien d'écrit ; recherche et « Mes bouteilles » listent les bouteilles des nouveaux casiers. Console sans erreur.
- [ ] **Step 7: Commit** — `git commit -am "Rangement : nommer, ajouter, retirer un casier ; barre du bas pour plus de quatre casiers"`

---

### Task 8: Documentation, vérification complète, relecture, PR

**Files:**
- Modify: `README.md` (Fonctionnalités, Rangement, structure : `js/layout.js`, identifiants `K` libres, `cave-config-v5`, risque de restauration dans une version antérieure), `CHANGELOG.md` (`## [Non publié]` : Ajouté — dimensions, casiers libres ; Modifié — *Changer la disposition* : L'entrée / Les dimensions / Les casiers ; Technique — réglage v5, `cave-config-v4` gardé)

- [ ] **Step 1: Docs**, puis `npm test` — PASS (dont `version.test.js` : table d'import et `APP_FILES` cohérentes).
- [ ] **Step 2: Mise à jour du père, simulée** : dans le navigateur, sur `localhost:8765` (sans `?debug` puis avec), `localStorage` vidé, poser `cave-config-v4` = réglage de `main` avec casiers déplacés et entrée au fond + des fiches (`G`, `ID`, cases maçonnées) ; recharger : maquette, noms, numéros de colonne et bouteilles identiques à `main` ; `cave-config-v4` inchangé ; aucune fiche modifiée (comparer `store.getAll()` avant/après).
- [ ] **Step 3: Simulateur iOS** : Safari sur `http://localhost:8765/?debug` (pas l'icône) ; parcourir dimensions, ajout, rotation, retrait, barre du bas à 5 casiers, fiche, recherche, déplacer une bouteille ; captures.
- [ ] **Step 4: Relecture** : agent `code-reviewer` sur toute la branche ; corriger Bloquant et Important ; relancer si le code a changé.
- [ ] **Step 5: Commit, puis PR** (avec l'accord déjà donné pour cette PR unique ; pas de fusion ni de Release) : `git push -u origin chantier/editeur` puis `gh pr create` (titre « Éditeur de cave : dimensions et casiers libres », corps : résumé, vérifications faites, risques, `🤖 Generated with [Claude Code](https://claude.com/claude-code)`).
