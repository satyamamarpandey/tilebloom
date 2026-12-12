// Offline support for the web version (the native apps bundle everything).
const CACHE = 'tilebloom-v10';
const FILES = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/engine.js', 'js/faces.js', 'js/layouts.js',
  'js/rng.js', 'js/audio.js', 'js/storage.js', 'js/hunt.js', 'js/levels.js', 'js/progress.js', 'js/shell.js', 'js/hub.js', 'js/icons.js',
  ...['events', 'campaigns', 'journey', 'meta', 'achievements', 'quests', 'trophies', 'onboard', 'rate', 'remind', 'share', 'backup', 'native', 'settings2'].map((m) => `js/${m}.js`),
  ...['tokens', 'shell', 'hub', 'flow', 'journey', 'meta', 'extras'].map((c) => `css/v3/${c}.css`),
  'css/games.css', ...['index', 'trials', 'spin', 'glow', 'vine', 'sum', 'ink', 'drift', 'stones', 'odd', 'twin', 'nextup'].map((g) => `js/games/${g}.js`),
  'js/words/valid.js', 'js/words/answers.js', 'licenses.html',
  ...['trials', 'spin', 'glow', 'vine', 'sum', 'ink', 'drift', 'stones', 'odd', 'twin', 'nextup'].map((g) => `css/games/${g}.css`), 'vendor/capacitor.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
