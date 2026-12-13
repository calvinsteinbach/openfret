// Songs: Liste, Suche, Sortierung, Import-Dialog. Die Umsetzung liegt in src/features/songbook (über bundle/core.js).
import { createSongsView } from './bundle/core.js';
import { files, persist, songs } from './store.js';
import { importFiles } from './import.js';
import { library, saveSong } from './library.js';
import { hidePlayer, playerSongId } from './player.js';

const view = createSongsView({
  songs, files, persist, library, saveSong, importFiles,
  player: { hide: hidePlayer, songId: () => playerSongId },
  storage: localStorage,
});
export const { viewSongs, importSheet, removeSong, markOpened } = view;
