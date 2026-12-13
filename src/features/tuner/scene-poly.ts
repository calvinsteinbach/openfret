/**
 * Polyphon-Szene, bewusst ruhig: je Saite eine dünne senkrechte Skala mit Strichen alle 10 Cent und einer grünen
 * Mitte. Ein Marker gleitet nach oben (zu hoch) oder unten (zu tief). Ist die Saite gestimmt, füllt sich ihre Spalte grün.
 */
import { approach, clamp, springStep, tuneColor, type Spring } from "./motion";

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
}

export function createPolyScene(): PolyScene {
  let cols: Col[] = [];
  return {
    update(dt, input, ok) {
      while (cols.length < input.length)
        cols.push({ pos: { x: 0, v: 0 }, level: 0, ok: 0, wasLive: false });
      if (cols.length > input.length) cols = cols.slice(0, input.length);
      input.forEach((inp, i) => {
        const c = cols[i];
        if (!c) return;
        if (inp.live) {
          if (!c.wasLive) {
            c.pos.x = inp.cents;
            c.pos.v = 0;
          }
          springStep(c.pos, clamp(inp.cents, -60, 60), dt, 170, 24);
        }
        c.wasLive = inp.live;
        const target = inp.live ? clamp(1 - inp.age / 1500, 0.35, 1) : 0;
        c.level = approach(c.level, target, target > c.level ? 20 : 3, dt);
        c.ok = approach(c.ok, inp.live && ok[i] === true ? 1 : 0, 9, dt);
      });
    },
    draw(g, w, h) {
      g.clearRect(0, 0, w, h);
      g.lineCap = "round";
      const n = Math.max(1, cols.length);
      const cw = w / n;
      const top = 22;
      const bot = h - 22;
      const mid = (top + bot) / 2;
      const half = (bot - top) / 2;
      cols.forEach((c, i) => {
        const x = (i + 0.5) * cw;
        // Spalte: füllt sich bei gestimmter Saite
        g.fillStyle = `hsla(140,70%,50%,${0.04 + 0.2 * c.ok})`;
        g.beginPath();
        g.roundRect(x - cw / 2 + 4, 6, cw - 8, h - 12, 14);
        g.fill();
        // Skala
        g.strokeStyle = "rgba(255,255,255,.16)";
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(x, top);
        g.lineTo(x, bot);
        g.stroke();
        for (let t = -50; t <= 50; t += 10) {
          const y = mid - (t / 50) * half;
          const len = t === 0 ? 11 : t % 50 === 0 ? 8 : 4;
          g.strokeStyle =
            t === 0 ? "rgba(255,255,255,.55)" : "rgba(255,255,255,.2)";
          g.beginPath();
          g.moveTo(x - len, y);
          g.lineTo(x + len, y);
          g.stroke();
        }
        // grüne Mitte
        const zh = (5 / 50) * half;
        g.strokeStyle = `hsla(140,80%,58%,${0.35 + 0.65 * c.ok})`;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(x, mid - zh);
        g.lineTo(x, mid + zh);
        g.stroke();
        // Marker
        if (c.level > 0.02) {
          const y = mid - (clamp(c.pos.x, -55, 55) / 50) * half;
          const r = 8 + 2 * c.ok;
          g.globalAlpha = c.level;
          g.fillStyle = tuneColor(c.pos.x, 1, 60);
          g.beginPath();
          g.arc(x, y, r, 0, Math.PI * 2);
          g.fill();
          if (c.ok > 0.5) {
            g.strokeStyle = "rgba(10,25,14,.9)";
            g.lineWidth = 2.2;
            g.beginPath();
            g.moveTo(x - 3.5, y);
            g.lineTo(x - 1, y + 3);
            g.lineTo(x + 4, y - 3);
            g.stroke();
          }
          g.globalAlpha = 1;
        }
      });
    },
  };
}
