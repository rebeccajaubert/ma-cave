# Correction des noms compris par Gemini — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Après chaque lecture par Gemini (voix ou photo), corriger l'orthographe du nom, de l'appellation, de la région et du cépage d'après la mémoire des corrections, la cave et un dictionnaire de départ, de façon visible et réversible.

**Architecture:** Logique pure dans `js/lib.js` (clés de comparaison, distance, rapprochement, mémoire), testée dans `tests/correction.test.js`. Dictionnaire généré une fois par `scripts/build-vocab.mjs` dans `js/vocab.js`, chargé à la demande. Nouveau module d'interface `js/corrections.js` (mémoire dans `localStorage`, index des sources, zone sous les champs, apprentissage à l'enregistrement), branché dans `js/autofill.js`, `js/sheet.js`, `js/backup.js`.

**Tech Stack:** JavaScript sans dépendance (modules ES), `node --test`, Node 18+ (`fetch`) pour le script de génération.

**Spec:** `docs/superpowers/specs/2026-11-30-correction-noms-design.md`

## Global Constraints

- Travail uniquement dans `/Users/rebeccajaubert/cursor_projects/app_cave-correction-noms` (branche `chantier/correction-noms`) ; ne jamais toucher au dossier `app_cave` ni à la scène 3D / au rangement.
- Champs traités : `nom`, `appellation`, `region`, `cepage`, et seulement ceux que Gemini remplit (jamais un champ tapé à la main).
- Toute comparaison en minuscules sans accents ; une valeur du dictionnaire s'affiche avec une majuscule à chaque mot sauf `de, du, des, la, le, les, l', d', et, en, sur, sous` (hors début).
- Priorité : mémoire > cave > dictionnaire ; une correspondance exacte (hors mémoire) n'est jamais corrigée.
- `esc()` sur tout texte injecté dans du HTML ; textes et commentaires en français ; JSDoc sur les fonctions exportées.
- Un module ne réassigne jamais une variable d'un autre ; `scene.js` inchangé.
- Nouveau fichier de l'app → `APP_FILES` (`version.js`) et table d'import de `index.html` avec `?v=1.0.0` (numéro inchangé).
- SIRENE : personnes morales seulement (`est_entrepreneur_individuel=false`), unités actives ; citer « INSEE, base SIRENE » (Licence Ouverte Etalab) en tête de `js/vocab.js` et dans le README.
- `CHANGELOG.md` sous `## [Non publié]` ; aucun envoi GitHub, PR ou publication sans accord.

## Review Focus

1. Gemini renvoie un nom réel absent du dictionnaire mais voisin d'un nom présent (« Château Lafont » / « Château Lafon ») : une correction sûre n'a lieu que si l'écart est petit **et** unique ; sinon des propositions. → test dans Task 2.
2. Formulaire redessiné (photo prise ou retirée) après une correction : la zone de propositions et ce que Gemini avait compris survivent, la mémoire apprend quand même. → vérification dans Task 5.
3. Mémoire illisible ou d'un ancien format dans `localStorage`, ou `corrections` mal formé dans une sauvegarde : ignoré sans bloquer. → test dans Task 3.
4. Réponse Gemini avec un champ vide ou des espaces : aucune correction, aucune zone affichée. → test dans Task 2.
5. Dictionnaire pas encore chargé (première lecture hors ligne, import qui échoue) : la fiche se remplit quand même, corrigée avec mémoire et cave seulement. → vérification dans Task 5.

---

### Task 1: Clés de comparaison et distance

**Files:**
- Modify: `js/lib.js` (nouvelle section `// ---------- Correction des noms ----------` en fin de fichier)
- Test: `tests/correction.test.js` (nouveau)

**Interfaces:**
- Produces:
  - `normKey(s: string): string` — `norm()`, ponctuation / tirets / apostrophes → espace, espaces regroupés et rognés, mots `st`→`saint`, `ste`→`sainte`.
  - `soundKey(s: string): string` — clé de son française sur `normKey(s)`, sans espaces.
  - `editDistance(a: string, b: string): number` — distance de Damerau (transposition adjacente comptée 1).
  - `displayCase(s: string): string` — majuscule à chaque mot et après un trait d'union (« PICHON-LONGUEVILLE » → « Pichon-Longueville »), petits mots en minuscules hors début, `l'`/`d'` gardés collés (« Château de l'Hospital »).
  - `GENERIC_HEADS: string[]` — `['chateau', 'domaine', 'clos', 'mas', 'maison', 'champagne', 'vignobles', 'cave', 'cellier']`.

