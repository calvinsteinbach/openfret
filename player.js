// Backing-Track-Player mit Looper, Beat-Grid und Wellenform. Die Umsetzung liegt in src/app/player-system.ts (über bundle/core.js),
// die Teile in src/features/player, src/audio und src/music.
import { createPlayerSystem, mb } from './bundle/core.js?v=111';
import { ac, audioMode } from './audio.js?v=111';
import { files, settings, persist } from './store.js?v=111';
import { getSong, saveSong } from './library.js?v=111';
import { detectBeats } from './beats.js?v=111';
import { MODELS, nnDetect, nnDownload, nnHas, nnRemove } from './nn.js?v=111';

export const { showPlayer, hidePlayer, pausePlayer, songId } = createPlayerSystem({
  webAudio: { ac, audioMode }, files, settings, getSong, saveSong, persist, detectBeats,
  nn: { detect: nnDetect, download: nnDownload, has: nnHas },
  models: MODELS, formatBytes: mb, removeModel: nnRemove,
});
