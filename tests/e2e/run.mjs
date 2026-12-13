// Startet die Browsertests gegen den gebauten Stand (dist/pwa) und vergleicht mit den Referenzen. Aufruf: node tests/e2e/run.mjs [player|metronome|tuner|song] [--update]
// Voraussetzung: Node 22 oder neuer, Chromium (Befehl "chromium") und vorher npm run build. Dauer etwa zwei Minuten für beide Tests.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..', 'dist', 'pwa');
const update = process.argv.includes('--update'), only = process.argv.find(a => ['player', 'metronome', 'tuner', 'song'].includes(a));
// Der Player-Vergleich toleriert eine Sekunde Abweichung bei laufender Wiedergabe, die übrigen Spuren müssen exakt gleich sein
const SCENARIOS = [{ name: 'player', compare: 'compare.mjs' }, { name: 'metronome', compare: 'compare-steps.mjs' }, { name: 'tuner', compare: 'compare-steps.mjs' }, { name: 'song', compare: 'compare-steps.mjs' }];
let failed = false;
for (const { name, compare } of SCENARIOS.filter(s => !only || s.name === only)) {
  const out = path.join(mkdtempSync(path.join(tmpdir(), 'of-e2e-')), 'trace.json'), port = 8800 + Math.floor(Math.random() * 90);
  console.log(`\n== ${name} ==`);
  const r = spawnSync('node', [path.join(here, name + '.mjs'), root, String(port), out], { stdio: 'inherit' });
  if (r.status !== 0) { failed = true; continue; }
  const golden = path.join(here, name + '.golden.json');
  if (update) { copyFileSync(out, golden); console.log('Referenz aktualisiert.'); continue; }
  if (spawnSync('node', [path.join(here, compare), golden, out], { stdio: 'inherit' }).status) failed = true;
}
process.exit(failed ? 1 : 0);
