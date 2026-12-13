/**
 * Chromatisches Stimmgerät im Retro-LED-Stil: Der Notenname erscheint als Punktmatrix, darunter läuft eine LED-Zeile
 * von -50 bis +50 Cent. Die Marke gleitet weich zwischen den LEDs, dahinter leuchtet der Weg von der Mitte matt nach.
 * Beim Einschalten läuft ein Lichtstreifen über die Zeile, im Leerlauf wandert ein Scanner. Der Strobe-Modus zeigt zwei
 * gegenläufige LED-Ketten, die bei gestimmtem Ton stehen bleiben und grün werden.
 */
import {
  ACCIDENTALS,
  DIGITS,
  LETTERS,
  drawLed,
  glyphDots,
  ledHue,
  spread,
} from "./led";
import { approach, clamp, springStep, type Spring } from "./motion";

export interface SingleInput {
  /** Buchstabe, Vorzeichen ("#", "b" oder "") und Oktave der Zielnote; null, wenn nichts klingt */
  note: { letter: string; acc: string; octave: number } | null;
  cents: number;
  present: boolean;
  /** Lautstärke 0 bis 1 */
  level: number;
  ok: boolean;
  strobe: boolean;
}

export interface SingleScene {
  update(dt: number, input: SingleInput): void;
  draw(g: CanvasRenderingContext2D, w: number, h: number): void;
  heightFor(w: number): number;
}

const N = 41; // LEDs der Zeile, Mitte = Index 20, 2,5 Cent pro LED
const MID = (N - 1) / 2;
const STEP = 2.5;

