/**
 * Fonctions pures de « Ma Cave » : aucune dépendance au navigateur ni à Three.js,
 * ce qui permet de les tester avec `npm test` (node --test).
 */

/** Échappe le HTML : à utiliser pour tout texte saisi par l'utilisateur ou lu sur une étiquette. */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Borne `v` entre `a` et `b`. */
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Minuscules sans accents, pour comparer et rechercher (« Château » = « chateau »). */
export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// ---------- Casiers et emplacements ----------

/**
 * Les quatre casiers d'origine (cave de Verdelot) : mur gauche, face gauche de l'îlot, face droite de l'îlot, mur droit.
 * Depuis l'éditeur de cave, les casiers sont libres : ceux-ci gardent leur clé, un nouveau casier reçoit `C5`, `C6`…
 */
export const LEGACY_RACKS = ['G', 'IG', 'ID', 'D'];
/** Clé d'un casier : une majuscule puis jusqu'à 5 majuscules ou chiffres (`G`, `IG`, `C12`). */
export const RACK_KEY_RE = /^[A-Z][A-Z0-9]{0,5}$/;
export const RACK_NAMES = { G: 'Mur gauche', IG: 'Îlot, côté gauche', ID: 'Îlot, côté droit', D: 'Mur droit' };

/** Identifiant d'un emplacement : casier, colonne, rangée (comptées à partir de 0). Ex. « G:12:4 ». */
export const slotId = (k, c, r) => `${k}:${c}:${r}`;
/** Décompose un identifiant. `u` est le suffixe d'une bouteille de case maçonnée (`K:c:r:u`), sinon null. */
export const parseId = (id) => { const [k, c, r, u] = id.split(':'); return { k, c: +c, r: +r, u: u ?? null }; };
export const isValidId = (id) => typeof id === 'string' && /^[A-Z][A-Z0-9]{0,5}:\d+:\d+(:[a-z0-9]+)?$/.test(id);
/** Case (`K:c:r`) d'un identifiant d'emplacement ou de bouteille. */
export const caseIdOf = (id) => id.split(':').slice(0, 3).join(':');
/**
 * Identifiant stable d'une nouvelle bouteille de case maçonnée : `K:c:r:u`. Le suffixe ne change pas quand la
 * bouteille descend dans la pile (seul son champ `pile` change).
 */
export const newBottleId = (caseId, rand = Math.random) =>
  `${caseId}:${Date.now().toString(36)}${Math.floor(rand() * 36 ** 4).toString(36).padStart(4, '0')}`;

// ---------- Types de rangement ----------

/**
 * Types de rangement possibles pour un casier. Chaque type fixe la taille d'un emplacement
 * (largeur `w` et hauteur `h` en mètres), si un emplacement ne contient qu'une bouteille (`unique`),
 * la quantité proposée par défaut et le nom d'un emplacement (`lieu`).
 * Les types reprennent la cave de Verdelot (cases maçonnées d'un côté, casiers métalliques de l'autre)
 * et des rangements courants. Par choix esthétique, toutes les bouteilles sont montrées culot vers l'allée
 * (bouchon caché), même dans les casiers métalliques où elles sont en réalité goulot vers l'allée. La disposition des bouteilles d'un emplacement est calculée par cellLayout() plus bas.
 */
export const STYLES = {
  cases: { nom: 'Cases maçonnées', aide: 'Grandes cases où les bouteilles sont empilées.', w: 0.6, h: 0.38, defaut: 12, lieu: 'case' },
  metal: { nom: 'Casier métallique', aide: 'Une bouteille par place, côte à côte.', w: 0.09, h: 0.11, defaut: 1, lieu: 'place', unique: true },
  alveoles: { nom: 'Alvéoles', aide: 'Une bouteille par trou (terre cuite, bois).', w: 0.2, h: 0.2, defaut: 1, lieu: 'emplacement' },
  caisses: { nom: 'Caisses', aide: 'Caisses en bois empilées, plusieurs bouteilles par caisse.', w: 0.5, h: 0.34, defaut: 6, lieu: 'caisse' },
};
export const DEFAULT_STYLE = 'alveoles';
const MAX_LENGTH = 8;     // longueur maximale d'un casier (m)
const MAX_HEIGHT = 2.4;   // hauteur maximale d'un casier (m) ; la voûte décide du reste (voir layoutProblems)

/** Nombre maximal de colonnes et de rangées d'un casier selon son type de rangement (8 m de long, 2,40 m de haut). */
export function rackLimits(style) {
  const st = STYLES[style] || STYLES[DEFAULT_STYLE];
  return { cols: Math.floor(MAX_LENGTH / st.w + 1e-9), rows: Math.floor(MAX_HEIGHT / st.h + 1e-9) };
}

// ---------- Dimensions de la cave ----------

// Cave de Verdelot : en descendant, couloir de gauche en cases maçonnées, couloir de droite en casiers métalliques.
/**
 * Révision du format de réglage. 2 (v0.3.4) : l'ancien casier métallique d'origine (36 × 12) passe à 15 rangées ;
 * 3 (v0.4.0) : tailles de colonnes et de rangées réglables (colW / rowH) ; 4 (éditeur de cave) : dimensions de la cave
 * et casiers libres, chacun avec la position absolue de sa face (`px`, `pz`), son orientation (`dir`) et le bout d'où
 * partent ses colonnes (`flip`).
 */
export const CONFIG_REV = 4;
/** Clés du réglage sur l'appareil, de la plus récente à la plus ancienne (les anciennes sont relues, jamais réécrites). */
export const CONFIG_KEYS = ['cave-config-v5', 'cave-config-v4', 'cave-config-v3', 'cave-config-v2'];
/** Profondeur d'un casier (meuble derrière sa face), en mètres. */
export const RACK_DEPTH = 0.4;
/** Socle sous les casiers (m). */
export const BASE = 0.12;
/** Bornes des dimensions de la cave (m) : [minimum, maximum]. */
export const CAVE_LIMITS = { largeur: [1.5, 10], longueur: [1.5, 30], hauteur: [1.6, 6] };
/** Nombre maximal de casiers que l'on peut ajouter (un réglage qui en a plus est gardé tel quel). */
export const MAX_RACKS = 12;
/** Place d'origine des quatre casiers : abscisse de leur face (m), orientation, bout d'où partent les colonnes. */
const LEGACY_PLACE = { G: [-2.2, '+x', false], IG: [-0.5, '-x', true], ID: [0.5, '+x', false], D: [2.2, '-x', true] };
const DIRS = ['+x', '-x', '+z', '-z'];
const cm = (v) => Math.round(v * 100) / 100 || 0;
const ceilCm = (v) => Math.ceil(v * 100 - 1e-6) / 100;
export const DEFAULT_CONFIG = {
  nom: 'La Cave de Verdelot',
  rev: CONFIG_REV,
  entree: 'avant',   // côté de l'entrée : 'avant' (devant, z positif) ou 'fond'
  prochain: 5,       // numéro du prochain casier ajouté (C5, C6…) : une clé n'est jamais réutilisée
  cave: { largeur: 5.2, longueur: 6.6, hauteur: 3.34 },   // dimensions d'avant l'éditeur (voûte de 2,60 m de rayon)
  racks: {
    G: { style: 'cases', cols: 6, rows: 5, px: -2.2, pz: 0, dir: '+x', flip: false },
    IG: { style: 'cases', cols: 6, rows: 5, px: -0.5, pz: 0, dir: '-x', flip: true },
    ID: { style: 'metal', cols: 36, rows: 15, px: 0.5, pz: 0, dir: '+x', flip: false },
    D: { style: 'metal', cols: 36, rows: 15, px: 2.2, pz: 0, dir: '-x', flip: true },
  },
};

/** Décalage maximal d'un casier le long de la cave dans un ancien réglage (m) ; ILOT_X_MAX : ancien `ilotX`. */
export const RACK_Z_MAX = 4, ILOT_X_MAX = 1.1;
/** Décalage de côté maximal d'un casier dans un ancien réglage (m). */
export const RACK_X_MAX = 2.2;
/** Décalage lu dans un réglage : un nombre, borné, arrondi au centimètre ; sinon 0. */
const offset = (v, max) => { const n = Number(v); return Number.isFinite(n) ? cm(clamp(n, -max, max)) : 0; };

/**
 * Type, colonnes, rangées et séparations d'un casier, dans les limites de son type.
 * @param {object} r casier lu
 * @param {{cols: number, rows: number}} def valeurs si absentes ou illisibles
 * @param {boolean} beforeRev2 ancien réglage d'avant la révision 2 (casier métallique 36 × 12 → 15 rangées)
 */
function rackBase(r, def, beforeRev2) {
  const style = STYLES[r.style] ? r.style : DEFAULT_STYLE, lim = rackLimits(style);
  let rows = parseInt(r.rows) || def.rows;
  // Ancien casier métallique d'origine (36 × 12) : 15 rangées. Ajouter des rangées en haut ne déplace aucune fiche
  // (les rangées se comptent depuis le bas).
  if (beforeRev2 && style === 'metal' && parseInt(r.cols) === 36 && rows === 12) rows = 15;
  const out = { style, cols: clamp(parseInt(r.cols) || def.cols, 1, lim.cols), rows: clamp(rows, 1, lim.rows) };
  // Cases maçonnées : largeur de chaque colonne et hauteur de chaque rangée (séparations réglées à la main).
  if (style === 'cases') {
    const st = STYLES.cases, fit = (arr, n, d) => Array.from({ length: n }, (_, i) => {
      const v = Number(Array.isArray(arr) ? arr[i] : NaN);
      return Number.isFinite(v) ? cm(clamp(v, CASE_MIN, CASE_MAX)) : d;
    });
    if (Array.isArray(r.colW)) out.colW = fit(r.colW, out.cols, st.w);
    if (Array.isArray(r.rowH)) out.rowH = fit(r.rowH, out.rows, st.h);
  }
  return out;
}

/**
 * Ancien réglage (révision < 4 : les quatre casiers à leur place d'origine, décalés de `x` / `z`) → casiers à position
 * absolue. Les bornes d'avant sont gardées (z ±4 m, un mur ne recule pas dans la voûte), et l'ancien `ilotX` (îlot en
 * un seul bloc) est reporté sur les deux côtés de l'îlot qui n'ont pas leur propre décalage.
 */
function legacyRacks(c) {
  const src = {}, out = {};
  if (c.racks && typeof c.racks === 'object') Object.assign(src, c.racks);
  else if (c.cols) for (const k of LEGACY_RACKS) src[k] = { cols: c.cols, rows: k === 'IG' || k === 'ID' ? c.rowsIlot : c.rowsMur };
  const beforeRev2 = !(Number(c.rev) >= 2);
  for (const k of LEGACY_RACKS) {
    const r = src[k] || DEFAULT_CONFIG.racks[k], island = k === 'IG' || k === 'ID', [base, dir, flip] = LEGACY_PLACE[k];
    let x = r.x !== undefined ? offset(r.x, RACK_X_MAX) : island ? offset(c.ilotX, ILOT_X_MAX) : 0;
    if ((k === 'G' && x < 0) || (k === 'D' && x > 0)) x = 0;   // un mur ne recule jamais dans la voûte
    out[k] = { ...rackBase(r, DEFAULT_CONFIG.racks[k], beforeRev2), px: cm(base + x), pz: offset(r.z, RACK_Z_MAX), dir, flip };
  }
  return out;
}

/**
 * Dimensions qu'avait la cave avant l'éditeur, pour un ancien réglage : 5,20 m de large, la longueur qui contient
 * ses casiers (`caveLength`) et la hauteur d'une voûte en demi-cercle de 2,60 m de rayon, posée sur le petit mur droit
 * le plus bas qui passe au-dessus de chaque casier (au moins 30 cm). Les points vérifiés sont ceux de la règle actuelle
 * (`vaultPoints`) : la voûte reste ainsi un demi-cercle, comme avant ; la maquette d'un réglage 1.0.0 est identique.
 */
function legacyCave(racks) {
  const a = 2.6, cfg = { cave: { largeur: 2 * a }, racks }, list = LEGACY_RACKS.map((k) => ({ W: rackGrid(racks[k]).W, z: racks[k].pz, island: k === 'IG' || k === 'ID' }));
  let s = MIN_WALL;
  for (const r of Object.values(racks)) for (const { x, t } of vaultPoints(cfg, r)) s = Math.max(s, t - a * spread(x, a));
  return { largeur: 2 * a, longueur: ceilCm(caveLength(list)), hauteur: ceilCm(a + s) };
}

/** Dimensions lues, bornées et arrondies au centimètre ; illisibles → `def`. */
function caveDims(c, def) {
  const out = {};
  for (const [k, [a, b]] of Object.entries(CAVE_LIMITS)) { const n = Number(c?.[k]); out[k] = Number.isFinite(n) ? cm(clamp(n, a, b)) : def[k]; }
  return out;
}

/**
 * Remet un réglage au format actuel (révision 4) : `{ nom, rev, entree, prochain, cave, racks }`, dans les limites.
 * Accepte les anciens formats : v1 ({ racks } sans type), v3 ({ cols, rowsMur, rowsIlot }), révisions 2 et 3 (quatre
 * casiers décalés). Ne supprime jamais un casier d'un réglage de révision 4 (même mal placé) : ses fiches resteraient
 * sans casier. Aucune fiche n'est concernée : seul le réglage change de forme.
 * @param {*} c réglage lu (ou null)
 * @returns {object}
 */
