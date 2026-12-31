// Réseau d'abord (2,5 s max), sinon la copie gardée : l'appli s'ouvre même sans réseau.
const CACHE = 'ep-v27';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'config.js', 'logic.js', 'catalog.js', 'ui.js', 'chart.js', 'duels.js', 'map.js', 'social.js', 'account.js', 'games.js', 'games-kit.js', 'games-more.js', 'games-crowd.js', 'games-party.js', 'games-words.js', 'store-local.js',
  'store-firebase.js', 'vendor-firebase.js', 'vendor-qrcode.js', 'vendor-leaflet.js', 'vendor-leaflet.css', 'outfit.woff2', 'manifest.webmanifest', 'icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('ep-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = fetch(e.request).then(r => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    net.catch(() => {});
    const late = new Promise(r => setTimeout(r, 2500));
    const fast = await Promise.race([net.catch(() => null), late]);
    return fast || (await cache.match(e.request, { ignoreSearch: true })) || net;
  })());
});

// Toucher une notification ramène dans l'appli, sur le bon message.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const d = e.notification.data || {};
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!all.length) return self.clients.openWindow('./#' + (d.code || ''));
    await all[0].focus();
    all[0].postMessage({ type: 'open', ...d });
  })());
});
