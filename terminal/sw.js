// Network first; the last good copy opens offline.
const CACHE = 'terminal-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(fetch(event.request, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(event.request.url.split('?')[0], copy)); }
    return res;
  }).catch(() => caches.match(event.request, { ignoreSearch: true })));
});