export function normalizeConfig(c) {
  const out = JSON.parse(JSON.stringify(DEFAULT_CONFIG));   // copie profonde (structuredClone n'existe pas avant iOS 15.4)
  if (!c || typeof c !== 'object') return out;
  if (c.nom && c.nom !== 'La Cave de Papa') out.nom = String(c.nom).slice(0, 40);
  out.entree = c.entree === 'fond' ? 'fond' : 'avant';
  out.prochain = Math.max(5, parseInt(c.prochain) || 0);
  const modern = Number(c.rev) >= 4 && c.racks && typeof c.racks === 'object';
  if (!modern) { out.racks = legacyRacks(c); out.cave = legacyCave(out.racks); return out; }
  out.cave = caveDims(c.cave, DEFAULT_CONFIG.cave);
  const racks = {}, hx = out.cave.largeur / 2, hz = out.cave.longueur / 2;
  for (const [k, r] of Object.entries(c.racks)) {
    if (!RACK_KEY_RE.test(k) || !r || typeof r !== 'object') continue;
    // Casier d'origine sans position (réglage écrit à la main) : sa place d'origine
    const [bx, bd, bf] = LEGACY_PLACE[k] || [0, '+x', false], num = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);
    const rack = { ...rackBase(r, DEFAULT_CONFIG.racks[k] || { cols: 1, rows: 1 }, false),
      px: cm(clamp(num(r.px, bx), -hx, hx)), pz: cm(clamp(num(r.pz, 0), -hz, hz)),
      dir: DIRS.includes(r.dir) ? r.dir : bd, flip: typeof r.flip === 'boolean' ? r.flip : bf };
    const nom = String(r.nom ?? '').trim().slice(0, 30); if (nom) rack.nom = nom;
    racks[k] = rack;
  }
  // Réglage illisible sans aucun casier : les casiers d'origine (une cave vide n'existe pas)
  if (Object.keys(racks).length) out.racks = racks;
  return out;
}

/**
 * Réglage enregistré sur l'appareil : la plus récente des clés `CONFIG_KEYS` qui existe. Stockage bloqué : rien.
 * @param {(key: string) => string|null} getItem lecture (`localStorage.getItem`)
 * @returns {{raw: string|null, key: string|null}}
 */
export function readStoredConfig(getItem) {
  try { for (const key of CONFIG_KEYS) { const raw = getItem(key); if (raw) return { raw, key }; } } catch { /* stockage bloqué */ }
  return { raw: null, key: null };
}

/**
 * Clé d'un nouveau casier (`C5`, `C6`…), jamais réutilisée : au-delà de `prochain`, de tout casier `Cn` du réglage et
 * de toute fiche `Cn:…` (une fiche orpheline, venue d'une restauration, ne se retrouve jamais dans un nouveau casier).
 * @param {object} config réglage normalisé
 * @param {string[]} ids identifiants des fiches
 */
export function newRackKey(config, ids) {
  let n = Math.max(5, parseInt(config.prochain) || 0);
  const bump = (k) => { const m = /^C(\d+)$/.exec(k); if (m) n = Math.max(n, Number(m[1]) + 1); };
  Object.keys(config.racks || {}).forEach(bump);
  for (const id of ids) bump(String(id).split(':')[0]);
  return `C${n}`;
}

/** « 5,3 », « 5.30 », « 5,3 m » → 5.3 (mètres) ; illisible → null. */
export function parseMeters(s) {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*m?\s*$/i.exec(String(s ?? ''));
  return m ? Number(m[1].replace(',', '.')) : null;
}

/** Faut-il figer l'ancien réglage ? Oui si des fiches existent alors qu'aucun réglage n'a jamais été enregistré. */
export const needsLegacyConfig = (hasStoredConfig, recordCount) => !hasStoredConfig && recordCount > 0;

/** Nombre de vraies fiches (les bouteilles d'exemple ne comptent pas). */
export const realRecordCount = (list) => list.filter((b) => !b.demo && !b.vide).length;

/**
 * Appareil de test : il n'a que des bouteilles d'exemple, et pas de réglage enregistré ou l'ancien rangement
 * en alvéoles. On le remet alors au format de Verdelot, avec des exemples régénérés à ce format.
 * Dès qu'une vraie fiche existe, on ne touche à rien.
 * @param {object|null} storedConfig réglage enregistré sur l'appareil (null s'il n'y en a pas)
 */
export function shouldResetDemoToVerdelot(storedConfig, list) {
  if (!list.length || realRecordCount(list) > 0) return false;
  if (!storedConfig) return true;
  return JSON.stringify(normalizeConfig(storedConfig).racks) === JSON.stringify(LEGACY_CONFIG.racks);
}

/**
 * Disposition des bouteilles visibles dans un emplacement, selon le type de rangement :
 * `pts` = positions [x, y, z] (m) par rapport au centre de l'emplacement, dans l'ordre de remplissage ;
 * `s` = échelle des bouteilles pour qu'elles tiennent dans l'emplacement (1 = taille réelle).
 */
export function cellLayout(style) {
  const st = STYLES[style] || STYLES[DEFAULT_STYLE];
  if (style === 'metal') return { s: Math.min(st.w, st.h) / 0.165, pts: [[0, 0, 0]] };   // un seul culot, réduit pour tenir dans la place
  if (!STYLES[style] || style === 'alveoles') return { s: 1, pts: [[0, 0, 0], [0.034, 0.038, -0.02], [-0.034, 0.038, -0.04]] };   // jusqu'à 3, la première devant
  const rows = style === 'cases' ? [5, 4, 5] : [3, 3];   // cases : bouteilles empilées en quinconce, comme sur les photos
  const dx = st.w / Math.max(...rows), dy = (st.h * 0.88) / rows.length, pts = [];
  rows.forEach((n, r) => { for (let i = 0; i < n; i++) pts.push([(i - (n - 1) / 2) * dx, -st.h / 2 + st.h * 0.1 + (r + 0.5) * dy, 0]); });
  return { s: Math.min(1, Math.min(dx, dy) / 0.155), pts };
}

/**
 * Taille réelle d'un casier selon son type de rangement et son nombre de colonnes et de rangées.
 * Chaque casier a la sienne : l'îlot peut être plus court ou plus long que les murs, et les murs différents entre eux.
 * @returns {{ length: number, height: number }} en mètres
 */
export function rackSize(style, cols, rows) {
  const st = STYLES[style] || STYLES[DEFAULT_STYLE];
  return { length: (parseInt(cols) || 0) * st.w, height: (parseInt(rows) || 0) * st.h };
}
/** « 3,6 m » : mètres arrondis au décimètre, à la française. */
export const meters = (m) => `${(Math.round(m * 10) / 10).toLocaleString('fr-FR')} m`;

/** Réglage (type, colonnes, rangées, position…) de chaque casier, par clé. */
export const rackSizes = (c) => c.racks;

// ---------- Vider un casier ----------

/**
 * Fiches d'un casier, éventuellement limitées à une colonne et/ou une rangée (comptées depuis 0).
 * @returns {Array<object>}
 */
export function recordsIn(list, key, { col = null, row = null } = {}) {
  return list.filter((b) => {
    if (!isValidId(b.id)) return false;
    const p = parseId(b.id);
    return p.k === key && (col === null || p.c === col) && (row === null || p.r === row);
  });
}

// ---------- Fiches de bouteilles ----------

/** Nombre de bouteilles stockées à un emplacement (au moins 1, 99 au plus). */
export const qty = (b) => clamp(parseInt(b?.quantite) || 1, 1, 99);

/** Nombre total de bouteilles d'une liste de fiches (une fiche peut en regrouper plusieurs). */
export const totalBottles = (list) => list.reduce((s, b) => s + qty(b), 0);
/**
 * Phrase de résumé en tête du menu, ex. « 142 bouteilles · 18 places libres ».
 * En français, 0 et 1 sont au singulier (« 0 bouteille »).
 * @param {number} bottles nombre de bouteilles rangées
 * @param {number} free nombre d'emplacements vides
 * @returns {string}
 */
export function caveSummary(bottles, free) {
  const s = (n) => (n > 1 ? 's' : '');
  return `${bottles} bouteille${s(bottles)} · ${free} place${s(free)} libre${s(free)}`;
}

/**
 * Suggestions de saisie à partir des fiches déjà enregistrées : valeurs distinctes,
 * les plus fréquentes d'abord (puis ordre alphabétique).
 * @param {Array<object>} list fiches
 * @param {string} field nom du champ (nom, appellation, region, cepage)
 * @returns {string[]}
 */
export function suggestions(list, field) {
  const count = new Map();   // clé normalisée -> { texte, n }
  for (const b of list) {
    const text = String(b[field] ?? '').trim();
    if (!text) continue;
    const key = norm(text), cur = count.get(key);
    if (cur) cur.n++; else count.set(key, { text, n: 1 });
  }
  return [...count.values()].sort((a, b) => b.n - a.n || a.text.localeCompare(b.text, 'fr')).map((x) => x.text);
}

/**
 * Bouteilles à boire bientôt : fiches dont l'année « à boire jusqu'en » est au plus `year + 1`,
 * les plus urgentes d'abord.
 */
export function drinkSoon(list, year) {
  const y = (b) => parseInt(String(b.apogee ?? '').match(/\b(19|20)\d{2}\b/)?.[0]);
  return list.filter((b) => y(b) <= year + 1).sort((a, b) => y(a) - y(b) || norm(a.nom).localeCompare(norm(b.nom)));
}

/**
 * Retrouve la fiche portant ce nom (sans tenir compte des accents ni de la casse), pour pré-remplir
 * la fiche d'un vin déjà connu. À nom égal, on préfère le même millésime, puis la fiche la plus récente.
 */
export function findKnownWine(list, nom, millesime = '') {
  const key = norm(String(nom ?? '').trim()), year = String(millesime ?? '').trim();
  if (!key) return null;
  let best = null, bestSame = false;
  for (const b of list) {
    if (norm(b.nom) !== key) continue;
    const same = !!year && String(b.millesime ?? '').trim() === year;
    if (!best || (same && !bestSame) || (same === bestSame && (b.ajout || 0) >= (best.ajout || 0))) { best = b; bestSame = same; }
  }
  return best;
}

/**
 * Champs d'un vin connu que l'on peut reprendre pour une nouvelle bouteille.
 * Appellation, région, cépage et couleur sont propres au vin ; le prix et la date limite de garde
 * dépendent du millésime : on ne les reprend que si le millésime saisi est le même.
 * @returns {{appellation?:string, region?:string, cepage?:string, couleur?:string, apogee?:string, prix?:string}}
 */
export function inheritableFields(known, millesime = '') {
  const out = {};
  if (!known) return out;
  for (const k of ['appellation', 'region', 'cepage', 'couleur']) if (known[k]) out[k] = known[k];
  const year = String(millesime ?? '').trim();
  if (year && String(known.millesime ?? '').trim() === year) for (const k of ['apogee', 'prix']) if (known[k]) out[k] = known[k];
  return out;
}

// ---------- Versions ----------

