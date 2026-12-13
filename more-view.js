// Mehr: Einstellungen, Sicherung, Takt-Erkennung, Lizenzen. Die Umsetzung liegt in src/features/settings (über bundle/core.js).
import { createMoreView } from './bundle/core.js?v=110';
import { MODELS, nnDownload, nnHas, nnPersisted, nnRemove } from './nn.js?v=110';
import { exportBackup, files, importBackup, songs, usage } from './store.js?v=110';
import { importSheet } from './songs-view.js?v=110';
import { APP_VERSION } from './version.js?v=110';

export const viewMore = createMoreView({
  version: APP_VERSION, models: MODELS,
  nn: { has: nnHas, erase: nnRemove, download: nnDownload, persisted: nnPersisted },
  songs, files, usage, exportBackup, importBackup, importSheet,
});