- [ ] **Step 1: Write the failing tests**

```js
import { normKey, soundKey, editDistance, displayCase } from '../js/lib.js';
test('normKey : accents, casse, ponctuation, Saint', () => {
  assert.equal(normKey('  Château  Pichon-Longueville  '), 'chateau pichon longueville');
  assert.equal(normKey("St-Émilion"), 'saint emilion');
  assert.equal(normKey("Château de l'Hospital"), 'chateau de l hospital');
});
test('soundKey : les fautes de la voix donnent la même clé', () => {
  assert.equal(soundKey('Château Tal Beau'), soundKey('Château Talbot'));
  assert.equal(soundKey('Sovignon'), soundKey('Sauvignon'));
  assert.equal(soundKey('Pouilly Fumé'), soundKey('Pouilli Fumer'));
  assert.notEqual(soundKey('Château Margaux'), soundKey('Château Marquis'));
});
test('editDistance : insertion, substitution, transposition', () => {
  assert.equal(editDistance('talbo', 'talbot'), 1);
  assert.equal(editDistance('merlto', 'merlot'), 1);
  assert.equal(editDistance('', 'abc'), 3);
});
test('displayCase : majuscules par mot, petits mots en minuscules', () => {
  assert.equal(displayCase('CHATEAU DE LA RIVIERE'), 'Chateau de la Riviere');
  assert.equal(displayCase("chateau de l'hospital"), "Chateau de l'Hospital");
  assert.equal(displayCase('les Carmes Haut-Brion'), 'Les Carmes Haut-Brion');
});
```

- [ ] **Step 2: Run `npm test` — Expected: FAIL (exports manquants)**
- [ ] **Step 3: Implement the four functions and `GENERIC_HEADS` in `js/lib.js`**

`soundKey` : règles appliquées dans cet ordre sur `normKey` sans espaces — `eau|au`→`o`, `ph`→`f`, `qu|q`→`k`, `c` devant `a o u` ou consonne→`k`, `ç`/`c` devant `e i y`→`s`, `y`→`i`, `h` muet supprimé (sauf dans `ch`), `ez|er|et` finaux→`e`, lettres doublées réduites, consonnes finales muettes `t s x d p` supprimées, `é è ê`→`e` (déjà fait par `norm`), `gn` conservé. Commentaires en français sur chaque règle non évidente.
- [ ] **Step 4: Run `npm test` — Expected: PASS (dont `undeclared`)**
- [ ] **Step 5: Commit** `git add js/lib.js tests/correction.test.js && git commit -m "Correction des noms : clés de comparaison et distance"`

### Task 2: Rapprochement d'une valeur

**Files:**
- Modify: `js/lib.js`
- Test: `tests/correction.test.js`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `buildIndex(values: string[]): Index` — dédoublonne par `normKey` (première graphie gardée), précalcule `normKey`, `soundKey`, la forme sans mot générique de tête, et regroupe par longueur pour ne comparer qu'aux longueurs voisines (± 3). Index opaque `{ entries, byKey: Map, bySound: Map, byLen: Map }`.
  - `matchValue(heard: string, src: { memory?: Map<string,string>, cave?: Index, dict?: Index }): Match` avec
    `Match = { entendu: string, valeur: string, etat: 'aucune'|'sure'|'doute', propositions: string[], source: 'memoire'|'cave'|'dico'|null }`.
  - `correctField(field: string, heard: string, src): Match` — pour `cepage`, découpe sur `,` et ` et `, rapproche chaque partie, recolle avec `', '` ; `etat` = le plus prudent des parties (`doute` > `sure` > `aucune`) ; `propositions` = celles de la première partie douteuse.
  - `MATCH_MAX = 3` (propositions au plus).

