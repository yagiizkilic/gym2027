const prefix = 'gym2027-shell-';
const cacheName = prefix + '2.0.2';
const assets = ['./', './index.html', './style.css', './app.js', './plans.js', './catalog.js', './data.js', './stats.js', './social.js', './backend.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    // Do not populate a new app version with stale HTTP-cache responses.
    await cache.addAll(assets.map(asset => new Request(asset, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const scope = self.registration.scope;
  if (request.mode === 'navigate') {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(new URL('./index.html', scope))).then(response => response || fetch(request)));
    return;
  }
  if (assets.some(asset => new URL(asset, scope).href === request.url)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(request)).then(response => response || fetch(request)));
  }
});
