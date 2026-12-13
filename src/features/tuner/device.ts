/**
 * Das Stimmpedal: ein mit Blender gerendertes Gehäuse (tools/render_pedal.py) mit Fenster, in das die App die LEDs
 * live zeichnet. Bewegliche Teile sind vorgerenderte Ausschnitte, die deckungsgleich über das Gehäuse gelegt werden:
 * gedrückter Fußschalter und Taster, leuchtende LEDs, Titel "Chromatic Tuner". Die beiden Drehregler sind ohne
 * Markierung gerendert (runder Knopf, Licht bleibt beim Drehen gleich); ihre Markierung zeichnet die App als gedrehte
 * Linie, so drehen sie stufenlos. Solange die Bilder fehlen, zeichnet ein schlichtes Ersatzpedal.
 */

import layout from "./device-layout.json";

export type Rect = readonly [number, number, number, number];

/** Zustand der beweglichen Teile, jeweils 0 bis 1 (Zwischenwerte für weiche Übergänge). */
export interface PedalState {
  /** Modus-Regler: 0 = Polyphonic, 1 = Chromatic */
  mode: number;
  /** Stimmungs-Regler: Winkel der Markierung in Grad (0 = oben, im Uhrzeigersinn) */
  tuning: number;
  /** Fußschalter gedrückt (Mikrofon an/aus) */
  foot: number;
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

/**
 * Das Pedal wächst mit dem Bildschirm in die Höhe: Ein Streifen mitten durchs Display (Fenster, Lünette, Platten- und
 * Gehäuserand laufen dort senkrecht gleichförmig) wird gestreckt. So bekommt ein hoher Bildschirm ein größeres Display
 * statt Leerraum, alles darunter rückt einfach nach unten. extra = zusätzliche Höhe in Bildpixeln.
 */
const [B0, B1] = layout.stretch as [number, number];
/** Größte zusätzliche Höhe (Bildpixel), damit das Pedal nicht wie ein Turm aussieht */
export const PEDAL_MAX_EXTRA = layout.stretchMax;
/** Höhe des Pedals in CSS-Pixeln bei Breite w und Streckung extra */
export const pedalHeight = (w: number, extra: number): number =>
  (w * (IH + extra)) / IW;
/** Streckung (Bildpixel), mit der das Pedal bei Breite w die Höhe h ausfüllt, begrenzt auf PEDAL_MAX_EXTRA */
export const extraFor = (w: number, h: number): number =>
  Math.max(0, Math.min(PEDAL_MAX_EXTRA, Math.floor((h * IW) / w - IH)));
export const stretchY = (y: number, extra: number): number =>
  y <= B0
    ? y
    : y >= B1
      ? y + extra
      : B0 + ((y - B0) * (B1 - B0 + extra)) / (B1 - B0);

const [IW, IH] = layout.image as [number, number];
const KR = layout.knobR;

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
  foot: grow(layout.footswitch, 6),
  knob: box(layout.modeKnob.c[0]!, layout.modeKnob.c[1]! - 4, 84),
  tuning: box(layout.tuningKnob.c[0]!, layout.tuningKnob.c[1]! - 4, 84),
  button: [
    layout.button[0]! - 54,
    layout.button[1]! - 50,
    layout.button[0]! + 54,
    layout.button[1]! + 58,
  ] as Rect,
};

/** Rastwinkel des Stimmungs-Reglers (Grad), je Stimmung einer, in der Reihenfolge der Stimmungsliste */
export const TUNING_ANGLES: readonly number[] = layout.tuningKnob.angles;
/** Mittelpunkte der beiden Regler im Pedalbild */
export const KNOB_CENTERS = {
  mode: layout.modeKnob.c as unknown as readonly [number, number],
  tuning: layout.tuningKnob.c as unknown as readonly [number, number],
};
/** Winkel des Modus-Reglers (Grad) für 0 = Polyphonic bis 1 = Chromatic */
export const modeAngle = (m: number): number =>
  layout.modeKnob.poly + (layout.modeKnob.chromatic - layout.modeKnob.poly) * m;

/** Gedruckte Markierung auf der Deckfläche eines Reglers: weiße Linie von der Mitte nach außen */
function knobMark(
  g: CanvasRenderingContext2D,
  k: number,
  c: readonly number[],
  deg: number,
): void {
  const a = (deg * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const x = c[0]! * k;
  const y = c[1]! * k;
  const r0 = KR * 0.22 * k;
  const r1 = KR * 0.84 * k;
  g.save();
  g.lineCap = "round";
  g.strokeStyle = "rgba(0,0,0,.35)";
  g.lineWidth = 7.5 * k;
  g.beginPath();
  g.moveTo(x + dx * r0, y + dy * r0 + 0.8 * k);
  g.lineTo(x + dx * r1, y + dy * r1 + 0.8 * k);
  g.stroke();
  g.strokeStyle = "#f4f3ef";
  g.lineWidth = 5.2 * k;
  g.beginPath();
  g.moveTo(x + dx * r0, y + dy * r0);
  g.lineTo(x + dx * r1, y + dy * r1);
  g.stroke();
  g.restore();
}

/** Rechteck in Bruchteilen von Breite und Höhe, für CSS-Prozentangaben (Pedal um extra Bildpixel gestreckt) */
export const fraction = (r: Rect, extra = 0): Rect => [
  r[0] / IW,
  stretchY(r[1], extra) / (IH + extra),
  r[2] / IW,
  stretchY(r[3], extra) / (IH + extra),
];

/** Bild senkrecht in drei Teilen zeichnen: über dem Streifen, gestreckter Streifen, darunter (y0 = Bildoberkante im Pedal) */
function drawStretched(
  g: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x0: number,
  y0: number,
  iw: number,
  ih: number,
  k: number,
  extra: number,
): void {
  const sx = img.naturalWidth / iw;
  const sy = img.naturalHeight / ih;
  const a = clampN(B0 - y0, 0, ih);
  const b = clampN(B1 - y0, 0, ih);
  const part = (s0: number, s1: number, d0: number, d1: number): void => {
    if (s1 <= s0) return;
    g.drawImage(
      img,
      0,
      s0 * sy,
      iw * sx,
      (s1 - s0) * sy,
      x0 * k,
      d0 * k,
      iw * k,
      (d1 - d0) * k,
    );
  };
  part(0, a, y0, y0 + a);
  part(a, b, y0 + a, y0 + b + (b > a ? extra : 0));
  const e = b > a ? extra : b <= 0 ? extra : 0;
  part(b, ih, y0 + b + e, y0 + ih + e);
}
const clampN = (x: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, x));

