// Beat-Erkennung: Tempo und Raster eines Tracks automatisch bestimmen.
// Verfahren wie in der Musikforschung üblich (Ellis 2007, "Beat Tracking by Dynamic Programming", mit Tempo-Vorwissen nach Davies/Plumbley):
//  1. Spektrum (36 Mel-artige Bänder, logarithmisch), Onset-Stärke = positiver Spektralfluss
//  2. Tempo aus der Autokorrelation der Onset-Stärke, mit Oktav-Gewichtung und Vorliebe für 120 BPM
//  3. Beat-Folge per dynamischer Programmierung (Taktgefühl gegen Onset-Stärke)
//  4. Ausgleichsgerade durch alle Beats: genaues BPM und Startpunkt, ein starres Raster ohne Wackeln
//  5. Taktanfang (die "Eins") aus dem Bass-Fluss: welche der vier Phasen hat am meisten Kick
// Läuft in einem Web Worker, damit die Oberfläche nicht ruckelt.
const WORKER_SRC = `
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
self.onmessage = e => {
  try { self.postMessage(analyse(e.data.x, e.data.sr)); } catch (err) { self.postMessage({ error: String(err) }); }
};
function analyse(x, sr) {
  const N = 1024, H = 256, fps = sr / H, frames = Math.floor((x.length - N) / H);
  if (frames < 200) return { error: 'zu kurz' };
  const NB = 36, fmin = 40, fmax = Math.min(5000, sr / 2 - 100), edge = [];
  for (let b = 0; b <= NB; b++) edge.push(Math.round(fmin * Math.pow(fmax / fmin, b / NB) * N / sr));
  for (let b = 1; b <= NB; b++) if (edge[b] <= edge[b - 1]) edge[b] = edge[b - 1] + 1;
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
  const re = new Float32Array(N), im = new Float32Array(N), S = new Float32Array(frames * NB);
  let mx = -1e9;
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < N; i++) { re[i] = x[f * H + i] * win[i]; im[i] = 0; }
    fft(re, im);
    for (let b = 0; b < NB; b++) { let p = 0; for (let k = edge[b]; k < edge[b + 1]; k++) p += re[k] * re[k] + im[k] * im[k]; p /= (edge[b + 1] - edge[b]); const d = 10 * Math.log10(p + 1e-10); S[f * NB + b] = d; if (d > mx) mx = d; }
  }
  for (let i = 0; i < S.length; i++) if (S[i] < mx - 80) S[i] = mx - 80;
  const lowB = 0; let lowE = 0; while (lowE < NB && edge[lowE + 1] * sr / N < 220) lowE++; lowE = Math.max(2, lowE);
  const o = new Float32Array(frames), low = new Float32Array(frames);
  for (let f = 1; f < frames; f++) {
    let s = 0, l = 0;
    for (let b = 0; b < NB; b++) { const d = S[f * NB + b] - S[(f - 1) * NB + b]; if (d > 0) { s += d; if (b < lowE) l += d; } }
    o[f] = s / NB; low[f] = l / lowE;
  }
  const norm = a => { let m = 0, v = 0; for (let i = 0; i < a.length; i++) m += a[i]; m /= a.length; for (let i = 0; i < a.length; i++) v += (a[i] - m) * (a[i] - m); v = Math.sqrt(v / a.length) || 1; for (let i = 0; i < a.length; i++) a[i] = Math.max(0, (a[i] - m) / v); };
  norm(o); norm(low);
  // 2. Tempo
  const lagMin = Math.floor(fps * 60 / 200), lagMax = Math.ceil(fps * 60 / 55) * 4 + 2, n = frames;
  const ac = new Float32Array(Math.min(lagMax + 2, n - 2));
  for (let l = 1; l < ac.length; l++) { let s = 0; for (let t = 0; t + l < n; t++) s += o[t] * o[t + l]; ac[l] = s / (n - l); }
  const at = l => { const i = Math.floor(l), fr = l - i; return i + 1 < ac.length ? ac[i] * (1 - fr) + ac[i + 1] * fr : 0; };
  const score = l => { const bpm = 60 * fps / l, pr = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.8, 2)); return (at(l) + 0.5 * at(2 * l) + 0.25 * at(4 * l)) * pr; };
  let best = lagMin, bs = -1, sum = 0, cnt = 0;
  for (let l = lagMin; l <= Math.ceil(fps * 60 / 55); l++) { const s = score(l); sum += s; cnt++; if (s > bs) { bs = s; best = l; } }
  let lag = best; { const a = score(best - 1), b = score(best), c = score(best + 1), d = a - 2 * b + c; if (d < 0) lag = best + 0.5 * (a - c) / d; }
  // Oktavfehler vermeiden: Tempo in den Bereich 72 bis 165 BPM falten (Viertel-Ebene, nicht Achtel oder halbe Noten)
  while (60 * fps / lag > 165) lag *= 2;
  while (60 * fps / lag < 72) lag /= 2;
  const conf = bs / (sum / cnt + 1e-9);
  // 3. Beats per dynamischer Programmierung
  const P = lag, loc = new Float32Array(frames);
  for (let t = 0; t < frames; t++) loc[t] = 0.25 * (o[t - 1] || 0) + 0.5 * o[t] + 0.25 * (o[t + 1] || 0);
  const lo = Math.round(P / 2), hi = Math.round(2 * P), pen = new Float32Array(hi + 2), TIGHT = 100;
  for (let d = lo; d <= hi; d++) pen[d] = TIGHT * Math.pow(Math.log(d / P), 2);
  const cum = new Float32Array(frames), back = new Int32Array(frames).fill(-1);
  for (let t = 0; t < frames; t++) {
    let bv = -1e9, bi = -1;
    for (let d = lo; d <= hi; d++) { const p = t - d; if (p < 0) break; const v = cum[p] - pen[d]; if (v > bv) { bv = v; bi = p; } }
    if (bi < 0 || bv < 0) { cum[t] = loc[t]; back[t] = -1; } else { cum[t] = loc[t] + bv; back[t] = bi; }
  }
  let end = frames - 1, ev = -1e9; for (let t = frames - 1; t > frames - 1 - Math.round(2 * P) && t >= 0; t--) if (cum[t] > ev) { ev = cum[t]; end = t; }
  const beats = []; for (let t = end; t >= 0; t = back[t]) { beats.push(t); if (back[t] < 0) break; } beats.reverse();
  if (beats.length < 8) return { error: 'kein Takt gefunden' };
  // 4. Ausgleichsgerade: beat = c0 + c1 * Nummer
  const nums = beats.map(b => Math.round((b - beats[0]) / P));
  let keep = beats.map((_, i) => i), c0 = beats[0], c1 = P;
  for (let it = 0; it < 4; it++) {
    let sx = 0, sy = 0, sxx = 0, sxy = 0; const m = keep.length;
    for (const i of keep) { sx += nums[i]; sy += beats[i]; sxx += nums[i] * nums[i]; sxy += nums[i] * beats[i]; }
    const den = m * sxx - sx * sx; if (!den) break; c1 = (m * sxy - sx * sy) / den; c0 = (sy - c1 * sx) / m;
    keep = beats.map((_, i) => i).filter(i => Math.abs(beats[i] - (c0 + c1 * nums[i])) < 0.25 * c1);
    if (keep.length < 8) break;
  }
  const spb = c1 * H / sr, lat = (N / 4) / sr; // Messwert aus Testsignalen mit bekanntem Takt: der Fluss-Gipfel liegt eine Viertel-Fensterlänge vor dem Anschlag
  const bpm = 60 / spb;
  // 5. Taktanfang aus dem Bass-Fluss
  const ph = [0, 0, 0, 0], pc = [0, 0, 0, 0];
  for (const i of keep) { const t = Math.round(c0 + c1 * nums[i]), v = low[t] + (low[t - 1] || 0) * .5 + (low[t + 1] || 0) * .5; ph[nums[i] & 3] += v; pc[nums[i] & 3]++; }
  let bp = 0, bq = -1; for (let p = 0; p < 4; p++) { const q = pc[p] ? ph[p] / pc[p] : 0; if (q > bq) { bq = q; bp = p; } }
  let off = (c0 * H + N / 2) / sr + lat + bp * spb;
  const bar = 4 * spb; off = ((off % bar) + bar) % bar;
  return { bpm, off, conf, beats: keep.length };
}
`;
let workerUrl = null;
export function detectBeats(mono, sr) {
  return new Promise((ok, no) => {
    workerUrl = workerUrl || URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
    const w = new Worker(workerUrl);
    w.onmessage = e => { w.terminate(); e.data.error ? no(new Error(e.data.error)) : ok(e.data); };
    w.onerror = e => { w.terminate(); no(new Error(e.message || 'Worker-Fehler')); };
    w.postMessage({ x: mono, sr }, [mono.buffer]);
  });
}
