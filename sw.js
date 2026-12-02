importScripts('version.js');
const CACHE = `ma-cave-${self.APP_VERSION}`;
const FILES = self.APP_FILES;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const isUpdate = keys.some((k) => k !== CACHE);
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();

    if (isUpdate) setTimeout(refreshOpenPages, 0);
  })());
});

async function refreshOpenPages() {
  const pages = await self.clients.matchAll({ type: 'window' });
  await Promise.all(pages.map(async (page) => {
    const handled = await new Promise((resolve) => {
      const channel = new MessageChannel(), timer = setTimeout(() => resolve(false), 3000);
      channel.port1.onmessage = () => { clearTimeout(timer); resolve(true); };
      page.postMessage({ type: 'nouvelle-version', version: self.APP_VERSION }, [channel.port2]);
    });
    if (!handled) { try { await page.navigate(page.url); } catch { } }
  }));
}

const NETWORK_TIMEOUT = 4000;
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const network = fetch(e.request, { cache: 'no-cache' });

  const keep = !new URL(e.request.url).search;
  e.waitUntil(network.then((res) => keep && res.ok && caches.open(CACHE).then((c) => c.put(e.request, res.clone()))).catch(() => {}));
  e.respondWith((async () => {
    const cached = async () => (await caches.open(CACHE)).match(e.request, { ignoreSearch: true });
    let timer;
    try {
      const res = await Promise.race([network, new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('délai')), NETWORK_TIMEOUT); })]);
      if (res.ok) return res;
      return (await cached()) || res;
    } catch {
      return (await cached()) || Response.error();
    } finally { clearTimeout(timer); }
  })());
});
