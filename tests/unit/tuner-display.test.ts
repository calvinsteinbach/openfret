import { describe, expect, it } from "vitest";
import {
  ACCIDENTAL,
  GLYPH,
  MID,
  ROWS,
  centsFrom,
  isInTune,
  litColumns,
  pickGoal,
  polyRow,
} from "../../src/features/tuner/display";

describe("Stimmgerät-Anzeige", () => {
  it("jeder Buchstabe hat 7 Zeilen zu 5 Punkten, Kreuz und b haben 5 mal 5", () => {
    for (const [k, v] of Object.entries(GLYPH)) {
      const rows = v.split(" ");
      expect(rows, k).toHaveLength(7);
      expect(
        rows.every((r) => /^[01]{5}$/.test(r)),
        k,
      ).toBe(true);
    }
    for (const [k, v] of Object.entries(ACCIDENTAL)) {
      const rows = v.split(" ");
      expect(rows, k).toHaveLength(5);
      expect(
        rows.every((r) => /^[01]{5}$/.test(r)),
        k,
      ).toBe(true);
    }
    expect(Object.keys(GLYPH).join("")).toBe("ABCDEFGH");
  });
  it("leuchtende Spalten einer Zeile", () => {
    expect(litColumns("10101")).toEqual([0, 2, 4]);
    expect(litColumns("00000")).toEqual([]);
  });
  it("Haltezone: einmal gestimmt, bleibt gestimmt bis 5,5 Cent, neu erst unter 3,2 Cent", () => {
    expect(isInTune(3.0, false)).toBe(true);
    expect(isInTune(4.0, false)).toBe(false);
    expect(isInTune(4.0, true)).toBe(true);
    expect(isInTune(-5.4, true)).toBe(true);
    expect(isInTune(5.6, true)).toBe(false);
  });
  it("Zeile der Polyphon-Anzeige: Mitte gestimmt, zu hoch oben, zu tief unten, nie in der Mitte, wenn nicht gestimmt", () => {
    expect(polyRow(0, true)).toBe(MID);
    expect(polyRow(30, false)).toBeLessThan(MID);
    expect(polyRow(-30, false)).toBeGreaterThan(MID);
    expect(polyRow(1, false)).toBe(MID - 1);
    expect(polyRow(-1, false)).toBe(MID + 1);
    expect(polyRow(0, false)).toBe(MID - 1);
    expect(polyRow(500, false)).toBe(0);
    expect(polyRow(-500, false)).toBe(ROWS - 1);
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
