import { isChord } from "../chords/parse";

const TAB_LINE =
  /^\s*[A-Ga-g][#b]?\s*[|:]?[-0-9|hpbr/\\~xX.()<>^*= ]{6,}\|?\s*$/;
const CHORD_LINE_FILLER = /^(\||x\d+|\(?x?\d+\)?|-+|\/+|%|\.+|:\|?|\|:)$/i;

/** Zeile aus einer Text-Tabulatur wie `e|---0---3---|`. */
export const isTabLine = (line: string): boolean =>
  TAB_LINE.test(line) && (line.match(/-/g) ?? []).length >= 4;

/** Ob eine Zeile nur aus Akkorden und Taktzeichen besteht. */
export function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  let chords = 0;
  for (const token of tokens) {
    const word = token.replace(/^[(\[]|[)\],]$/g, "");
    if (isChord(word)) chords++;
    else if (!CHORD_LINE_FILLER.test(word)) return false;
  }
  return chords > 0;
}
