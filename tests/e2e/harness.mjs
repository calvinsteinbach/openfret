// Gemeinsame Hilfen für die Browsertests: statischer Server für public/, Chromium (headless) und das DevTools-Protokoll.
// Keine Zusatzpakete: nur Node (eingebautes WebSocket und fetch) und der Befehl "chromium".
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

export const sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.mjs': 'text/javascript', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };

function serve(root, port) {
  return http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  }).listen(+port);
}

/**
 * Server und Browser starten und die App öffnen.
 * @param {{ root: string, port: number | string, route?: string }} opts root ist der Ordner der App (public oder dist/pwa)
 * @returns ev: JavaScript in der Seite ausführen und das Ergebnis holen; errors: alle Seitenfehler; close: alles beenden
 */
export async function launch({ root, port, route = '#/songs' }) {
  const server = serve(root, port), cdp = 9400 + (+port % 100), errors = [], pending = new Map();
  const profile = mkdtempSync(path.join(tmpdir(), 'ofe2e-'));
  const chrome = spawn(process.env.CHROMIUM || 'chromium', ['--headless=new', '--no-sandbox', '--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required', `--remote-debugging-port=${cdp}`, `--user-data-dir=${profile}`, '--window-size=430,900', 'about:blank'], { stdio: 'ignore' });
  let ws, id = 0;
  for (let i = 0; i < 60 && !ws; i++) {
    try { const page = (await (await fetch(`http://127.0.0.1:${cdp}/json`)).json()).find(x => x.type === 'page'); if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); } } catch { ws = null; await sleep(250); }
  }
  if (!ws) { chrome.kill(); server.close(); throw new Error('Chromium nicht erreichbar'); }
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).split('\n')[0]);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('ERR ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 160));
  };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(expr.slice(0, 80) + ' -> ' + JSON.stringify(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text).slice(0, 300));
    return r.result.result.value;
  };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate', { url: `http://localhost:${port}/index.html${route}` });
  await sleep(2500);
  const close = () => { chrome.kill(); server.close(); };
  return { ev, errors, close, send };
}

/** Kleine Bedienhilfen in der Seite: window.__t.click, setv, txt, … */
export const PAGE_HELPERS = `window.__t = {
  q: s => document.querySelector(s),
  click: s => { const e = document.querySelector(s); if (!e) throw new Error('fehlt: ' + s); e.click(); },
  setv: (s, v, evn) => { const e = document.querySelector(s); if (!e) throw new Error('fehlt: ' + s); e.value = v; e.dispatchEvent(new Event(evn, { bubbles: true })); },
  txt: s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; },
};
window.prompt = () => 'Mein Loop'; window.confirm = () => true; Element.prototype.setPointerCapture = () => {};
0`;