/** Vrai si la version `a` (« 0.3.10 ») est plus récente que `b` (« 0.3.9 »). Une version illisible n'est jamais plus récente. */
export function isNewerVersion(a, b) {
  const p = (v) => (/^\d+\.\d+\.\d+$/.test(String(v ?? '')) ? String(v).split('.').map(Number) : null);
  const x = p(a), y = p(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

// ---------- Pile d'une case maçonnée ----------
// Une case est une pile : ses bouteilles occupent les rangs 0…n−1 sans trou (0 = coin en bas à droite).
// On ajoute toujours en haut ; quand une bouteille est retirée, celles du dessus descendent d'un cran.
// Les fonctions ci-dessous ne modifient rien : elles renvoient des copies des fiches à réécrire.

const byPile = (a, b) => (a.pile ?? 0) - (b.pile ?? 0) || (a.ajout ?? 0) - (b.ajout ?? 0) || String(a.id).localeCompare(String(b.id));

/** Bouteilles d'une case (fiches à 4 parties), triées par rang dans la pile. */
export function pileOf(list, caseId) {
  return list.filter((b) => b && !b.vide && parseId(b.id).u && caseIdOf(b.id) === caseId).sort(byPile);
}

/**
 * Rangs à donner à `n` nouvelles bouteilles, en haut de la pile.
 * @throws {RangeError} si la case n'a pas assez de places ; `cause` = nombre de places libres
 */
export function pushToPile(list, caseId, n, capacity) {
  const count = pileOf(list, caseId).length;
  if (count + n > capacity) throw new RangeError('place', { cause: Math.max(0, capacity - count) });
  return Array.from({ length: n }, (_, i) => count + i);
}

/**
 * Retire une bouteille de sa pile : renvoie la fiche à supprimer et les fiches du dessus, descendues d'un cran.
 * À écrire dans UNE transaction, pour ne jamais laisser de trou ni deux bouteilles au même rang.
 * @returns {{ put: object[], remove: string[] }}
 */
export function removeFromPile(list, id) {
  const gone = list.find((b) => b.id === id); if (!gone) return { put: [], remove: [] };
  if (!parseId(id).u) return { put: [], remove: [id] };   // ancienne fiche (« à ranger ») : elle n'est pas dans la pile
  const pile = pileOf(list, caseIdOf(id)), at = pile.findIndex((b) => b.id === id);
  return { put: pile.slice(at + 1).map((b, i) => ({ ...b, pile: at + i })), remove: [id] };
}

/**
 * « Annuler » des retraits : remet les bouteilles retirées dans leur pile et fait remonter celles du dessus
 * (une bouteille ajoutée entre-temps reste dans la case). Les bouteilles sont remises dans l'ordre INVERSE des
 * retraits, chacune au rang qu'elle avait au moment de SON retrait : on rejoue ainsi les retraits à l'envers,
 * même si deux bouteilles ont été retirées au même rang (la bouteille du bas bue deux fois).
 * @param {object[]} removed fiches dans l'ordre des retraits, chacune avec son rang au moment du retrait
 * @returns {object[]} fiches à réécrire
 */
export function undoRemoval(list, removed) {
  const out = [], ids = new Set(removed.map((b) => b.id));
  for (const caseId of new Set(removed.map((b) => caseIdOf(b.id)))) {
    const pile = pileOf(list, caseId).filter((b) => !ids.has(b.id));
    for (const b of removed.filter((x) => caseIdOf(x.id) === caseId).reverse()) pile.splice(clamp(Number(b.pile) || 0, 0, pile.length), 0, b);
    pile.forEach((b, i) => { if (b.pile !== i || ids.has(b.id)) out.push({ ...b, pile: i }); });
  }
  return out;
}

/** Remet les rangs d'une case à 0…n−1 (ordre conservé, égalités départagées par la date d'ajout). */
export function normalizePile(list, caseId) {
  return pileOf(list, caseId).map((b, i) => (b.pile === i ? null : { ...b, pile: i })).filter(Boolean);
}

/**
 * Range en haut de la pile les bouteilles d'une ancienne fiche « à ranger », autant que la case le permet.
 * À écrire dans UNE transaction : les nouvelles fiches, et l'ancienne réduite (s'il en reste) ou supprimée.
 * @param {object[]} list toutes les fiches (pour connaître la pile actuelle de la case)
 * @param {object} lost ancienne fiche `K:c:r` avec une quantité
 * @param {number} capacity nombre de places de la case
 * @param {() => number} [rand] tirage aléatoire du suffixe des identifiants (injectable pour les tests)
 * @returns {{ put: object[], remove: string[] }} vide si la case est pleine
 */
export function placeLost(list, lost, capacity, rand = Math.random) {
  const pile = pileOf(list, lost.id), q = qty(lost), n = Math.min(q, Math.max(0, capacity - pile.length));
  if (!n) return { put: [], remove: [] };
  const { quantite, aRanger, vide, demo, pile: _p, ...wine } = lost, base = newBottleId(lost.id, rand), now = Date.now();
  const put = Array.from({ length: n }, (_, i) => ({ ...wine, id: base + i.toString(36), pile: pile.length + i, ajout: now }));
  return n < q ? { put: [...put, { ...lost, quantite: q - n }], remove: [] } : { put, remove: [lost.id] };
}

/** Même fiche, au rang près (le rang change quand une bouteille du dessous est retirée, pas la bouteille). */
function sameBottle(a, b) {
  if (!a || !b) return false;
  const norm = ({ pile, ...rest }) => JSON.stringify(Object.keys(rest).sort().map((k) => [k, rest[k]]));
  return norm(a) === norm(b);
}

/**
 * « Annuler » après `placeLost` : retire les bouteilles rangées, retasse la pile (une bouteille posée dessus
 * entre-temps redescend) et remet l'ancienne fiche « à ranger » telle qu'elle était. Seulement si rien n'a changé
 * depuis le rangement : une bouteille rangée modifiée, bue ou déplacée, ou un reste « à ranger » modifié ou retiré,
 * serait écrasé ou compté deux fois ; on renvoie alors null et rien n'est annulé. À écrire dans UNE transaction.
 * @param {object[]} list toutes les fiches actuelles
 * @param {object} lost l'ancienne fiche, telle qu'avant le rangement
 * @param {{put: object[], remove: string[]}} written ce que `placeLost` a écrit
 * @returns {{ put: object[], remove: string[] } | null}
 */
export function undoPlaceLost(list, lost, written) {
  const byId = new Map(list.map((b) => [b.id, b]));
  const added = written.put.filter((b) => b.id !== lost.id), rest = written.put.find((b) => b.id === lost.id);
  if (!added.every((b) => sameBottle(byId.get(b.id), b))) return null;
  if (rest ? !sameBottle(byId.get(lost.id), rest) : byId.has(lost.id)) return null;
  const gone = new Set(added.map((b) => b.id)), left = list.filter((b) => !gone.has(b.id));
  return { put: [lost, ...normalizePile(left, lost.id)], remove: [...gone] };
}

/**
 * Déplace TOUT le contenu (la pile) d'une case maçonnée vers une autre, chaque pile gardant son ordre.
 * - `'stack'` : par-dessus ce que contient la case d'arrivée (ou dans une case vide) ;
 * - `'swap'` : échange des deux contenus.
 * Les bouteilles gardent leur suffixe (`K:c:r:u` → `K2:c2:r2:u`), un nouveau est tiré s'il est déjà pris. Une ancienne
 * fiche « à ranger » (`K:c:r`, hors de la pile) reste dans sa case. À écrire dans UNE transaction : les nouvelles
 * fiches et la suppression des anciennes ensemble, pour qu'aucune bouteille ne soit jamais perdue ni en double.
 * @param {object[]} list toutes les fiches
 * @param {string} from case de départ
 * @param {string} to case d'arrivée
 * @param {'stack'|'swap'} how
 * @param {{capFrom: number, capTo: number}} caps nombre de places de chaque case
 * @param {() => number} [rand]
 * @returns {{put: object[], remove: string[], before: object[], after: object[]}} `before` / `after` : contenu des
 *   deux cases avant et après, pour « Annuler » (`undoMoveCase`)
 * @throws {RangeError} si ça ne tient pas ; `cause` = `{ need, free }` (bouteilles à loger, places libres)
 */
export function moveCase(list, from, to, how, { capFrom, capTo }, rand = Math.random) {
  const src = pileOf(list, from), dst = pileOf(list, to);
  const taken = new Set(list.map((b) => b.id));
  // Nouvel identifiant dans la case `caseId` : le même suffixe si possible, sinon un nouveau jamais utilisé
  const idIn = (caseId, b) => {
    let id = `${caseId}:${parseId(b.id).u}`;
    for (let i = 0; taken.has(id); i++) id = newBottleId(caseId, rand) + i.toString(36);
    taken.add(id); return id;
  };
  const moveTo = (pile, caseId, start) => pile.map((b, i) => ({ ...b, id: idIn(caseId, b), pile: start + i }));
  let put;
  if (how === 'swap') {
    if (src.length > capTo) throw new RangeError('la case d\'arrivée est trop petite', { cause: { need: src.length, free: capTo } });
    if (dst.length > capFrom) throw new RangeError('la case de départ est trop petite', { cause: { need: dst.length, free: capFrom } });
    put = [...moveTo(src, to, 0), ...moveTo(dst, from, 0)];
  } else {
    const free = Math.max(0, capTo - dst.length);
    if (src.length > free) throw new RangeError('pas assez de place', { cause: { need: src.length, free } });
    // Par-dessus la bouteille la plus haute (et non au rang « nombre de bouteilles ») : une ancienne pile à trou
    // (rangs 0, 1, 3) donnerait sinon deux bouteilles au même rang
    put = moveTo(src, to, dst.length ? Math.max(...dst.map((b) => Number(b.pile) || 0)) + 1 : 0);
  }
  const remove = (how === 'swap' ? [...src, ...dst] : src).map((b) => b.id);
  const after = [...(how === 'swap' ? [] : dst), ...put];
  return { put, remove, before: [...src, ...dst], after };
}

/**
 * « Annuler » après `moveCase` : remet les deux cases exactement comme avant. Seulement si leur contenu est encore
 * celui laissé par le déplacement (aucune bouteille ajoutée, bue, déplacée ou modifiée depuis) ; sinon null et rien
 * n'est annulé. À écrire dans UNE transaction.
 * @param {object[]} list toutes les fiches actuelles
 * @param {{before: object[], after: object[], put: object[]}} op ce que `moveCase` a renvoyé
 * @returns {{put: object[], remove: string[]} | null}
 */
export function undoMoveCase(list, op) {
  const cases = new Set([...op.before, ...op.after].map((b) => caseIdOf(b.id)));
  const now = list.filter((b) => b && !b.vide && parseId(b.id).u && cases.has(caseIdOf(b.id)));
  if (now.length !== op.after.length) return null;
  const byId = new Map(now.map((b) => [b.id, b]));
  if (!op.after.every((b) => { const x = byId.get(b.id); return x && x.pile === b.pile && sameBottle(x, b); })) return null;
  return { put: op.before, remove: op.put.map((b) => b.id) };
}

/**
 * Convertit les anciennes fiches de cases maçonnées (`K:c:r` avec une quantité) en une fiche par bouteille,
 * empilées dans leur case. Les bouteilles qui ne tiennent pas restent dans l'ancienne fiche, marquée `aRanger`.
 * @param {(k: string) => boolean} isCasesRack ce casier est-il en cases maçonnées ?
 * @param {(caseId: string) => number} capacityOf nombre de places de la case
 * @returns {{ put: object[], remove: string[] }}
 */
export function migrateCaseRecords(list, isCasesRack, capacityOf, rand = Math.random) {
  const put = [], remove = [], work = [...list];
  for (const old of list) {
    if (!old || old.vide || parseId(old.id).u || !isCasesRack(parseId(old.id).k)) continue;
    const caseId = old.id, cap = capacityOf(caseId);
    if (!cap) continue;   // la case n'existe plus (dimensions réduites) : la fiche reste telle quelle, conservée
    const q = qty(old), free = Math.max(0, cap - pileOf(work, caseId).length), n = Math.min(q, free);
    if (!n && old.aRanger) continue;   // toujours pas de place : rien à réécrire
    const { quantite, aRanger, ...wine } = old;
    for (let i = 0; i < n; i++) {
      const b = { ...wine, id: newBottleId(caseId, rand) + i.toString(36), pile: pileOf(work, caseId).length };
      put.push(b); work.push(b);
    }
    if (n === q) remove.push(old.id); else put.push({ ...old, quantite: q - n, aRanger: true });
  }
  return { put, remove };
}

// ---------- Géométrie des cases maçonnées ----------

/** Diamètre d'une bouteille couchée (culot), en mètres. */
export const BOTTLE_D = 0.08;
/** Taille minimale et maximale d'une case maçonnée, en mètres. */
export const CASE_MIN = 0.10;
export const CASE_MAX = 1.5;
const EDGE = 0.01, EPS = 1e-9;

/**
 * Places d'une case de `w` × `h` mètres : bouteilles empilées en quinconce, une seule épaisseur.
 * Rangée du bas : n = ⌊(w − 2 cm) / 8 cm⌋ places, puis n − 1, n, n − 1… décalées d'un demi-diamètre.
 * @returns {Array<[number, number]>} centres relatifs au centre de la case, DANS L'ORDRE DE LA PILE :
 *   rangée du bas de droite à gauche, puis la rangée au-dessus… (x positif = à droite vu depuis l'allée)
 */
export function casePlaces(w, h) {
  const D = BOTTLE_D, n = Math.floor((w - 2 * EDGE) / D + EPS), pitch = D * Math.sin(Math.PI / 3), out = [];
  if (n < 1) return out;
  for (let i = 0; ; i++) {
    const y = -h / 2 + EDGE + D / 2 + i * pitch, count = i % 2 ? n - 1 : n;
    if (y + D / 2 > h / 2 - EDGE + EPS || count < 1) break;
    const x0 = w / 2 - EDGE - D / 2 - (i % 2 ? D / 2 : 0);   // la plus à droite de la rangée
    for (let j = 0; j < count; j++) out.push([x0 - j * D, y]);
  }
  return out;
}

/**
 * Grille d'un casier : taille de chaque colonne (depuis l'entrée) et rangée (depuis le bas), bords cumulés.
 * Les cases maçonnées peuvent avoir des tailles réglées (colW / rowH) ; les autres types sont réguliers.
 * @returns {{ colW: number[], rowH: number[], colX: number[], rowY: number[], W: number, H: number }}
 */
export function rackGrid(rackCfg) {
  const st = STYLES[rackCfg.style] || STYLES[DEFAULT_STYLE];
  const colW = Array.from({ length: rackCfg.cols }, (_, i) => rackCfg.colW?.[i] ?? st.w);
  const rowH = Array.from({ length: rackCfg.rows }, (_, i) => rackCfg.rowH?.[i] ?? st.h);
  const cum = (a) => a.reduce((acc, v, i) => (acc.push(i ? acc[i - 1] + a[i - 1] : 0), acc), []);
  const colX = cum(colW), rowY = cum(rowH);
  const n = colW.length - 1, m = rowH.length - 1;   // (pas de .at(-1) : absent avant iOS 15.4)
  return { colW, rowH, colX, rowY, W: colX[n] + colW[n], H: rowY[m] + rowH[m] };
}

/**
 * Déplace la séparation entre `sizes[i]` et `sizes[i + 1]` de `delta` mètres (au centimètre), sans changer
 * la somme. La séparation s'arrête à la dernière position où les deux tailles restent entre CASE_MIN et CASE_MAX et acceptées
 * par `accept(index, taille)` (par exemple : la case garde assez de places pour ses bouteilles).
 * @returns {number[]} nouvelles tailles (copie)
 */
export function moveSeparator(sizes, i, delta, accept) {
  const out = [...sizes], pair = sizes[i] + sizes[i + 1], cm = (v) => Math.round(v * 100) / 100;
  const steps = Math.round(Math.abs(delta) * 100), dir = Math.sign(delta);
  for (let s = 1; s <= steps; s++) {
    const a = cm(sizes[i] + dir * s / 100), b = cm(pair - a);
    if (a < CASE_MIN - EPS || b < CASE_MIN - EPS || a > CASE_MAX + EPS || b > CASE_MAX + EPS || !accept(i, a) || !accept(i + 1, b)) break;
    out[i] = a; out[i + 1] = b;
  }
  return out;
}

// ---------- Protection des données : copie avant mise à jour, rappel de sauvegarde ----------

/** Une journée en millisecondes. */
export const DAY_MS = 24 * 3600 * 1000;

/**
 * Faut-il copier les fiches avant de lancer une nouvelle version ? Oui au premier lancement d'une version
 * différente de la dernière lancée (elle peut transformer les fiches au démarrage), s'il y a de vraies fiches.
 * @param {string|null} lastVersion dernière version lancée sur l'appareil (null : jamais notée)
 * @param {string} currentVersion version qui démarre
 * @param {number} realCount nombre de fiches qui ne sont pas des exemples
 * @returns {boolean}
 */
export function needsSnapshot(lastVersion, currentVersion, realCount) {
  return realCount > 0 && lastVersion !== currentVersion;
}

/**
 * Copies à supprimer pour n'en garder que les `keep` plus récentes (numéros croissants : la plus récente a le
 * plus grand). On en garde plusieurs : si une version abîmait les fiches, la copie prise au lancement de la
 * version suivante serait déjà abîmée, la précédente non.
 * @param {number[]} ids numéros des copies
 * @param {number} keep
 * @returns {number[]} numéros des copies les plus anciennes en trop
 */
export function copiesToDrop(ids, keep) {
  return [...ids].sort((a, b) => b - a).slice(Math.max(0, keep));
}

/**
 * Faut-il rappeler de faire une sauvegarde ? Si de vraies fiches n'ont jamais été sauvegardées, ou pas
 * depuis 30 jours, sans le rappeler plus d'une fois par semaine.
 * @param {{now: number, lastBackup: *, lastReminder: *, realCount: number}} s dates en millisecondes (ou null)
 * @returns {boolean}
 */
export function backupReminderDue({ now, lastBackup, lastReminder, realCount }) {
  if (!(realCount > 0)) return false;
  const since = (t) => (Number.isFinite(Number(t)) && t !== null && t !== '' ? now - Number(t) : Infinity);
  return since(lastBackup) >= 30 * DAY_MS && since(lastReminder) >= 7 * DAY_MS;
}

/**
 * Dernière version lancée sur l'appareil : celle notée dans localStorage, sinon (stockage bloqué ou effacé)
 * la version de la plus récente copie prise pour une nouvelle version. Sans ce repli, un localStorage bloqué
 * ferait une copie à chaque lancement, et les copies d'avant la mise à jour seraient vite chassées.
 * @param {string|null} stored valeur notée (null si absente ou illisible)
 * @param {{id: number, raison?: string, vers?: string}[]} summaries résumés des copies
 * @returns {string|null}
 */
export function lastLaunchedVersion(stored, summaries) {
  if (stored) return stored;
  const last = [...summaries].filter((c) => c.raison === 'version' && c.vers).sort((a, b) => b.id - a.id)[0];
  return last ? last.vers : null;
}

/**
 * Mode développement : serveur local, ou `?debug` dans l'adresse. Les bouteilles d'exemple n'existent qu'en
 * mode développement : sur le téléphone d'un utilisateur, elles ne sont jamais ajoutées et celles d'avant
 * sont retirées.
 * @param {string} hostname `location.hostname`
 * @param {string} search `location.search`
 * @returns {boolean}
 */
export function isDevMode(hostname, search) {
  const h = String(hostname).toLowerCase();
  if (['localhost', '127.0.0.1', '[::1]', '::1'].includes(h) || h.endsWith('.localhost')) return true;
  return new URLSearchParams(search).has('debug');
}

/**
 * Fusion de ce qui a été dit dans la fiche. Ce que la voix donne remplace la valeur du champ (le dire est une intention
 * claire, et rien n'est enregistré sans « Enregistrer »), sauf un champ tapé à la main dans ce formulaire, qui n'est
 * jamais touché. Un champ rempli par la voix au tour précédent et absent de la nouvelle réponse est vidé : le texte
 * complet renvoyé fait foi. La couleur n'est jamais vidée (une puce reste toujours choisie).
 * @param {object} out réponse validée (`parseVoiceResponse`)
 * @param {{hand: string[], auto: string[], fields: string[]}} s champs tapés à la main, remplis par la voix, présents
 * @returns {{set: Record<string, string>, auto: string[]}} valeurs à écrire ('' pour vider) et champs remplis par la voix
 */
export function mergeVoice(out, { hand, auto, fields }) {
  const set = {}, filled = [];
  for (const f of fields) {
    if (hand.includes(f)) continue;
    const v = f === 'quantite' ? (out.quantite == null ? '' : String(out.quantite)) : String(out[f] ?? '');
    if (v !== '') { set[f] = v; filled.push(f); } else if (auto.includes(f) && f !== 'couleur') set[f] = '';
  }
  return { set, auto: filled };
}

/**
 * Index du dernier bord inférieur ou égal à `v` (0 si `v` est avant le premier) : la colonne ou la rangée touchée,
 * avec des tailles éventuellement inégales. Sans `findLastIndex`, absent avant iOS 15.4.
 * @param {number[]} edges bords croissants (le premier vaut 0)
 * @param {number} v position du doigt, dans la même unité
 * @returns {number}
 */
export function lastAtMost(edges, v) {
  let i = 0;
  while (i + 1 < edges.length && edges[i + 1] <= v) i++;
  return i;
}

/**
 * Longueur de la cave qui contient tous les casiers, décalés ou non : de part et d'autre du centre, la plus grande
 * des demi-longueurs nécessaires (60 cm au-delà d'un casier mural ; 1,40 m au-delà de l'îlot, pour qu'on puisse en
 * faire le tour). Sans décalage, c'est la longueur d'avant les casiers déplaçables.
 * @param {{W: number, z: number, island: boolean}[]} racks longueur et décalage de chaque casier
 * @returns {number} longueur en mètres
 */
export function caveLength(racks) {
  let half = 0;
  for (const r of racks) half = Math.max(half, Math.abs(r.z) + (r.island ? (r.W + 0.2) / 2 + 1.4 : r.W / 2 + 0.6));
  return 2 * half;
}

const MIRROR = { G: 'D', D: 'G', IG: 'ID', ID: 'IG' };
/**
 * Casier qui porte le nom « vu depuis l'entrée ». Entrée au fond : on entre par l'autre bout, la gauche et la droite
 * s'échangent ; le casier de clé `G` est alors à droite de qui entre. Les clés des fiches ne changent jamais.
 * @param {'G'|'IG'|'ID'|'D'} k clé du casier
 * @param {'avant'|'fond'} entree
 */
const mirrorRack = (k, entree) => (entree === 'fond' ? MIRROR[k] || k : k);
/**
 * Nom affiché d'un casier : le nom tapé par l'utilisateur, sinon, pour un casier d'origine, son nom vu depuis l'entrée
 * (gauche et droite échangées quand l'entrée est au fond). Texte brut : passer par `esc()` avant du HTML.
 * @param {object} config réglage (ou copie de travail)
 * @param {string} k clé du casier
 */
export function rackLabel(config, k) {
  const nom = config.racks?.[k]?.nom;
  // Un casier ajouté dont on a effacé le nom s'appelle « Casier 5 », jamais sa clé technique « C5 »
  return nom || RACK_NAMES[mirrorRack(k, config.entree)] || (/^C(\d+)$/.test(k) ? `Casier ${k.slice(1)}` : k);
}
/** Rotation (radians, autour de y) du groupe 3D d'un casier : sa face, le +z local, regarde vers `dir`. */
export const rackYaw = (dir) => ({ '+x': Math.PI / 2, '-x': -Math.PI / 2, '+z': 0, '-z': Math.PI }[dir] ?? Math.PI / 2);
/**
 * Abscisse (dans le repère du casier, vu de face : x positif à droite) du centre de la colonne `c`. La colonne 0 est à
 * gauche de qui regarde la face, ou à droite quand le casier est « retourné » (`flip`).
 * @param {{colW: number[], colX: number[], W: number}} grid grille du casier (`rackGrid`)
 */
export const colCenterX = (grid, flip, c) => (flip ? grid.W / 2 - grid.colX[c] - grid.colW[c] / 2 : -grid.W / 2 + grid.colX[c] + grid.colW[c] / 2);
/** Colonne touchée à l'abscisse `x` du repère du casier (bornée à la première et à la dernière colonne). Inverse de `colCenterX`. */
export function columnAt(grid, flip, x) {
  return clamp(lastAtMost(grid.colX, flip ? grid.W / 2 - x : x + grid.W / 2), 0, grid.colW.length - 1);
}
/** Vecteur (x, z) vers lequel regarde la face d'un casier. */
export const normalOf = (dir) => ({ '+x': { x: 1, z: 0 }, '-x': { x: -1, z: 0 }, '+z': { x: 0, z: 1 }, '-z': { x: 0, z: -1 } }[dir] || { x: 1, z: 0 });
/** Centre de l'emprise au sol d'un casier (le meuble est derrière sa face). */
export function rackCenter(r) { const n = normalOf(r.dir); return { x: r.px - n.x * RACK_DEPTH / 2, z: r.pz - n.z * RACK_DEPTH / 2 }; }
/**
 * Clés des casiers de gauche à droite pour qui entre (ordre de la barre du bas et des écrans), puis du plus proche de
 * l'entrée au plus loin.
 */
export function racksFromEntrance(config) {
  const s = config.entree === 'fond' ? -1 : 1, key = (k) => { const c = rackCenter(config.racks[k]); return [c.x * s, -c.z * s]; };
  return Object.keys(config.racks).sort((a, b) => { const [ax, az] = key(a), [bx, bz] = key(b); return ax - bx || az - bz; });
}
/** Sens (x, z) dans lequel l'index de colonne croît : depuis la gauche de qui regarde la face (`flip` faux) ou la droite. */
const colAxis = (r) => { const n = normalOf(r.dir); return r.flip ? { x: -n.z, z: n.x } : { x: n.z, z: -n.x }; };
const along = (r) => normalOf(r.dir).z === 0;   // casier en long (sa face regarde un mur latéral)
/**
 * Numéro de colonne affiché. Casier en long : 1 = la colonne la plus proche de l'entrée ; en travers : 1 = la plus à
 * gauche pour qui regarde le casier. Les fiches gardent leur index `c` : seul le numéro montré suit la place du casier.
 * @param {object} rack casier du réglage (`dir`, `flip`, `cols`)
 * @param {number} c index de la colonne
 * @param {'avant'|'fond'} entree
 */
export function colNumber(rack, c, entree) {
  const e = entree === 'fond' ? -1 : 1, up = along(rack) ? colAxis(rack).z === -e : !rack.flip;
  return up ? c + 1 : rack.cols - c;
}
/** Inverse de `colNumber` : index de la colonne qui porte le numéro `n`. */
export function colIndex(rack, n, entree) {
  const e = entree === 'fond' ? -1 : 1, up = along(rack) ? colAxis(rack).z === -e : !rack.flip;
  return up ? n - 1 : rack.cols - n;
}
/** D'où se comptent les colonnes d'un casier : depuis l'entrée (en long) ou depuis la gauche (en travers). */
export const colOrigin = (rack) => (along(rack) ? 'entree' : 'gauche');


// ---------- Géométrie de la cave et limites (éditeur de cave) ----------
// Repère : x de côté (positif vers la droite vue de devant), z le long de la cave (positif vers le devant), origine au
// centre du sol. Un casier est décrit par le centre de sa face (`px`, `pz`) et la direction où elle regarde (`dir`) ;
// son meuble (40 cm) est derrière la face. Toutes les fonctions renvoient des valeurs, sans rien modifier.

/** Passage à garder devant chaque casier (m). */
export const PASSAGE = 0.6;
const VAULT_GAP = 0.1, MIN_WALL = 0.3, MIN_RISE = 0.3, DOOR_W = 1, DOOR_D = 0.6, EPSG = 1e-6, WALL_TOUCH = 0.01;
const r6 = (v) => Math.round(v * 1e6) / 1e6 || 0;   // arrondi au micron : des emprises comparables sans bruit de calcul

/**
 * Emprise au sol d'un casier : sa longueur, centrée sur sa face, et 40 cm de profondeur derrière elle.
 * @returns {{x0: number, x1: number, z0: number, z1: number}}
 */
export function footprint(r) {
  const n = normalOf(r.dir), W = rackGrid(r).W, c = rackCenter(r);
  const hx = n.x ? RACK_DEPTH / 2 : W / 2, hz = n.x ? W / 2 : RACK_DEPTH / 2;
  return { x0: r6(c.x - hx), x1: r6(c.x + hx), z0: r6(c.z - hz), z1: r6(c.z + hz) };
}
/** Zone de passage d'un casier : 60 cm devant sa face, sur toute sa longueur. */
export function passageZone(r) {
  const n = normalOf(r.dir), f = footprint(r);
  if (n.x > 0) return { ...f, x0: r6(r.px), x1: r6(r.px + PASSAGE) };
  if (n.x < 0) return { ...f, x0: r6(r.px - PASSAGE), x1: r6(r.px) };
  if (n.z > 0) return { ...f, z0: r6(r.pz), z1: r6(r.pz + PASSAGE) };
  return { ...f, z0: r6(r.pz - PASSAGE), z1: r6(r.pz) };
}
/** Recouvrement de deux rectangles, en x et en z (négatif ou nul : ils ne se recouvrent pas). */
const overlap = (a, b) => ({ x: Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), z: Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) });
/** De combien un rectangle sort de la cave (0 s'il est dedans). */
const outside = (r, hx, hz) => Math.max(0, -hx - r.x0, r.x1 - hx, -hz - r.z0, r.z1 - hz);
const along_ = (r) => normalOf(r.dir).z === 0;

