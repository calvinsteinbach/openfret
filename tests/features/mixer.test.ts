import { describe, expect, it, vi } from "vitest";
import {
  MIX_KEYS,
  createMixer,
  defaultMix,
  effectiveGains,
  mixStems,
  setFor,
  type Stereo,
} from "../../src/features/player/mixer";
import { createState } from "../../src/features/player/state";
import { createTrackRemoval } from "../../src/features/player/tracks";
import { mixerSheetHtml } from "../../src/features/player/html";

const stereo = (v: number, n = 4): Stereo => [
  new Float32Array(n).fill(v),
  new Float32Array(n).fill(-v),
];

describe("Mischung", () => {
  it("addiert die Spuren mit ihrer Lautstärke", () => {
    const stems = {
      drums: stereo(0.1),
      bass: stereo(0.2),
      other: stereo(0.3),
      vocals: stereo(0.4),
    };
    const mix = mixStems(stems, { drums: 1, bass: 0.5, other: 0, vocals: 1 });
    expect(mix[0][0]).toBeCloseTo(0.1 + 0.1 + 0.4, 6);
    expect(mix[1][0]).toBeCloseTo(-(0.1 + 0.1 + 0.4), 6);
  });
  it("Stumm schaltet eine Spur aus, Solo lässt nur die gewählten hören", () => {
    const m = defaultMix();
    m.vocals.mute = true;
    expect(effectiveGains(m)).toEqual({
      drums: 1,
      bass: 1,
      other: 1,
      vocals: 0,
    });
    const s = defaultMix();
    s.bass.solo = true;
    s.drums.solo = true;
    s.drums.mute = true; // stumm gewinnt über Solo
    expect(effectiveGains(s)).toEqual({
      drums: 0,
      bass: 1,
      other: 0,
      vocals: 0,
    });
  });
  it("begrenzt die Lautstärke auf 0 bis 1,5", () => {
    const m = defaultMix();
    m.bass.gain = 9;
    m.other.gain = -2;
    const g = effectiveGains(m);
    expect(g.bass).toBe(1.5);
    expect(g.other).toBe(0);
  });
});

function world(tracks = 6) {
  const blobs = Array.from({ length: tracks }, (_, i) => ({
    id: "t" + i,
    name: "t" + i,
    blob: new Blob([String(i)]),
  }));
  const song = {
    id: "s",
    stemSets: [
      { source: "t0", drums: "t1", bass: "t2", other: "t3", vocals: "t4" },
    ],
  };
  return { state: createState(song, blobs), song };
}

