/**
 * OpenFret: Songbuch, Tabs, Akkorde, Stimmgerät und Metronom. Alles bleibt auf dem Gerät.
 * Hier steht die einzige Stelle, an der die Teile zusammengesteckt werden (Wurzel der Anwendung): Speicher, Klang,
 * KI, Bibliothek, Player, Ansichten und der Router.
 */
import { BEAT_THIS_MODELS, STEM_LABELS, STEM_MODELS, STEM_RATE } from "../ai";
import { encodeWav } from "../audio";
import { createChordsView, type ChordsData } from "../features/chords";
import { createMetronomeView, type ViewEngine } from "../features/metronome";
import { createMoreView } from "../features/settings";
import {
  PD_SONGS,
  createEditView,
  createImporter,
  createLibrary,
  createSongView,
  createSongsView,
  renderPdf,
} from "../features/songbook";
import { createTunerView } from "../features/tuner";
import {
  $,
  $$,
  applyTheme,
  esc,
  leave,
  main,
  renderTabs,
  setRoute,
  setTab,
  toast,
  useSettings,
} from "../ui";
import { createBrowserAi } from "./browser-ai";
import { createBrowserAudio } from "./browser-audio";
import { storage } from "./browser-storage";
import { createPlayerSystem } from "./player-system";

export interface AppOptions {
  /** Adresse des App-Ordners mit Schrägstrich am Ende (dort liegen samples/, ort/ und chords.json). */
  root: string;
  /** Angezeigte Version */
  version: string;
  /** Adressen der beiden Web Worker (mit Versionsnummer, damit nach Updates nichts Altes läuft) */
  beatsWorkerUrl: string;
  beatThisWorkerUrl: string;
  stemsWorkerUrl: string;
}

