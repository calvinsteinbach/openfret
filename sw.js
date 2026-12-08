// Service Worker: App-Dateien offline, Updates beim nächsten Start (erst Netz, dann Zwischenspeicher).
const CACHE = 'openfret-v52';
const FILES = ["./", "./index.html", "./style.css?v=52", "./app.js?v=52", "./pwa.js", "./manifest.webmanifest", "./icon.svg", "./icon-180.png", "./icon-192.png", "./audio.js?v=52", "./beatnn-worker.js", "./beats.js?v=52", "./chords.json", "./diagram.js?v=52", "./guitar.js?v=52", "./music.js?v=52", "./nn.js?v=52", "./pitch.js?v=52", "./songs.js?v=52", "./store.js?v=52"];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
// Nur die eigenen App-Caches (openfret-v…) aufräumen. Heruntergeladene Modelle (openfret-nn-…) bleiben erhalten.
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('openfret-v') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
