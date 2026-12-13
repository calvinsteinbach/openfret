// Song: Ansicht mit Akkorden, Tabs, PDF und Bild, Menü. Die Umsetzung liegt in src/features/songbook (über bundle/core.js).
import { createSongView } from './bundle/core.js?v=111';
import { strum, warm } from './audio.js?v=111';
import { files, persist, songs, uid } from './store.js?v=111';
import { chordDb, chordDbReady, getSong, saveSong } from './library.js?v=111';
import { renderPdf } from './pdfview.js?v=111';
import { hidePlayer, showPlayer, songId } from './player.js?v=111';
import { markOpened, removeSong } from './songs-view.js?v=111';

export const { viewSong } = createSongView({
  audio: { strum, warm }, songs, files, uid, persist, getSong, saveSong,
  chordDb: () => chordDb, chordDbReady, renderPdf,
  player: { show: showPlayer, hide: hidePlayer, songId },
  markOpened, removeSong,
});
