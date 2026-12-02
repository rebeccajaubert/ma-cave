// Données : réglage de la cave (dimensions), couleurs de vin, fiches en mémoire et leur enregistrement sur l'appareil.
import { normalizeConfig, DEFAULT_CONFIG, isDevMode, colNumber, colIndex, rackLabel, readStoredConfig } from './lib.js';
import { toast } from './util.js';

// ---------- Configuration (dimensions de la cave, gardées sur l'appareil) ----------
// Seule la clé v5 est écrite. Les anciennes (v4, v3, v2) sont relues et converties par normalizeConfig, jamais
// réécrites ni effacées : une version précédente remise en ligne y retrouve son réglage.
export const CONFIG_KEY = 'cave-config-v5';
/** Réglage d'avant le retrait d'un casier (sessionStorage), pour proposer « Annuler » après le rechargement. */
export const UNDO_CONFIG_KEY = 'cave-config-annuler';

function loadConfig() {
  try { return normalizeConfig(JSON.parse(readStoredConfig((k) => localStorage.getItem(k)).raw || 'null')); }
  catch { return normalizeConfig(DEFAULT_CONFIG); }
}
export const config = loadConfig();
/**
 * Enregistre un réglage complet (normalisé) sur l'appareil. L'exception remonte (stockage bloqué ou plein) : l'appelant
 * la signale et ne change rien à l'écran.
 */
export function writeConfig(cfg) { localStorage.setItem(CONFIG_KEY, JSON.stringify(normalizeConfig(cfg))); }
/** Nom d'un casier : celui tapé, sinon son nom d'origine vu depuis l'entrée (texte brut : esc() avant du HTML). */
export const rackName = (k) => rackLabel(config, k);
/** Numéro de colonne montré à l'utilisateur : depuis l'entrée (casier en long) ou depuis la gauche (en travers). */
export const colNo = (k, c) => (config.racks[k] ? colNumber(config.racks[k], c, config.entree) : c + 1);
/** Inverse de colNo : index de la colonne qui porte le numéro `n`. */
export const colIdx = (k, n) => (config.racks[k] ? colIndex(config.racks[k], n, config.entree) : n - 1);

// ---------- Couleurs de vin ----------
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

// ---------- Fiches : en mémoire, et enregistrées sur l'appareil à chaque modification ----------
export let store = null;                // accès à la base locale (null si le stockage est indisponible)
/** Accès à la base locale, ouvert au démarrage (null si le stockage est indisponible). */
export function setStore(s) { store = s; }
// Mode développement (serveur local ou ?debug) : seul mode où existent les bouteilles d'exemple
export const DEV = isDevMode(location.hostname, location.search);
export const records = new Map();       // identifiant d'emplacement -> fiche
export const bottleAt = (id) => { const b = records.get(id); return b && !b.vide ? b : null; };
export const allBottles = () => [...records.values()].filter((b) => !b.vide);

/**
 * Exécute une écriture sur la base locale. Renvoie true si on peut poursuivre (écriture réussie,
 * ou stockage indisponible : la modification vit alors le temps de la séance, l'utilisateur est prévenu).
 * Renvoie false si l'écriture a échoué : l'appelant ne doit alors RIEN changer à l'écran ni en mémoire.
 */
export async function persist(op) {
  if (!store) { toast('Stockage indisponible : cette modification ne sera pas conservée à la fermeture'); return true; }
  try { await op(store); return true; }
  catch (e) { console.error(e); toast('Enregistrement impossible (espace plein ou stockage bloqué)'); return false; }
}
/** Message de succès ; sans stockage, dit honnêtement que la modification ne sera pas conservée. */
export const saved = (msg) => toast(store ? msg : 'Gardé jusqu\'à la fermeture de l\'app seulement (stockage indisponible)');
/** Enregistre une fiche : d'abord sur l'appareil, puis en mémoire (jamais l'inverse). */
export async function saveRecord(b) { const ok = await persist((s) => s.put(b)); if (ok) records.set(b.id, b); return ok; }
/** Supprime une fiche : d'abord sur l'appareil, puis en mémoire. */
export async function deleteRecord(id) { const ok = await persist((s) => s.remove(id)); if (ok) records.delete(id); return ok; }
/** Écrit et supprime plusieurs fiches dans UNE transaction, puis met la mémoire à jour (tout ou rien). */
export async function persistBatch(puts, removes) {
  const ok = await persist((s) => s.batch(puts, removes));
  if (ok) { for (const id of removes) records.delete(id); for (const b of puts) records.set(b.id, b); }
  return ok;
}
