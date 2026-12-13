/**
 * Wellenform im Deck: Zoom-Ansicht um den Abspielkopf und Übersicht über den ganzen Track.
 * Gezeichnet wird aus einem Schnappschuss (WaveView), der Player hält den Zustand.
 */
import { clamp } from "../core/format";
import { $opt } from "./dom";

export interface GridLine {
  t: number;
  bar: boolean;
}
export interface WaveView {
  /** Position des Abspielkopfs in Sekunden */
  t: number;
  A: number | null | undefined;
  B: number | null | undefined;
  peaks: Float32Array | null | undefined;
  zoom: number;
  dur: number;
  cues: readonly (number | null | undefined)[];
  gridLines(from: number, to: number): GridLine[];
}

export interface Palette {
  c: string;
  w: string;
  cues: string[];
  rgb: string;
}

// Deck-Farben kommen aus der gewählten Akzentfarbe (CSS-Variablen --dkc, --dkw, --dk1 bis --dk4), so bleibt die Palette stimmig
let palKey: string | null = null;
let palV: Palette | null = null;
const CUE_FALLBACK = ["#ff453a", "#30d158", "#0a84ff", "#ffd60a"];
export const pal = (): Palette => {
  const k = document.documentElement.dataset["accent"] || "indigo";
  if (k !== palKey || !palV) {
    const cs = getComputedStyle(document.documentElement);
    const g = (n: string): string => cs.getPropertyValue(n).trim();
    const c = g("--dkc") || "#ff9f0a";
    const n = parseInt(c.slice(1), 16);
    palV = {
      c,
      w: g("--dkw") || "#5ac8fa",
      cues: [g("--dk1"), g("--dk2"), g("--dk3"), g("--dk4")].map(
        (x, i) => x || CUE_FALLBACK[i] || "#fff",
      ),
      rgb: `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`,
    };
    palKey = k;
  }
  return palV;
};

function canvasSize(
  cv: HTMLCanvasElement,
): [CanvasRenderingContext2D, number, number] {
  const w = cv.clientWidth || 300;
  const h = cv.clientHeight || 80;
  const d = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(w * d)) {
    cv.width = Math.round(w * d);
    cv.height = Math.round(h * d);
  }
  const g = cv.getContext("2d");
  if (!g) throw new Error("Zeichenfläche nicht verfügbar");
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, w, h);
  return [g, w, h];
}

interface OverviewCache {
  c: HTMLCanvasElement;
  w: number;
  h: number;
  pk: Float32Array;
}
let ovCache: OverviewCache | null = null; // fertig gezeichnete Übersicht, damit pro Bild nur Linien und Abspielkopf dazukommen
export const resetOverview = (): void => {
  ovCache = null;
};

const at = (a: ArrayLike<number>, i: number): number => a[i] ?? 0;

