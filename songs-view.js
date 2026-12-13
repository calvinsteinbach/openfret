// Songs: Liste, Suche, Sortierung, Import-Dialog. Die Umsetzung liegt in src/features/songbook (über bundle/core.js).
import { createSongsView } from './bundle/core.js?v=111';
import { files, persist, songs } from './store.js?v=111';
import { importFiles } from './import.js?v=111';
import { library, saveSong } from './library.js?v=111';
import { hidePlayer, songId } from './player.js?v=111';

const view = createSongsView({
  songs, files, persist, library, saveSong, importFiles,
  player: { hide: hidePlayer, songId },
  storage: localStorage,
});
export const { viewSongs, importSheet, removeSong, markOpened } = view;
