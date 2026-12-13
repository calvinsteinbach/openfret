// Bibliothek: Startsongs und eigene Songs, Akkorddatenbank. Die Umsetzung liegt in src/features/songbook (über bundle/core.js).
import { PD_SONGS, createLibrary } from './bundle/core.js?v=111';
import { songs } from './store.js?v=111';

const lib = createLibrary({ songs, builtin: PD_SONGS, loadChords: () => fetch('./chords.json').then(r => r.json()) });
export const { library, getSong, saveSong } = lib;
export let chordDb = null;
export const chordDbReady = lib.chordDbReady.then(j => (chordDb = j));
