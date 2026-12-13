// Verhaltenstest für den Backing-Track-Player in einem echten Chromium (headless), ohne Zusatzpakete.
// Spielt ein festes Szenario durch (Abspielen, Tempo, IN/OUT, Auto-Loop, Cues, Loops speichern, Grid, TAP, Training, Wellenform)
// und schreibt alle beobachtbaren Werte als JSON. Aufruf: node tests/e2e/player.mjs <Ordner mit der App> <Port> <Ausgabe.json>
// Ablauf siehe run.mjs. Die Referenz (player.golden.json) stammt aus dem Stand vor der Zerlegung von player.js.
import { writeFileSync } from 'node:fs';
import { launch, sleep } from './harness.mjs';

const [root, port, outFile] = process.argv.slice(2);
const { ev, errors, close } = await launch({ root, port });

// --- Testton: 18 s, Klick alle 0,5 s (120 BPM) plus tiefer Ton ---
function wav() {
  const sr = 22050, n = sr * 18, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / sr, ph = (t % 0.5), env = Math.exp(-ph * 40);
    const beat = Math.floor(t / 0.5) % 4 === 0 ? 1 : 0.6;
    const v = env * beat * (Math.sin(2 * Math.PI * 1800 * ph) * 0.7 + Math.sin(2 * Math.PI * 90 * ph) * 0.5) + 0.04 * Math.sin(2 * Math.PI * 220 * t);
    buf.writeInt16LE(Math.max(-1, Math.min(1, v)) * 30000, 44 + i * 2);
  }
  return buf;
}

// --- Chromium + CDP ---
// Hilfen in der Seite
await ev(`window.__t = {
  q: s => document.querySelector(s),
  click: s => { const e = document.querySelector(s); if (!e) throw new Error('fehlt: ' + s); e.click(); },
  setv: (s, v, evn) => { const e = document.querySelector(s); if (!e) throw new Error('fehlt: ' + s); e.value = v; e.dispatchEvent(new Event(evn, { bubbles: true })); },
  txt: s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; },
  cls: s => { const e = document.querySelector(s); return e ? e.className : null; },
  all: s => [...document.querySelectorAll(s)].map(e => e.textContent.trim().replace(/\\s+/g, ' ')),
  icon: () => { const e = document.querySelector('#pp'); return e ? (e.innerHTML.includes('M7 4l13') ? 'play' : 'pause') : null; },
};
window.prompt = () => 'Mein Loop'; window.confirm = () => true; Element.prototype.setPointerCapture = () => {};
0`);
const b64 = wav().toString('base64');
await ev(`(async () => {
  const { storage: st } = await import('./bundle/core.js');
  const bin = atob('${b64}'), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
  await st.files.put({ id: 'f1', name: 'Test Backing.wav', type: 'audio/wav', size: u.length, blob: new Blob([u], { type: 'audio/wav' }) });
  await st.songs.put({ id: 'testsong', kind: 'chordpro', text: '{title: Testsong}\\n[C]Hallo [G]Welt', title: 'Testsong', artist: 'Test', tracks: ['f1'], createdAt: Date.now() });
  return 1;
})()`);

