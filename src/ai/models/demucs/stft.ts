/**
 * Kurzzeit-Fourier-Transformation wie torch.stft/istft im Aufbau von HTDemucs (Hann-Fenster, normalisiert mit 1/√n_fft,
 * zentriert mit Spiegelrand) und die Umrechnung in das komplexe Spektrogramm als Kanäle ("CaC": Real- und Imaginärteil).
 */
import { fft } from "../../../core/dsp/fft";
import { BINS, FRAMES, HOP, NFFT, SEGMENT } from "./catalog";

/** Periodisches Hann-Fenster (wie torch.hann_window). */
const WINDOW = (() => {
  const w = new Float32Array(NFFT);
  for (let i = 0; i < NFFT; i++)
    w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / NFFT);
  return w;
})();
const NORM = 1 / Math.sqrt(NFFT);
const INV_NORM = 1 / Math.sqrt(NFFT);

/** Spiegelrand wie torch reflect (ohne den Randwert zu wiederholen). */
function reflect(i: number, n: number): number {
  const period = 2 * (n - 1);
  let k = ((i % period) + period) % period;
  if (k >= n) k = period - k;
  return k;
}

/** Signal mit Spiegelrand auffüllen: left Samples davor, right danach. */
export function padReflect(
  x: Float32Array,
  left: number,
  right: number,
): Float32Array {
  const out = new Float32Array(left + x.length + right);
  for (let i = 0; i < out.length; i++)
    out[i] = x[reflect(i - left, x.length)] ?? 0;
  return out;
}

/** Geometrie der Abschnitte: Auffüllung, Länge des aufgefüllten Signals. */
export const PAD = (HOP / 2) * 3;
const LE = Math.ceil(SEGMENT / HOP);

/**
 * Spektrogramm eines Abschnitts (zwei Kanäle à SEGMENT Samples) im Eingabeformat des Netzes:
 * [4 Kanäle: L.re, L.im, R.re, R.im][BINS][FRAMES], zeilenweise.
 */
export function spectrogram(
  left: Float32Array,
  right: Float32Array,
): Float32Array {
  const out = new Float32Array(4 * BINS * FRAMES);
  const re = new Float32Array(NFFT);
  const im = new Float32Array(NFFT);
  [left, right].forEach((ch, c) => {
    // erst der Rand des Modells (PAD), dann der Rand von torch.stft (center)
    const padded = padReflect(
      padReflect(ch, PAD, PAD + LE * HOP - ch.length),
      NFFT / 2,
      NFFT / 2,
    );
    for (let f = 0; f < FRAMES; f++) {
      const start = (f + 2) * HOP; // die ersten beiden Zeitschritte schneidet das Modell ab
      for (let i = 0; i < NFFT; i++) {
        re[i] = (padded[start + i] ?? 0) * (WINDOW[i] ?? 0);
        im[i] = 0;
      }
      fft(re, im);
      for (let k = 0; k < BINS; k++) {
        out[(c * 2 * BINS + k) * FRAMES + f] = (re[k] ?? 0) * NORM;
        out[((c * 2 + 1) * BINS + k) * FRAMES + f] = (im[k] ?? 0) * NORM;
      }
    }
  });
  return out;
}

/**
 * Umkehrung: ein Spektrogramm einer Quelle ([4][BINS][FRAMES], Beginn bei offset im Array) wird zu zwei Kanälen à SEGMENT Samples.
 * Ergebnis wird auf out[0] und out[1] aufaddiert.
 */
export function addInverse(
  spec: Float32Array,
  offset: number,
  out: readonly [Float32Array, Float32Array],
): void {
  const frames = FRAMES + 4; // je zwei Zeitschritte Rand, die das Modell weglässt (Nullen)
  const total = (frames - 1) * HOP + NFFT;
  const re = new Float32Array(NFFT);
  const im = new Float32Array(NFFT);
  for (let c = 0; c < 2; c++) {
    const acc = new Float32Array(total);
    const env = new Float32Array(total);
    for (let f = 0; f < frames; f++) {
      const t = f - 2;
      re.fill(0);
      im.fill(0);
      if (t >= 0 && t < FRAMES) {
        for (let k = 0; k < BINS; k++) {
          const a = spec[offset + (c * 2 * BINS + k) * FRAMES + t] ?? 0;
          const b = spec[offset + ((c * 2 + 1) * BINS + k) * FRAMES + t] ?? 0;
          // Umkehr-FFT über Vorwärts-FFT: ifft(z) = conj(fft(conj(z))) / n; Spiegelhälfte aus der Symmetrie
          re[k] = a;
          im[k] = -b;
          if (k > 0) {
            re[NFFT - k] = a;
            im[NFFT - k] = b;
          }
        }
        // Bin BINS (Nyquist) fehlt im Modell und ist 0
      }
      fft(re, im);
      const base = f * HOP;
      for (let i = 0; i < NFFT; i++) {
        const w = WINDOW[i] ?? 0;
        acc[base + i] = (acc[base + i] ?? 0) + (re[i] ?? 0) * INV_NORM * w; // irfft teilt durch n_fft, normalized=True multipliziert mit √n_fft
        env[base + i] = (env[base + i] ?? 0) + w * w;
      }
    }
    // center: NFFT/2 am Anfang weg, dann das Modell-PAD
    const dst = out[c];
    if (!dst) continue;
    for (let i = 0; i < SEGMENT; i++) {
      const j = NFFT / 2 + PAD + i;
      const e = env[j] ?? 0;
      dst[i] = (dst[i] ?? 0) + (e > 1e-11 ? (acc[j] ?? 0) / e : 0);
    }
  }
}
