// Backing-Track-Player mit Looper, Beat-Grid und Wellenform. Die Umsetzung liegt in src/app/player-system.ts (über bundle/core.js),
// die Teile in src/features/player, src/audio und src/music.
import { createPlayerSystem, mb } from './bundle/core.js';
import { ac, audioMode } from './audio.js';
import { files, settings, persist } from './store.js';
import { getSong, saveSong } from './library.js';
import { detectBeats } from './beats.js';
import { MODELS, nnDetect, nnDownload, nnHas, nnRemove } from './nn.js';

export const { showPlayer, hidePlayer, pausePlayer, songId } = createPlayerSystem({
  webAudio: { ac, audioMode }, files, settings, getSong, saveSong, persist, detectBeats,
  nn: { detect: nnDetect, download: nnDownload, has: nnHas },
  models: MODELS, formatBytes: mb, removeModel: nnRemove,
});
