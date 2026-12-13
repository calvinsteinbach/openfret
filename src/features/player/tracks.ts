/** Eine Spur aus dem Song entfernen: Datei, Eintrag im Song, Deck-Daten, gespeicherte Loops und Trennungen (Mixer). */
import { currentTrack, type PlayerState } from "./state";

export interface TrackRemovalDeps {
  state: PlayerState;
  files: { del(id: string): Promise<void> };
  getSong(id: string): Promise<{ [field: string]: unknown } | null>;
  saveSong(song: never): Promise<void>;
  persist(): unknown;
  /** Die nun gewählte Spur laden (Wiedergabe, Wellenform, Erkennung) */
  loadTrack(): void;
  /** Spurwahl neu zeichnen */
  tracksChanged(): void;
}

export function createTrackRemoval({
  state,
  files,
  getSong,
  saveSong,
  persist,
  loadTrack,
  tracksChanged,
}: TrackRemovalDeps) {
  /** Gibt es mehr als eine Spur? Die letzte bleibt immer. */
  const canRemove = (): boolean => state.tracks.length > 1;

  /** Die gewählte Spur entfernen. Liefert false, wenn es die einzige Spur ist. */
  const removeCurrent = async (): Promise<boolean> => {
    if (!canRemove()) return false;
    const id = currentTrack(state).id;
    const song = await getSong(state.song.id);
    if (song) {
      song["tracks"] = ((song["tracks"] as string[] | undefined) ?? []).filter(
        (t) => t !== id,
      );
      const deck = {
        ...((song["deck"] as Record<string, unknown> | undefined) ?? {}),
      };
      Reflect.deleteProperty(deck, id);
      song["deck"] = deck;
      song["loops"] = (
        (song["loops"] as { file: string }[] | undefined) ?? []
      ).filter((l) => l.file !== id);
      const sets =
        (song["stemSets"] as Record<string, string>[] | undefined) ?? [];
      song["stemSets"] = sets.filter((s) => !Object.values(s).includes(id));
      await saveSong(song as never);
    }
    await files.del(id);
    persist();
    Reflect.deleteProperty(state.meta, id);
    state.loops = state.loops.filter((l) => l.file !== id);
    state.stemSets = state.stemSets.filter(
      (s) => !Object.values(s).includes(id),
    );
    state.tracks.splice(state.idx, 1);
    state.idx = Math.min(state.idx, state.tracks.length - 1);
    tracksChanged();
    loadTrack();
    return true;
  };
  return { canRemove, removeCurrent };
}
export type TrackRemoval = ReturnType<typeof createTrackRemoval>;
