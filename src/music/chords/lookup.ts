import type { ChordDb, ChordLookup, Instrument } from "../../core/types/music";
import { SHARP_NAMES } from "../pitch/note";
import { parseChord } from "./parse";

/** Qualität im Songtext → Suffix in chords-db. */
const SUFFIX_OF_QUALITY: Readonly<Record<string, string>> = {
  "": "major",
  maj: "major",
  M: "major",
  m: "minor",
  min: "minor",
  "-": "minor",
  "7": "7",
  maj7: "maj7",
  M7: "maj7",
  Δ: "maj7",
  Δ7: "maj7",
  j7: "maj7",
  m7: "m7",
  min7: "m7",
  "-7": "m7",
  dim: "dim",
  "°": "dim",
  dim7: "dim7",
  "°7": "dim7",
  aug: "aug",
  "+": "aug",
  "+7": "aug7",
  aug7: "aug7",
  "7#5": "aug7",
  sus: "sus4",
  sus4: "sus4",
  sus2: "sus2",
  "7sus4": "7sus4",
  "7sus": "7sus4",
  add9: "add9",
  add2: "add9",
  "2": "sus2",
  "4": "sus4",
  madd9: "madd9",
  "6": "6",
  m6: "m6",
  "69": "69",
  "6/9": "69",
  m69: "m69",
  "9": "9",
  m9: "m9",
  maj9: "maj9",
  "11": "11",
  m11: "m11",
  "13": "13",
  maj13: "maj13",
  m7b5: "m7b5",
  ø: "m7b5",
  ø7: "m7b5",
  "7b5": "7b5",
  "7b9": "7b9",
  "7#9": "7#9",
  mmaj7: "mmaj7",
  mM7: "mmaj7",
  "m(maj7)": "mmaj7",
  "5": "major",
};
const SUFFIX_LABEL: Readonly<Record<string, string>> = {
  major: "",
  minor: "m",
};

/** Anzeigetext für einen chords-db-Suffix: Dur und Moll sind kurz. */
export function suffixLabel(suffix: string): string {
  return Object.hasOwn(SUFFIX_LABEL, suffix)
    ? (SUFFIX_LABEL[suffix] ?? suffix)
    : suffix;
}

export function lookupChord(
  db: ChordDb,
  instrument: Instrument,
  token: string,
  german = false,
): ChordLookup | null {
  const chord = parseChord(token, german);
  if (!chord) return null;
  const data = db[instrument];
  const suffix = Object.hasOwn(SUFFIX_OF_QUALITY, chord.qual)
    ? (SUFFIX_OF_QUALITY[chord.qual] ?? null)
    : data.suffixes.includes(chord.qual)
      ? chord.qual
      : null;
  if (suffix === null) return null;
  if (chord.bass !== null && instrument === "guitar") {
    const bassName = (SHARP_NAMES[chord.bass] ?? "").replace("A#", "Bb");
    const slashKey = `${chord.root}|${suffix === "minor" ? "m" : ""}/${bassName}`;
    const slash = data.chords[slashKey];
    if ((suffix === "major" || suffix === "minor") && slash)
      return { key: slashKey, positions: slash };
  }
  const key = `${chord.root}|${suffix}`;
  const positions = data.chords[key];
  return positions ? { key, positions } : null;
}
