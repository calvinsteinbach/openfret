// Rauchtest: öffnet jeden Bereich der gebauten App in Chromium und meldet jeden JavaScript-Fehler.
// Aufruf: node tests/e2e/smoke.mjs  (vorher npm run build, Ausgabe dist/pwa)
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist', 'pwa');
const port = 8900 + Math.floor(Math.random() * 90), cdp = 9500 + (port % 100);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res);
}).listen(port);
const prof = mkdtempSync(path.join(tmpdir(), 'ofsmoke-'));
const chrome = spawn('chromium', ['--headless=new', '--no-sandbox', '--disable-gpu', '--mute-audio', `--remote-debugging-port=${cdp}`, `--user-data-dir=${prof}`, '--window-size=430,900', 'about:blank'], { stdio: 'ignore' });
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
  else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push('LOG ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
};
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result?.value;
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
await send('Page.navigate', { url: `http://localhost:${port}/index.html#/songs` });
await sleep(2500);

const seen = [];
const check = async (label, route, test) => {
  await ev(`location.hash = '${route}'`); await sleep(1800);
  const r = await ev(`(${test})()`);
  seen.push([label, r]);
  if (!r) errors.push('LEER ' + label);
};
const main = `document.querySelector('#main').innerText.trim().length`;
await check('Songliste', '#/songs', `() => document.querySelectorAll('#main [data-id], #main li, #main .row').length > 5 || ${main} > 100`);
await check('Song (ChordPro, Akkorde über dem Text)', '#/song/pd-stille-nacht', `() => { const t = document.querySelector('#main').innerText.replace(/\\s+/g, ' '); if (!/Stille Nacht/.test(t)) console.error('Songtext: ' + t.slice(0, 120)); return t.length > 100 && /Stille Nacht/.test(t); }`);
await check('Song transponieren', '#/song/pd-stille-nacht', `() => { const b = [...document.querySelectorAll('#main button')].find(x => /^\\+|♯|Transp|\\+1/.test(x.textContent)); if (b) b.click(); return ${main} > 100; }`);
await check('Akkorde', '#/chords', `() => ${main} > 20`);
await check('Stimmgerät', '#/tuner', `() => ${main} > 20`);
await check('Metronom', '#/metronome', `() => ${main} > 20`);
await check('Mehr', '#/more', `() => ${main} > 20`);
await check('Editor', '#/edit/pd-stille-nacht', `() => ${main} > 20 || !!document.querySelector('textarea')`);
// Akkord-Griffbilder im Song: SVG vorhanden
await check('Griffbilder', '#/song/pd-stille-nacht', `() => document.querySelectorAll('#main svg').length > 0`);

for (const [l, r] of seen) console.log(r ? 'ok  ' : 'FEHLT', l);
chrome.kill(); server.close();
if (errors.length) { console.log('Fehler:', errors); process.exit(1); }
console.log('Rauchtest: keine Fehler');
process.exit(0);
