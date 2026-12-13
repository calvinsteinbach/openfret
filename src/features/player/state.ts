/**
 * Zustand des Backing-Track-Players. Nur Daten, keine Funktionen: wer ihn ändert, ruft danach die zuständige
 * Schicht auf (Wiedergabe, Bedienung, Ansichten zum Neuzeichnen).
 */
import type { SavedLoop, TrackMeta } from "../../core/types/player";

export interface PlayerTrack {
  readonly id: string;
  readonly name?: string;
  readonly blob?: Blob;
}

/** Soviel vom gespeicherten Song braucht der Player. */
/** Eine Trennung in Spuren: die Quelle und die Dateien der vier getrennten Spuren (für den Mixer). */
export interface StemSet {
  source: string;
  drums: string;
  bass: string;
  other: string;
  vocals: string;
}

export interface PlayerSong {
  readonly id: string;
  readonly stemSets?: readonly StemSet[];
  readonly loops?: readonly SavedLoop[];
  readonly deck?: Readonly<Record<string, TrackMeta>>;
}

export interface NeuralBusy {
  kind: string;
  p: number;
  stage: string;
  cancel: () => void;
}

export interface PlayerState {
  song: PlayerSong;
  tracks: PlayerTrack[];
  /** Gewählte Spur. */
  idx: number;
  /** Loop-Anfang (IN). */
  A: number | null;
  /** Loop-Ende (OUT). */
  B: number | null;
  loopOn: boolean;
  /** Gespielte Runden im Loop. */
  rounds: number;
  /** Tempo, 1 = 100 %. */
  rate: number;
  /** Pause zwischen den Runden in Sekunden. */
  gap: number;
  /** Trainingsmodus: das Tempo steigt. */
  train: boolean;
  /** Wellenform-Daten der gewählten Spur. */
  peaks: unknown;
  /** Sekunden, die der Zoom-Ausschnitt zeigt. */
  zoom: number;
  /** Gespeicherte Loops (alle Spuren). */
  loops: SavedLoop[];
  meta: Record<string, TrackMeta>;
  /** Getrennte Spuren (Mixer). */
  stemSets: StemSet[];
  nnBusy: NeuralBusy | null;
  nnHave: Record<string, boolean>;
  /** Spurtrennung läuft oder das Modell wird geladen. */
  stemBusy: NeuralBusy | null;
  /** Das Stem-Modell liegt auf dem Gerät. */
  stemHave: boolean;
  beatMsg: string;
  /** Player wurde abgebaut, laufende Aufgaben brechen ab. */
  gone: boolean;
}

export function createState(
  song: PlayerSong,
  tracks: PlayerTrack[],
): PlayerState {
  return {
    song,
    tracks,
    idx: 0,
    A: null,
    B: null,
    loopOn: false,
    rounds: 0,
    rate: 1,
    gap: 0,
    train: false,
    peaks: null,
    zoom: 8,
    loops: [...(song.loops ?? [])],
    meta: JSON.parse(JSON.stringify(song.deck ?? {})) as Record<
      string,
      TrackMeta
    >,
    stemSets: song.stemSets ? song.stemSets.map((s) => ({ ...s })) : [],
    nnBusy: null,
    nnHave: {},
    stemBusy: null,
    stemHave: false,
    beatMsg: "",
    gone: false,
  };
}

/** Die gewählte Spur. */
export function currentTrack(state: PlayerState): PlayerTrack {
  const track = state.tracks[state.idx];
  if (!track) throw new RangeError("Keine Spur gewählt");
  return track;
}
