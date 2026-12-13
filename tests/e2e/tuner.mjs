// Verhaltenstest für das Stimmgerät in einem echten Chromium (headless), ohne Zusatzpakete.
// Wechselt alle Stimmungen, Betriebsarten und Anzeigen, tippt Saiten an und startet das Mikrofon mit einem Test-Ton.
// Pro Schritt: Texte, Fingerabdruck des HTML und der beiden Zeichenflächen, gespeicherte Einstellungen.
// Aufruf: node tests/e2e/tuner.mjs <Ordner mit der App> <Port> <Ausgabe.json>. Ablauf siehe run.mjs.
import { writeFileSync } from 'node:fs';
import { PAGE_HELPERS, launch, sleep } from './harness.mjs';

const [root, port, outFile] = process.argv.slice(2);
const { ev, errors, close } = await launch({ root, port });
await ev(PAGE_HELPERS);

const TUNINGS = ['guitar-standard', 'guitar-dropd', 'guitar-half', 'guitar-whole', 'guitar-dadgad', 'guitar-openg', 'guitar-opend', 'guitar-dropc', 'ukulele-standard', 'ukulele-lowg', 'ukulele-d', 'ukulele-baritone', 'bass-standard', 'chromatic'];
const trace = [];
let afterMic = false; // nach dem ersten Mikrofon-Lauf hängen Anzeigen von den letzten Messwerten ab und werden nur grob geprüft
const observe = async (label, live = false) => {
  live = live || afterMic;
  trace.push({ label, ...await ev(`(() => {
    const live = ${live}, hs = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7), q = s => document.querySelector(s), txt = s => q(s)?.textContent.trim() ?? null;
    const drawn = c => { if (!c || !c.width) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; }; // die Szenen bewegen sich: geprüft wird nur, ob etwas gezeichnet ist
    const norm = s => live ? (s || '').replace(/-?[0-9]+/g, '#') : s; // bei Mikrofon schwanken die Werte: nur die Form zählt
    const st = JSON.parse(localStorage.getItem('of:settings') || '{}');
    return { html: live ? null : hs(q('#main').innerHTML), poly: live ? null : hs(q('#py')?.innerHTML || ''), strings: hs(q('#ss')?.innerHTML || ''),
      mode: q('#tn')?.dataset.mode, modeBtn: [...document.querySelectorAll('#tm button.on')].map(b => b.dataset.m).join(), viewBtn: [...document.querySelectorAll('#tv button.on')].map(b => b.dataset.v).join(),
      tmShown: q('#tm')?.style.display, tuning: q('#tu')?.value, go: txt('#go'), pst: live ? (/Kein Zugriff/.test(txt('#pst')) ? 'Kein Zugriff' : 'Anzeige') : txt('#pst'), hz: norm(txt('#hz')), hit: [...document.querySelectorAll('#ss .hit')].length, on: live ? null : [...document.querySelectorAll('#ss .on')].length,
      cvPoly: live ? null : drawn(q('#pcv')), cvSingle: live ? null : drawn(q('#pcs')), cvPolySize: q('#pcv')?.width + 'x' + q('#pcv')?.height, cvSingleSize: q('#pcs')?.width + 'x' + q('#pcs')?.height,
      cols: document.querySelectorAll('#py .pcol').length, colClass: live ? null : [...document.querySelectorAll('#py .pcol')].map(c => c.className).join('|'),
      saved: [st.tuning, st.tunerMode, st.tunerView].join() };
  })()`) });
};
const step = async (label, js, wait = 200, live = false) => {
  try { await ev(`(() => { const t = window.__t; ${js} })()`); } catch (e) { errors.push('STEP ' + label + ': ' + e.message); }
  await sleep(wait); await observe(label, live);
};

await ev(`location.hash = '#/tuner'`); await sleep(1500); await observe('öffnen (kein Mikrofon)');
for (const k of TUNINGS) await step('Stimmung ' + k, `t.setv('#tu', '${k}', 'change')`);
await step('Stimmung Gitarre', `t.setv('#tu', 'guitar-standard', 'change')`);
await step('Modus Chromatic', `t.click('#tm [data-m="single"]')`);
await step('Anzeige Strobe', `t.click('#tv [data-v="strobe"]')`);
await step('Anzeige Nadel', `t.click('#tv [data-v="needle"]')`);
await step('Saite antippen', `t.click('#ss [data-m]')`, 400);
await step('Stimmung Ukulele (Ziel bleibt?)', `t.setv('#tu', 'ukulele-standard', 'change')`);
await step('Modus Polyphonic', `t.click('#tm [data-m="poly"]')`);
await step('Saitenname antippen', `t.click('#py .pn')`, 400);
await step('Stimmung chromatisch (Umschalter weg)', `t.setv('#tu', 'chromatic', 'change')`);
await step('Fenstergröße', `window.dispatchEvent(new Event('resize'))`);
await step('Stimmung Bass', `t.setv('#tu', 'bass-standard', 'change')`);

// Test-Mikrofon: ein Sinuston von 110 Hz (A2) statt echter Hardware
afterMic = true;
await ev(`(() => { navigator.mediaDevices.getUserMedia = async () => { const c = new AudioContext(), o = c.createOscillator(), d = c.createMediaStreamDestination(); o.frequency.value = 110; o.connect(d); o.start(); return d.stream; }; })()`);
await step('Mikrofon starten (Polyphonic)', `t.click('#go')`, 1800, true);
await step('Mikrofon stoppen', `t.click('#go')`, 300, true);
await step('Modus Chromatic', `t.click('#tm [data-m="single"]')`);
await step('Mikrofon starten (Chromatic)', `t.click('#go')`, 1800, true);
await step('Modus wechseln bei laufendem Mikrofon', `t.click('#tm [data-m="poly"]')`, 1800, true);
await step('Stimmung wechseln bei laufendem Mikrofon', `t.setv('#tu', 'guitar-standard', 'change')`, 1500, true);
await step('Saite antippen bei laufendem Mikrofon (pausiert)', `t.click('#py .pn')`, 600, true);
await step('Mikrofon stoppen 2', `t.click('#go')`, 300, true);

await ev(`location.hash = '#/songs'`); await sleep(500);
await ev(`location.hash = '#/tuner'`); await sleep(1500); await observe('zurück (Mikrofon startet selbst)', true);
afterMic = false;
await ev(`location.reload()`); await sleep(2500);
await ev(`location.hash = '#/tuner'`); await sleep(1500); await observe('nach Neuladen');
trace.push({ label: 'Konsole', errors });
writeFileSync(outFile, JSON.stringify(trace, null, 1));
console.log('Schritte:', trace.length - 1, 'Fehler:', errors.length, errors.slice(0, 4));
close(); process.exit(0);
