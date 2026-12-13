/**
 * Beat-Erkennung: Tempo und Grid eines Tracks automatisch bestimmen. Verfahren wie in der Musikforschung üblich
 * (Ellis 2007, "Beat Tracking by Dynamic Programming", mit Tempo-Vorwissen nach Davies/Plumbley):
 *  1. Spektrum (36 Mel-artige Bänder, logarithmisch), Onset-Stärke = positiver Spektralfluss
 *  2. Tempo aus der Autokorrelation der Onset-Stärke, mit Oktav-Gewichtung und Vorliebe für 120 BPM
 *  3. Beat-Folge per dynamischer Programmierung (Taktgefühl gegen Onset-Stärke)
 *  4. Ausgleichsgerade durch alle Beats: genaues BPM und Startpunkt, ein starres Grid ohne Wackeln
 *  5. Taktanfang (die "Eins") aus dem Bass-Fluss: welche der vier Phasen hat am meisten Kick
 * Reine Rechnung auf einem Mono-Signal, läuft in einem Web Worker (siehe workers/beats.worker.ts).
 */
import { fft } from "../../core/dsp/fft";

export interface BeatAnalysis {
  /** Tempo in Schlägen pro Minute. */
  bpm: number;
  /** Zeit der "Eins" in Sekunden. */
  off: number;
  /** Verhältnis der besten Tempo-Wertung zum Durchschnitt, als Maß der Sicherheit. */
  conf: number;
  /** Anzahl der Beats, die zur Ausgleichsgeraden beigetragen haben. */
  beats: number;
}

export type BeatAnalysisResult = BeatAnalysis | { error: string };

const at = (a: ArrayLike<number>, i: number): number => a[i] ?? 0;

