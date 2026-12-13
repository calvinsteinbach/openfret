/**
 * Das Stimmpedal: ein mit Blender gerendertes Gehäuse (tools/render_pedal.py) mit Fenster, in das die App die LEDs
 * live zeichnet. Bewegliche Teile sind vorgerenderte Ausschnitte, die deckungsgleich über das Gehäuse gelegt werden:
 * Drehregler in mehreren Stellungen, gedrückter Fußschalter und Taster, leuchtende LEDs, Titel "Chromatic Tuner".
 * Das Licht im Bild bleibt dabei fest, wie bei einem Foto. Solange die Bilder fehlen, zeichnet ein schlichtes Ersatzpedal.
 */

import layout from "./device-layout.json";

export type Rect = readonly [number, number, number, number];

/** Zustand der beweglichen Teile, jeweils 0 bis 1 (Zwischenwerte für weiche Übergänge). */
export interface PedalState {
  /** Drehregler: 0 = Polyphonic, 1 = Chromatic */
  mode: number;
  /** Fußschalter gedrückt: links Mikrofon, rechts Stimmung */
  foot: number;
  footTuning: number;
  /** Taster gedrückt */
  button: number;
  /** LEDs */
  mic: number;
  needle: number;
  strobe: number;
}

export type SceneDraw = (
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
) => void;

export interface Pedal {
  draw(
    g: CanvasRenderingContext2D,
    w: number,
    h: number,
    s: PedalState,
    scene: SceneDraw,
  ): void;
}

const [IW, IH] = layout.image as [number, number];
const KH = layout.knobPatch / 2;

/** Seitenverhältnis (Höhe / Breite) des Pedalbilds */
export const PEDAL_ASPECT = IH / IW;

const box = (cx: number, cy: number, half: number): Rect => [
  cx - half,
  cy - half,
  cx + half,
  cy + half,
];
const grow = (r: readonly number[], d: number): Rect => [
  r[0]! - d,
  r[1]! - d,
  r[2]! + d,
  r[3]! + d,
];

/**
 * Bedienflächen im Bild (Pixel des Pedalbilds), großzügiger als das Teil selbst, damit sie sich mit dem Finger
 * gut treffen lassen.
 */
export const PEDAL_HITS = {
  foot: grow(layout.foot.mic, 6),
  tuning: grow(layout.foot.tuning, 6),
  knob: [
    layout.knob.c[0]! - 92,
    layout.knob.c[1]! - 72,
    layout.knob.c[0]! + 92,
    layout.knob.c[1]! + 72,
  ] as Rect,
  button: [
    layout.viewLeds.needle[0]! - 86,
    layout.button[1]! - 64,
    layout.button[0]! + 54,
    layout.button[1]! + 64,
  ] as Rect,
};

/** Rechteck in Bruchteilen von Breite und Höhe, für CSS-Prozentangaben */
export const fraction = (r: Rect): Rect => [
  r[0] / IW,
  r[1] / IH,
  r[2] / IW,
  r[3] / IH,
];

function loadImage(src: string): { img: HTMLImageElement; ok: () => boolean } {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  return { img, ok: () => img.complete && img.naturalWidth > 0 };
}

type Img = ReturnType<typeof loadImage>;

/** Ausschnitt an seine Stelle im Pedal legen; k = Pixel pro Bildpixel */
function patch(
  g: CanvasRenderingContext2D,
  im: Img,
  r: Rect,
  k: number,
  alpha: number,
): void {
  if (alpha <= 0.002 || !im.ok()) return;
  g.globalAlpha = Math.min(1, alpha);
  g.drawImage(im.img, r[0] * k, r[1] * k, (r[2] - r[0]) * k, (r[3] - r[1]) * k);
  g.globalAlpha = 1;
}

/** Zusätzlicher Lichtschein um eine leuchtende LED (über das Gerät hinaus, das kann das Render nicht) */
function glow(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rgb: string,
  on: number,
): void {
  if (on <= 0.01) return;
  g.save();
  g.globalCompositeOperation = "lighter";
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb},${0.55 * on})`);
  gr.addColorStop(0.25, `rgba(${rgb},${0.22 * on})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}

/** Innenschatten der Lünette auf dem Anzeigeinhalt: das Fenster liegt tiefer als die Platte */
function innerShade(g: CanvasRenderingContext2D, w: number, h: number): void {
  const t = g.createLinearGradient(0, 0, 0, h * 0.14);
  t.addColorStop(0, "rgba(0,0,0,.7)");
  t.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = t;
  g.fillRect(0, 0, w, h * 0.14);
  const l = g.createLinearGradient(0, 0, w * 0.05, 0);
  l.addColorStop(0, "rgba(0,0,0,.55)");
  l.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = l;
  g.fillRect(0, 0, w * 0.05, h);
}

const WIN = layout.window as unknown as Rect;
const WIN_R = 16;

