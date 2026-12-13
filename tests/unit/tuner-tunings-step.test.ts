import { describe, expect, it } from "vitest";
import layout from "../../src/features/tuner/device-layout.json";
import {
  TUNINGS,
  TUNING_IDS,
  stepInstrument,
  stepTuning,
} from "../../src/features/tuner/tunings";

describe("Stimmung am Pedal weiterschalten", () => {
  it("erreicht jede Stimmung genau einmal und kommt ringsum zurück", () => {
    const seen: string[] = [];
    let id: string = "guitar-standard";
    for (let i = 0; i < Object.keys(TUNINGS).length; i++) {
      seen.push(id);
      id = stepTuning(id);
    }
    expect(new Set(seen).size).toBe(Object.keys(TUNINGS).length);
    expect(id).toBe("guitar-standard");
    expect(stepTuning("guitar-standard", -1)).toBe("chromatic");
  });
  it("springt zum ersten Eintrag des nächsten oder vorigen Instruments", () => {
    expect(stepInstrument("guitar-dadgad")).toBe("ukulele-standard");
    expect(stepInstrument("ukulele-d")).toBe("bass-standard");
    expect(stepInstrument("chromatic")).toBe("guitar-standard");
    expect(stepInstrument("guitar-standard", -1)).toBe("chromatic");
  });
  it("unbekannte Kennung zählt als Gitarre Standard", () => {
    expect(stepTuning("gibts-nicht")).toBe("guitar-dropd");
  });
});

describe("Rasten des Stimmungs-Reglers", () => {
  const { angles, groups } = layout.tuningKnob;
  it("hat je Stimmung eine Raste, aufsteigend innerhalb des Drehbereichs", () => {
    expect(angles).toHaveLength(TUNING_IDS.length);
    for (let i = 1; i < angles.length; i++)
      expect(angles[i]!).toBeGreaterThan(angles[i - 1]!);
    expect(Math.max(...angles.map(Math.abs))).toBeLessThan(150);
  });
  it("Gruppen auf der Skala decken die Instrumente lückenlos ab", () => {
    let next = 0;
    for (const [, from, to] of groups) {
      expect(from).toBe(next);
      const ids = TUNING_IDS.slice(from as number, (to as number) + 1);
      expect(new Set(ids.map((t) => t.split("-")[0])).size).toBe(1);
      next = (to as number) + 1;
    }
    expect(next).toBe(TUNING_IDS.length);
  });
});
