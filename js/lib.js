export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const LEGACY_RACKS = ['G', 'IG', 'ID', 'D'];
const RACK_KEY_RE = /^[A-Z][A-Z0-9]{0,5}$/;
const RACK_NAMES = { G: 'Mur gauche', IG: 'Îlot, côté gauche', ID: 'Îlot, côté droit', D: 'Mur droit' };

export const slotId = (k, c, r) => `${k}:${c}:${r}`;
export const parseId = (id) => { const [k, c, r, u] = id.split(':'); return { k, c: +c, r: +r, u: u ?? null }; };
export const isValidId = (id) => typeof id === 'string' && /^[A-Z][A-Z0-9]{0,5}:\d+:\d+(:[a-z0-9]+)?$/.test(id);
export const caseIdOf = (id) => id.split(':').slice(0, 3).join(':');
export const newBottleId = (caseId, rand = Math.random) =>
  `${caseId}:${Date.now().toString(36)}${Math.floor(rand() * 36 ** 4).toString(36).padStart(4, '0')}`;

export const STYLES = {
  cases: { nom: 'Cases maçonnées', aide: 'Grandes cases où les bouteilles sont empilées.', w: 0.6, h: 0.38, defaut: 12, lieu: 'case' },
  metal: { nom: 'Casier métallique', aide: 'Une bouteille par place, côte à côte.', w: 0.09, h: 0.11, defaut: 1, lieu: 'place', unique: true },
  alveoles: { nom: 'Alvéoles', aide: 'Une bouteille par trou (terre cuite, bois).', w: 0.2, h: 0.2, defaut: 1, lieu: 'emplacement' },
  caisses: { nom: 'Caisses', aide: 'Caisses en bois empilées, plusieurs bouteilles par caisse.', w: 0.5, h: 0.34, defaut: 6, lieu: 'caisse' },
};
export const DEFAULT_STYLE = 'alveoles';
const MAX_LENGTH = 8;
const MAX_HEIGHT = 2.4;

export function rackLimits(style) {
  const st = STYLES[style] || STYLES[DEFAULT_STYLE];
  return { cols: Math.floor(MAX_LENGTH / st.w + 1e-9), rows: Math.floor(MAX_HEIGHT / st.h + 1e-9) };
}

export const CONFIG_REV = 4;
const CONFIG_KEYS = ['cave-config-v5', 'cave-config-v4', 'cave-config-v3', 'cave-config-v2'];
export const RACK_DEPTH = 0.4;
export const BASE = 0.12;
const CAVE_LIMITS = { largeur: [1.5, 10], longueur: [1.5, 30], hauteur: [1.6, 6] };
export const MAX_RACKS = 12;
const LEGACY_PLACE = { G: [-2.2, '+x', false], IG: [-0.5, '-x', true], ID: [0.5, '+x', false], D: [2.2, '-x', true] };
const DIRS = ['+x', '-x', '+z', '-z'];
const cm = (v) => Math.round(v * 100) / 100 || 0;
const ceilCm = (v) => Math.ceil(v * 100 - 1e-6) / 100;
export const DEFAULT_CONFIG = {
  nom: 'La Cave de Verdelot',
  rev: CONFIG_REV,
  entree: 'avant',
  prochain: 5,
  cave: { largeur: 5.2, longueur: 6.6, hauteur: 3.34 },
  racks: {
    G: { style: 'cases', cols: 6, rows: 5, px: -2.2, pz: 0, dir: '+x', flip: false },
    IG: { style: 'cases', cols: 6, rows: 5, px: -0.5, pz: 0, dir: '-x', flip: true },
    ID: { style: 'metal', cols: 36, rows: 15, px: 0.5, pz: 0, dir: '+x', flip: false },
    D: { style: 'metal', cols: 36, rows: 15, px: 2.2, pz: 0, dir: '-x', flip: true },
  },
};

const RACK_Z_MAX = 4;
export const ILOT_X_MAX = 1.1;
const RACK_X_MAX = 2.2;
const offset = (v, max) => { const n = Number(v); return Number.isFinite(n) ? cm(clamp(n, -max, max)) : 0; };

function rackBase(r, def, beforeRev2) {
  const style = STYLES[r.style] ? r.style : DEFAULT_STYLE, lim = rackLimits(style);
  let rows = parseInt(r.rows) || def.rows;

  if (beforeRev2 && style === 'metal' && parseInt(r.cols) === 36 && rows === 12) rows = 15;
  const out = { style, cols: clamp(parseInt(r.cols) || def.cols, 1, lim.cols), rows: clamp(rows, 1, lim.rows) };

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

function legacyRacks(c) {
  const src = {}, out = {};
  if (c.racks && typeof c.racks === 'object') Object.assign(src, c.racks);
  else if (c.cols) for (const k of LEGACY_RACKS) src[k] = { cols: c.cols, rows: k === 'IG' || k === 'ID' ? c.rowsIlot : c.rowsMur };
  const beforeRev2 = !(Number(c.rev) >= 2);
  for (const k of LEGACY_RACKS) {
    const r = src[k] || DEFAULT_CONFIG.racks[k], island = k === 'IG' || k === 'ID', [base, dir, flip] = LEGACY_PLACE[k];
    let x = r.x !== undefined ? offset(r.x, RACK_X_MAX) : island ? offset(c.ilotX, ILOT_X_MAX) : 0;
    if ((k === 'G' && x < 0) || (k === 'D' && x > 0)) x = 0;
    out[k] = { ...rackBase(r, DEFAULT_CONFIG.racks[k], beforeRev2), px: cm(base + x), pz: offset(r.z, RACK_Z_MAX), dir, flip };
  }
  return out;
}

function legacyCave(racks) {
  const a = 2.6, cfg = { cave: { largeur: 2 * a }, racks }, list = LEGACY_RACKS.map((k) => ({ W: rackGrid(racks[k]).W, z: racks[k].pz, island: k === 'IG' || k === 'ID' }));
  let s = MIN_WALL;
  for (const r of Object.values(racks)) for (const { x, t } of vaultPoints(cfg, r)) s = Math.max(s, t - a * spread(x, a));
  return { largeur: 2 * a, longueur: ceilCm(caveLength(list)), hauteur: ceilCm(a + s) };
}

function caveDims(c, def) {
  const out = {};
  for (const [k, [a, b]] of Object.entries(CAVE_LIMITS)) { const n = Number(c?.[k]); out[k] = Number.isFinite(n) ? cm(clamp(n, a, b)) : def[k]; }
  return out;
}

export function normalizeConfig(c) {
  const out = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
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

    const [bx, bd, bf] = LEGACY_PLACE[k] || [0, '+x', false], num = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);
    const rack = { ...rackBase(r, DEFAULT_CONFIG.racks[k] || { cols: 1, rows: 1 }, false),
      px: cm(clamp(num(r.px, bx), -hx, hx)), pz: cm(clamp(num(r.pz, 0), -hz, hz)),
      dir: DIRS.includes(r.dir) ? r.dir : bd, flip: typeof r.flip === 'boolean' ? r.flip : bf };
    const nom = String(r.nom ?? '').trim().slice(0, 30); if (nom) rack.nom = nom;
    racks[k] = rack;
  }

  if (Object.keys(racks).length) out.racks = racks;
  return out;
}

export function readStoredConfig(getItem) {
  try { for (const key of CONFIG_KEYS) { const raw = getItem(key); if (raw) return { raw, key }; } } catch { }
  return { raw: null, key: null };
}

export function newRackKey(config, ids) {
  let n = Math.max(5, parseInt(config.prochain) || 0);
  const bump = (k) => { const m = /^C(\d+)$/.exec(k); if (m) n = Math.max(n, Number(m[1]) + 1); };
  Object.keys(config.racks || {}).forEach(bump);
  for (const id of ids) bump(String(id).split(':')[0]);
  return `C${n}`;
}

export function parseMeters(s) {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*m?\s*$/i.exec(String(s ?? ''));
  return m ? Number(m[1].replace(',', '.')) : null;
}

export const needsLegacyConfig = (hasStoredConfig, recordCount) => !hasStoredConfig && recordCount > 0;

export const realRecordCount = (list) => list.filter((b) => !b.demo && !b.vide).length;

export function shouldResetDemoToVerdelot(storedConfig, list) {
  if (!list.length || realRecordCount(list) > 0) return false;
  if (!storedConfig) return true;
  return JSON.stringify(normalizeConfig(storedConfig).racks) === JSON.stringify(LEGACY_CONFIG.racks);
}

export function cellLayout(style) {
  const st = STYLES[style] || STYLES[DEFAULT_STYLE];
  if (style === 'metal') return { s: Math.min(st.w, st.h) / 0.165, pts: [[0, 0, 0]] };
  if (!STYLES[style] || style === 'alveoles') return { s: 1, pts: [[0, 0, 0], [0.034, 0.038, -0.02], [-0.034, 0.038, -0.04]] };
  const rows = style === 'cases' ? [5, 4, 5] : [3, 3];
  const dx = st.w / Math.max(...rows), dy = (st.h * 0.88) / rows.length, pts = [];
  rows.forEach((n, r) => { for (let i = 0; i < n; i++) pts.push([(i - (n - 1) / 2) * dx, -st.h / 2 + st.h * 0.1 + (r + 0.5) * dy, 0]); });
  return { s: Math.min(1, Math.min(dx, dy) / 0.155), pts };
}

export function rackSize(style, cols, rows) {
  const st = STYLES[style] || STYLES[DEFAULT_STYLE];
  return { length: (parseInt(cols) || 0) * st.w, height: (parseInt(rows) || 0) * st.h };
}
export const meters = (m) => `${(Math.round(m * 10) / 10).toLocaleString('fr-FR')} m`;

export const rackSizes = (c) => c.racks;

export function recordsIn(list, key, { col = null, row = null } = {}) {
  return list.filter((b) => {
    if (!isValidId(b.id)) return false;
    const p = parseId(b.id);
    return p.k === key && (col === null || p.c === col) && (row === null || p.r === row);
  });
}

export const qty = (b) => clamp(parseInt(b?.quantite) || 1, 1, 99);

export const totalBottles = (list) => list.reduce((s, b) => s + qty(b), 0);
export function caveSummary(bottles, free) {
  const s = (n) => (n > 1 ? 's' : '');
  return `${bottles} bouteille${s(bottles)} · ${free} place${s(free)} libre${s(free)}`;
}

export function suggestions(list, field) {
  return rankByFrequency(list.map((b) => b[field]));
}

function rankByFrequency(values) {
  const count = new Map();
  for (const value of values) {
    const text = String(value ?? '').trim();
    if (!text) continue;
    const key = norm(text), cur = count.get(key);
    if (cur) cur.n++; else count.set(key, { text, n: 1 });
  }
  return [...count.values()].sort((a, b) => b.n - a.n || a.text.localeCompare(b.text, 'fr')).map((x) => x.text);
}

export function drinkSoon(list, year) {
  const y = (b) => parseInt(String(b.apogee ?? '').match(/\b(19|20)\d{2}\b/)?.[0]);
  return list.filter((b) => y(b) <= year + 1).sort((a, b) => y(a) - y(b) || norm(a.nom).localeCompare(norm(b.nom)));
}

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

export function inheritableFields(known, millesime = '') {
  const out = {};
  if (!known) return out;
  for (const k of ['appellation', 'region', 'cepage', 'couleur']) if (known[k]) out[k] = known[k];
  const year = String(millesime ?? '').trim();
  if (year && String(known.millesime ?? '').trim() === year) for (const k of ['apogee', 'prix']) if (known[k]) out[k] = known[k];
  return out;
}

