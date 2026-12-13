import { expect, it } from "vitest";
import { isDownbeat } from "../../src/music/rhythm/bar";
it.each([
  [0, 4, true],
  [3, 3, true],
  [3, 4, false],
  [-3, 3, true],
  [-1, 4, false],
  [2, 2, true],
] as const)("Zählzeit %i bei %i Schlägen", (index, count, result) =>
  expect(isDownbeat(index, count)).toBe(result),
);
it.each([0, -1, 1.5, NaN])("verwirft Taktlänge %s", (count) =>
  expect(() => isDownbeat(0, count)).toThrow(RangeError),
);