const trace = [], snap = async (label, extra = '') => {
  const s = await ev(`(() => { const t = window.__t; return {
    cur: t.txt('#cur'), dur: t.txt('#dur'), icon: t.icon(), hidden: document.querySelector('#player')?.hidden, deck: !!t.q('.deck'),
    info: t.txt('.dk-li'), loBtn: t.cls('#lo'), inB: t.cls('#in'), outB: t.cls('#out'), rl: t.txt('#rl'), rlc: t.cls('#rl'),
    rate: t.q('#rt') && t.q('#rt').value, r1: t.txt('#r1'), cues: t.all('[data-cue]'), bpm: t.txt('.dk-r.rs i'), chips: t.all('.dk-chip'),
    toast: t.txt('.toast'), tr: t.cls('#tr'), gp: t.q('#gp') && t.q('#gp').value, sheet: t.all('.dk-sheet .sh-h'), dt: t.txt('#dt'),
    hasGrid: t.q('.dk-r.rs i') ? t.txt('.dk-r.rs i').slice(0, 5) : null,
    dh: t.q('.deck') ? [...t.q('.deck').innerHTML.replace(/\\d+:\\d+\\.\\d/g, 'T').replace(/width:\\d+%/g, 'W').replace(/data-[lx]=\"[^\"]*\"/g, 'ID')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) : 0,
    dhtml: ${process.env.DUMP ? "(t.q('.deck') ? t.q('.deck').innerHTML : '')" : "''"},
    ph: t.q('#player') ? [...t.q('#player').innerHTML.replace(/\\d+:\\d+(\\.\\d)?/g, 'T').replace(/value="[^"]*"/g, '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) : 0, ${extra} } })()`);
  trace.push({ label, ...s }); return s;
};
const num = s => { const m = /(\d+):([\d.]+)/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : -1; };
const T = expr => ev(`window.__t.${expr}`);
const seek = async t => { await T(`setv('#sk', ${t}, 'input')`); await sleep(80); };

await ev(`location.hash = '#/song/testsong'`);
await sleep(1500);
await snap('1 geöffnet');

// Abspielen und Pause
await T(`click('#pp')`); await sleep(1500);
const a1 = await snap('2 spielt'); await T(`click('#pp')`); await sleep(200);
const a2 = await snap('3 pausiert');
trace.push({ label: 'Zeit lief', ok: num(a1.cur) > 0.5, stand: a2.icon });
// Tempo
await T(`setv('#rt', '0.75', 'change')`); await sleep(200); await snap('4 Tempo 75');
await T(`click('#pp')`); await sleep(1200); const r = await snap('5 spielt mit 75'); await T(`click('#pp')`); await sleep(200);
trace.push({ label: 'Zeit lief 75', ok: num(r.cur) > 0.3 });
await T(`setv('#rt', '1', 'change')`); await sleep(200);
await seek(3.2); await snap('6 Position 3,2');

// Deck
await T(`click('#lo')`); await sleep(2500); await snap('7 Deck offen (Grid erkannt?)');
await seek(2); await T(`click('#in')`); await sleep(100); await seek(6.1); await T(`click('#out')`); await sleep(300); await snap('8 IN/OUT');
await T(`click('#rl')`); await sleep(100); await snap('9 EXIT'); await T(`click('#rl')`); await sleep(100); await snap('10 RELOOP');
await T(`click('#pp') || 0`).catch(() => {}); 
await T(`click('[data-al="4"]')`); await sleep(500); await snap('11 Auto-Loop 4');
await T(`click('#hf')`); await sleep(100); await snap('12 halbiert'); await T(`click('#dbl')`); await sleep(100); await snap('13 verdoppelt');
await T(`click('#pl')`); await sleep(100); await snap('14 Deck pausiert/spielt'); 
if ((await T(`icon()`)) === 'pause') { await T(`click('#pl')`); await sleep(200); }

// Cues
await T(`click('#rl')`); await sleep(100); // Loop aus
await seek(5); await T(`click('[data-cue="0"]')`); await sleep(100); await snap('15 Cue 1 gesetzt');
await seek(9); await T(`click('[data-cue="0"]')`); await sleep(300); const cj = await snap('16 Cue gesprungen'); 
if ((await T(`icon()`)) === 'pause') { await T(`click('#pl')`); await sleep(200); }
trace.push({ label: 'Cue sprang', ok: num(cj.dt) < 7 && num(cj.dt) > 4.5 });
await ev(`(async () => { const b = document.querySelector('[data-cue="0"]'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await new Promise(r => setTimeout(r, 750)); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); })()`);
await sleep(200); await snap('17 Cue gelöscht');

// Loops speichern
await seek(1); await T(`click('#in')`); await seek(4); await T(`click('#out')`); await sleep(200);
await T(`click('#sv')`); await sleep(500); await snap('18 Loop gespeichert');
await T(`click('[data-x]')`); await sleep(400); await snap('19 Loop gelöscht');
await T(`click('.toast .tact')`); await sleep(400); await snap('20 Rückgängig');
await T(`click('[data-l]')`); await sleep(300); await snap('21 Loop geladen');
if ((await T(`icon()`)) === 'pause') { await T(`click('#pl')`); await sleep(200); }

