/** Punktmatrix-Anzeige des Stimmgeräts: Zeichensätze und Maße (reine Daten und Rechenhilfen). */

/** Buchstaben als 5 mal 7 Punkte, Zeilen durch Leerzeichen getrennt. */
export const GLYPH: Readonly<Record<string, string>> = {
  A: "01110 10001 10001 11111 10001 10001 10001",
  B: "11110 10001 10001 11110 10001 10001 11110",
  C: "01110 10001 10000 10000 10000 10001 01110",
  D: "11110 10001 10001 10001 10001 10001 11110",
  E: "11111 10000 10000 11110 10000 10000 11111",
  F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01110 10001 10000 10111 10001 10001 01110",
  H: "10001 10001 10001 11111 10001 10001 10001",
};
/** Kreuz und b, 5 mal 5 Punkte */
export const ACCIDENTAL: Readonly<Record<string, string>> = {
  "#": "01010 11111 01010 11111 01010",
  b: "10000 10000 11100 10010 11100",
};

/** Polyphon: Zeilen der Matrix, Mittelzeile und Cent je Zeile */
export const ROWS = 15;
export const MID = 7;
export const STEP = 6.5;

/** Chromatisch: Spalten, Zeilen, Mittelspalte, Mittelzeile, Cent pro Spalte */
export const SC = 31;
export const SR = 11;
export const CC = 9;
export const SMID = 5;
export const SSTEP = 6.25;

/** Eine Zeile Punktschrift als Liste der leuchtenden Spalten. */
export const litColumns = (row: string): number[] =>
  [...row].flatMap((v, k) => (v === "1" ? [k] : []));

/** Zeile der Polyphon-Anzeige für eine Abweichung (Cent): Mitte = gestimmt, darüber zu hoch. */
export function polyRow(cents: number, ok: boolean): number {
  let row = Math.max(0, Math.min(ROWS - 1, MID - Math.round(cents / STEP)));
  if (ok) row = MID;
  else if (row === MID) row = MID - Math.sign(cents || 1);
  return row;
}

/** Haltezone: einmal grün, bleibt grün bis 5,5 Cent; neu erst unter 3,2 Cent. */
export const isInTune = (cents: number, wasInTune: boolean): boolean =>
  Math.abs(cents) < (wasInTune ? 5.5 : 3.2);

/** Die Zielnote zu einem gespielten Ton: gewählte Saite, sonst die nächste Saite, weit weg der nächste Halbton. */
export function pickGoal(
  midi: number,
  notes: readonly number[],
  target: number | null,
): number {
  let goal = target;
  if (goal == null)
    goal = notes.length
      ? notes.reduce((a, b) =>
          Math.abs(b - midi) < Math.abs(a - midi) ? b : a,
        )
      : Math.round(midi);
  if (Math.abs(goal - midi) > 1.5) goal = Math.round(midi); // weit weg: nächster Halbton
  return goal;
}

/** Abweichung in Cent, auf ±50 begrenzt. */
export const centsFrom = (midi: number, goal: number): number =>
  Math.max(-50, Math.min(50, (midi - goal) * 100));
