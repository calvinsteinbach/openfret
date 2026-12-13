/**
 * Tonhöhenerkennung für das Einzel-Stimmgerät.
 * 1. McLeod Pitch Method (MPM): normalisierte Autokorrelation über FFT, erste starke Spitze (vermeidet Oktavfehler),
 *    parabolische Interpolation. Liefert eine grobe Grundfrequenz und einen Klarheitswert.
 * 2. Verfeinerung: Die Obertöne bis ca. 3 kHz werden einzeln mit einer fensterbasierten DFT vermessen (Parabel durch
 *    drei Punkte). Jeder Oberton liefert eine Schätzung der Grundfrequenz, gewichtet nach Pegel. Das ergibt
 *    Zehntelcent-Genauigkeit bei sauberem Signal, auch bei schwachem Grundton (tiefe Saiten, Handy-Mikrofon).
 * Reine Rechnung auf Zahlenfeldern, ohne Browser.
 */

export interface PitchResult {
  /** Grundfrequenz in Hz, 0 wenn nichts erkannt wurde. */
  readonly f: number;
  /** Klarheit 0 bis 1. */
  readonly clarity: number;
  /** Effektivwert des Signals ohne Gleichanteil. */
  readonly rms: number;
}

export interface PitchOptions {
  readonly minF?: number;
  readonly maxF?: number;
  readonly minRms?: number;
  readonly minClarity?: number;
}

