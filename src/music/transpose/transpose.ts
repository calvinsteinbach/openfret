import type { TransposeOptions } from "../../core/types/music";
import { parseChord } from "../chords/parse";
import { noteName } from "../pitch/note";

/** Akkord als Text, um `semitones` Halbtöne verschoben. Unbekannte Wörter bleiben unverändert. */
export function transposeChord(
  token: string,
  semitones: number,
  options: TransposeOptions = {},
): string {
  const chord = parseChord(token, options.germanIn ?? false);
  if (!chord) return token;
  const names = {
    flat: options.flat ?? chord.flat,
    german: options.german ?? false,
  };
  let out = noteName(chord.root + semitones, names) + chord.qual;
  if (chord.bass !== null) out += "/" + noteName(chord.bass + semitones, names);
  return out;
}
