/**
 * Wiedergabe des Backing-Tracks. Kennt weder DOM noch Ansicht: Änderungen meldet sie über hooks.
 * Zwei Wege, je nach Lage:
 *  - Engine: der ganze Track liegt dekodiert im Speicher und läuft über Web Audio. Springen, Loop setzen, ändern und
 *    verlassen geschehen sofort und samplegenau (Loop-Grenzen der laufenden Quelle werden direkt umgestellt, ein Sprung
 *    startet eine neue Quelle).
 *  - Audio-Element: bei Tempo ungleich 100 % (die Tonhöhe bleibt erhalten), bei Pause zwischen den Runden und solange
 *    der Puffer noch lädt.
 */
import { clamp } from "../core/format";
import {
  canLoop as loopable,
  enginePosition,
  trainingRate,
} from "../music/rhythm/loop-math";
import type { AudioContextProvider } from "./context";

/** Der Teil des Player-Zustands, den die Wiedergabe liest und ändert. */
export interface PlaybackState {
  A: number | null;
  B: number | null;
  loopOn: boolean;
  rounds: number;
  rate: number;
  gap: number;
  train: boolean;
  gone: boolean;
}

/** Rückmeldungen an die Ansicht. Alle sind Pflicht, dürfen aber leer sein. */
export interface PlaybackHooks {
  /** Kurze Meldung an die Person. */
  notify(message: string): void;
  /** Abspielen oder Pause hat sich geändert. */
  playState(): void;
  /** Anzeige von Tempo, Loop-Info oder Runde aktualisieren. */
  sync(): void;
  rateChanged(): void;
  /** Ein Sprung hat den Loop verlassen. */
  loopExited(): void;
  /** Die Länge der Spur ist jetzt bekannt. */
  durationKnown(): void;
  /** Das Audio-Element hat zu spielen begonnen. */
  audioStarted(): void;
}

export interface PlaybackDeps {
  audio: HTMLAudioElement;
  state: PlaybackState;
  webAudio: Pick<AudioContextProvider, "ac" | "audioMode">;
  hooks: PlaybackHooks;
}

interface RunningSource {
  src: AudioBufferSourceNode;
  t0: number;
  p0: number;
  A: number | null;
  B: number | null;
  loop: boolean;
}

