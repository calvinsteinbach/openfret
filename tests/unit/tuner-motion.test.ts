import { describe, expect, it } from "vitest";
import {
  approach,
  burst,
  pushTrail,
  springStep,
  stepSparks,
  tuneHue,
  type Spark,
} from "../../src/features/tuner/motion";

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
  it("Funken entstehen, fliegen und verschwinden wieder", () => {
    const sparks: Spark[] = [];
    let s = 1;
    const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
    burst(sparks, 10, 10, 20, 100, [135], 0, Math.PI, rnd);
    expect(sparks).toHaveLength(20);
    stepSparks(sparks, 0.1);
    expect(sparks.some((p) => p.x !== 10 || p.y !== 10)).toBe(true);
    for (let i = 0; i < 40; i++) stepSparks(sparks, 0.1);
    expect(sparks).toHaveLength(0);
  });
  it("es gibt nie mehr als 400 Funken", () => {
    const sparks: Spark[] = [];
    for (let i = 0; i < 30; i++) burst(sparks, 0, 0, 40, 50, [100]);
    expect(sparks.length).toBeLessThanOrEqual(400);
  });
  it("Schweif behält nur die letzten Werte", () => {
    const t: number[] = [];
    for (let i = 0; i < 30; i++) pushTrail(t, i, 5);
    expect(t).toEqual([29, 28, 27, 26, 25]);
  });
});