export function createPedal(base = "./tuner/"): Pedal {
  const body = loadImage(`${base}body.webp`);
  const glass = loadImage(`${base}glass.webp`);
  const title = loadImage(`${base}title-chromatic.webp`);
  const foot = loadImage(`${base}foot-mic.webp`);
  const footTuning = loadImage(`${base}foot-tuning.webp`);
  const button = loadImage(`${base}button-down.webp`);
  const knobs = Array.from({ length: layout.knobFrames }, (_, i) =>
    loadImage(`${base}knob-${i}.webp`),
  );
  const led = {
    mic: loadImage(`${base}led-mic.webp`),
    needle: loadImage(`${base}led-needle.webp`),
    strobe: loadImage(`${base}led-strobe.webp`),
  };
  const kc = layout.knob.c as [number, number];
  const [bx, by] = layout.button as [number, number, number];
  const [mx, my] = layout.micLed as [number, number, number];
  const ledRects = {
    mic: box(mx, my, 30),
    needle: box(layout.viewLeds.needle[0]!, layout.viewLeds.needle[1]!, 22),
    strobe: box(layout.viewLeds.strobe[0]!, layout.viewLeds.strobe[1]!, 22),
  };
  return {
    draw(g, w, h, s, scene) {
      const k = w / IW;
      g.clearRect(0, 0, w, h);
      if (!body.ok()) drawFallback(g, k, s);
      else {
        g.drawImage(body.img, 0, 0, w, h);
        patch(g, title, layout.title as unknown as Rect, k, s.mode);
        // Drehregler: die nächstliegende der vorgerenderten Stellungen (5°-Schritte), ohne Überblenden
        const f = Math.max(0, Math.min(1, s.mode)) * (knobs.length - 1);
        const ki = Math.round(f);
        const kr = box(kc[0], kc[1], KH);
        if (knobs[ki]!.ok()) patch(g, knobs[ki]!, kr, k, 1);
        else
          patch(
            g,
            knobs[ki < knobs.length / 2 ? 0 : knobs.length - 1]!,
            kr,
            k,
            1,
          );
        patch(g, foot, grow(layout.foot.mic, 22), k, s.foot);
        patch(g, footTuning, grow(layout.foot.tuning, 22), k, s.footTuning);
        patch(g, button, box(bx, by, 40), k, s.button);
        patch(g, led.mic, ledRects.mic, k, s.mic);
        patch(g, led.needle, ledRects.needle, k, s.needle);
        patch(g, led.strobe, ledRects.strobe, k, s.strobe);
      }
      glow(g, mx * k, my * k, 34 * k, "255,40,20", s.mic);
      for (const key of ["needle", "strobe"] as const) {
        const [lx, ly] = layout.viewLeds[key];
        glow(g, lx! * k, ly! * k, 24 * k, "60,255,90", s[key]);
      }
      // Anzeige im Fenster
      const wx = WIN[0] * k;
      const wy = WIN[1] * k;
      const ww = (WIN[2] - WIN[0]) * k;
      const wh = (WIN[3] - WIN[1]) * k;
      g.save();
      g.beginPath();
      g.roundRect(wx, wy, ww, wh, WIN_R * k);
      g.clip();
      g.translate(wx, wy);
      scene(g, ww, wh);
      innerShade(g, ww, wh);
      g.restore();
      // Glas: Spiegelung additiv darüber
      if (glass.ok()) {
        const gr = grow(WIN, layout.bezel);
        g.save();
        g.globalCompositeOperation = "lighter";
        g.drawImage(
          glass.img,
          gr[0] * k,
          gr[1] * k,
          (gr[2] - gr[0]) * k,
          (gr[3] - gr[1]) * k,
        );
        g.restore();
      }
    },
  };
}

/** Schlichtes Ersatzpedal, solange die Bilder laden oder fehlen */
function drawFallback(
  g: CanvasRenderingContext2D,
  k: number,
  s: PedalState,
): void {
  const rr = (r: readonly number[], rad: number, fill: string): void => {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(
      r[0]! * k,
      r[1]! * k,
      (r[2]! - r[0]!) * k,
      (r[3]! - r[1]!) * k,
      rad * k,
    );
    g.fill();
  };
  rr(layout.body, 64, "#e9e7e2");
  rr(layout.panel, 34, "#111214");
  rr(grow(WIN, layout.bezel), WIN_R + layout.bezel, "#2a2b2e");
  rr(WIN, WIN_R, "#030304");
  for (const [r, on] of [
    [layout.foot.mic, s.foot],
    [layout.foot.tuning, s.footTuning],
  ] as const) {
    rr(r, 36, on > 0.5 ? "#d6d4cf" : "#e3e1dc");
    rr([r[0]! + 24, r[1]! + 52, r[2]! - 24, r[3]! - 26], 22, "#18191b");
  }
  const [cx, cy] = layout.knob.c as [number, number];
  g.fillStyle = "#b9bcc1";
  g.beginPath();
  g.arc(cx * k, cy * k, layout.knob.r * k, 0, Math.PI * 2);
  g.fill();
  const a =
    ((layout.knob.poly + (layout.knob.chromatic - layout.knob.poly) * s.mode) *
      Math.PI) /
    180;
  g.strokeStyle = "#fff";
  g.lineWidth = 4 * k;
  g.beginPath();
  g.moveTo(cx * k, cy * k);
  g.lineTo(
    (cx + Math.sin(a) * layout.knob.r * 0.8) * k,
    (cy - Math.cos(a) * layout.knob.r * 0.8) * k,
  );
  g.stroke();
  g.fillStyle = "#e33";
  g.font = `700 ${42 * k}px system-ui,sans-serif`;
  g.textAlign = "right";
  g.textBaseline = "middle";
  g.fillText(
    s.mode > 0.5 ? "Chromatic Tuner" : "Polyphonic Tuner",
    760 * k,
    683 * k,
  );
}