/** Schnelle Fourier-Transformation (Radix 2) an Ort und Stelle. Die Länge muss eine Zweierpotenz sein. */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i] ?? 0;
      re[i] = re[j] ?? 0;
      re[j] = tr;
      const ti = im[i] ?? 0;
      im[i] = im[j] ?? 0;
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const h = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < h; k++) {
        const a = i + k;
        const b = a + h;
        const bre = re[b] ?? 0;
        const bim = im[b] ?? 0;
        const tr = bre * cr - bim * ci;
        const ti = bre * ci + bim * cr;
        re[b] = (re[a] ?? 0) - tr;
        im[b] = (im[a] ?? 0) - ti;
        re[a] = (re[a] ?? 0) + tr;
        im[a] = (im[a] ?? 0) + ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

export interface PitchAnalyzer {
  mpm(
    x: Float32Array,
    sampleRate: number,
    minF?: number,
    maxF?: number,
  ): { f: number; clarity: number } | null;
  analyzePitch(
    buffer: Float32Array,
    sampleRate: number,
    options?: PitchOptions,
  ): PitchResult;
}

/** Erzeugt einen Analysator mit eigenen Arbeitspuffern (sie werden zwischen Aufrufen wiederverwendet). */
export function createPitchAnalyzer(): PitchAnalyzer {
  let fr = new Float32Array(0);
  let fi = new Float32Array(0);
  const at = (a: ArrayLike<number>, i: number): number => a[i] ?? 0;

  /** Normalisierte quadratische Differenzfunktion (NSDF) wie bei McLeod. */
  function nsdf(x: Float32Array, maxLag: number): Float32Array {
    const n = x.length;
    let size = 1;
    while (size < 2 * n) size <<= 1;
    if (fr.length !== size) {
      fr = new Float32Array(size);
      fi = new Float32Array(size);
    }
    fr.fill(0);
    fi.fill(0);
    fr.set(x);
    fft(fr, fi);
    for (let i = 0; i < size; i++) {
      fr[i] = at(fr, i) * at(fr, i) + at(fi, i) * at(fi, i);
      fi[i] = 0;
    }
    fft(fr, fi); // Autokorrelation: Rücktransformation eines reellen, symmetrischen Spektrums, bis auf den Faktor size
    const pre = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) pre[i + 1] = at(pre, i) + at(x, i) * at(x, i);
    const out = new Float32Array(maxLag + 1);
    for (let t = 0; t <= maxLag; t++) {
      const m = at(pre, n - t) + (at(pre, n) - at(pre, t));
      out[t] = m > 1e-12 ? (2 * (at(fr, t) / size)) / m : 0;
    }
    return out;
  }

  function mpm(
    x: Float32Array,
    sr: number,
    minF = 55,
    maxF = 1400,
  ): { f: number; clarity: number } | null {
    const maxLag = Math.min(x.length >> 1, Math.floor(sr / minF));
    const minLag = Math.max(2, Math.floor(sr / maxF));
    const c = nsdf(x, maxLag);
    const peaks: number[] = [];
    let i = 1;
    while (i < maxLag && at(c, i) > 0) i++; // erst bis zum ersten Nulldurchgang
    while (i < maxLag) {
      while (i < maxLag && at(c, i) <= 0) i++;
      let best = -1;
      let bv = -1;
      while (i < maxLag && at(c, i) > 0) {
        if (
          at(c, i) > bv &&
          at(c, i) >= at(c, i - 1) &&
          at(c, i) >= at(c, i + 1)
        ) {
          bv = at(c, i);
          best = i;
        }
        i++;
      }
      if (best >= minLag) peaks.push(best);
    }
    if (!peaks.length) return null;
    const mx = Math.max(...peaks.map((p) => at(c, p)));
    const p = peaks.find((q) => at(c, q) >= 0.9 * mx) ?? 0;
    const a = at(c, p - 1);
    const b = at(c, p);
    const d = at(c, p + 1);
    const den = a - 2 * b + d;
    const period = den < 0 ? p + (0.5 * (a - d)) / den : p;
    return { f: sr / period, clarity: Math.min(1, b) };
  }

  /** Betrag der DFT bei der Frequenz f (das Hann-Fenster ist schon in w eingerechnet). */
  function dftMag(w: Float32Array, sr: number, f: number): number {
    const n = w.length;
    const th = (2 * Math.PI * f) / sr;
    const cr = Math.cos(th);
    const ci = Math.sin(th);
    let re = 0;
    let im = 0;
    let pr = 1;
    let pi = 0;
    for (let i = 0; i < n; i++) {
      re += at(w, i) * pr;
      im -= at(w, i) * pi;
      const nr = pr * cr - pi * ci;
      pi = pr * ci + pi * cr;
      pr = nr;
    }
    return Math.sqrt(re * re + im * im);
  }

  function refine(x: Float32Array, sr: number, f0: number): number {
    const n = x.length;
    const w = new Float32Array(n);
    for (let i = 0; i < n; i++)
      w[i] = at(x, i) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
    const est: { h: number; amp: number; f: number }[] = [];
    let maxAmp = 0;
    const grid = [-40, -25, -12, 0, 12, 25, 40];
    for (let h = 1; h <= 6 && f0 * h < 3200; h++) {
      const fh = f0 * h;
      const mags = grid.map((cents) =>
        dftMag(w, sr, fh * Math.pow(2, cents / 1200)),
      );
      let bm = -1;
      let k = 0;
      mags.forEach((m, idx) => {
        if (m > bm) {
          bm = m;
          k = idx;
        }
      });
      if (k === 0 || k === grid.length - 1) continue; // Spitze liegt am Rand: Oberton nicht eindeutig
      const l = Math.log(at(mags, k - 1) + 1e-12);
      const m0 = Math.log(at(mags, k) + 1e-12);
      const r = Math.log(at(mags, k + 1) + 1e-12);
      const den = l - 2 * m0 + r;
      const off = den < 0 ? (0.5 * (l - r)) / den : 0;
      const cents = at(grid, k) + off * (at(grid, k + 1) - at(grid, k));
      const amp = at(mags, k);
      maxAmp = Math.max(maxAmp, amp);
      est.push({ h, amp, f: (fh * Math.pow(2, cents / 1200)) / h });
    }
    const use = est.filter((e) => e.amp > maxAmp * 0.12);
    if (!use.length) return f0;
    let sw = 0;
    let sf = 0;
    for (const e of use) {
      const wt = e.amp * Math.sqrt(e.h);
      sw += wt;
      sf += wt * e.f;
    }
    return sf / sw;
  }

  function analyzePitch(
    buf: Float32Array,
    sr: number,
    opts: PitchOptions = {},
  ): PitchResult {
    const n = buf.length;
    let mean = 0;
    for (let i = 0; i < n; i++) mean += at(buf, i);
    mean /= n;
    const x = new Float32Array(n);
    let rms = 0;
    for (let i = 0; i < n; i++) {
      x[i] = at(buf, i) - mean;
      rms += at(x, i) * at(x, i);
    }
    rms = Math.sqrt(rms / n);
    if (rms < (opts.minRms ?? 0.002)) return { f: 0, clarity: 0, rms };
    const r = mpm(x, sr, opts.minF, opts.maxF);
    if (!r || r.clarity < (opts.minClarity ?? 0.8))
      return { f: 0, clarity: r ? r.clarity : 0, rms };
    return { f: refine(x, sr, r.f), clarity: r.clarity, rms };
  }

  return { mpm, analyzePitch };
}

const shared = createPitchAnalyzer();
/** Tonhöhe eines Zeitsignals. f = 0, wenn zu leise oder zu unklar. */
export const analyzePitch = shared.analyzePitch;
export const mpm = shared.mpm;
