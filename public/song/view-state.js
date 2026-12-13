// Song-Ansicht: der Zustand der Anzeige und seine Änderungen (rein, ohne Browser).
// Der Auto-Scroll hat seinen eigenen Zustand (auto-scroll.js).

export const LIMITS = { transpose: 11, capo: 11, speed: [1, 10], font: [11, 30] };
const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v));

/**
 * @typedef {{ transpose: number, capo: number, font: number, speed: number, inst: string, instrument: string | undefined, chords: boolean }} ViewState
 *   inst: angezeigtes Instrument; instrument: nur die ausdrücklich gewählte Wahl (wird im Song gespeichert, sonst bleibt es leer)
 */

/**
 * @param {{ transpose?: number, capo?: number | null, speed?: number, instrument?: string }} song  gespeicherte Vorgaben des Songs
 * @param {{ fontSize: number, instrument: string }} settings  Einstellungen der App
 * @param {number} fileCapo  Capo aus der Datei, gilt, wenn der Song noch keins gespeichert hat
 * @returns {ViewState}
 */
export function createViewState(song, settings, fileCapo) {
  return { transpose: song.transpose || 0, capo: song.capo ?? fileCapo ?? 0, font: settings.fontSize, speed: song.speed || 3, inst: song.instrument || settings.instrument, instrument: song.instrument, chords: true };
}

/**
 * Eine Bedienung der Werkzeugleiste oder des Menüs.
 * @param {ViewState} st
 * @param {string} action t-/t+ Tonhöhe (springt am Ende auf 0), c-/c+ Capo, s-/s+ Scroll-Tempo, f-/f+ Schrift, ig/iu Instrument, hc Akkorde zeigen
 * @returns {{ st: ViewState, fontChanged: boolean }} fontChanged: die Schriftgröße gehört in die Einstellungen der App
 */
export function applyAction(st, action) {
  const max = LIMITS.transpose, next = patch => ({ st: { ...st, ...patch }, fontChanged: 'font' in patch });
  switch (action) {
    case 't-': return next({ transpose: st.transpose <= -max ? 0 : st.transpose - 1 });
    case 't+': return next({ transpose: st.transpose >= max ? 0 : st.transpose + 1 });
    case 'c-': return next({ capo: Math.max(0, st.capo - 1) });
    case 'c+': return next({ capo: Math.min(LIMITS.capo, st.capo + 1) });
    case 's-': return next({ speed: clamp(st.speed - 1, LIMITS.speed) });
    case 's+': return next({ speed: clamp(st.speed + 1, LIMITS.speed) });
    case 'f-': return next({ font: clamp(st.font - 1, LIMITS.font) });
    case 'f+': return next({ font: clamp(st.font + 1, LIMITS.font) });
    case 'ig': return next({ inst: 'guitar', instrument: 'guitar' });
    case 'iu': return next({ inst: 'ukulele', instrument: 'ukulele' });
    case 'hc': return next({ chords: !st.chords });
    default: throw new RangeError('Unbekannte Bedienung: ' + action);
  }
}

/** Die Werte, die mit dem Song gespeichert werden */
export const prefsOf = st => ({ transpose: st.transpose, capo: st.capo, speed: st.speed, instrument: st.instrument });