export function createSingleScene(): SingleScene {
  const pos: Spring = { x: 0, v: 0 };
  let lvl = 0;
  let okAmt = 0;
  let wasPresent = false;
  let time = 0;
  let boot = 0; // 0..1 Einschaltlauf
  let phase = 0;
  let speed = 0;
  let flash = 0;
  let wasOk = false;
  let input: SingleInput = {
    note: null,
    cents: 0,
    present: false,
    level: 0,
    ok: false,
    strobe: false,
  };
  let shown: SingleInput["note"] = null;

  return {
    heightFor: (w) => Math.round(Math.min(380, w * 0.9)),
    update(dt, inp) {
      input = inp;
      time += dt;
      boot = Math.min(1.4, boot + dt / 1.1);
      if (inp.note) shown = inp.note;
      if (inp.present) {
        if (!wasPresent) {
          pos.x = inp.cents;
          pos.v = 0;
        }
        springStep(pos, inp.cents, dt, 260, 30);
      }
      wasPresent = inp.present;
      lvl = approach(lvl, inp.present ? 1 : 0, inp.present ? 20 : 3, dt);
      const ok = inp.present && inp.ok;
      okAmt = approach(okAmt, ok ? 1 : 0, 10, dt);
      if (ok && !wasOk) flash = 1;
      wasOk = ok;
      flash = Math.max(0, flash - dt * 2.2);
      const want = ok ? 0 : clamp(inp.cents, -50, 50) * 0.55;
      speed = approach(speed, inp.present ? want : 0, 7, dt);
      phase += speed * dt;
    },
    draw(g, w, h) {
      g.clearRect(0, 0, w, h);
      const cx = w / 2;
      const cents = pos.x;
      const live = lvl > 0.03;
      const okHue = 135;
      const hueNow = okAmt > 0.5 ? okHue : ledHue(cents);

      // Kontrolllampen oben: ♭ links, gestimmt Mitte, ♯ rechts
      const ly = h * 0.075;
      const lr = Math.max(4, w * 0.014);
      const flat = live && cents < -5.5 ? 1 : 0;
      const sharp = live && cents > 5.5 ? 1 : 0;
      const tri = (x: number, dir: -1 | 1, on: number, hue: number): void => {
        const s = lr * 1.9;
        g.fillStyle =
          on > 0
            ? `hsla(${hue},95%,60%,${0.4 + 0.6 * on})`
            : "rgba(255,255,255,.08)";
        g.beginPath();
        g.moveTo(x + dir * s, ly);
        g.lineTo(x - dir * s * 0.6, ly - s * 0.8);
        g.lineTo(x - dir * s * 0.6, ly + s * 0.8);
        g.closePath();
        g.fill();
        if (on > 0) {
          g.globalCompositeOperation = "lighter";
          const gr = g.createRadialGradient(x, ly, 0, x, ly, s * 2.2);
          gr.addColorStop(0, `hsla(${hue},100%,60%,${0.35 * on})`);
          gr.addColorStop(1, `hsla(${hue},100%,60%,0)`);
          g.fillStyle = gr;
          g.fillRect(x - s * 2.2, ly - s * 2.2, s * 4.4, s * 4.4);
          g.globalCompositeOperation = "source-over";
        }
      };
      tri(w * 0.12, -1, flat, ledHue(cents));
      tri(w * 0.88, 1, sharp, ledHue(cents));
      drawLed(
        g,
        cx,
        ly,
        lr * 1.5,
        okHue,
        Math.max(okAmt, flash) * (0.85 + 0.15 * Math.sin(time * 14)),
      );
      g.fillStyle = "rgba(255,255,255,.3)";
      g.font = `600 ${Math.round(w * 0.028)}px ui-monospace,monospace`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("IN TUNE", cx, ly + lr * 3.6);

      // Notenname als Punktmatrix
      const p = w * 0.062;
      const x0 = cx - 4.7 * p;
      const y0 = h * 0.17;
      const r = p * 0.4;
      const lit = (v: number): number => v * (0.25 + 0.75 * lvl);
      const letter = shown?.letter ?? "-";
      const all = (
        cols: number,
        rows: number,
        fn: (c: number, r: number) => number,
        ox: number,
        oy: number,
        pp: number,
        rr: number,
        hue: number,
      ): void => {
        for (let rowI = 0; rowI < rows; rowI++)
          for (let c = 0; c < cols; c++)
            drawLed(g, ox + c * pp, oy + rowI * pp, rr, hue, fn(c, rowI));
      };
      const dots = new Set(
        glyphDots(LETTERS[shown && live ? letter : "-"]).map(
          ([c, rr]) => `${c},${rr}`,
        ),
      );
      const bootGlyph = boot < 1;
      all(
        5,
        7,
        (c, rr) =>
          dots.has(`${c},${rr}`)
            ? lit(shown && live ? 1 : 0.4)
            : bootGlyph && c / 5 < boot - 0.1 && c / 5 > boot - 0.4
              ? 0.5
              : 0,
        x0,
        y0,
        p,
        r,
        hueNow,
      );
      if (shown && live) {
        const q = p * 0.62;
        if (shown.acc) {
          const ad = new Set(
            glyphDots(ACCIDENTALS[shown.acc]).map(([c, rr]) => `${c},${rr}`),
          );
          all(
            5,
            5,
            (c, rr) => (ad.has(`${c},${rr}`) ? lit(1) : 0),
            x0 + 5.8 * p,
            y0,
            q,
            q * 0.4,
            hueNow,
          );
        }
        const dd = new Set(
          glyphDots(DIGITS[String(clamp(shown.octave, 0, 9))]).map(
            ([c, rr]) => `${c},${rr}`,
          ),
        );
        all(
          3,
          5,
          (c, rr) => (dd.has(`${c},${rr}`) ? lit(0.8) : 0),
          x0 + 5.8 * p,
          y0 + 4.2 * p,
          q,
          q * 0.4,
          hueNow,
        );
      }

      // Cent-Anzeige als Schrift im Gerätestil
      g.font = `700 ${Math.round(w * 0.04)}px ui-monospace,monospace`;
      g.textBaseline = "alphabetic";
      const rc = Math.round(clamp(input.cents, -99, 99));
      g.fillStyle = live
        ? `hsla(${hueNow},90%,62%,${0.55 + 0.4 * lvl})`
        : "rgba(255,255,255,.2)";
      g.fillText(
        live ? `${rc > 0 ? "+" : ""}${rc} CENT` : "-- CENT",
        cx,
        h * 0.77,
      );

      // LED-Zeile
      const mx0 = w * 0.06;
      const mw = w * 0.88;
      const pitch = mw / (N - 1);
      const mr = Math.max(3, pitch * 0.4);
      const my = h * 0.88;
      const at = MID + clamp(cents, -55, 55) / STEP;
      if (input.strobe) {
        // zwei gegenläufige Ketten
        for (let row = 0; row < 2; row++) {
          const dir = row === 0 ? 1 : -1;
          const per = row === 0 ? 4 : 3;
          const off = phase * dir * (row === 0 ? 1 : 1.5);
          for (let i = 0; i < N; i++) {
            const k = (((i + off) % per) + per) % per;
            const on = k < 1 ? 1 : k < 2 ? 0.35 : 0;
            drawLed(
              g,
              mx0 + i * pitch,
              my - mr * 1.8 + row * mr * 3.6,
              mr,
              hueNow,
              live ? on * lvl : 0,
            );
          }
        }
        drawLed(g, cx, my - mr * 5, mr * 1.1, okHue, okAmt);
      } else {
        for (let i = 0; i < N; i++) {
          const c = (i - MID) * STEP;
          let on = 0;
          if (live) {
            on = spread(i, at) * lvl; // die Marke, weich zwischen zwei LEDs
            const lo = Math.min(MID, at);
            const hi = Math.max(MID, at);
            if (i >= lo && i <= hi) on = Math.max(on, 0.2 * lvl); // matter Weg von der Mitte
            if (okAmt > 0.01 && Math.abs(c) < 6)
              on = Math.max(on, okAmt * (0.7 + 0.3 * Math.sin(time * 10)));
          } else {
            // Einschaltlauf, danach Scanner im Leerlauf
            if (boot < 1.3)
              on = Math.max(
                0,
                1 - Math.abs(i / (N - 1) - boot * 1.1 + 0.05) * 9,
              );
            else {
              const s = (Math.sin(time * 1.3) * 0.5 + 0.5) * (N - 1);
              on =
                0.5 * spread(i, s) +
                0.12 * spread(i, s + (Math.cos(time * 1.3) > 0 ? -1 : 1));
            }
          }
          const markBig = i % 4 === 0 ? 1.18 : 1;
          drawLed(
            g,
            mx0 + i * pitch,
            my,
            mr * markBig,
            live && okAmt > 0.5 ? okHue : ledHue(c),
            on,
          );
        }
      }
      if (!input.strobe) {
        g.fillStyle = "rgba(255,255,255,.35)";
        g.font = `600 ${Math.round(w * 0.03)}px ui-monospace,monospace`;
        g.textAlign = "left";
        g.fillText("-50", mx0 - 2, my + mr * 4.8);
        g.textAlign = "center";
        g.fillText("0", cx, my + mr * 4.8);
        g.textAlign = "right";
        g.fillText("+50", mx0 + mw + 2, my + mr * 4.8);
      }
    },
  };
}
