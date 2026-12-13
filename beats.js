// Klassische Takt-Erkennung (Tempo und Grid eines Tracks). Die Rechnung liegt in src/audio und läuft in einem Web Worker.
import { ai } from './ai.js?v=110';

/** Gibt { bpm, off, conf, beats } zurück. Das Signal wird an den Worker übergeben und ist danach leer. */
export const detectBeats = (mono, sampleRate) => ai.detectClassic(mono, sampleRate);
