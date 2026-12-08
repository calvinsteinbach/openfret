// Service Worker: App-Dateien offline, Updates beim nächsten Start (erst Netz, dann Zwischenspeicher).
const CACHE = 'openfret-v54';
const FILES = ["./", "./index.html", "./style.css?v=54", "./app.js?v=54", "./pwa.js", "./manifest.webmanifest", "./icon.svg", "./icon-180.png", "./icon-192.png", "./audio.js?v=54", "./beatnn-worker.js", "./beats.js?v=54", "./chords.json", "./diagram.js?v=54", "./guitar.js?v=54", "./music.js?v=54", "./nn.js?v=54", "./pitch.js?v=54", "./songs.js?v=54", "./store.js?v=54"];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
// Nur die eigenen App-Caches (openfret-v…) aufräumen. Heruntergeladene Modelle (openfret-nn-…) bleiben erhalten.
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('openfret-v') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
