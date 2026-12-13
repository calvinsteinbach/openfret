/**
 * Der gemeinsame Audio-Kontext der App. iOS erlaubt Ton erst nach einer Berührung und stoppt ihn nach Anrufen, Sperren
 * oder Wechsel der App. Jede Berührung weckt den Kontext deshalb wieder auf.
 */

export type AudioSessionType = "playback" | "play-and-record" | "auto";

export interface AudioEnvironment {
  createContext(): AudioContext;
  /** navigator.audioSession (nur iOS Safari). */
  audioSession?: { type: string } | undefined;
  /** document: für die Weck-Ereignisse. Ohne Angabe wird nichts angehängt. */
  document?:
    | {
        addEventListener(
          type: string,
          listener: () => void,
          options?: AddEventListenerOptions,
        ): void;
        readonly hidden: boolean;
      }
    | undefined;
}

export interface AudioContextProvider {
  /** Der Kontext (wird beim ersten Aufruf angelegt und bei Bedarf aufgeweckt). */
  ac(): AudioContext;
  /**
   * iOS: Audio-Sitzung passend setzen. "playback" hört man auch bei stummem Klingelschalter, erlaubt aber kein
   * Mikrofon. Fürs Stimmgerät muss es "play-and-record" oder "auto" sein.
   */
  audioMode(type: AudioSessionType): void;
  /** Der Kontext, falls schon angelegt. */
  current(): AudioContext | null;
}

export function createAudioContextProvider(
  env: AudioEnvironment,
): AudioContextProvider {
  let ctx: AudioContext | null = null;
  let unlocked = false;

  const audioMode = (type: AudioSessionType): void => {
    try {
      if (env.audioSession) env.audioSession.type = type;
    } catch {
      /* ältere Browser ohne audioSession */
    }
  };

  const ac = (): AudioContext => {
    if (!ctx) {
      const created = env.createContext();
      ctx = created;
      // Standard ist "playback": Ton kommt aus dem Lautsprecher, auch bei stummem Klingelschalter. Nur während das
      // Mikrofon läuft, gilt "play-and-record".
      audioMode("playback");
      created.onstatechange = () => {
        if (created.state !== "running") unlocked = false;
      };
    }
    if (ctx.state === "suspended" || (ctx.state as string) === "interrupted")
      void ctx.resume();
    return ctx;
  };

  const unlock = (): void => {
    try {
      const c = ac();
      if (c.state !== "running") c.resume().catch(() => undefined);
      if (!unlocked) {
        const source = c.createBufferSource();
        source.buffer = c.createBuffer(1, 1, 22050);
        source.connect(c.destination);
        source.start(0);
        unlocked = true;
      }
    } catch {
      /* kein Ton möglich, beim nächsten Antippen erneut versuchen */
    }
  };

  const doc = env.document;
  if (doc) {
    for (const type of ["touchend", "pointerup", "click", "keydown"])
      doc.addEventListener(
        type,
        () => {
          if (!ctx || ctx.state !== "running") unlock();
        },
        { capture: true, passive: true },
      );
    doc.addEventListener("visibilitychange", () => {
      if (!doc.hidden && ctx && ctx.state !== "running")
        ctx.resume().catch(() => undefined);
    });
  }

  return { ac, audioMode, current: () => ctx };
}
