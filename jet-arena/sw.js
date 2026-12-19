// Garde le jeu disponible sans connexion (version web).
const CACHE = 'jet-arena-v1';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'js/core.js', 'js/audio.js', 'js/host.js', 'js/view.js', 'js/app.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('jet-arena') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Réponse depuis le cache tout de suite, puis mise à jour en arrière-plan quand il y a internet.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, {ignoreSearch: true});
    const net = fetch(e.request).then(r => {
      if (r && r.ok) c.put(e.request, r.clone());
      return r;
    }).catch(() => hit || (e.request.mode === 'navigate' ? c.match('index.html') : undefined));
    return hit || net;
  }));
});
