/**
 * Polyphon-Szene: eine schwingende Saite je Spalte. Ein leuchtender Punkt gleitet je nach Abweichung nach oben (zu hoch)
 * oder unten (zu tief), zieht einen Schweif und rastet in der grünen Zone mit einer Welle ein. Pfeile zeigen die Richtung.
 * Sind alle Saiten gestimmt, gibt es ein Funkenfeuerwerk.
 */
import {
  approach,
  burst,
  clamp,
  pushTrail,
  springStep,
  stepSparks,
  tuneColor,
  tuneHue,
  type Spark,
  type Spring,
} from "./motion";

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
  wasOk: boolean;
  wasLive: boolean;
  phase: number;
  trail: { y: number }[];
  trailT: number;
  ripples: { r: number; a: number }[];
}

export interface PolyScene {
  update(dt: number, input: readonly PolyInput[], ok: readonly boolean[]): void;
  draw(g: CanvasRenderingContext2D, w: number, h: number): void;
  readonly celebrating: boolean;
}

export function createPolyScene(random: () => number = Math.random): PolyScene {
  let cols: Col[] = [];
  let time = 0;
  let allOkFor = 0;
  let fired = false;
  let party = 0;
  let width = 320;
  let height = 280;
  const sparks: Spark[] = [];

  const mk = (): Col => ({
    pos: { x: 0, v: 0 },
    level: 0,
    ok: 0,
    wasOk: false,
    wasLive: false,
    phase: random() * 6,
    trail: [],
    trailT: 0,
    ripples: [],
  });
  const geo = (): { top: number; bot: number; mid: number; half: number } => {
    const top = 26;
    const bot = height - 26;
    return { top, bot, mid: (top + bot) / 2, half: (bot - top) / 2 - 6 };
  };

  return {
    get celebrating() {
      return party > 0;
    },
    update(dt, input, ok) {
      time += dt;
      while (cols.length < input.length) cols.push(mk());
      if (cols.length > input.length) cols = cols.slice(0, input.length);
      const n = Math.max(1, input.length);
      const cw = width / n;
      const { mid } = geo();
      let all = input.length > 0;
      input.forEach((inp, i) => {
        const c = cols[i];
        if (!c) return;
        if (inp.live) {
          if (!c.wasLive) {
            c.pos.x = inp.cents;
            c.pos.v = 0;
          }
          springStep(c.pos, clamp(inp.cents, -60, 60), dt, 150, 16);
        } else springStep(c.pos, 0, dt, 40, 12);
        const target = inp.live ? clamp(1 - inp.age / 1500, 0.2, 1) : 0;
        c.level = approach(c.level, target, target > c.level ? 22 : 3, dt);
        const isOk = inp.live && ok[i] === true;
        c.ok = approach(c.ok, isOk ? 1 : 0, 7, dt);
        if (isOk && !c.wasOk) {
          c.ripples.push({ r: 4, a: 1 });
          burst(
            sparks,
            (i + 0.5) * cw,
            mid,
            14,
            110,
            [128, 140, 90],
            0,
            Math.PI * 2,
            random,
          );
        }
        c.wasOk = isOk;
        c.wasLive = inp.live;
        c.phase += dt * (22 - Math.min(10, i * 2.2)) * (0.4 + c.level);
        c.trailT += dt;
        if (c.trailT > 0.022) {
          c.trailT = 0;
          pushTrail(c.trail, { y: c.pos.x }, 16);
        }
        for (const r of c.ripples) {
          r.r += dt * 70;
          r.a -= dt * 1.3;
        }
        c.ripples = c.ripples.filter((r) => r.a > 0);
        if (!(inp.live && isOk)) all = false;
      });
      if (all) {
        allOkFor += dt;
        if (allOkFor > 0.55 && !fired) {
          fired = true;
          party = 2.4;
          for (let k = 0; k < 4; k++)
            burst(
              sparks,
              width * (0.2 + 0.2 * k),
              height * 0.62,
              34,
              300,
              [135, 100, 48, 170],
              -Math.PI * 0.95,
              -Math.PI * 0.05,
              random,
            );
        }
      } else {
        allOkFor = 0;
        fired = false;
      }
      party = Math.max(0, party - dt);
      stepSparks(sparks, dt, 220);
    },
    draw(g, w, h) {
      width = w;
      height = h;
      const n = Math.max(1, cols.length || 1);
      const cw = w / n;
      const { top, bot, mid, half } = geo();
      g.clearRect(0, 0, w, h);
      g.lineCap = "round";
      g.lineJoin = "round";
      // Hintergrund: grüner Schein, wenn alle gestimmt sind
      if (party > 0) {
        const a = Math.min(1, party) * 0.22;
        const gr = g.createRadialGradient(w / 2, mid, 0, w / 2, mid, w * 0.7);
        gr.addColorStop(0, `hsla(135,90%,55%,${a})`);
        gr.addColorStop(1, "hsla(135,90%,55%,0)");
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
      }
      cols.forEach((c, i) => {
        const x = (i + 0.5) * cw;
        const thick = 1.1 + ((n - 1 - i) / Math.max(1, n - 1)) * 2.6;
        const cents = c.pos.x;
        const col = tuneColor(cents, 1);
        // Spur und Rasterstriche
        g.lineWidth = 1.5;
        g.strokeStyle = "rgba(255,255,255,.06)";
        g.beginPath();
        g.moveTo(x, top);
        g.lineTo(x, bot);
        g.stroke();
        for (const t of [-50, -25, -10, 10, 25, 50]) {
          const y = mid - (t / 50) * half;
          g.strokeStyle = "rgba(255,255,255,.13)";
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(x - 5, y);
          g.lineTo(x + 5, y);
          g.stroke();
        }
        // grüne Zone
        const zh = (5 / 50) * half;
        g.fillStyle = `hsla(135,90%,55%,${0.07 + 0.2 * c.ok})`;
        g.beginPath();
        g.roundRect(x - 15, mid - zh, 30, zh * 2, 9);
        g.fill();
        g.strokeStyle = `hsla(135,90%,60%,${0.25 + 0.55 * c.ok})`;
        g.lineWidth = 1.2;
        g.stroke();
        // Saite: ruhig, wenn still; sonst schwingend mit Grundschwingung, drei Durchgänge als Leuchten
        const amp = (3 + 8 * c.level) * (1 - 0.55 * c.ok);
        const alpha = 0.22 + 0.78 * c.level;
        const draw = (wd: number, al: number, a: number): void => {
          g.lineWidth = wd;
          g.strokeStyle =
            c.level < 0.03
              ? `rgba(200,205,215,${al * 0.5})`
              : tuneColor(cents, al * alpha);
          g.beginPath();
          for (let y = top; y <= bot; y += 6) {
            const s = (y - top) / (bot - top);
            const dx =
              a *
              Math.sin(Math.PI * s) *
              Math.sin(c.phase + s * 0.7) *
              (c.level < 0.03 ? 0 : 1);
            if (y === top) g.moveTo(x + dx, y);
            else g.lineTo(x + dx, y);
          }
          g.stroke();
        };
        g.globalCompositeOperation = "lighter";
        if (c.level > 0.03) {
          draw(thick * 5, 0.1, amp);
          draw(thick * 2.4, 0.22, amp);
        }
        g.globalCompositeOperation = "source-over";
        draw(thick, 1, amp);
        // Wellen beim Einrasten
        for (const r of c.ripples) {
          g.strokeStyle = `hsla(135,92%,62%,${r.a * 0.7})`;
          g.lineWidth = 2;
          g.beginPath();
          g.arc(x, mid, r.r, 0, Math.PI * 2);
          g.stroke();
        }
        // Richtungspfeile: zu hoch → nach unten, zu tief → nach oben
        const live = c.level > 0.12;
        const off = c.pos.x;
        if (live && Math.abs(off) > 6 && c.ok < 0.5) {
          const dir = off > 0 ? 1 : -1; // 1: Ton zu hoch, Pfeil zeigt nach unten
          const oy = mid - (clamp(off, -50, 50) / 50) * half;
          const dist = Math.abs(oy - mid) - 22;
          if (dist > 12)
            for (let k = 0; k < 3; k++) {
              const ph = (time * 1.6 + k / 3) % 1;
              const y = oy + dir * (16 + ph * Math.max(0, dist - 10));
              const al = Math.sin(ph * Math.PI) * 0.8 * c.level;
              g.strokeStyle = tuneColor(off, al);
              g.lineWidth = 2;
              g.beginPath();
              g.moveTo(x - 6, y - dir * 4);
              g.lineTo(x, y + dir * 3);
              g.lineTo(x + 6, y - dir * 4);
              g.stroke();
            }
        }
        // Schweif und Punkt
        if (c.level > 0.05) {
          g.globalCompositeOperation = "lighter";
          c.trail.forEach((t, k) => {
            const y = mid - (clamp(t.y, -55, 55) / 50) * half;
            const f = 1 - k / c.trail.length;
            g.fillStyle = tuneColor(t.y, 0.4 * f * c.level);
            g.beginPath();
            g.arc(x, y, 2 + 5 * f, 0, Math.PI * 2);
            g.fill();
          });
          g.globalCompositeOperation = "source-over";
          const oy = mid - (clamp(cents, -55, 55) / 50) * half;
          const rad = 8 + 2.5 * c.level + 3 * c.ok * Math.sin(time * 6);
          const gr = g.createRadialGradient(x, oy, 0, x, oy, rad * 3);
          gr.addColorStop(0, tuneColor(cents, 0.55 * c.level));
          gr.addColorStop(1, `hsla(${tuneHue(cents).toFixed(0)},92%,58%,0)`);
          g.fillStyle = gr;
          g.beginPath();
          g.arc(x, oy, rad * 3, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = col;
          g.beginPath();
          g.arc(x, oy, rad, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = `rgba(255,255,255,${0.55 * c.level})`;
          g.beginPath();
          g.arc(x - rad * 0.3, oy - rad * 0.3, rad * 0.32, 0, Math.PI * 2);
          g.fill();
        }
      });
      // Funken
      g.globalCompositeOperation = "lighter";
      for (const p of sparks) {
        const f = 1 - p.life / p.max;
        g.fillStyle = `hsla(${p.hue},95%,62%,${f * 0.9})`;
        g.beginPath();
        g.arc(p.x, p.y, p.size * (0.4 + f), 0, Math.PI * 2);
        g.fill();
      }
      g.globalCompositeOperation = "source-over";
    },
  };
}
