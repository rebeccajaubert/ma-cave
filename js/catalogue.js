import { openCatalogue } from './db.js';
import { catalogueToKeep, mergeCatalogue, searchCatalogue } from './lib.js';

let list = Object.freeze([]);
let opening = null;
let queue = Promise.resolve();

function store() {
  opening ||= openCatalogue().catch((e) => { opening = null; throw e; });
  return opening;
}

function setList(next) {
  list = Object.freeze(next);
  searchCatalogue(list, 'ab', 1);
}

function inTurn(task, failed) {
  const run = queue.then(task).catch((e) => { console.error(e); return failed; });
  queue = run;
  return run;
}

export async function loadCatalogue() {
  await inTurn(async () => {
    setList(catalogueToKeep(await (await store()).getAll()) || []);
  }, null);
}

export function getCatalogue() {
  return list;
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
    if (fresh.length) await (await store()).putMany(fresh);
    setList(merged.list);
    return { added: merged.added, dropped: merged.dropped };
  }, null);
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
