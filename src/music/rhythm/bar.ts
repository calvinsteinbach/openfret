/** Zählzeiten ab der Eins. Negative Werte erlauben einen Auftakt. */
export function isDownbeat(index: number, beatsPerBar: number): boolean {
  if (
    !Number.isSafeInteger(index) ||
    !Number.isSafeInteger(beatsPerBar) ||
    beatsPerBar < 1
  )
    throw new RangeError("Ungültige Zählzeit oder Taktlänge");
  return index % beatsPerBar === 0;
}
