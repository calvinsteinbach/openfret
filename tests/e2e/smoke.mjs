// Rauchtest: öffnet jeden Bereich der gebauten App in Chromium und meldet jeden JavaScript-Fehler.
// Aufruf: node tests/e2e/smoke.mjs  (vorher npm run build, Ausgabe dist/pwa)
import { startBrowser, sleep } from './lib/browser.mjs';

const { ev, errors, close } = await startBrowser();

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
close();
if (errors.length) { console.log('Fehler:', errors); process.exit(1); }
console.log('Rauchtest: keine Fehler');
process.exit(0);
