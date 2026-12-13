/** Deck-Daten der gewählten Spur (Grid, Cues, gespeicherte Loops) lesen und mit dem Song speichern. */
import type { SavedLoop, TrackMeta } from "../../core/types/player";
import { currentTrack, type PlayerState } from "./state";

export interface TrackDataDeps {
  state: PlayerState;
  /** Song laden und speichern (Bibliothek) */
  getSong(id: string): Promise<{ [field: string]: unknown } | null>;
  saveSong(song: never): Promise<void>;
  persist(): unknown;
}

export function createTrackData({
  state,
  getSong,
  saveSong,
  persist,
}: TrackDataDeps) {
  /** Deck-Daten der gewählten Spur, bei Bedarf neu angelegt. */
  const meta = (): TrackMeta => {
    const id = currentTrack(state).id;
    return (state.meta[id] ??= {
      bpm: 0,
      off: 0,
      cues: [null, null, null, null],
    });
  };
  /** Gespeicherte Loops der gewählten Spur. */
  const loops = (): SavedLoop[] =>
    state.loops.filter((l) => l.file === currentTrack(state).id);
  /** Loops und Deck-Daten mit dem Song speichern. */
  const save = async (): Promise<void> => {
    const song = await getSong(state.song.id);
    if (!song) return;
    song["loops"] = state.loops;
    song["deck"] = state.meta;
    await saveSong(song as never);
    persist();
  };
  return { meta, loops, save };
}
export type TrackData = ReturnType<typeof createTrackData>;
