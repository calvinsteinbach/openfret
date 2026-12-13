/** Gemeinsame Verträge für Musiktheorie, Songtexte und Akkorddaten. */

/** Tonhöhenklasse 0 (C) bis 11 (H/B). */
export type PitchClass = number;

export interface NoteNameOptions {
  /** b statt # schreiben. */
  readonly flat?: boolean;
  /** Deutsche Namen: H statt B, B statt Bb. */
  readonly german?: boolean;
}

export interface ParsedRoot {
  readonly pc: PitchClass;
  /** Länge des gelesenen Textes (Buchstabe und Vorzeichen). */
  readonly len: number;
  readonly flat: boolean;
}

export interface ParsedChord {
  readonly root: PitchClass;
  readonly flat: boolean;
  /** Rest nach dem Grundton ohne Bass, zum Beispiel "m7". */
  readonly qual: string;
  readonly bass: PitchClass | null;
  /** false, wenn die Qualität unbekannte Zeichen enthält. */
  readonly ok: boolean;
}

export interface TransposeOptions {
  /** Schreibweise der Eingabe ist deutsch (H, B). */
  readonly germanIn?: boolean;
  readonly flat?: boolean;
  readonly german?: boolean;
}

export type Instrument = "guitar" | "ukulele";

/** Ein Griff in der Akkorddatenbank (Format von public/chords.json). */
export type ChordPosition = unknown;

export interface InstrumentChords {
  readonly suffixes: readonly string[];
  readonly chords: Readonly<Record<string, readonly ChordPosition[]>>;
}

export type ChordDb = Readonly<Record<Instrument, InstrumentChords>>;

export interface ChordLookup {
  readonly key: string;
  readonly positions: readonly ChordPosition[];
}

export interface SongMeta {
  title?: string;
  artist?: string;
  key?: string;
  capo?: number;
  tempo?: number;
  time?: string;
  instrument?: string;
}

export interface InlineSegment {
  readonly chord: string | null;
  readonly text: string;
}

export type SongLine =
  | { readonly type: "pair"; readonly chords: string; readonly text: string }
  | { readonly type: "chords"; readonly chords: string }
  | { readonly type: "inline"; readonly segs: readonly InlineSegment[] }
  | { readonly type: "tab"; readonly text: string }
  | { readonly type: "text"; readonly text: string }
  | {
      readonly type: "section";
      readonly text: string;
      readonly chorus?: true;
      readonly ref?: true;
    }
  | { readonly type: "comment"; readonly text: string }
  | { readonly type: "empty" }
  | { readonly type: "end" };

export interface ParsedSong {
  readonly meta: SongMeta;
  readonly lines: readonly SongLine[];
  readonly chordpro: boolean;
}
