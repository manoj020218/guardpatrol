// Guard Patrol dashboard service worker: makes the dashboard installable (Add to Home screen) and opens
// the last app shell when the network is down. API calls (/api/) are never cached — always live data.
const CACHE = 'gp-shell-v1'
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/app/', '/app/manifest.json', '/app/icons/icon-192.png']))) })
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())) })
self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith('/app/')) return
  if (req.mode === 'navigate') {
    // pages: network first, cached shell when offline
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('/app/', copy)); return r }).catch(() => caches.match('/app/')))
    return
  }
  if (url.pathname.startsWith('/app/assets/')) {
    // hashed build files never change: cache first
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)) } return r })))
  }
})
