import { openStore } from './db.js';
import { lastLaunchedVersion, needsSnapshot, realRecordCount, DAY_MS, shouldResetDemoToVerdelot, DEFAULT_CONFIG, needsLegacyConfig, LEGACY_CONFIG, backupReminderDue, isNewerVersion, readStoredConfig, announcementDue } from './lib.js';
import { catalogueCount, catalogueLoaded, loadCatalogue } from './catalogue.js';
import { BACKUP_KEY, REMINDER_KEY, VERSION_KEY, copiesInfo, exportData, loadCopiesInfo, lsGet, lsSet, setStorageProtected, takeCopy } from './backup.js';
import { DEV, UNDO_CONFIG_KEY, config, deleteRecord, persist, records, saveRecord, setStore, store, writeConfig } from './data.js';
import { clearDemo, seedDemo, upgradeCases } from './demo.js';
import './ficheditor.js';
import { showCatalogue } from './import.js';
import './inventaire.js';
import './layout.js';
import { showWelcome } from './menu.js';
import { applyVisibility, camera, frame, hero, heroAnim, last, rebuildBottles, view } from './scene.js';
import { selectSlot, tapSlot } from './sheet.js';
import { offerUndoAction } from './undo.js';
import { checkForUpdate } from './updates.js';
import { APP_VERSION, EXCEL_NOTICE_KEY, WELCOME_KEY, ask, choose, hasFlag, setFlag, toast } from './util.js';

if (new URLSearchParams(location.search).has('debug')) window.__cave = { tapSlot, selectSlot, saveRecord, deleteRecord, get store() { return store; }, records, view, hero, camera, get heroAnim() { return heroAnim; } };
function announceExcel() {
  choose('Nouveau : vous pouvez importer votre liste de vins depuis Excel. Elle servira à remplir vos fiches plus vite.', { ok: 'Importer mon Excel', cancel: 'Plus tard' }).then((answer) => {
    setFlag(EXCEL_NOTICE_KEY);
    if (answer === 'ok') showCatalogue();
    else toast('Vous le retrouverez dans le menu, « Mes données »');
  });
}
(async function start() {
  try {
    setStore(await openStore());
    for (const b of await store.getAll()) if (!b.vide) records.set(b.id, b);
  } catch (e) { console.error(e); toast('Stockage indisponible : les fiches ne seront pas enregistrées'); }
  await loadCatalogue();
  let hasStoredConfig = true, storedConfig = null;
  try {

    const { raw } = readStoredConfig((k) => localStorage.getItem(k));
    hasStoredConfig = !!raw; storedConfig = raw ? JSON.parse(raw) : null;
  } catch { }
  const all = [...records.values()];

  await loadCopiesInfo();
  const lastVersion = lastLaunchedVersion(lsGet(VERSION_KEY), copiesInfo);
  let copyOk = true;
  if (store && needsSnapshot(lastVersion, APP_VERSION, realRecordCount(all))) {
    toast('Copie de sécurité de vos bouteilles…');
    copyOk = await takeCopy({ raison: 'version', de: lastVersion, vers: APP_VERSION }, storedConfig || config, all);
    if (!copyOk && Date.now() - Number(lsGet(BACKUP_KEY) || 0) < DAY_MS) copyOk = true;
    if (!copyOk) {
      ask('La copie de sécurité d\'avant la mise à jour n\'a pas pu être faite (le téléphone manque peut-être de place). Vos bouteilles ne sont pas touchées. Faites une sauvegarde en fichier : la mise à jour se terminera au prochain lancement.',
        'Sauvegarder', 'Plus tard').then((yes) => { if (yes) exportData(); });
    }
  }
  if (copyOk) lsSet(VERSION_KEY, APP_VERSION);
  if (store && shouldResetDemoToVerdelot(storedConfig, all)) {

    let configSaved = false;
    try {
      writeConfig({ ...DEFAULT_CONFIG, nom: config.nom });
      localStorage.removeItem('cave-demo');
      configSaved = true;
    } catch { }
    if (configSaved && await persist((st) => st.removeMany(all.map((b) => b.id)))) { location.reload(); return; }
  }
  if (needsLegacyConfig(hasStoredConfig, realRecordCount(all))) {

    try { writeConfig(LEGACY_CONFIG); location.reload(); return; } catch { }
  } else if (!hasStoredConfig && store) {

    try { writeConfig(config); } catch { }
  }

  if (store && !DEV && copyOk && [...records.values()].some((b) => b.demo)) {
    const removed = await clearDemo().catch((e) => { console.error(e); return []; });
    if (removed.length) toast('Bouteilles d\'exemple retirées');
  }
  if (store && records.size && copyOk) await upgradeCases().catch(console.error);
  let demoDone = true; try { demoDone = !!localStorage.getItem('cave-demo'); } catch { }
  if (store && DEV && !records.size && !demoDone) { try { localStorage.setItem('cave-demo', '1'); localStorage.setItem('cave-demo-v4', '1'); } catch { } await seedDemo().catch(console.error); }
  rebuildBottles(); applyVisibility(); requestAnimationFrame(frame);

  let undoCfg = null; try { undoCfg = JSON.parse(sessionStorage.getItem(UNDO_CONFIG_KEY) || 'null'); sessionStorage.removeItem(UNDO_CONFIG_KEY); } catch { }
  if (undoCfg?.previous) offerUndoAction(undoCfg.label || 'Casier retiré', () => { writeConfig(undoCfg.previous); location.reload(); });
  const welcomed = hasFlag(WELCOME_KEY);
  if (!welcomed) showWelcome();
  else if (copyOk && announcementDue({ welcomed, seen: hasFlag(EXCEL_NOTICE_KEY), hasCatalogue: catalogueCount() > 0, loaded: catalogueLoaded() })) announceExcel();
  else if (copyOk && backupReminderDue({ now: Date.now(), lastBackup: lsGet(BACKUP_KEY), lastReminder: lsGet(REMINDER_KEY), realCount: realRecordCount([...records.values()]) })) {
    lsSet(REMINDER_KEY, String(Date.now()));
    const last = lsGet(BACKUP_KEY);
    ask(`Pensez à sauvegarder vos bouteilles : ${last ? 'la dernière sauvegarde date de plus d\'un mois' : 'elles n\'ont encore jamais été sauvegardées'}. La sauvegarde garde vos fiches même si ce téléphone est perdu ou changé.`,
      'Sauvegarder', 'Plus tard').then((yes) => { if (yes) exportData(); });
  }

  navigator.storage?.persist?.().then((ok) => { setStorageProtected(!!ok); }).catch(() => {});
  if (location.search.includes('maj=')) {
    history.replaceState(null, '', './');
    let expected = ''; try { expected = sessionStorage.getItem('cave-maj-attendue') || ''; sessionStorage.removeItem('cave-maj-attendue'); } catch { }
    toast(isNewerVersion(expected, APP_VERSION) ? 'La mise à jour n\'a pas abouti : réessayez avec du réseau' : `Application à jour (version ${APP_VERSION})`);
  }
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) checkForUpdate();
  if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
})();
