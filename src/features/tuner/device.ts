/**
 * Das Gehäuse des Stimmgeräts, wie ein echtes Gerät gezeichnet: gebürstetes Graphitmetall mit Fase, Schrauben,
 * Siebdruck-Beschriftung und ein eingelassenes Anzeigefenster mit Glasreflex. Gehäuse und Glas ändern sich nicht
 * und werden einmal pro Größe vorgerendert. Die Szenen zeichnen nur in das Fenster.
 */

import layoutJson from "./device-layout.json";

export interface DeviceLayout {
  /** Rand links und rechts bis zum Fenster (px) */
  marginX: number;
  /** Platz oben für die Beschriftung (px) */
  top: number;
  /** Rand unten (px) */
  bottom: number;
}

export interface Device {
  /** Gehäuse zeichnen, die Szene ins Fenster zeichnen lassen, dann das Glas darüberlegen. */
  draw(
    g: CanvasRenderingContext2D,
    w: number,
    h: number,
    scene: (g: CanvasRenderingContext2D, iw: number, ih: number) => void,
  ): void;
}

interface Cache {
  key: string;
  body: HTMLCanvasElement;
  glass: HTMLCanvasElement;
}

const rr = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void => {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
};

function makeCanvas(
  w: number,
  h: number,
  d: number,
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.round(w * d);
  c.height = Math.round(h * d);
  const g = c.getContext("2d") as CanvasRenderingContext2D;
  g.setTransform(d, 0, 0, d, 0, 0);
  return [c, g];
}

function screw(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  turn: number,
): void {
  const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  gr.addColorStop(0, "#d9dce0");
  gr.addColorStop(0.55, "#8f949b");
  gr.addColorStop(1, "#4a4d52");
  g.fillStyle = "rgba(0,0,0,.45)";
  g.beginPath();
  g.arc(x + 0.6, y + 1, r * 1.12, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#2b2d31";
  g.lineWidth = Math.max(1.2, r * 0.28);
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x - Math.cos(turn) * r * 0.62, y - Math.sin(turn) * r * 0.62);
  g.lineTo(x + Math.cos(turn) * r * 0.62, y + Math.sin(turn) * r * 0.62);
  g.stroke();
}

