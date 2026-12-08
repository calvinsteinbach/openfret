// Klang: Akkorde anspielen (gezupfte Saite, Karplus-Strong), Referenztöne, Metronom, Stimmgerät.
'use strict';
import { midiToFreq, freqToMidi } from './music.js';
import { analyzePitch } from './pitch.js';

let ctx = null;
// iOS: Audio-Sitzung passend setzen. "playback" hört man auch bei stummem Klingelschalter, erlaubt aber kein Mikrofon;
// fürs Stimmgerät muss es "play-and-record" sein.
export function audioMode(t) { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch {} }
export function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Gezupfte Saite als AudioBuffer (einmal je Ton berechnet).
const cache = new Map();
function pluckBuffer(midi) {
  const c = ac(), key = midi;
  if (cache.has(key)) return cache.get(key);
  const sr = c.sampleRate, f = midiToFreq(midi), dur = 2.2, n = Math.floor(sr * dur);
  const buf = c.createBuffer(1, n, sr), d = buf.getChannelData(0);
  const period = Math.max(2, Math.round(sr / f)), ring = new Float32Array(period);
  for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1;
  // leicht gefiltertes Rauschen für einen weicheren Anschlag
  for (let i = 1; i < period; i++) ring[i] = (ring[i] + ring[i - 1]) / 2;
  const decay = 0.996 - Math.min(0.006, f / 200000);
  let p = 0;
  for (let i = 0; i < n; i++) {
    const nx = (p + 1) % period;
    const v = ring[p];
    d[i] = v;
    ring[p] = decay * 0.5 * (v + ring[nx]);
    p = nx;
  }
  cache.set(key, buf);
  return buf;
}

export function pluck(midi, when = 0, gain = 0.5) {
  const c = ac(), src = c.createBufferSource(), g = c.createGain();
  src.buffer = pluckBuffer(midi);
  g.gain.value = gain;
  src.connect(g).connect(c.destination);
  src.start(c.currentTime + when);
  return src;
}

// Akkord anschlagen: Saiten von tief nach hoch, leicht versetzt.
export function strum(midis, spread = 0.035) {
  midis.forEach((m, i) => pluck(m, i * spread, 0.32));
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
export class Tuner {
  // Einzel-Stimmgerät: MPM + Oberton-Verfeinerung (pitch.js), Fenster 8192 Werte, ca. 20 Messungen pro Sekunde
  constructor(onPitch) { this.onPitch = onPitch; this.stream = null; this.raf = 0; this.hist = []; this.last = 0; }
  async start() {
    const c = ac(); audioMode('play-and-record');
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const src = c.createMediaStreamSource(this.stream);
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
  stop() {
    cancelAnimationFrame(this.raf);
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    this.stream = null; this.hist = []; audioMode('auto');
  }
}

// ---------- Polytune: alle Saiten gleichzeitig stimmen ----------
// Spektrum mit 32768 Punkten (1,3 Hz pro Bin), pro Saite werden die ersten Obertöne an der Sollfrequenz gesucht.
// Die Abweichung kommt aus den gefundenen Spitzen (Parabel-Interpolation), gewichtet nach Pegel über dem Grundrauschen.
export class PolyTuner {
  constructor(getFreqs, onFrame) { this.getFreqs = getFreqs; this.onFrame = onFrame; this.stream = null; this.raf = 0; this.state = []; }
  async start() {
    const c = ac(); audioMode('play-and-record');
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const src = c.createMediaStreamSource(this.stream);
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
  stop() { cancelAnimationFrame(this.raf); if (this.stream) this.stream.getTracks().forEach(t => t.stop()); this.stream = null; this.state = []; audioMode('auto'); }
}
