// Gemeinsames Szenario für den Wiedergabe-Motor: Attrappen für Audio-Kontext und Audio-Element, ein festes Drehbuch,
// und eine Aufzeichnung dessen, was von außen sichtbar ist. Der alte Code (JavaScript) und der neue (TypeScript) laufen
// durch dasselbe Drehbuch, die Aufzeichnungen müssen gleich sein.

/** Audio-Element-Attrappe: Zeit läuft nur, wenn man sie mit advance() weiterstellt. */
class FakeAudio extends EventTarget {
  constructor(log) {
    super(); this.log = log; this.paused = true; this._t = 0; this.duration = NaN; this.playbackRate = 1; this.defaultPlaybackRate = 1;
    this.preload = ''; this.preservesPitch = false; this._src = '';
  }
  get currentTime() { return this._t; }
  set currentTime(v) { this._t = v; this.log.push(['el.currentTime', +v.toFixed(3)]); }
  get src() { return this._src; }
  set src(v) { this._src = v; this.log.push(['el.src']); }
  play() { this.paused = false; this.log.push(['el.play']); this.dispatchEvent(new Event('play')); this.dispatchEvent(new Event('playing')); return Promise.resolve(); }
  pause() { if (this.paused) return; this.paused = true; this.log.push(['el.pause']); this.dispatchEvent(new Event('pause')); }
}

export function createFakes() {
  const log = [];
  let now = 0;
  const ctx = {
    get currentTime() { return now; }, state: 'running', onstatechange: null, destination: { id: 'dest' },
    resume: async () => { log.push(['ctx.resume']); },
    createBufferSource() {
      const src = { loop: false, loopStart: 0, loopEnd: 0, buffer: null, onended: null,
        connect() { return src; }, disconnect() {},
        start(when, offset) { log.push(['src.start', +when.toFixed(3), +offset.toFixed(3), src.loop, +src.loopStart.toFixed(3), +src.loopEnd.toFixed(3)]); },
        stop() { log.push(['src.stop']); } };
      return src;
    },
  };
  const audio = new FakeAudio(log);
  return {
    log, ctx, audio,
    advance(ms) { now += ms / 1000; if (!audio.paused) audio._t += (ms / 1000) * audio.playbackRate; },
    get now() { return now; },
  };
}

/** Das Drehbuch. make(env) liefert die Motor-Fabrik des zu prüfenden Codes. */
export async function runScenario(createEngine, { timers }) {
  const f = createFakes();
  const hookLog = [];
  const hooks = {};
  for (const k of ['notify', 'playState', 'sync', 'rateChanged', 'loopExited', 'durationKnown', 'audioStarted']) hooks[k] = (...a) => hookLog.push([k, ...a]);
  const state = { A: null, B: null, loopOn: false, rounds: 0, rate: 1, gap: 0, train: false, gone: false };
  const modes = [];
  const engine = createEngine({ audio: f.audio, state, webAudio: { ac: () => f.ctx, audioMode: m => modes.push(m) }, hooks });
  const trace = [];
  const snap = label => {
    const t = engine.update();
    trace.push({ label, cur: +t.toFixed(3), playing: engine.playing(), dur: engine.dur(), A: state.A, B: state.B, loopOn: state.loopOn, rounds: state.rounds, rate: state.rate,
      hooks: hookLog.splice(0), ops: f.log.splice(0), modes: modes.splice(0) });
  };
  const run = async ms => { for (let i = 0; i < ms / 100; i++) { f.advance(100); await timers.advance(100); engine.update(); } };
  const buffer = { duration: 30 };

  engine.load(new Blob(['x'], { type: 'audio/wav' })); f.audio.duration = 30; f.audio.dispatchEvent(new Event('loadedmetadata')); snap('geladen');
  engine.play(); await run(500); snap('Element spielt vor dem Puffer');
  engine.setBuffer(buffer); snap('Puffer da: wechselt zur Engine');
  await run(2000); snap('Engine spielt 2 s');
  engine.seek(10); await run(1000); snap('Sprung auf 10 s');
  state.A = 5; state.B = 8; state.loopOn = true; engine.loopChanged(); snap('Loop 5 bis 8 gesetzt, Position dahinter');
  await run(7000); snap('7 s im Loop');
  engine.seek(20); snap('Sprung aus dem Loop heraus');
  engine.pause(); snap('Pause'); engine.toggle(); await run(500); snap('toggle spielt');
  state.A = 12; state.B = 14; state.loopOn = true; engine.loopChanged(); await run(500); snap('Loop 12 bis 14 neu');
  state.B = 16; engine.loopChanged(); await run(300); snap('OUT verschoben');
  engine.jump(13); await run(300); snap('jump im Loop');
  state.train = true; engine.setRate(0.75); snap('Tempo 75 %: Audio-Element');
  await run(6000); snap('Element läuft Runden');
  state.gap = 1; await run(5000); snap('mit Pause zwischen den Runden');
  state.gap = 0; state.train = false; engine.setRate(1); await run(500); snap('Tempo 100 % zurück');
  engine.toBackground(); snap('Hintergrund');
  engine.pause(); engine.seek(29.5); engine.play(); await run(1500); snap('Ende erreicht');
  state.loopOn = false; engine.setRate(0.5); engine.setRate(3); snap('Tempo begrenzt');
  engine.dispose(); snap('abgebaut');
  return trace;
}
