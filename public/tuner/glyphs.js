// Stimmgerät: Buchstaben und Zeichen als Punktschrift ("1" = leuchtender Punkt, Zeilen durch Leerzeichen getrennt).
/** 5 mal 7 Punkte, für die Notenbuchstaben der Chromatic-Anzeige */
export const LETTERS = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110', C: '01110 10001 10000 10000 10000 10001 01110', D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000', G: '01110 10001 10000 10111 10001 10001 01110', H: '10001 10001 10001 11111 10001 10001 10001',
};
/** Kreuz und b, 5 mal 5 Punkte */
export const ACCIDENTALS = { '#': '01010 11111 01010 11111 01010', b: '10000 10000 11100 10010 11100' };

/** Die Punkte (Spalte, Zeile) eines Zeichens, ab der Position (c0, r0) */
export function glyphDots(glyph, c0, r0) {
  const out = [];
  glyph.split(' ').forEach((row, r) => [...row].forEach((v, k) => { if (v === '1') out.push([c0 + k, r0 + r]); }));
  return out;
}
