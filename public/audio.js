// Klang: Akkorde anspielen (gezupfte Saite, Karplus-Strong), Referenztöne, Metronom, Stimmgerät.
'use strict';
import { midiToFreq, freqToMidi } from './music.js';

let ctx = null;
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
export class Metronome {
  constructor(onBeat) { this.onBeat = onBeat; this.bpm = 90; this.beats = 4; this.sub = 1; this.accent = true; this.running = false; this.timer = null; }
  click(time, level) {
    const c = ac(), o = c.createOscillator(), g = c.createGain();
    o.type = 'square';
    o.frequency.value = level === 2 ? 1760 : level === 1 ? 1175 : 880;
    const v = level === 2 ? 0.35 : level === 1 ? 0.22 : 0.1;
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(v, time + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    o.connect(g).connect(c.destination);
    o.start(time); o.stop(time + 0.06);
  }
  start() {
    if (this.running) return;
    const c = ac();
    this.running = true; this.tick = 0; this.next = c.currentTime + 0.08;
    const look = () => {
      if (!this.running) return;
      const c = ac();
      while (this.next < c.currentTime + 0.12) {
        const perBar = this.beats * this.sub, t = this.tick % perBar, beat = Math.floor(t / this.sub), onBeat = t % this.sub === 0;
        const level = onBeat ? (beat === 0 && this.accent ? 2 : 1) : 0;
        this.click(this.next, level);
        if (onBeat) { const at = this.next, b = beat; setTimeout(() => this.running && this.onBeat && this.onBeat(b), Math.max(0, (at - c.currentTime) * 1000)); }
        this.next += 60 / this.bpm / this.sub;
        this.tick++;
      }
      this.timer = setTimeout(look, 25);
    };
    look();
  }
  stop() { this.running = false; clearTimeout(this.timer); }
}

// ---------- Stimmgerät ----------
// Tonhöhe per Autokorrelation (verbessertes ACF mit Parabel-Interpolation).
export function detectPitch(buf, sr) {
  let n = buf.length, rms = 0;
  for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / n);
  if (rms < 0.01) return { f: 0, rms };
  // Ränder unter Schwelle abschneiden
  let a = 0, b = n - 1; const th = 0.2;
  for (let i = 0; i < n / 2; i++) if (Math.abs(buf[i]) < th) { a = i; break; }
  for (let i = 1; i < n / 2; i++) if (Math.abs(buf[n - i]) < th) { b = n - i; break; }
  const x = buf.slice(a, b); n = x.length;
  const minLag = Math.floor(sr / 1400), maxLag = Math.min(n - 1, Math.floor(sr / 55));
  const c = new Float32Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag++) { let s = 0; for (let i = 0; i < n - lag; i++) s += x[i] * x[i + lag]; c[lag] = s; }
  let d = minLag; while (d < maxLag && c[d] > c[d + 1]) d++;
  let best = -1, pos = -1;
  for (let i = d; i <= maxLag; i++) if (c[i] > best) { best = c[i]; pos = i; }
  if (pos <= 0 || best < c[0] * 0.3) return { f: 0, rms };
  const y1 = c[pos - 1] || 0, y2 = c[pos], y3 = c[pos + 1] || 0;
  const A = (y1 + y3 - 2 * y2) / 2, B = (y3 - y1) / 2;
  const T = A ? pos - B / (2 * A) : pos;
  return { f: sr / T, rms };
}

export class Tuner {
  constructor(onPitch) { this.onPitch = onPitch; this.stream = null; this.raf = 0; this.hist = []; }
  async start() {
    const c = ac();
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const src = c.createMediaStreamSource(this.stream);
    this.an = c.createAnalyser(); this.an.fftSize = 4096;
    src.connect(this.an);
    this.buf = new Float32Array(this.an.fftSize);
    const loop = () => {
      this.an.getFloatTimeDomainData(this.buf);
      const { f, rms } = detectPitch(this.buf, c.sampleRate);
      if (f > 0) { this.hist.push(freqToMidi(f)); if (this.hist.length > 5) this.hist.shift(); }
      else this.hist = [];
      const sorted = [...this.hist].sort((a, b) => a - b), med = sorted.length >= 3 ? sorted[sorted.length >> 1] : null;
      this.onPitch(med, rms);
      this.raf = requestAnimationFrame(loop);
    };
    loop();
  }
  stop() {
    cancelAnimationFrame(this.raf);
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    this.stream = null; this.hist = [];
  }
}