export function isNewerVersion(a, b) {
  const p = (v) => (/^\d+\.\d+\.\d+$/.test(String(v ?? '')) ? String(v).split('.').map(Number) : null);
  const x = p(a), y = p(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

const byPile = (a, b) => (a.pile ?? 0) - (b.pile ?? 0) || (a.ajout ?? 0) - (b.ajout ?? 0) || String(a.id).localeCompare(String(b.id));

export function pileOf(list, caseId) {
  return list.filter((b) => b && !b.vide && parseId(b.id).u && caseIdOf(b.id) === caseId).sort(byPile);
}

export function pushToPile(list, caseId, n, capacity) {
  const count = pileOf(list, caseId).length;
  if (count + n > capacity) throw new RangeError('place', { cause: Math.max(0, capacity - count) });
  return Array.from({ length: n }, (_, i) => count + i);
}

export function removeFromPile(list, id) {
  const gone = list.find((b) => b.id === id); if (!gone) return { put: [], remove: [] };
  if (!parseId(id).u) return { put: [], remove: [id] };
  const pile = pileOf(list, caseIdOf(id)), at = pile.findIndex((b) => b.id === id);
  return { put: pile.slice(at + 1).map((b, i) => ({ ...b, pile: at + i })), remove: [id] };
}

export function undoRemoval(list, removed) {
  const out = [], ids = new Set(removed.map((b) => b.id));
  for (const caseId of new Set(removed.map((b) => caseIdOf(b.id)))) {
    const pile = pileOf(list, caseId).filter((b) => !ids.has(b.id));
    for (const b of removed.filter((x) => caseIdOf(x.id) === caseId).reverse()) pile.splice(clamp(Number(b.pile) || 0, 0, pile.length), 0, b);
    pile.forEach((b, i) => { if (b.pile !== i || ids.has(b.id)) out.push({ ...b, pile: i }); });
  }
  return out;
}

export function normalizePile(list, caseId) {
  return pileOf(list, caseId).map((b, i) => (b.pile === i ? null : { ...b, pile: i })).filter(Boolean);
}

export function placeLost(list, lost, capacity, rand = Math.random) {
  const pile = pileOf(list, lost.id), q = qty(lost), n = Math.min(q, Math.max(0, capacity - pile.length));
  if (!n) return { put: [], remove: [] };
  const { quantite, aRanger, vide, demo, pile: _p, ...wine } = lost, base = newBottleId(lost.id, rand), now = Date.now();
  const put = Array.from({ length: n }, (_, i) => ({ ...wine, id: base + i.toString(36), pile: pile.length + i, ajout: now }));
  return n < q ? { put: [...put, { ...lost, quantite: q - n }], remove: [] } : { put, remove: [lost.id] };
}

function sameBottle(a, b) {
  if (!a || !b) return false;
  const norm = ({ pile, ...rest }) => JSON.stringify(Object.keys(rest).sort().map((k) => [k, rest[k]]));
  return norm(a) === norm(b);
}

export function undoPlaceLost(list, lost, written) {
  const byId = new Map(list.map((b) => [b.id, b]));
  const added = written.put.filter((b) => b.id !== lost.id), rest = written.put.find((b) => b.id === lost.id);
  if (!added.every((b) => sameBottle(byId.get(b.id), b))) return null;
  if (rest ? !sameBottle(byId.get(lost.id), rest) : byId.has(lost.id)) return null;
  const gone = new Set(added.map((b) => b.id)), left = list.filter((b) => !gone.has(b.id));
  return { put: [lost, ...normalizePile(left, lost.id)], remove: [...gone] };
}

export function moveCase(list, from, to, how, { capFrom, capTo }, rand = Math.random) {
  const src = pileOf(list, from), dst = pileOf(list, to);
  const taken = new Set(list.map((b) => b.id));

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

    put = moveTo(src, to, dst.length ? Math.max(...dst.map((b) => Number(b.pile) || 0)) + 1 : 0);
  }
  const remove = (how === 'swap' ? [...src, ...dst] : src).map((b) => b.id);
  const after = [...(how === 'swap' ? [] : dst), ...put];
  return { put, remove, before: [...src, ...dst], after };
}

export function undoMoveCase(list, op) {
  const cases = new Set([...op.before, ...op.after].map((b) => caseIdOf(b.id)));
  const now = list.filter((b) => b && !b.vide && parseId(b.id).u && cases.has(caseIdOf(b.id)));
  if (now.length !== op.after.length) return null;
  const byId = new Map(now.map((b) => [b.id, b]));
  if (!op.after.every((b) => { const x = byId.get(b.id); return x && x.pile === b.pile && sameBottle(x, b); })) return null;
  return { put: op.before, remove: op.put.map((b) => b.id) };
}

export function migrateCaseRecords(list, isCasesRack, capacityOf, rand = Math.random) {
  const put = [], remove = [], work = [...list];
  for (const old of list) {
    if (!old || old.vide || parseId(old.id).u || !isCasesRack(parseId(old.id).k)) continue;
    const caseId = old.id, cap = capacityOf(caseId);
    if (!cap) continue;
    const q = qty(old), free = Math.max(0, cap - pileOf(work, caseId).length), n = Math.min(q, free);
    if (!n && old.aRanger) continue;
    const { quantite, aRanger, ...wine } = old;
    for (let i = 0; i < n; i++) {
      const b = { ...wine, id: newBottleId(caseId, rand) + i.toString(36), pile: pileOf(work, caseId).length };
      put.push(b); work.push(b);
    }
    if (n === q) remove.push(old.id); else put.push({ ...old, quantite: q - n, aRanger: true });
  }
  return { put, remove };
}

export const BOTTLE_D = 0.08;
export const CASE_MIN = 0.10;
export const CASE_MAX = 1.5;
const EDGE = 0.01, EPS = 1e-9;

export function casePlaces(w, h) {
  const D = BOTTLE_D, n = Math.floor((w - 2 * EDGE) / D + EPS), pitch = D * Math.sin(Math.PI / 3), out = [];
  if (n < 1) return out;
  for (let i = 0; ; i++) {
    const y = -h / 2 + EDGE + D / 2 + i * pitch, count = i % 2 ? n - 1 : n;
    if (y + D / 2 > h / 2 - EDGE + EPS || count < 1) break;
    const x0 = w / 2 - EDGE - D / 2 - (i % 2 ? D / 2 : 0);
    for (let j = 0; j < count; j++) out.push([x0 - j * D, y]);
  }
  return out;
}

export function rackGrid(rackCfg) {
  const st = STYLES[rackCfg.style] || STYLES[DEFAULT_STYLE];
  const colW = Array.from({ length: rackCfg.cols }, (_, i) => rackCfg.colW?.[i] ?? st.w);
  const rowH = Array.from({ length: rackCfg.rows }, (_, i) => rackCfg.rowH?.[i] ?? st.h);
  const cum = (a) => a.reduce((acc, v, i) => (acc.push(i ? acc[i - 1] + a[i - 1] : 0), acc), []);
  const colX = cum(colW), rowY = cum(rowH);
  const n = colW.length - 1, m = rowH.length - 1;
  return { colW, rowH, colX, rowY, W: colX[n] + colW[n], H: rowY[m] + rowH[m] };
}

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

export const DAY_MS = 24 * 3600 * 1000;

export function needsSnapshot(lastVersion, currentVersion, realCount) {
  return realCount > 0 && lastVersion !== currentVersion;
}

export function copiesToDrop(ids, keep) {
  return [...ids].sort((a, b) => b - a).slice(Math.max(0, keep));
}

export function backupReminderDue({ now, lastBackup, lastReminder, realCount }) {
  if (!(realCount > 0)) return false;
  const since = (t) => (Number.isFinite(Number(t)) && t !== null && t !== '' ? now - Number(t) : Infinity);
  return since(lastBackup) >= 30 * DAY_MS && since(lastReminder) >= 7 * DAY_MS;
}

export function announcementDue({ welcomed, seen, hasCatalogue, loaded }) {
  return !!welcomed && !seen && !hasCatalogue && !!loaded;
}

export function lastLaunchedVersion(stored, summaries) {
  if (stored) return stored;
  const last = [...summaries].filter((c) => c.raison === 'version' && c.vers).sort((a, b) => b.id - a.id)[0];
  return last ? last.vers : null;
}

export function isDevMode(hostname, search) {
  const h = String(hostname).toLowerCase();
  if (['localhost', '127.0.0.1', '[::1]', '::1'].includes(h) || h.endsWith('.localhost')) return true;
  return new URLSearchParams(search).has('debug');
}

export function mergeVoice(out, { hand, auto, fields }) {
  const set = {}, filled = [];
  for (const f of fields) {
    if (hand.includes(f)) continue;
    const v = f === 'quantite' ? (out.quantite == null ? '' : String(out.quantite))
      : f.startsWith('champ_') ? String(out.champs?.[f.slice(6)] ?? '') : String(out[f] ?? '');
    if (v !== '') { set[f] = v; filled.push(f); } else if (auto.includes(f) && f !== 'couleur') set[f] = '';
  }
  return { set, auto: filled };
}

export function lastAtMost(edges, v) {
  let i = 0;
  while (i + 1 < edges.length && edges[i + 1] <= v) i++;
  return i;
}

export function caveLength(racks) {
  let half = 0;
  for (const r of racks) half = Math.max(half, Math.abs(r.z) + (r.island ? (r.W + 0.2) / 2 + 1.4 : r.W / 2 + 0.6));
  return 2 * half;
}

const MIRROR = { G: 'D', D: 'G', IG: 'ID', ID: 'IG' };
const mirrorRack = (k, entree) => (entree === 'fond' ? MIRROR[k] || k : k);
export function rackLabel(config, k) {
  const nom = config.racks?.[k]?.nom;

  return nom || RACK_NAMES[mirrorRack(k, config.entree)] || (/^C(\d+)$/.test(k) ? `Casier ${k.slice(1)}` : k);
}
export const rackYaw = (dir) => ({ '+x': Math.PI / 2, '-x': -Math.PI / 2, '+z': 0, '-z': Math.PI }[dir] ?? Math.PI / 2);
export const colCenterX = (grid, flip, c) => (flip ? grid.W / 2 - grid.colX[c] - grid.colW[c] / 2 : -grid.W / 2 + grid.colX[c] + grid.colW[c] / 2);
export function columnAt(grid, flip, x) {
  return clamp(lastAtMost(grid.colX, flip ? grid.W / 2 - x : x + grid.W / 2), 0, grid.colW.length - 1);
}
export const normalOf = (dir) => ({ '+x': { x: 1, z: 0 }, '-x': { x: -1, z: 0 }, '+z': { x: 0, z: 1 }, '-z': { x: 0, z: -1 } }[dir] || { x: 1, z: 0 });
function rackCenter(r) { const n = normalOf(r.dir); return { x: r.px - n.x * RACK_DEPTH / 2, z: r.pz - n.z * RACK_DEPTH / 2 }; }
export function racksFromEntrance(config) {
  const s = config.entree === 'fond' ? -1 : 1, key = (k) => { const c = rackCenter(config.racks[k]); return [c.x * s, -c.z * s]; };
  return Object.keys(config.racks).sort((a, b) => { const [ax, az] = key(a), [bx, bz] = key(b); return ax - bx || az - bz; });
}
const colAxis = (r) => { const n = normalOf(r.dir); return r.flip ? { x: -n.z, z: n.x } : { x: n.z, z: -n.x }; };
const along = (r) => normalOf(r.dir).z === 0;
export function colNumber(rack, c, entree) {
  const e = entree === 'fond' ? -1 : 1, up = along(rack) ? colAxis(rack).z === -e : !rack.flip;
  return up ? c + 1 : rack.cols - c;
}
export function colIndex(rack, n, entree) {
  const e = entree === 'fond' ? -1 : 1, up = along(rack) ? colAxis(rack).z === -e : !rack.flip;
  return up ? n - 1 : rack.cols - n;
}
export const colOrigin = (rack) => (along(rack) ? 'entree' : 'gauche');

const PASSAGE = 0.6;
const VAULT_GAP = 0.1, MIN_WALL = 0.3, MIN_RISE = 0.3, DOOR_W = 1, DOOR_D = 0.6, EPSG = 1e-6, WALL_TOUCH = 0.01;
const r6 = (v) => Math.round(v * 1e6) / 1e6 || 0;

export function footprint(r) {
  const n = normalOf(r.dir), W = rackGrid(r).W, c = rackCenter(r);
  const hx = n.x ? RACK_DEPTH / 2 : W / 2, hz = n.x ? W / 2 : RACK_DEPTH / 2;
  return { x0: r6(c.x - hx), x1: r6(c.x + hx), z0: r6(c.z - hz), z1: r6(c.z + hz) };
}
export function passageZone(r) {
  const n = normalOf(r.dir), f = footprint(r);
  if (n.x > 0) return { ...f, x0: r6(r.px), x1: r6(r.px + PASSAGE) };
  if (n.x < 0) return { ...f, x0: r6(r.px - PASSAGE), x1: r6(r.px) };
  if (n.z > 0) return { ...f, z0: r6(r.pz), z1: r6(r.pz + PASSAGE) };
  return { ...f, z0: r6(r.pz - PASSAGE), z1: r6(r.pz) };
}
const overlap = (a, b) => ({ x: Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), z: Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) });
const outside = (r, hx, hz) => Math.max(0, -hx - r.x0, r.x1 - hx, -hz - r.z0, r.z1 - hz);
const along_ = (r) => normalOf(r.dir).z === 0;