/**
 * Points à garder sous la voûte : les deux bords en x du dessus du meuble, à `t` = haut du casier + 10 cm. Pour un
 * casier en long, un bord contre un mur latéral n'est pas compté (comme avant l'éditeur pour les casiers muraux, dont
 * seule la face comptait).
 */
function vaultPoints(config, r) {
  const a = config.cave.largeur / 2, f = footprint(r), t = BASE + rackGrid(r).H + VAULT_GAP;
  return [f.x0, f.x1].filter((x) => !along_(r) || Math.abs(x) < a - WALL_TOUCH).map((x) => ({ x: Math.min(Math.abs(x), a), t }));
}
const spread = (x, a) => Math.sqrt(Math.max(0, 1 - (x / a) ** 2));   // 1 au milieu, 0 contre un mur
/**
 * Forme de la voûte : petit mur droit de hauteur `s`, puis demi-ellipse de demi-largeur `a` et de flèche `rise`
 * (demi-cercle quand `rise` = `a`). `s` est la plus petite hauteur, d'au moins 30 cm et d'au moins `hauteur − a`, qui
 * laisse 10 cm au-dessus de chaque casier ; la voûte s'aplatit au besoin, jamais sous 30 cm de flèche.
 * @returns {{a: number, s: number, rise: number}}
 */
