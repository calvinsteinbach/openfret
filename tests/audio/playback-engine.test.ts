import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPlaybackEngine } from "../../src/audio/PlaybackEngine";
import { runScenario } from "../helpers/engine-scenario.mjs";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("Wiedergabe-Motor: dasselbe Drehbuch ergibt dieselbe Aufzeichnung wie der frühere Code", async () => {
  const golden = JSON.parse(
    readFileSync("tests/golden/engine-scenario.json", "utf8"),
  ) as unknown[];
  const trace = await runScenario(
    (deps: Parameters<typeof createPlaybackEngine>[0]) =>
      createPlaybackEngine(deps),
    { timers: { advance: (ms: number) => vi.advanceTimersByTimeAsync(ms) } },
  );
  expect(trace.length).toBe(golden.length);
  trace.forEach((step: unknown, i: number) =>
    expect(step, (golden[i] as { label: string }).label).toEqual(golden[i]),
  );
});