export function analyseBeats(x: Float32Array, sr: number): BeatAnalysisResult {
  const N = 1024;
  const H = 256;
  const fps = sr / H;
  const frames = Math.floor((x.length - N) / H);
  if (frames < 200) return { error: "zu kurz" };
  const NB = 36;
  const fmin = 40;
  const fmax = Math.min(5000, sr / 2 - 100);
  const edge: number[] = [];
  for (let b = 0; b <= NB; b++)
    edge.push(Math.round((fmin * Math.pow(fmax / fmin, b / NB) * N) / sr));
  for (let b = 1; b <= NB; b++)
    if (at(edge, b) <= at(edge, b - 1)) edge[b] = at(edge, b - 1) + 1;
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++)
    win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  const S = new Float32Array(frames * NB);
  let mx = -1e9;
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < N; i++) {
      re[i] = at(x, f * H + i) * at(win, i);
      im[i] = 0;
    }
    fft(re, im);
    for (let b = 0; b < NB; b++) {
      let p = 0;
      for (let k = at(edge, b); k < at(edge, b + 1); k++)
        p += at(re, k) * at(re, k) + at(im, k) * at(im, k);
      p /= at(edge, b + 1) - at(edge, b);
      const d = 10 * Math.log10(p + 1e-10);
      S[f * NB + b] = d;
      if (d > mx) mx = d;
    }
  }
  for (let i = 0; i < S.length; i++) if (at(S, i) < mx - 80) S[i] = mx - 80;
  let lowE = 0;
  while (lowE < NB && (at(edge, lowE + 1) * sr) / N < 220) lowE++;
  lowE = Math.max(2, lowE);
  const o = new Float32Array(frames);
  const low = new Float32Array(frames);
  for (let f = 1; f < frames; f++) {
    let s = 0;
    let l = 0;
    for (let b = 0; b < NB; b++) {
      const d = at(S, f * NB + b) - at(S, (f - 1) * NB + b);
      if (d > 0) {
        s += d;
        if (b < lowE) l += d;
      }
    }
    o[f] = s / NB;
    low[f] = l / lowE;
  }
  const norm = (a: Float32Array): void => {
    let m = 0;
    let v = 0;
    for (let i = 0; i < a.length; i++) m += at(a, i);
    m /= a.length;
    for (let i = 0; i < a.length; i++) v += (at(a, i) - m) * (at(a, i) - m);
    v = Math.sqrt(v / a.length) || 1;
    for (let i = 0; i < a.length; i++) a[i] = Math.max(0, (at(a, i) - m) / v);
  };
  norm(o);
  norm(low);

  // 2. Tempo
  const lagMin = Math.floor((fps * 60) / 200);
  const lagMax = Math.ceil((fps * 60) / 55) * 4 + 2;
  const n = frames;
  const ac = new Float32Array(Math.min(lagMax + 2, n - 2));
  for (let l = 1; l < ac.length; l++) {
    let s = 0;
    for (let t = 0; t + l < n; t++) s += at(o, t) * at(o, t + l);
    ac[l] = s / (n - l);
  }
  const acAt = (l: number): number => {
    const i = Math.floor(l);
    const fr = l - i;
    return i + 1 < ac.length ? at(ac, i) * (1 - fr) + at(ac, i + 1) * fr : 0;
  };
  const score = (l: number): number => {
    const bpm = (60 * fps) / l;
    const pr = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.8, 2));
    return (acAt(l) + 0.5 * acAt(2 * l) + 0.25 * acAt(4 * l)) * pr;
  };
  let best = lagMin;
  let bs = -1;
  let sum = 0;
  let cnt = 0;
  for (let l = lagMin; l <= Math.ceil((fps * 60) / 55); l++) {
    const s = score(l);
    sum += s;
    cnt++;
    if (s > bs) {
      bs = s;
      best = l;
    }
  }
  let lag = best;
  {
    const a = score(best - 1);
    const b = score(best);
    const c = score(best + 1);
    const d = a - 2 * b + c;
    if (d < 0) lag = best + (0.5 * (a - c)) / d;
  }
  // Oktavfehler vermeiden: Tempo in den Bereich 72 bis 165 BPM falten (Viertel-Ebene, nicht Achtel oder halbe Noten)
  while ((60 * fps) / lag > 165) lag *= 2;
  while ((60 * fps) / lag < 72) lag /= 2;
  const conf = bs / (sum / cnt + 1e-9);

  // 3. Beats per dynamischer Programmierung
  const P = lag;
  const loc = new Float32Array(frames);
  for (let t = 0; t < frames; t++)
    loc[t] = 0.25 * at(o, t - 1) + 0.5 * at(o, t) + 0.25 * at(o, t + 1);
  const lo = Math.round(P / 2);
  const hi = Math.round(2 * P);
  const pen = new Float32Array(hi + 2);
  const TIGHT = 100;
  for (let d = lo; d <= hi; d++) pen[d] = TIGHT * Math.pow(Math.log(d / P), 2);
  const cum = new Float32Array(frames);
  const back = new Int32Array(frames).fill(-1);
  for (let t = 0; t < frames; t++) {
    let bv = -1e9;
    let bi = -1;
    for (let d = lo; d <= hi; d++) {
      const p = t - d;
      if (p < 0) break;
      const v = at(cum, p) - at(pen, d);
      if (v > bv) {
        bv = v;
        bi = p;
      }
    }
    if (bi < 0 || bv < 0) {
      cum[t] = at(loc, t);
      back[t] = -1;
    } else {
      cum[t] = at(loc, t) + bv;
      back[t] = bi;
    }
  }
  let end = frames - 1;
  let ev = -1e9;
  for (let t = frames - 1; t > frames - 1 - Math.round(2 * P) && t >= 0; t--)
    if (at(cum, t) > ev) {
      ev = at(cum, t);
      end = t;
    }
  const beats: number[] = [];
  for (let t = end; t >= 0; t = at(back, t)) {
    beats.push(t);
    if (at(back, t) < 0) break;
  }
  beats.reverse();
  if (beats.length < 8) return { error: "kein Takt gefunden" };

  // 4. Ausgleichsgerade: beat = c0 + c1 * Nummer
  const first = at(beats, 0);
  const nums = beats.map((b) => Math.round((b - first) / P));
  let keep = beats.map((_, i) => i);
  let c0 = first;
  let c1 = P;
  for (let it = 0; it < 4; it++) {
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let sxy = 0;
    const m = keep.length;
    for (const i of keep) {
      sx += at(nums, i);
      sy += at(beats, i);
      sxx += at(nums, i) * at(nums, i);
      sxy += at(nums, i) * at(beats, i);
    }
    const den = m * sxx - sx * sx;
    if (!den) break;
    c1 = (m * sxy - sx * sy) / den;
    c0 = (sy - c1 * sx) / m;
    keep = beats
      .map((_, i) => i)
      .filter(
        (i) => Math.abs(at(beats, i) - (c0 + c1 * at(nums, i))) < 0.25 * c1,
      );
    if (keep.length < 8) break;
  }
  const spb = (c1 * H) / sr;
  // Messwert aus Testsignalen mit bekanntem Takt: der Fluss-Gipfel liegt eine Viertel-Fensterlänge vor dem Anschlag
  const lat = N / 4 / sr;
  const bpm = 60 / spb;

  // 5. Taktanfang aus dem Bass-Fluss
  const ph = [0, 0, 0, 0];
  const pc = [0, 0, 0, 0];
  for (const i of keep) {
    const t = Math.round(c0 + c1 * at(nums, i));
    const v = at(low, t) + at(low, t - 1) * 0.5 + at(low, t + 1) * 0.5;
    const phase = at(nums, i) & 3;
    ph[phase] = at(ph, phase) + v;
    pc[phase] = at(pc, phase) + 1;
  }
  let bp = 0;
  let bq = -1;
  for (let p = 0; p < 4; p++) {
    const q = at(pc, p) ? at(ph, p) / at(pc, p) : 0;
    if (q > bq) {
      bq = q;
      bp = p;
    }
  }
  let off = (c0 * H + N / 2) / sr + lat + bp * spb;
  const bar = 4 * spb;
  off = ((off % bar) + bar) % bar;
  return { bpm, off, conf, beats: keep.length };
}
