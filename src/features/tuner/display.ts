/** Rechenhilfen der Stimmgerät-Anzeige: Haltezone, Zielnote, Abweichung. */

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
