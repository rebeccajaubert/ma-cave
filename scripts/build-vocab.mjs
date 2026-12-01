#!/usr/bin/env node
// Fabrique le dictionnaire de départ js/vocab.js (noms de vins, appellations, régions, cépages).
// Lancé à la main, une fois de temps en temps : `node scripts/build-vocab.mjs` (Node 18 ou plus, sans dépendance).
//
// Pourquoi un script gardé dans le dépôt : le dictionnaire CORRIGE SEUL ce que Gemini a mal lu. Une entrée fausse
// serait imposée à l'utilisateur ; chaque entrée doit donc venir d'une source téléchargée (jamais de mémoire), et
// la liste doit pouvoir être refaite à l'identique. Les téléchargements sont gardés dans scripts/.cache/ (jamais
// commités) : relancer le script ne refait que ce qui manque ; supprimer le dossier pour tout retélécharger.
//
// Aucune requête ne contient de donnée de l'utilisateur : seulement des listes publiques.

import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { normKey, displayCase, editDistance } from '../js/lib.js';

const CACHE = new URL('./.cache/', import.meta.url);
const OUT = new URL('../js/vocab.js', import.meta.url);
const UA = 'ma-cave-vocab';
const TODAY = new Date().toLocaleDateString('sv-SE');      // AAAA-MM-JJ, date locale (pas UTC)
mkdirSync(CACHE, { recursive: true });

const URLS = {
  inaoAires: 'https://static.data.gouv.fr/resources/aires-geographiques-des-aoc-aop/20251009-122320/2025-10-09-comagri-communes-aires-ao.csv',
  // Référentiel des produits SIQO (INAO, data.gouv.fr) : dit pour chaque appellation si c'est un vin (secteur,
  // catégorie). Préféré à la « Délimitation parcellaire des AOC viticoles » (même producteur) : 1 Mo au lieu de 267.
  inaoSiqo: 'https://static.data.gouv.fr/resources/referentiel-des-produits-sous-signe-officiel-didentification-de-la-qualite-et-de-lorigine-siqo/20251231-153733/2025-12-31-inao-ref-produit-siqo.csv',
  openWines: 'https://raw.githubusercontent.com/OpenWines/area_cepages_france/master/data/area_cepages_france_yearly.csv',
  wdqs: 'https://query.wikidata.org/sparql',
  sirene: 'https://recherche-entreprises.api.gouv.fr/search',
};

// ---------- Téléchargement poli, avec cache ----------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cachePath = (name) => new URL(name, CACHE);

/** Renvoie le contenu en cache, ou le fabrique avec `make()` (texte) et le garde. */
async function cached(name, make) {
  const f = cachePath(name);
  if (existsSync(f)) return readFileSync(f, 'utf8');
  const text = await make();
  writeFileSync(f, text);
  return text;
}

/**
 * GET avec nouvel essai sur 429 / 5xx / coupure : attente annoncée par le serveur (Retry-After),
 * sinon de plus en plus longue. `minWait` : attente minimale entre deux essais (Wikidata limite parfois à 1 requête/min).
 */
async function get(url, { accept, minWait = 2000, tries = 7, binary = false } = {}) {
  for (let i = 0; ; i++) {
    let res;
    try {
      res = await fetch(url, { headers: { 'User-Agent': UA, ...(accept ? { Accept: accept } : {}) } });
      if (res.ok) return binary ? Buffer.from(await res.arrayBuffer()) : await res.text();
    } catch (e) {
      if (i >= tries - 1) throw e;
    }
    if (res && ![429, 500, 502, 503, 504].includes(res.status)) throw new Error(`${res.status} ${url}`);
    if (i >= tries - 1) throw new Error(`${res ? res.status : 'réseau'} ${url} (abandon après ${tries} essais)`);
    const after = Number(res?.headers.get('retry-after')) * 1000 || 0;
    const wait = Math.max(minWait * 2 ** i, after, minWait);
    console.log(`  … ${res ? res.status : 'coupure'}, nouvel essai dans ${Math.round(wait / 1000)} s`);
    await sleep(wait);
  }
}

// Wikidata (WDQS) : au plus une requête par minute quand le service est surchargé ; on espace donc nos deux requêtes.
let lastWdqs = 0;
async function sparql(name, query) {
  return JSON.parse(await cached(name, async () => {
    const wait = lastWdqs + 65000 - Date.now();
    if (lastWdqs && wait > 0) { console.log(`  … Wikidata : pause de ${Math.round(wait / 1000)} s`); await sleep(wait); }
    const text = await get(`${URLS.wdqs}?query=${encodeURIComponent(query)}`, { accept: 'application/sparql-results+json', minWait: 65000, tries: 5 });
    lastWdqs = Date.now();
    JSON.parse(text);   // une page d'erreur HTML ne doit pas entrer dans le cache
    return text;
  }));
}

/** Lecteur CSV minimal (guillemets doublés, séparateur au choix) : pas de dépendance à installer. */
function parseCsv(text, sep) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...rest] = rows.filter((r) => r.length > 1);
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h.replace(/^\uFEFF/, '').trim(), (r[i] ?? '').trim()])));
}

/** displayCase, sauf « à » qui reste en minuscule (« Muscat blanc à petits grains ») : displayCase ne le connaît pas. */
const caseName = (s) => displayCase(s).replace(/ À /g, ' à ');

/** Espaces insécables et doubles espaces ramenés à un espace simple. */
const tidy = (s) => String(s ?? '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- Fusion : dédoublonnage par clé normalisée, la première graphie gagne ----------

/** Fusionne des listes par ordre de priorité ; compte ce que chaque source apporte en propre. */
function merge(label, sources) {
  const seen = new Map();
  for (const [src, names] of sources) {
    let added = 0;
    for (const raw of names) {
      const n = tidy(raw), k = normKey(n);
      if (!k || seen.has(k)) continue;
      seen.set(k, n); added++;
    }
    console.log(`  ${label} ← ${src} : ${names.length} lus, ${added} ajoutés`);
    // Liste de chaque source gardée à côté du cache, pour relire un échantillon (jamais commitée).
    writeFileSync(cachePath(`relecture-${label}-${normKey(src).replace(/ /g, '-').slice(0, 40).replace(/-+$/, '')}.json`), JSON.stringify(names.map(tidy), null, 0));
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }));
}