function vaultPoints(config, r) {
  const a = config.cave.largeur / 2, f = footprint(r), t = BASE + rackGrid(r).H + VAULT_GAP;
  return [f.x0, f.x1].filter((x) => !along_(r) || Math.abs(x) < a - WALL_TOUCH).map((x) => ({ x: Math.min(Math.abs(x), a), t }));
}
const spread = (x, a) => Math.sqrt(Math.max(0, 1 - (x / a) ** 2));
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

export function stepProblem(before, after) {
  const id = (p) => `${p.kind}:${p.keys.join('+')}`, prev = new Map(layoutProblems(before).map((p) => [id(p), p.amount]));
  return layoutProblems(after).find((p) => !prev.has(id(p)) || p.amount > prev.get(id(p)) + EPSG) || null;
}

export function problemText(p, config) {
  const [a, b] = p.keys.map((k) => `« ${rackLabel(config, k)} »`);
  return { dehors: `Le casier ${a} sortirait de la cave`, chevauchement: `${a} et ${b} se chevaucheraient`,
    passage: `Il faut garder 60 cm de passage devant ${a}`, porte: `${a} boucherait l'entrée`, voute: `${a} toucherait la voûte` }[p.kind] || 'C\'est la limite';
}

const copyConfig = (c) => JSON.parse(JSON.stringify(c));
const STEP = 0.1;

export function moveRacks(config, keys, axis, dir) {
  const out = copyConfig(config), step = dir * (config.entree === 'fond' ? -1 : 1) * STEP;
  for (const k of keys) { const r = out.racks[k]; if (!r) continue; if (axis === 'z') r.pz = cm(r.pz + step); else r.px = cm(r.px + step); }
  return out;
}

const TURN = { '+x': '+z', '+z': '-x', '-x': '-z', '-z': '+x' };
export function rotateRacks(config, keys) {
  const out = copyConfig(config), ks = keys.filter((k) => out.racks[k]); if (!ks.length) return out;
  const fps = ks.map((k) => footprint(out.racks[k]));
  const px0 = (Math.min(...fps.map((f) => f.x0)) + Math.max(...fps.map((f) => f.x1))) / 2;
  const pz0 = (Math.min(...fps.map((f) => f.z0)) + Math.max(...fps.map((f) => f.z1))) / 2;
  for (const k of ks) {
    const r = out.racks[k], c = rackCenter(r), dir = TURN[r.dir] || '+z', n = normalOf(dir);
    const cx = px0 - (c.z - pz0), cz = pz0 + (c.x - px0);
    Object.assign(r, { dir, px: cm(cx + n.x * RACK_DEPTH / 2), pz: cm(cz + n.z * RACK_DEPTH / 2) });
  }
  return out;
}

export function removeRackPlan(config, list, k) {
  if (!config.racks?.[k]) return { ok: false, why: 'inconnu', bottles: [] };
  const bottles = recordsIn(list.filter((b) => !b.vide), k);
  if (bottles.length) return { ok: false, why: 'bouteilles', bottles };
  if (Object.keys(config.racks).length <= 1) return { ok: false, why: 'dernier', bottles: [] };
  const next = copyConfig(config); delete next.racks[k];
  return { ok: true, next };
}

export function keepInside(config, keys) {
  const out = copyConfig(config), ks = keys.filter((k) => out.racks[k]); if (!ks.length) return out;
  const fps = ks.map((k) => footprint(out.racks[k])), hx = config.cave.largeur / 2, hz = config.cave.longueur / 2;
  const slide = (lo, hi, h) => (hi - lo > 2 * h + EPSG ? 0 : lo < -h ? -h - lo : hi > h ? h - hi : 0);
  const dx = slide(Math.min(...fps.map((f) => f.x0)), Math.max(...fps.map((f) => f.x1)), hx);
  const dz = slide(Math.min(...fps.map((f) => f.z0)), Math.max(...fps.map((f) => f.z1)), hz);
  for (const k of ks) { out.racks[k].px = cm(out.racks[k].px + dx); out.racks[k].pz = cm(out.racks[k].pz + dz); }
  return out;
}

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

export function findFreeSpot(config, rack, key) {
  const W = rackGrid(rack).W, hx = config.cave.largeur / 2, hz = config.cave.longueur / 2, e = config.entree === 'fond' ? -1 : 1;
  const ok = (px, pz, dir) => !stepProblem(config, { ...config, racks: { ...config.racks, [key]: { ...rack, px: cm(px), pz: cm(pz), dir } } });
  const range = (half, len) => { const out = []; for (let v = half - len / 2; v >= -half + len / 2 - EPSG; v -= STEP) out.push(v); return out; };

  for (const side of [-1, 1]) {
    const x = side * e * (hx - RACK_DEPTH), dir = side * e < 0 ? '+x' : '-x';
    for (const t of range(hz, W)) if (ok(x, e * t, dir)) return { px: cm(x), pz: cm(e * t), dir };
  }

  const zf = -e * (hz - RACK_DEPTH), df = e > 0 ? '+z' : '-z';
  for (const t of range(hx, W)) if (ok(-e * t, zf, df)) return { px: cm(-e * t), pz: cm(zf), dir: df };

  for (const dir of DIRS) {
    const n = normalOf(dir), lx = n.x ? RACK_DEPTH : W, lz = n.x ? W : RACK_DEPTH;
    for (const cz of range(hz, lz)) for (const cx of range(hx, lx)) {
      const px = cx + n.x * RACK_DEPTH / 2, pz = e * cz + n.z * RACK_DEPTH / 2;
      if (ok(px, pz, dir)) return { px: cm(px), pz: cm(pz), dir };
    }
  }
  return null;
}

export const LEGACY_CONFIG = normalizeConfig({
  nom: DEFAULT_CONFIG.nom,
  rev: 3,
  entree: 'avant',
  racks: {
    G: { style: 'alveoles', cols: 12, rows: 5 }, IG: { style: 'alveoles', cols: 12, rows: 6 },
    ID: { style: 'alveoles', cols: 12, rows: 6 }, D: { style: 'alveoles', cols: 12, rows: 5 },
  },
});

export const GENERIC_HEADS = ['chateau', 'domaine', 'clos', 'mas', 'maison', 'champagne', 'vignobles', 'cave', 'cellier'];

export function normKey(s) {
  return norm(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
    .map((w) => (w === 'st' ? 'saint' : w === 'ste' ? 'sainte' : w)).join(' ').trim();
}

export function soundKey(s) {
  let k = normKey(s).replace(/ /g, '');
  k = k.replace(/eau|au/g, 'o')
    .replace(/ph/g, 'f')
    .replace(/qu|q/g, 'k')
    .replace(/ch/g, 'S')
    .replace(/c(?=[aouàâ]|[^aeiouy]|$)/g, 'k')
    .replace(/c/g, 's')
    .replace(/y/g, 'i')
    .replace(/h/g, '')
    .replace(/(ez|er|et)$/, 'e')
    .replace(/(.)\1+/g, '$1')
    .replace(/[tsxdp]+$/, '');
  return k;
}

export function editDistance(a, b, limit = Infinity) {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > limit) return limit + 1;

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

    if (rowMin > limit && prevMin > limit) return limit + 1;
    prevMin = rowMin;
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return prev[n] > limit ? limit + 1 : prev[n];
}

