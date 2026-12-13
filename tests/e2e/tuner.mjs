// Verhaltenstest für das Stimmgerät in einem echten Chromium (headless), ohne Zusatzpakete.
// Dreht den Stimmungs-Regler TUNING durch alle Stimmungen (Tippen, Ziehen, Pfeil- und Bildtasten), dreht den
// Modus-Regler, drückt den Taster VIEW und tritt den Fußschalter (Mikrofon) mit
// einem Test-Ton. Pro Schritt: Texte, Zustand der Bedienteile, Zeichenfläche, gespeicherte Einstellungen.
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
    const at = (s, a) => q(s)?.getAttribute(a) ?? null;
    return { html: live ? null : hs(q('#main').innerHTML),
      mode: q('#tn')?.dataset.mode, knob: at('#kn', 'aria-checked'), knobOff: at('#kn', 'aria-disabled'), view: at('#vb', 'aria-pressed'), foot: at('#ft', 'aria-pressed'),
      tuning: st.tuning, tuningKnob: [at('#tk', 'aria-valuenow'), at('#tk', 'aria-valuetext')].join(' '), status: norm(txt('#st')),
      cv: live ? null : drawn(q('#pcv')), cvSize: q('#pcv')?.width + 'x' + q('#pcv')?.height,
      saved: [st.tuning, st.tunerMode, st.tunerView].join() };
  })()`) });
};
const step = async (label, js, wait = 200, live = false) => {
  try { await ev(`(() => { const t = window.__t; ${js} })()`); } catch (e) { errors.push('STEP ' + label + ': ' + e.message); }
  await sleep(wait); await observe(label, live);
};

await ev(`location.hash = '#/tuner'`); await sleep(1500); await observe('öffnen (kein Mikrofon)');
const key = k => `document.querySelector('#tk').dispatchEvent(new KeyboardEvent('keydown', { key: '${k}', bubbles: true }))`;
for (const k of TUNINGS) await step('Regler TUNING tippen (vorher ' + k + ')', `t.click('#tk')`, 300);
await step('TUNING Pfeil links (zurück)', key('ArrowLeft'));
await step('TUNING Pfeil rechts', key('ArrowRight'));
await step('TUNING Bild auf (nächstes Instrument)', key('PageUp'));
await step('TUNING Bild ab (voriges Instrument)', key('PageDown'));
await step('TUNING Ende (chromatisch)', key('End'));
await step('TUNING Pos1 (Gitarre Standard)', key('Home'));
// Ziehen: Finger kreist im Uhrzeigersinn um die Reglermitte, der Knopf dreht mit und rastet beim Loslassen ein
await step('TUNING ziehen (im Uhrzeigersinn)', `const b = document.querySelector('#tk'), r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const p = (type, deg) => b.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: cx + Math.sin(deg * Math.PI / 180) * 30, clientY: cy - Math.cos(deg * Math.PI / 180) * 30 }));
  p('pointerdown', -120); for (let d = -110; d <= 120; d += 10) p('pointermove', d); p('pointerup', 120); b.click();`, 600);
const goTo = id => `(async () => { for (let i = 0; i < 20 && JSON.parse(localStorage.getItem('of:settings') || '{}').tuning !== '${id}'; i++) document.querySelector('#tk').click(); })()`;
await step('Stimmung Gitarre', goTo('guitar-standard'));
await step('Regler auf Chromatic', `t.click('#kn')`);
await step('Taster: Strobe', `t.click('#vb')`);
await step('Taster: Nadel', `t.click('#vb')`);
await step('Stimmung Ukulele', goTo('ukulele-standard'));
await step('Regler per Pfeiltaste auf Polyphonic', `document.querySelector('#kn').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))`);
await step('Stimmung chromatisch (Regler gesperrt)', goTo('chromatic'));
await step('Fenstergröße', `window.dispatchEvent(new Event('resize'))`);
await step('Stimmung Bass', goTo('bass-standard'));

// Test-Mikrofon: ein Sinuston von 110 Hz (A2) statt echter Hardware
afterMic = true;
await ev(`(() => { navigator.mediaDevices.getUserMedia = async () => { const c = new AudioContext(), o = c.createOscillator(), d = c.createMediaStreamDestination(); o.frequency.value = 110; o.connect(d); o.start(); return d.stream; }; })()`);
await step('Fußschalter: Mikrofon an (Polyphonic)', `t.click('#ft')`, 1800, true);
await step('Fußschalter: Mikrofon aus', `t.click('#ft')`, 300, true);
await step('Regler auf Chromatic', `t.click('#kn')`);
await step('Fußschalter: Mikrofon an (Chromatic)', `t.click('#ft')`, 1800, true);
await step('Regler drehen bei laufendem Mikrofon', `t.click('#kn')`, 1800, true);
await step('Stimmung wechseln bei laufendem Mikrofon', `t.click('#tk')`, 1500, true);
await step('Regler schnell hin und her bei laufendem Mikrofon', `const k = document.querySelector('#kn'); for (let i = 0; i < 5; i++) k.click()`, 1500, true);
await step('Fußschalter: Mikrofon aus 2', `t.click('#ft')`, 300, true);

await ev(`location.hash = '#/songs'`); await sleep(500);
await ev(`location.hash = '#/tuner'`); await sleep(1500); await observe('zurück (Mikrofon startet selbst)', true);
afterMic = false;
await ev(`location.reload()`); await sleep(2500);
await ev(`location.hash = '#/tuner'`); await sleep(1500); await observe('nach Neuladen');
trace.push({ label: 'Konsole', errors });
writeFileSync(outFile, JSON.stringify(trace, null, 1));
console.log('Schritte:', trace.length - 1, 'Fehler:', errors.length, errors.slice(0, 4));
close(); process.exit(0);
