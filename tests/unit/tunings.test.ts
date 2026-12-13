import { describe, expect, it } from "vitest";
import { TUNINGS, nameToMidi, tuningMidis } from "../../src/features/tuner";

describe("Stimmungen", () => {
  it("Notennamen werden zu MIDI-Tönen (A4 = 69, C4 = 60, Vorzeichen)", () => {
    expect(nameToMidi("A4")).toBe(69);
    expect(nameToMidi("C4")).toBe(60);
    expect(nameToMidi("F#3")).toBe(54);
    expect(nameToMidi("Bb2")).toBe(46);
    expect(nameToMidi("E1")).toBe(28);
  });
  it("ungültige Namen werfen", () => {
    expect(() => nameToMidi("H3")).toThrow(RangeError);
    expect(() => nameToMidi("")).toThrow(RangeError);
  });
  it("Gitarre Standard ist E2 A2 D3 G3 B3 E4", () => {
    expect(tuningMidis("guitar-standard")).toEqual([40, 45, 50, 55, 59, 64]);
  });
  it("Ukulele hat die hohe G-Saite zuerst, Low G eine Oktave tiefer", () => {
    expect(tuningMidis("ukulele-standard")).toEqual([67, 60, 64, 69]);
    expect(tuningMidis("ukulele-lowg")).toEqual([55, 60, 64, 69]);
  });
  it("Bass hat vier Saiten, chromatisch keine", () => {
    expect(tuningMidis("bass-standard")).toEqual([28, 33, 38, 43]);
    expect(tuningMidis("chromatic")).toEqual([]);
  });
  it("unbekannte Kennung fällt auf Gitarre Standard zurück", () => {
    expect(tuningMidis("gibts-nicht")).toEqual(tuningMidis("guitar-standard"));
  });
  it("jede Stimmung ist gültig und hat einen Namen", () => {
    for (const [id, [label, notes]] of Object.entries(TUNINGS)) {
      expect(label.length, id).toBeGreaterThan(3);
      expect(() => notes.map(nameToMidi), id).not.toThrow();
    }
  });
});
