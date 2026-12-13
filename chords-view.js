// Akkorde: Griffbilder nachschlagen. Die Umsetzung liegt in src/features/chords (über bundle/core.js).
import { createChordsView } from './bundle/core.js?v=111';
import { strum, warm } from './audio.js?v=111';
import { chordDb, chordDbReady } from './library.js?v=111';

export const viewChords = createChordsView({ audio: { strum, warm }, chordDb: () => chordDb, chordDbReady });
