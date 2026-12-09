# Import recentré sur l'inventaire — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** L'import ne lit que la liste actuelle des vins, garde ce qui décrit le vin et son nombre de bouteilles, et Mon inventaire se lit par domaine.

**Architecture:** Toute la logique reste pure dans `js/lib.js` (testée dans `tests/import.test.js`) ; `js/import.js` et `js/inventaire.js` ne font que l'affichage ; la consigne IA est dans `js/scan.js`.

**Tech Stack:** modules ES natifs, `node --test`, e2e Chrome sans écran (`tests/e2e/import.e2e.js`).

**Spec:** `docs/superpowers/specs/2026-12-09-import-inventaire-design.md`

## Global Constraints
- Interface en français, gros boutons ; tout texte du fichier passe par `esc()`.
- Pas de commentaires dans le code ; logique pure dans `js/lib.js` avec test.
- `tests/undeclared.test.js` ne doit jamais être désactivé.
- Les anciens catalogues (`extras`) restent lisibles (`catalogueFromBackup`) ; on ne les affiche plus et on n'en crée plus.
- CHANGELOG sous `## [Non publié]`, sans changer le numéro ; README à jour.

## Review Focus
- Fichier d'une seule feuille nommée « Achats » (liste perso) : doit rester utilisée (jamais zéro feuille).
- Fichier par couleur (« Rouges », « Blancs ») : toutes les feuilles utilisées.
- Même vin en deux lignes d'une même feuille : bouteilles additionnées, pas perdues.
- Ré-import « Remplacer » puis « Annuler » : l'inventaire d'avant revient à l'identique.
- Recherche dans l'inventaire sur un vin épuisé : il est trouvé.

---

### Task 1: Choix des feuilles

**Files:** Modify `js/lib.js` (`guessSheet`, `guessPlan`, `withGuessedSheets`) ; Test `tests/import.test.js`

**Interfaces:**
- Produces: `guessPlan(sheets)` → `{ sheets: [{ index, use, headerRow, columns, history }], nomKeys }` ; `withoutRepeats(sheets, plan)` → plan où une feuille utilisée dont ≥ 90 % des vins sont dans une autre feuille utilisée plus grande (à égalité, la plus tardive) passe à `use: false` ; `withGuessedSheets(plan, guess)` met `use: false` aux feuilles `history` du guess, sauf si cela n'en laisse aucune.

- [ ] Tests : « Achats 2026 », « Sorties », « Écart stock Cave » → `use: false` ; feuille sans nom parlant mais avec « Facture » + « Date » → `history` ; « Stock 31-12-2025 » contenue dans « Inventaire » → `use: false` ; « Rouges » + « Blancs » disjointes → deux `use: true` ; une seule feuille « Achats » avec Domaine + Millésime → `use: true`.
- [ ] Implémenter ; `npm test` vert ; commit.

### Task 2: Colonnes et identité

**Files:** Modify `js/lib.js` (`HEADER_SYNONYMS`, `guessSheet`, `rowToWine`, `applyPlan`, `mergeSame`, `strictKey`, `wineToRecord`, `rolePickerOptions`, `columnText`) ; Test `tests/import.test.js`

**Interfaces:**
- Produces: plus de rôle `extra` (colonne non reconnue → `''`) ; « Fournisseur » → `''` ; `wineToRecord` ne crée plus `extras` ; identité = nom, millésime, appellation, couleur, tous les champs ajoutés ; deux lignes de même identité **de la même feuille** additionnent `quantite` et `comptage`.

- [ ] Tests : Charlouise 2023 75 cl (144) et 150 cl (3) → deux vins ; deux lignes identiques d'une feuille (6 + 4) → un vin à 10 ; `rolePickerOptions` sans `extra` ; `wineToRecord` sans `extras`.
- [ ] Implémenter ; mettre à jour les anciens tests `extras` ; `npm test` vert ; commit.

### Task 3: Aperçu simple et remplacement

**Files:** Modify `js/lib.js` (`importPreview`, nouveau `importHeadline`, `importReplacedMessage`), `js/import.js`, `css/style.css` ; Test `tests/import.test.js`

**Interfaces:**
- Produces: `importPreview` renvoie en plus `bottles` (somme des nombres connus), `usedSheets` et `setAside` (noms), `keptLabels` (libellés des champs importés + « le nombre de bouteilles »), `examples` (3 `{ title, detail, count, couleur }`, vins en stock d'abord), `headline` ; `importHeadline({ count, bottles, usedSheets })` → « J'ai trouvé 99 vins · 1 564 bouteilles dans la feuille « Inventaire 2026 ». » ; `importReplacedMessage(count, bottles)`.
- Écran : résumé, exemples, gardé, laissé de côté, boutons (« Importer », ou « Remplacer mon inventaire par ce fichier » + « Ajouter seulement les nouveaux vins »), « Corriger ce que j'ai compris » → détail actuel avec « Retour ».

- [ ] Tests des nouvelles valeurs ; implémenter ; `npm test` ; commit.

### Task 4: Mon inventaire par domaine

**Files:** Modify `js/lib.js` (`stockSummary`, nouveaux `stockSplit`, `stockGroups`, `stockLine` ; `stockDetail` sans `extras`), `js/inventaire.js`, `css/style.css` ; Test `tests/import.test.js`

**Interfaces:**
- Produces: `stockSummary(list)` → `{ wines, bottles, out, unknown }` (wines = vins non épuisés) ; `stockSplit(list, text, fiche)` → `{ main, out }` (en recherche : tout dans `main`) ; `stockGroups(entries, fiche)` → `[{ name, wines, bottles, rows: [{ id, title, detail, count, couleur }] }]` trié par nom, groupé sans tenir compte des majuscules ; `stockLine(entry, fiche)` → `{ id, title, detail, count, couleur }` (titre = champs du nom affiché, sinon appellation, puis millésime ; détail = appellation si pas au titre + champs ajoutés hors nom, sans format 75 cl).

- [ ] Tests ; implémenter ; `npm test` ; commit.

### Task 5: Consigne IA, documentation, e2e

**Files:** Modify `js/scan.js` (`structurePrompt`, `STRUCTURE_ROLE_LINES.custom`), `README.md`, `CHANGELOG.md`, `tests/e2e/import.e2e.js`, `tests/scan.test.js` si besoin.

- [ ] Consigne : `use` vrai seulement pour la liste des vins possédés aujourd'hui ; faux pour achats, ventes, sorties, factures, mouvements, stock à une date passée, comparaisons. Exemples de `custom` sans fournisseur.
- [ ] README (« Importer mon Excel et catalogue ») et CHANGELOG `[Non publié]`.
- [ ] `npm test` et `npm run test:e2e` verts ; vérification en local format iPhone ; relecture `code-reviewer` ; commit.
