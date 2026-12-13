import { describe, expect, it } from "vitest";
import { approach, springStep, tuneHue } from "../../src/features/tuner/motion";

describe("Bewegung der Stimmgerät-Anzeige", () => {
  it("Feder läuft auf das Ziel, schwingt kurz über und ist unabhängig von der Bildrate", () => {
    const run = (dt: number): { x: number; over: number } => {
      const s = { x: 0, v: 0 };
      let over = 0;
      for (let t = 0; t < 2; t += dt) {
        springStep(s, 10, dt);
        over = Math.max(over, s.x - 10);
      }
      return { x: s.x, over };
    };
    const a = run(1 / 60);
    const b = run(1 / 20);
    expect(a.x).toBeCloseTo(10, 1);
    expect(a.over).toBeGreaterThan(0);
    expect(a.over).toBeLessThan(2);
    expect(b.x).toBeCloseTo(a.x, 1);
  });
  it("lange Bildpausen sprengen die Feder nicht", () => {
    const s = { x: 0, v: 0 };
    springStep(s, 50, 5);
    expect(Number.isFinite(s.x)).toBe(true);
    expect(Math.abs(s.x - 50)).toBeLessThan(5);
  });
  it("approach nähert sich an und trifft nie über das Ziel hinaus", () => {
    expect(approach(0, 1, 10, 0.1)).toBeGreaterThan(0.5);
    expect(approach(0, 1, 10, 100)).toBeLessThanOrEqual(1);
    expect(approach(0.3, 0.3, 10, 1)).toBe(0.3);
  });
  it("Farbton: grün in der Haltezone, gelb bei 20 Cent, rot weit daneben, symmetrisch", () => {
    expect(tuneHue(0)).toBe(135);
    expect(tuneHue(5)).toBe(135);
    expect(tuneHue(20)).toBeCloseTo(48, 0);
    expect(tuneHue(50)).toBeLessThan(10);
    expect(tuneHue(-30)).toBe(tuneHue(30));
    expect(tuneHue(12)).toBeLessThan(135);
    expect(tuneHue(12)).toBeGreaterThan(48);
  });
});
