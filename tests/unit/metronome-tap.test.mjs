import { test } from 'vitest';
import assert from 'node:assert/strict';
import { registerTap } from '../../src/features/metronome/tap';
import { createHoldRepeat } from '../../src/features/metronome/hold-repeat';

test('Tap: der erste Tipper liefert noch kein Tempo', () => {
  assert.deepEqual(registerTap([], 1000), { taps: [1000], bpm: null });
});

test('Tap: gleichmäßige Abstände ergeben das Tempo', () => {
  let r = registerTap([], 0);
  r = registerTap(r.taps, 500); assert.equal(r.bpm, 120);
  r = registerTap(r.taps, 1000); assert.equal(r.bpm, 120);
  r = registerTap(r.taps, 1600); assert.equal(Math.round(r.bpm * 10) / 10, Math.round(60000 / (1600 / 3) * 10) / 10);
});

test('Tap: nach mehr als 2,5 Sekunden Pause beginnt es von vorn', () => {
  const r = registerTap([0, 500], 3000);
  assert.deepEqual(r, { taps: [3000], bpm: null });
  assert.notEqual(registerTap([0, 500], 2499).bpm, null);
});

test('Tap: es zählen höchstens die letzten sechs Tipper', () => {
  let taps = [];
  for (let i = 0; i < 10; i++) taps = registerTap(taps, i * 300).taps; // alle liegen im Zeitfenster
  assert.equal(taps.length, 6);
  assert.deepEqual(taps, [1200, 1500, 1800, 2100, 2400, 2700]);
});

test('Tap: die Beschleunigung am Ende zählt, die alten Tipper fallen heraus', () => {
  const slow = registerTap([0, 500, 1000, 1500, 2000], 2200).bpm;
  const quick = registerTap([1000, 1500, 1800, 2000, 2200], 2400).bpm;
  assert.ok(quick > slow);
});

test('Tap: verändert die übergebene Liste nicht', () => {
  const taps = [0, 500]; registerTap(taps, 1000);
  assert.deepEqual(taps, [0, 500]);
});

// Zeitgeber-Attrappe: Aufgaben laufen erst, wenn die Zeit vorgestellt wird
function fakeTimers() {
  let now = 0, id = 0; const jobs = new Map();
  return {
    setTimer: (fn, ms) => { jobs.set(++id, { fn, at: now + ms }); return id; },
    clearTimer: i => jobs.delete(i),
    advance(ms) { const end = now + ms; for (;;) { const next = [...jobs].filter(([, j]) => j.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; jobs.delete(next[0]); now = next[1].at; next[1].fn(); } now = end; },
    pending: () => jobs.size,
  };
}

test('Halten: erst nach der Verzögerung, dann im Takt', () => {
  const t = fakeTimers(), steps = [];
  const hold = createHoldRepeat({ onStep: v => steps.push(v), ...t });
  hold.start(5);
  t.advance(419); assert.deepEqual(steps, []);
  t.advance(1); assert.deepEqual(steps, [5]);
  t.advance(160); assert.deepEqual(steps, [5, 5, 5]);
});

test('Halten: Loslassen beendet die Wiederholung und räumt den Zeitgeber auf', () => {
  const t = fakeTimers(), steps = [];
  const hold = createHoldRepeat({ onStep: v => steps.push(v), ...t });
  hold.start(-1); t.advance(500); hold.stop();
  const n = steps.length; t.advance(1000);
  assert.equal(steps.length, n);
  assert.equal(t.pending(), 0);
});

test('Halten: ein kurzer Klick ist ein eigener Schritt, ein langer nicht', () => {
  const t = fakeTimers();
  const hold = createHoldRepeat({ onStep: () => {}, ...t });
  hold.start(1); t.advance(100); hold.stop();
  assert.equal(hold.consumeRepeated(), false); // kurz: der Klick zählt selbst
  hold.start(1); t.advance(600); hold.stop();
  assert.equal(hold.consumeRepeated(), true);  // lang: schon wiederholt
  assert.equal(hold.consumeRepeated(), false); // nur einmal
});

test('Halten: erneutes Drücken startet sauber neu, ohne doppelte Zeitgeber', () => {
  const t = fakeTimers(), steps = [];
  const hold = createHoldRepeat({ onStep: v => steps.push(v), ...t });
  hold.start(1); hold.start(2);
  assert.equal(t.pending(), 1);
  t.advance(420); assert.deepEqual(steps, [2]);
});
