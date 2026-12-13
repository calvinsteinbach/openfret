/**
 * Beat-Grid-Rechnung ohne Oberfläche. Fest: bpm und off (Zeit der "Eins").
 * Dynamisch (vom neuronalen Netz): beats = alle Beat-Zeiten, downs = Zeiten der Taktanfänge.
 */
import { clamp } from "../../core/format";
import type { TrackMeta } from "../../core/types/player";

/** Das Grid zählt Schläge in Viertelnoten. Ohne Angabe im Track gelten 4 pro Takt. */
export const DEFAULT_BEATS_PER_BAR = 4;
export const MIN_BEATS_PER_BAR = 2;
export const MAX_BEATS_PER_BAR = 12;
/** Schläge pro Takt des Tracks, auf den gültigen Bereich begrenzt. */
export const beatsPerBar = (m: { bpb?: number | undefined }): number =>
  Number.isInteger(m.bpb) &&
  (m.bpb ?? 0) >= MIN_BEATS_PER_BAR &&
  (m.bpb ?? 0) <= MAX_BEATS_PER_BAR
    ? (m.bpb as number)
    : DEFAULT_BEATS_PER_BAR;

export interface GridLine {
  readonly t: number;
  readonly bar: boolean;
}

export interface GridDeps {
  /** Deck-Daten der gewählten Spur (wird bei jedem Zugriff neu gelesen). */
  md(): TrackMeta;
  /** Aktuelle Abspielzeit in Sekunden. */
  cur(): number;
  quantOn(): boolean;
  isDownbeat(index: number, beatsPerBar: number): boolean;
}

