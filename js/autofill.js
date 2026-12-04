import { getApiKey, scanLabel, scanErrorMessage, readVoice, testApiKey, clearApiKey } from './scan.js';
import { corrListHtml, esc, fillableFields, fillMessage, memoryRows, mergeVoice, pickSet } from './lib.js';
import { bottleAt } from './data.js';
import { draftPhoto, hideSuggest, newScanToken, openSheet, prefillFromKnown, scanToken, setChip } from './sheet.js';
import { $ } from './util.js';
import { correctOut, getMemory, preloadDict, showCorrections } from './corrections.js';
import { getFiche } from './fiche.js';

const PHOTO_STANDARD = ['millesime', 'appellation', 'region', 'cepage'];
const scanFields = (fields) => ['nom', ...fields.standard.filter((k) => PHOTO_STANDARD.includes(k))];
const scanValues = (out, fields) => [
  ...scanFields(fields).map((k) => [k, out[k]]),
  ...fields.custom.map((c) => [`champ_${c.key}`, out.champs?.[c.key]]),
];

function applyScan(form, out, fields) {
  let n = 0; const set = {};
  hideSuggest();
  for (const [k, v] of scanValues(out, fields)) {
    const el = form.elements[k]; if (el && v && !el.value.trim()) { el.value = v; set[k] = String(v); n++; }
  }
  if (out.couleur && !form.dataset.colorTouched && !bottleAt(form.dataset.id)) { setChip(out.couleur); n++; }
  return { n, set };
}
export async function runScan() {
  const form = $('form'), key = getApiKey();
  if (!form || !draftPhoto || !key) return;
  if (form.dataset.scanning) return;
  form.dataset.scanning = '1';
  const scanBtn = form.querySelector('[data-act=scan]'); if (scanBtn) scanBtn.disabled = true;
  const token = newScanToken(), id = form.dataset.id, status = $('scanStatus');
  const say = (cls, text) => { status.className = 'scan ' + cls; status.textContent = text; };
  say('busy', 'Lecture de l\'étiquette…');
  preloadDict();
  const fields = fillableFields(getFiche());
  try {
    const out = await scanLabel({ dataUrl: draftPhoto, apiKey: key, fields });
    const gone = () => { const f = $('form'); return token !== scanToken || !f || f.dataset.id !== id; };
    if (gone()) return;

    const notes = await correctOut(out, scanFields(fields).filter((k) => $('form').elements[k] && !$('form').elements[k].value.trim()), id);
    if (gone()) return;
    const f = $('form'), { n, set } = applyScan(f, out, fields);
    const corrected = showCorrections(f, pickSet(notes, set));
    if (!n) {
      const read = scanValues(out, fields).some(([, v]) => v);
      return read ? say('ok', 'Étiquette lue : vos saisies ont été conservées.') : say('err', 'Rien de lisible trouvé sur la photo : saisissez les informations à la main.');
    }
    prefillFromKnown(f);
    say('ok', fillMessage('photo', corrected));
  } catch (e) {
    console.error(e);
    if (token === scanToken && $('form')) say('err', scanErrorMessage(e));
  } finally {
    delete form.dataset.scanning; if (scanBtn) scanBtn.disabled = false;
  }
}

export let voice = null;
const VOICE_MAX_S = 60;

const PHOTO_ACTS = '[data-act=photo], [data-act=scan], [data-act=nophoto]';
const listOf = (s) => (s ? s.split(',').filter(Boolean) : []);
export function markHand(form, name) { const h = listOf(form.dataset.hand); if (!h.includes(name)) { h.push(name); form.dataset.hand = h.join(','); } }

export const canRecord = () => !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

function revealVoiceZone() { if ($('voiceZone')) showVoiceZone($('voiceText')?.value || ''); }

