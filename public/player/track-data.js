// Deck-Daten der gewählten Spur (Grid, Cues, gespeicherte Loops) lesen und mit dem Song speichern.
import { getSong, saveSong } from '../library.js';
import { persist } from '../store.js';
import { currentTrack } from '../bundle/core.js';

export function createTrackData(state) {
  /** Deck-Daten der gewählten Spur, bei Bedarf neu angelegt. @returns {import('../../src/core/types/player').TrackMeta} */
  const meta = () => {
    const id = currentTrack(state).id;
    return state.meta[id] || (state.meta[id] = { bpm: 0, off: 0, cues: [null, null, null, null] });
  };
  /** Gespeicherte Loops der gewählten Spur. */
  const loops = () => state.loops.filter(l => l.file === currentTrack(state).id);
  /** Loops und Deck-Daten mit dem Song speichern. */
  const save = async () => {
    const song = await getSong(state.song.id);
    if (!song) return;
    song.loops = state.loops; song.deck = state.meta;
    await saveSong(song); persist();
  };
  return { meta, loops, save };
}
