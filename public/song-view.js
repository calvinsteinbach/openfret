// Song: Ansicht mit Akkorden, Tabs, PDF und Bild, Menü. Die Umsetzung liegt in src/features/songbook (über bundle/core.js).
import { createSongView } from './bundle/core.js';
import { strum, warm } from './audio.js';
import { files, persist, songs, uid } from './store.js';
import { chordDb, chordDbReady, getSong, saveSong } from './library.js';
import { renderPdf } from './pdfview.js';
import { hidePlayer, showPlayer, songId } from './player.js';
import { markOpened, removeSong } from './songs-view.js';

export const { viewSong } = createSongView({
  audio: { strum, warm }, songs, files, uid, persist, getSong, saveSong,
  chordDb: () => chordDb, chordDbReady, renderPdf,
  player: { show: showPlayer, hide: hidePlayer, songId },
  markOpened, removeSong,
});
