const CACHE_NAME = 'bkrent-v3-shell-3';
const base = new URL('./', self.registration.scope).pathname;
const PRECACHE = [
  base,
  base + 'index.html',
  base + 'v2.css?v=3',
  base + 'v2.js?v=3',
  base + 'v3-engine.js',
  base + 'manifest.webmanifest',
  base + 'bkrent-logo.webp',
  base + 'bkrent-symbol.png',
  base + 'icon-192.png',
  base + 'icon-512.png',
  base + 'qr-bkrent-v3.png',
  base + 'product-ht01.webp',
  base + 'product-ht02.webp',
  base + 'product-cn01.webp',
  base + 'product-cn02.webp',
  base + 'product-tt01.webp',
  base + 'product-kt01.webp',
  base + 'product-tt02.webp',
  base + 'product-sk01.webp',
  base + 'product-sh01.webp',
  base + 'product-dv01.webp',
  base + 'product-dv02.webp',
  base + 'product-dv03.webp',
  base + 'product-sv01.webp',
  base + 'product-sv02.webp'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.allSettled(PRECACHE.map(url => cache.add(url)))
    )
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then(keys =>
        Promise.all(
          keys
            .filter(key => key !== CACHE_NAME && key.startsWith('bkrent-'))
            .map(key => caches.delete(key))
        )
      )
    ])
  );
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin || event.request.method !== 'GET') return;
  if (url.pathname.startsWith(base + 'api/') || url.pathname.startsWith('/api/')) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(event.request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(event.request, { ignoreSearch: true })
            .then(hit => hit || caches.match(base + 'index.html', { ignoreSearch: true }))
        )
    );
    return;
  }

  if (url.pathname.startsWith(base)) {
    event.respondWith(
      fetch(event.request)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(event.request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(event.request, { ignoreSearch: true }))
    );
  }
});
