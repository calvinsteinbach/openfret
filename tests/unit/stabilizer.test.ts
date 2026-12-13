import { describe, expect, it } from "vitest";
import { createStabilizer } from "../../src/audio/dsp/stabilizer";
import { createTuneHold } from "../../src/features/tuner/display";

let s = 5;
const rnd = (): number => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const gauss = (): number =>
  Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
const std = (xs: number[]): number => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
};

describe("Stabilisator", () => {
  it("beruhigt eine verrauschte Messreihe deutlich und bleibt im Mittel richtig", () => {
    const st = createStabilizer();
    const raw: number[] = [];
    const out: number[] = [];
    for (let i = 0; i < 200; i++) {
      const cents = 14 + gauss() * 6;
      raw.push(cents);
      const m = st.push(45 + cents / 100, i * 45);
      if (i > 15 && m !== null) out.push((m - 45) * 100);
    }
    expect(std(out)).toBeLessThan(std(raw.slice(16)) * 0.4);
    expect(
      Math.abs(out.reduce((a, b) => a + b, 0) / out.length - 14),
    ).toBeLessThan(2);
  });
  it("wirft Oktavfehler und einzelne Ausreißer weg", () => {
    const st = createStabilizer();
    let worst = 0;
    for (let i = 0; i < 120; i++) {
      const bad = i % 17 === 9;
      const m = st.push(40 + (bad ? 12 : 0) + gauss() * 0.03, i * 45);
      if (i > 12 && m !== null) worst = Math.max(worst, Math.abs(m - 40));
    }
    expect(worst).toBeLessThan(0.15);
  });
  it("neue Note erst nach Bestätigung, dann sofort", () => {
    const st = createStabilizer({ confirm: 3 });
    for (let i = 0; i < 10; i++) st.push(40, i * 45);
    expect(Math.round(st.push(45, 450) ?? 0)).toBe(40);
    expect(Math.round(st.push(45, 495) ?? 0)).toBe(40);
    expect(Math.round(st.push(45, 540) ?? 0)).toBe(45);
  });
  it("Stille setzt zurück, der nächste Ton gilt sofort", () => {
    const st = createStabilizer();
    for (let i = 0; i < 10; i++) st.push(40, i * 45);
    for (let i = 0; i < 10; i++) st.push(null, 450 + i * 45);
    expect(st.push(47.1, 1000)).toBeCloseTo(47.1, 1);
  });
  it("folgt einer echten Änderung (Saite wird gestimmt) zügig", () => {
    const st = createStabilizer();
    for (let i = 0; i < 12; i++) st.push(40 - 0.3, i * 45);
    let last = 0;
    for (let i = 12; i < 30; i++) last = st.push(40 + 0, i * 45) ?? 0;
    expect(Math.abs(last - 40) * 100).toBeLessThan(3);
  });
});

describe("Haltezeit für gestimmt", () => {
  it("grün erst nach der Haltezeit, bleibt bis 5,5 Cent, fällt dann zurück", () => {
    const h = createTuneHold(250);
    expect(h.update(1, true, 0)).toBe(false);
    expect(h.update(1, true, 200)).toBe(false);
    expect(h.update(1, true, 260)).toBe(true);
    expect(h.update(5, true, 300)).toBe(true);
    expect(h.update(6, true, 340)).toBe(false);
  });
  it("kurzes Treffen zählt nicht", () => {
    const h = createTuneHold(250);
    h.update(1, true, 0);
    h.update(10, true, 100);
    expect(h.update(1, true, 200)).toBe(false);
    expect(h.update(1, true, 460)).toBe(true);
  });
});

describe("Polyphon: ruhige Messreihe", () => {
  it("Zittern der Messwerte wird deutlich kleiner, der Mittelwert bleibt", async () => {
    const { smoothStrings } = await import("../../src/audio/dsp/polyphonic");
    let state: ReturnType<typeof smoothStrings> = [];
    const raw: number[] = [];
    const out: number[] = [];
    for (let i = 0; i < 200; i++) {
      const c = -12 + gauss() * 5;
      raw.push(c);
      state = smoothStrings(state, [{ active: true, cents: c }], i * 40);
      if (i > 20) out.push(state[0]?.cents ?? 0);
    }
    expect(std(out)).toBeLessThan(std(raw.slice(21)) * 0.4);
    expect(
      Math.abs(out.reduce((a, b) => a + b, 0) / out.length + 12),
    ).toBeLessThan(2);
  });
});
