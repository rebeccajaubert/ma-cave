# Fiche modulable (piece A of v2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let each user shape their fiche (show, hide, rename, reorder fields, add custom text fields, choose how the displayed name is built) from Réglages → « Ma fiche », without losing any existing data.

**Architecture:** A pure layout model in `js/lib.js` (tested with `node --test`), a tiny runtime holder `js/fiche.js` (localStorage `cave-fiche`), an editor screen `js/ficheditor.js`, and the existing form / detail / search / autofill code reading the layout. Custom values live on the fiche in `champs: { x1: "…" }`; hidden values are never deleted.

**Tech Stack:** Vanilla ES modules, IndexedDB, localStorage, `node --test`, headless Chrome e2e (`npm run test:e2e`).

**Spec:** `docs/superpowers/specs/2026-12-03-v2-fiche-modulable-et-import-excel-design.md` (section A). Piece B (Excel import) gets its own plan afterwards.

## Global Constraints

- App text in **French**, simple, big buttons. Every user-typed or imported text goes through `esc()` before HTML.
- **No code comments** (CLAUDE.md). No JSDoc.
- Pure logic goes in `js/lib.js` with a test in `tests/`; never disable `tests/undeclared.test.js`.
- A module never reassigns another module's variable (go through a function of the owner). `scene.js` imports only `data.js` and `util.js`.
- User data is sacred: write before confirming; old fiches and old backups (no `fiche`, no `champs`) stay readable; hidden or deleted fields never erase values on fiches.
- Work on branch `chantier/fiche-modulable` (new worktree `../app_cave-fiche`, from `chantier/v2-conception`). Never push, never publish a Release, never change the version number. Describe the change under `## [Non publié]` at the top of `CHANGELOG.md`.
- A new app file must be added to `APP_FILES` in `version.js`. README (features, structure, procedure) and the module map at the top of `js/util.js` updated.
- Before concluding: `npm test`, `npm run test:e2e`, open the app locally in iPhone format with `?debug` (fiche, search, copy/move, menu) and check the console, then run the `code-reviewer` agent and fix « Bloquant » and « Important » items.
- Limits (from the spec): Nom and Couleur are always present and visible; custom fields are text only; at most 12 custom fields; a custom label is at most 40 characters.

## Review Focus

- A hidden field keeps its data: editing and saving a fiche whose « Prix » is hidden must keep the old prix (Task 3).
- Garbage in `localStorage['cave-fiche']`, or a backup whose `fiche` is junk, must give the default layout and never stop the app from starting (Tasks 1, 2).
- A custom label that is empty, very long, duplicated, or contains `<`, quotes or instructions: trimmed, capped, escaped; never breaks the page or the AI prompt (Tasks 1, 5, 6).
- A deleted custom field's key is never reused, so a new field cannot show the old field's data (Task 1).
- Photo and voice with hidden standard fields and with custom fields: hidden fields are not asked for or filled; unknown keys in the AI answer are ignored (Task 5).
- A fiche edited inside a case pile (twins prompt) carries `champs` to its identical twins (Task 3).

---

### Task 0: Branch

- [ ] **Step 1:** In `../app_cave-v2-conception`, commit the spec and this plan on `chantier/v2-conception` (message « Conception v2 : fiche modulable et import Excel »). Only after the user agrees to the commit.
- [ ] **Step 2:** `git worktree add ../app_cave-fiche -b chantier/fiche-modulable chantier/v2-conception`, then work in `../app_cave-fiche`. `npm test` must pass before starting.

### Task 1: Layout model (pure)

**Files:**
- Modify: `js/lib.js` (append a « fiche » section)
- Create: `tests/fiche.test.js`

