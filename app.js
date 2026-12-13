// OpenFret: Songbuch, Tabs, Akkorde, Stimmgerät und Metronom. Alles bleibt auf dem Gerät.
// Router, Verdrahtung und Start liegen in src/app/main.ts (über bundle/core.js). Diese Datei übergibt nur die Adressen.
import { startApp } from './bundle/core.js?v=112';
import { APP_VERSION } from './version.js?v=112';

startApp({
  root: new URL('./', import.meta.url).href,
  version: APP_VERSION,
  beatsWorkerUrl: new URL('./bundle/beats-worker.js?v=112', import.meta.url).href,
  beatThisWorkerUrl: new URL('./bundle/beat-this-worker.js?v=112', import.meta.url).href,
  stemsWorkerUrl: new URL('./bundle/stems-worker.js?v=112', import.meta.url).href,
});