const imageCache = new Map<string, HTMLImageElement>();

/** Bild laden und dekodieren; derselbe Pfad wird nur einmal geladen (Vorladen beim App-Start, Pedal nutzt es dann sofort). */
function loadImage(src: string): {
  img: HTMLImageElement;
  ok: () => boolean;
  failed: () => boolean;
} {
  let img = imageCache.get(src);
  if (!img) {
    img = new Image();
    img.decoding = "async";
    img.src = src;
    void img.decode().catch(() => undefined);
    imageCache.set(src, img);
  }
  const im = img;
  return {
    img: im,
    ok: () => im.complete && im.naturalWidth > 0,
    failed: () => im.complete && im.naturalWidth === 0,
  };
}

/** Alle Pedal-Bilder im Hintergrund laden, damit beim ersten Öffnen des Stimmen-Tabs nichts nachspringt */
export function preloadPedal(base = "./tuner/"): void {
  if (typeof Image === "undefined") return;
  for (const n of [
    "body",
    "glass",
    "title-chromatic",
    "foot-down",
    "button-down",
    "led-mic",
    "led-needle",
    "led-strobe",
  ])
    loadImage(`${base}${n}.webp`);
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
  const foot = loadImage(`${base}foot-down.webp`);
  const button = loadImage(`${base}button-down.webp`);
  const led = {
    mic: loadImage(`${base}led-mic.webp`),
    needle: loadImage(`${base}led-needle.webp`),
    strobe: loadImage(`${base}led-strobe.webp`),
  };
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
      const E = Math.max(0, h / k - IH);
      g.clearRect(0, 0, w, h);
      if (body.failed()) drawFallback(g, k, s, E);
      else if (body.ok()) drawStretched(g, body.img, 0, 0, IW, IH, k, E);
      // alles unter dem Streifen rückt um die Streckung nach unten
      g.save();
      g.translate(0, E * k);
      if (body.ok()) {
        patch(g, title, layout.title as unknown as Rect, k, s.mode);
        patch(g, foot, grow(layout.footswitch, 26), k, s.foot);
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
      knobMark(g, k, KNOB_CENTERS.mode, modeAngle(s.mode));
      knobMark(g, k, KNOB_CENTERS.tuning, s.tuning);
      g.restore();
      // Anzeige im Fenster
      const wx = WIN[0] * k;
      const wy = WIN[1] * k;
      const ww = (WIN[2] - WIN[0]) * k;
      const wh = (WIN[3] - WIN[1] + E) * k;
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
        g.translate(gr[0] * k, 0);
        drawStretched(
          g,
          glass.img,
          0,
          gr[1],
          gr[2] - gr[0],
          gr[3] - gr[1],
          k,
          E,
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
  E: number,
): void {
  g.save();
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
  const tall = (r: readonly number[]): Rect => [r[0]!, r[1]!, r[2]!, r[3]! + E];
  rr(tall(layout.body), 64, "#e9e7e2");
  rr(tall(layout.panel), 34, "#111214");
  rr(tall(grow(WIN, layout.bezel)), WIN_R + layout.bezel, "#2a2b2e");
  rr(tall(WIN), WIN_R, "#030304");
  g.translate(0, E * k);
  const F = layout.footswitch;
  rr(F, 42, s.foot > 0.5 ? "#d6d4cf" : "#e3e1dc");
  rr([F[0]! + 30, F[1]! + 32, F[2]! - 30, F[3]! - 36], 26, "#18191b");
  g.fillStyle = "#b9bcc1";
  for (const c of [KNOB_CENTERS.mode, KNOB_CENTERS.tuning]) {
    g.beginPath();
    g.arc(c[0]! * k, c[1]! * k, KR * k, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#e33";
  g.font = `700 ${46 * k}px system-ui,sans-serif`;
  g.textAlign = "right";
  g.textBaseline = "middle";
  g.fillText(
    s.mode > 0.5 ? "Chromatic Tuner" : "Polyphonic Tuner",
    782 * k,
    ((layout.title[1]! + layout.title[3]!) / 2) * k,
  );
  g.restore();
}
