// Stimmgerät: die Mikrofon-Sitzung (starten, stoppen, neu starten) und der Referenzton. Kennt kein DOM.
// Alles Äußere wird übergeben, damit der Ablauf mit Attrappen prüfbar ist.

/** Wie lange das Mikrofon nach dem Anspielen eines Referenztons pausiert (ms) */
export const REFERENCE_PAUSE_MS = 3800;

/**
 * @param {{ makeTuner: () => { start(): Promise<void>, stop(): void }, audio: { unlock: () => any, setMode: (m: string) => void, playTone: (midi: number) => void, running: () => boolean },
 *   keepAwake: (on: boolean) => void, ui: { micLabel: (running: boolean) => void, micDenied: () => void }, setTimer?: Function, clearTimer?: Function, isAlive: () => boolean }} deps
 *   makeTuner baut die Erkennung für die aktuelle Betriebsart. isAlive sagt, ob die Ansicht noch offen ist.
 */
export function createSession({ makeTuner, audio, keepAwake, ui, isAlive, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let tuner = null, resumeTimer = null;
  const running = () => tuner !== null;

  /** Erkennung bauen und starten. Schlägt das fehl, ist danach nichts aktiv und der Fehler geht weiter. */
  async function start() {
    const t = tuner = makeTuner();
    try { await t.start(); } catch (e) { if (tuner === t) tuner = null; throw e; }
    ui.micLabel(true); keepAwake(true);
  }
  function stop() { if (!tuner) return; tuner.stop(); tuner = null; ui.micLabel(false); keepAwake(false); }

  return {
    running,
    /** Der Knopf: stoppen, wenn es läuft, sonst starten. Ohne Freigabe erscheint die Meldung. */
    async toggle() {
      if (tuner) { stop(); return; }
      try { await start(); } catch { ui.micDenied(); }
    },
    /** Beim Öffnen der Ansicht: sofort starten. Verweigert iOS den Start ohne Fingertipp, bleibt der Knopf bereit. */
    async autoStart() {
      if (tuner || !isAlive()) return;
      try { await start(); if (!audio.running()) stop(); } catch { if (isAlive()) ui.micLabel(false); }
    },
    /** Betriebsart oder Stimmung wurde geändert: mit den neuen Einstellungen neu starten, falls es lief */
    async restart() {
      if (!tuner) return;
      tuner.stop(); tuner = null;
      try { await start(); } catch { ui.micLabel(false); keepAwake(false); }
    },
    /**
     * Einen Ton anspielen. Während das Mikrofon läuft, schickt iOS den Ton an die Ohrmuschel wie bei einem Anruf.
     * Deshalb pausiert das Mikrofon für die Dauer des Tons und startet danach wieder.
     */
    playReference(midi) {
      const resume = running() || resumeTimer !== null; // auch wenn schon ein Ton das Mikrofon pausiert hat: der Neustart gilt weiter
      if (running()) stop();
      audio.setMode('playback'); audio.unlock(); audio.playTone(midi);
      clearTimer(resumeTimer); resumeTimer = null;
      if (resume) resumeTimer = setTimer(async () => {
        resumeTimer = null;
        if (!tuner && isAlive()) { try { await start(); } catch { ui.micLabel(false); keepAwake(false); } }
      }, REFERENCE_PAUSE_MS);
    },
    /** Ansicht verlassen: alles beenden */
    dispose() { clearTimer(resumeTimer); resumeTimer = null; if (tuner) tuner.stop(); tuner = null; keepAwake(false); },
  };
}