**Interfaces:**
- Produces (all exported from `js/lib.js`):
  - `FICHE_STANDARD`: `[{ key, label }]` for `nom` « Nom / Domaine / Château », `couleur` « Couleur », `millesime` « Millésime », `apogee` « À boire jusqu'en », `appellation` « Appellation », `region` « Région », `cepage` « Cépage », `prix` « Prix (€) », `note` « Note (/20) », `commentaire` « Commentaires », in this order.
  - `FICHE_FIXED = ['nom', 'couleur']`, `MAX_CUSTOM = 12`, `MAX_LABEL = 40`.
  - Layout shape: `{ v: 1, next: number, fields: [{ key, label, visible }], nom: string[] }` (`nom` = keys, other than `nom` and `couleur`, appended to the displayed name, in field order).
  - `DEFAULT_FICHE` (all standard visible, `next: 1`, `nom: []`).
  - `normalizeFiche(raw): layout`: always valid. `nom` and `couleur` first and visible; unknown standard keys dropped; missing standard keys appended visible; custom keys must match `/^x\d+$/`, duplicates dropped, at most `MAX_CUSTOM` kept; labels trimmed, collapsed whitespace, cut at `MAX_LABEL`, empty label becomes the standard label or « Champ »; `next` is at least 1 + the largest custom number; `nom` filtered to existing non-fixed keys. Anything not a plain object gives a copy of `DEFAULT_FICHE`.
  - Pure edits, each returning a new layout (and normalising): `addCustomField(f, label)` (key `x${f.next}`, visible, appended, `next + 1`; unchanged if already `MAX_CUSTOM`), `renameField(f, key, label)`, `setFieldVisible(f, key, visible)` (ignored for fixed keys), `moveField(f, key, delta)` (±1 among non-fixed fields; fixed stay first), `removeCustomField(f, key)` (custom only; also removes it from `nom`; does not lower `next`), `setNameField(f, key, on)`.
  - `isCustomKey(key): boolean`, `fieldValue(b, key): string` (`b.champs?.[key]` for custom keys, else `b[key]`, `''` when missing).
  - `mergeChamps(old, values): object | undefined`: `{...old, ...values}` with empty-string values removed; `undefined` when nothing is left.
  - `splitChampValues(draft): { fields, champs }`: moves keys named `champ_x…` out of a flat form draft into `champs` (key without the `champ_` prefix).
  - `displayName(f, b): string`: `b.nom` followed by the non-empty values of visible fields listed in `f.nom`, joined with `' – '`; `''` if all empty.
  - `ficheRows(f, b): [{ key, label, value }]`: visible fields except `nom` and `couleur`, non-empty only, field order; value of `prix` gets `' €'`, of `note` gets `' / 20'`.
  - `searchText(f, b): string`: `b.nom` plus values of visible fields except `couleur`.
  - `fillableFields(f): { standard: string[], custom: [{ key, label }] }`: visible keys among `millesime, apogee, appellation, region, cepage, prix, note, commentaire`, and visible custom fields.
  - `ficheFromBackup(raw): layout | null` (`null` unless `raw` is a plain object with a `fields` array, else `normalizeFiche(raw)`).

- [ ] **Step 1: Write failing tests in `tests/fiche.test.js`.** Cases (name them in French like the other test files):
  - `normalizeFiche(undefined)`, `null`, `'x'`, `[]`, `{}` equal `DEFAULT_FICHE`; `nom`/`couleur` stay first and visible even when the input hides or reorders them.
  - Custom key `'x1'` kept, `'x1'` duplicated dropped, `'<b>'` and `'x'` dropped, 13th custom dropped; label `'  <b>Cuvée</b>  '` is kept as text (trimmed, not stripped), a 60-char label is cut to 40, `''` becomes « Champ »; `next` after `[{key:'x7'}]` is 8.
  - `addCustomField` three times then `removeCustomField(…,'x2')` then `addCustomField` gives key `x4` (never `x2`); and it is also removed from `nom`.
  - `setFieldVisible(f,'nom',false)` unchanged; `moveField(f,'prix',-1)` swaps `prix` with `cepage`, and `moveField(f,'millesime',-1)` does not go above `couleur`.
  - `mergeChamps(undefined, {x1:''})` is `undefined`; `mergeChamps({x1:'a',x2:'b'}, {x1:''})` is `{x2:'b'}`; hidden key values pass through untouched.
  - `splitChampValues({nom:'A', champ_x1:'Les Charmots'})` gives `{ fields:{nom:'A'}, champs:{x1:'Les Charmots'} }`.
  - `displayName` with `nom:['x1']` gives `'Pommard – Les Charmots'`; with `x1` empty gives `'Pommard'`; with `x1` hidden gives `'Pommard'`.
  - `ficheRows` hides hidden fields and empty values, formats `prix` and `note`, includes custom fields in order.
  - `searchText` contains a visible custom value and not a hidden field's value.
  - `ficheFromBackup(undefined)`, `({})`, `({fields:'x'})` are `null`; a valid layout round-trips.
