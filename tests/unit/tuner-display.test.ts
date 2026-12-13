import { describe, expect, it } from "vitest";
import {
  centsFrom,
  isInTune,
  pickGoal,
} from "../../src/features/tuner/display";

describe("Stimmgerät-Anzeige", () => {
  it("Haltezone: einmal gestimmt, bleibt gestimmt bis 5,5 Cent, neu erst unter 3,2 Cent", () => {
    expect(isInTune(3.0, false)).toBe(true);
    expect(isInTune(4.0, false)).toBe(false);
    expect(isInTune(4.0, true)).toBe(true);
    expect(isInTune(-5.4, true)).toBe(true);
    expect(isInTune(5.6, true)).toBe(false);
  });
  it("Zielnote: gewählte Saite, sonst nächste Saite, weit weg der nächste Halbton", () => {
    const e = [40, 45, 50, 55, 59, 64];
    expect(pickGoal(45.2, e, null)).toBe(45);
    expect(pickGoal(61.9, e, null)).toBe(62); // 2,1 Halbtöne von der nächsten Saite: nächster Halbton
    expect(pickGoal(45.2, e, 50)).toBe(45);
    expect(pickGoal(49.6, e, 50)).toBe(50);
    expect(pickGoal(52.4, [], null)).toBe(52);
    expect(pickGoal(80, e, null)).toBe(80);
  });
  it("Abweichung in Cent, auf ±50 begrenzt", () => {
    expect(centsFrom(45.1, 45)).toBeCloseTo(10, 6);
    expect(centsFrom(44.9, 45)).toBeCloseTo(-10, 6);
    expect(centsFrom(47, 45)).toBe(50);
    expect(centsFrom(40, 45)).toBe(-50);
  });
});
