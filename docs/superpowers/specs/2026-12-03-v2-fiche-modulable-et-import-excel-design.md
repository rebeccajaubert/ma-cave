# Ma Cave v2 — modular fiche and Excel import (design)

Status: draft for approval. Two pieces, built in this order: **A. Modular fiche**, then **B. Excel import and catalogue**.

## Intent and why

Most users already keep an Excel of their wines. Retyping it is the main barrier to adopting the app. Goal: load the Excel once, so that later, when placing a bottle, the app recognises the wine within a few letters and fills the fiche. The 3D placement stays manual. A bottle absent from the Excel must work exactly as today.

Users have very different Excel layouts and different ideas of what a fiche should hold (Domaine + Cuvée, Classement, Format, Fournisseur…). So the fiche itself must be configurable, and the import must propose a fiche layout from the file.

## Goals
- Import an .xlsx or .csv of any layout with at most one confirmation screen.
- Autocomplete from the imported catalogue when creating a fiche; picking a suggestion fills every enabled field.
- The user shapes the fiche: add, rename, reorder, hide, delete fields, in Réglages.
- Works without AI; AI (Gemini key already stored on the device) removes the manual work.
- Old fiches and old backups stay readable; hidden or deleted fields never lose data.

## Non-goals
- Importing quantities (ambiguous: stock, purchases, physical count). Ignored.
- Placing imported bottles in the 3D cave.
- Field types other than text in the first version (no number, date or list types).
- Syncing the Excel afterwards (import is one-off, re-import adds new wines only).

## Anti-goals (failure even if it "works")
- The AI inventing or altering wine data. It only describes the structure; it never produces wine rows.
- Sending the whole cave to Google. Only sheet names and the first ~10 rows of each sheet leave the phone, with the same consent wording as photo and voice.
- Losing a fiche's data because a field was hidden, renamed or removed.

## Constraints from the project
- Fiches are stored per slot id in IndexedDB (`bouteilles`); a catalogue entry has no slot, so it needs its own store (IndexedDB upgrade to version 2, additive, old data untouched).
- Pure logic goes in `js/lib.js` / `js/scan.js` with tests; no new comments; `esc()` on every imported text; French UI, big buttons; backups (`version` field) must include the new data and old backups must still restore.
- `.xlsx` reading needs a small vendored library (like `three`), added to `APP_FILES` and the service worker; `.csv` needs none. The library must be pinned and checked into `vendor/`.
- Ship via a chantier branch, `[Non publié]` in CHANGELOG, README updated.

## Approaches considered (import)
1. Manual mapping only: reliable, offline, but heavy for the target public.
2. AI reads the whole file and returns wines: adapts to anything, but invents data, hits free-tier limits, exposes the full cave.
3. **Chosen: hybrid.** Code parses the file and applies the mapping; AI (or a built-in French synonym list when there is no key) only decides the structure. Cost: 1–2 requests per import.

## A. Modular fiche

**Fields.** The fiche layout is an ordered list of fields. Each field has: a stable `key`, a `label`, `visible`, and `kind`: *standard* (nom, couleur, millesime, apogee, appellation, region, cepage, prix, note, commentaire) or *custom* (user-created, text only, new generated key).
- **Nom** and **Couleur** are always present; they can be renamed (e.g. « Domaine ») but not hidden or deleted. Nom drives search and lists; Couleur drives the bottle colour in 3D.
- Every other field can be hidden, renamed, reordered or (custom ones) deleted.
- Hidden fields keep their data on the fiche. Deleting a custom field asks for confirmation and says the data on existing fiches stays in the backup file but is no longer shown.
- If « À boire jusqu'en » is hidden, « À boire bientôt » is hidden from the menu.
- Custom fields appear on the fiche after the standard ones, and on fiche detail, search and the lists wherever the standard text fields appear today.
- Photo and voice autofill fill the visible fields; for custom fields the label is given to the AI as the field's meaning. Hidden fields are not asked for.

**Name recipe.** The fiche may show a computed display name: nom plus chosen fields (e.g. Domaine + Cuvée). The user picks, in the fields editor, which fields form the shown name and in what order. The stored `nom` stays the one the user typed; the recipe is display-only, so old fiches and search keep working.

**Storage.** The layout is saved in its own `localStorage` key `cave-fiche` (not in `config`: `normalizeConfig` would drop it and a config revision would reset it), included in backups under a new optional `fiche` key. Custom field keys are never reused after a deletion (a counter `next`), so a re-created field cannot resurrect old data. Backups without it restore with the default layout. Custom values are stored on the fiche under their key, e.g. `champs: { f1: "Les Charmots" }`, so unknown keys in older versions are ignored, not lost.

**Réglages screen.** « Ma fiche » lists the fields with an eye (show/hide), the label (tap to rename), ▲ ▼ to reorder, « + Ajouter un champ », and « Revenir à la fiche d'origine » (restores the default layout, keeps all data).

