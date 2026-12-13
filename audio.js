// Klang: Akkorde anspielen (gezupfte Saite, Karplus-Strong), Referenztöne, Metronom, Stimmgerät.
'use strict';
import { midiToFreq, freqToMidi } from './music.js?v=77';
import { analyzePitch } from './pitch.js?v=77';

let ctx = null;
// iOS: Audio-Sitzung passend setzen. "playback" hört man auch bei stummem Klingelschalter, erlaubt aber kein Mikrofon;
// fürs Stimmgerät muss es "play-and-record" sein.
export function audioMode(t) { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch {} }
// iOS erlaubt Ton erst nach einer Berührung und stoppt ihn nach Anrufen, Sperren oder Wechsel der App. Jede Berührung weckt den Kontext wieder auf.
let unlocked = false;
function unlock() {
  try {
    const c = ac(); if (c.state !== 'running') c.resume().catch(() => {});
    if (!unlocked) { const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); unlocked = true; }
  } catch {}
}
if (typeof document !== 'undefined') {
  for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) document.addEventListener(ev, () => { if (!ctx || ctx.state !== 'running') unlock(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); });
}
export function ac() {
  // Standard ist "playback": Ton kommt aus dem Lautsprecher und ist auch bei stummem Klingelschalter hörbar. Nur während das Mikrofon läuft, gilt "play-and-record".
  if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); audioMode('playback'); ctx.onstatechange = () => { if (ctx.state !== 'running') unlocked = false; }; }
  if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume();
  return ctx;
}