Règles (les valeurs pinnées par les tests ci-dessous font foi) :
- `heard` vide après `trim` → `{ etat: 'aucune', valeur: heard, propositions: [] }`.
- Mémoire : `memory.get(normKey(heard))` → `sure`, `source: 'memoire'`.
- Correspondance exacte `normKey` dans la cave → `aucune`, `valeur` = graphie de la cave ; dans le dictionnaire → `aucune`, `valeur` = `heard` inchangé.
- Longueur utile `L` = longueur de `normKey` sans espaces ni mot générique de tête ; `maxDist(L)` = 0 si L ≤ 4, 1 si L ≤ 7, 2 si L ≤ 12, sinon 3.
- Candidat « proche » : même `soundKey` (distance comptée 0) ou distance (sans mot générique de tête, si les deux en ont un **identique** ou si un seul en a un) ≤ `maxDist(L)`. Deux mots génériques **différents** (« Domaine X » / « Château X ») : jamais `sure`, au plus proposition.
- `sure` si exactement un candidat proche au meilleur score, et aucun autre candidat à moins de meilleur + 2 ; à égalité de score, la cave passe avant le dictionnaire (le candidat cave reste seul gagnant si le seul autre est du dictionnaire avec la même graphie normalisée).
- `doute` si des candidats sont à au plus `maxDist(L) + 1` sans gagnant unique ; `propositions` = 3 plus proches, cave d'abord à score égal, sans doublon `normKey`.
- Les valeurs proposées ou corrigées venant du dictionnaire passent par `displayCase` seulement si elles sont entièrement en majuscules ou minuscules (SIRENE) ; sinon gardées telles quelles.

- [ ] **Step 1: Write the failing tests**

```js
const cave = (l) => buildIndex(l), dict = (l) => buildIndex(l);
test('matchValue : faute courte corrigée d\'après la cave', () => {
  const m = matchValue('Château Talbo', { cave: cave(['Château Talbot']) });
  assert.deepEqual([m.etat, m.valeur, m.source], ['sure', 'Château Talbot', 'cave']);
});
test('matchValue : faute de la voix rattrapée par le son', () => {
  assert.equal(matchValue('Château Tal Beau', { dict: dict(['Château Talbot']) }).valeur, 'Château Talbot');
});
test('matchValue : « Talbot » seul retrouve « Château Talbot »', () => {
  assert.equal(matchValue('Talbot', { cave: cave(['Château Talbot']) }).etat, 'sure');
});
test('matchValue : un nom connu exact n\'est jamais remplacé par son voisin', () => {
  const d = dict(['Château Lagrange', 'Château La Grange']);
  assert.equal(matchValue('Château Lagrange', { dict: d }).etat, 'aucune');
  assert.equal(matchValue('Château Margaux', { dict: dict(['Château Margaux', 'Château Marquis de Terme']) }).etat, 'aucune');
});
test('matchValue : deux voisins → propositions, pas de correction', () => {
  const m = matchValue('Château Lagrang', { dict: dict(['Château Lagrange', 'Château La Grange']) });
  assert.equal(m.etat, 'doute'); assert.equal(m.valeur, 'Château Lagrang');
  assert.deepEqual(new Set(m.propositions), new Set(['Château Lagrange', 'Château La Grange']));
});
test('matchValue : un vin absent du dictionnaire n\'est pas imposé', () => {
  // « Lafont » (réel, absent) entre deux voisins aussi proches : proposé, jamais imposé
  const m = matchValue('Château Lafont', { dict: dict(['Château Lafon', 'Château Lafond']) });
  assert.notEqual(m.etat, 'sure');
  assert.deepEqual(new Set(m.propositions), new Set(['Château Lafon', 'Château Lafond']));
});
test('matchValue : Domaine X n\'est jamais changé seul en Château X', () => {
  assert.notEqual(matchValue('Domaine Leflaive', { dict: dict(['Château Leflaive']) }).etat, 'sure');
});
test('matchValue : la mémoire passe avant une vieille faute de la cave', () => {
  const memory = new Map([[normKey('Château Talbo'), 'Château Talbot']]);
  const m = matchValue('Château Talbo', { memory, cave: cave(['Château Talbo']) });
  assert.deepEqual([m.etat, m.valeur, m.source], ['sure', 'Château Talbot', 'memoire']);
});
test('matchValue : correspondance exacte → graphie de la cave', () => {
  const m = matchValue('chateau talbot', { cave: cave(['Château Talbot']) });
  assert.deepEqual([m.etat, m.valeur], ['aucune', 'Château Talbot']);
});
test('matchValue : la cave passe avant le dictionnaire', () => {
  assert.equal(matchValue('Bourgone', { cave: cave(['Bourgogne']), dict: dict(['Bourgogne']) }).source, 'cave');
});
test('matchValue : valeur vide → rien', () => {
  assert.equal(matchValue('   ', { dict: dict(['Bordeaux']) }).etat, 'aucune');
});
test('matchValue : nom SIRENE en majuscules affiché proprement', () => {
  assert.equal(matchValue('Chateau de la Rivierre', { dict: dict(['CHATEAU DE LA RIVIERE']) }).valeur, 'Chateau de la Riviere');
});
test('correctField : cépages corrigés un par un', () => {
  const m = correctField('cepage', 'Merlot, Cabernet Sovignon', { dict: dict(['Merlot', 'Cabernet Sauvignon', 'Cabernet Franc']) });
  assert.deepEqual([m.etat, m.valeur], ['sure', 'Merlot, Cabernet Sauvignon']);
});
```

