"""Baut die PWA nach dist/pwa (für GitHub Pages oder jeden statischen Webserver).
Alles läuft im Browser, Daten bleiben auf dem Gerät. Pfade sind relativ, damit die App auch unter /openfret/ läuft."""
import json, os, re, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB, OUT = os.path.join(ROOT, 'public'), os.path.join(ROOT, 'dist', 'pwa')

def main():
    if os.path.isdir(OUT): shutil.rmtree(OUT)
    shutil.copytree(PUB, OUT)
    html = open(os.path.join(OUT, 'index.html'), encoding='utf-8').read()
    ver = re.search(r'style\.css\?v=(\d+)', html).group(1)
    html = html.replace('</body>', '<script src="./pwa.js" defer></script>\n</body>', 1)
    open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(html)
    open(os.path.join(OUT, 'pwa.js'), 'w', encoding='utf-8').write(PWA_JS)
    files = ['./', './index.html', f'./style.css?v={ver}', f'./app.js?v={ver}', './pwa.js', './manifest.webmanifest', './icon.svg', './icon-180.png', './icon-192.png']
    files += ['./' + f for f in sorted(os.listdir(PUB)) if f.endswith(('.js', '.json')) and f != 'app.js']
    open(os.path.join(OUT, 'sw.js'), 'w', encoding='utf-8').write(SW_JS.replace('__V__', ver).replace('__FILES__', json.dumps(files)))
    open(os.path.join(OUT, '.nojekyll'), 'w').write('')
    print('PWA fertig:', OUT, 'Version', ver)

PWA_JS = """// Offline nutzbar machen und Daten vor dem Aufräumen durch den Browser schützen.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
"""
SW_JS = """// Service Worker: App-Dateien offline, Updates beim nächsten Start (erst Netz, dann Zwischenspeicher).
const CACHE = 'openfret-v__V__';
const FILES = __FILES__;
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
"""
if __name__ == '__main__':
    main()
