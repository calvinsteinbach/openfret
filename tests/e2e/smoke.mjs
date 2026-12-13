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

// Akkorde bedienen: Grundton und Art wählen, suchen, Instrument wechseln
await check('Akkorde bedienen', '#/chords', `async () => { const q = s => document.querySelector(s), w = ms => new Promise(r => setTimeout(r, ms)); const click = el => el.click();
  click(q('#roots [data-r="2"]')); await w(50); const d = q('#nm').textContent;
  click(q('#sufs [data-s="m7"]')); await w(50); const dm7 = q('#nm').textContent, notes = q('#nt').textContent;
  const inp = q('#cq'); inp.value = 'F#m'; inp.dispatchEvent(new Event('input')); await w(50); const fsm = q('#nm').textContent;
  click(q('#ins [data-i="ukulele"]')); await w(50); const uke = q('#pos svg') ? q('#pos svg').getAttribute('viewBox') : '';
  const grids = document.querySelectorAll('#pos .pos').length;
  return d === 'D' && dm7 === 'Dm7' && /^Töne: /.test(notes) && fsm === 'F#m' && grids > 0 && /^0 0 \\d+ \\d+$/.test(uke); }`);
// Editor: Text eingeben, einfügen, sichern, danach erscheint der Song mit den Angaben aus dem Text
await check('Editor speichern', '#/edit/new', `async () => { const q = s => document.querySelector(s), w = ms => new Promise(r => setTimeout(r, ms));
  q('#ti').value = ''; q('#tx').value = '{title: Rauchtest-Lied}\\n{artist: Test}\\n[C]Hallo [G]Welt'; q('[data-ins="sec"]').click(); await w(50);
  const hasSec = q('#tx').value.includes('{start_of_chorus}');
  q('#sv').click(); await w(1500);
  const t = document.body.innerText.replace(/\\s+/g, ' ');
  return hasSec && location.hash.startsWith('#/song/') && /Rauchtest-Lied/.test(t); }`);
// Mehr bedienen: Darstellung, Kammerton, Sicherung ohne Dateien (Download wird abgefangen)
await check('Mehr bedienen', '#/more', `async () => { const q = s => document.querySelector(s), w = ms => new Promise(r => setTimeout(r, ms));
  q('#th [data-v="dark"]').click(); await w(30); const dark = document.documentElement.dataset.theme === 'dark';
  q('#th [data-v="system"]').click(); await w(30);
  q('#acc [data-v="ozean"]').click(); await w(30); const acc = document.documentElement.dataset.accent === 'ozean';
  q('#acc [data-v="indigo"]').click(); await w(30);
  const before = q('#a4').textContent; q('[data-a4="1"]').click(); const after = q('#a4').textContent; q('[data-a4="-1"]').click();
  let name = ''; const orig = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { name = this.download; };
  q('#ex1').click(); await w(500); HTMLAnchorElement.prototype.click = orig;
  const models = document.querySelectorAll('[data-nn]').length === 2;
  return dark && acc && before === '440 Hz' && after === '441 Hz' && /^OpenFret-Sicherung-\\d{4}-\\d{2}-\\d{2}\\.json$/.test(name) && models && /Version /.test(q('#appVer').textContent); }`);
// Songliste bedienen: Suche, Filter, Sortierblatt, Importblatt
await check('Songliste bedienen', '#/songs', `async () => { const q = s => document.querySelector(s), w = ms => new Promise(r => setTimeout(r, ms));
  const total = document.querySelectorAll('#ls li[data-id]').length;
  const inp = q('#q'); inp.value = 'stille nacht'; inp.dispatchEvent(new Event('input')); await w(50);
  const found = document.querySelectorAll('#ls li[data-id]').length;
  inp.value = 'zzzzgibtesnicht'; inp.dispatchEvent(new Event('input')); await w(50);
  const none = /Nichts gefunden/.test(q('#ls').innerText);
  inp.value = ''; inp.dispatchEvent(new Event('input'));
  q('#flt [data-f="own"]').click(); await w(50); const own = document.querySelectorAll('#ls li[data-id]').length;
  q('#flt [data-f="pd"]').click(); await w(50); const pd = document.querySelectorAll('#ls li[data-id]').length;
  q('#flt [data-f="all"]').click();
  q('#srt').click(); await w(50); const sortOpen = !!document.querySelector('.sheet [data-so="recent"]'); document.querySelector('.sheet [data-close]').click();
  q('#imp').click(); await w(50); const impOpen = !!document.querySelector('.sheet #pf'); document.querySelector('.sheet [data-close]').click();
  return total >= 20 && found >= 1 && found < total && none && pd === total - own && sortOpen && impOpen && !document.querySelector('.sheet-bg'); }`);
// Stimmgerät bedienen: Stimmung wechseln, Modus und Anzeige umschalten, Saite antippen (ohne Mikrofon)
await check('Stimmgerät bedienen', '#/tuner', `async () => { const q = s => document.querySelector(s), w = ms => new Promise(r => setTimeout(r, ms));
  const poly = q('#tn').dataset.mode === 'poly' && document.querySelectorAll('#py .pcol').length === 6;
  const sel = q('#tu'); sel.value = 'ukulele-standard'; sel.dispatchEvent(new Event('change')); await w(100);
  const uke = document.querySelectorAll('#py .pcol').length === 4 && document.querySelectorAll('#ss button').length === 4;
  sel.value = 'chromatic'; sel.dispatchEvent(new Event('change')); await w(100);
  const chrom = q('#tn').dataset.mode === 'single' && q('#tm').style.display === 'none' && document.querySelectorAll('#ss button').length === 0;
  sel.value = 'guitar-standard'; sel.dispatchEvent(new Event('change')); await w(100);
  q('#tm [data-m="single"]').click(); await w(100); const single = q('#tn').dataset.mode === 'single';
  q('#tv [data-v="strobe"]').click(); await w(50); const strobe = q('#tv [data-v="strobe"]').classList.contains('on');
  q('#tv [data-v="needle"]').click();
  q('#ss [data-i="1"]').click(); await w(100); const hit = q('#ss [data-i="1"]').classList.contains('hit');
  const canvasOk = q('#pcs').width > 0;
  q('#tm [data-m="poly"]').click(); await w(100);
  return poly && uke && chrom && single && strobe && hit && canvasOk && q('#tn').dataset.mode === 'poly'; }`);