describe("Mixer", () => {
  it("wird für die Quelle und für getrennte Spuren angeboten, nicht für fremde Spuren", () => {
    const { state } = world();
    expect(setFor(state)?.source).toBe("t0");
    state.idx = 3;
    expect(setFor(state)?.source).toBe("t0");
    state.idx = 5;
    expect(setFor(state)).toBeNull();
  });
  it("lädt vier Spuren, mischt und setzt die Mischung ein; Änderungen werden gebündelt", async () => {
    const { state } = world();
    const applied: (Stereo | null)[] = [];
    const timers: (() => void)[] = [];
    const mixer = createMixer({
      state,
      decode: (blob) => Promise.resolve(stereo(Number(blob.size) ? 0.1 : 0.1)),
      apply: (m) => {
        applied.push(m);
        return Promise.resolve();
      },
      changed: vi.fn(),
      notify: vi.fn(),
      maxSeconds: 360,
      duration: () => 200,
      setTimeout: (fn) => timers.push(fn),
      clearTimeout: () => undefined,
    });
    expect(await mixer.enable()).toBe(true);
    expect(applied).toHaveLength(1);
    expect(applied[0]?.[0][0]).toBeCloseTo(0.4, 6); // vier Spuren à 0,1
    mixer.setGain("drums", 0);
    mixer.toggleMute("vocals");
    expect(timers.length).toBeGreaterThan(0);
    timers.at(-1)?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(applied).toHaveLength(2);
    expect(applied[1]?.[0][0]).toBeCloseTo(0.2, 6);
    await mixer.disable();
    expect(applied.at(-1)).toBeNull();
    expect(mixer.isActive()).toBe(false);
  });
  it("lehnt zu lange Spuren ab und meldet fehlende Dateien", async () => {
    const a = world();
    const notify = vi.fn();
    const long = createMixer({
      state: a.state,
      decode: () => Promise.resolve(stereo(0)),
      apply: () => Promise.resolve(),
      changed: vi.fn(),
      notify,
      maxSeconds: 360,
      duration: () => 400,
    });
    expect(await long.enable()).toBe(false);
    expect(notify.mock.calls[0]?.[0]).toContain("6 Minuten");
    const b = world();
    const missing = { ...b.state.tracks[1]! };
    delete (missing as { blob?: Blob }).blob;
    b.state.tracks[1] = missing;
    const n2 = vi.fn();
    const broken = createMixer({
      state: b.state,
      decode: () => Promise.resolve(stereo(0)),
      apply: () => Promise.resolve(),
      changed: vi.fn(),
      notify: n2,
      maxSeconds: 360,
      duration: () => 100,
    });
    expect(await broken.enable()).toBe(false);
    expect(n2.mock.calls[0]?.[0]).toContain("Spur fehlt");
  });
  it("Blatt: aus, an und gesperrt", () => {
    const rows = MIX_KEYS.map((key) => ({
      key,
      label: key,
      gain: 1,
      mute: false,
      solo: false,
    }));
    expect(
      mixerSheetHtml({ active: false, tooLong: false, maxMinutes: 6, rows }),
    ).toContain('id="mxs">Mixer starten');
    expect(
      mixerSheetHtml({ active: false, tooLong: true, maxMinutes: 6, rows }),
    ).toContain("disabled");
    const on = mixerSheetHtml({
      active: true,
      tooLong: false,
      maxMinutes: 6,
      rows: rows.map((r, i) => ({ ...r, mute: i === 0 })),
    });
    expect(on).toContain('data-mg="drums"');
    expect(on).toContain('aria-pressed="true"');
    expect(on).toContain('id="mxo"');
  });
});

describe("Spur löschen", () => {
  it("entfernt Datei, Song-Eintrag, Deck-Daten, Loops und die Trennung", async () => {
    const { state } = world();
    state.idx = 2;
    state.meta["t2"] = { bpm: 100, off: 0, cues: [null, null, null, null] };
    state.loops = [
      { id: "l1", name: "x", a: 1, b: 2, file: "t2" },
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
          tracks: ["t0", "t1", "t2", "t3", "t4", "t5"],
          deck: { t2: {}, t0: {} },
          loops: state.loops,
          stemSets: [
            {
              source: "t0",
              drums: "t1",
              bass: "t2",
              other: "t3",
              vocals: "t4",
            },
          ],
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
    expect(deleted).toEqual(["t2"]);
    expect(saved[0]?.["tracks"]).toEqual(["t0", "t1", "t3", "t4", "t5"]);
    expect(Object.keys(saved[0]?.["deck"] as object)).toEqual(["t0"]);
    expect((saved[0]?.["loops"] as { id: string }[]).map((l) => l.id)).toEqual([
      "l2",
    ]);
    expect(saved[0]?.["stemSets"]).toEqual([]);
    expect(state.tracks.map((t) => t.id)).toEqual([
      "t0",
      "t1",
      "t3",
      "t4",
      "t5",
    ]);
    expect(state.stemSets).toEqual([]);
    expect(state.idx).toBe(2);
    expect(loadTrack).toHaveBeenCalled();
    expect(tracksChanged).toHaveBeenCalled();
  });
  it("lässt die letzte Spur stehen", async () => {
    const state = createState({ id: "s" }, [{ id: "a" }]);
    const r = createTrackRemoval({
      state,
      files: { del: () => Promise.resolve() },
      getSong: () => Promise.resolve(null),
      saveSong: (() => Promise.resolve()) as never,
      persist: vi.fn(),
      loadTrack: vi.fn(),
      tracksChanged: vi.fn(),
    });
    expect(r.canRemove()).toBe(false);
    expect(await r.removeCurrent()).toBe(false);
    expect(state.tracks).toHaveLength(1);
  });
});
