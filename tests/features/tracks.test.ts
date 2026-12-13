import { describe, expect, it, vi } from "vitest";
import { createState } from "../../src/features/player/state";
import { createTrackRemoval } from "../../src/features/player/tracks";

describe("Spur löschen", () => {
  it("entfernt Datei, Song-Eintrag, Deck-Daten und Loops der Spur", async () => {
    const state = createState({ id: "s" }, [
      { id: "t0" },
      { id: "t1" },
      { id: "t2" },
    ]);
    state.idx = 1;
    state.meta["t1"] = { bpm: 100, off: 0, cues: [null, null, null, null] };
    state.loops = [
      { id: "l1", name: "x", a: 1, b: 2, file: "t1" },
      { id: "l2", name: "y", a: 1, b: 2, file: "t0" },
    ];
    const saved: Record<string, unknown>[] = [];
    const deleted: string[] = [];
    const loadTrack = vi.fn();
    const tracksChanged = vi.fn();
    const r = createTrackRemoval({
      state,
      files: {
        del: (id) => {
          deleted.push(id);
          return Promise.resolve();
        },
      },
      getSong: () =>
        Promise.resolve({
          id: "s",
          tracks: ["t0", "t1", "t2"],
          deck: { t1: {}, t0: {} },
          loops: state.loops,
        }),
      saveSong: ((s: Record<string, unknown>) => {
        saved.push(s);
        return Promise.resolve();
      }) as never,
      persist: vi.fn(),
      loadTrack,
      tracksChanged,
    });
    expect(await r.removeCurrent()).toBe(true);
    expect(deleted).toEqual(["t1"]);
    expect(saved[0]?.["tracks"]).toEqual(["t0", "t2"]);
    expect(Object.keys(saved[0]?.["deck"] as object)).toEqual(["t0"]);
    expect((saved[0]?.["loops"] as { id: string }[]).map((l) => l.id)).toEqual([
      "l2",
    ]);
    expect(state.tracks.map((t) => t.id)).toEqual(["t0", "t2"]);
    expect(state.meta["t1"]).toBeUndefined();
    expect(state.idx).toBe(1);
    expect(loadTrack).toHaveBeenCalled();
    expect(tracksChanged).toHaveBeenCalled();
  });
  it("lässt die letzte Spur stehen", async () => {
    const state = createState({ id: "s" }, [{ id: "a" }]);
    const del = vi.fn();
    const r = createTrackRemoval({
      state,
      files: { del },
      getSong: () => Promise.resolve(null),
      saveSong: (() => Promise.resolve()) as never,
      persist: vi.fn(),
      loadTrack: vi.fn(),
      tracksChanged: vi.fn(),
    });
    expect(r.canRemove()).toBe(false);
    expect(await r.removeCurrent()).toBe(false);
    expect(del).not.toHaveBeenCalled();
    expect(state.tracks).toHaveLength(1);
  });
});
