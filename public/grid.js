// Beat-Grid-Rechnung (ohne Oberfläche): fest (bpm und off) oder dynamisch (beats und downs vom neuronalen Netz).
// Fest: bpm und off (Zeit der "Eins"). Dynamisch (vom neuronalen Netz): beats = alle Beat-Zeiten, downs = Zeiten der Taktanfänge.
import { clamp } from './util.js';

// Das Grid zählt Schläge in Viertelnoten und geht von 4 pro Takt aus (für 6/8 gibt es noch keine eigene Taktart im Grid).
const BEATS_PER_BAR = 4;

// isDownbeat(index, beatsPerBar) kommt von außen (src/music/rhythm/bar.ts), damit die Rechnung nur einmal existiert.
export function makeGrid({ md, cur, quantOn, isDownbeat }) {
  const r3 = v => Math.round(v * 1000) / 1000, r2 = v => Math.round(v * 100) / 100;
  const lowerBound = (arr, t) => { let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid] < t) lo = mid + 1; else hi = mid; } return lo; };
  const dyn = () => !!(md().beats && md().beats.length > 8);
  const hasGrid = () => dyn() || md().bpm > 0;
  const beat = () => {
    if (dyn()) { const bs = md().beats, i = clamp(lowerBound(bs, cur()), 1, bs.length - 1); return bs[i] - bs[i - 1]; }
    return md().bpm > 0 ? 60 / md().bpm : 0;
  };
  const snap = t => {
    if (dyn()) { const bs = md().beats, i = lowerBound(bs, t), c = [bs[i - 1], bs[i]].filter(x => x != null); return c.length ? c.reduce((p, q) => Math.abs(q - t) < Math.abs(p - t) ? q : p) : t; }
    const b = beat(); return b ? Math.max(0, md().off + Math.round((t - md().off) / b) * b) : t;
  };
  const nearIdx = t => { const bs = md().beats, i = lowerBound(bs, t); return i <= 0 ? 0 : i >= bs.length ? bs.length - 1 : (Math.abs(bs[i] - t) < Math.abs(bs[i - 1] - t) ? i : i - 1); };
  // Zeit, die n Beats nach einer Grid-Zeit liegt (n darf gebrochen sein), folgt auch einem schwankenden Tempo
  const beatsFrom = (t0, n) => {
    if (!dyn()) return t0 + n * 60 / md().bpm;
    const bs = md().beats, i0 = nearIdx(t0), f = Math.floor(n), fr = n - f, j = clamp(i0 + f, 0, bs.length - 2), lo = bs[j], hi = bs[j + 1] ?? lo;
    return lo + (hi - lo) * fr;
  };
  const beatsBetween = (t0, t1) => dyn() ? (() => { const bs = md().beats, i0 = nearIdx(t0), i1 = nearIdx(t1), seg = bs[Math.min(i1 + 1, bs.length - 1)] - bs[i1] || 1; return i1 - i0 + (t1 - bs[i1]) / seg; })() : (t1 - t0) / (60 / md().bpm);
  const qnt = t => quantOn() && hasGrid() ? snap(t) : t;
  const gridLines = (t0, t1) => {
    const m = md(), out = [];
    if (dyn()) { const ds = new Set((m.downs || []).map(x => Math.round(x * 1000))); for (let i = lowerBound(m.beats, t0); i < m.beats.length && m.beats[i] <= t1; i++) out.push({ t: m.beats[i], bar: ds.has(Math.round(m.beats[i] * 1000)) }); }
    else if (m.bpm > 0) { const b = 60 / m.bpm; for (let k = Math.ceil((t0 - m.off) / b); k <= Math.floor((t1 - m.off) / b); k++) out.push({ t: m.off + k * b, bar: isDownbeat(k, BEATS_PER_BAR) }); }
    return out;
  };
  // dynamisches Grid in ein festes umwandeln (Ausgleichsgerade durch alle Beats)
  const fitConst = () => {
    const m = md(); if (!dyn()) return; const bs = m.beats, n = bs.length; let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) { sx += i; sy += bs[i]; sxx += i * i; sxy += i * bs[i]; }
    const c1 = (n * sxy - sx * sy) / (n * sxx - sx * sx), c0 = (sy - c1 * sx) / n;
    const id = (m.downs && m.downs.length) ? Math.max(0, bs.findIndex(t => Math.abs(t - m.downs[0]) < .002)) : 0, bar = 4 * c1;
    m.bpm = r2(60 / c1); m.off = (((c0 + c1 * id) % bar) + bar) % bar; delete m.beats; delete m.downs;
  };
  const shiftGrid = dt => {
    const m = md(); if (dyn()) { m.beats = m.beats.map(t => r3(t + dt)); m.downs = (m.downs || []).map(t => r3(t + dt)); }
    else { const bar = 240 / m.bpm; m.off = (((m.off + dt) % bar) + bar) % bar; }
  };
  const setBpmKeep = nb => { // Tempo ändern, die Grid-Linie am Abspielkopf bleibt stehen
    const m = md(), t = cur(); fitConst();
    if (!(m.bpm > 0)) { m.bpm = r2(nb); m.off = t; }
    else { const p = 60 / m.bpm, k = Math.round((t - m.off) / p), tl = m.off + k * p; m.bpm = r2(clamp(nb, 20, 300)); const np = 60 / m.bpm, bar = 4 * np; m.off = (((tl - k * np) % bar) + bar) % bar; }
    m.auto = false;
  };
  return { r2, r3, dyn, hasGrid, beat, snap, beatsFrom, beatsBetween, qnt, gridLines, fitConst, shiftGrid, setBpmKeep };
}