// Gitarrenklang: Anschlag laden die Aufnahmen und planen den Ton, ohne Fehler (headless ohne Lautsprecher)
await check('Gitarrenklang', '#/chords', `async () => { const { createBrowserAudio } = await import('./bundle/core.js'); const a = createBrowserAudio({ samplesUrl: new URL('./samples/guitar/', location.href).href }); a.strum([40, 45, 50, 55, 59, 64]); await new Promise(r => setTimeout(r, 2500)); const c = a.ac(); return c.state === 'running' && (await fetch('./samples/guitar/samples.json')).ok; }`);
// Metronom startet und stoppt über die App-Schicht
await check('Metronom-Taktgeber', '#/metronome', `async () => { const { createBrowserAudio } = await import('./bundle/core.js'); const a = createBrowserAudio({ samplesUrl: new URL('./samples/guitar/', location.href).href }); const m = a.createMetronome(); let beats = 0; m.onBeat = () => beats++; m.bpm = 240; m.start(); await new Promise(r => setTimeout(r, 1600)); m.stop(); return beats >= 4 && !m.running; }`);
// Klassische Beat-Erkennung im Worker: ein Klicktrack mit 100 BPM wird erkannt
await check('Beat-Erkennung (Worker)', '#/more', `async () => { const { createBrowserAi } = await import('./bundle/core.js'); const ai = createBrowserAi({ baseUrl: new URL('./', location.href).href, beatsWorkerUrl: new URL('./bundle/beats-worker.js', location.href).href, beatThisWorkerUrl: new URL('./bundle/beat-this-worker.js', location.href).href, stemsWorkerUrl: new URL('./bundle/stems-worker.js', location.href).href }); const detectBeats = ai.detectClassic; const sr = 22050, x = new Float32Array(sr * 24); for (let k = 0; k * 0.6 + 0.2 < 23.8; k++) { const i0 = Math.round((0.2 + k * 0.6) * sr); for (let j = 0; j < 2000; j++) x[i0 + j] += Math.exp(-j / 250) * (k % 4 === 0 ? 0.8 : 0.45) * Math.sin(2 * Math.PI * 1500 * j / sr); } const r = await detectBeats(x, sr); return Math.abs(r.bpm - 100) < 0.2; }`);
// Beat This!: der Worker startet, lädt die ONNX-Laufzeit und meldet bei einem ungültigen Modell einen Fehler (ohne Netz und ohne Modell)
await check('Beat This! (Worker, ohne Modell)', '#/more', `() => new Promise(res => { const w = new Worker('./bundle/beat-this-worker.js'); const stages = []; w.onmessage = e => { if (e.data.type === 'progress') stages.push(e.data.stage); else { w.terminate(); res(e.data.type === 'error' && stages.includes('Modell laden')); } }; w.onerror = () => res(false); setTimeout(() => res(false), 20000); const pcm = new Float32Array(22050); w.postMessage({ pcm, model: new ArrayBuffer(8), base: new URL('./', location.href).href }, [pcm.buffer]); })`);
// Modellspeicher: nichts geladen, Anfrage nach Dauerhaftigkeit liefert ein Ja oder Nein
await check('Modellspeicher', '#/more', `async () => { const c = await import('./bundle/core.js'); const ai = c.createBrowserAi({ baseUrl: new URL('./', location.href).href, beatsWorkerUrl: '', beatThisWorkerUrl: '', stemsWorkerUrl: '' }); return (await ai.models.has('small0')) === false && (await ai.stemModels.has('htdemucs')) === false && typeof (await ai.models.persisted()) === 'boolean' && c.BEAT_THIS_MODELS.small0.bytes === 10557237 && c.mb(10557237) === '10,1 MB'; }`);
// Spurtrennung: der Worker startet, lädt die ONNX-Laufzeit und meldet bei einem ungültigen Modell einen Fehler (ohne Netz und ohne Modell)
await check('Spurtrennung (Worker, ohne Modell)', '#/more', `() => new Promise(res => { const w = new Worker('./bundle/stems-worker.js'); const stages = []; w.onmessage = e => { if (e.data.type === 'progress') stages.push(e.data.stage); else { w.terminate(); res(e.data.type === 'error' && stages.includes('Modell laden')); } }; w.onerror = () => res(false); setTimeout(() => res(false), 20000); w.postMessage({ left: new Float32Array(1000), right: new Float32Array(1000), model: new ArrayBuffer(8), base: new URL('./', location.href).href, threads: 1 }); })`);
for (const [l, r] of seen) console.log(r ? 'ok  ' : 'FEHLT', l);
close();
if (errors.length) { console.log('Fehler:', errors); process.exit(1); }
console.log('Rauchtest: keine Fehler');
process.exit(0);
