/**
 * Vorverarbeitung für Beat This!: Log-Mel-Spektrogramm wie im Original (beat_this/preprocessing.py):
 * 22,05 kHz mono, FFT 1024, Hop 441 (50 Bilder pro Sekunde), 128 Mel-Bänder von 30 bis 11000 Hz (Slaney-Skala wie
 * torchaudio mel_scale="slaney", norm=None), log1p(1000 * Betrag).
 */
import { fft } from "../../../core/dsp/fft";

export const SAMPLE_RATE = 22050;
export const N_FFT = 1024;
export const HOP = 441;
export const N_MELS = 128;
export const F_MIN = 30;
export const F_MAX = 11000;
/** Bilder pro Sekunde des Spektrogramms. */
export const FPS = 50;

const FSP = 200 / 3;
const hz2mel = (f: number): number =>
  f >= 1000 ? 15 + Math.log(f / 1000) / (Math.log(6.4) / 27) : f / FSP;
const mel2hz = (m: number): number =>
  m >= 15 ? 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15)) : m * FSP;

const at = (a: ArrayLike<number>, i: number): number => a[i] ?? 0;

export function melFilterbank(): Float32Array {
  const nf = N_FFT / 2 + 1;
  const fb = new Float32Array(nf * N_MELS);
  const mp: number[] = [];
  const mmin = hz2mel(F_MIN);
  const mmax = hz2mel(F_MAX);
  for (let i = 0; i < N_MELS + 2; i++)
    mp.push(mel2hz(mmin + ((mmax - mmin) * i) / (N_MELS + 1)));
  for (let k = 0; k < nf; k++) {
    const f = ((SAMPLE_RATE / 2) * k) / (nf - 1);
    for (let m = 0; m < N_MELS; m++) {
      const down = (f - at(mp, m)) / (at(mp, m + 1) - at(mp, m));
      const up = (at(mp, m + 2) - f) / (at(mp, m + 2) - at(mp, m + 1));
      fb[k * N_MELS + m] = Math.max(0, Math.min(down, up));
    }
  }
  return fb;
}

export interface Spectrogram {
  /** frames × N_MELS Werte, Bild für Bild. */
  readonly spect: Float32Array;
  readonly frames: number;
}

export function logMel(
  x: Float32Array,
  onProgress?: (fraction: number) => void,
): Spectrogram {
  const pad = N_FFT / 2;
  const len = x.length;
  const frames = 1 + Math.floor(len / HOP);
  const nf = N_FFT / 2 + 1;
  const p = new Float32Array(len + 2 * pad);
  p.set(x, pad);
  for (let i = 1; i <= pad; i++) {
    // Rand spiegeln (reflect)
    p[pad - i] = at(x, Math.min(len - 1, i));
    p[pad + len - 1 + i] = at(x, Math.max(0, len - 1 - i));
  }
  const win = new Float32Array(N_FFT);
  let wsum = 0;
  for (let i = 0; i < N_FFT; i++) {
    win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N_FFT);
    wsum += at(win, i) * at(win, i);
  }
  const norm = 1 / Math.sqrt(wsum);
  const fb = melFilterbank();
  const lo = new Int32Array(N_MELS).fill(nf);
  const hi = new Int32Array(N_MELS).fill(-1);
  for (let k = 0; k < nf; k++)
    for (let m = 0; m < N_MELS; m++)
      if (at(fb, k * N_MELS + m) > 0) {
        if (k < at(lo, m)) lo[m] = k;
        if (k > at(hi, m)) hi[m] = k;
      }
  const re = new Float32Array(N_FFT);
  const im = new Float32Array(N_FFT);
  const mag = new Float32Array(nf);
  const out = new Float32Array(frames * N_MELS);
  for (let f = 0; f < frames; f++) {
    const s = f * HOP;
    for (let i = 0; i < N_FFT; i++) {
      re[i] = at(p, s + i) * at(win, i);
      im[i] = 0;
    }
    fft(re, im);
    for (let k = 0; k < nf; k++)
      mag[k] = Math.sqrt(at(re, k) * at(re, k) + at(im, k) * at(im, k)) * norm;
    for (let m = 0; m < N_MELS; m++) {
      let v = 0;
      for (let k = at(lo, m); k <= at(hi, m); k++)
        v += at(mag, k) * at(fb, k * N_MELS + m);
      out[f * N_MELS + m] = Math.log1p(1000 * v);
    }
    if (f % 500 === 0) onProgress?.(f / frames);
  }
  return { spect: out, frames };
}