export function createPlaybackEngine({
  audio,
  state,
  webAudio,
  hooks,
}: PlaybackDeps) {
  const { ac, audioMode } = webAudio;
  let eng: RunningSource | null = null; // laufende Web-Audio-Quelle
  let buffer: AudioBuffer | null = null; // dekodierter Track für die Engine
  let idlePos = 0; // Position, solange nichts läuft
  let lastPos = 0; // letzte Position der Engine (erkennt den Rücksprung im Loop)
  let gapTimer: ReturnType<typeof setTimeout> | null = null; // Pause zwischen den Runden
  let playRetry = 0;
  let recovered = false;
  let blob: Blob | null = null;
  let objectUrl: string | null = null;
  // die Spur, wie sie geladen wurde (für restoreSource, wenn eine Mischung eingesetzt war)
  let baseBlob: Blob | null = null;
  let baseBuffer: AudioBuffer | null = null;
  let mixed = false;
  let pendingResume: (() => void) | null = null; // wartet auf die Metadaten der eingesetzten Quelle
  let pendingWas = false; // ... und merkt sich, ob dann weitergespielt wird
  let pendingPos = 0; // ... und an welcher Stelle

  audio.preload = "auto";
  if ("preservesPitch" in audio) audio.preservesPitch = true;
  else if ("webkitPreservesPitch" in audio)
    (
      audio as HTMLAudioElement & { webkitPreservesPitch: boolean }
    ).webkitPreservesPitch = true;

  const canLoop = (): boolean => loopable(state.A, state.B);
  /** Grenzen des gesetzten Loops. Nur aufrufen, wenn canLoop() gilt. */
  const loopA = (): number => state.A ?? 0;
  const loopB = (): number => state.B ?? 0;
  const dur = (): number =>
    Number.isFinite(audio.duration) ? audio.duration : 0;
  const useEngine = (): boolean =>
    !!buffer && state.rate === 1 && state.gap === 0 && !state.gone;
  // iOS setzt das Tempo beim Laden und nach Pausen gern zurück
  const applyRate = (): void => {
    audio.defaultPlaybackRate = state.rate;
    audio.playbackRate = state.rate;
  };

  // audio.play() kann abgelehnt werden (iOS verlangt eine Berührung, schnelles Pausieren, Laden).
  // Ablehnungen werden behandelt statt zu verpuffen.
  const playElement = (): void => {
    const pr = audio.play();
    if (!pr || !pr.catch) return;
    pr.catch((e: unknown) => {
      if (state.gone || !e) return;
      const name = (e as { name?: string }).name;
      if (name === "NotAllowedError")
        hooks.notify("Zum Starten bitte Play antippen");
      else if (name !== "AbortError" && playRetry++ < 2)
        setTimeout(() => {
          if (!state.gone && audio.paused && !eng) playElement();
        }, 250);
    });
  };

  // ---------- Position ----------
  const enginePos = (): number => {
    if (!eng) return idlePos;
    return enginePosition({
      p0: eng.p0,
      elapsed: ac().currentTime - eng.t0,
      loop: eng.loop ? { a: eng.A ?? 0, b: eng.B ?? 0 } : null,
      dur: dur(),
    });
  };
  const cur = (): number =>
    eng ? enginePos() : audio.paused ? idlePos : audio.currentTime;
  const playing = (): boolean => !!eng || !audio.paused;

  // ---------- Engine (Web Audio) ----------
  const kill = (): void => {
    if (!eng) return;
    try {
      eng.src.onended = null;
      eng.src.stop();
      eng.src.disconnect();
    } catch {
      /* war schon beendet */
    }
    eng = null;
  };
  const start = (pos: number): void => {
    const c = ac();
    kill();
    audioMode("playback"); // hörbar auch bei stummem Klingelschalter
    const looping = state.loopOn && canLoop();
    const p = clamp(
      looping && pos >= loopB() ? loopA() : pos,
      0,
      Math.max(0, dur() - 0.02),
    );
    const src = c.createBufferSource();
    const when = c.currentTime + 0.003;
    src.buffer = buffer;
    if (looping) {
      src.loop = true;
      src.loopStart = loopA();
      src.loopEnd = loopB();
    }
    src.connect(c.destination);
    src.start(when, p);
    eng = { src, t0: when, p0: p, A: state.A, B: state.B, loop: looping };
    lastPos = p;
    src.onended = () => {
      if (eng && eng.src === src) {
        idlePos = dur();
        eng = null;
        hooks.playState();
      }
    };
    c.onstatechange = () => {
      if (eng && c.state !== "running") {
        c.resume().catch(() => undefined);
        setTimeout(() => {
          if (eng && ac().state !== "running") toElement(true);
        }, 800);
      }
    };
    hooks.playState();
  };
  // Loop an der laufenden Quelle ändern, ohne sie neu zu starten
  const retuneLoop = (): void => {
    if (!eng) return;
    const p = enginePos();
    const looping = state.loopOn && canLoop();
    if (looping && (p >= loopB() || p < loopA() - 0.5)) {
      start(loopA()); // außerhalb des Loops: an den Anfang springen
      return;
    }
    eng.p0 = p;
    eng.t0 = ac().currentTime;
    eng.A = state.A;
    eng.B = state.B;
    eng.loop = looping;
    eng.src.loop = looping;
    if (looping) {
      eng.src.loopStart = loopA();
      eng.src.loopEnd = loopB();
    }
    lastPos = p;
  };
  // Zwischen Engine und Audio-Element wechseln (Tempo, Hintergrund, Puffer noch nicht fertig)
  const toElement = (resume: boolean): void => {
    const p = enginePos();
    kill();
    idlePos = p;
    audio.currentTime = p;
    if (resume) playElement();
    hooks.playState();
  };
  const toEngine = (): void => {
    const p = audio.currentTime;
    audio.pause();
    idlePos = p;
    start(p);
  };

  // ---------- Steuerung ----------
  const cancelGap = (): void => {
    if (gapTimer) {
      clearTimeout(gapTimer);
      gapTimer = null;
    }
  };
  /** Position setzen, ohne zu spielen (Audio-Element). */
  const park = (t: number): void => {
    idlePos = t;
    audio.currentTime = t;
  };
  /** Zu t springen, ohne den Loop zu verlassen. */
  const jump = (t: number): void => {
    if (eng) start(t);
    else park(t);
  };
  /** Zu t springen. Liegt t außerhalb des Loops, wird der Loop verlassen. */
  const seek = (target: number): void => {
    const t = clamp(target, 0, dur());
    if (state.loopOn && canLoop() && (t < loopA() - 0.001 || t >= loopB())) {
      state.loopOn = false;
      if (eng) retuneLoop();
      hooks.loopExited();
    }
    if (eng) {
      start(t);
      return;
    }
    park(t);
  };
  const play = (): void => {
    ac();
    cancelGap();
    let p = cur();
    if (state.loopOn && canLoop() && (p < loopA() - 0.05 || p >= loopB()))
      p = loopA();
    if (useEngine()) {
      start(p);
      return;
    }
    audio.currentTime = p;
    playElement();
  };
  const pause = (): void => {
    cancelGap();
    if (eng) {
      idlePos = enginePos();
      kill();
    } else {
      idlePos = audio.currentTime;
      audio.pause();
    }
    hooks.playState();
  };
  const toggle = (): void => (playing() ? pause() : play());
  /**
   * Nach einer Loop-Änderung (neu gesetzt, ein- oder ausgeschaltet, verändert) die Wiedergabe anpassen. Läuft die
   * Engine, werden die Grenzen der Quelle umgestellt. Sonst springt das Audio-Element nach IN, wenn shouldPark(position) gilt.
   */
  const loopChanged = (shouldPark?: (position: number) => boolean): void => {
    if (eng) retuneLoop();
    else if (shouldPark?.(cur())) park(state.A ?? 0);
  };
  const setRate = (r: number): void => {
    state.rate = clamp(Math.round(r * 100) / 100, 0.25, 2);
    audio.playbackRate = state.rate;
    if (eng && state.rate !== 1) toElement(true);
    else if (!audio.paused && state.rate === 1 && useEngine()) toEngine();
    hooks.sync();
    hooks.rateChanged();
  };
  // Eine Runde ist zu Ende (nur Audio-Element: Tempo ungleich 100 % oder Pause zwischen den Runden)
  const wrap = (): void => {
    state.rounds++;
    const faster = trainingRate(state.rate, state.rounds, state.train);
    if (faster != null) setRate(faster);
    if (state.gap > 0) {
      audio.pause();
      park(loopA());
      gapTimer = setTimeout(() => {
        gapTimer = null;
        if (!state.gone) playElement();
      }, state.gap * 1000);
    } else audio.currentTime = loopA();
    hooks.sync();
  };

  // ---------- Quelle laden ----------
  /** Neue Spur: Quelle einhängen. Der dekodierte Puffer folgt später (setBuffer). */
  const load = (newBlob: Blob): void => {
    if (pendingResume)
      audio.removeEventListener("loadedmetadata", pendingResume);
    pendingResume = null;
    kill();
    buffer = null;
    mixed = false;
    baseBlob = newBlob;
    baseBuffer = null;
    idlePos = 0;
    blob = newBlob;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(newBlob);
    audio.src = objectUrl;
    applyRate();
  };
  /** Puffer bereit: ab jetzt läuft die Wiedergabe über die Engine (mitten im Spielen nahtlos). */
  const setBuffer = (buf: AudioBuffer): void => {
    baseBuffer = buf;
    if (mixed) return; // eine eingesetzte Mischung bleibt, bis restoreSource sie ersetzt
    buffer = buf;
    if (!audio.paused && state.rate === 1 && state.gap === 0) toEngine();
  };

  /**
   * Quelle austauschen (z. B. eine Mischung getrennter Spuren), ohne Position und Spielzustand zu verlieren.
   * Das Audio-Element lädt die neue Datei, danach geht es an derselben Stelle weiter.
   */
  const replaceSource = (
    newBlob: Blob,
    newBuffer: AudioBuffer | null,
  ): void => {
    // ein noch ladender Austausch hat Position und Spielzustand schon festgehalten
    const was = pendingResume ? pendingWas : playing();
    const p = pendingResume ? pendingPos : cur();
    cancelGap();
    kill();
    audio.pause();
    idlePos = p;
    buffer = null;
    blob = newBlob;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(newBlob);
    audio.src = objectUrl;
    applyRate();
    if (pendingResume)
      audio.removeEventListener("loadedmetadata", pendingResume);
    const resume = (): void => {
      pendingResume = null;
      if (state.gone) return;
      buffer = newBuffer;
      park(p);
      if (was) play();
      hooks.playState();
    };
    pendingWas = was;
    pendingPos = p;
    pendingResume = resume;
    audio.addEventListener("loadedmetadata", resume, { once: true });
  };
  /** Mischung ersetzen: die Spur, wie sie geladen wurde, kommt zurück. */
  const restoreSource = (): void => {
    if (!baseBlob) return;
    mixed = false;
    replaceSource(baseBlob, baseBuffer);
  };
  /** Mischung einsetzen. */
  const useMix = (mixBlob: Blob, mixBuffer: AudioBuffer | null): void => {
    mixed = true;
    replaceSource(mixBlob, mixBuffer);
  };

  /** Einmal pro Bild aufrufen: zählt Runden mit, führt das Audio-Element am Loop-Ende zurück und liefert die Position. */
  const update = (): number => {
    const t = cur();
    if (eng?.loop) {
      if (t < lastPos - ((eng.B ?? 0) - (eng.A ?? 0)) / 2) {
        state.rounds++;
        hooks.sync();
      }
      lastPos = t;
    }
    if (
      !eng &&
      state.loopOn &&
      canLoop() &&
      !audio.paused &&
      !gapTimer &&
      t >= loopB() - 0.015
    )
      wrap();
    return t;
  };
  /** Die Seite geht in den Hintergrund: iOS hält Web Audio dort an, das Audio-Element läuft weiter. */
  const toBackground = (): void => {
    if (eng) toElement(true);
  };

  // ---------- Ereignisse des Audio-Elements ----------
  audio.addEventListener("loadedmetadata", () => {
    applyRate();
    hooks.durationKnown();
  });
  audio.addEventListener("canplay", applyRate);
  audio.addEventListener("playing", () => {
    recovered = false;
    playRetry = 0;
    applyRate();
  });
  audio.addEventListener("error", () => {
    // Datei neu anbinden, einmal pro Störung
    if (state.gone || recovered || !blob) return;
    recovered = true;
    const t = audio.currentTime || 0;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(blob);
    audio.src = objectUrl;
    audio.currentTime = t;
    hooks.notify("Wiedergabe neu verbunden");
  });
  audio.addEventListener("play", () => {
    applyRate();
    hooks.playState();
    hooks.audioStarted();
  });
  audio.addEventListener("pause", () => hooks.playState());
  audio.addEventListener("ended", () => {
    if (state.loopOn && canLoop()) {
      wrap();
      if (!gapTimer) playElement();
    }
  });

  /** Alles anhalten und freigeben. */
  const dispose = (): void => {
    state.gone = true;
    cancelGap();
    kill();
    buffer = null;
    audio.pause();
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }
  };

  return {
    load,
    setBuffer,
    useMix,
    restoreSource,
    cur,
    dur,
    playing,
    play,
    pause,
    toggle,
    seek,
    jump,
    loopChanged,
    setRate,
    update,
    toBackground,
    dispose,
  };
}

export type PlaybackEngine = ReturnType<typeof createPlaybackEngine>;
