const CACHE_NAME = 'jnv-result-analysis-v2';
const CORE_ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-512-maskable.png'];
/* Only these library hosts are cached besides our own files. Database / login requests are never cached. */
const LIB_HOSTS = ['cdnjs.cloudflare.com', 'www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  /* add one by one, so one missing file does not stop the others */
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => Promise.all(CORE_ASSETS.map((u) => cache.add(u).catch(() => {}))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  /* removes the old cache, including any database data it had stored */
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  if (!own && LIB_HOSTS.indexOf(url.hostname) < 0) return;   /* Firebase etc.: the browser handles it directly */

  /* network first; our own files are always re-checked with the server, so a new upload shows at once */
  const network = own ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req);
  event.respondWith(
    network
      .then((response) => {
        if (response.ok || (!own && response.type === 'opaque')) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {}));
        }
        return response;
      })
      .catch(() => caches.match(req).then((hit) =>
        hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)
      ).then((hit) => hit || Response.error()))
  );
});