- [ ] **Step 2: Run `npm test` — Expected: FAIL**
- [ ] **Step 3: Implement `buildIndex`, `matchValue`, `correctField`, `MATCH_MAX` in `js/lib.js`** ; si un seuil doit bouger pour faire passer un test, le seuil change, pas le test.
- [ ] **Step 4: Run `npm test` — Expected: PASS**
- [ ] **Step 5: Commit** `git commit -am "Correction des noms : rapprochement d'une valeur"` (avec `git add` des tests)

### Task 3: Mémoire des corrections (fonctions pures)

**Files:**
- Modify: `js/lib.js`
- Test: `tests/correction.test.js`

**Interfaces:**
- Consumes: Task 1, `matchValue` n'est pas utilisé.
- Produces (format `Memory = { v: 1, items: Array<{ champ: string, entendu: string, mot: string, date: number }> }`, `entendu` = `normKey`) :
  - `MEMORY_MAX = 500`
  - `readMemory(raw: unknown): Memory` — accepte une chaîne JSON ou un objet ; tout ce qui est illisible, d'un autre `v`, ou des entrées mal formées (champ hors des 4, textes vides ou > 200 caractères) → ignoré ; jamais d'exception.
  - `memoryMap(mem: Memory, champ: string): Map<string, string>` — `entendu` → `mot`, pour `matchValue`.
  - `learn(mem: Memory, { champ, entendu, enregistre, choisi, dansDico }, now: number): Memory` — nouvelle mémoire (aucune mutation) : supprime d'abord toute entrée `champ` dont `entendu === normKey(enregistre)` ; puis ajoute/remplace `normKey(entendu) → enregistre` si `normKey(entendu) !== normKey(enregistre)`, `!dansDico`, et (`choisi` ou même `soundKey` ou `editDistance(normKey…) ≤ max(2, ⌊0,4 × longueur⌋)`). Au-delà de `MEMORY_MAX`, les plus anciennes (`date`) tombent.
  - `forget(mem: Memory, champ: string, entendu: string): Memory` — `entendu` normalisé par `normKey`.
  - `mergeMemory(local: Memory, other: Memory): Memory` — union, `other` l'emporte à clé (`champ` + `entendu`) égale, borné.

- [ ] **Step 1: Write the failing tests**