// ---------- Appellations ----------

// Grandes appellations étrangères (liste courte, écrite à la main). Chaque nom a été retrouvé, à l'orthographe près,
// dans une page consultée le 2026-11-30 :
//   Espagne  : https://fr.wikipedia.org/wiki/Viticulture_en_Espagne
//   Italie   : https://fr.wikipedia.org/wiki/Viticulture_en_Italie et https://en.wikipedia.org/wiki/List_of_Italian_DOCG_wines (Chianti Classico, Conegliano Valdobbiadene)
//   Portugal : https://fr.wikipedia.org/wiki/Viticulture_au_Portugal
//   Hongrie  : https://fr.wikipedia.org/wiki/Tokaji
const FOREIGN_APPELLATIONS = [
  'Rioja', 'Ribera del Duero', 'Priorat', 'Rías Baixas', 'Rueda', 'Toro', 'Cava', 'Jerez', 'Xérès', 'Penedès', 'Navarra', 'Jumilla', 'Txakoli',
  'Chianti', 'Chianti Classico', 'Brunello di Montalcino', 'Vino Nobile di Montepulciano', "Montepulciano d'Abruzzo", 'Barolo', 'Barbaresco',
  'Amarone della Valpolicella', 'Valpolicella', 'Valpolicella Ripasso', 'Recioto della Valpolicella', 'Soave', 'Prosecco', 'Conegliano Valdobbiadene',
  'Bolgheri', 'Franciacorta', 'Asti', "Moscato d'Asti", "Barbera d'Asti", 'Lambrusco', 'Marsala', 'Taurasi', 'Gavi', 'Primitivo di Manduria',
  'Porto', 'Vinho Verde', 'Douro', 'Dão', 'Madère', 'Bairrada', 'Alentejo',
  'Tokaji',
];

/**
 * Une appellation INAO à plusieurs noms (« Hermitage ou Ermitage ou l'Hermitage… ») donne chacun de ses noms.
 * @param {string} name
 * @param {boolean} climat dénomination (climat, lieu-dit) : son second nom n'est gardé que s'il commence comme le
 *   premier (« Meursault ou Meursault Côte de Beaune ») ; seul (« Les Feusselotes », « sur la Garenne »), ce ne
 *   serait qu'un nom de parcelle, faux repère pour la correction.
 */
