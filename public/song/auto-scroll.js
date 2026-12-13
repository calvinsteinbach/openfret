// Song-Ansicht: Auto-Scroll. Alles Äußere wird übergeben, damit der Ablauf ohne Browser prüfbar ist.

/** Geschwindigkeit in Pixeln pro Sekunde für die Stufen 1 bis 10 */
export const pixelsPerSecond = speed => speed * speed * 1.6 + 6;

/**
 * @param {{ speed: () => number, scrollBy: (px: number) => void, atBottom: () => boolean, requestFrame: (cb: (t: number) => void) => number,
 *   cancelFrame: (id: number) => void, keepAwake: (on: boolean) => void, onChange: () => void }} deps
 *   onChange wird bei jedem Wechsel zwischen An und Aus aufgerufen, auch wenn das Ende der Seite erreicht ist.
 */
export function createAutoScroll({ speed, scrollBy, atBottom, requestFrame, cancelFrame, keepAwake, onChange }) {
  let on = false, frame = 0, last = 0, rest = 0; // rest: Bruchteil eines Pixels, der noch fehlt
  const step = t => {
    if (!on) return;
    if (last) {
      rest += (t - last) / 1000 * pixelsPerSecond(speed());
      const px = Math.floor(rest);
      if (px) { scrollBy(px); rest -= px; }
    }
    last = t;
    if (atBottom()) { on = false; onChange(); keepAwake(false); return; }
    frame = requestFrame(step);
  };
  function set(value) {
    on = value; last = 0; cancelFrame(frame);
    if (on) frame = requestFrame(step);
    keepAwake(on); onChange();
  }
  return {
    isOn: () => on,
    toggle: () => set(!on),
    /** Anhalten, falls er läuft (zum Beispiel bei einer Berührung) */
    stop() { if (on) set(false); },
    /** Ansicht verlassen: ohne Rückmeldung beenden */
    dispose() { on = false; cancelFrame(frame); },
  };
}
