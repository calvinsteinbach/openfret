export { isChord, parseChord } from "./chords/parse";
export { lookupChord, suffixLabel } from "./chords/lookup";
export { isChordLine, isTabLine } from "./chordpro/detect";
export { parseSong, songChords } from "./chordpro/parse";
export {
  freqToMidi,
  midiName,
  midiToFreq,
  noteName,
  parseRoot,
  prefersFlat,
} from "./pitch/note";
export { transposeChord } from "./transpose/transpose";
export type {
  ChordDb,
  ChordLookup,
  Instrument,
  NoteNameOptions,
  ParsedChord,
  ParsedRoot,
  ParsedSong,
  SongLine,
  SongMeta,
  TransposeOptions,
} from "../core/types/music";
