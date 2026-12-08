// Beat This! (Foscarin, Schlüter, Widmer, ISMIR 2024, MIT-Lizenz) im Browser: Log-Mel-Spektrogramm, ONNX-Netz, Nachbearbeitung.
// Läuft in einem Web Worker, damit die Oberfläche nicht einfriert. Die Vor- und Nachbearbeitung entspricht dem Original
// (beat_this/preprocessing.py, inference.py, model/postprocessor.py "minimal").
'use strict';
const SR = 22050, N_FFT = 1024, HOP = 441, N_MELS = 128, F_MIN = 30, F_MAX = 11000, FPS = 50, CHUNK = 1500, BORDER = 6;

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < h; k++) {
      const a = i + k, b = a + h, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
}
// Slaney-Mel-Skala wie torchaudio (mel_scale="slaney", norm=None)
const hz2mel = f => { const fsp = 200 / 3; return f >= 1000 ? 15 + Math.log(f / 1000) / (Math.log(6.4) / 27) : f / fsp; };
const mel2hz = m => { const fsp = 200 / 3; return m >= 15 ? 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15)) : m * fsp; };
function melFilterbank() {
  const nf = N_FFT / 2 + 1, fb = new Float32Array(nf * N_MELS), mp = [], mmin = hz2mel(F_MIN), mmax = hz2mel(F_MAX);
  for (let i = 0; i < N_MELS + 2; i++) mp.push(mel2hz(mmin + (mmax - mmin) * i / (N_MELS + 1)));
  for (let k = 0; k < nf; k++) {
    const f = (SR / 2) * k / (nf - 1);
    for (let m = 0; m < N_MELS; m++) {
      const down = (f - mp[m]) / (mp[m + 1] - mp[m]), up = (mp[m + 2] - f) / (mp[m + 2] - mp[m + 1]);
      fb[k * N_MELS + m] = Math.max(0, Math.min(down, up));
    }
  }
  return fb;
}
function logMel(x) {
  const pad = N_FFT / 2, len = x.length, frames = 1 + Math.floor(len / HOP), nf = N_FFT / 2 + 1;
  const p = new Float32Array(len + 2 * pad);
  p.set(x, pad);
  for (let i = 1; i <= pad; i++) { p[pad - i] = x[Math.min(len - 1, i)]; p[pad + len - 1 + i] = x[Math.max(0, len - 1 - i)]; } // reflect
  const win = new Float32Array(N_FFT); let wsum = 0; for (let i = 0; i < N_FFT; i++) { win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N_FFT); wsum += win[i] * win[i]; }
  const norm = 1 / Math.sqrt(wsum), fb = melFilterbank();
  const lo = new Int32Array(N_MELS).fill(nf), hi = new Int32Array(N_MELS).fill(-1);
  for (let k = 0; k < nf; k++) for (let m = 0; m < N_MELS; m++) if (fb[k * N_MELS + m] > 0) { if (k < lo[m]) lo[m] = k; if (k > hi[m]) hi[m] = k; }
  const re = new Float32Array(N_FFT), im = new Float32Array(N_FFT), mag = new Float32Array(nf), out = new Float32Array(frames * N_MELS);
  for (let f = 0; f < frames; f++) {
    const s = f * HOP;
    for (let i = 0; i < N_FFT; i++) { re[i] = p[s + i] * win[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < nf; k++) mag[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]) * norm;
    for (let m = 0; m < N_MELS; m++) { let v = 0; for (let k = lo[m]; k <= hi[m]; k++) v += mag[k] * fb[k * N_MELS + m]; out[f * N_MELS + m] = Math.log1p(1000 * v); }
    if (f % 500 === 0) self.postMessage({ type: 'progress', stage: 'Spektrogramm', p: f / frames * 0.1 });
  }
  return { spect: out, frames };
}
// split_piece / aggregate_prediction (keep_first), wie im Original
function chunksOf(frames) {
  const starts = []; for (let s = -BORDER; s < frames - BORDER; s += CHUNK - 2 * BORDER) starts.push(s);
  if (frames > CHUNK - 2 * BORDER) starts[starts.length - 1] = frames - (CHUNK - BORDER);
  return starts;
}
function dedupe(peaks, width = 1) {
  const res = []; if (!peaks.length) return res; let p = peaks[0], c = 1;
  for (let i = 1; i < peaks.length; i++) { const p2 = peaks[i]; if (p2 - p <= width) { c++; p += (p2 - p) / c; } else { res.push(p); p = p2; c = 1; } }
  res.push(p); return res;
}
function peaksOf(logits) {
  const n = logits.length, out = [];
  for (let t = 0; t < n; t++) { if (logits[t] <= 0) continue; let m = true; for (let k = Math.max(0, t - 3); k <= Math.min(n - 1, t + 3); k++) if (logits[k] > logits[t]) { m = false; break; } if (m) out.push(t); }
  return dedupe(out);
}
async function run(msg) {
  const base = msg.base; importScripts(base + 'ort/ort.wasm.min.js');
  ort.env.wasm.wasmPaths = base + 'ort/'; ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false;
  const { spect, frames } = logMel(msg.pcm);
  self.postMessage({ type: 'progress', stage: 'Modell laden', p: 0.1 });
  const sess = await ort.InferenceSession.create(new Uint8Array(msg.model), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const beat = new Float32Array(frames).fill(-1000), down = new Float32Array(frames).fill(-1000), starts = chunksOf(frames);
  // keep_first: von hinten nach vorn schreiben, damit frühere Abschnitte spätere überschreiben
  for (let ci = starts.length - 1; ci >= 0; ci--) {
    const st = starts[ci], inp = new Float32Array(CHUNK * N_MELS);
    for (let t = 0; t < CHUNK; t++) { const src = st + t; if (src >= 0 && src < frames) inp.set(spect.subarray(src * N_MELS, (src + 1) * N_MELS), t * N_MELS); }
    const r = await sess.run({ spect: new ort.Tensor('float32', inp, [1, CHUNK, N_MELS]) });
    const b = r.beat.data, d = r.downbeat.data;
    for (let t = BORDER; t < CHUNK - BORDER; t++) { const dst = st + t; if (dst >= 0 && dst < frames) { beat[dst] = b[t]; down[dst] = d[t]; } }
    self.postMessage({ type: 'progress', stage: 'Takt erkennen', p: 0.1 + 0.9 * (starts.length - ci) / starts.length });
  }
  const bf = peaksOf(beat), df = peaksOf(down), bt = bf.map(f => f / FPS);
  const dt = [...new Set(df.map(f => { const t = f / FPS; let bi = 0, bd = 1e9; for (let i = 0; i < bt.length; i++) { const dd = Math.abs(bt[i] - t); if (dd < bd) { bd = dd; bi = i; } } return bt.length ? bt[bi] : t; }))];
  return { beats: bt, downs: dt };
}
self.onmessage = async e => {
  try { self.postMessage({ type: 'done', ...(await run(e.data)) }); }
  catch (err) { self.postMessage({ type: 'error', error: String(err && err.message || err) }); }
};
// Für Tests: Filterbank nach außen geben
self.melFilterbankForTest = melFilterbank;