```js
test('learn : retient une faute corrigée à la main', () => {
  const m = learn(readMemory(null), { champ: 'nom', entendu: 'Château Talbo', enregistre: 'Château Talbot' }, 1);
  assert.equal(memoryMap(m, 'nom').get('chateau talbo'), 'Château Talbot');
});
test('learn : ne retient pas un autre vin retapé', () => {
  const m = learn(readMemory(null), { champ: 'nom', entendu: 'Château Margaux', enregistre: 'Château Talbot' }, 1);
  assert.equal(m.items.length, 0);
});
test('learn : choisi dans les propositions → retenu même si éloigné', () => {
  assert.equal(learn(readMemory(null), { champ: 'nom', entendu: 'Pichon Baron', enregistre: 'Château Pichon Longueville Baron', choisi: true }, 1).items.length, 1);
});
test('learn : jamais une valeur du dictionnaire', () => {
  assert.equal(learn(readMemory(null), { champ: 'nom', entendu: 'Château Lagrange', enregistre: 'Château La Grange', dansDico: true }, 1).items.length, 0);
});
test('learn : enregistrer X efface « X → … »', () => {
  let m = learn(readMemory(null), { champ: 'nom', entendu: 'Château Talbo', enregistre: 'Château Talbot' }, 1);
  m = learn(m, { champ: 'nom', entendu: 'Château Talbo', enregistre: 'Château Talbo' }, 2);
  assert.equal(m.items.length, 0);
});
test('readMemory : illisible ou mal formé → vide, sans erreur', () => {
  for (const raw of ['{', '[]', '{"v":2,"items":[]}', { v: 1, items: [{ champ: 'prix', entendu: 'a', mot: 'b' }] }, 42]) assert.deepEqual(readMemory(raw).items, []);
});
test('mergeMemory : la sauvegarde l\'emporte, rien n\'est perdu', () => {
  const a = learn(readMemory(null), { champ: 'nom', entendu: 'Talbo', enregistre: 'Talbot' }, 1);
  const b = learn(readMemory(null), { champ: 'region', entendu: 'Bourgone', enregistre: 'Bourgogne' }, 2);
  assert.equal(mergeMemory(a, b).items.length, 2);
});
test('learn : bornée à MEMORY_MAX, les plus anciennes tombent', () => {
  let m = readMemory(null);
  for (let i = 0; i <= MEMORY_MAX; i++) m = learn(m, { champ: 'nom', entendu: `Talbo${i}x`, enregistre: `Talbo${i}`, choisi: true }, i);
  assert.equal(m.items.length, MEMORY_MAX); assert.ok(!m.items.some((x) => x.date === 0));
});
```

- [ ] **Step 2: Run `npm test` — Expected: FAIL**
- [ ] **Step 3: Implement in `js/lib.js`**
- [ ] **Step 4: Run `npm test` — Expected: PASS**
- [ ] **Step 5: Commit** `"Correction des noms : mémoire des corrections"`

### Task 4: Dictionnaire de départ