// ---------- Echte Gitarrenaufnahmen ----------
// 37 Einzeltöne einer Akustikgitarre (D2 bis D5), Aufnahmen der University of Iowa (Musical Instrument Samples, frei nutzbar),
// über tonejs-instruments. Jeder Ton ist auf 6 Sekunden gekürzt. Die Stimmung jeder Aufnahme wurde nachgemessen und wird beim Abspielen
// ausgeglichen (samples.json), damit der Referenzton im Stimmgerät genau stimmt. Zwischentöne entstehen durch kleine Tonhöhenverschiebung.
const GBASE = new URL('./samples/guitar/', import.meta.url).href;
let gMeta = null, gByMidi = null, gKeys = [];
const gMap = new Map(), gLoads = new Map();
let gAllP = null;
async function getMeta() {
  if (gMeta) return gMeta;
  const r = await fetch(GBASE + 'samples.json'); if (!r.ok) throw new Error('samples.json');
  gMeta = await r.json(); gByMidi = new Map(Object.entries(gMeta).map(([n, m]) => [m.m, n])); gKeys = [...gByMidi.keys()].sort((x, y) => x - y);
  return gMeta;
}
const nearestKey = midi => { let best = gKeys[0], bd = 1e9; for (const k of gKeys) { const d = Math.abs(k - midi); if (d < bd) { bd = d; best = k; } } return best; };
// Eine Aufnahme laden und dekodieren (nur einmal, Fehler dürfen es später noch einmal versuchen)
function loadNote(name) {
  if (gLoads.has(name)) return gLoads.get(name);
  const p = (async () => {
    const c = ac(), r = await fetch(GBASE + name + '.mp3'); if (!r.ok) throw new Error(name);
    const ab = await r.arrayBuffer(), raw = await new Promise((ok, no) => { const q = c.decodeAudioData(ab, ok, no); if (q && q.then) q.then(ok, no); });
    const len = Math.min(raw.length, Math.floor(raw.sampleRate * 6)), buf = c.createBuffer(1, len, raw.sampleRate), d = raw.getChannelData(0).subarray(0, len), o = buf.getChannelData(0), fade = Math.floor(raw.sampleRate * .5);
    for (let i = 0; i < len; i++) o[i] = d[i] * (len - i < fade ? (len - i) / fade : 1);
    const m = gMeta[name]; gMap.set(m.m, { buf, cents: m.cents || 0, gain: Math.max(.4, Math.min(1.6, .14 / (m.rms || .14))) });
  })();
  gLoads.set(name, p); p.catch(() => gLoads.delete(name));
  return p;
}
// Genau die Aufnahme laden, die für diesen Ton gebraucht wird (schnell, ca. 100 bis 300 KB)
let gNeed = 0; // Anzahl wartender Anschläge: solange gewartet wird, lädt der Hintergrund nicht weiter
async function ensureNote(midi) { gNeed++; try { await getMeta(); const k = nearestKey(midi); await loadNote(gByMidi.get(k)); return k; } finally { gNeed--; } }
// Alle Aufnahmen im Hintergrund laden (drei gleichzeitig, das schont den Speicher)
export function warm() {
  if (gAllP) return gAllP;
  gAllP = (async () => {
    await getMeta();
    // Reihenfolge: zuerst die Leersaiten und die Mitte des Tonumfangs, dann der Rest
    const open = [40, 45, 50, 55, 59, 64], rank = n => { const m = gMeta[n].m, o = Math.min(...open.map(x => Math.abs(x - m))); return o * 10 + Math.abs(m - 55); };
    const names = [...gByMidi.values()].sort((x, y) => rank(x) - rank(y)); let k = 0;
    await Promise.all([0, 1, 2].map(async () => { while (k < names.length) { while (gNeed > 0) await new Promise(r => setTimeout(r, 40)); try { await loadNote(names[k++]); } catch {} } }));
  })().catch(() => { gAllP = null; });
  return gAllP;
}
function playSample(midi, when, gain, pan, key) {
  const c = ac(), s = gMap.get(key), src = c.createBufferSource(), g = c.createGain(), out = getBus().input, t = c.currentTime + when;
  src.buffer = s.buf; src.playbackRate.value = Math.pow(2, ((midi - key) * 100 - s.cents) / 1200); // Verschiebung zum gewünschten Ton und Ausgleich der gemessenen Verstimmung
  g.gain.value = gain * s.gain;
  if (c.createStereoPanner && pan) { const p = c.createStereoPanner(); p.pan.value = pan; src.connect(g).connect(p).connect(out); } else src.connect(g).connect(out);
  src.start(t); return src;
}
// Ausgang: leichter Raum und ein Begrenzer, damit sechs Saiten zusammen nicht übersteuern
let bus = null;
function getBus() {
  const c = ac(); if (bus && bus.ctx === c) return bus;
  const input = c.createGain(), dry = c.createGain(), wet = c.createGain(), comp = c.createDynamicsCompressor(), conv = c.createConvolver();
  dry.gain.value = 0.86; wet.gain.value = 0.2;
  comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  // Raumimpuls: kurzes, dunkles, abklingendes Rauschen (ca. 0,45 s)
  const sr = c.sampleRate, n = Math.floor(sr * 0.45), ir = c.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let k = 0; k < n; k++) { lp = 0.72 * lp + 0.28 * (Math.random() * 2 - 1); d[k] = lp * Math.exp(-k / (sr * 0.11)) * (k < 90 ? k / 90 : 1); } }
  conv.buffer = ir;
  input.connect(dry).connect(comp); input.connect(conv).connect(wet).connect(comp); comp.connect(c.destination);
  bus = { ctx: c, input };
  return bus;
}

// Eine Saite anzupfen (Aufnahme). opts: pan (-1 bis 1). Ist die Aufnahme noch nicht geladen, kommt der Ton, sobald genau sie da ist.
export function pluck(midi, when = 0, gain = 0.5, opts = {}) {
  ac(); // im Fingertipp den Audio-Kontext freischalten
  if (gMeta) { const k = nearestKey(midi); if (gMap.has(k)) return playSample(midi, when, gain, opts.pan, k); }
  const t0 = performance.now();
  ensureNote(midi).then(k => playSample(midi, Math.max(0, when - (performance.now() - t0) / 1000), gain, opts.pan, k)).catch(() => {});
  warm();
  return null;
}

