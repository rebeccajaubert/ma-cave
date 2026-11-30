# Disposition de la cave en direct — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un mode « Changer la disposition » sur la maquette 3D : toucher un casier puis ▲ ▼, îlot ◀ ▶, entrée Devant / Au fond, chaque appui visible tout de suite, Enregistrer ou Annuler.

**Architecture:** La cave (sol, voûte, texte de l'entrée) devient reconstruisible dans `js/scene.js` ; une copie de travail de la disposition (`layout`) pilote la position des groupes 3D des casiers ; « Enregistrer » écrit le réglage complet puis recharge (noms et numéros suivent l'entrée partout), « Annuler » remet la copie d'origine. La logique pure (pas de 10 cm, réglage final) va dans `js/lib.js`.

**Tech Stack:** JS natif (modules ES), Three.js, `node --test`.

**Spec:** `docs/superpowers/specs/2026-11-24-disposition-en-direct-design.md`

## Global Constraints

- Branche `chantier/disposition`, dossier `app_cave-disposition` ; jamais de travail sur `main` ; PR seulement avec l'accord de l'utilisatrice ; CHANGELOG sous `## [Non publié]`, numéro de version inchangé.
- `scene.js` n'importe que `lib.js`, `data.js`, `util.js` (et Three) ; un module ne réassigne jamais la variable d'un autre.
- Bornes : `z` ±4 m, `ilotX` ±1,10 m, pas de 10 cm (valeurs de `RACK_Z_MAX`, `ILOT_X_MAX`).
- Aucune fiche n'est écrite par ce mode ; seul « Enregistrer » écrit le réglage, en une fois.
- iOS 15 : pas de `structuredClone`, `.at`, `findLastIndex`. Textes en français, gros boutons.

## Review Focus

1. Quitter le mode autrement que par ses boutons (barre du bas, menu ☰, recherche) → comme « Annuler », la maquette revient à l'état enregistré (vérifié en Task 3, étape manuelle).
2. Entrée changée puis Annuler → texte au sol, vue d'ensemble, étiquettes et barre du bas reviennent au côté d'origine (Task 3).
3. Casier poussé à la limite (4 m) ou îlot à 1,10 m → le bouton ne fait plus rien et le dit (« C'est la limite de ce côté »), rien ne sort de la cave (Task 1 teste la borne ; Task 3 le message).
4. Toucher hors d'un casier, ou faire tourner la maquette pendant le mode → aucun casier choisi par erreur, aucune fiche ouverte (Task 3).
5. Stockage bloqué à l'enregistrement → message, le mode reste ouvert avec la disposition en cours (Task 3).

---

### Task 1 : logique pure (`js/lib.js`)

**Files:** Modify `js/lib.js` ; Test `tests/rangement.test.js` (ajouts)

**Interfaces — Produces :**
- `stepOffset(value: number, step: number, max: number) -> number` : valeur + pas, bornée à ±max, arrondie au centimètre (renvoie la même valeur à la limite).
- `layoutConfig(config, layout) -> object` : réglage complet normalisé avec `layout = { entree, ilotX, z: { G, IG, ID, D } }` appliqué (le reste du réglage — nom, types, dimensions, séparations — inchangé ; `z` à 0 non écrit, comme `normalizeConfig`).

- [ ] **Step 1 : tests qui échouent**
```js
test('stepOffset : pas de 10 cm, borné, arrondi', () => {
  assert.equal(stepOffset(0, 0.1, 4), 0.1); assert.equal(stepOffset(0.3, -0.1, 4), 0.2);
  assert.equal(stepOffset(3.95, 0.1, 4), 4); assert.equal(stepOffset(4, 0.1, 4), 4);
  assert.equal(stepOffset(-1.1, -0.1, 1.1), -1.1);
});
test('layoutConfig : seule la disposition change', () => {
  const c = normalizeConfig({ rev: 3, nom: 'X', racks: { G: { style: 'cases', cols: 6, rows: 5, colW: [0.5, 0.6, 0.6, 0.6, 0.6, 0.6] } } });
  const n = layoutConfig(c, { entree: 'fond', ilotX: -0.3, z: { G: 0.5, IG: 0, ID: 0, D: -1 } });
  assert.equal(n.entree, 'fond'); assert.equal(n.ilotX, -0.3); assert.equal(n.racks.G.z, 0.5); assert.equal(n.racks.D.z, -1);
  assert.equal(n.racks.IG.z, undefined); assert.equal(n.nom, 'X'); assert.deepEqual(n.racks.G.colW, c.racks.G.colW);
  assert.deepEqual(layoutConfig(c, { entree: 'avant', ilotX: 0, z: {} }), c);   // rien de changé : réglage identique
});
```
- [ ] **Step 2 :** `node --test tests/rangement.test.js` → ÉCHEC (exports absents).
- [ ] **Step 3 :** implémenter (JSDoc en français) ; `shiftLayout` de `js/menu.js` utilisera `stepOffset` (Task 2).
- [ ] **Step 4 :** `npm test` → tout passe. **Step 5 :** commit `Disposition en direct : stepOffset, layoutConfig (lib.js, testés)`.

### Task 2 : scène reconstruisible et mode disposition (`js/scene.js`, `index.html`, `css/style.css`)

**Interfaces — Consumes :** `stepOffset`, `layoutConfig`, `caveLength`, `rackLabel`, `rackOrderFromEntrance` (lib). **Produces (exports de `scene.js`) :** `layoutMode` (null ou `{ before, sel, layout }`), `startLayout()`, `endLayout(save: boolean)`, `layoutPick(k)` (choisit le casier), `layoutStep(kind: 'z'|'ilotX', dir: 1|-1)`, `layoutEntree(e: 'avant'|'fond')`.

- [ ] **Step 1 :** dans `scene.js`, rendre variables `L`, `ENTRY`, `ILOT_X` ; extraire la construction du sol, de la voûte, des lignes et du texte de l'entrée dans `buildCave()` (un `THREE.Group` enfant de `decor`, géométries / matériaux / textures libérés avant reconstruction) ; `placeRacks()` met `group.position` (x îlot, z) et la position des étiquettes ; `relabelRacks(entree)` recrée les textures d'étiquettes avec `rackLabel(k, entree)` sans le « , côté ». `fitDist` lit `L` courant.
- [ ] **Step 2 :** `startLayout()` : abandonne un réglage de séparations en cours, copie la disposition (`config.entree`, `config.ilotX`, `z` de chaque casier), passe en vue d'ensemble, `body.classList.add('adjusting', 'laying')`, montre `#layoutBar`. `layoutPick(k)` : casier choisi, corps coloré or (`0xd8c48a`), les autres reprennent `C.casier`, nom dans le bandeau. `layoutStep('z', ±1)` décale le casier choisi (sans casier : message « Touchez d'abord un casier ») ; `layoutStep('ilotX', ±1)` décale l'îlot (le sens « vers le mur droit » suit l'entrée, comme `towardRight` de #5) ; à la limite : `toast('C\'est la limite de ce côté')`. `layoutEntree(e)` : change `ENTRY`, `view.az += π` si le côté change, `buildCave()`, `relabelRacks(e)`, et émet `document.dispatchEvent(new CustomEvent('cave-entree', { detail: e }))`. Après chaque changement : `L = caveLength(...)`, `buildCave()` si la longueur change, `placeRacks()`.
- [ ] **Step 3 :** `endLayout(true)` : `layoutConfig(config, layout)` → `localStorage` (échec : message, le mode reste ouvert) → `location.reload()`. `endLayout(false)` : remet la disposition d'origine (positions, `ENTRY`, étiquettes, `az`, barre du bas via l'événement), retire les classes, cache le bandeau, couleurs d'origine.
- [ ] **Step 4 :** `index.html` : `#layoutBar` (caché) après `#adjustBar` : ligne d'aide `#layoutText` ; « Entrée » avec deux puces `data-lentree="avant|fond"` ; ligne « casier choisi » avec `▲ Vers le devant` / `▼ Vers le fond` (`data-lstep="z" data-dir`) ; « Îlot » avec `◀ Vers le mur gauche` / `Vers le mur droit ▶` (`data-lstep="ilotX"`) ; `Annuler` / `Enregistrer`. Gestion des clics dans `scene.js` (comme `adjustDone`). CSS : reprendre le style de `#adjustBar`, boutons ≥ 48 px, `body.laying #layoutBar` en haut.
- [ ] **Step 5 :** `npm test` (dont `undeclared`) → passe. Commit `Disposition en direct : cave reconstruisible, mode disposition dans la scène`.

