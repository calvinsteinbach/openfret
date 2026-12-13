// Klang: Akkorde anspielen (Gitarrenaufnahmen), Referenztöne, Metronom, Stimmgerät.
// Die Umsetzung liegt in src/audio (über bundle/core.js). Diese Datei verdrahtet sie mit dem Browser und reicht sie unter den bisherigen Namen weiter.
import { createBrowserAudio } from './bundle/core.js?v=111';

const audio = createBrowserAudio({ samplesUrl: new URL('./samples/guitar/', import.meta.url).href });
export const { ac, audioMode, pluck, strum, refTone, warm } = audio;
export const Metronome = function Metronome() { return audio.createMetronome(); };
export const ChromaticTuner = function ChromaticTuner(onPitch) { return audio.createChromaticTuner(onPitch); };
export const PolyphonicTuner = function PolyphonicTuner(getFreqs, onFrame) { return audio.createPolyphonicTuner(getFreqs, onFrame); };
