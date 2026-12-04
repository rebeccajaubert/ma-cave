const DB_NAME = 'cave-a-vin';
const STORE = 'bouteilles';

export async function openStore() {
  const db = await new Promise((res, rej) => {
    if (!('indexedDB' in globalThis)) return rej(new Error('IndexedDB indisponible'));
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });

  const run = (mode, fn) => new Promise((res, rej) => {
    const tx = db.transaction(STORE, mode);
    const out = fn(tx.objectStore(STORE));
    tx.oncomplete = () => res(out?.result);
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });

  return {
    getAll: () => run('readonly', (s) => s.getAll()),
    put: (rec) => run('readwrite', (s) => s.put(rec)),
    putMany: (list) => run('readwrite', (s) => { for (const b of list) s.put(b); }),
    remove: (id) => run('readwrite', (s) => s.delete(id)),
    removeMany: (ids) => run('readwrite', (s) => { for (const id of ids) s.delete(id); }),
    batch: (puts, removeIds) => run('readwrite', (s) => { for (const id of removeIds) s.delete(id); for (const b of puts) s.put(b); }),
    replaceAll: (list) => run('readwrite', (s) => { s.clear(); for (const b of list) s.put(b); }),
  };
}

export async function openCatalogue() {
  const db = await new Promise((res, rej) => {
    if (!('indexedDB' in globalThis)) return rej(new Error('IndexedDB indisponible'));
    const r = indexedDB.open('cave-catalogue', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('vins', { keyPath: 'id' });
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); res(r.result); };
    r.onerror = () => rej(r.error);
  });

  const run = (mode, fn) => new Promise((res, rej) => {
    const tx = db.transaction('vins', mode);
    const out = fn(tx.objectStore('vins'));
    tx.oncomplete = () => res(out?.result);
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });

  return {
    getAll: () => run('readonly', (s) => s.getAll()),
    putMany: (list) => run('readwrite', (s) => { for (const e of list) s.put(e); }),
    removeMany: (ids) => run('readwrite', (s) => { for (const id of ids) s.delete(id); }),
    replaceAll: (list) => run('readwrite', (s) => { s.clear(); for (const e of list) s.put(e); }),
  };
}

let copiesDb = null;
export async function openCopies() {
  copiesDb ||= new Promise((res, rej) => {
    if (!('indexedDB' in globalThis)) return rej(new Error('IndexedDB indisponible'));
    const r = indexedDB.open('cave-a-vin-copies', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('copies', { keyPath: 'id', autoIncrement: true });
      r.result.createObjectStore('resumes', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  let db;
  try { db = await copiesDb; } catch (e) { copiesDb = null; throw e; }
  const run = (mode, fn) => new Promise((res, rej) => {
    const tx = db.transaction(['copies', 'resumes'], mode);
    let out;
    fn(tx.objectStore('copies'), tx.objectStore('resumes'), (v) => { out = v; });
    tx.oncomplete = () => res(out);
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });
  return {
    summaries: () => run('readonly', (c, r, set) => { r.getAll().onsuccess = (e) => set(e.target.result); }),
    get: (id) => run('readonly', (c, r, set) => { c.get(id).onsuccess = (e) => set(e.target.result); }),
    add: (copy, summary, drop) => run('readwrite', (c, r) => {
      c.add(copy).onsuccess = (e) => {
        r.put({ ...summary, id: e.target.result });
        c.getAllKeys().onsuccess = (k) => { for (const id of drop(k.target.result)) { c.delete(id); r.delete(id); } };
      };
    }),
    trim: (drop) => run('readwrite', (c, r) => {
      c.getAllKeys().onsuccess = (k) => { for (const id of drop(k.target.result)) { c.delete(id); r.delete(id); } };
    }),
  };
}
