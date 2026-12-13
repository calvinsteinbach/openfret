// Service Worker: App-Dateien offline, Updates beim nächsten Start (erst Netz, dann Zwischenspeicher).
const CACHE = 'openfret-v112';
const FILES = ["./", "./index.html", "./design/tokens.css?v=112", "./design/glass.css?v=112", "./design/components.css?v=112", "./tokens-app.css?v=112", "./style.css?v=112", "./app.js?v=112", "./pwa.js", "./manifest.webmanifest", "./icon.svg", "./icon-180.png", "./icon-192.png", "./chords.json", "./version.js?v=112", "./bundle/beat-this-worker.js?v=112", "./bundle/beats-worker.js?v=112", "./bundle/core.js?v=112", "./bundle/stems-worker.js?v=112"];
const SAMPLES = ["./samples/guitar/A2.mp3", "./samples/guitar/A3.mp3", "./samples/guitar/A4.mp3", "./samples/guitar/As2.mp3", "./samples/guitar/As3.mp3", "./samples/guitar/As4.mp3", "./samples/guitar/B2.mp3", "./samples/guitar/B3.mp3", "./samples/guitar/B4.mp3", "./samples/guitar/C3.mp3", "./samples/guitar/C4.mp3", "./samples/guitar/C5.mp3", "./samples/guitar/Cs3.mp3", "./samples/guitar/Cs4.mp3", "./samples/guitar/Cs5.mp3", "./samples/guitar/D2.mp3", "./samples/guitar/D3.mp3", "./samples/guitar/D4.mp3", "./samples/guitar/D5.mp3", "./samples/guitar/Ds2.mp3", "./samples/guitar/Ds3.mp3", "./samples/guitar/Ds4.mp3", "./samples/guitar/E2.mp3", "./samples/guitar/E3.mp3", "./samples/guitar/E4.mp3", "./samples/guitar/F2.mp3", "./samples/guitar/F3.mp3", "./samples/guitar/F4.mp3", "./samples/guitar/Fs2.mp3", "./samples/guitar/Fs3.mp3", "./samples/guitar/Fs4.mp3", "./samples/guitar/G2.mp3", "./samples/guitar/G3.mp3", "./samples/guitar/G4.mp3", "./samples/guitar/Gs2.mp3", "./samples/guitar/Gs3.mp3", "./samples/guitar/Gs4.mp3", "./samples/guitar/samples.json"];
// Gitarrenaufnahmen im Hintergrund mit zwischenspeichern. Schlägt eine fehl, ist die Installation trotzdem erfolgreich.
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES).then(() => Promise.all(SAMPLES.map(u => c.add(u).catch(() => {}))))).then(() => self.skipWaiting())); });
// Nur die eigenen App-Caches (openfret-v…) aufräumen. Heruntergeladene Modelle (openfret-nn-…) bleiben erhalten.
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('openfret-v') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