export function displayCase(s) {
  const small = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'en', 'sur', 'sous', 'aux', 'au', 'a', 'd', 'l']);
  const cap = (w) => w.replace(/(^|-)(\p{L})/gu, (_, p, c) => p + c.toUpperCase());
  return String(s ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean).map((w, i) => {
    if (i > 0 && small.has(w)) return w;
    const m = w.match(/^([ld]['’])(.+)$/);
    if (m) return (i === 0 ? cap(m[1]) : m[1]) + cap(m[2]);
    return cap(w);
  }).join(' ');
}

export const MATCH_MAX = 3;

function splitHead(key) {
  const i = key.indexOf(' ');
  if (i > 0 && GENERIC_HEADS.includes(key.slice(0, i))) return { head: key.slice(0, i), core: key.slice(i + 1) };
  return { head: '', core: key };
}

const maxDist = (L) => (L <= 4 ? 0 : L <= 7 ? 1 : L <= 12 ? 2 : 3);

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

function dictDisplay(v) {
  return v === v.toUpperCase() || v === v.toLowerCase() ? displayCase(v) : v;
}

export function matchValue(heard, src = {}) {
  const entendu = String(heard ?? '');
  const none = (valeur = entendu) => ({ entendu, valeur, etat: 'aucune', propositions: [], source: null });
  const key = normKey(entendu);
  if (!entendu.trim() || !key) return none();

  const remembered = src.memory?.get(key);
  if (remembered) return { entendu, valeur: remembered, etat: 'sure', propositions: [], source: 'memoire' };

  const inCave = src.cave?.byKey.get(key);
  if (inCave) return none(inCave.value);
  if (src.dict?.byKey.has(key)) return none();

  const { head, core } = splitHead(key);
  const max = maxDist(core.replace(/ /g, '').length);
  const sound = soundKey(core);

  const found = new Map();
  const collect = (index, source) => {
    if (!index) return;
    const consider = (e, score) => {

      if (found.has(e.key) || score > max + 1) return;

      found.set(e.key, { e, source, score, mixed: !!(head && e.head && head !== e.head) });
    };

    if (sound) for (const e of index.bySound.get(sound) || []) consider(e, max === 0 ? editDistance(core, e.core, 1) : 0);

    for (let len = core.length - max - 1; len <= core.length + max + 1; len++) {
      for (const e of index.byLen.get(len) || []) if (!found.has(e.key)) consider(e, editDistance(core, e.core, max + 1));
    }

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

  const winner = (list) => {
    const [best, next] = list;
    if (!best) return null;
    const closeEnough = best.score <= max && (best.source !== 'dico' || best.score <= 1);
    return closeEnough && !best.mixed && !best.prefix && (!next || next.score >= best.score + 2)
      && !list.some((c) => c !== best && c.prefix) ? best : null;
  };

  const caveWin = winner(ranked.filter((c) => c.source === 'cave' && !c.mixed));
  const win = (caveWin && !ranked.some((c) => c !== caveWin && c.prefix) ? caveWin : null) || winner(ranked);
  if (win) {
    return { entendu, valeur: shown(win), etat: 'sure', propositions: ranked.filter((c) => c !== win).slice(0, MATCH_MAX).map(shown), source: win.source };
  }

  let shownList = ranked;
  if (!ranked.some((c) => c.source === 'cave')) {
    shownList = ranked.filter((c) => (c.prefix || c.score <= max) && !c.mixed && (!head || c.e.head === head));
    if (!shownList.length) return none();
  }
  return { entendu, valeur: entendu, etat: 'doute', propositions: shownList.slice(0, MATCH_MAX).map(shown), source: shownList[0].source };
}

const splitCepages = (s) => String(s ?? '').split(/\s*,\s*|\s+et\s+/i).map((p) => p.trim()).filter(Boolean);

const ETAT_RANK = { aucune: 0, sure: 1, doute: 2 };

export function correctField(field, heard, src = {}) {
  const entendu = String(heard ?? '');
  const parts = field === 'cepage' ? splitCepages(entendu) : [];
  if (parts.length < 2) return matchValue(entendu, src);
  const ms = parts.map((p) => matchValue(p, src));
  const etat = ms.reduce((acc, m) => (ETAT_RANK[m.etat] > ETAT_RANK[acc] ? m.etat : acc), 'aucune');

  if (etat === 'aucune' && ms.every((m, i) => m.valeur === parts[i])) {
    return { entendu, valeur: entendu, etat, propositions: [], source: null };
  }
  const recolle = (i, v) => ms.map((m, j) => (j === i ? v : m.valeur)).join(', ');
  const lead = ms.findIndex((m) => m.etat === etat && m.propositions.length);
  const propositions = lead < 0 ? [] : [...new Set(ms[lead].propositions.map((p) => recolle(lead, p)))];
  const source = etat === 'aucune' ? null : ms.find((m) => m.etat === etat).source;
  return { entendu, valeur: recolle(-1), etat, propositions, source };
}

export const MEMORY_MAX = 500;
const MEMORY_CHAMPS = ['nom', 'appellation', 'region', 'cepage'];
const MEMORY_TEXT_MAX = 200;

const emptyMemory = () => ({ v: 1, items: [] });
const keyOf = (it) => `${it.champ}\u0000${it.entendu}`;

function capMemory(items) {
  if (items.length <= MEMORY_MAX) return items;
  return items.map((it, i) => ({ it, i })).sort((a, b) => a.it.date - b.it.date || a.i - b.i)
    .slice(items.length - MEMORY_MAX).sort((a, b) => a.i - b.i).map((x) => x.it);
}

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

export function memoryMap(mem, champ) {
  const map = new Map();
  for (const it of mem?.items || []) if (it.champ === champ) map.set(it.entendu, it.mot);
  return map;
}

export function learn(mem, { champ, entendu, enregistre, choisi = false, dansDico = false } = {}, now = Date.now()) {
  const base = readMemory(mem);
  if (!MEMORY_CHAMPS.includes(champ)) return base;
  const e = normKey(entendu ?? '');
  const r = normKey(enregistre ?? '');
  const items = base.items.filter((it) => !(it.champ === champ && it.entendu === r));
  const mot = String(enregistre ?? '').trim();

  const ce = splitHead(e).core, cr = splitHead(r).core;
  const proche = ce && cr && (soundKey(ce) === soundKey(cr) || editDistance(ce, cr) <= Math.max(2, Math.floor(0.4 * Math.min(ce.length, cr.length))));
  if (e && r && e !== r && !dansDico && mot && mot.length <= MEMORY_TEXT_MAX && e.length <= MEMORY_TEXT_MAX && (choisi || proche)) {
    const k = keyOf({ champ, entendu: e });
    return { v: 1, items: capMemory([...items.filter((it) => keyOf(it) !== k), { champ, entendu: e, mot, date: now }]) };
  }
  return { v: 1, items };
}

export function forget(mem, champ, entendu) {
  const e = normKey(entendu ?? '');
  const base = readMemory(mem);
  return { v: 1, items: base.items.filter((it) => !(it.champ === champ && it.entendu === e)) };
}

export function mergeMemory(local, other) {
  const byKey = new Map();
  for (const it of [...readMemory(local).items, ...readMemory(other).items]) byKey.set(keyOf(it), it);
  return { v: 1, items: capMemory([...byKey.values()]) };
}

export function memoryFromBackup(local, fileCorrections) {
  if (fileCorrections == null) return null;
  const other = readMemory(fileCorrections);
  return other.items.length ? mergeMemory(local, other) : null;
}

export const CORR_NAMES = { nom: 'Nom', appellation: 'Appellation', region: 'Région', cepage: 'Cépage' };

export function memoryRows(mem) {
  return readMemory(mem).items.map((it, i) => ({ it, i })).sort((a, b) => b.it.date - a.it.date || b.i - a.i).map((x) => x.it);
}

export function forgetQuestion(row) {
  return `Oublier cette correction ? L'app ne corrigera plus « ${displayCase(row.entendu)} » en « ${row.mot} ».`;
}

export function corrListHtml(rows) {
  if (!rows.length) return '<div class="empty">Aucune correction retenue pour l\'instant.</div>';
  return rows.map((r, i) => `<div class="row corr-item"><span class="main"><div class="n">« ${esc(displayCase(r.entendu))} » → « ${esc(r.mot)} »</div>
    <div class="s">${esc(CORR_NAMES[r.champ] || r.champ)}</div></span><button class="btn danger" data-act="corr-forget" data-i="${i}">Oublier</button></div>`).join('');
}

export const CORR_FIELDS = ['nom', 'appellation', 'region', 'cepage'];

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

export function pickSet(notes, set) {
  return Object.fromEntries(Object.entries(notes || {}).filter(([f]) => typeof set?.[f] === 'string' && set[f] !== ''));
}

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

export function saveLessons(mem, { heard = {}, chosen = [], wrote = {} } = {}, rec = {}, inDict = () => false, now = Date.now()) {
  let next = readMemory(mem);
  for (const f of CORR_FIELDS) {
    const saved = String(rec?.[f] ?? '').trim();
    const said = typeof heard[f] === 'string' ? heard[f] : '';
    const put = typeof wrote?.[f] === 'string' ? wrote[f] : said;
    const choisi = chosen.includes(f);

    const pairs = f !== 'cepage' ? [[said, saved, put]] : (() => {
      const h = splitCepages(said), r = splitCepages(saved), w = splitCepages(put);
      return h.length && h.length === r.length ? h.map((p, i) => [p, r[i], w.length === r.length ? w[i] : null]) : r.map((p) => ['', p, null]);
    })();
    for (const [e, r, w] of pairs) {
      const untouched = !choisi && w != null && normKey(w) === normKey(r);
      if (e && !untouched) next = learn(next, { champ: f, entendu: e, enregistre: r, choisi, dansDico: !!inDict(f, e) }, now);
      else if (r) next = forget(next, f, r);
    }
    if (f === 'cepage' && saved) next = forget(next, f, saved);
  }
  return next;
}

export function fillMessage(kind, notes) {
  const head = kind === 'photo' ? 'Étiquette lue' : 'Fiche remplie';
  const etats = Object.values(notes || {}).map((m) => m?.etat);
  if (etats.includes('sure')) return `${head} : des noms ont été corrigés. Vérifiez avant d'enregistrer.`;
  if (etats.includes('doute')) return `${head} : certains noms sont à vérifier (propositions sous le champ). Vérifiez avant d'enregistrer.`;
  return `${head} : vérifiez les champs avant d'enregistrer.`;
}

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

export const FICHE_STANDARD = [
  { key: 'nom', label: 'Nom / Domaine / Château' },
  { key: 'couleur', label: 'Couleur' },
  { key: 'millesime', label: 'Millésime' },
  { key: 'apogee', label: 'À boire jusqu\'en' },
  { key: 'appellation', label: 'Appellation' },
  { key: 'region', label: 'Région' },
  { key: 'cepage', label: 'Cépage' },
  { key: 'prix', label: 'Prix (€)' },
  { key: 'note', label: 'Note (/20)' },
  { key: 'commentaire', label: 'Commentaires' },
];
export const FICHE_FIXED = ['nom', 'couleur'];
export const MAX_CUSTOM = 12;
export const MAX_LABEL = 40;
const FILLABLE_STANDARD = ['millesime', 'apogee', 'appellation', 'region', 'cepage', 'prix', 'note', 'commentaire'];
const CUSTOM_KEY_RE = /^x\d{1,6}$/;
const NAME_SEPARATOR = ' – ';
const MAX_NEXT = 999999;

export const isCustomKey = (key) => typeof key === 'string' && CUSTOM_KEY_RE.test(key);
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const standardLabel = (key) => FICHE_STANDARD.find((s) => s.key === key)?.label;

function cleanLabel(label, key) {
  const text = typeof label === 'string' ? label.replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL).trim() : '';
  return text || standardLabel(key) || 'Champ';
}

export function normalizeFiche(raw) {
  const given = isPlainObject(raw) && Array.isArray(raw.fields) ? raw.fields.filter((x) => isPlainObject(x) && typeof x.key === 'string') : [];
  const seen = new Set();
  const kept = [];
  let customKept = 0;
  for (const x of given) {
    const isStandard = !!standardLabel(x.key);
    if (seen.has(x.key) || (!isStandard && (!isCustomKey(x.key) || customKept >= MAX_CUSTOM))) continue;
    seen.add(x.key);
    if (!isStandard) customKept++;
    kept.push({ key: x.key, label: cleanLabel(x.label, x.key), visible: FICHE_FIXED.includes(x.key) || x.visible !== false });
  }
  const fixed = FICHE_FIXED.map((k) => kept.find((x) => x.key === k) || { key: k, label: standardLabel(k), visible: true });
  const others = kept.filter((x) => !FICHE_FIXED.includes(x.key));
  const missing = FICHE_STANDARD.filter((s) => !seen.has(s.key) && !FICHE_FIXED.includes(s.key)).map((s) => ({ key: s.key, label: s.label, visible: true }));
  const fields = [...fixed, ...others, ...missing];
  const biggest = fields.filter((x) => isCustomKey(x.key)).reduce((m, x) => Math.max(m, +x.key.slice(1)), 0);
  const asked = isPlainObject(raw) && Number.isInteger(raw.next) ? raw.next : 1;
  const wanted = isPlainObject(raw) && Array.isArray(raw.nom) ? raw.nom : [];
  const nom = fields.filter((x) => !FICHE_FIXED.includes(x.key) && wanted.includes(x.key)).map((x) => x.key);
  return { v: 1, next: Math.min(MAX_NEXT, Math.max(1, asked, biggest + 1)), fields, nom };
}

export const DEFAULT_FICHE = normalizeFiche({});

const customCount = (f) => f.fields.filter((x) => isCustomKey(x.key)).length;
const mapField = (f, key, change) => normalizeFiche({ ...f, fields: f.fields.map((x) => (x.key === key ? { ...x, ...change } : x)) });

export function addCustomField(f, label) {
  const cur = normalizeFiche(f);
  if (customCount(cur) >= MAX_CUSTOM) return cur;
  return normalizeFiche({ ...cur, next: cur.next + 1, fields: [...cur.fields, { key: `x${cur.next}`, label, visible: true }] });
}

export function renameField(f, key, label) {
  return mapField(normalizeFiche(f), key, { label });
}

export function setFieldVisible(f, key, visible) {
  const cur = normalizeFiche(f);
  return FICHE_FIXED.includes(key) ? cur : mapField(cur, key, { visible: !!visible });
}

export function moveField(f, key, delta) {
  const cur = normalizeFiche(f);
  const i = cur.fields.findIndex((x) => x.key === key);
  const j = i + (delta < 0 ? -1 : 1);
  if (i < 0 || FICHE_FIXED.includes(key) || j < FICHE_FIXED.length || j >= cur.fields.length) return cur;
  const fields = cur.fields.slice();
  [fields[i], fields[j]] = [fields[j], fields[i]];
  return normalizeFiche({ ...cur, fields });
}

export function removeCustomField(f, key) {
  const cur = normalizeFiche(f);
  if (!isCustomKey(key)) return cur;
  return normalizeFiche({ ...cur, fields: cur.fields.filter((x) => x.key !== key), nom: cur.nom.filter((k) => k !== key) });
}

export function setNameField(f, key, on) {
  const cur = normalizeFiche(f);
  if (FICHE_FIXED.includes(key)) return cur;
  const nom = on ? [...cur.nom, key] : cur.nom.filter((k) => k !== key);
  return normalizeFiche({ ...cur, nom });
}

export function resetFiche(f) {
  const cur = normalizeFiche(f);
  const custom = cur.fields.filter((x) => isCustomKey(x.key)).map((x) => ({ ...x, visible: false }));
  return normalizeFiche({ next: cur.next, fields: [...DEFAULT_FICHE.fields, ...custom] });
}

export function customFieldCount(f) {
  return customCount(normalizeFiche(f));
}

const labelKey = (label) => norm(String(label ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL).trim());

export function hasFieldLabel(f, label, exceptKey = null) {
  const wanted = labelKey(label);
  return !!wanted && normalizeFiche(f).fields.some((x) => x.key !== exceptKey && norm(x.label) === wanted);
}

export function inheritableCustomKeys(f) {
  const cur = normalizeFiche(f);
  return cur.fields.filter((x) => isCustomKey(x.key) && !cur.nom.includes(x.key)).map((x) => x.key);
}

export const champsOf = (b) => (isPlainObject(b?.champs) ? b.champs : undefined);

export function fieldValue(b, key) {
  const v = isCustomKey(key) ? champsOf(b)?.[key] : b?.[key];
  return v == null ? '' : String(v).trim();
}

export function suggestionsFor(list, key) {
  return rankByFrequency(list.map((b) => fieldValue(b, key)));
}

export function mergeChamps(old, values) {
  const merged = { ...(isPlainObject(old) ? old : {}) };
  for (const [k, v] of Object.entries(isPlainObject(values) ? values : {})) {
    if (v === '') delete merged[k];
    else if (v != null) merged[k] = v;
  }
  for (const k of Object.keys(merged)) if (merged[k] == null || merged[k] === '') delete merged[k];
  return Object.keys(merged).length ? merged : undefined;
}

export function champsChanges(before, after) {
  if (!isPlainObject(before)) before = undefined;
  if (!isPlainObject(after)) after = undefined;
  const out = {};
  for (const k of new Set([...Object.keys(before || {}), ...Object.keys(after || {})])) {
    const now = after?.[k] ?? '';
    if ((before?.[k] ?? '') !== now) out[k] = now;
  }
  return out;
}

export function splitChampValues(draft) {
  const fields = {}, champs = {};
  for (const [k, v] of Object.entries(draft || {})) {
    if (k.startsWith('champ_x')) champs[k.slice(6)] = v;
    else fields[k] = v;
  }
  return { fields, champs };
}

const visibleFields = (f) => f.fields.filter((x) => x.visible);

export function isFieldVisible(f, key) {
  return visibleFields(f).some((x) => x.key === key);
}

export function displayName(f, b) {
  const shown = new Set(visibleFields(f).map((x) => x.key));
  const extra = f.nom.filter((k) => shown.has(k)).map((k) => fieldValue(b, k)).filter(Boolean);
  return [fieldValue(b, 'nom'), ...extra].filter(Boolean).join(NAME_SEPARATOR);
}

export function ficheRows(f, b) {
  const unit = { prix: ' €', note: ' / 20' };
  return visibleFields(f)
    .filter((x) => !FICHE_FIXED.includes(x.key))
    .map((x) => ({ key: x.key, label: x.label, value: fieldValue(b, x.key) }))
    .filter((r) => r.value)
    .map((r) => ({ ...r, value: r.value + (unit[r.key] || '') }));
}

export function searchText(f, b) {
  const values = visibleFields(f).filter((x) => x.key !== 'couleur' && x.key !== 'nom').map((x) => fieldValue(b, x.key));
  return [fieldValue(b, 'nom'), ...values].filter(Boolean).join(' ');
}

export function fillableFields(f) {
  const shown = visibleFields(f);
  return {
    standard: FILLABLE_STANDARD.filter((k) => shown.some((x) => x.key === k)),
    custom: shown.filter((x) => isCustomKey(x.key)).map((x) => ({ key: x.key, label: x.label })),
  };
}

export function ficheFromBackup(raw) {
  return isPlainObject(raw) && Array.isArray(raw.fields) ? normalizeFiche(raw) : null;
}

const STOCK_ROLES = ['quantite', 'comptage'];
const STANDARD_ROLES = ['nom', 'couleur', 'millesime', 'apogee', 'appellation', 'region', 'cepage', 'prix', 'note', 'commentaire'];
const NAME_PART_SYNONYMS = ['cuvee', 'parcellaire', 'climat', 'lieu dit'];
const HEADER_SYNONYMS = [
  ['nom', ['domaine', 'chateau', 'producteur', 'nom', 'vin', 'cuvee principale', 'nom du vin']],
  ['millesime', ['millesime', 'annee', 'vintage']],
  ['couleur', ['couleur', 'type']],
  ['appellation', ['appellation', 'aoc', 'aop']],
  ['region', ['region']],
  ['cepage', ['cepage', 'cepages']],
  ['prix', ['prix', 'pu', 'prix unitaire']],
  ['note', ['note']],
  ['apogee', ['a boire jusqu en', 'apogee', 'garde']],
  ['commentaire', ['commentaire', 'commentaires', 'notes', 'remarques', 'remarque', 'note de degustation']],
  ['custom', ['classement', 'format', ...NAME_PART_SYNONYMS]],
  ['ignore', ['fournisseur', 'nom du fournisseur']],
  ['comptage', ['stock physique', 'comptage', 'comptees']],
  ['quantite', ['stock theorique', 'stock restant', 'stock actuel', 'quantite restante', 'quantite en stock', 'quantite', 'qte', 'stock', 'bouteilles', 'nombre de bouteilles', 'nombre bouteilles', 'nb bouteilles', 'nb de bouteilles', 'nombre']],
  ['marker', ['facture', 'quantite sortie', 'date de sortie', 'ecart']],
];
const SINGLE_ROLES = [...STANDARD_ROLES, ...STOCK_ROLES];
const EXTRAS_MAX = 60;
const REPEAT_SHARE = 0.9;
const HISTORY_SHEET_WORDS = ['achat', 'sortie', 'facture', 'vente', 'mouvement', 'entree', 'ecart', 'compar', 'historique', 'archive', 'consomm', 'degust'];
const HISTORY_SHEET_EXACT = ['bu', 'bus', 'bues'];
const OUTGOING_HEADERS = ['date de sortie', 'quantite sortie', 'type de sortie'];
const HEADER_SCAN_ROWS = 30;
const MIN_HEADER_CELLS = 3;
const CATALOGUE_MAX = 5000;
const SEARCH_MIN = 2;

const words = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
const flat = (s) => words(s).join(' ');
const SYNONYMS = HEADER_SYNONYMS.flatMap(([kind, list]) => list.map((s) => ({ kind, words: s.split(' ') })));
const EXACT_BONUS = 100;
const NAME_PARTS = NAME_PART_SYNONYMS.map((s) => s.split(' '));
const startsWithWords = (have, want) => want.every((w, i) => have[i] === w);

const isDatedCount = (s, have) => s.kind === 'quantite' && s.words.length === 1 && have.some((w) => /\d/.test(w));

function headerMatch(header) {
  const have = words(header);
  let best = { kind: '', score: 0 };
  for (const s of SYNONYMS) {
    if (!startsWithWords(have, s.words) || isDatedCount(s, have)) continue;
    const score = (have.length === s.words.length ? EXACT_BONUS : 0) + s.words.length;
    if (score > best.score) best = { kind: s.kind, score };
  }
  return best;
}

const standardCount = (row) => new Set(row.map((v) => headerMatch(v).kind).filter((k) => STANDARD_ROLES.includes(k))).size;
const setOwn = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });

const cellText = (v) => String(v ?? '').trim();
const isTextCell = (v) => cellText(v) !== '' && !/^[\d\s.,/:%€-]+$/.test(cellText(v));
const filledCount = (row, test) => (Array.isArray(row) ? row.filter(test).length : 0);

function findHeaderRow(rows) {
  const top = rows.slice(0, HEADER_SCAN_ROWS);
  let best = -1, bestCount = 0;
  top.forEach((r, i) => {
    if (filledCount(r, (v) => cellText(v) !== '') < MIN_HEADER_CELLS) return;
    const n = standardCount(r);
    if (n > bestCount) { best = i; bestCount = n; }
  });
  return best >= 0 ? best : top.findIndex((r) => filledCount(r, isTextCell) >= MIN_HEADER_CELLS);
}

function guessSheet(sheet, index) {
  const rows = Array.isArray(sheet?.rows) ? sheet.rows : [];
  const headerRow = findHeaderRow(rows);
  if (headerRow < 0) return { index, use: false, headerRow: 0, columns: [] };
  const matches = rows[headerRow].map((cell, i) => ({ index: i, header: cellText(cell), ...headerMatch(cell) })).filter((m) => m.header);
  const winner = new Map();
  for (const m of matches) if (SINGLE_ROLES.includes(m.kind) && !(winner.get(m.kind)?.score >= m.score)) winner.set(m.kind, m);
  const roleOf = (m) => {
    if (m.kind === 'custom') return 'custom';
    return SINGLE_ROLES.includes(m.kind) && winner.get(m.kind) === m ? m.kind : '';
  };
  const columns = matches.map((m) => ({ index: m.index, header: m.header, role: roleOf(m) }));
  const markers = matches.filter((m) => m.kind === 'marker').length;
  const roles = columns.map((c) => c.role);
  const meaningful = roles.filter((r) => r && r !== 'nom');
  const use = roles.includes('nom') && meaningful.length > 0 && markers * 2 <= columns.length;
  return { index, use, headerRow, columns, history: isHistorySheet(sheet?.name, columns.map((c) => c.header)) };
}

const hasHeader = (headers, wanted) => headers.some((h) => startsWithWords(words(h), wanted.split(' ')));

function isHistorySheet(name, headers) {
  const named = words(name).some((w) => HISTORY_SHEET_EXACT.includes(w) || HISTORY_SHEET_WORDS.some((stem) => w.startsWith(stem)));
  const invoiced = (hasHeader(headers, 'facture') || hasHeader(headers, 'n facture')) && hasHeader(headers, 'date');
  return named || invoiced || OUTGOING_HEADERS.some((h) => hasHeader(headers, h));
}

function withoutHistory(planned) {
  const kept = planned.filter((s) => s.use && !s.history);
  if (!kept.length) return planned;
  return planned.map((s) => (s.use && s.history ? { ...s, use: false } : s));
}

const isNamePart = (header) => NAME_PARTS.some((p) => startsWithWords(words(header), p));

export function guessPlan(sheets) {
  const planned = withoutHistory((Array.isArray(sheets) ? sheets : []).map(guessSheet));
  const nomKeys = [];
  for (const s of planned.filter((x) => x.use)) {
    for (const c of s.columns) if (c.role === 'custom' && isNamePart(c.header) && !nomKeys.includes(c.header)) nomKeys.push(c.header);
  }
  return withoutRepeats(sheets, { sheets: planned, nomKeys });
}

function sheetWineKeys(sheets, s, nomKeys) {
  return new Set(applyPlan(sheets, { sheets: [{ ...s, use: true }] }).wines.map((w) => looseKey(w, nomKeys)));
}

export function withoutRepeats(sheets, plan) {
  const all = planSheets(plan), nomKeys = planNomKeys(plan);
  const used = all.filter((s) => s.use).map((s) => ({ index: s.index, keys: sheetWineKeys(sheets, s, nomKeys) }));
  const covers = (big, small) => big.index !== small.index && (big.keys.size > small.keys.size || (big.keys.size === small.keys.size && big.index < small.index));
  const repeated = new Set(used.filter((small) => {
    if (!small.keys.size) return false;
    return used.some((big) => covers(big, small) && [...small.keys].filter((k) => big.keys.has(k)).length >= small.keys.size * REPEAT_SHARE);
  }).map((s) => s.index));
  return { ...plan, sheets: all.map((s) => (repeated.has(s.index) ? { ...s, use: false } : s)), nomKeys };
}

const COLOR_WORDS = [
  ['bulles', ['champagne', 'cremant', 'effervescent', 'petillant', 'mousseux', 'bulles']],
  ['liquoreux', ['moelleux', 'liquoreux', 'doux']],
  ['rose', ['rose']],
  ['rouge', ['rouge']],
  ['blanc', ['blanc']],
  ['autre', ['orange', 'autre']],
];

export function colorFromText(text) {
  const have = words(text);
  return COLOR_WORDS.find(([, list]) => list.some((w) => have.includes(w)))?.[0] || '';
}

const isYear = (t) => /^(?:19|20)\d{2}$/.test(t);

const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
const SERIAL_MIN = 20000;
const SERIAL_MAX = 80000;

function serialYear(text) {
  if (!/^\d{5}$/.test(text) || +text < SERIAL_MIN || +text > SERIAL_MAX) return '';
  return String(new Date(EXCEL_EPOCH_MS + Number(text) * DAY_MS).getUTCFullYear());
}