export function paintZoom(deck: ParentNode, v: WaveView): void {
  const { A, B, peaks, zoom, gridLines } = v;
  const cv = $opt<HTMLCanvasElement>("#wz", deck);
  if (!cv) return;
  const [g, w, h] = canvasSize(cv);
  const t0 = v.t;
  const pps = w / zoom;
  const left = t0 - zoom / 2;
  const X = (t: number): number => (t - left) * pps;
  if (A != null) {
    const xa = X(A);
    const xb = B != null ? X(B) : w + 5;
    g.fillStyle = `rgba(${pal().rgb},.22)`;
    g.fillRect(xa, 0, xb - xa, h);
  }
  for (const { t, bar } of gridLines(left, left + zoom)) {
    const x = Math.round(X(t)) + 0.5;
    g.strokeStyle = bar ? "rgba(255,255,255,.4)" : "rgba(255,255,255,.16)";
    g.lineWidth = bar ? 1.5 : 1;
    g.beginPath();
    g.moveTo(x, bar ? 0 : h * 0.3);
    g.lineTo(x, bar ? h : h * 0.7);
    g.stroke();
  }
  if (peaks) {
    // Ein geschlossener Umriss aus den Spitzenwerten: jeder Wert wirkt anteilig, so wandert das Bild ruhig und ohne Flackern
    const i0 = Math.max(0, Math.floor(left * 100) - 1);
    const i1 = Math.min(peaks.length - 1, Math.ceil((left + zoom) * 100) + 1);
    const mid = h / 2;
    const amp = (h - 10) / 2;
    if (i1 > i0) {
      const step = Math.max(1, Math.floor((i1 - i0) / (w * 1.2)));
      const pts: [number, number][] = [];
      for (let q = i0; q <= i1; q += step) {
        let m = at(peaks, q);
        for (let r = 1; r < step && q + r <= i1; r++)
          if (at(peaks, q + r) > m) m = at(peaks, q + r);
        pts.push([X((q + step / 2) / 100), Math.max(0.6, m * amp)]);
      }
      g.beginPath();
      pts.forEach(([x, a], k) =>
        k ? g.lineTo(x, mid - a) : g.moveTo(x, mid - a),
      );
      for (let k = pts.length - 1; k >= 0; k--)
        g.lineTo(pts[k]?.[0] ?? 0, mid + (pts[k]?.[1] ?? 0));
      g.closePath();
      g.fillStyle = pal().w;
      g.fill();
    }
  }
  g.font = "700 11px system-ui";
  v.cues.forEach((c, i) => {
    if (c == null) return;
    const x = X(c);
    if (x < -4 || x > w + 4) return;
    g.fillStyle = pal().cues[i] ?? "#fff";
    g.fillRect(x - 1, 0, 2, h);
    g.fillRect(x, 0, 14, 14);
    g.fillStyle = "#000";
    g.fillText(String(i + 1), x + 4, 11);
  });
  const marks: [number | null | undefined, string][] = [
    [A, "IN"],
    [B, "OUT"],
  ];
  for (const [t, lab] of marks)
    if (t != null) {
      const x = X(t);
      g.fillStyle = pal().c;
      g.fillRect(x - 1.5, 0, 3, h);
      g.fillText(lab, clamp(x + (lab === "IN" ? 5 : -24), 2, w - 26), h - 5);
    }
  g.fillStyle = "#fff";
  g.fillRect(w / 2 - 1, 0, 2, h);
}

export function paintOverview(deck: ParentNode, v: WaveView): void {
  const { A, B, peaks } = v;
  const cv = $opt<HTMLCanvasElement>("#wo", deck);
  if (!cv) return;
  const [g, w, h] = canvasSize(cv);
  const D = v.dur || 1;
  const X = (t: number): number => clamp(t / D, 0, 1) * w;
  if (
    peaks &&
    (!ovCache || ovCache.w !== w || ovCache.h !== h || ovCache.pk !== peaks)
  ) {
    const oc = document.createElement("canvas");
    oc.width = cv.width;
    oc.height = cv.height;
    const og = oc.getContext("2d");
    if (!og) throw new Error("Zeichenfläche nicht verfügbar");
    const d = cv.width / w;
    og.setTransform(d, 0, 0, d, 0, 0);
    og.fillStyle = pal().w;
    og.globalAlpha = 0.8;
    const per = peaks.length / w;
    og.beginPath();
    const top: [number, number][] = [];
    const bot: [number, number][] = [];
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (
        let j = Math.floor(x * per);
        j < Math.min(peaks.length, Math.floor((x + 1) * per) + 1);
        j++
      )
        if (at(peaks, j) > m) m = at(peaks, j);
      const a = Math.max(0.5, (m * (h - 4)) / 2);
      top.push([x + 0.5, h / 2 - a]);
      bot.push([x + 0.5, h / 2 + a]);
    }
    top.forEach(([x, y], k) => (k ? og.lineTo(x, y) : og.moveTo(x, y)));
    for (let k = bot.length - 1; k >= 0; k--)
      og.lineTo(bot[k]?.[0] ?? 0, bot[k]?.[1] ?? 0);
    og.closePath();
    og.fill();
    ovCache = { c: oc, w, h, pk: peaks };
  }
  if (A != null) {
    g.fillStyle = `rgba(${pal().rgb},.3)`;
    g.fillRect(X(A), 0, (B != null ? X(B) : w) - X(A), h);
  }
  if (ovCache) {
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(ovCache.c, 0, 0);
    g.restore();
  }
  v.cues.forEach((c, i) => {
    if (c != null) {
      g.fillStyle = pal().cues[i] ?? "#fff";
      g.fillRect(X(c) - 1, 0, 2, h);
    }
  });
  g.fillStyle = "#fff";
  g.fillRect(X(v.t) - 1, 0, 2, h);
}
