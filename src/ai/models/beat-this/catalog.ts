/**
 * Beat This! (Foscarin, Schlüter, Widmer, ISMIR 2024), Takt- und Taktanfangserkennung mit einem neuronalen Netz.
 * Code und Gewichte: MIT-Lizenz. ONNX-Export von OpenMIRLab. Die Modelle sind festgeschriebene Versionen: Quelle, Größe und
 * SHA-256-Prüfsumme werden vor der Nutzung kontrolliert.
 */
export const BEAT_THIS_COMMIT = "1677583e5382330c61ea206c5b84a1460f5cbe0a";
export const BEAT_THIS_BASE = `https://huggingface.co/openmirlab/beat-this-onnx/resolve/${BEAT_THIS_COMMIT}/`;

export interface ModelSpec {
  readonly id: string;
  readonly label: string;
  readonly file: string;
  readonly bytes: number;
  /** SHA-256 der Datei in Hexschreibweise. */
  readonly sha: string;
  readonly note: string;
}

export const BEAT_THIS_MODELS = {
  final0: {
    id: "final0",
    label: "Genau",
    file: "beat_this_final0.onnx",
    bytes: 83164295,
    sha: "44405c59fe2448e89bada9b2aba865268f510a4e7643cec91023fdf92497981d",
    note: "beste Genauigkeit, braucht viel Arbeitsspeicher und Zeit",
  },
  small0: {
    id: "small0",
    label: "Schnell",
    file: "beat_this_small0.onnx",
    bytes: 10557237,
    sha: "74b5d843cf6ace5fd67045b3fa3825a1ed1d4c04ccc6063631484efa2455846d",
    note: "fast so genau, deutlich schneller und sparsamer",
  },
} as const satisfies Record<string, ModelSpec>;

export type BeatThisModelId = keyof typeof BEAT_THIS_MODELS;

export const isBeatThisModel = (id: string): id is BeatThisModelId =>
  Object.hasOwn(BEAT_THIS_MODELS, id);
