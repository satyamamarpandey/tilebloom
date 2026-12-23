// Offline support for the web version (the native apps bundle everything).
const CACHE = 'tilebloom-v27';
const FILES = ['./', 'index.html', 'css/style.css', 'js/app.js',
  'js/rng.js', 'js/audio.js', 'js/storage.js', 'js/progress.js', 'js/shell.js', 'js/hub.js', 'js/icons.js',
  ...['events', 'campaigns', 'journey', 'meta', 'achievements', 'calendar', 'daily', 'trophies', 'onboard', 'rate', 'remind', 'share', 'backup', 'native', 'settings2', 'themes', 'howto', 'sharecard', 'challenge', 'flowcopy'].map((m) => `js/${m}.js`),
  ...['tokens', 'shell', 'hub', 'flow', 'journey', 'meta', 'extras', 'howto', 'calendar'].map((c) => `css/v3/${c}.css`),
  'css/games.css', ...['index', 'trials', 'art', 'numpad', 'press', 'spin', 'glow', 'vine', 'sum', 'ink', 'drift', 'stones', 'odd', 'twin', 'nextup', 'sudoku', 'sudoku-gen', 'path', 'piece', 'chain', 'forge'].map((g) => `js/games/${g}.js`),
  'js/words/valid.js', 'js/words/answers.js', 'js/words/guess.js', 'licenses.html',
  ...['Inter-latin-wght.woff2', 'Newsreader-latin-opsz.woff2', 'Inter-LICENSE.txt', 'Newsreader-LICENSE.txt'].map((f) => `fonts/${f}`),
  ...['trials', 'numpad', 'spin', 'glow', 'vine', 'sum', 'ink', 'drift', 'stones', 'odd', 'twin', 'nextup', 'sudoku', 'path', 'piece', 'chain', 'forge'].map((g) => `css/games/${g}.css`), 'vendor/capacitor.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
