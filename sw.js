// Newest version when online, saved copy when offline. Odds are never cached.
const PREFIX = 'pickcheck-', CACHE = PREFIX + 'v3';
const FILES = ['./', './index.html', './manifest.webmanifest', './src/style.css', './src/app.js', './src/math.js', './src/odds.js', './src/store.js', './src/cloud.js', './src/config.js', './icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
// Gym Log shares this web address, so only clear this app's old copies.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r, r.mode === 'navigate' ? {} : { cache: 'no-cache' }).then(x => { if (x.ok) { const c = x.clone(); e.waitUntil(caches.open(CACHE).then(k => k.put(r, c))); } return x; })
    .catch(async () => (await (await caches.open(CACHE)).match(r, { ignoreSearch: true })) || Response.error()));
});
