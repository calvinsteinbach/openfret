/**
 * Backing-Track-Player mit Looper, Beat-Grid und Wellenform: setzt die Teile zusammen und hält den Lebenszyklus
 * (aufbauen, ans System anbinden, abbauen). Die Teile selbst liegen in features/player (Ansichten und Bedienung),
 * audio (Wiedergabe), music (Rechnung) und ui.
 */
import {
  createPlaybackEngine,
  decodeTrack,
  encodeWav,
  type AudioContextProvider,
} from "../audio";
import type { StoredFile } from "../core/types/storage";
import {
  createBeatDetection,
  createCompactView,
  createDeckView,
  createGridActions,
  createLoopControls,
  createMixer,
  createStemControl,
  createTrackRemoval,
  createState,
  createTrackData,
  currentTrack,
  type BeatDetectionDeps,
  type CompactView,
  type DeckView,
  type NeuralModelInfo,
  type StemControlDeps,
} from "../features/player";
import type { LibrarySong } from "../features/songbook";
import { isDownbeat } from "../music/rhythm/bar";
import { makeGrid } from "../music/rhythm/grid";
import { $, $$, keepAwake, save, toast } from "../ui";
import { resetOverview } from "../ui/waveform";

// Wie viel dekodierter Ton (Bytes) höchstens im Speicher liegen darf, damit die Engine ihn benutzt
const MAX_BUFFER_BYTES = 210e6;
// Längste Spur, die getrennt wird (Arbeitsspeicher: Eingang und vier Ergebnisspuren liegen als Fließkomma im Speicher)
const MAX_STEM_SECONDS = 600;
// Längste Spur, für die der Mixer angeboten wird (vier Spuren, die Mischung und die WAV-Datei liegen im Arbeitsspeicher)
const MAX_MIX_SECONDS = 360;
const noop = (): void => undefined;

export interface PlayerSystemDeps {
  webAudio: Pick<AudioContextProvider, "ac" | "audioMode">;
  files: {
    get(id: string): Promise<StoredFile | undefined | null>;
    del(id: string): Promise<void>;
  };
  settings: { get(): Record<string, unknown> };
  getSong: (id: string) => Promise<LibrarySong | null>;
  saveSong: (song: LibrarySong) => Promise<void>;
  persist(): unknown;
  detectBeats: BeatDetectionDeps["detectBeats"];
  nn: BeatDetectionDeps["nn"];
  models: Readonly<Record<string, NeuralModelInfo>>;
  formatBytes(bytes: number): string;
  removeModel(id: string): Promise<void>;
  /** Mixer für getrennte Spuren */
  mixer: {
    decode(blob: Blob): Promise<[Float32Array, Float32Array]>;
    makeBuffer(left: Float32Array, right: Float32Array): AudioBuffer;
    labels: Readonly<Record<string, string>>;
  };
  /** Spurtrennung (HTDemucs) */
  stems: {
    separate: StemControlDeps["separate"];
    model: StemControlDeps["model"];
    encode: StemControlDeps["encode"];
    names: StemControlDeps["names"];
    label: string;
    sizeBytes: number;
    note: string;
    removeModel(): Promise<void>;
    files: StemControlDeps["files"];
    uid(): string;
  };
}

interface ActivePlayer {
  engine: ReturnType<typeof createPlaybackEngine>;
  start(): void;
  dispose(): void;
}

