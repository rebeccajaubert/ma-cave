import { openCatalogue } from './db.js';
import { catalogueToKeep, mergeCatalogue, searchCatalogue, warmCatalogueIndex } from './lib.js';

const LOAD_TIMEOUT_MS = 3000;

let list = Object.freeze([]);
let loaded = false;
let opening = null;
let queue = Promise.resolve();

function store() {
  opening ||= openCatalogue().catch((e) => { opening = null; throw e; });
  return opening;
}

function setList(next) {
  list = Object.freeze(next.map((e) => Object.freeze(e)));
  const current = list;
  (globalThis.requestIdleCallback || ((f) => setTimeout(f, 0)))(() => warmCatalogueIndex(current));
}

function inTurn(task, failed) {
  const run = queue.then(() => (loaded ? task() : failed)).catch((e) => { console.error(e); opening = null; return failed; });
  queue = run;
  return run;
}

export async function loadCatalogue() {
  let timer;
  const timeout = new Promise((res) => { timer = setTimeout(() => res(null), LOAD_TIMEOUT_MS); });
  try {
    const read = (async () => catalogueToKeep(await (await store()).getAll()))();
    const entries = await Promise.race([read, timeout]);
    if (entries) { setList(entries); loaded = true; }
    else console.error(new Error('Catalogue : chargement trop long'));
  } catch (e) {
    console.error(e);
    opening = null;
  } finally {
    clearTimeout(timer);
  }
}

export function catalogueLoaded() {
  return loaded;
}

export function getCatalogue() {
  return list;
}

export function catalogueBackupPart() {
  return loaded ? { catalogue: list } : {};
}

export function catalogueCount() {
  return list.length;
}

export function findInCatalogue(text, limit) {
  return searchCatalogue(list, text, limit);
}

export function addToCatalogue(entries) {
  return inTurn(async () => {
    const clean = catalogueToKeep(entries) || [];
    const merged = mergeCatalogue(list, clean);
    const fresh = merged.list.slice(list.length);
    const byId = new Map(merged.list.map((e) => [e.id, e]));
    const updated = merged.enriched.map((id) => byId.get(id));
    const previous = merged.enriched.map((id) => list.find((e) => e.id === id));
    if (fresh.length || updated.length) await (await store()).putMany([...updated, ...fresh]);
    setList(merged.list);
    return { added: merged.added, dropped: merged.dropped, enriched: merged.enriched.length, previous };
  }, null);
}

export function updateCatalogue(entries) {
  return inTurn(async () => {
    const clean = catalogueToKeep(entries) || [];
    const byId = new Map(clean.map((e) => [e.id, e]));
    const changed = list.filter((e) => byId.has(e.id)).map((e) => byId.get(e.id));
    if (!changed.length) return true;
    await (await store()).putMany(changed);
    setList(list.map((e) => byId.get(e.id) || e));
    return true;
  }, false);
}

export function removeFromCatalogue(ids) {
  return inTurn(async () => {
    const gone = new Set(ids);
    if (!list.some((e) => gone.has(e.id))) return true;
    await (await store()).removeMany([...gone]);
    setList(list.filter((e) => !gone.has(e.id)));
    return true;
  }, false);
}

export function replaceCatalogue(next) {
  return inTurn(async () => {
    const clean = catalogueToKeep(next);
    if (!clean) return false;
    await (await store()).replaceAll(clean);
    setList(clean);
    return true;
  }, false);
}

export function clearCatalogue() {
  return replaceCatalogue([]);
}
