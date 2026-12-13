/**
 * HTDemucs (Rouard, Massa, Défossez 2023, "Hybrid Transformers for Music Source Separation"): trennt Musik in Schlagzeug,
 * Bass, andere Instrumente und Gesang. Code und Gewichte von Meta (facebookresearch/demucs): MIT-Lizenz.
 * Das ONNX-Modell ist ein Export von timcsy (huggingface.co/timcsy/demucs-web-onnx, auf Grundlage von sevagh/demucs.onnx, MIT).
 * Der Export nennt selbst keine Lizenz; die Gewichte stammen aus dem MIT-lizenzierten Original. Die Fassung ist festgeschrieben:
 * Quelle, Größe und SHA-256-Prüfsumme werden vor der Nutzung kontrolliert (wie bei Beat This!).
 */
export const STEM_COMMIT = "92e33df61cfc9eb820272aaa62d2ef6dcf4d950d";
export const STEM_BASE = `https://huggingface.co/timcsy/demucs-web-onnx/resolve/${STEM_COMMIT}/`;

export const STEM_MODELS = {
  htdemucs: {
    id: "htdemucs",
    label: "HTDemucs",
    file: "htdemucs_embedded.onnx",
    bytes: 180534758,
    sha: "e5e425c17683f163a472462eb5f5a4ffcd11c31858d57fbd0833b012d8b88077",
    note: "trennt Schlagzeug, Bass, Gesang und den Rest, braucht viel Arbeitsspeicher und Zeit",
  },
} as const;

/** Die vier Spuren des Modells in der Reihenfolge seiner Ausgabe. */
export const STEM_NAMES = ["drums", "bass", "other", "vocals"] as const;
export type StemName = (typeof STEM_NAMES)[number];

/** Deutsche Bezeichnungen für die Anzeige. */
export const STEM_LABELS: Readonly<Record<StemName, string>> = {
  drums: "Schlagzeug",
  bass: "Bass",
  other: "Andere Instrumente",
  vocals: "Gesang",
};

/** Abtastrate, mit der das Modell trainiert wurde und rechnet. */
export const STEM_RATE = 44100;
/** Länge eines Abschnitts in Samples (7,8 s), fest im Modell. */
export const SEGMENT = 343980;
/** Spektrogramm: Fenstergröße, Schritt, Frequenzbins (ohne Nyquist) und Zeitschritte pro Abschnitt. */
export const NFFT = 4096;
export const HOP = 1024;
export const BINS = 2048;
export const FRAMES = 336;
