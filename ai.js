// Neuronale und klassische Beat-Erkennung, Modell-Download. Die Umsetzung liegt in src/ai und src/audio (über bundle/core.js);
// hier wird sie mit den Web Workern der App verdrahtet.
import { createBrowserAi } from './bundle/core.js?v=111';

export const ai = createBrowserAi({
  baseUrl: new URL('./', import.meta.url).href,
  beatsWorkerUrl: new URL('./bundle/beats-worker.js?v=111', import.meta.url).href,
  beatThisWorkerUrl: new URL('./bundle/beat-this-worker.js?v=111', import.meta.url).href,
  stemsWorkerUrl: new URL('./bundle/stems-worker.js?v=111', import.meta.url).href,
});