// Grid
await T(`click('#gedit')`); await sleep(200); await snap('22 Grid-Blatt');
await T(`click('[data-bpm="1"]')`); await sleep(200); await snap('23 BPM +1');
await T(`click('#gh')`); await sleep(100); await snap('24 ÷2'); await T(`click('#gd')`); await sleep(100); await snap('25 ×2');
await T(`click('[data-sh="10"]')`); await sleep(100); await snap('26 +10 ms');
await T(`click('#gq')`); await sleep(100); const gq = await snap('27 Einrasten', `gq: t.cls('#gq')`);
await T(`click('#gdrag')`); await sleep(100); await snap('28 Ziehen', `gd: t.cls('#gdrag'), wz: t.cls('#wz')`); await T(`click('#gdrag')`); await sleep(100);
await T(`click('#gdel')`); await sleep(200); await snap('29 Grid gelöscht');
await ev(`window.__pn = performance.now.bind(performance); window.__n = 1000; performance.now = () => window.__n; 0`);
for (let i = 0; i < 3; i++) { await T(`click('#tap2')`); await ev(`window.__n += 500; 0`); await sleep(50); }
await ev(`performance.now = window.__pn; 0`); await sleep(100); const tp = await snap('30 TAP');
trace.push({ label: 'TAP ca. 120', ok: Math.abs(parseFloat(tp.bpm) - 120) < 15, bpmRund: Math.round(parseFloat(tp.bpm) / 10) });
await T(`click('#gx')`); await sleep(100); await snap('31 Blatt zu');

// Training, Pause, Tempo-Regler, Zoom, Wellenform
await T(`click('#tr')`); await sleep(100); await snap('32 Training'); await T(`click('#tr')`);
await T(`setv('#gp', '2', 'change')`); await T(`setv('#rg', '0.9', 'input')`); await sleep(100); await snap('33 Pause 2, Tempo 90');
await T(`click('#r1')`); await sleep(100); await T(`click('#zi')`); await T(`click('#zo')`);
await ev(`(async () => { const w = document.querySelector('#wz'), r = w.getBoundingClientRect(); const f = (t, x) => w.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: x, clientY: r.top + 10, pointerId: 1 })); try { f('pointerdown', r.left + 100); f('pointermove', r.left + 60); f('pointerup', r.left + 60); } catch (e) {} })()`);
await sleep(200); await snap('34 Wellenform gezogen');
await ev(`(() => { const w = document.querySelector('#wo'), r = w.getBoundingClientRect(); try { w.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.left + r.width / 2, pointerId: 2 })); w.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: r.left + r.width / 2, pointerId: 2 })); } catch (e) {} })()`);
await sleep(200); await snap('35 Übersicht getippt');

// Stems-Blatt (neu): ohne geladenes Modell nur "Modell laden", Hinweise zu Quelle und Lizenz, nichts wird geladen
await T(`click('#stedit')`); await sleep(400);
await snap('35b Stems-Blatt', `st: t.all('#stsheet .dk-b').join('|'), stt: t.txt('#stt'), stn: /MIT-Lizenz/.test(t.txt('#stsheet')), str: !!t.q('#str')`);
await T(`click('#stx')`); await sleep(200); await snap('35c Stems-Blatt zu');

// Deck schließen, Navigation
await T(`click('#dx')`); await sleep(200); await snap('36 Deck zu');
await ev(`location.hash = '#/chords'`); await sleep(800); await snap('37 Tab Akkorde');
await T(`click('#pp')`); await sleep(100).catch(() => {});
await ev(`location.hash = '#/tuner'`); await sleep(800); const tn = await snap('38 Stimmgerät (Player pausiert)');
await ev(`location.hash = '#/song/testsong'`); await sleep(1000); await snap('39 zurück im Song');