**Files:**
- Create: `scripts/build-vocab.mjs` (script Node sans dépendance, lancé à la main : `node scripts/build-vocab.mjs`)
- Create: `js/vocab.js` (généré ; ne pas éditer à la main — le dire en tête)
- Modify: `version.js` (`APP_FILES` : `'js/vocab.js'`), `index.html` (table d'import : `"./js/vocab.js": "./js/vocab.js?v=1.0.0"`), `.gitignore` (dossier de téléchargements `scripts/.cache/`), `README.md` (section « Dictionnaire de départ » : sources, date, licence, comment le refaire)
- Test: `tests/vocab.test.js` (nouveau)

**Interfaces:**
- Consumes: `normKey`, `editDistance`, `displayCase` (Task 1) importés de `../js/lib.js` par le script.
- Produces: `js/vocab.js` exporte `VOCAB: { nom: string[], appellation: string[], region: string[], cepage: string[] }` et `VOCAB_SOURCES: string` (sources et date). Aucun autre code.

Sources (téléchargements mis en cache dans `scripts/.cache/`, jamais commités ; aucun appel ne contient de donnée de l'utilisateur ; en-tête `User-Agent: ma-cave-vocab`) :
- **Appellations** : CSV INAO `https://static.data.gouv.fr/resources/aires-geographiques-des-aoc-aop/20251009-122320/2025-10-09-comagri-communes-aires-ao.csv` (latin-1, `;`, colonne « Aire géographique »). Il mêle vins et autres produits : ne garder que les appellations **viticoles**, en recoupant avec la liste des appellations du jeu INAO « Délimitation parcellaire des AOC viticoles » (data.gouv.fr, attribut nom d'appellation) ou, à défaut, avec Wikidata (instances d'appellation viticole française). Ajouter une courte liste écrite dans le script des grandes appellations étrangères (Rioja, Chianti Classico, Barolo, Porto…), avec la source consultée en commentaire.
- **Cépages** : CSV `https://github.com/OpenWines/area_cepages_france` (variétés plantées en France, surface > 0) + cépages Wikidata ayant au moins 5 liens Wikipédia (grands cépages étrangers).
- **Régions** : liste écrite dans le script (vignobles français et grandes régions étrangères), source consultée en commentaire.
- **Noms** :
  1. classements officiels (Médoc et Sauternes-Barsac 1855, Graves, Saint-Émilion) transcrits des pages de référence consultées (URL en commentaire) — graphie prioritaire ;
  2. Wikidata : `?w wdt:P31/wdt:P279* wd:Q156362` (domaine viticole), libellé `fr` sinon `en` ;
  3. SIRENE via `https://recherche-entreprises.api.gouv.fr/search?activite_principale=01.21Z,11.02B&est_entrepreneur_individuel=false&etat_administratif=A&departement=<dd>&per_page=25&page=<n>` pour chaque département (total plafonné à 10 000 par requête : découper par département), au plus 5 requêtes/s ; noms tirés de `nom_raison_sociale` et `siege.liste_enseignes` ; formes juridiques retirées en tête (`SCEA, EARL, GAEC, SARL, SAS, SASU, SA, SC, SCI, SCV, GFA, GFV, EURL, SNC, STE, SOCIETE`) puis articles de tête (`DU, DES, DE LA, DE L'`) ; ne garder que les noms qui commencent par `CHATEAU, DOMAINE, DOMAINES, CLOS, MAS, MAISON, CHAMPAGNE, VIGNOBLES, CAVE, CELLIER, CRU` ; `CHATEAU`→`Château`, `COTE(S)`→`Côte(s)` puis `displayCase`.
- Fusion : dédoublonnage par `normKey`, priorité classements > Wikidata > SIRENE ; tri alphabétique.

- [ ] **Step 1: Write the failing tests (`tests/vocab.test.js`)**

```js
import { VOCAB, VOCAB_SOURCES } from '../js/vocab.js';
import { normKey } from '../js/lib.js';
test('vocab : quatre listes non vides, sources citées', () => {
  for (const k of ['nom', 'appellation', 'region', 'cepage']) assert.ok(VOCAB[k].length > 0, k);
  assert.match(VOCAB_SOURCES, /SIRENE/); assert.match(VOCAB_SOURCES, /INAO/); assert.match(VOCAB_SOURCES, /Wikidata/);
});
test('vocab : aucun doublon après normalisation', () => {
  for (const [k, l] of Object.entries(VOCAB)) assert.equal(new Set(l.map(normKey)).size, l.length, k);
});
test('vocab : ni forme juridique ni nom tout en majuscules', () => {
  for (const n of VOCAB.nom) { assert.ok(!/^(SCEA|EARL|GAEC|SARL|SAS|GFA)\b/i.test(n), n); assert.notEqual(n, n.toUpperCase(), n); }
});
test('vocab : repères connus présents, orthographe de référence', () => {
  for (const n of ['Château Talbot', 'Château Margaux', 'Château Pichon Longueville Comtesse de Lalande']) assert.ok(VOCAB.nom.includes(n), n);
  for (const a of ['Saint-Julien', 'Chablis', 'Châteauneuf-du-Pape']) assert.ok(VOCAB.appellation.includes(a), a);
  assert.ok(!VOCAB.appellation.some((a) => /beurre|fromage|crème/i.test(a)), 'produits non viticoles');
  for (const c of ['Merlot', 'Cabernet Sauvignon', 'Chardonnay']) assert.ok(VOCAB.cepage.includes(c), c);
});
```

- [ ] **Step 2: Run `npm test` — Expected: FAIL (`js/vocab.js` absent)**
- [ ] **Step 3: Write `scripts/build-vocab.mjs`, run it, inspect the counts it prints per source**

Run: `node scripts/build-vocab.mjs` — Expected: compte par liste et par source ; `js/vocab.js` écrit. Relire un échantillon de 50 noms tirés au hasard de chaque source et corriger les règles de nettoyage tant qu'un échantillon montre un défaut systématique.
- [ ] **Step 4: Update `version.js`, `index.html`, `.gitignore`, `README.md`; run `npm test` — Expected: PASS (dont `version.test.js` et `undeclared`)**
- [ ] **Step 5: Commit** `git add scripts/build-vocab.mjs js/vocab.js tests/vocab.test.js version.js index.html .gitignore README.md && git commit -m "Dictionnaire de départ : appellations, cépages, régions, domaines"`

### Task 5: Correction dans la fiche (voix et photo)

**Files:**
- Create: `js/corrections.js` (module d'interface ; ajouter à `APP_FILES`, à la table d'import, et à la carte des modules en tête de `js/util.js`)
- Modify: `js/autofill.js` (`runVoice`, `runScan`, `applyScan`), `js/sheet.js` (`showForm`, `formDraft`, soumission, `submitCaseForm`), `js/menu.js` (écouteur `input` ligne ~140 : fermer la zone du champ tapé), `css/style.css`

**Interfaces:**
- Consumes: Tasks 1–4 ; `allBottles` (`data.js`) ; `esc` (`lib.js`) ; `$`, `toast` (`util.js`).
- Produces (dans `js/corrections.js`) :
  - `CORR_KEY = 'cave-corrections'` ; `getMemory(): Memory` ; `saveMemory(mem: Memory): boolean` (via `localStorage`, `false` si bloqué).
  - `CORR_FIELDS = ['nom', 'appellation', 'region', 'cepage']`
  - `correctOut(out: object, fields: string[], excludeId: string): Promise<Record<string, Match>>` — charge `./vocab.js` par `import()` une seule fois (échec → dictionnaire absent, sans erreur visible), construit les index (cave = fiches hors `demo`, hors `excludeId` ; index du dictionnaire mis en cache), corrige `out[f]` sur place pour `f` de `fields ∩ CORR_FIELDS` non vides, et renvoie les `Match` d'état `sure` ou `doute`.
  - `showCorrections(form: HTMLFormElement, notes: Record<string, Match>): void` — enregistre `form.dataset.heard` (JSON `{ champ: entendu }`, fusionné avec l'existant) et `form.dataset.notes` (JSON), puis dessine sous chaque champ concerné une `<div class="corr" data-for="champ">`.
  - `restoreCorrections(form, draft)` — redessine après `showForm(id, draft)` à partir de `draft._heard` / `draft._notes`.
  - `learnFromSave(snapshot: { heard: object, chosen: string[] }, rec: object): void` — appelle `learn` pour chaque champ de `heard`, avec `dansDico` calculé sur l'index du dictionnaire s'il est chargé, puis `saveMemory`. Pour les champs de `CORR_FIELDS` absents de `heard` (tapés à la main), appelle `forget(mem, champ, rec[champ])` : enregistrer X efface toujours « X → … ».
  - Gestion des clics (délégation sur `$('sheetBody')`, `data-act="corr-pick"` avec `data-for` et `data-i`, `data-act="corr-keep"`) : choisir remplit le champ, ajoute le champ à `form.dataset.chosen`, replie la zone en « Corrigé » ; « Remettre / Non, garder » remet `entendu`, retire la zone, et `saveMemory(forget(...))`.

Textes exacts (passés par `esc`) :
- sûr : `Corrigé (j'avais compris « ${entendu} »)` puis boutons des autres propositions et `Remettre « ${entendu} »` ;
- douteux : `Vouliez-vous dire ?` puis un bouton par proposition et `Non, garder « ${entendu} »` ;
- message d'état s'il y a au moins une note : `Fiche remplie : des noms ont été corrigés d'après votre cave. Vérifiez avant d'enregistrer.` (voix) / `Étiquette lue : des noms ont été corrigés d'après votre cave. Vérifiez avant d'enregistrer.` (photo).

Branchements :
- `runVoice` : après `readVoice`, `const notes = await correctOut(out, fields.filter((k) => !hand.includes(k)), id)` avant `mergeVoice` ; après l'écriture des champs, `showCorrections(f, pickSet(notes, set))` (seulement les champs effectivement écrits) ; revérifier le jeton et `f.dataset.id` après l'`await`.
- `runScan` : idem avant `applyScan` (champs vides seulement) ; `applyScan` renvoie aussi la liste des champs écrits.
- `formDraft` : ajoute `_heard`, `_notes`, `_chosen` ; `showForm` les restaure via `restoreCorrections`. Le filtre `!k.startsWith('_')` existant les exclut de la fiche.
- Soumission (`sheet.js`, fiche simple **et** `submitCaseForm`) : prendre l'instantané `{ heard, chosen }` du formulaire **avant** `saveRecord`/`persistBatch`, appeler `learnFromSave` **après** l'écriture réussie.
- `menu.js` (écouteur `input`) : retirer la `.corr` du champ tapé.
- CSS : `.corr` (texte 15 px `var(--muted)`, boutons `.btn` existants en `.btns`), dans le style de `.help`.

- [ ] **Step 1: Implement `js/corrections.js` and the wiring above**
- [ ] **Step 2: Run `npm test` — Expected: PASS (`undeclared`, `version`)**
- [ ] **Step 3: Verify locally, iPhone format** — `.claude/launch.json` du worktree (port libre, p. ex. 8766), `preview_start`, format mobile, `?debug`, rechargement forcé. Simuler Gemini en remplaçant `window.fetch` par `javascript_tool` pour renvoyer une réponse canned (`{ candidates: [{ content: { parts: [{ text: JSON.stringify({...}) }] } }] }`) ; clé factice via `localStorage`. Vérifier : faute corrigée + « Remettre » ; doute + choix ; champ tapé non touché ; photo puis redessin (zone conservée) ; enregistrement puis nouvelle fiche (mémoire appliquée) ; `import('./js/vocab.js')` bloqué → fiche remplie quand même ; console sans erreur.
- [ ] **Step 4: Commit** `"Correction des noms dans la fiche (voix et photo)"`

### Task 6: Sauvegardes et « Corrections retenues »

**Files:**
- Modify: `js/backup.js` (`exportData`, `restoreData`), `js/autofill.js` (`showScanSettings`), `js/sheet.js` (actions `data-act` des réglages, près de `scan-save` ligne ~405)

**Interfaces:**
- Consumes: `getMemory`, `saveMemory` (Task 5) ; `readMemory`, `mergeMemory`, `forget` (Task 3) ; `ask` (`util.js`).
- Produces: `showCorrectionsList(): void` dans `js/autofill.js`.

- Export : ajouter `corrections: getMemory()` à l'objet sauvegardé (format `version: 2` inchangé ; un ancien fichier sans ce champ reste valide).
- Restauration : une fois les fiches remplacées avec succès et avant `location.reload()`, si `d.corrections` → `saveMemory(mergeMemory(getMemory(), readMemory(d.corrections)))` ; un échec d'écriture n'annule pas la restauration (toast seulement).
- Réglages « Lecture automatique » : ligne `Corrections retenues (N)` (bouton `data-act="corr-list"`, affiché si N > 0) → écran listant `« entendu » → « mot »` (champ en petit), bouton `Oublier` par ligne (`data-act="corr-forget"`, `data-i`) confirmé par `ask('Oublier cette correction ? L\'app ne corrigera plus « … » en « … ».', 'Oublier')`, puis `Retour`.

- [ ] **Step 1: Implement**
- [ ] **Step 2: Run `npm test` — Expected: PASS**
- [ ] **Step 3: Verify locally (iPhone)** : sauvegarde → le JSON contient `corrections` ; restauration d'un fichier sans `corrections` et avec ; liste, « Oublier » confirmé, compteur à jour ; console sans erreur.
- [ ] **Step 4: Commit** `"Corrections retenues : sauvegarde, restauration, liste dans Réglages"`

### Task 7: Documentation, relecture

**Files:**
- Modify: `CHANGELOG.md` (`## [Non publié]` → `### Ajouté` : correction des noms d'après la cave, les corrections passées et un dictionnaire ; propositions sous le champ ; « Corrections retenues » ; dictionnaire et sources), `README.md` (fonctionnalité, structure : `js/corrections.js`, `js/vocab.js`, `scripts/build-vocab.mjs`), mode d'emploi dans `js/menu.js` (une phrase sur les propositions sous le champ)

- [ ] **Step 1: Update docs; run `npm test` — Expected: PASS**
- [ ] **Step 2: Run agent `code-reviewer`; fix « Bloquant » and « Important »; rerun if code changed**
- [ ] **Step 3: Commit** `"Correction des noms : journal et documentation"`
