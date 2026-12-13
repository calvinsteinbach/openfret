import {
  ChromaticTuner,
  Metronome,
  createMicPool,
  PolyphonicTuner,
  createAudioContextProvider,
  createSampler,
  type StringState,
} from "../audio";

export interface BrowserAudioOptions {
  /** Adresse des Ordners mit den Gitarrenaufnahmen (samples.json und .mp3), mit Schrägstrich am Ende. */
  samplesUrl: string;
}

/** Der Klang der laufenden App, verdrahtet mit Web Audio, Mikrofon und Zeitgeber des Browsers. */
export function createBrowserAudio({ samplesUrl }: BrowserAudioOptions) {
  const provider = createAudioContextProvider({
    createContext: () => {
      const w = globalThis as {
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
      };
      const Context = w.AudioContext ?? w.webkitAudioContext;
      if (!Context) throw new Error("Web Audio wird nicht unterstützt");
      return new Context();
    },
    audioSession: (navigator as Navigator & { audioSession?: { type: string } })
      .audioSession,
    document,
  });
  const sampler = createSampler({
    audio: provider,
    baseUrl: samplesUrl,
    fetch: (url) => fetch(url),
    onBlocked: () => window.dispatchEvent(new Event("of-audio-blocked")),
  });
  const getUserMedia = (c: MediaStreamConstraints) =>
    navigator.mediaDevices.getUserMedia(c);
  const tunerDeps = {
    audio: provider,
    getUserMedia,
    // Polyphonic und Chromatic teilen sich das Mikrofon: Umschalten ohne neue Mikrofonanfrage
    mic: createMicPool(getUserMedia, (fn, ms) => setTimeout(fn, ms)),
    requestFrame: (cb: (t: number) => void) => requestAnimationFrame(cb),
    cancelFrame: (h: number) => cancelAnimationFrame(h),
    now: () => performance.now(),
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
  };
  return {
    ac: provider.ac,
    audioMode: provider.audioMode,
    pluck: sampler.pluck,
    strum: sampler.strum,
    warm: sampler.warm,
    createMetronome: () => new Metronome(provider),
    createChromaticTuner: (
      onPitch: (m: number | null, rms: number, clarity: number) => void,
      getFreqs?: () => readonly number[],
    ) => new ChromaticTuner(tunerDeps, onPitch, getFreqs),
    createPolyphonicTuner: (
      getFreqs: () => readonly number[],
      onFrame: (state: StringState[]) => void,
    ) => new PolyphonicTuner(tunerDeps, getFreqs, onFrame),
  };
}
