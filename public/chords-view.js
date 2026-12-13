// Akkorde: Griffbilder nachschlagen. Die Umsetzung liegt in src/features/chords (über bundle/core.js).
import { createChordsView } from './bundle/core.js';
import { strum, warm } from './audio.js';
import { chordDb, chordDbReady } from './library.js';

export const viewChords = createChordsView({ audio: { strum, warm }, chordDb: () => chordDb, chordDbReady });