export function vault(config) {
  const { largeur, hauteur: H } = config.cave, a = largeur / 2;
  let s = Math.max(MIN_WALL, H - a);
  for (const r of Object.values(config.racks)) for (const { x, t } of vaultPoints(config, r)) {
    const f = spread(x, a);
    s = Math.max(s, f > 1 - 1e-9 ? (t <= H ? -Infinity : Infinity) : (t - H * f) / (1 - f));
  }
  s = Math.min(s, H - MIN_RISE);
  return { a, s, rise: H - s };
}

const KINDS = ['dehors', 'chevauchement', 'passage', 'porte', 'voute'];
/**
 * Problèmes d'une disposition, dans l'ordre : dehors (une emprise sort de la cave), chevauchement (deux emprises se
 * recouvrent ; se toucher est permis), passage (moins de 60 cm devant une face, sauf un coin : la zone peut buter sur
 * au plus 40 cm, à l'un de ses bouts, contre un casier perpendiculaire), porte (un casier sur l'espace gardé devant
 * l'entrée : 1 m de large, 60 cm de profondeur), voûte (même la voûte la plus plate ne passe pas au-dessus).
 * `amount` mesure le dépassement (m), pour qu'un pas puisse réparer sans jamais empirer (`stepProblem`).
 * @returns {{kind: string, keys: string[], amount: number}[]}
 */
export function layoutProblems(config) {
  const keys = Object.keys(config.racks), R = config.racks, hx = config.cave.largeur / 2, hz = config.cave.longueur / 2;
  const fp = {}, zone = {}, found = Object.fromEntries(KINDS.map((k) => [k, []]));
  for (const k of keys) { fp[k] = footprint(R[k]); zone[k] = passageZone(R[k]); }
  const add = (kind, ks, amount) => { if (amount > EPSG) found[kind].push({ kind, keys: [...ks].sort(), amount: r6(amount) }); };
  for (const k of keys) add('dehors', [k], outside(fp[k], hx, hz));
  keys.forEach((a, i) => keys.slice(i + 1).forEach((b) => { const o = overlap(fp[a], fp[b]); if (o.x > EPSG && o.z > EPSG) add('chevauchement', [a, b], Math.min(o.x, o.z)); }));
  for (const k of keys) {
    const n = normalOf(R[k].dir), z = zone[k], len = n.x ? [z.z0, z.z1] : [z.x0, z.x1];
    let missing = outside(z, hx, hz);
    for (const j of keys) {
      if (j === k) continue;
      const o = overlap(z, fp[j]); if (o.x <= EPSG || o.z <= EPSG) continue;
      const i0 = n.x ? Math.max(z.z0, fp[j].z0) : Math.max(z.x0, fp[j].x0), i1 = i0 + (n.x ? o.z : o.x);
      const perpendicular = (normalOf(R[j].dir).x === 0) === (n.x !== 0);
      const corner = perpendicular && i1 - i0 <= RACK_DEPTH + EPSG && (i1 <= len[0] + RACK_DEPTH + EPSG || i0 >= len[1] - RACK_DEPTH - EPSG);
      if (!corner) missing = Math.max(missing, n.x ? o.x : o.z);
    }
    add('passage', [k], missing);
  }
  const e = config.entree === 'fond' ? -1 : 1, door = { x0: -DOOR_W / 2, x1: DOOR_W / 2, z0: e > 0 ? hz - DOOR_D : -hz, z1: e > 0 ? hz : -hz + DOOR_D };
  for (const k of keys) { const o = overlap(fp[k], door); if (o.x > EPSG && o.z > EPSG) add('porte', [k], Math.min(o.x, o.z)); }
  const { largeur, hauteur: H } = config.cave, a = largeur / 2;
  for (const k of keys) {
    let worst = 0;
    for (const { x, t } of vaultPoints(config, R[k])) worst = Math.max(worst, t - ((H - MIN_RISE) + MIN_RISE * spread(x, a)));
    add('voute', [k], worst);
  }
  return KINDS.flatMap((k) => found[k]);
}

/**
 * Un changement (pas, rotation, dimension, formulaire) est-il permis ? Refusé s'il crée un problème ou en aggrave un ;
 * un réglage ancien ou restauré qui dépasse déjà peut être réparé, jamais empiré.
 * @returns {{kind: string, keys: string[], amount: number}|null} le problème créé ou aggravé, ou null
 */
export function stepProblem(before, after) {
  const id = (p) => `${p.kind}:${p.keys.join('+')}`, prev = new Map(layoutProblems(before).map((p) => [id(p), p.amount]));
  return layoutProblems(after).find((p) => !prev.has(id(p)) || p.amount > prev.get(id(p)) + EPSG) || null;
}

/** Message d'un problème, qui nomme le casier (noms en texte brut : `esc()` avant du HTML). */
export function problemText(p, config) {
  const [a, b] = p.keys.map((k) => `« ${rackLabel(config, k)} »`);
  return { dehors: `Le casier ${a} sortirait de la cave`, chevauchement: `${a} et ${b} se chevaucheraient`,
    passage: `Il faut garder 60 cm de passage devant ${a}`, porte: `${a} boucherait l'entrée`, voute: `${a} toucherait la voûte` }[p.kind] || 'C\'est la limite';
}

// ---------- Opérations de l'éditeur (chacune renvoie une copie du réglage, jamais modifié sur place) ----------
const copyConfig = (c) => JSON.parse(JSON.stringify(c));
const STEP = 0.1;   // pas de l'éditeur (m)

/**
 * Déplace des casiers d'un pas de 10 cm, dit depuis l'entrée : `z` +1 = vers l'entrée, −1 = vers le fond ; `x` +1 = vers
 * la droite de qui entre, −1 = vers sa gauche. Entrée au fond, les deux sens s'inversent dans le repère de la cave.
 * @param {object} config @param {string[]} keys @param {'x'|'z'} axis @param {1|-1} dir
 */
export function moveRacks(config, keys, axis, dir) {
  const out = copyConfig(config), step = dir * (config.entree === 'fond' ? -1 : 1) * STEP;
  for (const k of keys) { const r = out.racks[k]; if (!r) continue; if (axis === 'z') r.pz = cm(r.pz + step); else r.px = cm(r.px + step); }
  return out;
}

const TURN = { '+x': '+z', '+z': '-x', '-x': '-z', '-z': '+x' };   // quart de tour (sens des aiguilles d'une montre vu d'en haut)
/**
 * Tourne des casiers d'un quart de tour autour du centre de leurs emprises réunies (deux casiers dos à dos restent dos à
 * dos). `flip` ne change pas : la colonne 0 reste au même bout du meuble, les bouteilles tournent avec lui.
 */
export function rotateRacks(config, keys) {
  const out = copyConfig(config), ks = keys.filter((k) => out.racks[k]); if (!ks.length) return out;
  const fps = ks.map((k) => footprint(out.racks[k]));
  const px0 = (Math.min(...fps.map((f) => f.x0)) + Math.max(...fps.map((f) => f.x1))) / 2;
  const pz0 = (Math.min(...fps.map((f) => f.z0)) + Math.max(...fps.map((f) => f.z1))) / 2;
  for (const k of ks) {
    const r = out.racks[k], c = rackCenter(r), dir = TURN[r.dir] || '+z', n = normalOf(dir);
    const cx = px0 - (c.z - pz0), cz = pz0 + (c.x - px0);   // (x, z) → (−z, x) autour du centre
    Object.assign(r, { dir, px: cm(cx + n.x * RACK_DEPTH / 2), pz: cm(cz + n.z * RACK_DEPTH / 2) });
  }
  return out;
}

/**
 * Retirer un casier : permis seulement s'il ne contient aucune bouteille, y compris une fiche hors des dimensions
 * actuelles ou une ancienne fiche « à ranger » (sans casier, ses bouteilles seraient perdues), et jamais le dernier.
 * Ne modifie rien : renvoie le nouveau réglage, ou ce qui l'empêche. `prochain` ne change pas : la clé ne sera jamais redonnée.
 * @param {object} config réglage actuel
 * @param {object[]} list toutes les fiches
 * @param {string} k clé du casier
 * @returns {{ok: true, next: object} | {ok: false, why: 'inconnu'|'dernier'|'bouteilles', bottles: object[]}}
 */
export function removeRackPlan(config, list, k) {
  if (!config.racks?.[k]) return { ok: false, why: 'inconnu', bottles: [] };
  const bottles = recordsIn(list.filter((b) => !b.vide), k);
  if (bottles.length) return { ok: false, why: 'bouteilles', bottles };
  if (Object.keys(config.racks).length <= 1) return { ok: false, why: 'dernier', bottles: [] };
  const next = copyConfig(config); delete next.racks[k];
  return { ok: true, next };
}

/**
 * Fait glisser des casiers (ensemble) du moins possible pour que leurs emprises réunies tiennent entre les murs, quand
 * elles le peuvent (après « Tourner », un long casier contre un mur dépasserait sinon toujours de la cave).
 */
export function keepInside(config, keys) {
  const out = copyConfig(config), ks = keys.filter((k) => out.racks[k]); if (!ks.length) return out;
  const fps = ks.map((k) => footprint(out.racks[k])), hx = config.cave.largeur / 2, hz = config.cave.longueur / 2;
  const slide = (lo, hi, h) => (hi - lo > 2 * h + EPSG ? 0 : lo < -h ? -h - lo : hi > h ? h - hi : 0);
  const dx = slide(Math.min(...fps.map((f) => f.x0)), Math.max(...fps.map((f) => f.x1)), hx);
  const dz = slide(Math.min(...fps.map((f) => f.z0)), Math.max(...fps.map((f) => f.z1)), hz);
  for (const k of ks) { out.racks[k].px = cm(out.racks[k].px + dx); out.racks[k].pz = cm(out.racks[k].pz + dz); }
  return out;
}

/**
 * Change une dimension de la cave (bornes `CAVE_LIMITS`). Un casier qui touche un mur (à 1 cm près) suit ce mur.
 * Largeur : chaque mur latéral bouge de la moitié du pas. Longueur : seul le mur du fond bouge, l'entrée reste où elle
 * est (le centre de la cave se déplace d'un demi-pas : les autres casiers gardent leur distance à l'entrée).
 * Hauteur : seule la voûte change.
 * @param {object} config @param {'largeur'|'longueur'|'hauteur'} dim @param {number} delta mètres
 */
export function resizeCave(config, dim, delta) {
  const out = copyConfig(config), [lo, hi] = CAVE_LIMITS[dim], old = config.cave[dim], v = cm(clamp(old + delta, lo, hi)), d = v - old;
  if (!d) return out;
  out.cave[dim] = v;
  const h = old / 2, e = config.entree === 'fond' ? -1 : 1;
  for (const r of Object.values(out.racks)) {
    const f = footprint(r);
    if (dim === 'largeur') {
      if (f.x0 <= -h + WALL_TOUCH) r.px = cm(r.px - d / 2); else if (f.x1 >= h - WALL_TOUCH) r.px = cm(r.px + d / 2);
    } else if (dim === 'longueur') {
      const onFar = e > 0 ? f.z0 <= -h + WALL_TOUCH : f.z1 >= h - WALL_TOUCH;
      r.pz = cm(r.pz + (onFar ? -e : e) * d / 2);
    }
  }
  return out;
}

