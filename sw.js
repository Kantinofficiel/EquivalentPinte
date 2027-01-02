// Chaque version garde une copie complète et cohérente de l'appli : elle s'ouvre tout de suite, même sans réseau.
// À CHAQUE changement du code, augmenter ce numéro : sinon les téléphones gardent l'ancienne version.
const CACHE = 'ep-v37';
const EN = 'en.js';
const FILES = ['./', 'index.html', 'style.css', 'boot.js', 'i18n.js', 'app.js', 'config.js', 'logic.js', 'catalog.js', 'ui.js', 'chart.js', 'duels.js', 'map.js', 'social.js', 'account.js', 'games.js', 'games-kit.js', 'games-more.js', 'games-crowd.js', 'games-party.js', 'games-words.js', 'store-local.js',
  'store-firebase.js', 'vendor-firebase.js', 'vendor-qrcode.js', 'vendor-leaflet.js', 'vendor-leaflet.css', 'outfit.woff2', 'manifest.webmanifest', 'icon-192.png'];

self.addEventListener('install', e => {
  // L'anglais pèse lourd : gardé seulement sur les téléphones qui l'ont déjà demandé.
  const files = caches.match(EN).then(hit => (hit ? [...FILES, EN] : FILES));
  // Le numéro dans l'adresse évite de recevoir un ancien fichier gardé en route par l'hébergeur.
  e.waitUntil(Promise.all([caches.open(CACHE), files]).then(([c, list]) => Promise.all(list.map(async f => {
    const r = await fetch(f + '?' + CACHE, { cache: 'reload' });
    if (!r.ok) throw new Error(f);
    await c.put(f, r);
  }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('ep-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }).then(async hit => {
    if (hit) return hit;
    const r = await fetch(e.request);
    if (r.ok && url.pathname.endsWith('/' + EN)) await c.put(EN, r.clone());
    return r;
  })));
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