export interface Grid {
  r2(v: number): number;
  r3(v: number): number;
  dyn(): boolean;
  hasGrid(): boolean;
  beat(): number;
  snap(t: number): number;
  beatsFrom(t0: number, n: number): number;
  beatsBetween(t0: number, t1: number): number;
  qnt(t: number): number;
  gridLines(t0: number, t1: number): GridLine[];
  fitConst(): void;
  shiftGrid(dt: number): void;
  setBpmKeep(bpm: number): void;
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const r2 = (v: number): number => Math.round(v * 100) / 100;
const mod = (v: number, n: number): number => ((v % n) + n) % n;

/** Erster Index mit arr[i] >= t. */
function lowerBound(arr: readonly number[], t: number): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((arr[mid] ?? 0) < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function makeGrid({ md, cur, quantOn, isDownbeat }: GridDeps): Grid {
  /** Beat-Zeiten, wenn das Grid dynamisch ist (mehr als 8 Beats), sonst null. */
  const beatsOf = (): readonly number[] | null => {
    const b = md().beats;
    return b && b.length > 8 ? b : null;
  };
  const at = (arr: readonly number[], i: number): number => arr[i] ?? 0;
  const dyn = (): boolean => beatsOf() !== null;
  const hasGrid = (): boolean => dyn() || md().bpm > 0;

  const beat = (): number => {
    const bs = beatsOf();
    if (bs) {
      const i = clamp(lowerBound(bs, cur()), 1, bs.length - 1);
      return at(bs, i) - at(bs, i - 1);
    }
    return md().bpm > 0 ? 60 / md().bpm : 0;
  };

  const snap = (t: number): number => {
    const bs = beatsOf();
    if (bs) {
      const i = lowerBound(bs, t);
      const candidates = [bs[i - 1], bs[i]].filter(
        (x): x is number => x != null,
      );
      return candidates.length
        ? candidates.reduce((p, q) =>
            Math.abs(q - t) < Math.abs(p - t) ? q : p,
          )
        : t;
    }
    const b = beat();
    const off = md().off;
    return b ? Math.max(0, off + Math.round((t - off) / b) * b) : t;
  };

  const nearIdx = (bs: readonly number[], t: number): number => {
    const i = lowerBound(bs, t);
    if (i <= 0) return 0;
    if (i >= bs.length) return bs.length - 1;
    return Math.abs(at(bs, i) - t) < Math.abs(at(bs, i - 1) - t) ? i : i - 1;
  };

  /** Zeit, die n Beats nach einer Grid-Zeit liegt (n darf gebrochen sein), folgt auch schwankendem Tempo. */
  const beatsFrom = (t0: number, n: number): number => {
    const bs = beatsOf();
    if (!bs) return t0 + (n * 60) / md().bpm;
    const i0 = nearIdx(bs, t0);
    const whole = Math.floor(n);
    const frac = n - whole;
    const j = clamp(i0 + whole, 0, bs.length - 2);
    const lo = at(bs, j);
    const hi = bs[j + 1] ?? lo;
    return lo + (hi - lo) * frac;
  };

  const beatsBetween = (t0: number, t1: number): number => {
    const bs = beatsOf();
    if (!bs) return (t1 - t0) / (60 / md().bpm);
    const i0 = nearIdx(bs, t0);
    const i1 = nearIdx(bs, t1);
    const seg = at(bs, Math.min(i1 + 1, bs.length - 1)) - at(bs, i1) || 1;
    return i1 - i0 + (t1 - at(bs, i1)) / seg;
  };

  const qnt = (t: number): number => (quantOn() && hasGrid() ? snap(t) : t);

  const gridLines = (t0: number, t1: number): GridLine[] => {
    const m = md();
    const out: GridLine[] = [];
    const bs = beatsOf();
    if (bs) {
      const downs = new Set((m.downs ?? []).map((x) => Math.round(x * 1000)));
      for (let i = lowerBound(bs, t0); i < bs.length && at(bs, i) <= t1; i++)
        out.push({
          t: at(bs, i),
          bar: downs.has(Math.round(at(bs, i) * 1000)),
        });
    } else if (m.bpm > 0) {
      const b = 60 / m.bpm;
      for (
        let k = Math.ceil((t0 - m.off) / b);
        k <= Math.floor((t1 - m.off) / b);
        k++
      )
        out.push({ t: m.off + k * b, bar: isDownbeat(k, beatsPerBar(m)) });
    }
    return out;
  };

  /** Dynamisches Grid in ein festes umwandeln (Ausgleichsgerade durch alle Beats). */
  const fitConst = (): void => {
    const bs = beatsOf();
    if (!bs) return;
    const m = md();
    const n = bs.length;
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < n; i++) {
      sx += i;
      sy += at(bs, i);
      sxx += i * i;
      sxy += i * at(bs, i);
    }
    const c1 = (n * sxy - sx * sy) / (n * sxx - sx * sx);
    const c0 = (sy - c1 * sx) / n;
    const firstDown = m.downs?.[0];
    const id =
      firstDown !== undefined
        ? Math.max(
            0,
            bs.findIndex((t) => Math.abs(t - firstDown) < 0.002),
          )
        : 0;
    const bar = beatsPerBar(m) * c1;
    m.bpm = r2(60 / c1);
    m.off = mod(c0 + c1 * id, bar);
    delete m.beats;
    delete m.downs;
  };

  const shiftGrid = (dt: number): void => {
    const m = md();
    if (dyn() && m.beats) {
      m.beats = m.beats.map((t) => r3(t + dt));
      m.downs = (m.downs ?? []).map((t) => r3(t + dt));
    } else {
      m.off = mod(m.off + dt, (beatsPerBar(m) * 60) / m.bpm);
    }
  };

  /** Tempo ändern, die Grid-Linie am Abspielkopf bleibt stehen. */
  const setBpmKeep = (nb: number): void => {
    const m = md();
    const t = cur();
    fitConst();
    if (!(m.bpm > 0)) {
      m.bpm = r2(nb);
      m.off = t;
    } else {
      const p = 60 / m.bpm;
      const k = Math.round((t - m.off) / p);
      const tl = m.off + k * p;
      m.bpm = r2(clamp(nb, 20, 300));
      const np = 60 / m.bpm;
      m.off = mod(tl - k * np, beatsPerBar(m) * np);
    }
    m.auto = false;
  };

  return {
    r2,
    r3,
    dyn,
    hasGrid,
    beat,
    snap,
    beatsFrom,
    beatsBetween,
    qnt,
    gridLines,
    fitConst,
    shiftGrid,
    setBpmKeep,
  };
}