function yearOf(text, last) {
  const serial = serialYear(cellText(text));
  if (serial) return serial;
  const years = (cellText(text).match(/\d+/g) || []).filter(isYear);
  return (last ? years[years.length - 1] : years[0]) || '';
}

function numberOf(text, isNote) {
  let t = cellText(text).replace(/€|eur(os?)?$/i, '').replace(/[\s  ]/g, '').replace(',', '.');
  if (isNote) t = t.replace(/\/20$/, '');
  if (!/^\d+(\.\d+)?$/.test(t) || (isNote && Number(t) > NOTE_MAX)) return '';
  return String(Number(t));
}

const NOTE_MAX = 20;

const CLEANERS = {
  couleur: colorFromText,
  millesime: (v) => yearOf(v, false),
  apogee: (v) => yearOf(v, true),
  prix: (v) => numberOf(v, false),
  note: (v) => numberOf(v, true),
};

const emptyWine = () => ({ ...Object.fromEntries(STANDARD_ROLES.map((k) => [k, ''])), champs: {} });
const emptyImportedWine = () => ({ ...emptyWine(), quantite: '', comptage: '' });

function countOf(text) {
  const t = cellText(text).replace(/[\s  ]/g, '').replace(',', '.');
  if (/^-\d+(\.\d+)?$/.test(t)) return '0';
  const n = numberOf(t, false);
  return n === '' ? '' : String(Math.round(Number(n)));
}
const isTotalName = (nom) => /^(sous )?total\b/.test(flat(nom));

function rowToWine(row, columns) {
  const w = emptyImportedWine();
  for (const c of columns) {
    const raw = cellText(row[c.index]);
    if (!raw || !c.role) continue;
    if (c.role === 'custom') { if (!hasOwn(w.champs, c.header)) setOwn(w.champs, c.header, raw); }
    else if (STOCK_ROLES.includes(c.role)) { if (!w[c.role]) w[c.role] = countOf(raw); }
    else if (!w[c.role]) w[c.role] = CLEANERS[c.role] ? CLEANERS[c.role](raw) : raw;
  }
  return w;
}

const bottlesOf = (w) => w.comptage || w.quantite;

function addBottles(kept, dup) {
  const a = bottlesOf(kept), b = bottlesOf(dup);
  fillEmpty(kept, dup);
  if (a === '' && b === '') return;
  kept.quantite = String(Number(a || 0) + Number(b || 0));
  kept.comptage = '';
}

export function applyPlan(sheets, plan) {
  const wines = [];
  let skipped = 0, merged = 0;
  for (const s of plan?.sheets || []) {
    const rows = s?.use && Number.isInteger(s.headerRow) && s.headerRow >= 0 ? sheets?.[s.index]?.rows : null;
    if (!Array.isArray(rows)) continue;
    const columns = Array.isArray(s.columns) ? s.columns : [];
    const seen = new Map();
    for (const row of rows.slice(s.headerRow + 1)) {
      const w = rowToWine(Array.isArray(row) ? row : [], columns);
      if (!w.nom || isTotalName(w.nom)) { skipped++; continue; }
      const key = fullKey(w);
      if (seen.has(key)) { addBottles(seen.get(key), w); merged++; continue; }
      seen.set(key, w);
      wines.push(w);
    }
  }
  return { wines, skipped, merged };
}

const SOFT_IDENTITY = ['appellation', 'couleur'];
const ownChamp = (w, h) => (isPlainObject(w.champs) && hasOwn(w.champs, h) ? w.champs[h] : '');
const champValues = (w) => (isPlainObject(w.champs) ? Object.entries(w.champs).map(([h, v]) => [flat(h), flat(v)]).filter(([, v]) => v) : []);
const looseKey = (w, nomKeys = []) => [w.nom, w.millesime, ...nomKeys.map((h) => ownChamp(w, h))].map(flat).join('\u0000');
const fullKey = (w) => [looseKey(w), ...SOFT_IDENTITY.map((k) => flat(w[k])), ...champValues(w).map((x) => x.join('=')).sort()].join('\u0000');
const traits = (w) => new Map([...SOFT_IDENTITY.map((k) => [k, flat(w[k])]), ...champValues(w).map(([h, v]) => [`#${h}`, v])].filter(([, v]) => v));
const compatible = (a, b) => [...a].every(([k, v]) => !b.has(k) || b.get(k) === v);
const lacks = (a, b) => [...b.keys()].some((k) => !a.has(k));

function fillEmpty(kept, dup) {
  for (const k of STANDARD_ROLES) if (!kept[k] && dup[k]) kept[k] = dup[k];
  for (const [h, v] of Object.entries(dup.champs || {})) if (v && !ownChamp(kept, h)) setOwn(kept.champs, h, v);
  for (const k of STOCK_ROLES) if (!kept[k] && dup[k]) kept[k] = dup[k];
}

function mergeSame(wines) {
  const exact = new Map();
  for (const w of wines) {
    const key = fullKey(w);
    const kept = exact.get(key);
    if (kept) fillEmpty(kept, w);
    else exact.set(key, { ...w, champs: { ...(isPlainObject(w.champs) ? w.champs : {}) } });
  }
  return [...exact.values()];
}

function uniqueFits(entries, t) {
  const byKey = new Map();
  entries.forEach((w, i) => { const k = looseKey(w); byKey.set(k, [...(byKey.get(k) || []), i]); });
  return entries.map((w, i) => byKey.get(looseKey(w)).filter((j) => j !== i && compatible(t[i], t[j]) && lacks(t[i], t[j])));
}

export function dedupeWines(wines) {
  const entries = mergeSame(wines);
  const t = entries.map(traits);
  const fits = uniqueFits(entries, t);
  const target = entries.map((w, i) => {
    const j = fits[i].length === 1 ? fits[i][0] : i;
    if (j === i) return i;
    if (!lacks(t[j], t[i])) return j;
    return fits[j].length === 1 && fits[j][0] === i ? Math.min(i, j) : i;
  });
  const root = (i) => {
    let r = i;
    for (let n = 0; target[r] !== r && n < entries.length; n++) r = target[r];
    return r;
  };
  const roots = entries.map((w, i) => root(i));
  const settled = entries.map((w, i) => {
    if (target[i] !== i || fits[i].length < 2) return roots[i];
    const shared = new Set(fits[i].map((j) => roots[j]));
    return shared.size === 1 ? [...shared][0] : i;
  });
  const groups = new Map();
  entries.forEach((w, i) => { const r = settled[i]; groups.set(r, [...(groups.get(r) || []), i]); });
  return [...groups.values()].map((ids) => ids.sort((a, b) => a - b)).sort((a, b) => a[0] - b[0]).map((ids) => {
    const kept = entries[ids[0]];
    for (const i of ids.slice(1)) fillEmpty(kept, entries[i]);
    return kept;
  });
}

const keyForLabel = (f, label) => (hasFieldLabel(f, label) ? f.fields.find((x) => norm(x.label) === labelKey(label))?.key : undefined);

export function layoutForPlan(fiche, plan) {
  let cur = normalizeFiche(fiche);
  const keys = {};
  const used = (plan?.sheets || []).filter((s) => s.use);
  const columns = used.flatMap((s) => (Array.isArray(s.columns) ? s.columns : []));
  const nomHeader = columns.find((c) => c.role === 'nom')?.header;
  const nomLabel = cur.fields.find((x) => x.key === 'nom').label;
  const renamable = nomLabel === standardLabel('nom') && flat(nomHeader) !== flat(nomLabel) && flat(nomHeader) !== 'nom';
  if (nomHeader && renamable && !hasFieldLabel(cur, nomHeader, 'nom')) cur = renameField(cur, 'nom', nomHeader);
  for (const c of columns) {
    if (c.role !== 'custom' || hasOwn(keys, c.header)) continue;
    const existing = keyForLabel(cur, c.header);
    if (existing) { setOwn(keys, c.header, existing); continue; }
    const key = `x${cur.next}`;
    const next = addCustomField(cur, c.header);
    if (!next.fields.some((x) => x.key === key)) continue;
    cur = next;
    setOwn(keys, c.header, key);
  }
  for (const h of plan?.nomKeys || []) if (hasOwn(keys, h) && isCustomKey(keys[h])) cur = setNameField(cur, keys[h], true);
  return { fiche: cur, keys };
}

export function remapCatalogueChamps(list, fromFiche, toFiche) {
  const from = normalizeFiche(fromFiche), to = normalizeFiche(toFiche);
  const target = new Map();
  for (const x of from.fields) {
    const key = isCustomKey(x.key) ? keyForLabel(to, x.label) : undefined;
    if (key && isCustomKey(key)) target.set(x.key, key);
  }
  return (Array.isArray(list) ? list : []).map((e) => {
    if (!isPlainObject(e)) return e;
    const champs = {};
    if (isPlainObject(e.champs)) for (const [k, v] of Object.entries(e.champs)) if (target.has(k) && !hasOwn(champs, target.get(k))) setOwn(champs, target.get(k), v);
    return { ...e, champs };
  });
}

export function restoredFiche(current, raw) {
  const layout = ficheFromBackup(raw);
  return layout && normalizeFiche({ ...layout, next: Math.max(layout.next, normalizeFiche(current).next) });
}

export function catalogueId(entry) {
  const champs = isPlainObject(entry?.champs) ? Object.values(entry.champs).map(flat).filter(Boolean).sort() : [];
  return [entry?.nom, entry?.millesime, entry?.appellation, entry?.couleur].map(flat).concat(champs).join('|');
}

export function catalogueToKeep(raw) {
  const clean = catalogueFromBackup(raw);
  return clean && mergeCatalogue([], clean).list;
}

export function wineToRecord(wine, keys, importId, now) {
  const rec = { id: '', ...emptyWine() };
  for (const k of STANDARD_ROLES) rec[k] = cellText(wine?.[k]);
  for (const [h, v] of Object.entries(wine?.champs || {})) {
    const key = isPlainObject(keys) && hasOwn(keys, h) ? keys[h] : '';
    const text = cellText(v);
    if (!text || !key) continue;
    if (isCustomKey(key)) { if (!rec.champs[key]) rec.champs[key] = text; continue; }
    if (!STANDARD_ROLES.includes(key) || rec[key]) continue;
    rec[key] = CLEANERS[key] ? CLEANERS[key](text) : text;
  }
  rec.quantite = wine?.comptage || wine?.quantite || '';
  rec.source = 'excel';
  rec.importId = importId;
  rec.ajout = now;
  rec.id = catalogueId(rec);
  return rec;
}

const searchCache = new WeakMap();

function searchIndex(e) {
  let ix = searchCache.get(e);
  if (!ix) {
    const champs = isPlainObject(e.champs) ? Object.values(e.champs).filter((v) => typeof v === 'string') : [];
    const nomWords = words(e.nom);
    ix = { nomWords, nomFlat: nomWords.join(' '), all: [...nomWords, ...words([e.appellation, e.region, e.millesime, ...champs].join(' '))] };
    searchCache.set(e, ix);
  }
  return ix;
}

export function searchCatalogue(list, text, limit = 8) {
  const query = words(text);
  const q = query.join(' ');
  if (q.replace(/ /g, '').length < SEARCH_MIN || !Array.isArray(list)) return [];
  const found = [];
  for (const e of list) {
    if (!isPlainObject(e) || typeof e.nom !== 'string') continue;
    const ix = searchIndex(e);
    if (!query.every((w) => ix.all.some((t) => t.startsWith(w)))) continue;
    found.push({ e, starts: ix.nomFlat.startsWith(q) ? 0 : 1, inNom: query.filter((w) => ix.nomWords.some((t) => t.startsWith(w))).length });
  }
  found.sort((a, b) => a.starts - b.starts || b.inNom - a.inNom || a.e.nom.length - b.e.nom.length || a.e.nom.localeCompare(b.e.nom, 'fr'));
  return found.slice(0, limit).map((x) => x.e);
}

export function warmCatalogueIndex(list) {
  searchCatalogue(list, 'ab', 1);
}