// Akkord anschlagen: wie ein Anschlag mit der Hand. Abwärts von tief nach hoch (oder aufwärts), mit kleinen Unregelmäßigkeiten
// in Abstand, Lautstärke und Stimmung und leichter Verteilung im Stereobild.
export function strum(midis, spread = 0.03, opts = {}) {
  if (spread && typeof spread === 'object') { opts = spread; spread = opts.spread ?? 0.03; }
  const up = opts.dir === 'up', order = up ? [...midis].reverse() : [...midis], n = order.length, rnd = () => Math.random() * 2 - 1;
  // Kommt kein Ton zustande, weil iOS den Audio-Kontext angehalten hat, sagt die App es, statt still zu bleiben
  setTimeout(() => { if (ctx && ctx.state !== 'running') window.dispatchEvent(new Event('of-audio-blocked')); }, 700);
  let t = 0;
  order.forEach((m, i) => {
    const pos = i / Math.max(1, n - 1), vel = (up ? 0.78 + 0.22 * pos : 1 - 0.22 * pos) * (1 + rnd() * 0.08);
    pluck(m, t + Math.max(0, rnd() * 0.004), 0.34 * vel, { pan: (up ? 1 - pos : pos) * 0.6 - 0.3 });
    t += spread * (1 + rnd() * 0.25);
  });
}

// Dauerton für Referenz (Stimmgerät), gezupft wiederholt.
export function refTone(midi) { pluck(midi, 0, 0.6); }

// ---------- Metronom ----------
// Taktarten: einfach (2/4, 3/4, 4/4 ...), zusammengesetzt (6/8, 9/8, 12/8: Schlag = punktierte Note, je drei Impulse) und
// additiv/asymmetrisch (5/8, 7/8, 11/8 und 5/4, 7/4: Gruppen wie 2+2+3).
export function meterInfo(num, den) {
  const compound = den >= 8 && num >= 6 && num % 3 === 0;
  const additive = !compound && (num === 5 || num === 7 || num === 11);
  const groups = compound ? Array(num / 3).fill(3) : additive ? { 5: [3, 2], 7: [2, 2, 3], 11: [3, 3, 3, 2] }[num] : num === 6 ? [3, 3] : Array(num).fill(1);
  const options = additive ? { 5: [[3, 2], [2, 3]], 7: [[2, 2, 3], [3, 2, 2], [2, 3, 2], [4, 3], [3, 4]], 11: [[3, 3, 3, 2], [2, 3, 3, 3], [3, 2, 3, 3], [4, 4, 3]] }[num] : null;
  return { compound, additive, perBeat: compound ? 3 : 1, groups, options };
}
// Betonung je Impuls: 3 stark, 2 mittel, 1 schwach, 0 stumm
export function defaultAccents(num, den, groups) {
  const g = groups && groups.reduce((a, b) => a + b, 0) === num ? groups : meterInfo(num, den).groups, out = [];
  if (g.every(x => x === 1)) { for (let i = 0; i < num; i++) out.push(i === 0 ? 3 : (num === 4 && i === 2) || (num === 8 && i === 4) ? 2 : 1); return out; }
  g.forEach(n => { for (let i = 0; i < n; i++) out.push(!out.length ? 3 : i === 0 ? 2 : 1); });
  return out;
}
// Tempobezeichnungen (obere Grenze in Viertel-Schlägen pro Minute)
export const TEMPO_MARKS = [[24, 'Larghissimo'], [40, 'Grave'], [60, 'Largo'], [66, 'Larghetto'], [76, 'Adagio'], [108, 'Andante'], [120, 'Moderato'], [156, 'Allegro'], [176, 'Vivace'], [200, 'Presto'], [999, 'Prestissimo']];
export function tempoMarking(quarterBpm) { let lo = 0; for (const [hi, name] of TEMPO_MARKS) { if (quarterBpm < hi) return { name, lo, hi }; lo = hi; } return { name: 'Prestissimo', lo: 200, hi: 999 }; }
// Schlageinheit, auf die sich die BPM-Angabe bezieht, und der Faktor zu Viertelnoten
export function beatUnit(num, den) {
  const m = meterInfo(num, den);
  if (m.compound) return den === 8 ? { sym: '♩.', word: 'punktierte Viertel', q: 1.5 } : den === 16 ? { sym: '♪.', word: 'punktierte Achtel', q: .75 } : { sym: '𝅗𝅥.', word: 'punktierte Halbe', q: 3 };
  return den === 2 ? { sym: '𝅗𝅥', word: 'Halbe', q: 2 } : den === 4 ? { sym: '♩', word: 'Viertel', q: 1 } : den === 8 ? { sym: '♪', word: 'Achtel', q: .5 } : { sym: '♬', word: 'Sechzehntel', q: .25 };
}
export const SOUNDS = { click: 'Klick', wood: 'Holz', hat: 'Hi-Hat', bell: 'Glocke', sine: 'Sinus' };

