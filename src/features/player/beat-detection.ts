/** Takt-Erkennung: klassisch (im Browser gerechnet) oder mit dem neuronalen Netz "Beat This!" (optional geladen). */
import type { Grid } from "../../music/rhythm/grid";
import { currentTrack, type PlayerState } from "./state";
import type { TrackData } from "./track-data";

export interface DecodedForDetection {
  mono: Float32Array;
  sr: number;
}

export interface BeatDetectionDeps {
  state: PlayerState;
  grid: Grid;
  data: TrackData;
  /** Deck neu zeichnen */
  changed(): void;
  /** nur den Fortschrittsbalken aktualisieren */
  progress(): void;
  notify(message: string, ms?: number): void;
  saveSetting(patch: Record<string, unknown>): void;
  settings: { get(): Record<string, unknown> };
  /** klassische Erkennung im Worker */
  detectBeats(
    mono: Float32Array,
    sr: number,
  ): Promise<{ bpm: number; off: number }>;
  decodeTrack(blob: Blob): Promise<DecodedForDetection>;
  nn: {
    detect(
      blob: Blob,
      id: string,
      onProgress: (p: number, stage: string) => void,
    ): {
      promise: Promise<{ beats: number[]; downs: number[] }>;
      cancel(): void;
    };
    download(
      id: string,
      onProgress: (p: number) => void,
      signal?: AbortSignal,
    ): Promise<void>;
    has(id: string): Promise<boolean>;
  };
}

const message = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

export function createBeatDetection({
  state,
  grid,
  data,
  changed,
  progress,
  notify,
  saveSetting,
  settings,
  detectBeats,
  decodeTrack,
  nn,
}: BeatDetectionDeps) {
  const alive = (my: number): boolean => !state.gone && my === state.idx;

  /** Klassische Erkennung auf dem dekodierten Mono-Signal. */
  const analyse = async (
    mono: Float32Array,
    sr: number,
    my: number,
  ): Promise<void> => {
    state.beatMsg = "Takt wird erkannt …";
    changed();
    try {
      const r = await detectBeats(mono, sr);
      if (!alive(my)) return;
      const m = data.meta();
      delete m.beats;
      delete m.downs;
      m.bpm = Math.round(r.bpm * 100) / 100;
      m.off = r.off;
      m.auto = "klassisch";
      void data.save();
      state.beatMsg = "Automatisch erkannt";
      changed();
    } catch {
      state.beatMsg = "Takt nicht erkannt, bitte mit TAP setzen";
      changed();
    }
  };
  /** Erkennung mit dem neuronalen Netz id. */
  const runNn = async (id: string, my: number = state.idx): Promise<void> => {
    if (state.nnBusy) return;
    const blob = state.tracks[my]?.blob;
    if (!blob) return;
    const job = nn.detect(blob, id, (p, stage) => {
      if (state.nnBusy) {
        state.nnBusy.p = p;
        state.nnBusy.stage = stage;
        progress();
      }
    });
    state.nnBusy = {
      kind: "run",
      p: 0,
      stage: "Starte",
      cancel: () => job.cancel(),
    };
    state.beatMsg = "Neuronales Netz erkennt den Takt …";
    changed();
    try {
      const r = await job.promise;
      if (!alive(my)) {
        state.nnBusy = null;
        return;
      }
      if (r.beats.length < 8) throw new Error("zu wenige Beats gefunden");
      const m = data.meta();
      const iv = r.beats
        .slice(1)
        .map((b, i) => b - (r.beats[i] ?? 0))
        .sort((x, y) => x - y);
      const med = iv[iv.length >> 1] ?? 1;
      m.beats = r.beats.map(grid.r3);
      m.downs = r.downs.map(grid.r3);
      m.bpm = grid.r2(60 / med);
      m.off = r.downs.length ? (r.downs[0] ?? 0) : (r.beats[0] ?? 0);
      m.auto = "neuronal";
      state.nnBusy = null;
      state.beatMsg = "Mit neuronalem Netz erkannt";
      void data.save();
      changed();
    } catch (e) {
      state.nnBusy = null;
      state.beatMsg =
        message(e) === "abgebrochen"
          ? ""
          : "Erkennung mit neuronalem Netz fehlgeschlagen: " + message(e);
      changed();
    }
  };
  /** Das neuronale Netz id herunterladen (abbrechbar). */
  const download = async (id: string): Promise<void> => {
    if (state.nnBusy) return;
    const ctl = new AbortController();
    state.nnBusy = {
      kind: "dl",
      p: 0,
      stage: "Lade",
      cancel: () => ctl.abort(),
    };
    changed();
    try {
      await nn.download(
        id,
        (p) => {
          if (state.nnBusy) state.nnBusy.p = p;
          progress();
        },
        ctl.signal,
      );
      state.nnHave[id] = true;
      saveSetting({ nnModel: id });
      state.nnBusy = null;
      changed();
      notify("Neuronales Netz geladen");
    } catch (e) {
      state.nnBusy = null;
      changed();
      if ((e as { name?: string } | null)?.name !== "AbortError")
        notify("Download fehlgeschlagen: " + message(e), 4500);
    }
  };
  /** Nach dem Dekodieren: vorhandene Netze erkennen und, wenn noch kein Grid steht, automatisch eines erkennen. */
  const autoDetect = async (
    decoded: DecodedForDetection,
    my: number,
  ): Promise<void> => {
    state.nnHave = {
      final0: await nn.has("final0"),
      small0: await nn.has("small0"),
    };
    changed(); // vorhandene Netze immer erkennen, auch wenn das Grid schon steht
    if (grid.hasGrid()) return; // schon erkannt oder von Hand gesetzt
    const want = settings.get()["nnModel"] as string | undefined; // freiwillig geladenes neuronales Netz, falls vorhanden
    if (want && state.nnHave[want]) await runNn(want, my);
    else await analyse(decoded.mono, decoded.sr, my);
  };
  /** "Klassisch erkennen": das bisherige Grid verwerfen und neu rechnen. */
  const reanalyse = async (resetGrid: () => void): Promise<void> => {
    if (state.nnBusy) return;
    resetGrid();
    try {
      const blob = currentTrack(state).blob;
      if (!blob) throw new Error("keine Datei");
      const d = await decodeTrack(blob);
      await analyse(d.mono, d.sr, state.idx);
    } catch {
      state.beatMsg = "Takt nicht erkannt";
      changed();
    }
  };
  return { analyse, runNn, download, autoDetect, reanalyse };
}
export type BeatDetection = ReturnType<typeof createBeatDetection>;
