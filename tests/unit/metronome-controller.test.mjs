import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createController } from '../../src/features/metronome/controller';

// Attrappe der Klangquelle (Metronome aus audio.js) mit Aufzeichnung der Aufrufe
function setup({ saved = { bpm: 100 }, running = false } = {}) {
  const calls = [], writes = [];
  const engine = { running, bpm: 0, out: { gain: { value: 0 } }, volume: 0, start() { calls.push('start'); this.running = true; }, stop() { calls.push('stop'); this.running = false; },
    ensureOut() { calls.push('ensureOut'); }, click(t, l) { calls.push(['click', t, l]); } };
  let clock = 0;
  const ctl = createController({
    engine, load: () => saved, save: p => writes.push(p),
    audioClock: { unlock: () => calls.push('unlock'), now: () => 7 }, keepAwake: on => calls.push(['awake', on]), now: () => clock,
  });
  return { ctl, engine, calls, writes, setTime: t => { clock = t; } };
}

test('Änderungen werden gespeichert, auch Tempo, Schlagzahl und Unterteilung der App', () => {
  const t = setup();
  t.ctl.dispatch({ type: 'subdivision', value: 3 });
  const w = t.writes.at(-1);
  assert.deepEqual([w.bpm, w.beats, w.sub, w.metro.sub], [100, 4, 3, 3]);
});

test('Tempo wirkt auch während des Spielens sofort, übrige Änderungen gehen an die Klangquelle', () => {
  const t = setup({ running: true });
  t.ctl.dispatch({ type: 'bpm', value: 130 });
  assert.equal(t.engine.bpm, 130);
  t.ctl.dispatch({ type: 'signature', num: 3, den: 4 });
  assert.equal(t.engine.num, 3);
  assert.equal(t.engine.bpm, 130); // während des Spielens bestimmt es der Trainer, apply fasst es nicht an
});

test('apply setzt das Tempo nur, solange nichts läuft', () => {
  const t = setup(); t.engine.bpm = 50; t.ctl.apply(); assert.equal(t.engine.bpm, 100);
  const r = setup({ running: true }); r.engine.bpm = 50; r.ctl.apply(); assert.equal(r.engine.bpm, 50);
});

test('Lautstärke: speichern und sofort hörbar, ohne den Rest der Klangquelle neu zu setzen', () => {
  const t = setup();
  t.ctl.dispatch({ type: 'volume', value: .3 });
  assert.deepEqual([t.engine.volume, t.engine.out.gain.value], [.3, .3]);
  assert.equal(t.engine.num, undefined); // apply lief nicht
  assert.equal(t.writes.at(-1).metro.volume, .3);
});

test('Start und Stopp: Audio freischalten, Bildschirm wach halten, Tempo zurücksetzen', () => {
  const t = setup();
  assert.equal(t.ctl.toggleRun(), true);
  assert.deepEqual(t.calls, ['unlock', 'start', ['awake', true]]);
  t.engine.bpm = 140; // der Trainer hat das Tempo verändert
  assert.equal(t.ctl.toggleRun(), false);
  assert.equal(t.engine.bpm, 100);
  assert.deepEqual(t.calls.slice(-2), ['stop', ['awake', false]]);
});

test('Tap: der erste Tipper ändert nichts, danach wird das Tempo gesetzt und gespeichert', () => {
  const t = setup();
  t.setTime(0); assert.equal(t.ctl.tap(), null);
  assert.equal(t.writes.length, 0);
  t.setTime(600); assert.equal(t.ctl.tap(), 100);
  t.setTime(1100); assert.equal(t.ctl.tap(), 109); // (1100 − 0) / 2 = 550 ms
  assert.equal(t.ctl.settings().bpm, 109);
  assert.equal(t.writes.at(-1).bpm, 109);
});

test('Klang anspielen', () => {
  const t = setup();
  t.ctl.previewSound();
  assert.deepEqual(t.calls, ['unlock', 'ensureOut', ['click', 7.02, 3]]);
});

test('Betonung wird abgefragt', () => {
  const t = setup();
  assert.equal(t.ctl.accents()[0], 3);
  t.ctl.dispatch({ type: 'accent', index: 0 });
  assert.equal(t.ctl.accents()[0], 0);
});