/** Casier dos à dos avec `k` (faces opposées, dos à 30 cm au plus, côte à côte sur leur longueur), ou null. */
export function backPartner(config, k) {
  const r = config.racks[k]; if (!r) return null;
  const n = normalOf(r.dir), f = footprint(r), back = (x) => (n.x ? x.px - normalOf(x.dir).x * RACK_DEPTH : x.pz - normalOf(x.dir).z * RACK_DEPTH);
  for (const [j, o] of Object.entries(config.racks)) {
    const m = normalOf(o.dir); if (j === k || m.x !== -n.x || m.z !== -n.z) continue;
    const g = footprint(o), side = n.x ? Math.min(f.z1, g.z1) - Math.max(f.z0, g.z0) : Math.min(f.x1, g.x1) - Math.max(f.x0, g.x0);
    if (side > EPSG && Math.abs(back(r) - back(o)) <= 0.3 + EPSG) return j;
  }
  return null;
}

/**
 * Première place libre pour un nouveau casier : contre le mur gauche (pour qui entre, face vers le centre), puis le mur
 * droit, puis le mur du fond (face vers l'entrée), le long de chaque mur depuis le côté de l'entrée ; enfin n'importe où.
 * Pas de 10 cm. Une place est bonne si le casier n'y crée ni n'aggrave aucun problème.
 * @param {object} config @param {object} rack type, colonnes, rangées, flip @param {string} key sa clé
 * @returns {{px: number, pz: number, dir: string}|null}
 */
export function findFreeSpot(config, rack, key) {
  const W = rackGrid(rack).W, hx = config.cave.largeur / 2, hz = config.cave.longueur / 2, e = config.entree === 'fond' ? -1 : 1;
  const ok = (px, pz, dir) => !stepProblem(config, { ...config, racks: { ...config.racks, [key]: { ...rack, px: cm(px), pz: cm(pz), dir } } });
  const range = (half, len) => { const out = []; for (let v = half - len / 2; v >= -half + len / 2 - EPSG; v -= STEP) out.push(v); return out; };
  // Le long des murs latéraux : de l'entrée vers le fond
  for (const side of [-1, 1]) {
    const x = side * e * (hx - RACK_DEPTH), dir = side * e < 0 ? '+x' : '-x';
    for (const t of range(hz, W)) if (ok(x, e * t, dir)) return { px: cm(x), pz: cm(e * t), dir };
  }
  // Contre le mur du fond, face vers l'entrée, de gauche à droite pour qui entre
  const zf = -e * (hz - RACK_DEPTH), df = e > 0 ? '+z' : '-z';
  for (const t of range(hx, W)) if (ok(-e * t, zf, df)) return { px: cm(-e * t), pz: cm(zf), dir: df };
  // N'importe où
  for (const dir of DIRS) {
    const n = normalOf(dir), lx = n.x ? RACK_DEPTH : W, lz = n.x ? W : RACK_DEPTH;
    for (const cz of range(hz, lz)) for (const cx of range(hx, lx)) {
      const px = cx + n.x * RACK_DEPTH / 2, pz = e * cz + n.z * RACK_DEPTH / 2;
      if (ok(px, pz, dir)) return { px: cm(px), pz: cm(pz), dir };
    }
  }
  return null;
}

// ---------- Ancien réglage (placé en fin de fichier : sa conversion utilise la géométrie ci-dessus) ----------
/**
 * Réglage de la version 0.2.0 et avant (alvéoles partout, 12 colonnes). Utilisé pour un appareil qui a déjà
 * des fiches mais n'avait jamais enregistré de réglage : ses fiches restent ainsi à leur place.
 */
export const LEGACY_CONFIG = normalizeConfig({   // écrit dans l'ancien format (révision 3), converti comme tout ancien réglage
  nom: DEFAULT_CONFIG.nom,
  rev: 3,
  entree: 'avant',
  racks: {
    G: { style: 'alveoles', cols: 12, rows: 5 }, IG: { style: 'alveoles', cols: 12, rows: 6 },
    ID: { style: 'alveoles', cols: 12, rows: 6 }, D: { style: 'alveoles', cols: 12, rows: 5 },
  },
});

// ---------- Correction des noms ----------

/** Mots qui ouvrent un nom sans l'identifier (« Château Talbot » : seul « Talbot » compte). */
export const GENERIC_HEADS = ['chateau', 'domaine', 'clos', 'mas', 'maison', 'champagne', 'vignobles', 'cave', 'cellier'];

/**
 * Clé de comparaison d'un nom : sans accents ni majuscules, ponctuation / tirets / apostrophes
 * remplacés par des espaces, « st » / « ste » développés (la voix dit « Saint », l'étiquette écrit « St »).
 * @param {string} s
 * @returns {string}
 */
export function normKey(s) {
  return norm(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
    .map((w) => (w === 'st' ? 'saint' : w === 'ste' ? 'sainte' : w)).join(' ').trim();
}

/**
 * Clé de son (français) : deux écritures qui se prononcent pareil donnent la même clé.
 * Sert à rattraper les fautes de la dictée (« Tal Beau » / « Talbot »).
 * @param {string} s
 * @returns {string}
 */
export function soundKey(s) {
  let k = normKey(s).replace(/ /g, '');
  k = k.replace(/eau|au/g, 'o')                     // « beau », « sauvignon » → o
    .replace(/ph/g, 'f')
    .replace(/qu|q/g, 'k')
    .replace(/ch/g, 'S')                             // « ch » = [ʃ] : son à part, protégé des règles c→k et h muet
    .replace(/c(?=[aouàâ]|[^aeiouy]|$)/g, 'k')       // c dur : devant a o u, une consonne ou en fin
    .replace(/c/g, 's')                              // c doux restant (devant e i y)
    .replace(/y/g, 'i')
    .replace(/h/g, '')                               // h muet (le « ch » est déjà devenu S)
    .replace(/(ez|er|et)$/, 'e')                     // « fumer », « fumet » → fume
    .replace(/(.)\1+/g, '$1')                        // lettres doublées
    .replace(/[tsxdp]+$/, '');                       // consonnes finales muettes
  return k;
}

/**
 * Distance de Damerau-Levenshtein (restreinte) : insertion, suppression, substitution,
 * et transposition de deux lettres voisines comptées 1 (faute de frappe fréquente).
 * @param {string} a
 * @param {string} b
 * @param {number} [limit] si donné, s'arrête dès que la distance dépasse `limit` et renvoie `limit + 1`
 *   (le rapprochement compare à des milliers de noms : inutile de finir le calcul pour un nom trop loin)
 * @returns {number}
 */
export function editDistance(a, b, limit = Infinity) {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > limit) return limit + 1;
  // Trois lignes glissantes au lieu de toute la matrice : appelée des milliers de fois par rapprochement.
  let prev2 = new Array(n + 1).fill(0), prev = Array.from({ length: n + 1 }, (_, j) => j), cur = new Array(n + 1);
  let prevMin = 0;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    let rowMin = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    // Chaque case vient de la ligne précédente, ou de l'avant-dernière (transposition, +1) :
    // si ces deux lignes dépassent déjà `limit`, toutes les suivantes aussi.
    if (rowMin > limit && prevMin > limit) return limit + 1;
    prevMin = rowMin;
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return prev[n] > limit ? limit + 1 : prev[n];
}

/**
 * Casse d'affichage d'un nom : majuscule à chaque mot et après un trait d'union,
 * petits mots (de, la, du…) en minuscules sauf en tête ; « l' » / « d' » restent collés au mot suivant.
 * @param {string} s
 * @returns {string}
 */
