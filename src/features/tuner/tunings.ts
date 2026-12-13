/** Stimmungen des Stimmgeräts: Name und leere Saiten (tief nach hoch, bei der Ukulele in Spielreihenfolge). */
export type TuningId = keyof typeof TUNINGS;
export const TUNINGS = {
  "guitar-standard": ["Gitarre Standard", ["E2", "A2", "D3", "G3", "B3", "E4"]],
  "guitar-dropd": ["Gitarre Drop D", ["D2", "A2", "D3", "G3", "B3", "E4"]],
  "guitar-half": [
    "Gitarre Halbton tiefer",
    ["D#2", "G#2", "C#3", "F#3", "A#3", "D#4"],
  ],
  "guitar-whole": [
    "Gitarre Ganzton tiefer",
    ["D2", "G2", "C3", "F3", "A3", "D4"],
  ],
  "guitar-dadgad": ["Gitarre DADGAD", ["D2", "A2", "D3", "G3", "A3", "D4"]],
  "guitar-openg": ["Gitarre Open G", ["D2", "G2", "D3", "G3", "B3", "D4"]],
  "guitar-opend": ["Gitarre Open D", ["D2", "A2", "D3", "F#3", "A3", "D4"]],
  "guitar-dropc": ["Gitarre Drop C", ["C2", "G2", "C3", "F3", "A3", "D4"]],
  "ukulele-standard": ["Ukulele Standard (GCEA)", ["G4", "C4", "E4", "A4"]],
  "ukulele-lowg": ["Ukulele Low G", ["G3", "C4", "E4", "A4"]],
  "ukulele-d": ["Ukulele D-Stimmung (ADF#H)", ["A4", "D4", "F#4", "B4"]],
  "ukulele-baritone": ["Bariton-Ukulele (DGHE)", ["D3", "G3", "B3", "E4"]],
  "bass-standard": ["Bass Standard", ["E1", "A1", "D2", "G2"]],
  chromatic: ["Chromatisch (alle Töne)", []],
} as const satisfies Record<string, readonly [string, readonly string[]]>;

const SEMITONE: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

/** "F#3" → MIDI-Ton (C4 = 60). Wirft bei ungültiger Schreibweise. */
export function nameToMidi(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new RangeError("Ungültiger Notenname: " + name);
  const base = SEMITONE[m[1] ?? ""] ?? 0;
  return (
    12 * (Number(m[3]) + 1) + base + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0)
  );
}

/** Saiten einer Stimmung als MIDI-Töne. Unbekannte Kennungen fallen auf die Gitarren-Standardstimmung zurück. */
export function tuningMidis(id: string): number[] {
  const t =
    (TUNINGS as Record<string, readonly [string, readonly string[]]>)[id] ??
    TUNINGS["guitar-standard"];
  return t[1].map(nameToMidi);
}

/** Alle Stimmungen in fester Reihenfolge, nach Instrument gruppiert (so liegen sie auf dem Stimmungs-Regler). */
export const TUNING_IDS = Object.keys(TUNINGS) as TuningId[];
/** Instrument einer Stimmung: der Teil der Kennung vor dem ersten Bindestrich (guitar, ukulele, bass, chromatic). */
const instrumentOf = (id: string): string => id.split("-")[0] ?? id;
const known = (id: string): TuningId =>
  (TUNING_IDS as string[]).includes(id) ? (id as TuningId) : "guitar-standard";

/** Nächste (dir = 1) oder vorige (dir = -1) Stimmung, ringsum; so erreicht der Regler per Tippen alle Stimmungen. */
export function stepTuning(id: string, dir: 1 | -1 = 1): TuningId {
  const i = TUNING_IDS.indexOf(known(id));
  const n = TUNING_IDS.length;
  return TUNING_IDS[(i + dir + n) % n]!;
}

/** Erste Stimmung des nächsten (dir = 1) oder vorigen (dir = -1) Instruments, ringsum. */
export function stepInstrument(id: string, dir: 1 | -1 = 1): TuningId {
  const groups = [...new Set(TUNING_IDS.map(instrumentOf))];
  const g = groups.indexOf(instrumentOf(known(id)));
  const next = groups[(g + dir + groups.length) % groups.length]!;
  return TUNING_IDS.find((t) => instrumentOf(t) === next)!;
}
