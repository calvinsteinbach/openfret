import { describe, expect, it, vi } from "vitest";
import { createState } from "../../src/features/player/state";
import {
  createStemControl,
  type StemControlDeps,
  type StereoStem,
} from "../../src/features/player/stems";
import { stemsSheetHtml } from "../../src/features/player/html";

const names = {
  drums: "Schlagzeug",
  bass: "Bass",
  other: "Andere",
  vocals: "Gesang",
};
const stem = (v: number): StereoStem => [
  Float32Array.of(v, v),
  Float32Array.of(v, v),
];

function setup(over: Partial<StemControlDeps> = {}) {
  const song = { id: "s1" };
  const state = createState(song, [
    { id: "t1", name: "Lied.mp3", blob: new Blob(["x"]) },
  ]);
  const saved: Record<string, unknown>[] = [];
  const stored: { id: string; name: string }[] = [];
  const notes: string[] = [];
  let ids = 0;
  const deps: StemControlDeps = {
    state,
    notify: (m) => void notes.push(m),
    changed: vi.fn(),
    tracksChanged: vi.fn(),
    progress: vi.fn(),
    separate: () => ({
      promise: Promise.resolve({
        drums: stem(0.1),
        bass: stem(0.2),
        other: stem(0.3),
        vocals: stem(0.4),
      }),
      cancel: vi.fn(),
    }),
    model: {
      has: () => Promise.resolve(true),
      download: () => Promise.resolve(),
    },
    encode: (ch) => new Blob([String(ch[0]?.[0])]),
    names,
    backingName: "Begleitung ohne Gesang",
    files: {
      put: (f) => {
        stored.push({ id: f.id, name: f.name });
        return Promise.resolve();
      },
    },
    uid: () => "n" + ++ids,
    getSong: () => Promise.resolve({ id: "s1", tracks: ["t1"] }),
    saveSong: ((s: Record<string, unknown>) => {
      saved.push(s);
      return Promise.resolve();
    }) as never,
    persist: vi.fn(),
    maxSeconds: 600,
    duration: () => 200,
    ...over,
  };
  return {
    state,
    deps,
    saved,
    stored,
    notes,
    control: createStemControl(deps),
  };
}

describe("Spurtrennung im Player", () => {
  it("legt vier Spuren und die Begleitung ohne Gesang als neue Spuren an", async () => {
    const { control, state, stored, saved, deps } = setup();
    await control.run();
    expect(stored.map((s) => s.name)).toEqual([
      "Lied · Schlagzeug.wav",
      "Lied · Bass.wav",
      "Lied · Andere.wav",
      "Lied · Gesang.wav",
      "Lied · Begleitung ohne Gesang.wav",
    ]);
    expect(state.tracks).toHaveLength(6);
    expect(saved[0]?.["tracks"]).toEqual(["t1", "n1", "n2", "n3", "n4", "n5"]);
    expect(state.stemBusy).toBeNull();
    expect(deps.tracksChanged).toHaveBeenCalled();
    expect(deps.persist).toHaveBeenCalled();
  });
  it("mischt die Begleitung aus allen Spuren außer dem Gesang", async () => {
    const { control, deps } = setup();
    const seen: number[] = [];
    (deps as { encode: StemControlDeps["encode"] }).encode = (ch) => {
      seen.push(Math.round((ch[0]?.[0] ?? 0) * 10) / 10);
      return new Blob(["x"]);
    };
    await control.run();
    expect(seen.at(-1)).toBe(0.6); // 0,1 + 0,2 + 0,3
  });
  it("trennt keine zu langen Spuren", async () => {
    const separate = vi.fn();
    const { control, notes, state } = setup({ duration: () => 700, separate });
    await control.run();
    expect(separate).not.toHaveBeenCalled();
    expect(notes[0]).toContain("zu lang");
    expect(state.tracks).toHaveLength(1);
  });
  it("meldet Fehler und gibt die Sperre frei", async () => {
    const { control, notes, state, saved } = setup({
      separate: () => ({
        promise: Promise.reject(new Error("zu wenig Speicher")),
        cancel: vi.fn(),
      }),
    });
    await control.run();
    expect(notes[0]).toContain("zu wenig Speicher");
    expect(state.stemBusy).toBeNull();
    expect(saved).toHaveLength(0);
    expect(state.tracks).toHaveLength(1);
  });
  it("Abbruch bleibt still", async () => {
    const { control, notes } = setup({
      separate: () => ({
        promise: Promise.reject(new Error("abgebrochen")),
        cancel: vi.fn(),
      }),
    });
    await control.run();
    expect(notes).toHaveLength(0);
  });
  it("lädt das Modell nur auf Aufruf und merkt es sich", async () => {
    const download = vi.fn(() => Promise.resolve());
    const { control, state } = setup({
      model: { has: () => Promise.resolve(false), download },
    });
    await control.refresh();
    expect(state.stemHave).toBe(false);
    expect(download).not.toHaveBeenCalled();
    await control.download();
    expect(download).toHaveBeenCalledOnce();
    expect(state.stemHave).toBe(true);
  });
  it("Download-Fehler wird gemeldet, Abbruch nicht", async () => {
    const a = setup({
      model: {
        has: () => Promise.resolve(false),
        download: () => Promise.reject(new Error("offline")),
      },
    });
    await a.control.download();
    expect(a.notes[0]).toContain("offline");
    const abort = Object.assign(new Error("x"), { name: "AbortError" });
    const b = setup({
      model: {
        has: () => Promise.resolve(false),
        download: () => Promise.reject(abort),
      },
    });
    await b.control.download();
    expect(b.notes).toHaveLength(0);
  });
});

describe("Stems-Blatt", () => {
  const vm = {
    label: "HTDemucs",
    size: "172 MB",
    have: false,
    busy: false,
    kind: "",
    percent: 0,
    status: "nicht geladen",
    note: "n",
    tooLong: false,
    maxMinutes: 10,
  };
  it("bietet zuerst nur das Laden an", () => {
    const h = stemsSheetHtml(vm);
    expect(h).toContain('id="stl"');
    expect(h).not.toContain('id="str"');
    expect(h).toContain("MIT-Lizenz");
  });
  it("bietet nach dem Laden die Trennung an, bei zu langer Spur gesperrt", () => {
    expect(stemsSheetHtml({ ...vm, have: true })).toContain('id="str"');
    const h = stemsSheetHtml({ ...vm, have: true, tooLong: true });
    expect(h).toContain('id="str" disabled');
    expect(h).toContain("länger als 10 Minuten");
  });
  it("zeigt beim Rechnen nur Abbrechen", () => {
    const h = stemsSheetHtml({ ...vm, have: true, busy: true, percent: 40 });
    expect(h).toContain('id="stc"');
    expect(h).not.toContain('id="str"');
    expect(h).toContain("width:40%");
  });
});
