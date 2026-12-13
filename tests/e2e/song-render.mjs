// Song-Ansicht: gerenderte Seite aller Startsongs (Akkorde, Tabs, Abschnitte) mit verschiedenen Einstellungen.
// Referenz: tests/golden/song-view.json. Aufruf: node tests/e2e/song-render.mjs [--write]
import { readFileSync, writeFileSync } from 'node:fs';
import { startBrowser, sleep } from './lib/browser.mjs';

const GOLDEN = new URL('../golden/song-view.json', import.meta.url);
const write = process.argv.includes('--write');
const { ev, errors, close } = await startBrowser();

await ev(`location.hash = '#/songs'`); await sleep(1500);
const ids = JSON.parse(await ev(`(async () => { const m = await import('./bundle/core.js'); const lib = m.createLibrary({ songs: m.storage.songs, builtin: m.PD_SONGS, loadChords: () => Promise.resolve(null) }); return JSON.stringify((await lib.library()).filter(s => s.builtin).map(s => s.id)); })()`));
const out = {};
const grab = `() => JSON.stringify({ song: document.querySelector('#song')?.innerHTML ?? null, tools: document.querySelector('#tools')?.innerHTML ?? null, top: document.querySelector('#top')?.innerText ?? null })`;
for (const id of ids) {
  await ev(`location.hash = '#/song/${id}'`); await sleep(500);
  out[id] = JSON.parse(await ev(`(${grab})()`));
}
// Einstellungen: Ton, Capo, Schrift, Instrument, Akkorde ausblenden, deutsche und internationale Namen
const variants = { 'pd-stille-nacht': ['t+', 't+', 't+', 'c+', 'c+'], 'pd-o-tannenbaum': ['t-', 't-', 'ig', 'iu', 'f+', 'f+'], 'pd-greensleeves': ['hc', 't+'] };
for (const [id, actions] of Object.entries(variants)) {
  if (!ids.includes(id)) continue;
  await ev(`location.hash = '#/song/${id}'`); await sleep(500);
  for (const a of actions) {
    await ev(`(() => { const t = document.querySelector('#tools [data-a="${a}"]'); if (t) { t.click(); return; }
      document.querySelector('#mn').click(); const b = document.querySelector('.sheet [data-sa="${a}"]'); if (b) b.click(); document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); })()`);
    await sleep(60);
  }
  out[id + ' | ' + actions.join(',')] = JSON.parse(await ev(`(${grab})()`));
}
close();
if (errors.length) { console.log('Fehler:', errors); process.exit(1); }
if (write) { writeFileSync(GOLDEN, JSON.stringify(out)); console.log('Referenz geschrieben:', Object.keys(out).length, 'Ansichten'); process.exit(0); }
const want = JSON.parse(readFileSync(GOLDEN, 'utf8'));
const diffs = [];
for (const k of new Set([...Object.keys(want), ...Object.keys(out)])) if (JSON.stringify(want[k]) !== JSON.stringify(out[k])) diffs.push(k);
console.log(diffs.length ? 'ABWEICHUNG: ' + diffs.join('; ') : `Song-Ansicht: ${Object.keys(out).length} Ansichten identisch`);
process.exit(diffs.length ? 1 : 0);
