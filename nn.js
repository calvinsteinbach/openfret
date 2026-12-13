// Neuronale Beat-Erkennung (Beat This!, MIT-Lizenz) als freiwilliger Download. Die Umsetzung liegt in src/ai.
// Modelle liegen auf Hugging Face (festgeschriebene Version, Prüfsumme wird kontrolliert) und werden im Browser-Speicher
// (Cache Storage und IndexedDB) abgelegt. Es wird nur die Modelldatei geladen, keine Daten von dir gesendet.
import { mb } from './bundle/core.js?v=110';
import { ai } from './ai.js?v=110';

export { mb };
export const MODELS = ai.models.models;
export const nnHas = id => ai.models.has(id);
export const nnRemove = id => ai.models.remove(id);
export const nnDownload = (id, onProgress, signal) => ai.models.download(id, onProgress, signal);
export const nnPersisted = () => ai.models.persisted();
/** Liefert { promise, cancel } mit { beats, downs } in Sekunden. */
export const nnDetect = (blob, id, onProgress) => ai.beatThis.detect(blob, id, onProgress);