export class Metronome {
  constructor() {
    this.onBeat = null; this.onBar = null; this.onBpm = null;
    Object.assign(this, { bpm: 90, num: 4, den: 4, groups: null, accents: null, sub: 1, swing: false, sound: 'click', volume: .8, countIn: 0,
      trainer: { on: false, step: 2, every: 4, target: 140 }, mute: { on: false, play: 2, mute: 1 } });
    this.running = false; this.timer = null; this.out = null; this.noise = null;
  }
  ensureOut() {
    const c = ac(); if (!this.out) { this.out = c.createGain(); this.out.connect(c.destination); }
    this.out.gain.value = Math.max(0, Math.min(1, this.volume));
    if (!this.noise) { const n = c.createBuffer(1, Math.floor(c.sampleRate * .12), c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n; }
  }
  // Ein Klick. level: 3 stark, 2 mittel, 1 schwach, 0 Unterteilung
  click(time, level) {
    const c = ac(), v = [.22, .5, .72, 1][level], g = c.createGain(), kind = this.sound;
    g.connect(this.out);
    const tone = (f, dur, vol, type) => { const o = c.createOscillator(), gg = c.createGain(); o.type = type; o.frequency.value = f; gg.gain.setValueAtTime(0, time); gg.gain.linearRampToValueAtTime(vol, time + .001); gg.gain.exponentialRampToValueAtTime(.0001, time + dur); o.connect(gg).connect(g); o.start(time); o.stop(time + dur + .02); };
    if (kind === 'hat') {
      const s = c.createBufferSource(), hp = c.createBiquadFilter(), gg = c.createGain(); s.buffer = this.noise; hp.type = 'highpass'; hp.frequency.value = level === 3 ? 5500 : 7500;
      gg.gain.setValueAtTime(0, time); gg.gain.linearRampToValueAtTime(.8 * v, time + .0015); gg.gain.exponentialRampToValueAtTime(.0001, time + (level === 3 ? .09 : .035)); s.connect(hp).connect(gg).connect(g); s.start(time); s.stop(time + .11);
    } else if (kind === 'wood') tone([800, 1000, 1250, 1600][level], .07, .85 * v, 'triangle');
    else if (kind === 'bell') { const f = [1046, 1319, 1568, 2093][level]; tone(f, .3, .5 * v, 'sine'); tone(f * 2.76, .18, .2 * v, 'sine'); }
    else if (kind === 'sine') tone([660, 800, 990, 1320][level], .09, .8 * v, 'sine');
    else tone([800, 1000, 1320, 1760][level], .05, .35 * v, 'square');
  }
  start() {
    if (this.running) return;
    const c = ac(); this.ensureOut(); this.running = true;
    // Stiller Dauerton: hält den Audio-Ausgang auf dem iPhone wach, sonst wird der erste Klick nach einem stummen Takt leiser oder später
    try { this.keep = c.createOscillator(); const kg = c.createGain(); kg.gain.value = 0.00002; this.keep.frequency.value = 40; this.keep.connect(kg).connect(c.destination); this.keep.start(); } catch {}
    this.bar = 0; this.pulse = 0; this.subIdx = 0; this.next = c.currentTime + .1;
    const look = () => {
      if (!this.running) return;
      const c = ac();
      while (this.next < c.currentTime + .12) {
        const N = this.num, info = meterInfo(N, this.den), acc = this.accents && this.accents.length === N ? this.accents : defaultAccents(N, this.den, this.groups);
        const counting = this.bar < this.countIn, rb = this.bar - this.countIn, m = this.mute, muted = !counting && m.on && (rb % (m.play + m.mute)) >= m.play;
        const at = this.next, delay = Math.max(0, (at - c.currentTime) * 1000);
        if (this.subIdx === 0) {
          if (this.pulse === 0) {
            const t = this.trainer;
            if (!counting && t.on && rb > 0 && rb % t.every === 0) { const nb = t.step >= 0 ? Math.min(t.target, this.bpm + t.step) : Math.max(t.target, this.bpm + t.step); if (nb !== this.bpm) { this.bpm = nb; setTimeout(() => this.running && this.onBpm && this.onBpm(nb), delay); } }
            const bar = rb, cnt = counting; setTimeout(() => this.running && this.onBar && this.onBar(bar, cnt), delay);
          }
          const level = acc[this.pulse]; if (!muted && level > 0) this.click(at, level);
          const p = this.pulse, info2 = { bar: rb, counting, muted, level }; setTimeout(() => this.running && this.onBeat && this.onBeat(p, info2), delay);
        } else if (!muted) this.click(at, 0);
        const pulseSec = 60 / this.bpm / info.perBeat, subs = this.swing ? 2 : this.sub;
        this.next += this.swing ? (this.subIdx === 0 ? pulseSec * 2 / 3 : pulseSec / 3) : pulseSec / subs;
        this.subIdx++; if (this.subIdx >= subs) { this.subIdx = 0; this.pulse++; if (this.pulse >= N) { this.pulse = 0; this.bar++; } }
      }
      this.timer = setTimeout(look, 25);
    };
    look();
  }
  stop() { this.running = false; clearTimeout(this.timer); try { if (this.keep) { this.keep.stop(); this.keep.disconnect(); this.keep = null; } } catch {} }
}

// ---------- Stimmgerät ----------
// Tonhöhe per Autokorrelation (verbessertes ACF mit Parabel-Interpolation).
// Mikrofon verlassen: Quelle trennen, Audiomodus zurück auf Wiedergabe und den Kontext wecken (sonst bleibt iOS stumm)
function leaveMic(o) {
  o.stopped = true; cancelAnimationFrame(o.raf);
  try { if (o.src) o.src.disconnect(); } catch {} o.src = null;
  if (o.stream) o.stream.getTracks().forEach(t => t.stop());
  o.stream = null; audioMode('playback');
  try { const c = ac(); c.resume().catch(() => {}); setTimeout(() => { audioMode('playback'); if (c.state !== 'running') c.resume().catch(() => {}); }, 150); } catch {}
}
export class ChromaticTuner {
  // Chromatic: MPM + Oberton-Verfeinerung (pitch.js), Fenster 8192 Werte, ca. 20 Messungen pro Sekunde
  constructor(onPitch) { this.onPitch = onPitch; this.stream = null; this.raf = 0; this.hist = []; this.last = 0; }
  async start() {
    const c = ac(); audioMode('auto'); // iOS wählt für das Mikrofon selbst, ohne Zwang zum Telefon-Modus
    this.stopped = false;
    const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (this.stopped) { st.getTracks().forEach(t => t.stop()); return; } // Ansicht schon verlassen
    this.stream = st; const src = this.src = c.createMediaStreamSource(st);
    this.an = c.createAnalyser(); this.an.fftSize = 8192; this.an.smoothingTimeConstant = 0;
    src.connect(this.an);
    this.buf = new Float32Array(this.an.fftSize);
    const loop = t => {
      this.raf = requestAnimationFrame(loop);
      if (t - this.last < 45) return; this.last = t;
      this.an.getFloatTimeDomainData(this.buf);
      const r = analyzePitch(this.buf, c.sampleRate, { minF: 30, maxF: 1400, minRms: 0.0015 });
      if (r.f > 0) {
        const m = freqToMidi(r.f); this.hist.push(m); if (this.hist.length > 7) this.hist.shift();
        // Ausreißer (Oktav- oder Sprungfehler) verwerfen: nur Werte nahe am Median zählen
        const sorted = [...this.hist].sort((x, y) => x - y), med = sorted[sorted.length >> 1], good = this.hist.filter(v => Math.abs(v - med) < 0.4);
        this.onPitch(good.length >= 3 ? good.reduce((s, v) => s + v, 0) / good.length : null, r.rms, r.clarity);
      } else { this.hist = []; this.onPitch(null, r.rms, 0); }
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() { this.hist = []; leaveMic(this); }
}

// ---------- Polyphones Stimmgerät: alle Saiten gleichzeitig stimmen ----------
// Spektrum mit 32768 Punkten (1,3 Hz pro Bin), pro Saite werden die ersten Obertöne an der Sollfrequenz gesucht.
// Die Abweichung kommt aus den gefundenen Spitzen (Parabel-Interpolation), gewichtet nach Pegel über dem Grundrauschen.
export class PolyphonicTuner {
  constructor(getFreqs, onFrame) { this.getFreqs = getFreqs; this.onFrame = onFrame; this.stream = null; this.raf = 0; this.state = []; }
  async start() {
    const c = ac(); audioMode('auto'); // iOS wählt für das Mikrofon selbst, ohne Zwang zum Telefon-Modus
    this.stopped = false;
    const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (this.stopped) { st.getTracks().forEach(t => t.stop()); return; } // Ansicht schon verlassen
    this.stream = st; const src = this.src = c.createMediaStreamSource(st);
    const an = this.an = c.createAnalyser(); an.fftSize = 32768; an.smoothingTimeConstant = 0.35; an.minDecibels = -120; an.maxDecibels = -10;
    src.connect(an); this.db = new Float32Array(an.frequencyBinCount); this.sr = c.sampleRate;
    const loop = () => { this.frame(); this.raf = requestAnimationFrame(loop); };
    loop();
  }
  frame() {
    const db = this.db, sr = this.sr, hz = sr / this.an.fftSize, n = db.length;
    this.an.getFloatFrequencyData(db);
    const freqs = this.getFreqs(), now = performance.now();
    const med = (lo, hi) => { const a = []; for (let i = lo; i <= hi; i += 2) a.push(db[i]); a.sort((x, y) => x - y); return a[a.length >> 1]; };
    // Töne, die mit einem Ton einer anderen Saite (bis zum 5. Oberton) auf unter 4 Bins zusammenfallen, werden nicht benutzt
    // (3. Oberton von E2 und Grundton H3, 4. Oberton von E2 und Grundton e4). Dort überlagern sich beide Saiten und verfälschen die Messung.
    const res = [];
    freqs.forEach((f0, i) => {
      const found = [], clash = [];
      for (let k = 1; k <= 4; k++) {
        const fk = f0 * k; if (fk > 3000) break;
        let hit = false;
        for (let j = 0; j < freqs.length && !hit; j++) if (j !== i) for (let kk = 1; kk <= 5; kk++) if (Math.abs(fk - freqs[j] * kk) < 4 * hz) { hit = true; break; }
        if (hit) { clash.push(k); continue; }
        const lo = Math.max(2, Math.floor(fk * Math.pow(2, -60 / 1200) / hz)), hi = Math.min(n - 3, Math.ceil(fk * Math.pow(2, 60 / 1200) / hz));
        if (hi <= lo) continue;
        let pi = lo; for (let q = lo; q <= hi; q++) if (db[q] > db[pi]) pi = q;
        if (pi === lo || pi === hi) continue; // kein echter Gipfel im Fenster
        const floor = med(Math.max(2, Math.floor(fk * 0.8 / hz)), Math.min(n - 3, Math.ceil(fk * 1.25 / hz))), prom = db[pi] - floor;
        const a = db[pi - 1], b = db[pi], d = db[pi + 1], den = a - 2 * b + d, delta = den < 0 ? 0.5 * (a - d) / den : 0;
        found.push({ k, prom, amp: db[pi], cents: 1200 * Math.log2((pi + delta) * hz / fk) });
      }
      const strong = found.filter(x => x.prom > 14 && x.amp > -90), f1 = strong.find(x => x.k === 1 && x.prom > 16);
      const active = !!f1 || strong.length >= 2 || (strong.length === 1 && strong[0].prom > 24);
      let cents = null;
      if (active) { let sw = 0, sc = 0; for (const x of strong) { const w = x.prom * x.k * x.k; sw += w; sc += w * x.cents; } cents = sc / sw; }
      res.push({ active, cents });
    });
    this.state = res.map((r, i) => {
      const s = this.state[i] || { cents: 0, seen: 0, live: false };
      if (r.active) { const dlt = Math.abs(r.cents - s.cents); s.cents = s.live ? s.cents * (dlt > 10 ? .4 : .72) + r.cents * (dlt > 10 ? .6 : .28) : r.cents; s.seen = now; s.live = true; } // ruhig bei kleinen Schwankungen, schnell bei großen Sprüngen
      else if (now - s.seen > 1500) s.live = false;
      return { cents: s.cents, seen: s.seen, live: s.live, fresh: r.active };
    });
    this.onFrame(this.state);
  }
  stop() { this.state = []; leaveMic(this); }
}
