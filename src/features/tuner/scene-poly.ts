/**
 * Polyphon-Szene im Retro-LED-Stil: je Saite eine senkrechte LED-Säule von -50 bis +50 Cent mit Lampe oben.
 * Die Marke gleitet weich zwischen den LEDs, der Weg von der Mitte leuchtet matt. Beim Einschalten läuft ein Licht
 * durch alle Säulen, im Leerlauf wandert ein Scanner. Sind alle Saiten gestimmt, läuft eine Lichtwelle über die Lampen.
 */
import { drawLed, ledHue, spread } from "./led";
import { approach, clamp, springStep, type Spring } from "./motion";

export interface PolyInput {
  cents: number;
  live: boolean;
  /** Alter der letzten Messung in ms */
  age: number;
}

interface Col {
  pos: Spring;
  level: number;
  ok: number;
  wasLive: boolean;
}

export interface PolyScene {
  update(dt: number, input: readonly PolyInput[], ok: readonly boolean[]): void;
  draw(g: CanvasRenderingContext2D, w: number, h: number): void;
  /** Notennamen unter den Säulen, eine pro Saite */
  setLabels(labels: readonly string[]): void;
}

const ROWS = 15; // Mitte = Index 7, rund 7 Cent pro LED
const MID = (ROWS - 1) / 2;
const STEP = 50 / MID;

export function createPolyScene(): PolyScene {
  let cols: Col[] = [];
  let time = 0;
  let boot = 0;
  let wave = -1; // Lichtwelle über die Lampen, -1 = aus
  let allOk = false;
  let labels: readonly string[] = [];
  return {
    setLabels(l) {
      labels = l;
    },
    update(dt, input, ok) {
      time += dt;
      boot = Math.min(2, boot + dt / 1.2);
      while (cols.length < input.length)
        cols.push({ pos: { x: 0, v: 0 }, level: 0, ok: 0, wasLive: false });
      if (cols.length > input.length) cols = cols.slice(0, input.length);
      let all = input.length > 0;
      input.forEach((inp, i) => {
        const c = cols[i];
        if (!c) return;
        if (inp.live) {
          if (!c.wasLive) {
            c.pos.x = inp.cents;
            c.pos.v = 0;
          }
          springStep(c.pos, clamp(inp.cents, -60, 60), dt, 200, 28);
        }
        c.wasLive = inp.live;
        const target = inp.live ? clamp(1 - inp.age / 1500, 0.4, 1) : 0;
        c.level = approach(c.level, target, target > c.level ? 22 : 3, dt);
        const isOk = inp.live && ok[i] === true;
        c.ok = approach(c.ok, isOk ? 1 : 0, 10, dt);
        if (!isOk) all = false;
      });
      if (all && !allOk) wave = 0;
      allOk = all;
      if (wave >= 0) {
        wave += dt * 2.2;
        if (wave > 1.6) wave = -1;
      }
    },
    draw(g, w, h) {
      const n = Math.max(1, cols.length);
      const cw = w / n;
      const top = h * 0.17;
      const bot = h * 0.8;
      const fs = Math.round(Math.min(cw * 0.34, h * 0.1));
      g.font = `700 ${fs}px ui-monospace,monospace`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      const pitch = (bot - top) / (ROWS - 1);
      const r = Math.min(pitch * 0.34, cw * 0.14);
      cols.forEach((c, i) => {
        const x = (i + 0.5) * cw;
        const live = c.level > 0.03;
        const at = MID - clamp(c.pos.x, -55, 55) / STEP; // oben = zu hoch
        const hueNow = c.ok > 0.5 ? 135 : ledHue(c.pos.x);
        // Lampe oben: grün bei gestimmt, Bernstein bei Ton, Welle bei allen gestimmt
        const lampOn = Math.max(
          c.ok,
          live ? 0.35 * c.level : 0,
          wave >= 0 ? Math.max(0, 1 - Math.abs(i / n - (wave - 0.3)) * 5) : 0,
        );
        // Notenname unter der Säule, leuchtet in der Farbe des Zustands
        const lab = labels[i];
        if (lab) {
          g.fillStyle =
            c.ok > 0.5
              ? "hsla(135,90%,60%,.95)"
              : live
                ? `hsla(${ledHue(c.pos.x)},95%,60%,${0.45 + 0.5 * c.level})`
                : "rgba(255,200,150,.28)";
          g.fillText(lab, x, h * 0.915);
        }
        drawLed(
          g,
          x,
          h * 0.075,
          r * 1.7,
          c.ok > 0.5 || wave >= 0 ? 135 : 45,
          lampOn,
        );
        for (let k = 0; k < ROWS; k++) {
          const cents = (MID - k) * STEP;
          let on = 0;
          if (live) {
            on = spread(k, at) * c.level;
            const lo = Math.min(MID, at);
            const hi = Math.max(MID, at);
            if (k >= lo && k <= hi) on = Math.max(on, 0.18 * c.level);
            if (c.ok > 0.01 && Math.abs(cents) < 8)
              on = Math.max(on, c.ok * (0.75 + 0.25 * Math.sin(time * 9 + i)));
          } else if (boot < 1.6) {
            // Einschaltlauf: ein Licht klettert von unten nach oben, Säule für Säule versetzt
            const t = boot * 1.3 - i * 0.12;
            on = Math.max(0, 1 - Math.abs(1 - k / (ROWS - 1) - t) * 6);
          } else {
            const s = (Math.sin(time * 1.1 + i * 0.5) * 0.5 + 0.5) * (ROWS - 1);
            on = 0.35 * spread(k, s);
          }
          const big = k === MID ? 1.25 : 1;
          drawLed(
            g,
            x,
            top + k * pitch,
            r * big,
            hueNow === 135 && c.ok > 0.5 ? 135 : ledHue(cents),
            on,
          );
        }
      });
    },
  };
}
