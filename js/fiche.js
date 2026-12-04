import { displayName, isFieldVisible, normalizeFiche } from './lib.js';

export const FICHE_KEY = 'cave-fiche';

let current = null;

function readStored() {
  try { return normalizeFiche(JSON.parse(localStorage.getItem(FICHE_KEY))); } catch { return normalizeFiche(null); }
}

export function getFiche() {
  if (!current) current = readStored();
  return current;
}

export function saveFiche(layout) {
  const fiche = normalizeFiche(layout);
  try { localStorage.setItem(FICHE_KEY, JSON.stringify(fiche)); } catch { return false; }
  current = fiche;
  return true;
}

export function nameOf(b) {
  return displayName(getFiche(), b) || b?.nom || '';
}

export function isShown(key) {
  return isFieldVisible(getFiche(), key);
}
