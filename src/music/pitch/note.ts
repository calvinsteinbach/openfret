import type {
  NoteNameOptions,
  ParsedRoot,
  PitchClass,
} from "../../core/types/music";

export const SHARP_NAMES: readonly string[] = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];
const FLAT_NAMES: readonly string[] = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
];
const LETTER: Readonly<Record<string, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
  H: 11,
};
/** Tonarten, deren Akkorde meist mit b geschrieben werden: F, Bb, Eb, Ab, Db. */
const FLAT_KEYS: ReadonlySet<number> = new Set([5, 10, 3, 8, 1]);

const mod12 = (n: number): number => ((n % 12) + 12) % 12;

/** Liest den Grundton am Textanfang. Deutsch: H ist B-natur, B ist Bb. */
export function parseRoot(text: string, german = false): ParsedRoot | null {
  const m = /^([A-H])(#|b)?/.exec(text);
  const letter = m?.[1];
  if (!m || letter === undefined) return null;
  const accidental = m[2] ?? "";
  let pc = LETTER[letter] ?? 0;
  let flat = accidental === "b";
  if (letter === "B" && german) {
    pc = 10;
    flat = true;
  } else if (accidental === "#") pc += 1;
  else if (accidental === "b") pc -= 1;
  return { pc: mod12(pc), len: m[0].length, flat };
}

export function noteName(
  pc: PitchClass,
  { flat = false, german = false }: NoteNameOptions = {},
): string {
  let name = (flat ? FLAT_NAMES : SHARP_NAMES)[mod12(pc)] ?? "C";
  if (german) {
    if (name === "B") name = "H";
    else if (name === "Bb" || name === "A#") name = "B";
  }
  return name;
}

/** Ob zu dieser Tonart eher b-Vorzeichen passen. */
export function prefersFlat(rootPc: PitchClass): boolean {
  return FLAT_KEYS.has(mod12(rootPc));
}

export const midiToFreq = (midi: number): number =>
  440 * Math.pow(2, (midi - 69) / 12);

export const freqToMidi = (hz: number): number => 69 + 12 * Math.log2(hz / 440);

export function midiName(midi: number, options?: NoteNameOptions): string {
  const rounded = Math.round(midi);
  return noteName(rounded, options) + (Math.floor(rounded / 12) - 1);
}