// Mixer, Taktwahl und Spur löschen (neu): ein Song mit einer Trennung (fünf Spuren, alle mit demselben Ton)
await ev(`(async () => {
  const { storage: st } = await import('./bundle/core.js');
  const f = await st.files.get('f1');
  for (const id of ['m1', 'm2', 'm3', 'm4']) await st.files.put({ id, name: 'Mix · ' + id + '.wav', type: 'audio/wav', size: f.size, blob: f.blob });
  await st.songs.put({ id: 'mixsong', kind: 'chordpro', text: '{title: Mixsong}\\n[C]Eins', title: 'Mixsong', artist: 'Test', tracks: ['f1', 'm1', 'm2', 'm3', 'm4'],
    stemSets: [{ source: 'f1', drums: 'm1', bass: 'm2', other: 'm3', vocals: 'm4' }], createdAt: Date.now() });
  return 1;
})()`);
await ev(`location.hash = '#/song/mixsong'`); await sleep(1500);
await T(`click('#lo')`); await sleep(300);
await snap('40 Mixsong, Deck', `mx: !!t.q('#mxedit'), dtr: !!t.q('#dtr')`);
await T(`click('#mxedit')`); await sleep(300);
await snap('41 Mixer-Blatt aus', `mxs: t.all('#mxsheet .dk-b').join('|'), mxt: t.txt('#mxsheet .sh-h')`);
await T(`click('#mxs')`); await sleep(2500);
await snap('42 Mixer an', `mxt: t.txt('#mxsheet .sh-h'), rows: t.all('#mxsheet .mx-l').join('|')`);
await T(`click('[data-mm="vocals"]')`); await sleep(1200);
await snap('43 Gesang stumm', `mm: t.cls('[data-mm="vocals"]')`);
await T(`click('[data-ms="bass"]')`); await sleep(1200);
await snap('44 Bass solo', `ms: t.cls('[data-ms="bass"]'), mm: t.cls('[data-mm="vocals"]')`);
await T(`click('#mxr')`); await sleep(1200);
await snap('45 Mixer zurückgesetzt', `ms: t.cls('[data-ms="bass"]')`);
await T(`click('#mxo')`); await sleep(1200);
await snap('46 Mixer aus', `mxt: t.txt('#mxsheet .sh-h')`);
await T(`click('#mxx')`); await sleep(200);
await T(`click('#gedit')`); await sleep(300);
await sleep(2000);
await T(`click('[data-bpb="3"]')`); await sleep(300);
const bpbMeta = await ev(`(async () => { const { storage: st } = await import('./bundle/core.js'); const s = await st.songs.get('mixsong'); return JSON.stringify(Object.values(s.deck || {}).map(d => d.bpb)); })()`);
await snap('47 Takt 3/4', `bpb: t.cls('[data-bpb="3"]'), saved: ${JSON.stringify(bpbMeta)}`);
await T(`click('#gx')`); await sleep(200);
await ev(`(() => { const s = document.querySelector('#dsel'); s.value = '2'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`); await sleep(1200);
await T(`click('#dtr')`); await sleep(1200);
const after = await ev(`(async () => { const { storage: st } = await import('./bundle/core.js'); const s = await st.songs.get('mixsong'); return JSON.stringify({ tracks: s.tracks, sets: s.stemSets, gone: !(await st.files.get('m2')) }); })()`);
await snap('48 Spur gelöscht', `after: ${JSON.stringify(after)}`);
await T(`click('#dx')`); await sleep(200);

// Datenbank-Stand
const db = await ev(`(async () => { const { storage: st } = await import('./bundle/core.js'); const s = await st.songs.get('testsong'); const m = s.deck && s.deck.f1; return { loops: (s.loops || []).map(l => ({ name: l.name, a: Math.round(l.a * 100) / 100, b: Math.round(l.b * 100) / 100 })), bpm: m && m.bpm, auto: m && m.auto, cues: m && m.cues, hasBeats: !!(m && m.beats) }; })()`);
trace.push({ label: 'Datenbank', db });
trace.push({ label: 'Konsole', errors });

writeFileSync(outFile, JSON.stringify(trace, null, 1));
console.log('Schritte:', trace.length, 'Fehler:', errors.length, errors.slice(0, 5));
close(); process.exit(0);
