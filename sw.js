// Service worker: a app abre sem internet (ex.: na garagem sem Wi-Fi).
// Rede primeiro (há sempre a versão mais recente quando há ligação); sem rede, usa a cópia guardada.
// Só ficam guardados os ficheiros da própria app; vídeos do YouTube e pautas precisam de internet.
const CACHE = 'drumcoach-shell-v11';
const SHELL = [
  './', 'index.html', 'wiring.html', 'css/app.css',
  ...['kick', 'snare', 'hh-closed', 'hh-open', 'tom1', 'tom2', 'tom3', 'crash', 'ride'].map(n => `sounds/${n}.wav`),
  ...['hands', 'music', 'kit-view', 'levels', 'audio', 'chart-ui', 'chart', 'cloud-config', 'cloud', 'editor', 'encore', 'generators', 'guide', 'highway', 'input', 'insights', 'kit',
    'lesson-player', 'lessons-data', 'main', 'metronome', 'notation', 'pad-control', 'plan', 'ready-songs', 'share', 'songs', 'storage', 'timing', 'tour', 'ui', 'wiring'].map(n => `js/${n}.js`),
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(SHELL.map(u => c.add(new Request(u, { cache: 'reload' }))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
      return Response.error();
    }
  })());
});