## B. Excel import and catalogue

**Entry points (three, so the option is easy to find).**
1. First launch (new user): the welcome screen carries « Vous avez déjà une liste de vos vins dans Excel ? » with a button « Importer mon Excel » above « C'est parti ».
2. Existing users, **once, at the first opening after the update**: a dialog « Nouveau : importez votre liste de vins depuis Excel. Elle servira à remplir vos fiches plus vite. » with [Importer mon Excel] and [Plus tard]. « Plus tard » says where to find it afterwards. It is shown before the monthly backup reminder, and the reminder waits for the next opening. A brand-new user never sees it (the welcome screen already says it).
3. Always: menu → Mes données → « Importer mon Excel » as the first row, with a « Nouveau » tag until the first import (or until the user has seen the announcement twice). Réglages → « Mon catalogue (N vins) » shows the count and offers « Vider le catalogue ».

**Flow.**
1. The user picks a file (Files picker). Parsed on the device.
2. Structure: with a key and consent, the app sends sheet names and the first ~10 rows of each sheet (cells truncated); the AI returns JSON: which sheets are wine lists (vs purchases, invoices, comparisons), the header row of each, the role of each column (mapped to a fiche field, a new custom field, or ignored), and the name recipe. Without a key (or if the answer does not fit the file), the code guesses from a French synonym list (Domaine/Château, Millésime/Année, Couleur/Type, Appellation/AOC, Région, Cépage, Prix…) and header detection.
3. The code validates the plan (columns exist, header row plausible), then applies it to every row of the selected sheets.
4. One confirmation screen: « Voici ce que j'ai compris » — the sheets used, the proposed fiche layout (fields to add, e.g. « Cuvée », « Classement »), a preview of 3 wines. Every item can be changed with one tap. Buttons: **Importer**, **Annuler**.
5. Write first, confirm after: the layout and the catalogue are saved; then « 99 vins importés ». « Annuler » right after removes exactly what this import added (the layout additions and the catalogue entries), nothing else.

**De-duplication.** Rows from several sheets are merged when domaine/nom, cuvée, appellation and millésime match (normalised with `norm`). A re-import adds only unseen wines.

**Catalogue.** New IndexedDB **database** `cave-catalogue` (store `vins`), separate from `cave-a-vin`: bumping the version of `cave-a-vin` would make an older app version (« Revenir en arrière », maj.html) fail to open it. Entry: `{ id, nom, couleur, ...standard fields, champs: {...}, source: 'excel', ajout }`. It is not shown on the 3D model, never counted as bottles, and is included in backups (`catalogue` key, optional). A catalogue entry can be removed one by one or all at once from Réglages (after confirmation).

**Autocomplete.** While typing in Nom (from 2 letters), a suggestion list under the field shows wines from the catalogue and from placed bottles (placed bottles win on ties; a native datalist cannot fill the other fields on iPhone, so it is a custom list). A suggestion shows « Nom · cuvée · millésime · appellation ». Choosing one fills every visible field (millésime stays empty if the Excel row has none, so the user types the vintage). Fuzzy matching reuses the correction machinery (`norm`, `corrections.js` vocabulary) so accents and small typos still find the wine. Nothing changes when no suggestion is chosen.

## What the sample Excel showed (informs the design)
Seven sheets (inventory, outgoing, purchases 2024/2025/2026, stock count, stock comparison); the real header on row 8; the same wines in several sheets; the wine identity spread over Domaine + Appellation + Parcellaire (cuvée) + Millésime; columns without a fiche box today: Classement, Parcellaire (cuvée), Format, Fournisseur; several quantity columns. Hence: multi-sheet choice, header detection, custom fields, name recipe, merging, quantities ignored.

## Decisions taken with the user
- Fully custom fields; modular in Réglages; the import suggests a layout from the Excel; typically one of the first steps in the app.
- Nom and Couleur always present.
- Quantities ignored.
- AI describes the structure only; never reads the whole file.

## My calls (to check)
- Custom fields are text only in v1.
- The name recipe is display-only; `nom` stays as typed.
- Imported wines never get a quantity or a slot.
- Re-import adds new wines only, never overwrites.
- Catalogue lives in a new IndexedDB store rather than as unplaced fiches.
- Sending the sample rows needs the same consent line as photo/voice.

## Left to the builder
Choice and pinning of the xlsx library; exact JSON schema and prompt for the structure call (with a fallback when invalid); UI wording; IndexedDB upgrade code and tests; performance for ~2000 rows; test fixtures built from an anonymised copy of the sample file.

## Order and releases
A (modular fiche) first, then B. Each is its own chantier branch and PR; A probably ships as 2.0.0 (storage format evolves), B as 2.1.0, decided at release time per `[Non publié]`.
