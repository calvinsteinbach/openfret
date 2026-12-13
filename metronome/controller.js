// Metronom: Ablauf zwischen Einstellungen, Klangquelle und Speicher. Kennt kein DOM.
// Alles Äußere wird übergeben, damit der Ablauf mit Attrappen prüfbar ist.
import { accentsOf, engineConfig, reduce, createSettings } from './model.js?v=81';
import { registerTap } from './tap.js?v=81';

/**
 * @param {{ engine: any, load: () => any, save: (patch: object) => void, audioClock: { unlock: () => void, now: () => number },
 *   keepAwake: (on: boolean) => void, now: () => number }} deps
 *   engine ist die Klangquelle (Metronome aus audio.js), load liefert den gespeicherten Stand, save schreibt ihn.
 */
export function createController({ engine, load, save, audioClock, keepAwake, now }) {
  let ms = createSettings(load()), taps = [];
  const persist = () => save({ metro: ms, bpm: ms.bpm, beats: ms.num, sub: ms.sub });
  const applyVolume = () => { engine.volume = ms.volume; if (engine.out) engine.out.gain.value = ms.volume; };

  /** Die Einstellungen an die Klangquelle übergeben. Das Tempo nur, solange sie nicht läuft: sonst bestimmt es der Trainer. */
  function apply() {
    Object.assign(engine, engineConfig(ms));
    if (!engine.running) engine.bpm = ms.bpm;
    if (engine.out) engine.out.gain.value = ms.volume;
  }
  /** Eine Änderung anwenden, speichern und an die Klangquelle weitergeben. Gibt die neuen Einstellungen zurück. */
  function dispatch(action) {
    ms = reduce(ms, action); persist();
    if (action.type === 'bpm') engine.bpm = ms.bpm; // wirkt auch während des Spielens sofort
    else if (action.type === 'volume') applyVolume();
    else apply();
    return ms;
  }
  /** Start oder Stopp. Gibt zurück, ob es danach läuft. */
  function toggleRun() {
    if (engine.running) { engine.stop(); engine.bpm = ms.bpm; keepAwake(false); return false; }
    audioClock.unlock(); apply(); engine.bpm = ms.bpm; engine.start(); keepAwake(true);
    return true;
  }
  /** Ein Tipper. Ab dem zweiten wird das Tempo gesetzt; gibt es zurück, sonst null. */
  function tap() {
    const r = registerTap(taps, now()); taps = r.taps;
    return r.bpm === null ? null : dispatch({ type: 'bpm', value: r.bpm }).bpm;
  }
  /** Den gewählten Klang einmal anspielen */
  function previewSound() { audioClock.unlock(); engine.ensureOut(); engine.click(audioClock.now() + .02, 3); }

  return { settings: () => ms, accents: () => accentsOf(ms), running: () => engine.running, apply, dispatch, toggleRun, tap, previewSound };
}