function alternatives(name, climat = false) {
  const parts = tidy(name.replace(/\(.*?\)/g, ' ')).split(/ ou |, /).map(tidy).filter(Boolean);
  const head = normKey(parts[0]).split(' ')[0];
  return parts.filter((p, i) => {
    if (/ et |complété|suivi d/i.test(p)) return false;      // « Bourg et Bourgeais », « … complété par un climat »
    if (/^l['’]/i.test(p)) return false;                      // « l'Hermitage » : doublon d'« Hermitage »
    if (/ (blanc|rouge|rosé)$/.test(p)) return false;        // « … Les Chaillots blanc » : couleur, pas un nom
    if (i === 0) return true;
    if (climat) return normKey(p).split(' ')[0] === head;
    // Un second nom d'un seul mot (« Vin de Corse ou Corse », « Hermitage ou Ermitage ») n'est qu'un raccourci :
    // seul, il deviendrait un faux repère.
    return normKey(p).includes(' ');
  });
}

let igpNames = [];

async function appellations() {
  console.log('Appellations');
  const siqo = parseCsv(await cached('inao-siqo.csv', () => get(URLS.inaoSiqo)), ',');
  // Vins seulement : secteur VITICOLE mêle cidres, rhums, eaux-de-vie ; la catégorie « Vin … » les écarte.
  const wine = siqo.filter((r) => r.secteur === 'VITICOLE' && /^Vin\b/.test(r.categorie) && r.signe_fr === 'AOC');
  const wineNames = [...new Set([...new Set(wine.map((r) => r.appellation))].flatMap((n) => alternatives(n))
    .concat([...new Set(wine.map((r) => r.denomination))].flatMap((n) => alternatives(n, true))))];
  // Pour reconnaître un vin dans le fichier des aires, tous les noms comptent (même un nom de parcelle seul).
  const wineKeys = new Set(wine.flatMap((r) => [r.appellation, r.denomination]).flatMap((n) => alternatives(n)).map(normKey));

  // Le fichier des aires est en Windows-1252 (apostrophes typographiques, « œ ») et non en latin-1 strict.
  const raw = existsSync(cachePath('inao-aires.csv'))
    ? readFileSync(cachePath('inao-aires.csv'))
    : await get(URLS.inaoAires, { binary: true }).then((b) => { writeFileSync(cachePath('inao-aires.csv'), b); return b; });
  const aires = parseCsv(new TextDecoder('windows-1252').decode(raw), ';');
  const airesNames = [...new Set(aires.map((r) => tidy(r['Aire géographique'].replace(/\(.*?\)/g, ' '))))];
  // Le fichier des aires mêle beurres, fromages, volailles… : on ne garde que les noms que le référentiel classe en vin.
  const airesWine = airesNames.filter((n) => !/ ou |suivi d|complété/i.test(n) && wineKeys.has(normKey(n)));
  console.log(`  aires INAO : ${airesNames.length} noms distincts, ${airesWine.length} viticoles`);

  // Noms d'IGP viticoles (« Ardèche », « Pays d'Oc ») : pas ajoutés aux appellations (la spec s'en tient aux AOC),
  // mais servent à écarter les « domaines » de Wikidata qui ne sont qu'un nom de lieu.
  igpNames = [...new Set(siqo.filter((r) => r.secteur === 'VITICOLE' && r.signe_ue === 'IGP').map((r) => r.appellation))].flatMap((n) => alternatives(n));
  return merge('appellation', [
    ['INAO aires géographiques (recoupées avec le référentiel SIQO)', airesWine],
    ['INAO référentiel SIQO (vins AOC)', wineNames],
    ['liste étrangère du script', FOREIGN_APPELLATIONS],
  ]);
}

// ---------- Régions ----------

// Régions viticoles (liste écrite à la main ; chaque nom retrouvé dans une page consultée le 2026-11-30) :
//   France : https://fr.wikipedia.org/wiki/Viticulture_en_France
//   Étranger : https://fr.wikipedia.org/wiki/Viticulture_en_Italie, …_en_Espagne, …_au_Portugal, …_aux_États-Unis,
//   …_en_Argentine, …_en_Australie, …_en_Nouvelle-Zélande, …_en_Allemagne, …_en_Afrique_du_Sud
//   (les pays producteurs eux-mêmes, souvent écrits dans le champ « région » pour un vin étranger, y figurent aussi).
const REGIONS = [
  'Alsace', 'Beaujolais', 'Bordeaux', 'Bourgogne', 'Bugey', 'Champagne', 'Corse', 'Jura', 'Languedoc', 'Languedoc-Roussillon', 'Loire',
  'Lorraine', 'Provence', 'Rhône', 'Roussillon', 'Savoie', 'Sud-Ouest', 'Vallée de la Loire', 'Vallée du Rhône',
  'Toscane', 'Piémont', 'Vénétie', 'Sicile', 'Pouilles', 'Sardaigne', 'Frioul', 'Abruzzes', 'Lombardie', 'Campanie', 'Trentin-Haut-Adige',
  'Rioja', 'Ribera del Duero', 'Catalogne', 'Priorat', 'Navarre', 'Galice', 'Castille-La Manche', 'Andalousie',
  'Douro', 'Alentejo', 'Dão', 'Minho', 'Madère',
  'Californie', 'Napa Valley', 'Sonoma', 'Oregon', 'État de Washington',
  'Mendoza', 'Salta', 'Barossa Valley', 'Australie-Méridionale', 'Hunter Valley', 'Margaret River', 'Marlborough', "Hawke's Bay", 'Central Otago',
  'Moselle', 'Rheingau', 'Palatinat', 'Rheinhessen', 'Franconie', 'Bade',
  'Stellenbosch', 'Paarl', 'Constantia', 'Franschhoek',
  'Italie', 'Espagne', 'Portugal', 'Allemagne', 'Suisse', 'Autriche', 'Hongrie', 'Grèce', 'États-Unis', 'Argentine', 'Chili',
  'Australie', 'Nouvelle-Zélande', 'Afrique du Sud',
];

// ---------- Cépages ----------

// Abréviations du fichier FranceAgriMer (OpenWines) développées pour retrouver le nom dans Wikidata.
// Formes cibles : libellés Wikidata (« Alicante Bouschet », « Muscat blanc à petits grains », « Muscat de Hambourg »).
const OW_ABBR = [[/^CABER\./, 'CABERNET '], [/^GR\./, 'GROS '], [/^PT\./, 'PETIT '], [/^MUSC\.PTS\.GRAINS/, 'MUSCAT BLANC A PETITS GRAINS'],
  [/^ALICANTE H\.BOUS\.?/, 'ALICANTE BOUSCHET'], [/ALEXANDR\.?$/, "D'ALEXANDRIE"], [/^MUSCAT HAMBOURG/, 'MUSCAT DE HAMBOURG']];
const OW_SKIP = /^(AUTRES|INCONNU|HYBRID|VINIFS)/i;          // lignes de regroupement, pas des cépages
const COLOUR = { N: 'noir', B: 'blanc', G: 'gris', RS: 'rose', RG: 'rouge' };

// Ni cépages de cuve ni cépages tout court, pourtant classés « cépage » par Wikidata : raisins de table, une personne
// (« Giulio Questi »), un vin antique (« Cécube »). Pas de filtre par classe possible : vérifié le 2026-11-30, Wikidata
// marque aussi « Flame Seedless » ou « Ruby Roman » comme « cépage vinifère » (P366 = Q139941266). Liste explicite donc.
const NOT_WINE_GRAPE = new Set(['Giulio Questi', 'Cécube', 'Flame Seedless', 'Ruby Roman', 'Red Globe', 'Shine Muscat', 'Sultanine',
  'Italia', 'Cardinal', 'Dattier de Beyrouth', 'Black Corinth', 'Perle', 'Perle de Czabah'].map(normKey));

// Noms de famille qu'on dit seuls (« du cabernet », « un muscat ») : ils ne sont pas des cépages à part entière dans les
// listes, il faut donc les déduire des sources, jamais les écrire de mémoire. Deux règles :
// - premier mot commun à au moins deux cépages plantés en France (OpenWines / FranceAgriMer, après développement des
//   abréviations : « CABER.SAUVIGNON N » et « CABERNET FRANC N » → « Cabernet ») ;
// - cépage connu (≥ 5 articles Wikipédia) nommé « X noir/blanc/gris… » : « X » seul (« Mondeuse noire » → « Mondeuse »),
//   comme « GAMAY N » → « Gamay » plus bas.
// Sources : https://raw.githubusercontent.com/OpenWines/area_cepages_france/master/data/area_cepages_france_yearly.csv
// et https://query.wikidata.org (cépages, Q958314). Exclus : adjectifs des abréviations (« GR. », « PT. »), et
// « Douce » (« Douce noire » se dit en entier : « douce » seul est un mot courant, il serait corrigé à tort).
const NOT_FAMILY = new Set(['gros', 'petit', 'petite', 'douce']);
const COLOUR_TAIL = /^(\S+) (noir|noire|blanc|blanche|gris|grise|rouge)$/i;

/** Libellé Wikidata d'un cépage : sans précision entre parenthèses, avec majuscules (« cabernet sauvignon » → « Cabernet Sauvignon »). */
const grapeLabel = (s) => caseName(tidy(String(s ?? '').replace(/\(.*?\)/g, ' ').replace(/\s(N|B|G|Rs|Rg)$/, '')));   // « Carignan N »

async function cepages() {
  console.log('Cépages');
  const wd = await sparql('wikidata-cepages.json', `SELECT ?g ?fr ?en ?s WHERE {
    ?g wdt:P31 wd:Q958314 ; wikibase:sitelinks ?s .
    OPTIONAL { ?g rdfs:label ?fr FILTER(lang(?fr) = "fr") }
    OPTIONAL { ?g rdfs:label ?en FILTER(lang(?en) = "en") } }`);
  const grapes = wd.results.bindings.map((b) => ({ fr: b.fr?.value, en: b.en?.value, links: Number(b.s.value) }))
    .filter((g) => (g.fr || g.en) && !/^Q\d+$/.test(g.fr || g.en));
  // Tous les cépages de Wikidata servent à retrouver la bonne graphie (accents) des noms du fichier français.
  const byKey = new Map();
  // Chaque clé renvoie au libellé qui la porte (« Gamay », libellé anglais, ne devient pas « Gamay noir », libellé français).
  for (const g of grapes) for (const l of [g.fr, g.en]) if (l && !byKey.has(normKey(grapeLabel(l)))) byKey.set(normKey(grapeLabel(l)), grapeLabel(l));

  const ow = parseCsv(await cached('openwines-cepages.csv', () => get(URLS.openWines)), ',');
  const planted = [...new Set(ow.filter((r) => Number(r.surface_ha) > 0).map((r) => r.type_cepage))].filter((n) => !OW_SKIP.test(n));
  const french = [], unmatched = [];
  for (const code of planted) {
    const m = code.match(/^(.*?)[\s.]+(N|B|G|RS|RG)$/);              // « ALICANTE H.BOUS.N » : code collé au point
    let base = (m ? m[1] : code);
    for (const [re, to] of OW_ABBR) base = base.replace(re, to);
    base = tidy(base);
    // « PINOT N » : le cépage s'appelle « Pinot noir » ; « MERLOT N » : « Merlot ». On garde les formes connues de Wikidata.
    // « GR.MANSENG BLANC B » : Wikidata dit « Gros Manseng », sans la couleur.
    const forms = [m ? `${base} ${COLOUR[m[2]]}` : null, base, base.replace(/ (BLANC|NOIR|GRIS)$/, '')].filter(Boolean).filter((f) => byKey.has(normKey(f))).map((f) => byKey.get(normKey(f)));
    // Le nom du fichier lui-même, sans la couleur (« GAMAY N » → « Gamay »), est gardé aussi : c'est souvent ainsi
    // qu'on l'écrit. Graphie de Wikidata s'il y est (accents), sinon celle du fichier, sans accents (toléré).
    if (/\./.test(base)) { unmatched.push(`${code} (abandonné : abréviation)`); continue; }
    const own = byKey.get(normKey(base)) || caseName(base);
    if (!forms.length) unmatched.push(own);
    french.push(...new Set([...forms, own]));
  }
  console.log(`  OpenWines : ${planted.length} cépages plantés ; sans équivalent Wikidata : ${unmatched.join(', ') || 'aucun'}`);
  // Familles dites seules (voir NOT_FAMILY plus haut) : premier mot partagé par au moins deux cépages plantés.
  const heads = new Map();
  for (const code of planted) {
    let base = code.replace(/[\s.]+(N|B|G|RS|RG)$/, '');
    for (const [re, to] of OW_ABBR) base = base.replace(re, to);
    const words = tidy(base).split(' ');
    if (words.length < 2 || /\./.test(words[0])) continue;
    const k = normKey(words[0]); if (!heads.has(k)) heads.set(k, new Set()); heads.get(k).add(normKey(base));
  }
  const families = [...heads].filter(([k, set]) => set.size >= 2 && !NOT_FAMILY.has(k)).map(([k]) => byKey.get(k) || caseName(k));
  for (const g of grapes) {
    const m = g.links >= 5 && grapeLabel(g.fr || g.en).match(COLOUR_TAIL);
    if (m && !NOT_FAMILY.has(normKey(m[1]))) families.push(byKey.get(normKey(m[1])) || caseName(m[1]));
  }
  console.log(`  Familles dites seules : ${[...new Set(families)].join(', ')}`);
  french.push(...families);
  // Grands cépages étrangers : au moins 5 articles Wikipédia (les cépages obscurs feraient des voisins trompeurs).
  const famous = grapes.filter((g) => g.links >= 5).map((g) => grapeLabel(g.fr || g.en))
    .filter((n) => !NOT_WINE_GRAPE.has(normKey(n)) && !/\b(doc|docg|aoc|dop)$|de table\b/i.test(n));
  return merge('cepage', [['OpenWines / FranceAgriMer (plantés en France)', french], ['Wikidata (≥ 5 articles Wikipédia)', famous]]);
}

// ---------- Noms de domaines ----------

// Classements officiels, recopiés des pages consultées le 2026-11-30 (graphie prioritaire sur toute autre source) :
//   1855 (classement actuel des rouges et des blancs) : https://fr.wikipedia.org/wiki/Classification_officielle_des_vins_de_Bordeaux_de_1855
//   Graves (et deux crus fusionnés depuis, cités sur la page, encore en cave) : https://fr.wikipedia.org/wiki/Classement_des_vins_de_Graves
//   Saint-Émilion, classements de 2012 et 2022 : https://fr.wikipedia.org/wiki/Classements_des_vins_de_Saint-Émilion
const CLASSEMENTS = [
  // 1855, rouges
  'Château Margaux', 'Château Lafite Rothschild', 'Château Latour', 'Château Mouton Rothschild', 'Château Haut-Brion',
  'Château Brane-Cantenac', 'Château Durfort-Vivens', 'Château Lascombes', 'Château Rauzan-Gassies', 'Château Rauzan-Ségla',
  'Château Pichon-Longueville', 'Château Pichon Longueville Comtesse de Lalande', "Château Cos d'Estournel", 'Château Montrose',
  'Château Ducru-Beaucaillou', 'Château Gruaud Larose', 'Château Léoville Barton', 'Château Léoville Las Cases', 'Château Léoville Poyferré',
  'Château La Lagune', 'Château Boyd-Cantenac', 'Château Cantenac Brown', 'Château Desmirail', 'Château Ferrière', 'Château Giscours',
  "Château d'Issan", 'Château Kirwan', 'Château Malescot Saint-Exupéry', "Château Marquis d'Alesme Becker", 'Château Palmer',
  'Château Calon-Ségur', 'Château Lagrange', 'Château Langoa Barton',
  'Château La Tour Carnet', 'Château Marquis de Terme', 'Château Pouget', 'Château Prieuré-Lichine', 'Château Duhart-Milon',
  'Château Lafon-Rochet', 'Château Beychevelle', 'Château Branaire-Ducru', 'Château Saint-Pierre', 'Château Talbot',
  'Château Belgrave', 'Château Camensac', 'Château Cantemerle', 'Château Dauzac', 'Château du Tertre', "Château d'Armailhac",
  'Château Batailley', 'Château Clerc Milon', 'Château Croizet-Bages', 'Château Grand-Puy Ducasse', 'Château Grand-Puy-Lacoste',
  'Château Haut-Bages Libéral', 'Château Haut-Batailley', 'Château Lynch-Bages', 'Château Lynch-Moussas', 'Château Pédesclaux',
  'Château Pontet-Canet', 'Château Cos Labory',
  // 1855, blancs (Sauternes et Barsac)
  "Château d'Yquem", 'Château Climens', 'Château Coutet', 'Château Guiraud', 'Château Clos Haut-Peyraguey', 'Château Lafaurie-Peyraguey',
  'Château La Tour Blanche', 'Château Rabaud-Promis', 'Château de Rayne-Vigneau', 'Château Rieussec', 'Château Sigalas Rabaud',
  'Château Suduiraut', 'Château Broustet', 'Château Caillou', 'Château Doisy Daëne', 'Château Doisy-Dubroca', 'Château Doisy-Védrines',
  'Château de Myrat', 'Château Nairac', 'Château Suau', "Château d'Arche", 'Château Filhot', 'Château Lamothe', 'Château Lamothe Guignard',
  'Château de Malle', 'Château Romer', 'Château Romer du Hayot',
  // Graves
  'Château Bouscaut', 'Château Carbonnieux', 'Domaine de Chevalier', 'Château Couhins', 'Château Couhins-Lurton', 'Château de Fieuzal',
  'Château Haut-Bailly', 'Château Latour-Martillac', 'Château Malartic-Lagravière', 'Château La Mission Haut-Brion', 'Château Olivier',
  'Château Pape Clément', 'Château Smith Haut Lafitte', 'Château La Tour Haut-Brion', 'Château Laville Haut-Brion',
  // Saint-Émilion 2022
  'Château-Figeac', 'Château Pavie', 'Château Beau-Séjour Bécot', 'Château Beauséjour', 'Château Belair Monange', 'Château Canon',
  'Château Canon La Gaffelière', 'Château Larcis Ducasse', 'Château Pavie-Macquin', 'Château Troplong-Mondot', 'Château Trottevieille',
  'Château Valandraud', 'Clos Fourtet', 'La Mondotte',
  'Château Badette', 'Château Balestard La Tonnelle', 'Château Barde-Haut', 'Château Bellefont-Belcier', 'Château Bellevue', 'Château Berliquet',
  'Château Boutisse', 'Château Cadet-Bon', 'Château Cap de Mourlin', 'Château Chauvin', 'Château Clos de Sarpe', 'Château Corbin',
  'Château Corbin Michotte', 'Château Côte de Baleau', 'Château Croix de Labrie', 'Château Dassault', 'Château de Ferrand', 'Château de Pressac',
  'Château Destieux', 'Château Faugères', 'Château Fleur Cardinale', 'Château Fombrauge', 'Château Fonplégade', 'Château Fonroque',
  'Château Franc Mayne', 'Château Grand Corbin', 'Château Grand Corbin-Despagne', 'Château Grand Mayne', 'Château Guadet', 'Château Haut-Sarpe',
  'Château Jean Faure', 'Château La Commanderie', 'Château La Confession', 'Château La Couspaude', 'Château La Croizille', 'Château La Dominique',
  'Château La Fleur Morange', 'Château La Marzelle', 'Château La Serre', 'Château La Tour Figeac', 'Château Laniote', 'Château Larmande',
  'Château Laroque', 'Château Laroze', 'Château Le Châtelet', 'Château Le Prieuré', 'Château Mangot', 'Château Monbousquet', 'Château Montlabert',
  'Château Montlisse', 'Château Moulin du Cadet', 'Château Peby Faugères', 'Château Petit Faurie de Soutard', 'Château Ripeau', 'Château Rochebelle',
  'Château Rol Valentin', 'Château St-Georges-Côte-Pavie', 'Château Sansonnet', 'Château Soutard', 'Château Tour Baladoz',
  'Château Tour Saint Christophe', 'Château Villemaurine', 'Château Yon-Figeac', 'Clos Badon Thunevin', "Clos de l'Oratoire", 'Clos des Jacobins',
  'Clos Dubreuil', 'Clos Saint-Julien', 'Clos Saint-Martin', 'Couvent des Jacobins', 'Lassègue',
  // Saint-Émilion 2012 (crus sortis du classement depuis, encore en cave)
  'Château Angélus', 'Château Ausone', 'Château Cheval Blanc', 'Château La Gaffelière', 'Château La Mondotte', 'Château Faurie de Souchard',
  'Château Grand-Pontet', 'Château les Grandes Murailles', "Château Quinault l'Enclos", 'Château Tertre Daugay', 'Château Quintus',
  'Clos la Madeleine',
];

/** Libellé Wikidata d'un domaine : sans précision entre parenthèses (« Château Saint-Pierre (domaine viticole) »). */
// Le classement de Wikidata est imparfait : distilleries, bâtiments du patrimoine liés au vin, termes génériques.
// Granges dîmières andalouses (« Cilla del Cabildo », « Casa de los Diezmos »), pressoirs taillés dans la roche,
// foires : Wikidata les range parmi les domaines viticoles, ce ne sont pas des vins.
const WD_NOT_DOMAIN = /distill|destil|brewer|brasserie|cidrer|whisk|^category:|former|interpretation|calvary|palace|mansion|farm building|street|dépendances|ancienne |chartreuse|\bcilla\b|\bdiezmos\b|\blagares\b|renaissance faire|\d/i;
const WD_GENERIC = new Set(['weingut', 'winery', 'appellation regionale', 'appellation communale', 'negociant manipulant', 'winecellar cooperative']);

function wikidataName(s) {
  let n = tidy(String(s ?? '').replace(/\(.*?\)/g, ' '));
  if (!n || /^Q\d+$/.test(n) || n.length < 3) return null;
  // Forme juridique en fin de libellé (« Marchesi Antinori Srl », « … & Co Ltd ») : pas une partie du nom du vin.
  n = tidy(n.replace(/,?\s+(?:&\s*Co\.?\s+)?(?:S\.?r\.?l\.?|Ltd\.?|Limited|LLC|Inc\.?|GmbH|S\.?p\.?A\.?)$/i, ''));
  if (n === n.toUpperCase()) n = displayCase(n);
  return n[0].toUpperCase() + n.slice(1);                    // « château X » → « Château X »
}

async function wikidataDomaines() {
  const wd = await sparql('wikidata-domaines.json', `SELECT DISTINCT ?w ?fr ?en WHERE {
    ?w wdt:P31/wdt:P279* wd:Q156362 .
    OPTIONAL { ?w rdfs:label ?fr FILTER(lang(?fr) = "fr") }
    OPTIONAL { ?w rdfs:label ?en FILTER(lang(?en) = "en") } }`);
  const one = new Map();                                      // un seul libellé par élément (plusieurs lignes possibles)
  for (const b of wd.results.bindings) if (!one.has(b.w.value) || b.fr) one.set(b.w.value, b.fr?.value || b.en?.value);
  // Le classement de Wikidata est imparfait : quelques distilleries ou brasseries s'y glissent.
  return [...one.values()].map(wikidataName).filter((n) => n && !WD_NOT_DOMAIN.test(n) && !WD_GENERIC.has(normKey(n)));
}

// SIRENE (recherche-entreprises.api.gouv.fr) : culture de la vigne (01.21Z) et vinification (11.02B),
// personnes morales actives seulement — jamais d'entrepreneur individuel, dont le nom est celui d'un particulier.
const DEPARTEMENTS = [...Array.from({ length: 95 }, (_, i) => String(i + 1).padStart(2, '0')).filter((d) => d !== '20'), '2A', '2B', '971', '972', '973', '974', '976'];
const NAF = ['01.21Z', '11.02B'];
const API_CAP = 10000;                                       // l'API ne pagine pas au-delà de 10 000 résultats
let lastApi = 0;

async function sirenePage(dep, codes, page) {
  // Au plus 5 requêtes par seconde : chaque requête réserve son créneau avant d'attendre (requêtes en parallèle).
  const slot = Math.max(Date.now(), lastApi + 210);
  lastApi = slot;
  await sleep(Math.max(0, slot - Date.now()));
  const q = new URLSearchParams({ activite_principale: codes.join(','), est_entrepreneur_individuel: 'false', etat_administratif: 'A', departement: dep, per_page: '25', page: String(page) });
  return JSON.parse(await get(`${URLS.sirene}?${q}`, { minWait: 2000 }));
}

/** Toutes les unités d'un département (découpé par code d'activité si le département dépasse le plafond de l'API). */
async function sireneDep(dep, codes = NAF) {
  const name = `sirene-${dep}-${codes.join('_')}.json`;
  return JSON.parse(await cached(name, async () => {
    const first = await sirenePage(dep, codes, 1);
    if (first.total_results > API_CAP) {
      if (codes.length === 1) throw new Error(`${dep} ${codes[0]} : ${first.total_results} résultats, plus que le plafond de l'API`);
      const parts = [];
      for (const c of codes) parts.push(...(await sireneDep(dep, [c])));
      return JSON.stringify(parts);
    }
    // Pages suivantes : 5 à la fois (le serveur met ~1 s à répondre ; le créneau de sirenePage garde le rythme).
    const pages = Array.from({ length: Math.max(0, first.total_pages - 1) }, (_, i) => i + 2);
    const results = [first.results];
    for (let i = 0; i < pages.length; i += 5) {
      results.push(...(await Promise.all(pages.slice(i, i + 5).map(async (p) => (await sirenePage(dep, codes, p)).results))));
    }
    const units = results.flat();
    // Seuls le nom, les enseignes, la forme juridique et la diffusion sont gardés en cache.
    return JSON.stringify(units.map((u) => ({ n: u.nom_raison_sociale, e: u.siege?.liste_enseignes || [], j: u.nature_juridique, d: u.statut_diffusion })));
  }));
}

// « SOC CIVILE AGRICOLE », « SOCIETE COOPERATIVE VINICOLE », « SOC CIV EXPLOIT VITICOLE » : toutes les variantes, mot à mot.
const SOC_PHRASE = "SOC(?:IETE)?\\.?(?: (?:CIV(?:ILE)?|COOP(?:ERATIVE)?|EXPL(?:OIT(?:ATION)?)?|D'EXPLOITATION|AGRIC(?:OLE)?|AGRICOL|VITICOL(?:E)?|VINICOLE|DE VINIFICATION)\\.?)+";
const LEGAL = '(?:' + SOC_PHRASE + '|D\'EXPLOITATION(?: AGRICOLE| VITICOLE)?|SCEA|SCEV|SCAV|EARL|GAEC|SARL|SAS|SASU|SA|SC|SCI|SCV|SCA|GFA|GFV|GFR|EURL|SNC|STE|SOCIETE|SOC\\.?\\s?CIV\\.?\\s?AGRIC\\.?|SOC)';   // les formes longues avant les courtes
const LEAD_LEGAL = new RegExp(`^${LEGAL}\\b\\.?\\s*`);
const TAIL_LEGAL = new RegExp(`\\s*[-,]?\\s*\\b${LEGAL}\\.?$`);
const LEAD_ARTICLE = /^(?:DU|DES|DE LA|DE L'|DE L’)\s*/;
const NOT_WINE = /\b(DISTRIBUTION|HOLDING|IMMOBILI\w*|INVEST\w*|GESTION|SERVICES?|PRESTATIONS?|TRANSPORTS?|FINANCE\w*|PARTICIPATIONS?|LOCATIONS?|TRAVAUX|CONSEILS?|DEVELOPPEMENT|EXPLOITATIONS?|GROUPEMENT|PATRIMOINE|FONCIER\w*|INDIVISION)\b/;
// Formes juridiques et sigles qui traînent au milieu ou à la fin (« CHATEAU COUTET SOC CIVILE », « … SOC COOP AG »,
// « … LIMITED ») : ils ne font pas partie du nom du vin.
const MID_LEGAL = /\b(?:SOC(?:IETE)?\.? (?:COOP(?:ERATIVE)?\.?|CIV(?:ILE)?\.?)(?: (?:AG|AGRIC|AGRICOLE|VINICOLE|VITICOLE|D'EXPLOITATION AGRICOLE)\b\.?)?|SCEA|SCEV|SCAV|EARL|GAEC|SARL|SASU|SCI|GFA|GFV|EURL|SNC|LLC|SRL|LTD|LIMITED|INC|GMBH)\b\.?/g;
// Abréviations tronquées (« CAVE COOP AGRIC ST PANTALEON ») : la graphie complète n'est pas sûre, le nom est écarté.
const ABBREV = /\b(COOP|COOPER|AGRIC|AG|VINIC|VINIF|VITICULT|VITIC|FERM)\b/;
// Abréviations sans ambiguïté développées (« CHAT GRAND BARAIL », « SCEA CHATEAU HT BRETON »). « CH » seul ne l'est pas :
// « CH DEPOIVRE ALAIN » est un prénom abrégé.
const EXPAND = [[/^(?:CHAT|CHT)\b\.?/, 'CHATEAU'], [/^DOM\b\.?/, 'DOMAINE'], [/\bHT\b\.?/g, 'HAUT'], [/\bGRD\b\.?/g, 'GRAND']];
// Spiritueux, cidres, bières : pas des vins (« DOMAINE PRIVE COGNAC », « DOMAINE ET DISTILLERIE BRILLOUET »).
const SPIRITS = /\b(cognac|armagnac|calvados|distill\w*|distiller\w*|brasserie|bi[eè]re|cidre\w*|cider|whisk\w*|rhum|liqueurs?|spirits?)\b/i;
const HEADS = ['CHATEAU', 'DOMAINE', 'DOMAINES', 'CLOS', 'MAS', 'MAISON', 'CHAMPAGNE', 'VIGNOBLES', 'CAVE', 'CELLIER', 'CRU'];

/**
 * Nettoie un nom SIRENE (« SCEA DU CHATEAU TALBOT » → « Château Talbot ») ; null s'il ne ressemble pas à un nom de vin.
 * @param {string} raw
 * @returns {string|null}
 */
function sireneName(raw) {
  let n = tidy(raw).toUpperCase().replace(/\(.*?\)/g, ' ');
  n = n.replace(/^((?:[A-Z]\.){2,}[A-Z]?\.?)(?=\s)/, (s) => s.replace(/\./g, ''));   // « S.C.E.A. » → « SCEA »
  n = tidy(n);
  for (let prev = ''; prev !== n;) { prev = n; n = tidy(n.replace(LEAD_LEGAL, '').replace(TAIL_LEGAL, '')); }
  n = tidy(n.replace(LEAD_ARTICLE, ''));
  for (const [re, to] of EXPAND) n = n.replace(re, to);
  n = tidy(n.replace(MID_LEGAL, ' '));
  for (let prev = ''; prev !== n;) { prev = n; n = tidy(n.replace(LEAD_LEGAL, '').replace(TAIL_LEGAL, '').replace(LEAD_ARTICLE, '')); }
  n = tidy(n.split(/ - | \/ /)[0]);                               // « CHATEAU LE PUY - JP & P AMOREAU » : la suite est un complément
  // SIRENE remplace l'apostrophe par une espace : « DE L ESPERANCE » → « DE L'ESPERANCE ».
  n = n.replace(/\b([LD]) (?=[AEIOUYH])/g, "$1'");
  // Sociétés de service, de patrimoine ou de commerce qui portent un nom de vin : ce ne sont pas des vins.
  if (NOT_WINE.test(n) || SPIRITS.test(n) || ABBREV.test(n) || /\d/.test(n)) return null;
  // Initiales seules (« DOMAINE J LAURENS »), noms tronqués (« … »), lettres triplées (« VENELLLES ») : graphie douteuse.
  if (/(^| )[A-Z](?= |$)/.test(n) || /\.\.|\.$/.test(n) || /([A-Z])\1\1/.test(n)) return null;
  // Initiales groupées sans voyelle (« JP », « JM », « JFB ») : un bout de nom de personne, pas un nom de vin.
  if (/(^| )(?!ST\b)[B-DF-HJ-NP-TV-Z]{2,3}(?= |$)/.test(n)) return null;
  const words = n.split(' ');
  if (!HEADS.includes(words[0].replace(/['’]$/, ''))) return null;
  if (words.length < 2 || /^(DE|DU|DES|LA|LE|LES|D'|L')$/.test(words.at(-1))) return null;   // « DOMAINE », « CHATEAU DE »
  // « MAS ET FILS » : « Mas » est ici un nom de famille, pas un mas.
  if (/^(ET|&)$/.test(words[1])) return null;
  // Mot de tête suivi de 3 lettres au plus (« DOMAINE BH ») : trop court pour être sûr que c'est un nom de vin.
  if (words.slice(1).filter((w) => !/^(DE|DU|DES|LA|LE|LES)$/.test(w)).join('').replace(/[^A-Z]/g, '').length <= 3) return null;
  n = n.replace(/\bCHATEAU\b/g, 'Château').replace(/\bCOTES\b/g, 'Côtes').replace(/\bCOTE\b/g, 'Côte');
  return caseName(n);
}

async function sireneNames() {
  const out = [];
  let units = 0, hidden = 0;
  for (const dep of DEPARTEMENTS) {
    const list = await sireneDep(dep);
    units += list.length;
    for (const u of list) {
      if (u.d !== 'O' || /NON-DIFFUSIBLE/i.test(u.n)) { hidden++; continue; }   // diffusion restreinte : jamais repris
      if (u.j === '1000') continue;                                              // entrepreneur individuel (sécurité)
      for (const raw of [u.n, ...u.e]) { const n = raw && sireneName(raw); if (n) out.push(n); }
    }
    process.stdout.write(`\r  SIRENE : département ${dep}, ${units} unités lues`);
  }
  console.log(`\n  SIRENE : ${units} unités, ${hidden} à diffusion restreinte ignorées, ${out.length} noms retenus`);
  return out;
}

/**
 * @param {string[]} places appellations et régions : un nom de domaine qui n'est qu'un nom de lieu (Wikidata classe
 *   parfois une appellation, « Charlemagne », comme domaine) est écarté, sinon il corrigerait un nom vers une appellation.
 */
async function noms(places) {
  console.log('Noms');
  const placeKeys = new Set(places.map(normKey));
  const placeList = [...placeKeys];
  // Un nom à une lettre près d'une appellation (« Bourgogne côte d'auxerre ») serait un faux repère, pris pour l'appellation.
  const isPlace = (k) => placeKeys.has(k) || placeList.some((p) => Math.abs(p.length - k.length) <= 1 && editDistance(p, k, 1) <= 1);
  const notPlace = (label, list) => {
    const kept = list.filter((n) => !isPlace(normKey(n)));
    if (kept.length < list.length) console.log(`  ${label} : ${list.length - kept.length} noms de lieu écartés`);
    return kept;
  };
  const noSpirits = (label, list) => {
    const kept = list.filter((n) => !SPIRITS.test(n));
    if (kept.length < list.length) console.log(`  ${label} : ${list.length - kept.length} spiritueux, cidres ou bières écartés`);
    return kept;
  };
  const wikidata = notPlace('Wikidata', noSpirits('Wikidata', await wikidataDomaines()));
  const sirene = notPlace('SIRENE', noSpirits('SIRENE', await sireneNames()));
  return merge('nom', [['classements officiels', CLASSEMENTS], ['Wikidata (domaine viticole)', wikidata], ['SIRENE', sirene]]);
}

// ---------- Écriture de js/vocab.js ----------

const SOURCES = `Dictionnaire de départ, généré le ${TODAY} par scripts/build-vocab.mjs. Sources :
- appellations : INAO, « Aires géographiques des AOC/AOP » et « Référentiel des produits SIQO » (data.gouv.fr, Licence Ouverte Etalab 2.0) ; grandes appellations étrangères relevées sur Wikipédia ;
- cépages : OpenWines / FranceAgriMer « area_cepages_france » (PDDL) et Wikidata (CC0) ;
- régions : liste du script, relevée sur Wikipédia ;
- noms : classements officiels (1855, Graves, Saint-Émilion) relevés sur Wikipédia, Wikidata (CC0), répertoire SIRENE de l'INSEE via recherche-entreprises.api.gouv.fr (Licence Ouverte Etalab 2.0).`;

/** Une liste en lignes de 12 valeurs : fichier lisible et différences courtes quand on le refait. */
const block = (list) => list.reduce((lines, v, i) => { if (i % 12 === 0) lines.push([]); lines.at(-1).push(JSON.stringify(v)); return lines; }, [])
  .map((l) => `    ${l.join(', ')},`).join('\n');

const appellation = await appellations();
const region = merge('region', [['liste du script', REGIONS]]);
const vocab = { nom: await noms([...appellation, ...region, ...igpNames]), appellation, region, cepage: await cepages() };

const js = `// FICHIER GÉNÉRÉ par scripts/build-vocab.mjs le ${TODAY} : NE PAS MODIFIER À LA MAIN, relancer le script.
// Dictionnaire de départ de la correction des noms (chargé à la demande, au moment d'une lecture par Gemini).
// Sources et licences : voir VOCAB_SOURCES ci-dessous et la section « Dictionnaire de départ » du README.

/** Sources, licences et date du dictionnaire. */
export const VOCAB_SOURCES = ${JSON.stringify(SOURCES)};

/** Noms connus par champ de la fiche (graphie d'affichage ; comparaison par normKey). */
export const VOCAB = {
${Object.entries(vocab).map(([k, l]) => `  ${k}: [\n${block(l)}\n  ],`).join('\n')}
};
`;
writeFileSync(OUT, js);
console.log(`\nÉcrit js/vocab.js (${(Buffer.byteLength(js) / 1024).toFixed(0)} Ko) : ${Object.entries(vocab).map(([k, l]) => `${k} ${l.length}`).join(', ')}`);