### Task 3 : branchements, écran de réglage, vérification (`js/touch.js`, `js/search.js`, `js/menu.js`, `js/sheet.js`)

- [ ] **Step 1 : toucher** (`touch.js`) : en mode disposition, un appui court sur un casier (`pick` en vue d'ensemble, type `rack`) appelle `layoutPick(k)` au lieu d'ouvrir le casier ; ailleurs, rien ; tourner et zoomer restent possibles.
- [ ] **Step 2 : quitter** : la barre du bas, le menu ☰ et la recherche appellent `endLayout(false)` si `layoutMode` (comme `endAdjust(false)` aujourd'hui) ; `search.js` écoute `cave-entree` pour réordonner et renommer la barre du bas (fonction déjà existante, rendue réutilisable).
- [ ] **Step 3 : écran *Rangement de la cave*** (`menu.js`) : la section « Disposition » garde le texte au sol et remplace entrée / îlot / positions des casiers par un gros bouton **« Changer la disposition »** (`data-act="layout"`, ferme la fiche puis `startLayout()`) ; l'envoi du formulaire (`sheet.js`) reprend `entree`, `ilotX` et `z` du réglage actuel (plus des champs du formulaire). Retirer `shiftLayout` / `pickEntree` et `.shift` devenus inutiles.
- [ ] **Step 4 : vérifier** en format iPhone (`?debug`, serveur `rangement`/8768 pointé sur ce dossier ou équivalent) : choisir un casier (or), ▲ ×3, îlot ◀ ×2, entrée au fond, Annuler → tout revient ; recommencer puis Enregistrer → rechargement, réglage écrit, 0 fiche modifiée, noms et numéros suivent l'entrée ; quitter par la barre du bas en plein réglage → comme Annuler ; limite à 4 m → message ; console sans erreur.
- [ ] **Step 4 bis : simulateur iOS** (demande de l'utilisatrice) : même parcours dans Safari du simulateur (`http://localhost:<port>/?debug`), surtout le changement d'entrée (texte au sol retourné, vue du bon côté, « Mur gauche » à gauche, barre du bas), Annuler et Enregistrer.
- [ ] **Step 5 :** CHANGELOG `[Non publié]`, README (Rangement) ; `npm test` ; agent `code-reviewer` ; corriger Bloquant / Important ; commit `Disposition en direct : toucher, sortie, écran de réglage, documentation`.
