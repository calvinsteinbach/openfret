// Import: Text, ChordPro, PDF, Bilder, Audio und ZIP. Die Umsetzung liegt in src/features/songbook (über bundle/core.js).
import { AUDIO_EXT, IMG_EXT, TEXT_EXT, createImporter } from './bundle/core.js?v=111';
import { files, persist, songs, uid } from './store.js?v=111';

export { AUDIO_EXT, IMG_EXT, TEXT_EXT };
export const { importFiles } = createImporter({ songs, files, uid, persist });