export function showVoiceZone(text, hint = '', { hidden = false, noResult = false } = {}) {
  const zone = $('voiceZone'); if (!zone) return;
  zone.hidden = hidden;
  zone.innerHTML = `${hint ? `<p class="help">${esc(hint)}</p>` : ''}
    <label class="field">${noResult ? 'Voici ce que j\'ai compris :' : 'J\'ai compris :'}<textarea id="voiceText" rows="3" ${noResult ? 'readonly' : ''} placeholder="Château Talbot 2016, Saint-Julien, j'en ai six…"></textarea></label>
    ${noResult ? '<p class="help">Vous pouvez réessayer en touchant de nouveau « Reparler », ou remplir la fiche à la main.</p>' : ''}
    <div class="btns"${noResult ? ' hidden' : ''}><button type="button" class="btn primary" data-act="voice-text">Remplir la fiche</button></div>`;
  $('voiceText').value = text;
  const lbl = $('voiceBtn')?.querySelector('.lbl'); if (lbl && text) lbl.textContent = 'Reparler';
}
function tickVoice() {
  if (!voice) return;
  const s = Math.floor((Date.now() - voice.started) / 1000), btn = $('voiceBtn');
  if (s >= VOICE_MAX_S) { stopVoice(true); return; }
  $('form')?.querySelectorAll(PHOTO_ACTS).forEach((b) => { b.disabled = true; });
  if (btn) { btn.classList.add('rec'); btn.querySelector('.ico').textContent = '■'; btn.querySelector('.lbl').textContent = `J'ai fini (${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')})`; }
}
export async function startVoice() {
  const form = $('form'); if (!form || voice || form.dataset.scanning) return;
  if (!canRecord()) {
    return showVoiceZone($('voiceText')?.value || '', 'Touchez le champ ci-dessous puis le micro du clavier pour dicter, ou écrivez.');
  }
  const token = scanToken, id = form.dataset.id;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) {
    return showVoiceZone($('voiceText')?.value || '', e?.name === 'NotAllowedError'
      ? 'Le micro n\'est pas autorisé : touchez « Autoriser » quand l\'iPhone le demande, ou dictez avec le micro du clavier ci-dessous.'
      : 'Micro indisponible : touchez le champ ci-dessous puis le micro du clavier pour dicter, ou écrivez.');
  }

  if (token !== scanToken || $('form')?.dataset.id !== id || voice) { stream.getTracks().forEach((t) => t.stop()); return; }
  const type = ['audio/mp4', 'audio/webm', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t));
  let rec;
  try { rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined); } catch (e) {
    console.error(e); stream.getTracks().forEach((t) => t.stop());
    return showVoiceZone($('voiceText')?.value || '', 'Enregistrement impossible : touchez le champ ci-dessous puis le micro du clavier pour dicter.');
  }
  const v = { rec, stream, chunks: [], started: Date.now(), token, send: false };
  rec.ondataavailable = (e) => { if (e.data?.size) v.chunks.push(e.data); };
  rec.onstop = () => {
    v.stream.getTracks().forEach((t) => t.stop());
    if (voice === v) {
      voice = null; clearInterval(v.timer); resetVoiceBtn();
      if (v.token === scanToken && $('form')) voiceError('L\'enregistrement a été interrompu : touchez « Parler » pour recommencer, ou écrivez ci-dessous.');
      return;
    }
    if (!v.send) return;
    const blob = new Blob(v.chunks, { type: rec.mimeType || type || 'audio/mp4' });
    if (!blob.size) { if (v.token === scanToken && $('form')) voiceError(scanErrorMessage({ kind: 'empty' })); return; }
    const fr = new FileReader();
    fr.onerror = () => { if (v.token === scanToken && $('form')) voiceError('L\'enregistrement n\'a pas pu être lu : réessayez, ou écrivez ci-dessous.'); };
    fr.onload = () => {
      const m = /^data:([^;,]+)[^,]*;base64,(.*)$/.exec(String(fr.result));
      if (m && v.token === scanToken) runVoice({ audio: { mimeType: m[1], data: m[2] } });
    };
    fr.readAsDataURL(blob);
  };
  voice = v; rec.start(); v.timer = setInterval(tickVoice, 1000); tickVoice();
  const st = $('scanStatus'); if (st) { st.className = 'scan busy'; st.textContent = 'Je vous écoute… touchez « J\'ai fini » quand c\'est dit.'; }
}
export function stopVoice(send) {
  if (!voice) return;
  const v = voice; voice = null; clearInterval(v.timer); v.send = send;
  try { if (v.rec.state !== 'inactive') v.rec.stop(); else v.stream.getTracks().forEach((t) => t.stop()); } catch { v.stream.getTracks().forEach((t) => t.stop()); }
  if (!send) v.stream.getTracks().forEach((t) => t.stop());
  resetVoiceBtn();
  const st = $('scanStatus'); if (send && st) { st.className = 'scan busy'; st.textContent = 'Envoi de ce que vous avez dit…'; }
}
function resetVoiceBtn() {
  $('form')?.querySelectorAll(PHOTO_ACTS).forEach((b) => { b.disabled = false; });
  const btn = $('voiceBtn');
  if (btn) { btn.classList.remove('rec'); btn.querySelector('.ico').textContent = '🎤'; btn.querySelector('.lbl').textContent = $('voiceText')?.value ? 'Reparler' : 'Parler'; }
}
function voiceError(msg) {
  const st = $('scanStatus'); if (st) { st.className = 'scan err'; st.textContent = msg; }
  if (!$('voiceText')) showVoiceZone(''); else revealVoiceZone();
}
export async function runVoice({ audio, text }) {
  const form = $('form'), key = getApiKey();
  if (!form || !key) return;
  if (form.dataset.scanning) {
    for (let i = 0; i < 120 && $('form') === form && form.dataset.scanning; i++) await new Promise((r) => setTimeout(r, 250));
    if ($('form') !== form || form.dataset.scanning) return;
  }
  const before = audio ? ($('voiceText')?.value || '').trim() : '';
  if (!audio && !String(text).trim()) { showVoiceZone('', 'Écrivez ou dictez quelques mots sur la bouteille, puis touchez « Remplir la fiche ».'); return; }
  form.dataset.scanning = '1';
  const btns = form.querySelectorAll('[data-act=voice], [data-act=voice-text], [data-act=scan]'); btns.forEach((b) => { b.disabled = true; });
  const token = newScanToken(), id = form.dataset.id, status = $('scanStatus');
  const say = (cls, msg) => { status.className = 'scan ' + cls; status.textContent = msg; };
  say('busy', 'Je remplis la fiche…');
  preloadDict();
  try {
    const out = await readVoice({ audio, text, before, apiKey: key, year: new Date().getFullYear(), fields: fillableFields(getFiche()) });
    const gone = () => { const f = $('form'); return token !== scanToken || !f || f.dataset.id !== id; };
    if (gone()) return;
    const heard = audio ? [before, out.transcription].filter(Boolean).join(' ') : String(text);
    showVoiceZone(heard, '', { hidden: !!audio });
    const fields = [...$('form').elements].filter((el) => el.name && el.type !== 'hidden' && el.type !== 'submit').map((el) => el.name).concat('couleur');

    const hand = listOf($('form').dataset.hand);
    const notes = await correctOut(out, fields.filter((k) => !hand.includes(k) && !k.startsWith('champ_')), id);
    if (gone()) return;
    const f = $('form');

    const { set, auto } = mergeVoice(out, { hand: listOf(f.dataset.hand), auto: listOf(f.dataset.auto), fields });
    hideSuggest();
    for (const [k, val] of Object.entries(set)) {
      if (k === 'couleur') { setChip(val); continue; }
      const el = f.elements[k]; if (!el) continue;
      el.value = val; el.classList.add('filled'); setTimeout(() => el.classList.remove('filled'), 1500);
    }
    f.dataset.auto = auto.join(',');
    const corrected = showCorrections(f, pickSet(notes, set), Object.keys(set).filter((k) => set[k] === ''));
    prefillFromKnown(f);
    if (auto.length) say('ok', fillMessage('voix', corrected));
    else { showVoiceZone(heard, 'Je n\'ai pas trouvé d\'information à ajouter dans la fiche.', { noResult: !!audio }); say('ok', ''); }
  } catch (e) {
    console.error(e);
    if (token === scanToken && $('form')) {
      say('err', scanErrorMessage(e, 'voix'));
      if (!$('voiceText')) showVoiceZone(text || '', 'Vous pouvez aussi dicter avec le micro du clavier ou écrire ci-dessous.'); else revealVoiceZone();
    }
  } finally {

    delete form.dataset.scanning; btns.forEach((b) => { if (!(voice && b.matches(PHOTO_ACTS))) b.disabled = false; });
  }
}

