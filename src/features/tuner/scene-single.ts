/**
 * Szene des chromatischen Stimmgeräts. Ein Zifferblatt mit Federnadel und Kometenschweif, in der Mitte der Notenname.
 * Der Strobe-Modus zeigt drei Ringe, die sich je nach Abweichung drehen und bei gestimmtem Ton stehen bleiben, wie bei
 * einem echten Strobe-Stimmgerät. Beim Einrasten läuft eine Welle über die Anzeige und es sprühen Funken.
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
  /** Höhe der Zeichenfläche zur Breite */
  heightFor(w: number): number;
}

const SWEEP = (112 * Math.PI) / 180; // Winkel für ±50 Cent
const angleOf = (cents: number): number =>
  -Math.PI / 2 + (clamp(cents, -55, 55) / 50) * SWEEP;

export function createSingleScene(
  random: () => number = Math.random,
): SingleScene {
  const needle: Spring = { x: 0, v: 0 };
  const trail: { c: number }[] = [];
  let trailT = 0;
  let lvl = 0;
  let amp = 0;
  let okAmt = 0;
  let wasOk = false;
  let time = 0;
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
  let swap = 1; // Einblenden beim Notenwechsel
  let lastKey = "";
  const ripples: { r: number; a: number }[] = [];
  const sparks: Spark[] = [];
  let geoW = 340;
  let geoH = 300;

  const geo = (): { cx: number; cy: number; R: number } => {
    const R = Math.min(geoW * 0.43, geoH * 0.58);
    return { cx: geoW / 2, cy: R + 28, R };
  };

  return {
    heightFor: (w) => Math.round(Math.min(w * 0.43, 190) * 1.95 + 36),
    update(dt, inp) {
      input = inp;
      time += dt;
      if (inp.note) {
        const key = `${inp.note.letter}${inp.note.acc}${inp.note.octave}`;
        if (key !== lastKey) {
          swap = 0;
          lastKey = key;
        }
        shown = inp.note;
      }
      swap = approach(swap, 1, 12, dt);
      if (inp.present) {
        if (!wasPresent) {
          needle.x = inp.cents;
          needle.v = 0;
        }
        springStep(needle, inp.cents, dt, 220, 19);
      }
      wasPresent = inp.present;
      lvl = approach(lvl, inp.present ? 1 : 0, inp.present ? 22 : 2.4, dt);
      amp = approach(amp, inp.present ? clamp(inp.level * 14, 0, 1) : 0, 8, dt);
      const ok = inp.present && inp.ok;
      okAmt = approach(okAmt, ok ? 1 : 0, 7, dt);
      if (ok && !wasOk) {
        ripples.push({ r: 0, a: 1 });
        const { cx, cy, R } = geo();
        burst(
          sparks,
          cx,
          cy - R * 0.92,
          26,
          190,
          [135, 120, 160, 60],
          -Math.PI * 0.9,
          -Math.PI * 0.1,
          random,
        );
      }
      wasOk = ok;
      // Strobe-Drehung: Geschwindigkeit folgt der Abweichung, bei Treffer bleibt alles stehen
      const want = ok ? 0 : clamp(inp.cents, -50, 50) * 0.11;
      speed = approach(speed, inp.present ? want : 0, 6, dt);
      phase += speed * dt;
      trailT += dt;
      if (trailT > 0.018) {
        trailT = 0;
        pushTrail(trail, { c: needle.x }, 22);
      }
      for (const r of ripples) {
        r.r += dt * 1.4;
        r.a -= dt * 1.2;
      }
      while (ripples.length && (ripples[0]?.a ?? 1) <= 0) ripples.shift();
      stepSparks(sparks, dt, 60);
    },
    draw(g, w, h) {
      geoW = w;
      geoH = h;
      const { cx, cy, R } = geo();
      g.clearRect(0, 0, w, h);
      g.lineCap = "round";
      const live = lvl > 0.03;
      const cents = needle.x;
      const colA = (a: number, l = 58): string => tuneColor(cents, a, l);
      // Schein hinter der Anzeige
      const glow = g.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 1.25);
      glow.addColorStop(0, colA(0.16 * lvl + 0.1 * okAmt));
      glow.addColorStop(1, `hsla(${tuneHue(cents).toFixed(0)},90%,55%,0)`);
      g.fillStyle = glow;
      g.fillRect(0, 0, w, h);

      // Skalenband: ein feiner Farbverlauf von Rot über Gelb nach Grün
      g.lineWidth = 5;
      for (let c = -50; c < 50; c++) {
        const a0 = angleOf(c);
        const a1 = angleOf(c + 1.15);
        const near = Math.max(0, 1 - Math.abs(c - cents) / 14);
        g.strokeStyle = tuneColor(
          c,
          0.1 + 0.55 * near * lvl + 0.35 * (Math.abs(c) < 5 ? okAmt : 0),
          55,
        );
        g.beginPath();
        g.arc(cx, cy, R + 9, a0, a1);
        g.stroke();
      }
      // Skalenstriche
      for (let c = -50; c <= 50; c += 5) {
        const a = angleOf(c);
        const len = c === 0 ? 22 : c % 10 === 0 ? 14 : 8;
        const near = Math.max(0, 1 - Math.abs(c - cents) / 9) * lvl;
        g.strokeStyle =
          near > 0.05
            ? tuneColor(c, 0.35 + 0.65 * near)
            : "rgba(255,255,255,.26)";
        g.lineWidth = c === 0 ? 3 : 2;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * (R - len), cy + Math.sin(a) * (R - len));
        g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        g.stroke();
      }
      g.fillStyle = "rgba(255,255,255,.45)";
      g.font = `600 ${Math.round(R * 0.15)}px system-ui,sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(
        "♭",
        cx + Math.cos(angleOf(-50)) * (R + 28),
        cy + Math.sin(angleOf(-50)) * (R + 28),
      );
      g.fillText(
        "♯",
        cx + Math.cos(angleOf(50)) * (R + 28),
        cy + Math.sin(angleOf(50)) * (R + 28),
      );

      if (input.strobe) {
        // Drei Ringe aus Keilen, die sich unterschiedlich schnell drehen
        const rings = [
          { r: R * 0.8, n: 36, m: 1, wd: R * 0.085 },
          { r: R * 0.7, n: 24, m: 2, wd: R * 0.085 },
          { r: R * 0.6, n: 16, m: 4, wd: R * 0.085 },
        ];
        for (const [k, ring] of rings.entries()) {
          const seg = (Math.PI * 2) / ring.n;
          g.lineWidth = ring.wd;
          g.lineCap = "butt";
          const rot = phase * ring.m * (k % 2 ? -1 : 1);
          const al = (0.15 + 0.7 * lvl) * (0.6 + 0.4 * amp);
          for (let j = 0; j < ring.n; j++) {
            const a0 = rot + j * seg;
            g.strokeStyle = tuneColor(cents, al);
            g.beginPath();
            g.arc(cx, cy, ring.r, a0, a0 + seg * 0.5);
            g.stroke();
          }
        }
        g.lineCap = "round";
        // dunkle Scheibe hinter dem Namen, damit er lesbar bleibt
        g.fillStyle = "rgba(10,10,12,.9)";
        g.beginPath();
        g.arc(cx, cy, R * 0.52, 0, Math.PI * 2);
        g.fill();
        // Markierung: fester Zeiger oben
        g.fillStyle = colA(0.4 + 0.6 * lvl);
        g.beginPath();
        g.moveTo(cx, cy - R * 0.97);
        g.lineTo(cx - 8, cy - R * 1.1);
        g.lineTo(cx + 8, cy - R * 1.1);
        g.closePath();
        g.fill();
      } else if (live) {
        // Kometenschweif der Nadel
        g.globalCompositeOperation = "lighter";
        for (let k = 1; k < trail.length; k++) {
          const a = trail[k - 1];
          const b = trail[k];
          if (!a || !b) continue;
          const f = 1 - k / trail.length;
          g.strokeStyle = tuneColor(b.c, 0.5 * f * lvl);
          g.lineWidth = 3 + 11 * f;
          g.beginPath();
          g.arc(cx, cy, R * 0.8, angleOf(a.c), angleOf(b.c), b.c < a.c);
          g.stroke();
        }
        g.globalCompositeOperation = "source-over";
        // Nadel
        const a = angleOf(cents);
        const r0 = R * 0.66;
        const r1 = R * 1.0;
        const px = -Math.sin(a);
        const py = Math.cos(a);
        g.shadowColor = tuneColor(cents, 1);
        g.shadowBlur = 14 * lvl;
        g.fillStyle = colA(lvl);
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        g.lineTo(
          cx + Math.cos(a) * r0 + px * 5,
          cy + Math.sin(a) * r0 + py * 5,
        );
        g.lineTo(
          cx + Math.cos(a) * r0 - px * 5,
          cy + Math.sin(a) * r0 - py * 5,
        );
        g.closePath();
        g.fill();
        g.shadowBlur = 0;
        g.fillStyle = "rgba(255,255,255,.85)";
        g.beginPath();
        g.arc(
          cx + Math.cos(a) * (r1 - 3),
          cy + Math.sin(a) * (r1 - 3),
          2.5,
          0,
          Math.PI * 2,
        );
        g.fill();
      }

      // Ringe beim Einrasten
      for (const rp of ripples) {
        g.strokeStyle = `hsla(135,92%,62%,${Math.max(0, rp.a) * 0.6})`;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(cx, cy, R * (0.55 + rp.r * 0.6), 0, Math.PI * 2);
        g.stroke();
      }

      // Notenname in der Mitte
      const fs = R * 0.6;
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      if (shown && (live || lvl > 0.01)) {
        const letter = shown.letter;
        g.font = `700 ${Math.round(fs)}px system-ui,sans-serif`;
        const lw = g.measureText(letter).width;
        const al = (0.25 + 0.75 * lvl) * (0.55 + 0.45 * swap);
        g.fillStyle = colA(al, 62 + 8 * okAmt);
        g.shadowColor = tuneColor(cents, 0.8);
        g.shadowBlur = (6 + 14 * okAmt) * lvl;
        const baseY = cy + fs * 0.2 + (1 - swap) * 8;
        g.fillText(letter, cx, baseY);
        g.shadowBlur = 0;
        g.font = `700 ${Math.round(fs * 0.38)}px system-ui,sans-serif`;
        if (shown.acc)
          g.fillText(
            shown.acc === "#" ? "♯" : "♭",
            cx + lw / 2 + fs * 0.2,
            baseY - fs * 0.45,
          );
        g.font = `600 ${Math.round(fs * 0.3)}px system-ui,sans-serif`;
        g.fillStyle = colA(al * 0.7);
        g.fillText(
          String(shown.octave),
          cx + lw / 2 + fs * 0.17,
          baseY + fs * 0.02,
        );
        // Cent-Anzeige unter dem Namen
        const rc = Math.round(clamp(input.cents, -99, 99));
        g.font = `600 ${Math.round(R * 0.17)}px system-ui,sans-serif`;
        g.fillStyle = colA(0.9 * lvl);
        g.fillText(
          okAmt > 0.5
            ? "gestimmt"
            : input.strobe
              ? `${rc > 0 ? "+" : ""}${rc} Cent`
              : `${rc > 0 ? "+" : ""}${rc} Cent · ${rc > 0 ? "zu hoch" : "zu tief"}`,
          cx,
          baseY + (input.strobe ? R * 0.24 : R * 0.3),
        );
      } else {
        // Leerlauf: ein atmender Ring und ein Hinweis
        const br = 0.5 + 0.5 * Math.sin(time * 1.6);
        g.strokeStyle = `rgba(255,255,255,${0.06 + 0.07 * br})`;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(cx, cy, R * (0.3 + 0.03 * br), 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = `rgba(255,255,255,${0.28 + 0.2 * br})`;
        g.font = `700 ${Math.round(R * 0.3)}px system-ui,sans-serif`;
        g.fillText("♪", cx, cy + R * 0.1);
      }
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
