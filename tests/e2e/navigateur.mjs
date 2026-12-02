// Outils des tests de bout en bout : un serveur de fichiers, Chrome sans écran, et un petit client du protocole
// DevTools (CDP). Aucune dépendance : le WebSocket est celui de Node (22 et plus).
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const TIMEOUT = 30000;   // délai maximal d'une réponse de Chrome ou d'un rechargement
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };

/** Chrome ou Chromium : la variable CHROME_BIN, sinon les emplacements habituels (Mac, Linux). null s'il n'y en a pas. */
export function findChrome() {
  const candidates = [process.env.CHROME_BIN, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return candidates.find((p) => p && existsSync(p)) || null;
}

/** Sert les fichiers de l'app (le dossier du dépôt) sur un port libre de localhost : un contexte sûr, comme le vrai site. */
export function serve() {
  const server = http.createServer(async (req, res) => {
    try {
      const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
      // Page vide : sert à préparer le stockage d'un téléphone AVANT que l'app ne démarre
      if (path === '/vide') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><title>vide</title>'); return; }
      const file = join(ROOT, path.endsWith('/') ? `${path}index.html` : path);
      if (!file.startsWith(ROOT)) throw new Error('hors du dépôt');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body);
    } catch { res.writeHead(404); res.end('introuvable'); }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` })));
}

/** Client minimal du protocole DevTools, sur une session (une page) de Chrome. */
class Page {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.loads = []; this.logs = []; this.session = null; }
  send(method, params = {}, sessionId = this.session) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      // Aucune attente sans fin : un Chrome qui ne répond plus fait échouer le test, il ne le bloque pas
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`${method} : pas de réponse en ${TIMEOUT / 1000} s`)); }, TIMEOUT);
      this.pending.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); }, method });
      try { this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); }
      catch (e) { this.pending.delete(id); clearTimeout(timer); reject(e); }   // connexion déjà fermée : on échoue tout de suite
    });
  }
  /** Ce qui attend en ce moment (pour dire où un test s'est figé). */
  debug() { return `requêtes en attente : ${[...this.pending.values()].map((p) => p.method).join(', ') || 'aucune'} · rechargements attendus : ${this.loads.length}`; }
  /** La connexion est tombée (Chrome fermé ou planté) : tout ce qui attendait échoue tout de suite. */
  failAll(error) {
    for (const p of this.pending.values()) p.reject(error); this.pending.clear();
    for (const l of this.loads.splice(0)) l.reject(error);
  }
  onMessage(data) {
    const m = JSON.parse(data);
    if (m.id) {
      const p = this.pending.get(m.id); this.pending.delete(m.id);
      if (m.error) p?.reject(new Error(`${p.method} : ${m.error.message}`)); else p?.resolve(m.result);
    } else if (m.method === 'Page.loadEventFired') { for (const l of this.loads.splice(0)) l.resolve(); }
    else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(m.params.type)) this.logs.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    else if (m.method === 'Runtime.exceptionThrown') this.logs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  }
  /** Promesse résolue au prochain chargement de la page (à créer AVANT l'action qui recharge). */
  nextLoad() {
    return new Promise((resolve, reject) => {
      const entry = { resolve: () => { clearTimeout(timer); resolve(); }, reject: (e) => { clearTimeout(timer); reject(e); } };
      const timer = setTimeout(() => { this.loads.splice(this.loads.indexOf(entry), 1); reject(new Error(`la page ne s'est pas rechargée en ${TIMEOUT / 1000} s`)); }, TIMEOUT);
      this.loads.push(entry);
    });
  }
  async goto(url, { ready = true } = {}) { const loaded = this.nextLoad(); await this.send('Page.navigate', { url }); await loaded; if (ready) await this.ready(); }
  /** Un vrai clic de souris à (x, y) : l'app le reçoit comme un toucher sur la maquette. */
  async click(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    for (const type of ['mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  }
  /** Évalue une fonction (ou une expression) dans la page et renvoie son résultat ; `args` doivent être sérialisables. */
  async run(fn, ...args) {
    const expression = typeof fn === 'function' ? `(${fn})(...${JSON.stringify(args)})` : fn;
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`Dans la page : ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  }
  /** Attend que l'app ait fini de démarrer (base ouverte et vue d'ensemble affichée). */
  async ready(timeout = 20000) {
    const t0 = Date.now();
    for (;;) {
      const ok = await this.run('!!(window.__cave?.store && document.getElementById("hint")?.textContent)').catch(() => false);
      if (ok) return;
      if (Date.now() - t0 > timeout) throw new Error('L\'app n\'a pas fini de démarrer');
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  /** Lance `trigger` (une fonction de la page qui provoque un rechargement), attend le rechargement puis le démarrage. */
  async reloadBy(trigger, ...args) {
    const loaded = this.nextLoad();
    await this.run(`setTimeout(() => (${trigger})(...${JSON.stringify(args)}), 0); 'ok'`);
    await loaded; await this.ready();
  }
}

/**
 * Lance Chrome sans écran, au format iPhone (375 × 812), et renvoie la page et de quoi tout fermer.
 * @returns {Promise<{page: Page, close: () => Promise<void>, kill: () => void}>}
 */
export async function launch(chromePath) {
  const dir = mkdtempSync(join(tmpdir(), 'ma-cave-e2e-'));
  const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--mute-audio',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'];
  const proc = spawn(chromePath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const cleanup = async () => { proc.kill('SIGKILL'); await new Promise((r) => setTimeout(r, 200)); try { rmSync(dir, { recursive: true, force: true }); } catch { /* verrou : sans importance */ } };
  let ws, page;
  try {
    const wsUrl = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Chrome n\'a pas démarré')), 30000); let buf = '';
      proc.stderr.on('data', (d) => { buf = (buf + d).slice(-4000); const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) { clearTimeout(timer); resolve(m[1]); } });
      proc.on('exit', () => { clearTimeout(timer); reject(new Error('Chrome s\'est arrêté : ' + buf.slice(-300))); });
    });
    ws = new WebSocket(wsUrl); page = new Page(ws);
    ws.addEventListener('message', (e) => page.onMessage(e.data));
    ws.addEventListener('close', () => page.failAll(new Error('Chrome a fermé la connexion')));
    await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', () => reject(new Error('connexion à Chrome impossible'))); });
    const { targetId } = await page.send('Target.createTarget', { url: 'about:blank' }, null);
    page.session = (await page.send('Target.attachToTarget', { targetId, flatten: true }, null)).sessionId;
  } catch (e) { try { ws?.close(); } catch { /* déjà fermé */ } await cleanup(); throw e; }   // Chrome ne reste jamais ouvert
  await page.send('Page.enable'); await page.send('Runtime.enable');
  await page.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
  // E2E_CPU=4 : processeur 4 fois plus lent, pour éprouver les attentes comme sur un serveur plus lent
  if (Number(process.env.E2E_CPU) > 1) await page.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.E2E_CPU) });
  const close = async () => { try { ws.close(); } catch { /* déjà fermé */ } await cleanup(); };
  // Chrome ne survit jamais à Node, même si un test plante ou est interrompu
  process.once('exit', () => { try { proc.kill('SIGKILL'); } catch { /* déjà arrêté */ } try { rmSync(dir, { recursive: true, force: true }); } catch { /* verrou */ } });
  return { page, close, kill: () => proc.kill('SIGKILL') };
}