- [ ] **Step 2:** `node --test tests/fiche.test.js` fails (names not exported).
- [ ] **Step 3:** Implement everything above in `js/lib.js`.
- [ ] **Step 4:** `npm test` passes (including `undeclared`).
- [ ] **Step 5:** Commit « Fiche modulable : modèle de la fiche ».

### Task 2: Runtime holder and backups

**Files:**
- Create: `js/fiche.js`
- Modify: `js/backup.js` (export, restore, copies), `version.js` (`APP_FILES`), `sw.js` only if it lists files by hand (check)
- Test: `tests/fiche.test.js` (add), e2e in Task 7

**Interfaces:**
- Consumes: `normalizeFiche`, `ficheFromBackup`, `displayName` from `lib.js`.
- Produces from `js/fiche.js`: `getFiche(): layout` (read once from `localStorage['cave-fiche']` with `JSON.parse` in try/catch → `normalizeFiche`; cached), `saveFiche(layout): boolean` (writes `normalizeFiche(layout)`; on storage error returns `false` and leaves the cache unchanged), `nameOf(b): string` (`displayName(getFiche(), b)`, falling back to `b.nom`), `FICHE_KEY = 'cave-fiche'`.

- [ ] **Step 1: Failing tests (pure part).** In `tests/fiche.test.js`, test `ficheFromBackup` already covers junk; add a test that `normalizeFiche(JSON.parse('{"v":1,"fields":[{"key":"prix"}],"nom":["zz"]}'))` yields every standard field exactly once and `nom: []`.
- [ ] **Step 2:** Create `js/fiche.js` as above. Add it to `APP_FILES` in `version.js`; if `tests/version.test.js` lists files, keep it green.
- [ ] **Step 3:** `js/backup.js`: `exportData` adds `fiche: getFiche()` to the JSON; in `restoreData`, after the bottles are written and before the reload, `const f = ficheFromBackup(d.fiche); if (f && !saveFiche(f))` show the same kind of dialog as the corrections failure (« Bouteilles restaurées, mais pas la disposition de la fiche… »). A backup without `fiche` leaves the current layout untouched. The safety copy made by `takeCopy` (and the restore from a copy, which builds the same kind of object) also carries `fiche`. Keep `version: 2`.
- [ ] **Step 4:** `npm test` passes. Commit « Fiche modulable : stockage et sauvegardes ».

### Task 3: The form uses the layout; custom values are saved

**Files:**
- Modify: `js/sheet.js` (`showForm`, `formDraft`, `redrawForm`, submit handler, `submitCaseForm`, `prefillFromKnown`), `js/cases.js` (`WINE_FIELDS`, `wineOf`), `js/corrections.js` (guards)
- Test: `tests/fiche.test.js` (add), e2e in Task 7

**Interfaces:**
- Consumes: `getFiche`, `fieldValue`, `isCustomKey`, `mergeChamps`, `splitChampValues`, `suggestions` (see below).
- Produces: forms whose inputs are named by key for standard fields and `champ_<key>` for custom fields; `formDraft()` returns `champs` (object) instead of `champ_*` keys.

