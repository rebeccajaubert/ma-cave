import { parseId, undoRemoval } from './lib.js';
import { allBottles, persistBatch, records, saved } from './data.js';
import { refresh, reselect, selected } from './sheet.js';
import { $, toast } from './util.js';

let undoTimer = null, undoState = null;
export function offerUndo(message, previous, after = []) {
  undoState = undoState && !undoState.run ? { previous: [...undoState.previous, ...previous], after: [...undoState.after, ...after], count: undoState.count + 1 } : { previous, after, count: 1 };
  $('undoText').textContent = undoState.count > 1 ? `${message} (${undoState.count} actions annulables)` : message;
  $('undo').hidden = false; document.body.classList.add('undo-on');
  clearTimeout(undoTimer); undoTimer = setTimeout(hideUndo, 10000);
}
export function offerUndoAction(message, run) {
  undoState = { run, previous: [], after: [], count: 1 };
  $('undoText').textContent = message;
  $('undo').hidden = false; document.body.classList.add('undo-on');
  clearTimeout(undoTimer); undoTimer = setTimeout(hideUndo, 10000);
}
function hideUndo() { clearTimeout(undoTimer); undoState = null; $('undo').hidden = true; document.body.classList.remove('undo-on'); }
$('undoBtn').onclick = async () => {
  const st = undoState; hideUndo(); if (!st) return;
  if (st.run) { try { await st.run(); } catch (e) { console.error(e); toast('Annulation impossible'); } return; }

  const first = new Map(); for (const b of st.previous) if (!first.has(b.id)) first.set(b.id, b);

  const inPiles = [...first.values()].filter((b) => parseId(b.id).u && !records.has(b.id));
  const others = [...first.values()].filter((b) => !parseId(b.id).u);
  const ok = others.filter((b) => { const now = records.get(b.id); return !now || st.after.some((a) => a === now); });
  if (ok.length < others.length) toast('Certains emplacements ont été réutilisés entre-temps : ils sont gardés tels quels');
  const back = [...ok, ...undoRemoval(allBottles(), inPiles)];
  if (!back.length || !await persistBatch(back, [])) return;
  refresh(); if (selected) reselect(); saved('Annulé : bouteilles remises en place');
};
