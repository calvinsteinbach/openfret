// Stimmgerät: die Stimmungen und die Rechnung von Notennamen zu Tönen (rein, ohne Browser).

/** Schlüssel → [Anzeigename, Saiten von tief nach hoch]. Eine leere Liste bedeutet: alle Töne. */
export const TUNINGS = {
  'guitar-standard': ['Gitarre Standard', ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']],
  'guitar-dropd': ['Gitarre Drop D', ['D2', 'A2', 'D3', 'G3', 'B3', 'E4']],
  'guitar-half': ['Gitarre Halbton tiefer', ['D#2', 'G#2', 'C#3', 'F#3', 'A#3', 'D#4']],
  'guitar-whole': ['Gitarre Ganzton tiefer', ['D2', 'G2', 'C3', 'F3', 'A3', 'D4']],
  'guitar-dadgad': ['Gitarre DADGAD', ['D2', 'A2', 'D3', 'G3', 'A3', 'D4']],
  'guitar-openg': ['Gitarre Open G', ['D2', 'G2', 'D3', 'G3', 'B3', 'D4']],
  'guitar-opend': ['Gitarre Open D', ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4']],
  'guitar-dropc': ['Gitarre Drop C', ['C2', 'G2', 'C3', 'F3', 'A3', 'D4']],
  'ukulele-standard': ['Ukulele Standard (GCEA)', ['G4', 'C4', 'E4', 'A4']],
  'ukulele-lowg': ['Ukulele Low G', ['G3', 'C4', 'E4', 'A4']],
  'ukulele-d': ['Ukulele D-Stimmung (ADF#H)', ['A4', 'D4', 'F#4', 'B4']],
  'ukulele-baritone': ['Bariton-Ukulele (DGHE)', ['D3', 'G3', 'B3', 'E4']],
  'bass-standard': ['Bass Standard', ['E1', 'A1', 'D2', 'G2']],
  chromatic: ['Chromatisch (alle Töne)', []],
};
export const DEFAULT_TUNING = 'guitar-standard';

const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** MIDI-Nummer eines Tons wie "F#3" (A4 = 69) */
export function nameToMidi(name) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new RangeError('Ungültiger Ton: ' + name);
  return 12 * (+m[3] + 1) + SEMITONE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
/** Der gespeicherte Schlüssel, oder die Standardstimmung, wenn er unbekannt ist */
export const knownTuning = key => (key in TUNINGS ? key : DEFAULT_TUNING);
export const tuningNotes = key => TUNINGS[key][1];
/** Sollfrequenzen der Saiten in Hz bei dem gegebenen Kammerton A4 */
export const stringFrequencies = (notes, a4) => notes.map(n => a4 * Math.pow(2, (nameToMidi(n) - 69) / 12));
/** Verschiebung in Halbtönen, die einen Kammerton A4 auf 440 Hz zurückrechnet */
export const a4Offset = a4 => 12 * Math.log2(440 / a4);
