// Klang: Akkorde anspielen (gezupfte Saite, Karplus-Strong), Referenztöne, Metronom, Stimmgerät.
'use strict';
import { midiToFreq, freqToMidi } from './music.js';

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
    const c = ac(); audioMode('play-and-record');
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
      if (r.active) { s.cents = s.live ? s.cents * 0.55 + r.cents * 0.45 : r.cents; s.seen = now; s.live = true; }
      else if (now - s.seen > 1500) s.live = false;
      return { cents: s.cents, seen: s.seen, live: s.live, fresh: r.active };
    });
    this.onFrame(this.state);
  }
  stop() { cancelAnimationFrame(this.raf); if (this.stream) this.stream.getTracks().forEach(t => t.stop()); this.stream = null; this.state = []; audioMode('auto'); }
}
