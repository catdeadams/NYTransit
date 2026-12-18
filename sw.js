// Service worker: keeps the app, schedules and places working offline,
// and saves street-map tiles you've looked at. Live /api/ calls always go to the network.
const VERSION = 'nyc-2026-12-18c';
const SHELL = ['./', 'app.js', 'places.js', 'hoods.js', 'transit.json', 'vendor/leaflet.js', 'vendor/leaflet.css',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'print'];
const TILE_CACHE = 'nyc-tiles', MAX_TILES = 1500;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== TILE_CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trimTiles() {
  const c = await caches.open(TILE_CACHE); const keys = await c.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await c.delete(keys[i]);
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin && url.pathname.startsWith('/api/')) return; // live data: network only

  if (url.origin === location.origin && url.pathname.startsWith('/tiles/')) { // map tiles: cache first, saved as you browse
    e.respondWith(caches.open(TILE_CACHE).then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      try { const r = await fetch(req); if (r.ok) { c.put(req, r.clone()); if (Math.random() < .05) trimTiles(); } return r; }
      catch { return new Response('', { status: 504 }); }
    }));
    return;
  }

  if (url.origin === location.origin) { // app files: network first (so updates arrive), cache when offline
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
        const r = await fetch(req, { signal: ctl.signal }); clearTimeout(t);
        if (r.ok) c.put(req, r.clone());
        return r;
      } catch {
        return (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? c.match('./') : new Response('', { status: 504 }));
      }
    })());
  }
});
