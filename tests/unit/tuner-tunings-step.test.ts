import { describe, expect, it } from "vitest";
import {
  TUNINGS,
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
