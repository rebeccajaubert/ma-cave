import { normalizeConfig, DEFAULT_CONFIG, isDevMode, colNumber, colIndex, rackLabel, readStoredConfig } from './lib.js';
import { toast } from './util.js';

export const CONFIG_KEY = 'cave-config-v5';
export const UNDO_CONFIG_KEY = 'cave-config-annuler';

function loadConfig() {
  try { return normalizeConfig(JSON.parse(readStoredConfig((k) => localStorage.getItem(k)).raw || 'null')); }
  catch { return normalizeConfig(DEFAULT_CONFIG); }
}
export const config = loadConfig();
export function writeConfig(cfg) { localStorage.setItem(CONFIG_KEY, JSON.stringify(normalizeConfig(cfg))); }
export const rackName = (k) => rackLabel(config, k);
export const colNo = (k, c) => (config.racks[k] ? colNumber(config.racks[k], c, config.entree) : c + 1);
export const colIdx = (k, n) => (config.racks[k] ? colIndex(config.racks[k], n, config.entree) : n - 1);

export const TYPES = {
  rouge: { nom: 'Rouge', verre: 0x14220e, capsule: 0x6e1020, css: '#8e1b2e' },
  blanc: { nom: 'Blanc', verre: 0x7f8f30, capsule: 0xc9a94a, css: '#c9b23a' },
  rose: { nom: 'Rosé', verre: 0xe0998f, capsule: 0xe9c2bc, css: '#e79a94' },
  bulles: { nom: 'Champagne', verre: 0x2a4a1e, capsule: 0xc8a23a, css: '#4f7a3a' },
  liquoreux: { nom: 'Liquoreux', verre: 0xb37c1c, capsule: 0xb8862b, css: '#c98a22' },
  autre: { nom: 'Autre', verre: 0x3a2716, capsule: 0x2a2a2a, css: '#5a4030' },
};
export const typeOf = (b) => TYPES[b?.couleur] || TYPES.rouge;
export const UNKNOWN_GLASS = 0x14220e;

export let store = null;
export function setStore(s) { store = s; }

export const DEV = isDevMode(location.hostname, location.search);
export const records = new Map();
export const bottleAt = (id) => { const b = records.get(id); return b && !b.vide ? b : null; };
export const allBottles = () => [...records.values()].filter((b) => !b.vide);

export async function persist(op) {
  if (!store) { toast('Stockage indisponible : cette modification ne sera pas conservée à la fermeture'); return true; }
  try { await op(store); return true; }
  catch (e) { console.error(e); toast('Enregistrement impossible (espace plein ou stockage bloqué)'); return false; }
}
export const saved = (msg) => toast(store ? msg : 'Gardé jusqu\'à la fermeture de l\'app seulement (stockage indisponible)');
export async function saveRecord(b) { const ok = await persist((s) => s.put(b)); if (ok) records.set(b.id, b); return ok; }
export async function deleteRecord(id) { const ok = await persist((s) => s.remove(id)); if (ok) records.delete(id); return ok; }
export async function persistBatch(puts, removes) {
  const ok = await persist((s) => s.batch(puts, removes));
  if (ok) { for (const id of removes) records.delete(id); for (const b of puts) records.set(b.id, b); }
  return ok;
}
