// Gemeinsame Hilfe für Browsertests: statischer Server auf dist/pwa, Chromium (headless) und die Fernsteuerung (CDP).
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Startet Server und Chromium, öffnet die App und liefert ev (JavaScript in der Seite ausführen), errors und close. */
export async function startBrowser({ hash = '#/songs', settle = 2500 } = {}) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'dist', 'pwa');
  const port = 8900 + Math.floor(Math.random() * 90), cdp = 9500 + (port % 100);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res);
  }).listen(port);
  const prof = mkdtempSync(path.join(tmpdir(), 'ofsmoke-'));
  const chrome = spawn(process.env.CHROMIUM || 'chromium', ['--headless=new', '--no-sandbox', '--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required', `--remote-debugging-port=${cdp}`, `--user-data-dir=${prof}`, '--window-size=430,900', 'about:blank'], { stdio: 'ignore' });
  const errors = []; let ws, id = 0; const pending = new Map();
  for (let i = 0; i < 60 && !ws; i++) {
    try { const pg = (await (await fetch(`http://127.0.0.1:${cdp}/json`)).json()).find(x => x.type === 'page'); if (pg) { ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }); } } catch { ws = undefined; await sleep(250); }
  }
  if (!ws) { console.error('Chromium nicht erreichbar'); process.exit(2); }
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).split('\n')[0]);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('ERR ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 160));
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/\[W:onnxruntime/.test(m.params.entry.text)) errors.push('LOG ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
  };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result?.value;
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Page.navigate', { url: `http://localhost:${port}/index.html${hash}` });
  await sleep(settle);


  const close = () => { chrome.kill(); server.close(); };
  return { ev, send, errors, close, port, sleep, reload: async () => { await send('Page.reload'); await sleep(settle); } };
}
