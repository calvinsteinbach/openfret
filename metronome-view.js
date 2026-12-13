// Metronom: die Ansicht. Die Umsetzung liegt in src/features/metronome (über bundle/core.js).
import { ac, Metronome } from './audio.js?v=111';
import { createMetronomeView } from './bundle/core.js?v=111';

export const viewMetronome = createMetronomeView({
  createEngine: () => new Metronome(),
  audioClock: { unlock: ac, now: () => ac().currentTime },
});
