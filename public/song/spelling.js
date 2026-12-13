// Song-Ansicht: wie Akkorde geschrieben werden (rein): Kreuz oder b, deutsches H, Verschiebung durch Transponieren und Capo.
import * as M from '../music.js';

/** Grundton der Tonart (0 bis 11, Moll auf die parallele Dur-Tonart gerechnet), um zwischen Kreuzen und Bs zu wählen */
export function songKeyRoot(meta, chords) {
  const k = meta.key && M.parseChord(meta.key);
  if (k) return /m(?!aj)/.test(k.qual) ? k.root + 3 : k.root;
  const c = chords[0] && M.parseChord(chords[0]);
  return c ? (/^m(?!aj)/.test(c.qual) ? c.root + 3 : c.root) : 0;
}

/** Schreibt der Song das deutsche H (zum Beispiel "H7" oder "Hm")? */
export const usesGermanH = text => /(^|[\s\[(])H(m|7|maj|sus|dim|\]|\s|$)/m.test(text || '');

/**
 * @param {{ keyRoot: number, german: boolean, germanIn: boolean }} p  german: Anzeige mit H statt B; germanIn: der Song schreibt selbst H
 * Alle Funktionen bekommen den Anzeige-Zustand mit (transpose und capo).
 */
export function createSpelling({ keyRoot, german, germanIn }) {
  const options = semis => ({ flat: M.prefersFlat(keyRoot + semis), german, germanIn });
  const clean = tok => tok.replace(/\*$/, '');
  return {
    /** Akkord, wie er angezeigt wird: um Transponieren und Capo verschoben */
    show: (tok, st) => M.transposeChord(clean(tok), st.transpose - st.capo, options(st.transpose - st.capo)),
    /** Akkord für die Suche in der Griff-Datenbank: ohne Rücksicht auf Schreibweise */
    lookupToken: (tok, st) => M.transposeChord(clean(tok), st.transpose - st.capo, { flat: false, german: false, germanIn }),
    /** Die Tonart, nur transponiert (das Capo ändert nicht, was man hört) */
    keyName: (tok, st) => M.transposeChord(tok, st.transpose, options(st.transpose)),
  };
}
