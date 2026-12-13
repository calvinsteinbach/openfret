/**
 * Spurtrennung im Player: Modell laden (nur nach Tastendruck), Spuren trennen, die Ergebnisse als neue Spuren
 * des Songs ablegen. Die Spuren erscheinen danach in der Spurwahl und lassen sich wie jede andere Spur abspielen,
 * mit eigenem Grid, Cues und Loops.
 */
import {
  currentTrack,
  type PlayerState,
  type PlayerTrack,
  type StemSet,
} from "./state";

/** Eine getrennte Spur, wie die KI-Schicht sie liefert (zwei Kanäle). */
export type StereoStem = [Float32Array, Float32Array];

export interface StemControlDeps {
  state: PlayerState;
  /** Meldung an die Person */
  notify(message: string, ms?: number): void;
  /** Deck neu zeichnen / nur Fortschritt */
  changed(): void;
  /** Die Liste der Spuren hat sich geändert (Spurwahl neu zeichnen) */
  tracksChanged(): void;
  progress(): void;
  /** Spuren trennen. cancel bricht ab. */
  separate(
    blob: Blob,
    onProgress: (p: number, stage: string) => void,
  ): { promise: Promise<Record<string, StereoStem>>; cancel(): void };
  model: {
    has(): Promise<boolean>;
    download(
      onProgress: (p: number) => void,
      signal?: AbortSignal,
    ): Promise<void>;
  };
  /** Stereokanäle als WAV-Datei */
  encode(channels: readonly Float32Array[]): Blob;
  names: Readonly<Record<string, string>>;
  /** Anzeigenamen der Mischung ohne Gesang */
  backingName: string;
  files: {
    put(file: {
      id: string;
      name: string;
      type: string;
      size: number;
      blob: Blob;
    }): Promise<unknown>;
  };
  uid(): string;
  getSong(id: string): Promise<{ [field: string]: unknown } | null>;
  saveSong(song: never): Promise<void>;
  persist(): unknown;
  /** Längste Spur in Sekunden, die getrennt wird (Speicher). */
  maxSeconds: number;
  /** Dauer der gewählten Spur in Sekunden */
  duration(): number;
}

const baseName = (name: string): string => name.replace(/\.[^.]+$/, "");
const message = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

/** Der Eintrag für den Mixer, wenn alle vier Spuren vorliegen. */
function stemSetOf(
  source: string,
  ids: Record<string, string>,
): StemSet | null {
  const { drums, bass, other, vocals } = ids;
  return drums && bass && other && vocals
    ? { source, drums, bass, other, vocals }
    : null;
}

export function createStemControl(deps: StemControlDeps) {
  const { state } = deps;

  /** Das Modell erkennen, wenn die Ansicht geöffnet wird. */
  const refresh = async (): Promise<void> => {
    state.stemHave = await deps.model.has();
    deps.changed();
  };

  const download = async (): Promise<void> => {
    if (state.stemBusy) return;
    const ctl = new AbortController();
    state.stemBusy = {
      kind: "dl",
      p: 0,
      stage: "Lade",
      cancel: () => ctl.abort(),
    };
    deps.changed();
    try {
      await deps.model.download((p) => {
        if (state.stemBusy) state.stemBusy.p = p;
        deps.progress();
      }, ctl.signal);
      state.stemHave = true;
      state.stemBusy = null;
      deps.changed();
      deps.notify("Spurtrennung geladen");
    } catch (e) {
      state.stemBusy = null;
      deps.changed();
      if ((e as { name?: string } | null)?.name !== "AbortError")
        deps.notify("Download fehlgeschlagen: " + message(e), 4500);
    }
  };

  /** Schreibt eine Spur als Datei und hängt sie an den Song. */
  const store = async (
    title: string,
    channels: readonly Float32Array[],
  ): Promise<PlayerTrack> => {
    const blob = deps.encode(channels);
    const id = deps.uid();
    const name = `${title}.wav`;
    await deps.files.put({
      id,
      name,
      type: "audio/wav",
      size: blob.size,
      blob,
    });
    return { id, name, blob };
  };

  const run = async (): Promise<void> => {
    if (state.stemBusy) return;
    const source = currentTrack(state);
    if (!source.blob) return;
    if (deps.duration() > deps.maxSeconds) {
      deps.notify(
        `Die Spur ist zu lang für die Trennung auf dem Gerät (höchstens ${Math.round(deps.maxSeconds / 60)} Minuten).`,
        5000,
      );
      return;
    }
    const idx = state.idx;
    const job = deps.separate(source.blob, (p, stage) => {
      if (state.stemBusy) {
        state.stemBusy.p = p;
        state.stemBusy.stage = stage;
        deps.progress();
      }
    });
    state.stemBusy = {
      kind: "run",
      p: 0,
      stage: "Starte",
      cancel: () => job.cancel(),
    };
    deps.changed();
    try {
      const stems = await job.promise;
      if (state.gone) return;
      const title = baseName(source.name ?? "Spur");
      const made: PlayerTrack[] = [];
      const ids: Record<string, string> = {};
      for (const [key, label] of Object.entries(deps.names)) {
        const s = stems[key];
        if (!s) continue;
        const tr = await store(`${title} · ${label}`, s);
        made.push(tr);
        ids[key] = tr.id;
      }
      // Begleitung ohne Gesang: alles außer dem Gesang addiert
      const rest = Object.entries(stems).filter(([k]) => k !== "vocals");
      const first = rest[0]?.[1];
      if (first) {
        const mix: StereoStem = [
          new Float32Array(first[0].length),
          new Float32Array(first[1].length),
        ];
        for (const [, s] of rest)
          for (let c = 0; c < 2; c++) {
            const dst = mix[c];
            const src = s[c];
            if (dst && src)
              for (let i = 0; i < dst.length; i++)
                dst[i] = (dst[i] ?? 0) + (src[i] ?? 0);
          }
        made.push(await store(`${title} · ${deps.backingName}`, mix));
      }
      const song = await deps.getSong(state.song.id);
      if (song) {
        const have = (song["tracks"] as string[] | undefined) ?? [];
        song["tracks"] = [...have, ...made.map((t) => t.id)];
        const set = stemSetOf(source.id, ids);
        if (set)
          song["stemSets"] = [
            ...((song["stemSets"] as StemSet[] | undefined) ?? []),
            set,
          ];
        await deps.saveSong(song as never);
      }
      deps.persist();
      state.tracks.push(...made);
      const set = stemSetOf(source.id, ids);
      if (set) state.stemSets.push(set);
      state.stemBusy = null;
      state.idx = Math.min(idx, state.tracks.length - 1);
      deps.tracksChanged();
      deps.changed();
      deps.notify(`${made.length} neue Spuren in der Spurwahl`, 4000);
    } catch (e) {
      state.stemBusy = null;
      deps.changed();
      if (message(e) !== "abgebrochen")
        deps.notify("Trennung fehlgeschlagen: " + message(e), 6000);
    }
  };

  return { refresh, download, run };
}
export type StemControl = ReturnType<typeof createStemControl>;