export function showScanSettings(msg = '') {
  const has = !!getApiKey();
  openSheet('Lecture automatique (photo et voix)', `
    <p class="help">Quand vous photographiez une étiquette, ou quand vous décrivez la bouteille à voix haute (« 🎤 Parler »), l'application peut remplir la fiche toute seule : nom, millésime, appellation, nombre de bouteilles… Vous vérifiez, puis vous enregistrez. Elle utilise pour cela l'IA gratuite de Google (Gemini).</p>
    <p class="scan ${has ? 'ok' : ''}" role="status">${esc(msg || (has ? 'Lecture automatique activée.' : 'Lecture automatique non activée.'))}</p>
    <h3>Activer en 3 étapes</h3>
    <p class="help">1. Ouvrez <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> et connectez-vous avec un compte Google.<br>2. Touchez « Create API key » (gratuit, sans carte bancaire).<br>3. Copiez la clé et collez-la ci-dessous.</p>
    <label class="field">Clé Google AI Studio<input id="scanKey" type="text" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" placeholder="${has ? 'Une clé est déjà enregistrée' : 'AIza…'}"></label>
    <div class="btns"><button class="btn primary block" data-act="scan-save">Enregistrer la clé</button><button class="btn" data-act="scan-test">Tester</button>${has ? '<button class="btn danger" data-act="scan-clear">Désactiver</button>' : ''}</div>
    <p class="help"><b>À savoir :</b> la photo, ou ce que vous dites, est envoyé à Google pour être compris. Avec l'offre gratuite, Google peut réutiliser ces contenus pour améliorer ses produits : ne photographiez que des étiquettes, et ne dites que ce qui concerne la bouteille. La clé reste uniquement sur cet appareil et n'apparaît dans aucune sauvegarde.</p>
    ${corrRow()}
    <div class="btns"><button class="btn block" data-act="settings">Retour</button></div>`, true);
}
function corrRow() {
  const n = memoryRows(getMemory()).length;
  if (!n) return '';
  return `<h3>Corrections retenues</h3>
    <p class="help">Quand vous corrigez un nom mal compris, l'application s'en souvient pour la fois suivante.</p>
    <div class="btns"><button class="btn block" data-act="corr-list">Corrections retenues (${n})</button></div>`;
}
export function showCorrectionsList() {
  const rows = memoryRows(getMemory());
  openSheet(`Corrections retenues (${rows.length})`, `
    <p class="help">L'application corrige d'elle-même ces mots mal compris. Touchez « Oublier » si une correction est fausse.</p>
    <div class="list">${corrListHtml(rows)}</div>
    <div class="btns"><button class="btn block" data-act="scan-settings">Retour</button></div>`, true);
}
export async function checkScanKey(key, { keep }) {
  const status = $('sheetBody').querySelector('.scan');
  if (status) { status.className = 'scan busy'; status.textContent = 'Test de la clé en cours…'; }
  $('sheetBody').querySelectorAll('[data-act^="scan-"]').forEach((b) => { b.disabled = true; });
  try { await testApiKey(key); showScanSettings('Clé acceptée par Google : la lecture automatique fonctionne.'); }
  catch (e) {
    if (e.kind === 'key' && keep) clearApiKey();
    showScanSettings(e.kind === 'format' ? 'Réponse inattendue de Google : réessayez plus tard.' : scanErrorMessage(e));
  }
}