export function displayCase(s) {
  const small = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'en', 'sur', 'sous', 'aux', 'au', 'a', 'd', 'l']);
  const cap = (w) => w.replace(/(^|-)(\p{L})/gu, (_, p, c) => p + c.toUpperCase());
  return String(s ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean).map((w, i) => {
    if (i > 0 && small.has(w)) return w;
    const m = w.match(/^([ld]['’])(.+)$/);           // « l'hospital » → « l'Hospital »
    if (m) return (i === 0 ? cap(m[1]) : m[1]) + cap(m[2]);
    return cap(w);
  }).join(' ');
}

// ---------- Rapprochement d'une valeur ----------

/** Nombre de propositions montrées au plus sous un champ (au-delà, l'écran d'iPhone devient illisible). */
export const MATCH_MAX = 3;

/**
 * Découpe une clé normalisée en mot générique de tête et reste (« chateau talbot » → « chateau » + « talbot »).
 * Un mot seul n'est jamais un mot de tête : « Champagne » tout court reste un nom à part entière.
 */
function splitHead(key) {
  const i = key.indexOf(' ');
  if (i > 0 && GENERIC_HEADS.includes(key.slice(0, i))) return { head: key.slice(0, i), core: key.slice(i + 1) };
  return { head: '', core: key };
}

/** Écart toléré selon la longueur utile : une lettre sur un nom court change souvent de vin, pas sur un long. */
const maxDist = (L) => (L <= 4 ? 0 : L <= 7 ? 1 : L <= 12 ? 2 : 3);

/**
 * Prépare une liste de noms (cave ou dictionnaire) pour des rapprochements rapides sur iPhone :
 * dédoublonnée par `normKey` (première graphie gardée), avec pour chaque nom sa clé, son mot de tête,
 * le reste du nom (`core`) et la clé de son de ce reste. `byLen` regroupe par longueur du reste pour
 * ne comparer qu'aux longueurs voisines (la distance d'édition est au moins l'écart de longueur) ;
 * `byFirst` par premier mot du reste, pour retrouver vite les noms plus longs qui commencent pareil
 * (« Lafite » → « Lafite Rothschild »), hors de la fenêtre de longueur.
 * @param {string[]} values
 * @returns {{ entries: object[], byKey: Map<string, object>, bySound: Map<string, object[]>, byLen: Map<number, object[]>, byFirst: Map<string, object[]> }}
 */
export function buildIndex(values) {
  const entries = [], byKey = new Map(), bySound = new Map(), byLen = new Map(), byFirst = new Map();
  const add = (map, k, e) => { if (!map.has(k)) map.set(k, []); map.get(k).push(e); };
  for (const v of values || []) {
    const value = String(v ?? '').trim();
    const key = normKey(value);
    if (!key || byKey.has(key)) continue;
    const { head, core } = splitHead(key);
    const e = { value, key, head, core, sound: soundKey(core) };
    entries.push(e);
    byKey.set(key, e);
    if (e.sound) add(bySound, e.sound, e);
    add(byLen, core.length, e);
    add(byFirst, core.split(' ')[0], e);
  }
  return { entries, byKey, bySound, byLen, byFirst };
}

/**
 * Graphie à afficher d'un nom du dictionnaire : les listes officielles (SIRENE) écrivent tout en majuscules,
 * on les remet en casse de nom ; une graphie déjà soignée (« Château Pichon-Longueville ») est gardée.
 */
function dictDisplay(v) {
  return v === v.toUpperCase() || v === v.toLowerCase() ? displayCase(v) : v;
}

/**
 * Rapproche un nom entendu (voix) ou lu (photo) des noms connus : mémoire des corrections, puis cave,
 * puis dictionnaire. Ne corrige seul (`sure`) que si un seul nom se détache nettement ; sinon propose
 * (`doute`) sans rien changer : remplacer un vin par son voisin serait pire que garder la faute.
 * - `aucune` : rien à corriger ; `valeur` = graphie de la cave si le nom y est tel quel, sinon `heard`.
 * - `sure` : `valeur` = nom corrigé ; `propositions` = les autres candidats (sans le nom retenu), pour changer d'avis.
 * - `doute` : `valeur` = `heard` inchangé ; `propositions` = les plus proches d'abord, la cave d'abord à égalité.
 * @param {string} heard
 * @param {{ memory?: Map<string, string>, cave?: object, dict?: object }} src index de `buildIndex` ;
 *   `memory` : `normKey(entendu)` → nom retenu
 * @returns {{ entendu: string, valeur: string, etat: 'aucune'|'sure'|'doute', propositions: string[], source: 'memoire'|'cave'|'dico'|null }}
 */
export function matchValue(heard, src = {}) {
  const entendu = String(heard ?? '');
  const none = (valeur = entendu) => ({ entendu, valeur, etat: 'aucune', propositions: [], source: null });
  const key = normKey(entendu);
  if (!entendu.trim() || !key) return none();
  // La mémoire d'abord : c'est l'utilisateur qui a tranché, même contre une vieille faute restée dans la cave.
  const remembered = src.memory?.get(key);
  if (remembered) return { entendu, valeur: remembered, etat: 'sure', propositions: [], source: 'memoire' };
  // Un nom connu tel quel n'est jamais remplacé par un voisin (« Lagrange » existe, « La Grange » aussi).
  const inCave = src.cave?.byKey.get(key);
  if (inCave) return none(inCave.value);
  if (src.dict?.byKey.has(key)) return none();

  const { head, core } = splitHead(key);
  const max = maxDist(core.replace(/ /g, '').length);
  const sound = soundKey(core);
  // Candidats par nom normalisé : la cave d'abord, pour qu'une même graphie du dictionnaire ne fasse
  // pas « concurrence » au nom de la cave (sinon on n'aurait jamais de gagnant unique).
  const found = new Map();
  const collect = (index, source) => {
    if (!index) return;
    const consider = (e, score) => {
      // Déjà retenu (par le son, ou par la cave pour une même clé) ou trop loin même pour une proposition.
      if (found.has(e.key) || score > max + 1) return;
      // Deux mots de tête différents (« Domaine X » / « Château X ») : jamais corrigé seul, au plus proposé.
      found.set(e.key, { e, source, score, mixed: !!(head && e.head && head !== e.head) });
    };
    // Même clé de son : la faute de la voix (« Tal Beau » / « Talbot »), comptée comme un écart nul…
    // sauf sur un nom très court, où des vins différents se prononcent pareil (« Cos » / « Cot ») :
    // l'écart réel est alors compté, ce qui en fait au plus une proposition.
    if (sound) for (const e of index.bySound.get(sound) || []) consider(e, max === 0 ? editDistance(core, e.core, 1) : 0);
    // Préfiltre par longueur : la distance d'édition vaut au moins l'écart de longueur, inutile de
    // comparer aux noms plus éloignés que l'écart toléré pour une proposition (max + 1).
    for (let len = core.length - max - 1; len <= core.length + max + 1; len++) {
      for (const e of index.byLen.get(len) || []) if (!found.has(e.key)) consider(e, editDistance(core, e.core, max + 1));
    }
    // Nom tronqué : « Lafite » peut être « Lafite Rothschild » autant qu'une faute pour « Lafitte ».
    // Un nom connu qui commence par tous les mots entendus est un concurrent : proposé, et il empêche
    // toute correction seule (il peut être bien plus long, donc hors de la fenêtre de longueur).
    for (const e of index.byFirst.get(core.split(' ')[0]) || []) {
      if (!e.core.startsWith(core + ' ')) continue;
      const c = found.get(e.key);
      if (c) c.prefix = true;
      else found.set(e.key, { e, source, score: max + 1, mixed: !!(head && e.head && head !== e.head), prefix: true });
    }
  };
  collect(src.cave, 'cave');
  collect(src.dict, 'dico');
  if (!found.size) return none();

  const order = { cave: 0, dico: 1 };
  const ranked = [...found.values()].sort((a, b) => a.score - b.score || order[a.source] - order[b.source]);
  const shown = (c) => (c.source === 'dico' ? dictDisplay(c.e.value) : c.e.value);
  // Gagnant d'une liste de candidats, ou null. Sûr : le meilleur est assez proche, sans mot de tête contradictoire,
  // le suivant nettement plus loin, et aucun nom plus long qui commence comme ce qui a été entendu.
  // Le dictionnaire (des milliers de domaines) ne corrige seul qu'à 1 lettre près ou au même son (score 0) :
  // à 2 lettres, un vin absent du dictionnaire y a trop souvent un voisin réel (« Meursault » / « Boursault »).
  // Il est alors seulement proposé ; la cave et la mémoire, choisies par l'utilisateur, gardent l'écart normal.
  const winner = (list) => {
    const [best, next] = list;
    if (!best) return null;
    const closeEnough = best.score <= max && (best.source !== 'dico' || best.score <= 1);
    return closeEnough && !best.mixed && !best.prefix && (!next || next.score >= best.score + 2)
      && !list.some((c) => c !== best && c.prefix) ? best : null;
  };
  // La cave d'abord (les noms que l'utilisateur a lui-même enregistrés) : un nom de la cave qui se détache parmi
  // les noms de la cave l'emporte, même si le dictionnaire a d'autres voisins (« Domaine Calbo » pour
  // « Château Talbo ») ; ils restent proposés. Un nom de la cave au mot de tête contradictoire n'y fait pas
  // concurrence (il n'est jamais retenu seul). Sinon, tous les candidats ensemble, comme avant : ne pas compter
  // les mots de tête contradictoires du dictionnaire comme concurrents y doublait presque les remplacements à tort
  // (mesure « un nom retiré » sur le dictionnaire : 0,93 % → 1,77 %, « Château Gaillard » → « Château Maillard »).
  // Exception : un nom plus long qui commence comme ce qui a été entendu (« Lafite » → « Lafite Rothschild »), même
  // venu du dictionnaire, reste un concurrent : c'est peut-être un autre vin, nommé en abrégé. La cave d'abord ne
  // l'emporte que sur des voisins ordinaires (à quelques lettres près).
  const caveWin = winner(ranked.filter((c) => c.source === 'cave' && !c.mixed));
  const win = (caveWin && !ranked.some((c) => c !== caveWin && c.prefix) ? caveWin : null) || winner(ranked);
  if (win) {
    return { entendu, valeur: shown(win), etat: 'sure', propositions: ranked.filter((c) => c !== win).slice(0, MATCH_MAX).map(shown), source: win.source };
  }
  // Doute venu du seul dictionnaire (rien de la cave) : des milliers de domaines, un vrai nom absent du dictionnaire
  // (« Château Gloria », « Pétrus ») y a presque toujours un voisin. Pour ne pas demander « Vouliez-vous dire ? »
  // à tort, on ne montre que les voisins dans l'écart normal, ou les noms tronqués possibles (`prefix`), et toujours au
  // même mot de tête (ou entendu sans mot de tête : « Gloria Ferrer » n'est pas proposé pour « Château Gloria »).
  // Ce filtre ne touche que l'affichage : un concurrent écarté empêche toujours la correction seule. S'il ne reste
  // rien, le nom entendu est gardé sans question.
  let shownList = ranked;
  if (!ranked.some((c) => c.source === 'cave')) {
    shownList = ranked.filter((c) => (c.prefix || c.score <= max) && !c.mixed && (!head || c.e.head === head));
    if (!shownList.length) return none();
  }
  return { entendu, valeur: entendu, etat: 'doute', propositions: shownList.slice(0, MATCH_MAX).map(shown), source: shownList[0].source };
}

/** Cépages d'un champ (« Merlot, Cabernet » ou « Merlot et Cabernet ») : même découpage pour corriger et pour apprendre. */
const splitCepages = (s) => String(s ?? '').split(/\s*,\s*|\s+et\s+/i).map((p) => p.trim()).filter(Boolean);

/** Prudence d'un état : un champ douteux l'emporte sur un champ corrigé, qui l'emporte sur rien. */
const ETAT_RANK = { aucune: 0, sure: 1, doute: 2 };

/**
 * Rapproche la valeur d'un champ. Pour `cepage`, chaque cépage (séparé par « , » ou « et ») est rapproché
 * à part puis recollé avec « , » ; l'état est le plus prudent des parties. Les propositions sont celles de
 * la première partie concernée, données pour tout le champ (les autres cépages gardés), car choisir une
 * proposition remplace tout le champ. En `doute`, les parties sûres sont déjà corrigées dans `valeur`
 * (« Merlo, Malbeck » → `valeur` « Merlot, Malbeck ») : `entendu` reste le moyen de revenir en arrière.
 * @param {string} field nom du champ de la fiche (`nom`, `appellation`, `region`, `cepage`…)
 * @param {string} heard
 * @param {{ memory?: Map<string, string>, cave?: object, dict?: object }} src
 * @returns {{ entendu: string, valeur: string, etat: 'aucune'|'sure'|'doute', propositions: string[], source: 'memoire'|'cave'|'dico'|null }}
 */
export function correctField(field, heard, src = {}) {
  const entendu = String(heard ?? '');
  const parts = field === 'cepage' ? splitCepages(entendu) : [];
  if (parts.length < 2) return matchValue(entendu, src);
  const ms = parts.map((p) => matchValue(p, src));
  const etat = ms.reduce((acc, m) => (ETAT_RANK[m.etat] > ETAT_RANK[acc] ? m.etat : acc), 'aucune');
  // Rien de changé : on rend le texte tel qu'il a été dit (« Merlot et Syrah » ne devient pas « Merlot, Syrah »).
  if (etat === 'aucune' && ms.every((m, i) => m.valeur === parts[i])) {
    return { entendu, valeur: entendu, etat, propositions: [], source: null };
  }
  const recolle = (i, v) => ms.map((m, j) => (j === i ? v : m.valeur)).join(', ');
  const lead = ms.findIndex((m) => m.etat === etat && m.propositions.length);
  const propositions = lead < 0 ? [] : [...new Set(ms[lead].propositions.map((p) => recolle(lead, p)))];
  const source = etat === 'aucune' ? null : ms.find((m) => m.etat === etat).source;
  return { entendu, valeur: recolle(-1), etat, propositions, source };
}

// ---------- Mémoire des corrections ----------
// Ce que l'utilisateur a corrigé à la main (« Talbo » → « Talbot »), pour ne pas lui refaire la même faute.
// Les données viennent du localStorage ou d'une sauvegarde, parfois anciennes ou abîmées : aucune fonction ne lève.

/** Nombre maximal de corrections retenues ; au-delà, les plus anciennes tombent. */
export const MEMORY_MAX = 500;
const MEMORY_CHAMPS = ['nom', 'appellation', 'region', 'cepage'];
const MEMORY_TEXT_MAX = 200;

const emptyMemory = () => ({ v: 1, items: [] });
const keyOf = (it) => `${it.champ}\u0000${it.entendu}`;

/** Garde les `MEMORY_MAX` entrées les plus récentes (tri stable : à date égale, l'ordre d'arrivée compte). */
function capMemory(items) {
  if (items.length <= MEMORY_MAX) return items;
  return items.map((it, i) => ({ it, i })).sort((a, b) => a.it.date - b.it.date || a.i - b.i)
    .slice(items.length - MEMORY_MAX).sort((a, b) => a.i - b.i).map((x) => x.it);
}

/**
 * Lit une mémoire stockée (chaîne JSON ou objet). Tout ce qui est illisible, d'une autre version ou mal formé
 * est ignoré : on repart d'une mémoire vide plutôt que de planter.
 * @param {unknown} raw
 * @returns {{ v: 1, items: Array<{ champ: string, entendu: string, mot: string, date: number }> }}
 */
export function readMemory(raw) {
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!obj || typeof obj !== 'object' || obj.v !== 1 || !Array.isArray(obj.items)) return emptyMemory();
    const byKey = new Map();
    for (const it of obj.items) {
      if (!it || typeof it !== 'object') continue;
      const { champ, mot } = it;
      const brut = it.entendu;
      if (!MEMORY_CHAMPS.includes(champ)) continue;
      if (typeof brut !== 'string' || typeof mot !== 'string') continue;
      // `entendu` est toujours rangé sous sa clé normalisée, même dans une vieille sauvegarde.
      const entendu = normKey(brut);
      if (!entendu || !mot || brut.length > MEMORY_TEXT_MAX || mot.length > MEMORY_TEXT_MAX) continue;
      const date = Number.isFinite(it.date) ? it.date : 0;
      const e = { champ, entendu, mot, date };
      byKey.set(keyOf(e), e);
    }
    return { v: 1, items: capMemory([...byKey.values()]) };
  } catch {
    return emptyMemory();
  }
}

/**
 * Table « entendu → mot » d'un champ, à donner à `matchValue({ memory })`.
 * @param {{ items: Array<{ champ: string, entendu: string, mot: string }> }} mem
 * @param {string} champ
 * @returns {Map<string, string>}
 */
export function memoryMap(mem, champ) {
  const map = new Map();
  for (const it of mem?.items || []) if (it.champ === champ) map.set(it.entendu, it.mot);
  return map;
}

/**
 * Tire les leçons d'un enregistrement : retourne une nouvelle mémoire (l'ancienne n'est pas modifiée).
 * Enregistrer X efface d'abord « X → … » (l'utilisateur renonce à la correction). On ne retient « entendu → enregistre »
 * que si c'est bien une faute corrigée (même son, proche, ou proposition choisie), jamais une valeur du dictionnaire.
 * @param {{ items: Array<object> }} mem
 * @param {{ champ: string, entendu: string, enregistre: string, choisi?: boolean, dansDico?: boolean }} info
 * @param {number} now
 * @returns {{ v: 1, items: Array<{ champ: string, entendu: string, mot: string, date: number }> }}
 */
export function learn(mem, { champ, entendu, enregistre, choisi = false, dansDico = false } = {}, now = Date.now()) {
  const base = readMemory(mem);
  if (!MEMORY_CHAMPS.includes(champ)) return base;
  const e = normKey(entendu ?? '');
  const r = normKey(enregistre ?? '');
  const items = base.items.filter((it) => !(it.champ === champ && it.entendu === r));
  const mot = String(enregistre ?? '').trim();
  // Seuil relatif au texte le plus court : deux vins différents qui se ressemblent un peu (« Margaux » / « Marquis »,
  // 4 lettres d'écart sur 7) ne passent pas. On compare sans l'en-tête générique (« château »…), avec le même
  // découpage que les index (`splitHead`) : sinon deux vins différents paraissent proches par leur seul en-tête.
  const ce = splitHead(e).core, cr = splitHead(r).core;
  const proche = ce && cr && (soundKey(ce) === soundKey(cr) || editDistance(ce, cr) <= Math.max(2, Math.floor(0.4 * Math.min(ce.length, cr.length))));
  if (e && r && e !== r && !dansDico && mot && mot.length <= MEMORY_TEXT_MAX && e.length <= MEMORY_TEXT_MAX && (choisi || proche)) {
    const k = keyOf({ champ, entendu: e });
    return { v: 1, items: capMemory([...items.filter((it) => keyOf(it) !== k), { champ, entendu: e, mot, date: now }]) };
  }
  return { v: 1, items };
}