function renderBody(
  w: number,
  h: number,
  d: number,
  title: string,
  sub: string,
  L: DeviceLayout,
): HTMLCanvasElement {
  const [c, g] = makeCanvas(w, h, d);
  const bx = 4;
  const by = 2;
  const bw = w - 8;
  const bh = h - 8;
  const rad = Math.min(w, h) * 0.06;
  // Schlagschatten
  g.save();
  g.shadowColor = "rgba(0,0,0,.55)";
  g.shadowBlur = 10;
  g.shadowOffsetY = 4;
  g.fillStyle = "#1d1e21";
  rr(g, bx, by, bw, bh, rad);
  g.fill();
  g.restore();
  // Metallfläche
  const base = g.createLinearGradient(0, by, 0, by + bh);
  base.addColorStop(0, "#4a4d53");
  base.addColorStop(0.08, "#383b40");
  base.addColorStop(0.55, "#2a2c30");
  base.addColorStop(1, "#1e1f22");
  g.fillStyle = base;
  rr(g, bx, by, bw, bh, rad);
  g.fill();
  // gebürstet: feine waagerechte Striche, fest verteilt
  g.save();
  rr(g, bx, by, bw, bh, rad);
  g.clip();
  let s = 11;
  const rnd = (): number => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  for (let i = 0; i < bh * 1.2; i++) {
    const y = by + rnd() * bh;
    const x0 = bx + rnd() * bw * 0.5;
    g.strokeStyle =
      rnd() > 0.5
        ? `rgba(255,255,255,${0.012 + rnd() * 0.04})`
        : `rgba(0,0,0,${0.03 + rnd() * 0.07})`;
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(x0 + bw * (0.4 + rnd() * 0.6), y);
    g.stroke();
  }
  // Glanzlicht von oben links
  const sheen = g.createLinearGradient(bx, by, bx + bw * 0.8, by + bh * 0.6);
  sheen.addColorStop(0, "rgba(255,255,255,.10)");
  sheen.addColorStop(0.5, "rgba(255,255,255,0)");
  g.fillStyle = sheen;
  g.fillRect(bx, by, bw, bh);
  g.restore();
  // Fase: helle Kante oben links, dunkle unten rechts
  g.lineWidth = 1.6;
  const edge = g.createLinearGradient(bx, by, bx + bw, by + bh);
  edge.addColorStop(0, "rgba(255,255,255,.45)");
  edge.addColorStop(0.5, "rgba(255,255,255,.08)");
  edge.addColorStop(1, "rgba(0,0,0,.6)");
  g.strokeStyle = edge;
  rr(g, bx + 0.8, by + 0.8, bw - 1.6, bh - 1.6, rad - 0.8);
  g.stroke();
  // Schrauben
  const sr = Math.max(3.5, w * 0.012);
  const sx = bx + rad * 0.62;
  const sy = by + rad * 0.62;
  screw(g, sx, sy, sr, 0.5);
  screw(g, bx + bw - rad * 0.62, sy, sr, 2.2);
  screw(g, sx, by + bh - rad * 0.62, sr, 1.1);
  screw(g, bx + bw - rad * 0.62, by + bh - rad * 0.62, sr, 0.2);
  // Siebdruck
  g.textBaseline = "middle";
  g.fillStyle = "rgba(240,240,236,.82)";
  g.textAlign = "center";
  const ty = by + L.top * 0.42;
  g.font = `800 ${Math.round(w * 0.04)}px "Helvetica Neue",Arial,sans-serif`;
  g.save();
  (g as unknown as { letterSpacing: string }).letterSpacing =
    `${Math.round(w * 0.006)}px`;
  g.fillText(title, w / 2, ty);
  g.font = `600 ${Math.round(w * 0.022)}px "Helvetica Neue",Arial,sans-serif`;
  g.fillStyle = "rgba(240,240,236,.5)";
  g.fillText(sub, w / 2, ty + w * 0.038);
  g.restore();
  // Fenster: Fase außen, tiefer Einschnitt
  const wx = L.marginX;
  const wy = by + L.top;
  const ww = w - L.marginX * 2;
  const wh = h - by - L.top - L.bottom - 4;
  const wr = Math.min(ww, wh) * 0.05;
  g.fillStyle = "rgba(255,255,255,.14)";
  rr(g, wx - 2, wy - 2 + 1.5, ww + 4, wh + 4, wr + 2);
  g.fill();
  g.fillStyle = "rgba(0,0,0,.7)";
  rr(g, wx - 2, wy - 2 - 1, ww + 4, wh + 4, wr + 2);
  g.fill();
  g.fillStyle = "#07080a";
  rr(g, wx, wy, ww, wh, wr);
  g.fill();
  // Innenschatten oben und links im Fenster
  g.save();
  rr(g, wx, wy, ww, wh, wr);
  g.clip();
  const inner = g.createLinearGradient(0, wy, 0, wy + wh * 0.18);
  inner.addColorStop(0, "rgba(0,0,0,.75)");
  inner.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = inner;
  g.fillRect(wx, wy, ww, wh * 0.18);
  const innerL = g.createLinearGradient(wx, 0, wx + ww * 0.06, 0);
  innerL.addColorStop(0, "rgba(0,0,0,.55)");
  innerL.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = innerL;
  g.fillRect(wx, wy, ww * 0.06, wh);
  g.restore();
  return c;
}

