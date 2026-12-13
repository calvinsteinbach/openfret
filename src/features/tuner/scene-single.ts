/**
 * Szene des chromatischen Stimmgeräts, nach dem Vorbild klarer Tuner-Apps: oben der große Notenname, darunter die
 * Abweichung in Cent, unten eine waagerechte Skala mit gleitendem Marker. Bei gestimmtem Ton färbt sich alles grün.
 * Der Strobe-Modus zeigt ein Streifenband, das nach links oder rechts läuft und bei gestimmtem Ton stehen bleibt.
 */
import { approach, clamp, springStep, tuneColor, type Spring } from "./motion";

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

export function createSingleScene(): SingleScene {
  const pos: Spring = { x: 0, v: 0 };
  let lvl = 0;
  let okAmt = 0;
  let wasPresent = false;
  let phase = 0;
  let speed = 0;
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
    heightFor: (w) => Math.round(Math.min(340, w * 0.82)),
    update(dt, inp) {
      input = inp;
      if (inp.note) shown = inp.note;
      if (inp.present) {
        if (!wasPresent) {
          pos.x = inp.cents;
          pos.v = 0;
        }
        springStep(pos, inp.cents, dt, 200, 26);
      }
      wasPresent = inp.present;
      lvl = approach(lvl, inp.present ? 1 : 0, inp.present ? 18 : 2.5, dt);
      const ok = inp.present && inp.ok;
      okAmt = approach(okAmt, ok ? 1 : 0, 8, dt);
      const want = ok ? 0 : clamp(inp.cents, -50, 50) * 1.6;
      speed = approach(speed, inp.present ? want : 0, 6, dt);
      phase += speed * dt;
    },
    draw(g, w, h) {
      g.clearRect(0, 0, w, h);
      g.lineCap = "round";
      g.textAlign = "center";
      const cents = pos.x;
      const cx = w / 2;
      const col = (a = 1): string =>
        okAmt > 0.5 ? `hsla(140,80%,60%,${a})` : `rgba(255,255,255,${a})`;
      // sanfter grüner Schein bei gestimmtem Ton
      if (okAmt > 0.01) {
        const gr = g.createRadialGradient(cx, h * 0.4, 0, cx, h * 0.4, w * 0.6);
        gr.addColorStop(0, `hsla(140,80%,50%,${0.22 * okAmt})`);
        gr.addColorStop(1, "hsla(140,80%,50%,0)");
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
      }
      // Notenname
      const fs = h * 0.4;
      const baseY = h * 0.42;
      g.textBaseline = "alphabetic";
      if (shown) {
        g.globalAlpha = 0.25 + 0.75 * lvl;
        g.font = `700 ${Math.round(fs)}px system-ui,sans-serif`;
        g.fillStyle = col();
        g.fillText(shown.letter, cx, baseY);
        const lw = g.measureText(shown.letter).width;
        g.font = `600 ${Math.round(fs * 0.34)}px system-ui,sans-serif`;
        if (shown.acc)
          g.fillText(
            shown.acc === "#" ? "♯" : "♭",
            cx + lw / 2 + fs * 0.18,
            baseY - fs * 0.55,
          );
        g.fillStyle = col(0.6);
        g.fillText(String(shown.octave), cx + lw / 2 + fs * 0.16, baseY);
        g.globalAlpha = 1;
      } else {
        g.fillStyle = "rgba(255,255,255,.22)";
        g.font = `700 ${Math.round(fs)}px system-ui,sans-serif`;
        g.fillText("–", cx, baseY);
      }
      // Abweichung
      const rc = Math.round(clamp(input.cents, -99, 99));
      g.font = `600 ${Math.round(h * 0.075)}px system-ui,sans-serif`;
      g.fillStyle = col(0.75 * lvl + 0.001);
      g.fillText(
        okAmt > 0.5 ? "gestimmt" : `${rc > 0 ? "+" : ""}${rc} Cent`,
        cx,
        baseY + h * 0.14,
      );
      // Skala unten
      const x0 = w * 0.08;
      const x1 = w * 0.92;
      const X = (c: number): number =>
        cx + (clamp(c, -55, 55) / 50) * ((x1 - x0) / 2);
      const my = h * 0.82;
      if (input.strobe) {
        // Streifenband, Geschwindigkeit und Richtung folgen der Abweichung
        const bh = h * 0.13;
        g.save();
        g.beginPath();
        g.roundRect(x0, my - bh / 2, x1 - x0, bh, bh / 2);
        g.clip();
        g.fillStyle = "rgba(255,255,255,.07)";
        g.fillRect(x0, my - bh / 2, x1 - x0, bh);
        const sp = 22;
        g.fillStyle = tuneColor(
          cents,
          (0.15 + 0.8 * lvl) * (okAmt > 0.5 ? 1 : 0.9),
          58,
        );
        const off = ((phase % sp) + sp) % sp;
        for (let x = x0 - sp + off; x < x1; x += sp)
          g.fillRect(x, my - bh / 2, sp / 2, bh);
        g.restore();
        g.strokeStyle = "rgba(255,255,255,.6)";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(cx, my - bh / 2 - 7);
        g.lineTo(cx, my + bh / 2 + 7);
        g.stroke();
      } else {
        g.fillStyle = `hsla(140,80%,55%,${0.14 + 0.3 * okAmt})`;
        g.beginPath();
        g.roundRect(X(-5), my - 18, X(5) - X(-5), 36, 10);
        g.fill();
        for (let c = -50; c <= 50; c += 5) {
          const len = c === 0 ? 14 : c % 10 === 0 ? 9 : 5;
          g.strokeStyle =
            c === 0 ? "rgba(255,255,255,.6)" : "rgba(255,255,255,.22)";
          g.lineWidth = c === 0 ? 2.5 : 1.5;
          g.beginPath();
          g.moveTo(X(c), my - len);
          g.lineTo(X(c), my + len);
          g.stroke();
        }
        g.fillStyle = "rgba(255,255,255,.4)";
        g.font = `600 ${Math.round(h * 0.06)}px system-ui,sans-serif`;
        g.textBaseline = "middle";
        g.fillText("♭", x0 - 2, my + 30);
        g.fillText("♯", x1 + 2, my + 30);
        if (lvl > 0.02) {
          g.globalAlpha = lvl;
          g.fillStyle = tuneColor(cents, 1, 60);
          g.beginPath();
          g.roundRect(X(cents) - 4, my - 26, 8, 52, 4);
          g.fill();
          g.globalAlpha = 1;
        }
      }
    },
  };
}
