/** Web Worker der klassischen Beat-Erkennung: rechnet abseits der Oberfläche, damit sie nicht ruckelt. */
import { analyseBeats } from "../dsp/beat-tracking";

interface Scope {
  onmessage: ((e: { data: { x: Float32Array; sr: number } }) => void) | null;
  postMessage(message: unknown): void;
}
const scope = self as unknown as Scope;

scope.onmessage = (e) => {
  try {
    scope.postMessage(analyseBeats(e.data.x, e.data.sr));
  } catch (err) {
    scope.postMessage({ error: String(err) });
  }
};
