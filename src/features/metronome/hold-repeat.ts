/**
 * Halten zum Wiederholen: nach einer Verzögerung wird onStep im Takt aufgerufen, bis losgelassen wird.
 * Die Zeitgeber werden übergeben, damit der Ablauf ohne echte Wartezeit prüfbar ist.
 */
export interface HoldRepeatOptions<T> {
  onStep(value: T): void;
  delay?: number;
  every?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

export function createHoldRepeat<T = number>({
  onStep,
  delay = 420,
  every = 80,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
}: HoldRepeatOptions<T>) {
  let timer: unknown = null;
  let repeated = false;
  let value: T;
  const tick = (): void => {
    repeated = true;
    onStep(value);
    timer = setTimer(tick, every);
  };
  function stop(): void {
    if (timer !== null) clearTimer(timer);
    timer = null;
  }
  return {
    /** Gedrückt: nach delay ms beginnt die Wiederholung mit dem Wert v */
    start(v: T): void {
      stop();
      repeated = false;
      value = v;
      timer = setTimer(tick, delay);
    },
    stop,
    /** Wurde seit dem Drücken schon wiederholt? Dann ist der folgende Klick kein eigener Schritt. Setzt die Anzeige zurück. */
    consumeRepeated(): boolean {
      const r = repeated;
      repeated = false;
      return r;
    },
  };
}