export function startApp(options: AppOptions): void {
  const { root, version } = options;
  useSettings(storage.settings);

  // ---------- Dienste ----------
  const audio = createBrowserAudio({ samplesUrl: root + "samples/guitar/" });
  const ai = createBrowserAi({
    baseUrl: root,
    beatsWorkerUrl: options.beatsWorkerUrl,
    beatThisWorkerUrl: options.beatThisWorkerUrl,
    stemsWorkerUrl: options.stemsWorkerUrl,
  });
  const lib = createLibrary({
    songs: storage.songs,
    builtin: PD_SONGS,
    loadChords: () =>
      fetch(root + "chords.json").then((r) => r.json() as Promise<unknown>),
  });
  const importer = createImporter({
    songs: storage.songs,
    files: storage.files,
    uid: storage.uid,
    persist: storage.persist,
  });
  const nnModels = ai.models;
  const player = createPlayerSystem({
    webAudio: { ac: audio.ac, audioMode: audio.audioMode },
    files: storage.files,
    settings: storage.settings,
    getSong: lib.getSong,
    saveSong: lib.saveSong,
    persist: storage.persist,
    detectBeats: (mono, sr) => ai.detectClassic(mono, sr),
    nn: {
      detect: (blob, id, onProgress) =>
        ai.beatThis.detect(blob, id, onProgress),
      download: (id, onProgress, signal) =>
        nnModels.download(id, onProgress, signal),
      has: (id) => nnModels.has(id),
    },
    models: BEAT_THIS_MODELS,
    formatBytes: (b) =>
      (b / 1048576).toFixed(b > 20e6 ? 0 : 1).replace(".", ",") + " MB",
    removeModel: (id) => nnModels.remove(id),
    mixer: {
      decode: (blob) => ai.decodeToStereo44k(blob),
      makeBuffer: (left, right) => {
        const buf = audio.ac().createBuffer(2, left.length, STEM_RATE);
        buf.copyToChannel(left as Float32Array<ArrayBuffer>, 0);
        buf.copyToChannel(right as Float32Array<ArrayBuffer>, 1);
        return buf;
      },
      labels: STEM_LABELS,
    },
    stems: {
      separate: (blob, onProgress) =>
        ai.stems.separate(blob, "htdemucs", (p, stage) => onProgress(p, stage)),
      model: {
        has: () => ai.stemModels.has("htdemucs"),
        download: (onProgress, signal) =>
          ai.stemModels.download("htdemucs", onProgress, signal),
      },
      encode: (channels) => encodeWav(channels, STEM_RATE),
      names: STEM_LABELS,
      label: STEM_MODELS.htdemucs.label,
      sizeBytes: STEM_MODELS.htdemucs.bytes,
      note: STEM_MODELS.htdemucs.note,
      removeModel: () => ai.stemModels.remove("htdemucs"),
      files: storage.files,
      uid: storage.uid,
    },
  });
  const chordDb = (): ChordsData | null => lib.chordDb() as ChordsData | null;

  // ---------- Ansichten ----------
  const songs = createSongsView({
    songs: storage.songs,
    files: storage.files,
    persist: storage.persist,
    library: lib.library,
    saveSong: lib.saveSong,
    importFiles: importer.importFiles,
    player: { hide: player.hidePlayer, songId: player.songId },
    storage: localStorage,
  });
  const views: Record<string, (...args: string[]) => unknown> = {
    songs: songs.viewSongs,
    song: createSongView({
      audio,
      songs: storage.songs,
      files: storage.files,
      uid: storage.uid,
      persist: storage.persist,
      getSong: lib.getSong,
      saveSong: lib.saveSong,
      chordDb,
      chordDbReady: lib.chordDbReady,
      renderPdf,
      player: {
        show: player.showPlayer,
        hide: player.hidePlayer,
        songId: player.songId,
      },
      markOpened: songs.markOpened,
      removeSong: songs.removeSong,
    }).viewSong,
    edit: createEditView({
      uid: storage.uid,
      persist: storage.persist,
      getSong: lib.getSong,
      saveSong: lib.saveSong,
    }),
    chords: createChordsView({
      audio,
      chordDb,
      chordDbReady: lib.chordDbReady,
    }),
    tuner: createTunerView({ audio }),
    metronome: createMetronomeView({
      createEngine: () => audio.createMetronome() as unknown as ViewEngine, // die Ansicht kennt Teile des Taktgebers, die dort privat sind
      audioClock: {
        unlock: () => void audio.ac(),
        now: () => audio.ac().currentTime,
      },
    }),
    more: createMoreView({
      version,
      models: BEAT_THIS_MODELS,
      nn: {
        has: (id) => nnModels.has(id),
        erase: (id) => nnModels.remove(id),
        download: (id, onProgress) => nnModels.download(id, onProgress),
        persisted: () => nnModels.persisted(),
      },
      songs: storage.songs,
      files: storage.files,
      usage: storage.usage,
      exportBackup: storage.exportBackup,
      importBackup: storage.importBackup,
      importSheet: songs.importSheet,
    }),
  };

  // ---------- Router ----------
  const TAB_OF: Record<string, string> = { song: "songs", edit: "songs" };
  async function route(): Promise<void> {
    leave();
    const [name = "", ...args] = (location.hash.replace(/^#\/?/, "") || "songs")
      .split("/")
      .map(decodeURIComponent);
    const known = Object.hasOwn(views, name);
    const fn = (known ? views[name] : views["songs"]) as (
      ...a: string[]
    ) => unknown;
    const tab = TAB_OF[name] || (known ? name : "songs");
    $$("#tabs a").forEach((a) =>
      a.classList.toggle("on", a.dataset["t"] === tab),
    );
    setTab(tab);
    if (name === "tuner") player.pausePlayer(); // Stimmgerät: Wiedergabe anhalten, sonst hört das Mikrofon den Track mit
    main.onclick = null;
    $$(".sheet-bg").forEach((x) => x.remove());
    main.innerHTML = "";
    window.scrollTo(0, 0);
    try {
      await fn(...args);
    } catch (e) {
      // statt eines leeren Bildschirms: Fehler zeigen und Neu laden anbieten
      console.error(e);
      main.innerHTML = `<div class="card" style="margin-top:18px;padding:16px"><b>Hier ist etwas schiefgegangen</b><p class="help" style="margin:8px 0 12px">${esc(String((e as Error | null)?.message || e))}</p><button class="btn pri" id="rl2">Neu laden</button></div>`;
      $("#rl2").onclick = () => location.reload();
    }
  }
  addEventListener(
    "scroll",
    () =>
      document
        .querySelector("header.top")
        ?.classList.toggle("scrolled", scrollY > 14),
    { passive: true },
  );

  // ---------- Start ----------
  applyTheme();
  renderTabs();
  setRoute(route);
  window.addEventListener("hashchange", () => void route());
  // Startscreen ausblenden, sobald die erste Ansicht steht (mindestens, bis die Saiten angezupft wurden)
  const hideSplash = (): void => {
    const sp = document.getElementById("splash");
    if (!sp || sp.dataset["out"]) return;
    sp.dataset["out"] = "1";
    const wait = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : Math.max(0, 3200 - performance.now());
    setTimeout(() => {
      sp.classList.add("out");
      setTimeout(() => sp.remove(), 520);
    }, wait);
  };
  setTimeout(hideSplash, 6000);
  void route().finally(hideSplash);
  setTimeout(() => audio.warm(), 400); // Gitarrenaufnahmen gleich nach dem Start im Hintergrund laden, damit der erste Anschlag sofort kommt
  window.addEventListener("of-audio-blocked", () =>
    toast(
      "Der Ton ist gerade gesperrt. Bitte noch einmal tippen, oder Klingelschalter und Lautstärke prüfen.",
      4000,
    ),
  );
  // Neue Version: nicht mehr mitten im Start neu laden, sondern anbieten
  window.addEventListener("of-update", () =>
    toast("Neue Version bereit", 12000, {
      label: "Neu laden",
      fn: () => location.reload(),
    }),
  );
}
