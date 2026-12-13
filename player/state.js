// Zustand des Backing-Track-Players. Nur Daten, keine Funktionen: wer ihn ändert, ruft danach die zuständige Schicht auf
// (engine für Wiedergabe, loops und grid-actions für Bedienung, die Ansichten zum Neuzeichnen).

/**
 * @typedef {Object} TrackMeta  Deck-Daten einer Spur (werden mit dem Song gespeichert)
 * @property {number} bpm            Tempo des festen Grids, 0 = kein Grid
 * @property {number} off            Zeit der "Eins" beim festen Grid
 * @property {(number|null)[]} cues  vier Cue-Marken
 * @property {number[]} [beats]      dynamisches Grid: alle Beat-Zeiten
 * @property {number[]} [downs]      dynamisches Grid: Zeiten der Taktanfänge
 * @property {(string|boolean)} [auto]  woher das Grid stammt ("klassisch", "neuronal", ...)
 *
 * @typedef {Object} SavedLoop
 * @property {string} id
 * @property {string} name
 * @property {number} a   IN
 * @property {number} b   OUT
 * @property {string} file  ID der Spur
 *
 * @typedef {Object} PlayerState
 * @property {object} song        der Song
 * @property {object[]} tracks    Spuren ({id, name, blob})
 * @property {number} idx         gewählte Spur
 * @property {(number|null)} A    Loop-Anfang (IN)
 * @property {(number|null)} B    Loop-Ende (OUT)
 * @property {boolean} loopOn     Loop aktiv
 * @property {number} rounds      gespielte Runden im Loop
 * @property {number} rate        Tempo (1 = 100 %)
 * @property {number} gap         Pause zwischen den Runden in Sekunden
 * @property {boolean} train      Trainingsmodus (Tempo steigt)
 * @property {?object} peaks      Wellenform-Daten der gewählten Spur
 * @property {number} zoom        Sekunden, die der Zoom-Ausschnitt zeigt
 * @property {SavedLoop[]} loops  gespeicherte Loops (alle Spuren)
 * @property {Object<string, TrackMeta>} meta  Deck-Daten je Spur
 * @property {?{kind:string,p:number,stage:string,cancel:Function}} nnBusy  laufende Erkennung oder Download
 * @property {Object<string, boolean>} nnHave  welche neuronalen Netze auf dem Gerät liegen
 * @property {string} beatMsg     Meldung zur Takt-Erkennung
 * @property {boolean} gone       Player wurde abgebaut (laufende Aufgaben brechen ab)
 */

/** @returns {PlayerState} */
export function createState(song, tracks) {
  return {
    song, tracks, idx: 0,
    A: null, B: null, loopOn: false, rounds: 0,
    rate: 1, gap: 0, train: false,
    peaks: null, zoom: 8,
    loops: [...(song.loops || [])],
    meta: JSON.parse(JSON.stringify(song.deck || {})),
    nnBusy: null, nnHave: {}, beatMsg: '',
    gone: false,
  };
}

/** Die gewählte Spur. */
export const currentTrack = state => state.tracks[state.idx];
