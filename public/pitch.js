// Tonhöhenerkennung für das Einzel-Stimmgerät.
// 1. McLeod Pitch Method (MPM): normalisierte Autokorrelation über FFT, erste starke Spitze (vermeidet Oktavfehler),
//    parabolische Interpolation. Liefert eine grobe Grundfrequenz und einen Klarheitswert.
// 2. Verfeinerung: Die Obertöne bis ca. 3 kHz werden einzeln mit einer fensterbasierten DFT vermessen (Parabel durch drei
//    Punkte), jeder Oberton liefert eine Schätzung der Grundfrequenz, gewichtet nach Pegel. Das ergibt Zehntel-Cent-Genauigkeit
//    bei sauberem Signal, auch bei schwachem Grundton (tiefe Saiten, Handy-Mikrofon).
'use strict';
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
let fr = null, fi = null;
// Normalisierte quadratische Differenzfunktion (NSDF) wie bei McLeod
function nsdf(x, maxLag) {
  const n = x.length; let size = 1; while (size < 2 * n) size <<= 1;
  if (!fr || fr.length !== size) { fr = new Float32Array(size); fi = new Float32Array(size); }
  fr.fill(0); fi.fill(0); fr.set(x);
  fft(fr, fi);
  for (let i = 0; i < size; i++) { fr[i] = fr[i] * fr[i] + fi[i] * fi[i]; fi[i] = 0; }
  fft(fr, fi); // Autokorrelation (Rücktransformation eines reellen, symmetrischen Spektrums, bis auf den Faktor size)
  const pre = new Float64Array(n + 1); for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + x[i] * x[i];
  const out = new Float32Array(maxLag + 1);
  for (let t = 0; t <= maxLag; t++) { const m = pre[n - t] + (pre[n] - pre[t]); out[t] = m > 1e-12 ? 2 * (fr[t] / size) / m : 0; }
  return out;
}
export function mpm(x, sr, minF = 55, maxF = 1400) {
  const maxLag = Math.min(x.length >> 1, Math.floor(sr / minF)), minLag = Math.max(2, Math.floor(sr / maxF));
  const c = nsdf(x, maxLag), peaks = [];
  let i = 1; while (i < maxLag && c[i] > 0) i++; // erst bis zum ersten Nulldurchgang
  while (i < maxLag) {
    while (i < maxLag && c[i] <= 0) i++;
    let best = -1, bv = -1; while (i < maxLag && c[i] > 0) { if (c[i] > bv && c[i] >= c[i - 1] && c[i] >= c[i + 1]) { bv = c[i]; best = i; } i++; }
    if (best >= minLag) peaks.push(best);
  }
  if (!peaks.length) return null;
  const mx = Math.max(...peaks.map(p => c[p])), p = peaks.find(q => c[q] >= 0.9 * mx);
  const a = c[p - 1], b = c[p], d = c[p + 1], den = a - 2 * b + d, T = den < 0 ? p + 0.5 * (a - d) / den : p;
  return { f: sr / T, clarity: Math.min(1, b) };
}
// Betrag der DFT bei der Frequenz f (Hann-Fenster ist schon in w eingerechnet)
function dftMag(w, sr, f) {
  const n = w.length, th = 2 * Math.PI * f / sr, cr = Math.cos(th), ci = Math.sin(th);
  let re = 0, im = 0, pr = 1, pi = 0;
  for (let i = 0; i < n; i++) { re += w[i] * pr; im -= w[i] * pi; const nr = pr * cr - pi * ci; pi = pr * ci + pi * cr; pr = nr; }
  return Math.sqrt(re * re + im * im);
}
function refine(x, sr, f0) {
  const n = x.length, w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = x[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));
  const est = []; let maxAmp = 0;
  for (let h = 1; h <= 6 && f0 * h < 3200; h++) {
    const fh = f0 * h; let bf = fh, bm = -1;
    const grid = [-40, -25, -12, 0, 12, 25, 40], mags = grid.map(c => dftMag(w, sr, fh * Math.pow(2, c / 1200)));
    mags.forEach((m, k) => { if (m > bm) { bm = m; bf = k; } });
    let k = bf; if (k === 0 || k === grid.length - 1) continue; // Spitze liegt am Rand: Oberton nicht eindeutig
    const l = Math.log(mags[k - 1] + 1e-12), m0 = Math.log(mags[k] + 1e-12), r = Math.log(mags[k + 1] + 1e-12), den = l - 2 * m0 + r;
    const off = den < 0 ? 0.5 * (l - r) / den : 0, cents = grid[k] + off * (grid[k + 1] - grid[k]), amp = mags[k];
    maxAmp = Math.max(maxAmp, amp); est.push({ h, amp, f: fh * Math.pow(2, cents / 1200) / h });
  }
  const use = est.filter(e => e.amp > maxAmp * 0.12); if (!use.length) return f0;
  let sw = 0, sf = 0; for (const e of use) { const wt = e.amp * Math.sqrt(e.h); sw += wt; sf += wt * e.f; }
  return sf / sw;
}
// Eingang: Zeitsignal (Float32Array), Abtastrate. Ausgabe: { f, clarity, rms } oder f = 0
export function analyzePitch(buf, sr, opts = {}) {
  const n = buf.length; let mean = 0; for (let i = 0; i < n; i++) mean += buf[i]; mean /= n;
  const x = new Float32Array(n); let rms = 0; for (let i = 0; i < n; i++) { x[i] = buf[i] - mean; rms += x[i] * x[i]; } rms = Math.sqrt(rms / n);
  if (rms < (opts.minRms ?? 0.002)) return { f: 0, clarity: 0, rms };
  const r = mpm(x, sr, opts.minF, opts.maxF); if (!r || r.clarity < (opts.minClarity ?? 0.8)) return { f: 0, clarity: r ? r.clarity : 0, rms };
  return { f: refine(x, sr, r.f), clarity: r.clarity, rms };
}
