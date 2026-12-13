/** Deck-Daten einer Spur. Sie werden mit dem Song gespeichert und müssen mit alten Sicherungen kompatibel bleiben. */
export interface TrackMeta {
  /** Tempo des festen Grids, 0 = kein Grid. */
  bpm: number;
  /** Schläge pro Takt (Viertel), fehlt = 4. */
  bpb?: number | undefined;
  /** Zeit der "Eins" beim festen Grid, Sekunden. */
  off: number;
  /** Vier Cue-Marken in Sekunden. */
  cues: (number | null)[];
  /** Dynamisches Grid: alle Beat-Zeiten. */
  beats?: number[] | undefined;
  /** Dynamisches Grid: Zeiten der Taktanfänge. */
  downs?: number[] | undefined;
  /** Woher das Grid stammt: false, true oder ein Text wie "klassisch", "neuronal". */
  auto?: string | boolean | undefined;
}

/** Ein gespeicherter Loop. */
export interface SavedLoop {
  id: string;
  name: string;
  /** IN, Sekunden. */
  a: number | null;
  /** OUT, Sekunden. */
  b: number | null;
  /** ID der Spur. */
  file: string;
}