export const hasStockInfo = (e) => !!e.quantite || (Array.isArray(e.extras) && e.extras.length > 0);

export function mergeCatalogue(current, added, max = CATALOGUE_MAX) {
  const list = [...current];
  const ids = new Set(list.map((e) => e.id));
  const at = new Map(list.map((e, i) => [e.id, i]));
  const enriched = [];
  let count = 0, dropped = 0;
  for (const e of added) {
    if (ids.has(e.id)) {
      const i = at.get(e.id), old = list[i];
      if (old && !hasStockInfo(old) && hasStockInfo(e) && !enriched.includes(old.id)) {
        list[i] = { ...old, quantite: e.quantite || '' };
        enriched.push(old.id);
      }
      continue;
    }
    ids.add(e.id);
    if (list.length >= max) { dropped++; continue; }
    list.push(e);
    count++;
  }
  return { list, added: count, dropped, enriched };
}

const stringOr = (v, d = '') => (typeof v === 'string' ? v : d);

function cleanChamps(raw) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  for (const [k, v] of Object.entries(raw)) if (isCustomKey(k) && typeof v === 'string') out[k] = v;
  return out;
}

const cleanCount = (v) => (/^\d{1,6}$/.test(String(v ?? '').trim()) ? String(Number(String(v).trim())) : '');

function cleanExtras(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((x) => isPlainObject(x) && typeof x.label === 'string' && typeof x.valeur === 'string' && x.label && x.valeur)
    .slice(0, EXTRAS_MAX).map((x) => ({ label: x.label.slice(0, 80), valeur: x.valeur.slice(0, 500) }));
}

export function catalogueFromBackup(raw) {
  if (!Array.isArray(raw)) return null;
  return raw.filter((e) => isPlainObject(e) && typeof e.nom === 'string' && typeof e.id === 'string' && e.id)
    .map((e) => {
      const extras = cleanExtras(e.extras);
      return {
        id: e.id,
        ...Object.fromEntries(STANDARD_ROLES.map((k) => [k, stringOr(e[k])])),
        champs: cleanChamps(e.champs),
        quantite: cleanCount(e.quantite),
        ...(extras.length ? { extras } : {}),
        source: stringOr(e.source, 'excel'),
        importId: stringOr(e.importId),
        ajout: Number.isFinite(e.ajout) ? e.ajout : 0,
      };
    });
}

const SUGGEST_MAX = 6;
const WINE_COLORS = COLOR_WORDS.map(([c]) => c);
const suggestKey = (f, b) => `${norm(displayName(f, b))}|${fieldValue(b, 'millesime')}`;
const byNewest = (a, b) => (b.ajout || 0) - (a.ajout || 0);

export function suggestionRow(entry, fiche) {
  const f = normalizeFiche(fiche);
  const detail = ['millesime', 'appellation'].filter((k) => isFieldVisible(f, k)).map((k) => fieldValue(entry, k)).filter(Boolean);
  return { title: displayName(f, entry) || fieldValue(entry, 'nom'), detail: detail.join(' · ') };
}

const SAME_YEAR_ONLY = ['apogee', 'prix'];
const CATALOGUE_ONLY = ['note', 'commentaire'];
const NAME_MAX_ROWS = 2;

export function fillPlan(entry, fiche, current) {
  const f = normalizeFiche(fiche), values = isPlainObject(current?.values) ? current.values : {};
  const fields = {}, nom = fieldValue(entry, 'nom');
  if (!isPlainObject(entry) || !nom) return { fields, couleur: '' };
  fields.nom = nom;
  const typed = (key) => String(values[key] ?? '').trim();
  const { standard, custom } = fillableFields(f);
  for (const key of [...standard, ...custom.map((x) => x.key)]) {
    const value = fieldValue(entry, key);
    if (value && !typed(key)) fields[key] = value;
  }
  const year = isFieldVisible(f, 'millesime') ? typed('millesime') || fields.millesime || '' : null;
  if (year !== fieldValue(entry, 'millesime')) for (const key of SAME_YEAR_ONLY) delete fields[key];
  if (entry.source !== 'excel') for (const key of CATALOGUE_ONLY) delete fields[key];
  const couleur = !current?.couleurTouched && WINE_COLORS.includes(entry.couleur) ? entry.couleur : '';
  return { fields, couleur };
}

export function suggestionList(placed, catalogue, text, fiche, limit = SUGGEST_MAX) {
  const f = normalizeFiche(fiche), seen = new Set(), out = [];
  const mine = Array.isArray(placed) ? placed.filter(isPlainObject).sort(byNewest) : [];
  const found = [...searchCatalogue(mine, text, Infinity), ...searchCatalogue(catalogue, text, Infinity)];
  const perName = new Map();
  for (const e of found) {
    const key = suggestKey(f, e), name = norm(displayName(f, e));
    if (!fieldValue(e, 'nom') || seen.has(key) || (perName.get(name) || 0) >= NAME_MAX_ROWS) continue;
    seen.add(key);
    perName.set(name, (perName.get(name) || 0) + 1);
    out.push(e);
    if (out.length >= limit) break;
  }
  return out;
}

const { Uint8Array: Bytes } = globalThis;