function renderGlass(
  w: number,
  h: number,
  d: number,
  L: DeviceLayout,
): HTMLCanvasElement {
  const [c, g] = makeCanvas(w, h, d);
  const wx = L.marginX;
  const wy = 2 + L.top;
  const ww = w - L.marginX * 2;
  const wh = h - 2 - L.top - L.bottom - 4;
  const wr = Math.min(ww, wh) * 0.05;
  g.save();
  rr(g, wx, wy, ww, wh, wr);
  g.clip();
  // diagonaler Reflex
  const gl = g.createLinearGradient(wx, wy, wx + ww * 0.7, wy + wh * 0.9);
  gl.addColorStop(0, "rgba(255,255,255,.13)");
  gl.addColorStop(0.32, "rgba(255,255,255,.05)");
  gl.addColorStop(0.34, "rgba(255,255,255,0)");
  g.fillStyle = gl;
  g.fillRect(wx, wy, ww, wh);
  // Lichtkante oben
  const top = g.createLinearGradient(0, wy, 0, wy + 6);
  top.addColorStop(0, "rgba(255,255,255,.22)");
  top.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = top;
  g.fillRect(wx, wy, ww, 6);
  g.restore();
  return c;
}

type Kind = keyof typeof layoutJson;

/** Seitenverhältnis (Höhe / Breite) des Gerätebilds */
export const deviceAspect = (kind: Kind): number =>
  layoutJson[kind].image[1]! / layoutJson[kind].image[0]!;
/** Fenster des Geräts als Bruchteile von Breite und Höhe: [links, oben, rechts, unten] */
export const deviceWindow = (kind: Kind): readonly number[] =>
  layoutJson[kind].window;

function loadImage(src: string): { img: HTMLImageElement; ok: () => boolean } {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  return { img, ok: () => img.complete && img.naturalWidth > 0 };
}

/**
 * Das Gerät aus einem gerenderten Bild (tools/render_tuner.py, Blender): Gehäuse darunter, Szene im Fenster, der
 * Glasreflex additiv darüber. Solange die Bilder nicht geladen sind (oder fehlen), zeichnet das gezeichnete Gerät.
 */
export function createDevice(kind: Kind, base = "./tuner/"): Device {
  const body = loadImage(`${base}body-${kind}.webp`);
  const glass = loadImage(`${base}glass-${kind}.webp`);
  const [fx0, fy0, fx1, fy1] = layoutJson[kind].window as [
    number,
    number,
    number,
    number,
  ];
  const fallback = createFallbackDevice(
    "OPENFRET",
    layoutJson[kind].title,
    (w, h) => ({
      marginX: fx0 * w,
      top: fy0 * h - 2,
      bottom: (1 - fy1) * h - 2,
    }),
  );
  return {
    draw(g, w, h, scene) {
      if (!body.ok() || !glass.ok()) return fallback.draw(g, w, h, scene);
      g.clearRect(0, 0, w, h);
      g.drawImage(body.img, 0, 0, w, h);
      const wx = fx0 * w;
      const wy = fy0 * h;
      const ww = (fx1 - fx0) * w;
      const wh = (fy1 - fy0) * h;
      g.save();
      g.beginPath();
      g.roundRect(wx, wy, ww, wh, Math.min(ww, wh) * 0.03);
      g.clip();
      g.translate(wx, wy);
      scene(g, ww, wh);
      g.restore();
      g.save();
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = 0.32;
      g.drawImage(glass.img, 0, 0, w, h);
      g.restore();
    },
  };
}

export function createFallbackDevice(
  title: string,
  sub: string,
  layout: (w: number, h: number) => DeviceLayout,
): Device {
  let cache: Cache | null = null;
  return {
    draw(g, w, h, scene) {
      const d = g.getTransform().a || 1;
      const L = layout(w, h);
      const key = `${w}x${h}x${d}`;
      if (!cache || cache.key !== key)
        cache = {
          key,
          body: renderBody(w, h, d, title, sub, L),
          glass: renderGlass(w, h, d, L),
        };
      g.clearRect(0, 0, w, h);
      g.drawImage(cache.body, 0, 0, w, h);
      const wx = L.marginX;
      const wy = 2 + L.top;
      const ww = w - L.marginX * 2;
      const wh = h - 2 - L.top - L.bottom - 4;
      g.save();
      g.beginPath();
      g.roundRect(wx, wy, ww, wh, Math.min(ww, wh) * 0.05);
      g.clip();
      g.translate(wx, wy);
      scene(g, ww, wh);
      g.restore();
      g.drawImage(cache.glass, 0, 0, w, h);
    },
  };
}
