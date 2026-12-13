// Halten zum Wiederholen: nach einer Verzögerung wird `onStep` im Takt aufgerufen, bis losgelassen wird.
// Die Zeitgeber werden übergeben, damit der Ablauf ohne echte Wartezeit prüfbar ist.
export function createHoldRepeat({ onStep, delay = 420, every = 80, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let timer = null, repeated = false, value = 0;
  const tick = () => { repeated = true; onStep(value); timer = setTimer(tick, every); };
  return {
    /** Gedrückt: nach `delay` ms beginnt die Wiederholung mit dem Wert `v` */
    start(v) { stop(); repeated = false; value = v; timer = setTimer(tick, delay); },
    stop,
    /** Wurde seit dem Drücken schon wiederholt? Dann ist der folgende Klick kein eigener Schritt. Setzt die Anzeige zurück. */
    consumeRepeated() { const r = repeated; repeated = false; return r; },
  };
  function stop() { if (timer !== null) clearTimer(timer); timer = null; }
}