export async function inflateRaw(data, declaredSize, Stream = globalThis.DecompressionStream) {
  const reader = new Blob([data]).stream().pipeThrough(new Stream('deflate-raw')).getReader();
  const parts = [];
  let size = 0;
  try {
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      size += r.value.length;
      if (size > declaredSize) throw new Error('contenu plus gros qu\'annoncé');
      parts.push(r.value);
    }
  } catch (e) {
    reader.cancel().catch(() => {});
    throw e;
  }
  const out = new Bytes(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export function canInflate(Stream = globalThis.DecompressionStream) {
  try { return !!new Stream('deflate-raw'); } catch { return false; }
}

const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
export const winesText = (n) => (n > 0 ? plural(n, 'vin', 'vins') : 'aucun vin');

const IMPORT_ERRORS = {
  old: 'Ce type de fichier (ancien Excel .xls, Numbers…) ne peut pas être lu. Ouvrez-le dans Excel ou Numbers et enregistrez-le en .xlsx ou en .csv.',
  format: 'Je n\'arrive pas à lire ce fichier. Est-ce bien un fichier Excel (.xlsx) ou CSV ?',
  size: 'Ce fichier est trop gros (plus de 15 Mo). Gardez seulement la feuille de vos vins, enregistrez, puis réessayez.',
  empty: 'Ce fichier est vide : je n\'y trouve aucune case remplie.',
  unzip: 'Votre téléphone est trop ancien pour lire un fichier Excel. Enregistrez-le en CSV depuis Excel (Fichier → Enregistrer sous → CSV) et réessayez.',
};

export function importErrorMessage(kind) {
  return hasOwn(IMPORT_ERRORS, kind) ? IMPORT_ERRORS[kind] : IMPORT_ERRORS.format;
}

export function importSummary(plan, result) {
  const n = result?.count || 0, skipped = result?.skipped || 0, merged = result?.merged || 0, known = result?.known || 0;
  if (!n) return 'Je n\'ai trouvé aucun vin à importer.';
  const sheets = (plan?.sheets || []).filter((s) => s.use).length;
  const where = sheets > 1 ? ` dans ${sheets} feuilles` : '';
  const regrouped = merged ? ` ${plural(merged, 'ligne regroupée avec une autre', 'lignes regroupées avec d\'autres')} : le même vin revenait plusieurs fois.` : '';
  const ignored = skipped ? ` ${plural(skipped, 'ligne ignorée', 'lignes ignorées')}, sans nom de vin (lignes vides, titres, frais, totaux).` : '';
  const already = !known ? '' : known >= n ? ' Ils sont tous déjà dans votre catalogue.' : ` ${known} ${known > 1 ? 'sont' : 'est'} déjà dans votre catalogue.`;
  return `${plural(n, 'vin trouvé', 'vins trouvés')}${where}.${regrouped}${ignored}${already}`;
}

export function importDoneMessage(added, dropped = 0) {
  const done = `${winesText(added)} ${added > 1 ? 'ajoutés' : 'ajouté'} à votre catalogue.`;
  if (!dropped) return done;
  return `${done} ${dropped} ${dropped > 1 ? 'n\'ont pas pu être ajoutés' : 'n\'a pas pu être ajouté'} : le catalogue est plein (${CATALOGUE_MAX} vins au plus).`;
}

export function importResultMessage(fresh, added) {
  if (!added && fresh > 0) return { full: true, text: `Votre catalogue est plein (${CATALOGUE_MAX} vins) : je n'ai rien ajouté. Videz-le dans Réglages → Mon catalogue puis réimportez.` };
  return { full: false, text: importDoneMessage(added, Math.max(0, fresh - added)) };
}

export function layoutAfterUndo(previous, current) {
  const before = normalizeFiche(previous), now = normalizeFiche(current);
  return normalizeFiche({ ...before, next: Math.max(before.next, now.next) });
}

const sourceOf = (c) => (typeof c?.source === 'string' ? c.source : cellText(c?.header));
const planSheets = (plan) => (Array.isArray(plan?.sheets) ? plan.sheets : []);
const planNomKeys = (plan) => (Array.isArray(plan?.nomKeys) ? plan.nomKeys : []);

export function planWithRefusals(plan, refused) {
  const no = new Set(refused || []);
  const sheets = planSheets(plan).map((s) => ({ ...s, columns: (s.columns || []).map((c) => (c.role === 'custom' && no.has(c.header) ? { ...c, role: '' } : c)) }));
  return { sheets, nomKeys: planNomKeys(plan).filter((h) => !no.has(h)) };
}

export function setColumnRole(plan, source, role, label = '') {
  let renamed = null;
  const sheets = planSheets(plan).map((s) => {
    const columns = (s.columns || []).map((c) => {
      if (sourceOf(c) !== source) return { ...c };
      const header = role === 'custom' ? cellText(label) || source : source;
      if (c.role === 'custom') renamed = { from: c.header, to: role === 'custom' ? header : null };
      return { ...c, source, role, header };
    });
    if (role && role !== 'custom') for (const c of columns) if (c.role === role && sourceOf(c) !== source) c.role = '';
    return { ...s, columns };
  });
  const customHeaders = new Set(sheets.flatMap((s) => s.columns.filter((c) => c.role === 'custom').map((c) => c.header)));
  const nomKeys = [];
  for (const h of planNomKeys(plan)) {
    const kept = renamed && renamed.from === h ? renamed.to : h;
    if (kept && customHeaders.has(kept) && !nomKeys.includes(kept)) nomKeys.push(kept);
  }
  return { sheets, nomKeys };
}

export function rolePickerOptions(fiche) {
  const f = normalizeFiche(fiche);
  return [
    { role: '', label: 'Ignorer cette colonne' },
    ...f.fields.map((x) => (isCustomKey(x.key) ? { role: 'custom', label: x.label, header: x.label } : { role: x.key, label: x.label })),
    { role: 'custom', label: 'Nouveau champ…', header: '' },
    { role: 'quantite', label: 'Nombre de bouteilles' },
    { role: 'comptage', label: 'Nombre de bouteilles compté (prioritaire)' },
  ];
}

export function nameRuleText(fiche) {
  const f = normalizeFiche(fiche);
  const shown = new Set(visibleFields(f).map((x) => x.key));
  const labels = ['nom', ...f.nom.filter((k) => shown.has(k))].map((k) => f.fields.find((x) => x.key === k).label);
  return `Nom affiché : ${labels.join(NAME_SEPARATOR)}`;
}

export function previewLines(wines, fiche, keys, max = 3) {
  return (Array.isArray(wines) ? wines : []).slice(0, max).map((w) => suggestionRow(wineToRecord(w, keys, '', 0), fiche));
}

function sheetCount(sheets, s, nomKeys) {
  if (!(s.columns || []).some((c) => c.role === 'nom')) return 0;
  return dedupeWines(applyPlan(sheets, { sheets: [{ ...s, use: true }] }).wines).length;
}

function columnText(c, before, layout, keys, refused) {
  if (c.role === 'custom' && refused.has(c.header)) return { text: 'Pas importée', state: 'refused' };
  if (!c.role) return { text: 'Pas importée', state: 'off' };
  if (STOCK_ROLES.includes(c.role)) return { text: c.role === 'comptage' ? '→ nombre de bouteilles (compté, prioritaire)' : '→ nombre de bouteilles', state: 'stock' };
  if (c.role !== 'custom') return { text: `→ ${layout.fields.find((x) => x.key === c.role)?.label || c.role}`, state: 'standard' };
  if (!hasOwn(keys, c.header)) return { text: 'Ignorée : trop de champs', state: 'full' };
  return hasFieldLabel(before, c.header) ? { text: `→ champ « ${c.header} » de votre fiche`, state: 'existing' } : { text: `→ nouveau champ « ${c.header} »`, state: 'new' };
}

export function importPreview({ sheets, plan, refused = [], fiche, catalogueIds = [], importId = '', now = 0 }) {
  const no = new Set(refused);
  const effective = planWithRefusals(plan, no);
  const before = normalizeFiche(fiche);
  const { fiche: layout, keys } = layoutForPlan(before, effective);
  const { wines: rows, skipped, merged } = applyPlan(sheets, effective);
  const wines = dedupeWines(rows);
  const records = wines.map((w) => wineToRecord(w, keys, importId, now));
  const unique = [...new Map(records.map((r) => [r.id, r])).values()];
  const counts = unique.map(stockCount).filter((n) => n !== null);
  const usedSheets = effective.sheets.filter((s) => s.use).map((s) => cellText(sheets?.[s.index]?.name));
  const known = new Set(catalogueIds);
  const fresh = new Set(records.map((r) => r.id).filter((id) => !known.has(id))).size;
  const already = records.filter((r) => known.has(r.id)).length;
  const seen = new Set(), columns = [];
  for (const s of planSheets(plan).filter((x) => x.use)) {
    for (const c of s.columns || []) {
      const source = sourceOf(c);
      if (!source || seen.has(source)) continue;
      seen.add(source);
      columns.push({ source, role: c.role, header: c.header, custom: c.role === 'custom', ...columnText(c, before, layout, keys, no) });
    }
  }
  return {
    plan: effective, fiche: layout, keys, wines, skipped, records, fresh,
    perSheet: effective.sheets.map((s) => sheetCount(sheets, s, effective.nomKeys)),
    columns,
    summary: importSummary(effective, { count: wines.length, skipped, merged: merged + rows.length - wines.length, known: already }),
    nameRule: nameRuleText(layout),
    preview: previewLines(wines, layout, keys),
    layoutChanged: JSON.stringify(layout) !== JSON.stringify(before),
    bottles: counts.reduce((a, n) => a + n, 0),
    counted: counts.length,
    usedSheets,
    setAside: (Array.isArray(sheets) ? sheets : []).filter((_, i) => !effective.sheets.find((s) => s.index === i)?.use).map((x) => cellText(x?.name)),
    keptLabels: keptLabels(layout, keys, effective),
    examples: importExamples(unique, layout),
    headline: importHeadline({ count: wines.length, bottles: counts.reduce((a, n) => a + n, 0), counted: counts.length, usedSheets }),
  };
}

const EXAMPLES = 3;
const BOTTLES_LABEL = 'le nombre de bouteilles';
export const bigNumber = (n) => Number(n).toLocaleString('fr-FR').replace(/\s/g, '\u00a0');
export const bottlesText = (n) => `${bigNumber(n)} ${n > 1 ? 'bouteilles' : 'bouteille'}`;

function keptLabels(layout, keys, plan) {
  const roles = new Set(), customs = new Set();
  for (const s of planSheets(plan).filter((x) => x.use)) {
    for (const c of s.columns || []) {
      if (c.role === 'custom' && hasOwn(keys, c.header)) customs.add(keys[c.header]);
      else if (c.role) roles.add(c.role);
    }
  }
  const labels = layout.fields.filter((x) => roles.has(x.key) || customs.has(x.key)).map((x) => x.label);
  return STOCK_ROLES.some((r) => roles.has(r)) ? [...labels, BOTTLES_LABEL] : labels;
}

function importExamples(records, fiche) {
  const stocked = records.filter((r) => stockCount(r) > 0);
  return [...stocked, ...records.filter((r) => !stocked.includes(r))].slice(0, EXAMPLES).map((r) => ({ ...stockRow(r, fiche), couleur: fieldValue(r, 'couleur') }));
}

export function importHeadline({ count = 0, bottles = 0, counted = 0, usedSheets = [] } = {}) {
  if (!count) return 'Je n\'ai trouvé aucun vin à importer.';
  const where = usedSheets.length === 1 ? ` dans la feuille « ${usedSheets[0]} »` : usedSheets.length > 1 ? ` dans ${usedSheets.length} feuilles` : '';
  return `J'ai trouvé ${winesText(count)}${counted ? ` · ${bottlesText(bottles)}` : ''}${where}.`;
}

export function asideText(names) {
  const list = (Array.isArray(names) ? names : []).filter(Boolean);
  if (!list.length) return '';
  return `Feuilles laissées de côté (historique, achats, comparaisons…) : ${list.map((n) => `« ${n} »`).join(', ')}.`;
}

export function keptText(labels) {
  const lower = (l) => (/^\p{Lu}(\p{Ll}|\s)/u.test(l) ? l[0].toLowerCase() + l.slice(1) : l);
  const list = (Array.isArray(labels) ? labels : []).map((l, i) => (i ? lower(String(l)) : String(l)));
  if (!list.length) return '';
  const last = list.length > 1 ? ` et ${list[list.length - 1]}` : '';
  return `Pour chaque vin, je garde : ${list.slice(0, list.length > 1 ? -1 : 1).join(', ')}${last}.`;
}

export function importReplacedMessage(count, bottles, dropped = 0) {
  const done = `Votre inventaire est remplacé par votre fichier : ${winesText(count)}${bottles ? ` · ${bottlesText(bottles)}` : ''}.`;
  if (dropped <= 0 || count < CATALOGUE_MAX) return done;
  return `${done} ${dropped} ${dropped > 1 ? 'vins du fichier n\'ont pas pu être gardés' : 'vin du fichier n\'a pas pu être gardé'} : l'inventaire en garde ${CATALOGUE_MAX} au plus.`;
}

const theWines = (n) => (n === 1 ? 'le vin' : `les ${winesText(n)}`);

export function replaceQuestion({ have = 0, coming = 0, counted = 0, haveCounts = false } = {}) {
  const by = coming > CATALOGUE_MAX
    ? `les ${CATALOGUE_MAX} premiers vins du fichier (sur ${coming} : l'inventaire en garde ${CATALOGUE_MAX} au plus)`
    : `${theWines(coming)} du fichier`;
  const counts = counted ? 'Les nombres de bouteilles seront ceux du fichier. '
    : haveCounts ? 'Ce fichier n\'indique aucun nombre de bouteilles : ceux de votre inventaire seront effacés. ' : '';
  return `Remplacer ${theWines(have)} de votre inventaire par ${by} ? ${counts}Les bouteilles rangées dans la cave ne sont pas touchées.`;
}

function withGuessedCounts(sheet, guessedSheet) {
  const guessed = new Map((guessedSheet?.columns || []).map((c) => [c.index, c.role]));
  const taken = new Set((sheet.columns || []).map((c) => c.role).filter((r) => STOCK_ROLES.includes(r)));
  return { ...sheet, columns: (sheet.columns || []).map((c) => {
    const g = guessed.get(c.index);
    if (c.role || !STOCK_ROLES.includes(g) || taken.has(g)) return c;
    taken.add(g);
    return { ...c, role: g };
  }) };
}

export function withGuessedSheets(plan, guess) {
  const guessed = planSheets(guess);
  const sheets = planSheets(plan).map((s, i) => (!guessed[i] ? s : s.use ? { ...withGuessedCounts(s, guessed[i]), history: !!guessed[i].history } : { ...guessed[i], use: false }));
  return { sheets: withoutHistory(sheets), nomKeys: planNomKeys(plan) };
}

export function columnSamples(sheets, plan, source, max = 3) {
  const out = [];
  const ordered = [...planSheets(plan)].sort((a, b) => Number(!!b.use) - Number(!!a.use));
  for (const s of ordered) {
    const c = (s.columns || []).find((x) => sourceOf(x) === source);
    const rows = c && Number.isInteger(s.headerRow) ? sheets?.[s.index]?.rows : null;
    if (!Array.isArray(rows)) continue;
    for (const row of rows.slice(s.headerRow + 1)) {
      const v = cellText(Array.isArray(row) ? row[c.index] : '');
      if (v && !out.includes(v)) out.push(v);
      if (out.length >= max) return out;
    }
  }
  return out;
}

const COUNT_MAX = 99999;

export function stockCount(entry) {
  const q = entry?.quantite;
  return q === '' || q == null || !/^\d+$/.test(String(q)) ? null : Number(q);
}

export function nextCount(entry, delta) {
  return String(clamp((stockCount(entry) ?? 0) + delta, 0, COUNT_MAX));
}

export function stockSummary(list) {
  const wines = Array.isArray(list) ? list : [];
  let bottles = 0, out = 0, unknown = 0;
  for (const e of wines) {
    const n = stockCount(e);
    if (n === null) unknown++;
    else if (n === 0) out++;
    else bottles += n;
  }
  return { wines: wines.length - out, bottles, out, unknown };
}

export function stockSplit(list, text) {
  if (!Array.isArray(list)) return { main: [], out: [] };
  if (words(text).join('').length >= SEARCH_MIN) return { main: searchCatalogue(list, text, Infinity), out: [] };
  return { main: list.filter((e) => stockCount(e) !== 0), out: list.filter((e) => stockCount(e) === 0) };
}

export function stockRow(entry, fiche) {
  const f = normalizeFiche(fiche);
  const detail = ['millesime', 'appellation', 'region'].filter((k) => isFieldVisible(f, k)).map((k) => fieldValue(entry, k)).filter(Boolean);
  const n = stockCount(entry);
  return { title: displayName(f, entry) || fieldValue(entry, 'nom'), detail: detail.join(' · '), count: n === null ? '' : String(n) };
}

const isStandardBottle = (v) => /^(75cl|0[.,]75l|750ml|bouteille|btl|btle)$/.test(norm(v).replace(/\s+/g, ''));

export function stockLine(entry, fiche) {
  const f = normalizeFiche(fiche);
  const shown = new Set(visibleFields(f).map((x) => x.key));
  const value = (k) => (shown.has(k) ? fieldValue(entry, k) : '');
  const parts = f.nom.map(value).filter(Boolean);
  const appellation = value('appellation');
  const head = parts.join(NAME_SEPARATOR) || appellation || fieldValue(entry, 'nom');
  const customs = f.fields.filter((x) => isCustomKey(x.key) && !f.nom.includes(x.key)).map((x) => value(x.key)).filter((v) => v && !isStandardBottle(v));
  const n = stockCount(entry);
  return {
    id: entry?.id,
    title: [head, value('millesime')].filter(Boolean).join(' '),
    detail: [...(parts.length ? [appellation] : []), ...customs].filter(Boolean).join(' · '),
    count: n === null ? '' : String(n),
    couleur: fieldValue(entry, 'couleur'),
  };
}

const byLabel = (a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base', numeric: true });

export function stockGroups(entries, fiche) {
  const f = normalizeFiche(fiche);
  const groups = new Map();
  for (const e of Array.isArray(entries) ? entries : []) {
    if (!isPlainObject(e)) continue;
    const name = fieldValue(e, 'nom');
    const key = flat(name);
    if (!groups.has(key)) groups.set(key, { name: name || 'Sans nom', rows: [], bottles: 0 });
    const g = groups.get(key), line = stockLine(e, f);
    g.rows.push(line);
    g.bottles += Number(line.count || 0);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, wines: g.rows.length, rows: g.rows.sort((a, b) => byLabel(a.title, b.title) || byLabel(a.detail, b.detail)) }))
    .sort((a, b) => byLabel(a.name, b.name));
}

export function stockDetail(entry, fiche) {
  const f = normalizeFiche(fiche);
  return { ...stockRow(entry, f), couleur: fieldValue(entry, 'couleur'), rows: ficheRows(f, entry) };
}
