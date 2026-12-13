// Startet den Player-Test gegen public/ und vergleicht mit der Referenz. Aufruf: node tests/e2e/run.mjs [--update]
// Voraussetzung: Node 22 oder neuer, Chromium (Befehl "chromium") und ein gebauter Stand (npm run build, Ausgabe dist/pwa). Dauer etwa eine Minute.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..', 'dist', 'pwa');
const out = path.join(mkdtempSync(path.join(tmpdir(), 'of-e2e-')), 'trace.json'), port = 8800 + Math.floor(Math.random() * 90);
const r = spawnSync('node', [path.join(here, 'player.mjs'), root, String(port), out], { stdio: 'inherit' });
if (r.status !== 0) process.exit(r.status || 1);
if (process.argv.includes('--update')) { copyFileSync(out, path.join(here, 'player.golden.json')); console.log('Referenz aktualisiert.'); process.exit(0); }
const c = spawnSync('node', [path.join(here, 'compare.mjs'), path.join(here, 'player.golden.json'), out], { stdio: 'inherit' });
process.exit(c.status || 0);
