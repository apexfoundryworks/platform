/* Mahjong Hand Finder offline helper.
   Keeps a copy of the app on the phone so it opens with no signal.
   The page and the card file always try the internet first (so updates arrive),
   and fall back to the saved copy when offline. */
const CACHE = 'mjfinder-v4';
const CORE = [
  './', 'index.html', 'mahjong.html', 'mahjong_hands.json',
  'mahjong_icon.png', 'manifest.webmanifest', 'icons/icon-192.png', 'mahjong_guru_128.png', 'mahjong_guru_voice.mp3'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(
    CORE.map(u => fetch(u, { cache: 'reload' }).then(r => r.ok && c.put(u, r)).catch(() => {}))
  )).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('mjfinder-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const fresh = /\.(html|json)$|\/$/;

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (!url.pathname.startsWith(new URL('./', self.registration.scope).pathname)) return;
  if (/\.mp4$/.test(url.pathname) || url.pathname.includes('/backups/')) return; // videos and backups stay online-only

  if (req.mode === 'navigate' || fresh.test(url.pathname)) {
    // internet first; saved copy if offline
    e.respondWith(fetch(req).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(url.pathname, copy)); }
      return r;
    }).catch(() => caches.match(url.pathname, { ignoreSearch: true })
      .then(m => m || caches.match('mahjong.html'))));
    return;
  }
  // pictures and sounds: saved copy first, then internet
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(m => m || fetch(req).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return r;
  })));
});
