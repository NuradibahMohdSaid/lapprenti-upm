/* sw.js — offline cache for the L'apprenti UPM PWA (Vite build) */
const CACHE = 'lapprenti-v7';   // bump to clear old copies on every phone/browser
// Vite gives JS/CSS hashed names, so only the fixed files are listed here;
// the built JS/CSS are cached automatically the first time they are loaded.
const ASSETS = [
  '/', '/manifest.json',
  '/fonts/jost.ttf', '/fonts/cormorant.ttf', '/fonts/cormorant-italic.ttf',
  '/fonts/marcellus.ttf', '/fonts/inter.ttf',
  '/fonts/playfair.ttf', '/fonts/playfair-italic.ttf', '/fonts/satisfy.ttf', '/fonts/allura.ttf'
];
// catalogue data that the customer site needs to render
const CACHEABLE_API = ['/api/menu', '/api/event-types', '/api/packages', '/api/meals', '/api/events', '/api/faq'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;

  if (url.pathname.startsWith('/api/')) {
    // catalogue: network-first, fall back to the last saved copy
    if (CACHEABLE_API.includes(url.pathname)) {
      e.respondWith(
        fetch(e.request).then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
          return res;
        }).catch(() => caches.match(e.request))
      );
      return;
    }
    // everything else (availability, admin ...) needs the network
    e.respondWith(fetch(e.request).catch(() => new Response(JSON.stringify({ error: 'offline' }), { headers: { 'Content-Type': 'application/json' } })));
    return;
  }

  // pages: network-first so a new build is picked up; fall back to the cached shell
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      }).catch(() => caches.match(e.request).then(hit => hit || caches.match('/')))
    );
    return;
  }

  // static files (hashed JS/CSS, fonts, icons): cache-first
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      // only keep real files: a 404 or an error page must not be saved and served forever
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      }
      return res;
    }))
  );
});