export function createPlayerSystem(deps: PlayerSystemDeps) {
  let active: ActivePlayer | null = null;
  let stopSystem: (() => void) | null = null; // der laufende Player und sein Abbau
  let playerKey: string | null = null;
  let playerSongId: string | null = null;
  let playerPause: (() => void) | null = null;
  let playerPending: string | null = null;

  function hidePlayer(): void {
    if (stopSystem) {
      stopSystem();
      stopSystem = null;
    }
    playerKey = playerSongId = playerPause = null;
    if (active) {
      active.dispose();
      active = null;
    }
    $$(".deck").forEach((d) => d.remove());
    document.body.classList.remove("deck-open");
    const el = $("#player");
    el.hidden = true;
    el.innerHTML = "";
    document.body.classList.remove("has-player");
  }
  const pausePlayer = (): void => {
    if (playerPause) playerPause();
  };

  async function showPlayer(s: LibrarySong): Promise<void> {
    // Der Player läuft beim Wechsel zwischen Songs und Tabs weiter. Neu aufgebaut wird nur für einen anderen Song mit Backing Track.
    const trackIds = (s["tracks"] as string[] | undefined) || [];
    const key = s.id + ":" + trackIds.join(",");
    if (!trackIds.length || key === playerKey || key === playerPending) return;
    playerPending = key;
    const tracks: StoredFile[] = [];
    try {
      for (const id of trackIds) {
        const f = await deps.files.get(id);
        if (f) tracks.push(f);
      }
    } finally {
      if (playerPending === key) playerPending = null;
    }
    if (!tracks.length || key === playerKey) return;
    hidePlayer();
    playerKey = key;
    playerSongId = s.id;
    const el = $("#player");
    el.hidden = false;
    document.body.classList.add("has-player");

    const player = (active = buildPlayer(s, tracks, el));
    stopSystem = connectSystem(player, s);
    playerPause = () => player.engine.pause();
    player.start();
  }

  /** Alle Teile erzeugen und miteinander verbinden. Jede Abhängigkeit wird ausdrücklich übergeben. */
  function buildPlayer(
    song: LibrarySong,
    tracks: StoredFile[],
    el: HTMLElement,
  ): ActivePlayer {
    const state = createState(song as never, tracks as never);
    const data = createTrackData({
      state,
      getSong: deps.getSong as never,
      saveSong: deps.saveSong as never,
      persist: deps.persist,
    });
    const hooks = {
      notify: (m: string) => toast(m),
      playState: noop,
      sync: noop,
      rateChanged: noop,
      loopExited: noop,
      durationKnown: noop,
      audioStarted: () => void keepAwake(true),
    };
    const engine = createPlaybackEngine({
      audio: new Audio(),
      state,
      webAudio: deps.webAudio,
      hooks,
    });
    const quantOn = (): boolean => deps.settings.get()["quant"] !== false;
    const grid = makeGrid({
      md: data.meta,
      cur: engine.cur,
      quantOn,
      isDownbeat,
    });

    // die Ansichten brauchen die Steuerungen und umgekehrt: sie werden erst unten angelegt
    let compact!: CompactView;
    let deck!: DeckView;
    const changed = (): void => deck.render();
    const notify = (m: string): void => toast(m);
    const loops = createLoopControls({
      state,
      engine,
      grid,
      data,
      notify: toast,
      changed,
    });
    const gridActions = createGridActions({
      state,
      engine,
      grid,
      data,
      notify,
      changed,
    });
    const detection = createBeatDetection({
      state,
      grid,
      data,
      changed,
      progress: () => deck.progress(),
      notify: toast,
      saveSetting: save,
      settings: deps.settings,
      detectBeats: deps.detectBeats,
      decodeTrack,
      nn: deps.nn,
    });
    const actions = {
      loadTrack,
      openDeck: () => deck.open(),
      closed: () => compact.draw(),
    };
    const stemControl = createStemControl({
      state,
      notify: toast,
      changed,
      tracksChanged: () => compact.draw(),
      progress: () => deck.progress(),
      separate: deps.stems.separate,
      model: deps.stems.model,
      encode: deps.stems.encode,
      names: deps.stems.names,
      backingName: "Begleitung ohne Gesang",
      files: deps.stems.files,
      uid: deps.stems.uid,
      getSong: deps.getSong as never,
      saveSong: deps.saveSong as never,
      persist: deps.persist,
      maxSeconds: MAX_STEM_SECONDS,
      duration: () => engine.dur(),
    });
    const trackRemoval = createTrackRemoval({
      state,
      files: deps.files,
      getSong: deps.getSong as never,
      saveSong: deps.saveSong as never,
      persist: deps.persist,
      loadTrack,
      tracksChanged: () => compact.draw(),
    });
    const mixer = createMixer({
      state,
      decode: deps.mixer.decode,
      apply: (mix) => {
        if (!mix) engine.restoreSource();
        else
          engine.useMix(
            encodeWav(mix, 44100),
            deps.mixer.makeBuffer(mix[0], mix[1]),
          );
        return Promise.resolve();
      },
      changed: () => deck.render(),
      notify: toast,
      maxSeconds: MAX_MIX_SECONDS,
      duration: () => engine.dur(),
    });
    compact = createCompactView({ el, state, engine, actions });
    deck = createDeckView({
      state,
      engine,
      grid,
      data,
      loops,
      gridActions,
      detection,
      notify,
      actions,
      quantOn,
      settings: deps.settings,
      models: deps.models,
      formatBytes: deps.formatBytes,
      removeModel: deps.removeModel,
      mixer: {
        control: mixer,
        labels: deps.mixer.labels,
        maxMinutes: MAX_MIX_SECONDS / 60,
      },
      trackRemoval,
      stems: {
        control: stemControl,
        label: deps.stems.label,
        size: deps.formatBytes(deps.stems.sizeBytes),
        note: deps.stems.note,
        maxSeconds: MAX_STEM_SECONDS,
        removeModel: deps.stems.removeModel,
      },
    });

    // Rückmeldungen der Wiedergabe an die Ansichten (nach dem Abbau nicht mehr: sonst träfe ein später Ereignis-Rest den nächsten Player)
    const live = (fn: () => void) => (): void => {
      if (!state.gone) fn();
    };
    Object.assign(hooks, {
      playState: live(() => {
        compact.syncPlay();
        deck.sync();
      }),
      sync: live(() => deck.sync()),
      rateChanged: live(() => compact.syncRate()),
      loopExited: live(() => deck.render()),
      durationKnown: live(() => compact.syncDuration()),
    });

    /** Die gewählte Spur laden: Quelle einhängen, Loop zurücksetzen, dekodieren, Wellenform und Takt erkennen. */
    function loadTrack(): void {
      void mixer.disable(false); // eine andere Spur: die Mischung der vorigen gilt nicht mehr
      const track = currentTrack(state);
      if (!track.blob) return;
      engine.load(track.blob);
      state.A = state.B = null;
      state.loopOn = false;
      state.peaks = null;
      state.rounds = 0;
      compact.draw();
      const my = state.idx;
      decodeTrack(track.blob)
        .then(async (decoded) => {
          if (state.gone || my !== state.idx) return;
          state.peaks = decoded.peaks;
          resetOverview();
          deck.paint();
          if (
            decoded.buf &&
            decoded.buf.length * decoded.buf.numberOfChannels * 4 <=
              MAX_BUFFER_BYTES
          )
            engine.setBuffer(decoded.buf); // ab jetzt Wiedergabe über die Engine
          await detection.autoDetect(decoded, my);
        })
        .catch(() => {
          state.beatMsg = "Takt nicht erkannt";
          deck.render();
        });
    }

    let frame = 0;
    const tick = (): void => {
      if (state.gone) return;
      const t = engine.update();
      compact.update(t);
      deck.update(t);
      frame = requestAnimationFrame(tick);
    };
    return {
      engine,
      start() {
        loadTrack();
        frame = requestAnimationFrame(tick);
      },
      dispose() {
        cancelAnimationFrame(frame);
        engine.dispose();
      },
    };
  }

  /** An das System anbinden: Hintergrund und Sperrbildschirm. Gibt die Funktion zurück, die alles wieder abmeldet. */
  function connectSystem(
    { engine }: ActivePlayer,
    song: LibrarySong,
  ): () => void {
    // In den Hintergrund: die Schleife über Web Audio wird dort von iOS angehalten, das Audio-Element läuft weiter
    const onVisibility = (): void => {
      if (document.hidden) engine.toBackground();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const ms = "mediaSession" in navigator ? navigator.mediaSession : null;
    const actions = ["play", "pause", "seekbackward", "seekforward"] as const;
    if (ms) {
      try {
        // Titel und Tasten auf dem Sperrbildschirm und im Kontrollzentrum
        ms.metadata = new MediaMetadata({
          title: song.title || "OpenFret",
          artist: song.artist || "OpenFret",
        });
        ms.setActionHandler("play", () => engine.play());
        ms.setActionHandler("pause", () => engine.pause());
        ms.setActionHandler("seekbackward", () =>
          engine.seek(engine.cur() - 10),
        );
        ms.setActionHandler("seekforward", () =>
          engine.seek(engine.cur() + 10),
        );
      } catch {
        /* nicht überall unterstützt */
      }
    }
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (ms) {
        try {
          actions.forEach((k) => ms.setActionHandler(k, null));
          ms.metadata = null;
        } catch {
          /* nicht überall unterstützt */
        }
      }
    };
  }

  return {
    showPlayer,
    hidePlayer,
    pausePlayer,
    songId: (): string | null => playerSongId,
    key: (): string | null => playerKey,
  };
}
export type PlayerSystem = ReturnType<typeof createPlayerSystem>;