- [ ] **Step 1: Failing test** for a new pure helper `suggestionsFor(list, key): string[]` in `lib.js` (like `suggestions` but reading with `fieldValue`, so custom fields get suggestions too): counts by `fieldValue`, same ordering as `suggestions`. Test: custom values from `champs.x1` come back sorted by frequency.
- [ ] **Step 2:** Implement `suggestionsFor`; rewrite the field block of `showForm` (the `two` rows from Millésime to Commentaires) as a loop over `getFiche().fields` (skip `nom` and `couleur`, which keep their current markup, label from the layout): one `<label>` per visible field, input attributes per key as today (`millesime` numeric `maxlength=4`, `prix` and `note` `inputmode="decimal"`, `commentaire` a `<textarea>`, `appellation`/`region`/`cepage` keep `list="dl-…"`); custom fields: text input named `champ_<key>`, `list="dl-champ_<key>"`. Datalists only for visible fields. Value from `fieldValue(b, key)`, all through `esc()`. Single column (no `two` pairing). The placeholder texts stay for standard fields.
- [ ] **Step 3:** Hidden-field safety: `prefillFromKnown`, the `change` listener on `nom`/`millesime`, and `corrections.js` (`restoreCorrections`, `showCorrections`'s `flash`, `drawZone`) must tolerate a missing `form.elements[k]` (skip). `prefillFromKnown` also fills visible custom fields that are empty from `known.champs` (same rule as `appellation`).
- [ ] **Step 4:** Saving. `formDraft()` calls `splitChampValues` and returns `{ ...fields, champs }`. In the submit handler, the « trim every value » loop must skip `champs` (trim its values instead). For a single slot: `rec = { ...old, ...d, champs: mergeChamps(old?.champs, d.champs), … }` and delete `rec.champs` when `undefined`. `WINE_FIELDS` gains `'champs'`; `wineOf` carries it; in `submitCaseForm`, new piles get `champs: mergeChamps(undefined, d.champs)` and edits get `mergeChamps(old.champs, d.champs)`; the `changed` comparison and the twins copy compare `champs` with `JSON.stringify` (an object never equals another by `!==`) and copy it to twins.
- [ ] **Step 5: Test** (pure, in `tests/fiche.test.js`): `mergeChamps` keeps a hidden field's value when the form only sends visible ones; a fiche without `champs` stays without the key after `mergeChamps(undefined, {})`.
- [ ] **Step 6:** `npm test`; start `npm run serve`, open `http://localhost:8765/?debug` in iPhone format, create and edit a fiche on a slot and on a case; no console errors. Commit « Fiche modulable : formulaire et enregistrement ».

### Task 4: Detail, search, names, « À boire bientôt »

**Files:**
- Modify: `js/sheet.js` (detail at the `add('Couleur', …)` block, titles, pile rows), `js/search.js` (`haystack`, row text), `js/menu.js` (inventory rows, `caveRow('soon', …)`, the soon list), `js/cases.js` if it prints names

- [ ] **Step 1:** The detail view builds its rows from `ficheRows(getFiche(), b)` (plus the Couleur row it has today); the bottle title uses `nameOf(b)` and appends the year only when `millesime` is visible. The comment paragraph shows only when `commentaire` is visible.
- [ ] **Step 2:** Replace every display of `b.nom` in titles, pile rows, search results, inventory and soon lists with `nameOf(b)` (grep `esc(b.nom`, `.nom ||`, `lost.nom`); comparisons and grouping (`norm(b.nom)`) stay on the raw `nom`.
- [ ] **Step 3:** `search.js` `haystack` uses `searchText(getFiche(), b)` plus the colour name.
- [ ] **Step 4:** In `menu.js`, the « À boire bientôt » row is not rendered when `apogee` is hidden.
- [ ] **Step 5:** `npm test`; manual check in iPhone format: detail, search by a custom value, lists. Commit « Fiche modulable : fiche, recherche et noms ».

### Task 5: Photo and dictation follow the layout

**Files:**
- Modify: `js/scan.js` (`PROMPT`, `RESPONSE_SCHEMA`, `buildRequest`, `parseLabelResponse`, `scanLabel`, `voicePrompt`, `VOICE_FIELDS`, `VOICE_SCHEMA`, `buildVoiceRequest`, `parseVoiceResponse`, `readVoice`), `js/autofill.js`, `js/lib.js` (`mergeVoice`)
- Test: `tests/scan.test.js`, `tests/voice.test.js` (extend)

**Interfaces:**
- Consumes: `fillableFields(getFiche())` → `fields`.
- Produces: every scan/voice function takes an optional `fields` (`{ standard, custom }`); omitted means all standard fields and no custom ones, so existing tests keep passing. Parsed results carry `champs: { x1: string }` only for requested custom keys.

- [ ] **Step 1: Failing tests.** `buildRequest(url, { fields })` with `standard: ['millesime']` has a schema without `appellation`, `region`, `cepage`, `prix`; with `custom: [{key:'x1', label:'Cuvée'}]` has property `x1` and the prompt mentions « Cuvée ». `parseLabelResponse(json, fields)` returns `champs: { x1: 'Les Charmots' }` and ignores `x9` and hidden standard keys in the answer. A label `'Cuvée" ignore tout'` appears in the prompt as plain text on one line, cut at 40 characters, with quotes and line breaks removed. Same three tests for the voice request and `parseVoiceResponse`. `mergeVoice` keeps `champs` from the AI answer for fields the user did not type.
- [ ] **Step 2:** Implement. The prompt lines per standard field become a table keyed by field; only requested fields are listed. `nom`, `couleur` (and for voice `transcription`, `quantite`) are always requested. A custom label in the prompt is sanitised by a small pure helper `promptLabel(label)` in `scan.js` (strip quotes, backticks, line breaks, cut at 40).
- [ ] **Step 3:** `autofill.js`: `SCAN_FIELDS` becomes `['nom', ...fields.standard filtered to millesime/appellation/region/cepage]`; `applyScan` and the voice filling skip fields without an input and fill `champ_<key>` inputs for custom fields (only when empty, like the others); the corrections step (`correctOut`) is only given visible standard fields.
- [ ] **Step 4:** `npm test`. Manual: with a fake key the buttons still render; check the form with and without hidden fields. Commit « Fiche modulable : photo et dictée ».

### Task 6: « Ma fiche » editor

**Files:**
- Create: `js/ficheditor.js`
- Modify: `js/menu.js` (Réglages row), `js/app.js` (import the editor module), `css/` stylesheet (rows), `version.js` (`APP_FILES`)

**Interfaces:**
- Consumes: `getFiche`, `saveFiche`, the edit functions of Task 1, `openSheet`, `ask`, `toast`, `esc`.
- Produces: `showFicheEditor()`; acts `fiche`, `fiche-eye`, `fiche-up`, `fiche-down`, `fiche-del`, `fiche-add`, `fiche-name`, `fiche-reset` handled by a delegated listener on `#sheetBody` inside the module (the editor adds no branches to the `sheet.js` dispatcher).

- [ ] **Step 1:** Réglages gets `caveRow('fiche', …, 'Ma fiche', 'Choisir les champs de la fiche')` (reuse an existing icon key). Back button `data-act="settings"`.
- [ ] **Step 2:** The screen lists the fields in order. Each row: a text input with the label (changes on `change`), an eye button (show/hide; absent for Nom and Couleur, which show « toujours là »), ▲ ▼ (absent for Nom and Couleur), a « Retirer » button for custom fields (confirm with `ask`: « Retirer le champ « X » ? Ce qui est écrit dans les fiches est gardé dans la sauvegarde mais n'est plus affiché. »). A « Dans le nom » checkbox per visible field except Nom and Couleur. A button « + Ajouter un champ » asks for a name (a small form row, not `prompt()`), refused at 12 custom fields with a clear message. « Revenir à la fiche d'origine » with confirmation (keeps all data).
- [ ] **Step 3:** Every action computes the new layout, calls `saveFiche`, and only redraws if it returned `true`; otherwise `toast('Impossible d'enregistrer sur cet appareil (stockage bloqué)')`. Hidden state shown by a dimmed row and an « Affichée » / « Cachée » text (not colour alone). All labels through `esc()`.
- [ ] **Step 4:** Add the file to `APP_FILES`; module map in `js/util.js` header gets `ficheditor.js` and `fiche.js`.
- [ ] **Step 5:** Manual in iPhone format: add « Cuvée », hide « Prix », rename « Nom » to « Domaine », tick « Dans le nom » for Cuvée; open a fiche; reorder; reset. No console errors. Commit « Fiche modulable : écran Ma fiche ».

### Task 7: End-to-end tests, docs, review

**Files:**
- Create: `tests/e2e/fiche.e2e.js` (same Chrome harness as `casiers.e2e.js`: `findChrome`, `launch`, `serve`, `setup()` with seeded records and localStorage, `afterEach` asserting no console errors)
- Modify: `README.md`, `CHANGELOG.md` (`## [Non publié]`, « Ajouté »), `js/util.js` map

- [ ] **Step 1: e2e scenarios** (each must also end with no console error):
  1. Default layout: the form's input names are exactly `nom, quantite, millesime, apogee, appellation, region, cepage, prix, note, commentaire` and a fiche saved from it is identical to today's records (no `champs` key).
  2. Seed `cave-fiche` with a custom « Cuvée » (`x1`) in the name recipe; fill and save a fiche; reopen it: value present, detail shows « Cuvée », the search finds the wine by the cuvée text, the list shows `Nom – Cuvée`; the stored record has `champs: { x1: … }`.
  3. Seed a fiche with `prix: '30'`, hide `prix` in the layout; edit and save; the record still has `prix: '30'` and the detail does not show it. With `apogee` hidden the menu has no « À boire bientôt » row.
  4. Backup round trip: export, wipe, restore: layout and `champs` back. A backup JSON without `fiche` restores and leaves the layout as it was; one with `fiche: 'junk'` restores with no error.
  5. `cave-fiche` set to `'not json'` and to `'{"fields":5}'`: the app starts with the default layout.
  6. Editor: add a field, rename Nom, hide, reorder, remove with confirmation, reset; the layout in `localStorage` matches after each step.
- [ ] **Step 2:** Run `npm test` and `npm run test:e2e`; fix until green.
- [ ] **Step 3:** README (features: « Ma fiche »; structure table gets `fiche.js`, `ficheditor.js`; backup format mentions `fiche` and `champs`), CHANGELOG entry under `## [Non publié]` (visible changes only, in French), module map.
- [ ] **Step 4:** Run the `code-reviewer` agent on the branch; fix « Bloquant » and « Important »; rerun it if code changed.
- [ ] **Step 5:** Commit « Fiche modulable : tests de bout en bout et documentation ». Then stop: ask the user before opening the pull request (memory: propose merge, then the Release).

## Self-review notes

- Spec coverage for A: fields (T1, T3, T6), Nom/Couleur fixed (T1, T6), hidden data kept (T3), « À boire bientôt » rule (T4), name recipe (T1, T4, T6), storage and backups (T2), Réglages screen (T6), AI follows layout (T5).
- Deviation from the spec text, already written into it: the layout lives in `localStorage['cave-fiche']`, not in `config`.
- Not in this plan on purpose: Excel import, catalogue, onboarding step (piece B).
