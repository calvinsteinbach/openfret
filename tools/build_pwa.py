"""Baut die PWA nach dist/pwa (für GitHub Pages oder jeden statischen Webserver).
Alles läuft im Browser, Daten bleiben auf dem Gerät. Pfade sind relativ, damit die App auch unter /openfret/ läuft."""
import json, os, re, shutil, subprocess
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB, OUT = os.path.join(ROOT, 'public'), os.path.join(ROOT, 'dist', 'pwa')
BUNDLE = os.path.join(ROOT, 'build', 'bundle')

def module_files(root):
    """Alle Module der App: die JS-Dateien im Hauptordner (ohne Service Worker, PDF und Worker) und in Unterordnern."""
    out = []
    for dirpath, _, names in os.walk(root):
        for f in sorted(names):
            if not f.endswith('.js'): continue
            if dirpath == root and (f in ('sw.js', 'pwa.js') or f.startswith(('pdf', 'beatnn-worker'))): continue
            if os.path.relpath(dirpath, root).split(os.sep)[0] in ('ort', 'samples'): continue
            out.append(os.path.join(dirpath, f))
    return out

def main():
    if os.path.isdir(OUT): shutil.rmtree(OUT)
    shutil.copytree(PUB, OUT)
    # TypeScript-Bundle aus src/ (npm run bundle). Ohne Bundle startet die App nicht, deshalb bricht der Build ab.
    if not os.path.isfile(os.path.join(BUNDLE, 'core.js')): raise SystemExit('build/bundle/core.js fehlt: erst "npm run bundle" ausführen (oder "npm run build")')
    shutil.copytree(BUNDLE, os.path.join(OUT, 'bundle'))
    html = open(os.path.join(OUT, 'index.html'), encoding='utf-8').read()
    ver = build_number() or re.search(r'style\.css\?v=(\d+)', html).group(1)
    # Versionsnummer automatisch: Cache-Nummer ?v=N und angezeigte Version 1.0.N
    html = re.sub(r'\?v=\d+', f'?v={ver}', html)
    app = os.path.join(OUT, 'version.js'); js = open(app, encoding='utf-8').read()
    js, n = re.subn(r"const APP_VERSION = '[^']*'", f"const APP_VERSION = '1.0.{ver}'", js)
    assert n == 1, 'APP_VERSION nicht gefunden'
    open(app, 'w', encoding='utf-8').write(js)
    # Module mit ?v=N importieren: so lädt der Browser nach einem Update nie eine veraltete audio.js oder app-Teil aus dem HTTP-Zwischenspeicher
    for fp in module_files(OUT):
        if True:
            t = open(fp, encoding='utf-8').read()
            t2 = re.sub(r"(from\s+'\.{1,2}/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.js)'", rf"\1?v={ver}'", t)
            t2 = re.sub(r"(new URL\('\./bundle/[a-z-]+-worker\.js)'", rf"\1?v={ver}'", t2)
            if t2 != t: open(fp, 'w', encoding='utf-8').write(t2)
    html = html.replace('</body>', '<script src="./pwa.js" defer></script>\n</body>', 1)
    open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(html)
    open(os.path.join(OUT, 'pwa.js'), 'w', encoding='utf-8').write(PWA_JS)
    files = ['./', './index.html', f'./design/tokens.css?v={ver}', f'./design/glass.css?v={ver}', f'./design/components.css?v={ver}', f'./tokens-app.css?v={ver}', f'./style.css?v={ver}', f'./app.js?v={ver}', './pwa.js', './manifest.webmanifest', './icon.svg', './icon-180.png', './icon-192.png']
    files += ['./' + f + ('?v=' + ver if f.endswith('.js') and f not in ('pwa.js', 'beatnn-worker.js') else '') for f in sorted(os.listdir(PUB)) if f.endswith(('.js', '.json')) and f != 'app.js' and not f.startswith('pdf')]
    files += ['./tuner/' + f for f in sorted(os.listdir(os.path.join(PUB, 'tuner')))] if os.path.isdir(os.path.join(PUB, 'tuner')) else []  # gerenderte Stimmgerät-Bilder
    files += ['./' + os.path.relpath(fp, OUT) + '?v=' + ver for fp in module_files(OUT) if os.path.dirname(fp) != OUT]  # Module in Unterordnern (player/)  # pdf.js (1,4 MB) wird erst beim ersten PDF geladen
    open(os.path.join(OUT, 'sw.js'), 'w', encoding='utf-8').write(SW_JS.replace('__V__', ver).replace('__FILES__', json.dumps(files)).replace('__SAMPLES__', json.dumps(['./samples/guitar/' + f for f in sorted(os.listdir(os.path.join(PUB, 'samples', 'guitar')))])))
    open(os.path.join(OUT, '.nojekyll'), 'w').write('')
    print('PWA fertig:', OUT, 'Version', ver)

def build_number():
    """Anzahl der Commits bis zum gebauten Stand. Steigt mit jeder Änderung auf main, niemand muss von Hand hochzählen.
    Ohne Git (z. B. aus einem Zip) gilt die Nummer aus index.html. Ein flacher Klon (GitHub Actions holt nur den
    letzten Commit) würde falsch zählen: dann wird der Verlauf nachgeladen, und klappt das nicht, bricht der Build ab."""
    try:
        run = lambda *a: subprocess.run(['git', *a], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
        if run('rev-parse', '--is-shallow-repository') == 'true':
            try: run('fetch', '--quiet', '--unshallow')
            except subprocess.CalledProcessError as e: raise SystemExit('Git-Verlauf unvollständig und nicht nachladbar: ' + e.stderr.strip())
        return run('rev-list', '--count', 'HEAD')
    except (OSError, subprocess.CalledProcessError):
        return None

PWA_JS = """// Offline nutzbar machen und Daten vor dem Aufräumen durch den Browser schützen.
if ('serviceWorker' in navigator) {
  // Neue Version: die App bietet das Neuladen an (kein Neuladen mitten im Start)
  const had = !!navigator.serviceWorker.controller; let told = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !told) { told = true; setTimeout(() => window.dispatchEvent(new Event('of-update')), 3000); } });
  navigator.serviceWorker.register('./sw.js').then(r => r.update()).catch(() => {});
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
"""
SW_JS = """// Service Worker: App-Dateien offline, Updates beim nächsten Start (erst Netz, dann Zwischenspeicher).
const CACHE = 'openfret-v__V__';
const FILES = __FILES__;
const SAMPLES = __SAMPLES__;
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
"""
if __name__ == '__main__':
    main()