/**
 * Oublie la correction « entendu → … » d'un champ (bouton « Remettre »).
 * @param {{ items: Array<object> }} mem
 * @param {string} champ
 * @param {string} entendu
 */
export function forget(mem, champ, entendu) {
  const e = normKey(entendu ?? '');
  const base = readMemory(mem);
  return { v: 1, items: base.items.filter((it) => !(it.champ === champ && it.entendu === e)) };
}

/**
 * Réunit deux mémoires (sauvegarde + appareil) : rien n'est perdu, `other` l'emporte à clé égale.
 * @param {{ items: Array<object> }} local
 * @param {{ items: Array<object> }} other
 */
export function mergeMemory(local, other) {
  const byKey = new Map();
  for (const it of [...readMemory(local).items, ...readMemory(other).items]) byKey.set(keyOf(it), it);
  return { v: 1, items: capMemory([...byKey.values()]) };
}

/**
 * Mémoire à enregistrer après la restauration d'une sauvegarde : celle de l'appareil réunie à celle du fichier
 * (`mergeMemory`, le fichier l'emporte). Un fichier ancien (sans `corrections`), abîmé ou à mémoire vide ne
 * change rien : `null`, il n'y a rien à écrire (on ne réécrit pas pour rien la mémoire de l'appareil).
 * @param {unknown} local mémoire de l'appareil
 * @param {unknown} fileCorrections champ `corrections` du fichier de sauvegarde (peut manquer ou être n'importe quoi)
 * @returns {{ v: 1, items: Array<object> } | null}
 */
export function memoryFromBackup(local, fileCorrections) {
  if (fileCorrections == null) return null;
  const other = readMemory(fileCorrections);
  return other.items.length ? mergeMemory(local, other) : null;
}

// ---------- « Corrections retenues » (réglages) ----------

/** Nom affiché de chaque champ corrigé, dans la liste des corrections retenues. */
export const CORR_NAMES = { nom: 'Nom', appellation: 'Appellation', region: 'Région', cepage: 'Cépage' };

/**
 * Corrections retenues, les plus récentes d'abord (c'est souvent celle qu'on vient de faire qu'on veut oublier).
 * À date égale, la dernière apprise d'abord : `learn` ajoute en fin de liste.
 * @param {unknown} mem
 * @returns {Array<{ champ: string, entendu: string, mot: string, date: number }>}
 */
export function memoryRows(mem) {
  return readMemory(mem).items.map((it, i) => ({ it, i })).sort((a, b) => b.it.date - a.it.date || b.i - a.i).map((x) => x.it);
}

/**
 * Question posée avant d'oublier une correction (texte brut : `ask` l'affiche avec `textContent`).
 * `entendu` est rangé sous sa clé normalisée (« chateau talbo ») : on le montre en casse de nom (« Chateau Talbo ») ;
 * les accents perdus à la normalisation ne reviennent pas, c'est sans gêne pour reconnaître la faute.
 * @param {{ entendu: string, mot: string }} row
 * @returns {string}
 */
export function forgetQuestion(row) {
  return `Oublier cette correction ? L'app ne corrigera plus « ${displayCase(row.entendu)} » en « ${row.mot} ».`;
}

/**
 * Liste des corrections retenues (lignes de `memoryRows`), avec un bouton « Oublier » par ligne ; `data-i` est
 * la place dans `memoryRows`. Tous les textes passent par `esc` (ils viennent de Gemini ou d'une sauvegarde).
 * @param {Array<{ champ: string, entendu: string, mot: string }>} rows
 * @returns {string}
 */
export function corrListHtml(rows) {
  if (!rows.length) return '<div class="empty">Aucune correction retenue pour l\'instant.</div>';
  return rows.map((r, i) => `<div class="row corr-item"><span class="main"><div class="n">« ${esc(displayCase(r.entendu))} » → « ${esc(r.mot)} »</div>
    <div class="s">${esc(CORR_NAMES[r.champ] || r.champ)}</div></span><button class="btn danger" data-act="corr-forget" data-i="${i}">Oublier</button></div>`).join('');
}

// ---------- Correction dans la fiche (voix et photo) ----------
// Les décisions sont ici (testées) ; js/corrections.js ne fait que charger les sources, dessiner et brancher.

/** Champs dont l'orthographe est corrigée après une lecture de Gemini (jamais millésime, prix, note…). */
export const CORR_FIELDS = ['nom', 'appellation', 'region', 'cepage'];

/**
 * Corrige sur place la réponse de Gemini (`out`) pour les champs de `fields` qui sont dans `CORR_FIELDS` et non vides.
 * Tout est calculé avant d'écrire : si une source plante, `out` n'est pas modifié à moitié (aucune correction
 * invisible). Les champs justes sont aussi rendus (état `aucune`) : ce que Gemini avait compris doit être gardé
 * pour apprendre à l'enregistrement, même sans correction affichée.
 * @param {object} out réponse de Gemini (modifiée : chaque champ prend la `valeur` du rapprochement)
 * @param {string[]} fields champs que la lecture va remplir (jamais un champ tapé à la main)
 * @param {(champ: string) => { memory?: Map<string, string>, cave?: object, dict?: object }} srcOf sources d'un champ
 * @returns {Record<string, { entendu: string, valeur: string, etat: string, propositions: string[], source: string|null }>}
 */
export function correctOutput(out, fields, srcOf) {
  const notes = {};
  for (const f of fields) {
    if (!CORR_FIELDS.includes(f) || notes[f]) continue;
    const heard = String(out?.[f] ?? '').trim();
    if (heard) notes[f] = correctField(f, heard, srcOf(f) || {});
  }
  for (const [f, m] of Object.entries(notes)) out[f] = m.valeur;
  return notes;
}

/**
 * Garde les rapprochements des seuls champs réellement écrits dans la fiche (valeur non vide dans `set`).
 * @param {Record<string, object>} notes
 * @param {Record<string, string>} set valeurs écrites ('' : champ vidé)
 */
export function pickSet(notes, set) {
  return Object.fromEntries(Object.entries(notes || {}).filter(([f]) => typeof set?.[f] === 'string' && set[f] !== ''));
}

/**
 * Nouvel état de correction d'un formulaire après un remplissage : pour chaque champ écrit, ce que Gemini avait
 * compris remplace l'ancien, sa note (zone sous le champ) est remplacée ou retirée, et un ancien choix est oublié
 * (ce n'est plus ce que l'utilisateur a choisi). Un champ vidé par la lecture n'a plus rien de compris.
 * `wrote` garde ce que l'app a écrit dans chaque champ (la valeur corrigée) : à l'enregistrement, une correction
 * laissée telle quelle n'apprend rien (l'utilisateur ne l'a peut-être même pas vue).
 * @param {{ heard: Record<string, string>, notes: Record<string, object>, chosen: string[], wrote?: Record<string, string> }} state
 * @param {Record<string, object>} written rapprochements des champs écrits (`pickSet`)
 * @param {string[]} [cleared] champs vidés
 * @returns {{ heard: Record<string, string>, notes: Record<string, object>, chosen: string[], wrote: Record<string, string> }}
 */
export function recordFill(state, written, cleared = []) {
  const heard = { ...(state?.heard || {}) }, notes = { ...(state?.notes || {}) }, wrote = { ...(state?.wrote || {}) };
  let chosen = [...(state?.chosen || [])];
  for (const f of cleared) { delete heard[f]; delete notes[f]; delete wrote[f]; chosen = chosen.filter((c) => c !== f); }
  for (const [f, m] of Object.entries(written || {})) {
    heard[f] = m.entendu; wrote[f] = m.valeur;
    if (m.etat === 'sure' || m.etat === 'doute') notes[f] = m; else delete notes[f];
    chosen = chosen.filter((c) => c !== f);
  }
  return { heard, notes, chosen, wrote };
}

/**
 * Leçons d'un enregistrement réussi : pour chaque champ rempli par Gemini (`heard`), `learn` (qui retient
 * « compris → enregistré » si c'est une faute corrigée) ; pour un champ tapé à la main, enregistrer X oublie
 * toujours « X → … » (l'utilisateur dit que X est juste : mémoire et fiches ne se contredisent jamais).
 * On n'apprend que de l'utilisateur : une proposition qu'il a choisie (`chosen`), ou une valeur qu'il a retapée
 * (différente de ce que l'app avait écrit, `wrote`). Une correction de l'app enregistrée telle quelle n'apprend
 * rien : la cave a « Château Simon », la photo lit « Château Simone » (un autre vin, réel), corrigé en « Simon » ;
 * l'utilisateur enregistre sans l'avoir vu → retenir « Simone → Simon » corrigerait ce vin à tort pour toujours.
 * @param {object} mem mémoire actuelle (non modifiée)
 * @param {{ heard: Record<string, string>, chosen: string[], wrote?: Record<string, string> }} snap état du
 *   formulaire pris avant l'enregistrement ; sans `wrote` pour un champ, l'app est censée y avoir écrit `heard`
 * @param {object} rec fiche enregistrée
 * @param {(champ: string, valeur: string) => boolean} inDict la valeur comprise est-elle dans le dictionnaire ?
 * @param {number} now
 * @returns {{ v: 1, items: object[] }}
 */
export function saveLessons(mem, { heard = {}, chosen = [], wrote = {} } = {}, rec = {}, inDict = () => false, now = Date.now()) {
  let next = readMemory(mem);
  for (const f of CORR_FIELDS) {
    const saved = String(rec?.[f] ?? '').trim();
    const said = typeof heard[f] === 'string' ? heard[f] : '';
    const put = typeof wrote?.[f] === 'string' ? wrote[f] : said;
    const choisi = chosen.includes(f);
    // Le cépage est corrigé cépage par cépage (`correctField`) : on apprend donc aussi cépage par cépage, en les
    // appariant par rang ; si le nombre diffère, on ne sait pas qui correspond à qui et on n'apprend rien.
    // Chaque paire porte aussi ce que l'app avait écrit à ce rang (pour savoir si l'utilisateur l'a retapé).
    const pairs = f !== 'cepage' ? [[said, saved, put]] : (() => {
      const h = splitCepages(said), r = splitCepages(saved), w = splitCepages(put);
      return h.length && h.length === r.length ? h.map((p, i) => [p, r[i], w.length === r.length ? w[i] : null]) : r.map((p) => ['', p, null]);
    })();
    for (const [e, r, w] of pairs) {
      const untouched = !choisi && w != null && normKey(w) === normKey(r);
      if (e && !untouched) next = learn(next, { champ: f, entendu: e, enregistre: r, choisi, dansDico: !!inDict(f, e) }, now);
      else if (r) next = forget(next, f, r);   // enregistrer X dit que X est juste
    }
    if (f === 'cepage' && saved) next = forget(next, f, saved);   // une ancienne entrée « champ entier » éventuelle
  }
  return next;
}

/**
 * Message d'état après un remplissage : « corrigés » seulement si au moins un nom a vraiment été corrigé ; s'il n'y a
 * que des doutes, rien n'a changé et on invite à regarder les propositions.
 * @param {'voix'|'photo'} kind
 * @param {Record<string, { etat: string }>} notes rapprochements des champs écrits
 * @returns {string}
 */
export function fillMessage(kind, notes) {
  const head = kind === 'photo' ? 'Étiquette lue' : 'Fiche remplie';
  const etats = Object.values(notes || {}).map((m) => m?.etat);
  if (etats.includes('sure')) return `${head} : des noms ont été corrigés. Vérifiez avant d'enregistrer.`;
  if (etats.includes('doute')) return `${head} : certains noms sont à vérifier (propositions sous le champ). Vérifiez avant d'enregistrer.`;
  return `${head} : vérifiez les champs avant d'enregistrer.`;
}

/**
 * Zone affichée sous un champ corrigé ou douteux (vide pour `aucune`). Tous les textes passent par `esc` :
 * ils viennent de Gemini, de la cave ou de la mémoire. Boutons `type="button"` : ils sont dans le formulaire,
 * et ne doivent jamais l'envoyer. État `choisi` : une proposition a été prise, la zone se replie.
 * @param {string} champ
 * @param {{ entendu: string, etat: string, propositions: string[] }} note
 * @param {string} [titre] nom du champ, quand la zone n'est pas juste sous lui (deux champs côte à côte)
 * @returns {string}
 */
export function corrHtml(champ, note, titre = '') {
  if (!note || !['sure', 'doute', 'choisi'].includes(note.etat)) return '';
  const c = esc(champ), heard = esc(note.entendu);
  const pre = titre ? `${esc(titre)} : ` : '';
  const btn = (attrs, text) => `<button type="button" class="btn" ${attrs}>${text}</button>`;
  const picks = note.etat === 'choisi' ? '' : (note.propositions || [])
    .map((p, i) => btn(`data-act="corr-pick" data-for="${c}" data-i="${i}"`, esc(p))).join('');
  const doute = note.etat === 'doute';
  const text = doute ? 'Vouliez-vous dire ?' : `Corrigé (j'avais compris « ${note.entendu} »)`;
  const keep = btn(`data-act="corr-keep" data-for="${c}"`, doute ? `Non, garder « ${heard} »` : `Remettre « ${heard} »`);
  return `<p>${pre}${esc(text)}</p><div class="btns">${picks}${keep}</div>`;
}
