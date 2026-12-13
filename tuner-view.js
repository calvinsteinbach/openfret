// Stimmgerät: polyphonic, chromatic, Nadel und Strobe. Die Umsetzung liegt in src/features/tuner (über bundle/core.js).
import { createTunerView } from './bundle/core.js?v=111';
import { ac, audioMode, ChromaticTuner, PolyphonicTuner, refTone, warm } from './audio.js?v=111';

export const viewTuner = createTunerView({
  audio: {
    ac, audioMode, refTone, warm,
    createChromaticTuner: onPitch => new ChromaticTuner(onPitch),
    createPolyphonicTuner: (getFreqs, onFrame) => new PolyphonicTuner(getFreqs, onFrame),
  },
});
