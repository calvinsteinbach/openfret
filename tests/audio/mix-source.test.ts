import { describe, expect, it, vi } from "vitest";
import { createPlaybackEngine } from "../../src/audio/PlaybackEngine";

class FakeAudio extends EventTarget {
  paused = true;
  currentTime = 0;
  duration = Number.NaN;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  preload = "";
  srcs: string[] = [];
  set src(v: string) {
    this.srcs.push(v);
    this.duration = Number.NaN;
  }
  play(): Promise<void> {
    this.paused = false;
    return Promise.resolve();
  }
  pause(): void {
    this.paused = true;
  }
  loaded(duration: number): void {
    this.duration = duration;
    this.dispatchEvent(new Event("loadedmetadata"));
  }
}

function setup() {
  let n = 0;
  vi.stubGlobal("URL", {
    ...URL,
    createObjectURL: () => "blob:" + ++n,
    revokeObjectURL: vi.fn(),
  });
  const audio = new FakeAudio();
  const state = {
    A: null,
    B: null,
    loopOn: false,
    rounds: 0,
    rate: 1,
    gap: 0,
    train: false,
    gone: false,
  };
  const hooks = {
    notify: vi.fn(),
    playState: vi.fn(),
    sync: vi.fn(),
    rateChanged: vi.fn(),
    loopExited: vi.fn(),
    durationKnown: vi.fn(),
    audioStarted: vi.fn(),
  };
  const engine = createPlaybackEngine({
    audio: audio as unknown as HTMLAudioElement,
    state,
    webAudio: { ac: () => ({ currentTime: 0 }) as never, audioMode: vi.fn() },
    hooks,
  });
  return { audio, engine, state };
}

describe("Quelle austauschen (Mischung)", () => {
  it("behält Position und Spielzustand, sobald die neue Datei geladen ist", () => {
    const { audio, engine } = setup();
    engine.load(new Blob(["a"]));
    audio.loaded(100);
    audio.currentTime = 42;
    audio.paused = false;
    engine.useMix(new Blob(["mix"]), null);
    expect(audio.paused).toBe(true); // lädt gerade
    expect(audio.srcs).toHaveLength(2);
    audio.loaded(100);
    expect(audio.currentTime).toBe(42);
    expect(audio.paused).toBe(false);
  });
  it("bleibt pausiert, wenn vorher nichts lief", () => {
    const { audio, engine } = setup();
    engine.load(new Blob(["a"]));
    audio.loaded(100);
    engine.seek(10);
    engine.useMix(new Blob(["mix"]), null);
    audio.loaded(100);
    expect(audio.paused).toBe(true);
    expect(engine.cur()).toBe(10);
  });
  it("mehrere Austausche hintereinander setzen nur den letzten um", () => {
    const { audio, engine } = setup();
    engine.load(new Blob(["a"]));
    audio.loaded(100);
    audio.currentTime = 7;
    audio.paused = false;
    engine.useMix(new Blob(["m1"]), null);
    engine.useMix(new Blob(["m2"]), null);
    const plays = vi.spyOn(audio, "play");
    audio.loaded(100);
    expect(plays).toHaveBeenCalledTimes(1);
  });
  it("restoreSource lädt die ursprüngliche Datei wieder", () => {
    const { audio, engine } = setup();
    engine.load(new Blob(["a"]));
    audio.loaded(100);
    engine.useMix(new Blob(["mix"]), null);
    audio.loaded(100);
    engine.restoreSource();
    expect(audio.srcs).toHaveLength(3);
    audio.loaded(100);
    expect(audio.paused).toBe(true);
  });
  it("nach dem Abbau des Players passiert nichts mehr", () => {
    const { audio, engine, state } = setup();
    engine.load(new Blob(["a"]));
    audio.loaded(100);
    audio.paused = false;
    engine.useMix(new Blob(["mix"]), null);
    state.gone = true;
    const plays = vi.spyOn(audio, "play");
    audio.loaded(100);
    expect(plays).not.toHaveBeenCalled();
  });
});
