import { test } from 'vitest';
import assert from 'node:assert/strict';
import { MIN_LOOP, autoLoopRange, canLoop, computeLoopOut, dragMarker, enginePosition, pickMarker, resizedLoopEnd, setLoopIn, tapTempo, trainingRate } from '../../src/music/rhythm/loop-math.ts';

const gridOf = bpm => { const beat = 60 / bpm; return { has: true, snap: t => Math.round(t / beat) * beat, beatsFrom: (t, n) => t + n * beat, beatsBetween: (a, b) => (b - a) / beat }; };
const noGrid = { has: false };

test('canLoop: braucht IN und OUT und mehr als MIN_LOOP Abstand', () => {
  assert.equal(canLoop(null, 5), false);
  assert.equal(canLoop(1, null), false);
  assert.equal(canLoop(0, MIN_LOOP), false); // genau MIN_LOOP reicht nicht (0 und 0,1 sind exakt darstellbar)
  assert.equal(canLoop(1, 1.2), true);
  assert.equal(canLoop(0, 4), true); // 0 ist eine gültige Zeit
});

test('enginePosition: läuft linear und bleibt am Ende stehen', () => {
  assert.equal(enginePosition({ p0: 2, elapsed: 3, loop: null, dur: 60 }), 5);
  assert.equal(enginePosition({ p0: 58, elapsed: 5, loop: null, dur: 60 }), 60);
  assert.equal(enginePosition({ p0: 2, elapsed: -1, loop: null, dur: 60 }), 2); // negative Zeit zählt nicht
});

test('enginePosition: im Loop wird die Position gefaltet', () => {
  const loop = { a: 10, b: 14 };
  assert.equal(enginePosition({ p0: 12, elapsed: 1, loop, dur: 60 }), 13); // noch im Loop
  assert.equal(enginePosition({ p0: 12, elapsed: 3, loop, dur: 60 }), 11); // 15 -> eine Runde zurück
  assert.equal(enginePosition({ p0: 10, elapsed: 8.5, loop, dur: 60 }), 10.5); // zwei Runden
});

test('trainingRate: nur bei Training, unter 100 % und jede zweite Runde', () => {
  assert.equal(trainingRate(0.7, 2, true), 0.75);
  assert.equal(trainingRate(0.7, 1, true), null);
  assert.equal(trainingRate(0.7, 2, false), null);
  assert.equal(trainingRate(1, 2, true), null);
  assert.equal(trainingRate(0.98, 4, true), 1); // nie über 100 %
});

test('setLoopIn: OUT bleibt, wenn es hinter dem neuen IN liegt', () => {
  assert.deepEqual(setLoopIn({ t: 2, b: 6, loopOn: true }), { a: 2, b: 6, loopOn: true });
});

test('setLoopIn: OUT wird gelöscht und der Loop beendet, wenn IN dahinter oder zu nah landet', () => {
  assert.deepEqual(setLoopIn({ t: 7, b: 6, loopOn: true }), { a: 7, b: null, loopOn: false });
  assert.deepEqual(setLoopIn({ t: 5.95, b: 6, loopOn: true }), { a: 5.95, b: null, loopOn: false });
  assert.deepEqual(setLoopIn({ t: 3, b: null, loopOn: false }), { a: 3, b: null, loopOn: false });
});

test('computeLoopOut: Fehlermeldungen und Einrasten', () => {
  const q = t => Math.round(t);
  assert.deepEqual(computeLoopOut({ a: null, t: 5, quantize: q, grid: noGrid }), { error: 'Erst IN setzen' });
  assert.deepEqual(computeLoopOut({ a: 5, t: 5.05, quantize: q, grid: noGrid }), { error: 'OUT muss nach IN liegen' });
  assert.deepEqual(computeLoopOut({ a: 2, t: 6.4, quantize: q, grid: noGrid }), { b: 6 });
});

test('computeLoopOut: wird der Loop durch das Einrasten zu kurz, verlängert das Grid auf einen Beat', () => {
  const grid = gridOf(120); // Beat = 0,5 s
  const r = computeLoopOut({ a: 2, t: 2.2, quantize: () => 2, grid });
  assert.equal(r.b, 2.5);
});

test('autoLoopRange: am Grid auf den nächsten Beat, n Beats lang', () => {
  const r = autoLoopRange({ t: 2.3, n: 4, dur: 60, grid: gridOf(120) });
  assert.equal(r.a, 2.5);
  assert.equal(r.b, 4.5);
});

test('autoLoopRange: ohne Grid n Sekunden, begrenzt auf die Spurlänge', () => {
  assert.deepEqual(autoLoopRange({ t: 10, n: 4, dur: 60, grid: noGrid }), { a: 10, b: 14 });
  assert.deepEqual(autoLoopRange({ t: 58, n: 4, dur: 60, grid: noGrid }), { a: 58, b: 60 });
  assert.equal(autoLoopRange({ t: 59.9, n: 4, dur: 60, grid: noGrid }).a, 59.8); // Anfang bleibt 0,2 s vor dem Ende
});

test('resizedLoopEnd: halbieren und verdoppeln, mindestens MIN_LOOP lang, höchstens bis zum Ende', () => {
  assert.equal(resizedLoopEnd({ a: 2, b: 6, factor: 0.5, dur: 60, grid: noGrid }), 4);
  assert.equal(resizedLoopEnd({ a: 2, b: 6, factor: 2, dur: 60, grid: noGrid }), 10);
  assert.equal(resizedLoopEnd({ a: 2, b: 6, factor: 2, dur: 8, grid: noGrid }), 8);
  assert.equal(resizedLoopEnd({ a: 2, b: 2.15, factor: 0.1, dur: 60, grid: noGrid }), 2 + MIN_LOOP);
  assert.equal(resizedLoopEnd({ a: 2, b: 6, factor: 0.5, dur: 60, grid: gridOf(120) }), 4); // 4 s = 8 Beats -> 4 Beats = 2 s später
});

test('pickMarker: die nähere Marke innerhalb des Radius', () => {
  const o = { pxPerSec: 100 };
  assert.equal(pickMarker({ ...o, t: 5.1, a: 5, b: 9 }), 'A');
  assert.equal(pickMarker({ ...o, t: 8.9, a: 5, b: 9 }), 'B');
  assert.equal(pickMarker({ ...o, t: 7, a: 5, b: 9 }), null);
  assert.equal(pickMarker({ ...o, t: 5.05, a: 5, b: 5.2 }), 'A'); // beide nah: die nähere
  assert.equal(pickMarker({ ...o, t: 5.18, a: 5, b: 5.2 }), 'B');
  assert.equal(pickMarker({ ...o, t: 1, a: null, b: null }), null);
});

test('dragMarker: IN bleibt vor OUT, OUT hinter IN, beide im Bereich der Spur', () => {
  assert.deepEqual(dragMarker({ kind: 'A', t: 3, a: 2, b: 6, dur: 60 }), { a: 3, b: 6 });
  assert.equal(dragMarker({ kind: 'A', t: 9, a: 2, b: 6, dur: 60 }).a, 6 - MIN_LOOP);
  assert.equal(dragMarker({ kind: 'A', t: -4, a: 2, b: 6, dur: 60 }).a, 0);
  assert.equal(dragMarker({ kind: 'A', t: 9, a: 2, b: null, dur: 60 }).a, 9); // ohne OUT keine Obergrenze
  assert.equal(dragMarker({ kind: 'B', t: 1, a: 2, b: 6, dur: 60 }).b, 2 + MIN_LOOP);
  assert.equal(dragMarker({ kind: 'B', t: 99, a: 2, b: 6, dur: 60 }).b, 60);
});

test('tapTempo: erster Tap liefert noch kein Tempo, danach der Mittelwert', () => {
  let r = tapTempo({ taps: [], now: 1000 });
  assert.equal(r.bpm, null);
  r = tapTempo({ taps: r.taps, now: 1500 });
  assert.equal(r.bpm, 120);
  r = tapTempo({ taps: r.taps, now: 2000 });
  assert.equal(r.bpm, 120);
  assert.equal(r.taps.length, 3);
});

test('tapTempo: nach einer langen Pause beginnt es neu', () => {
  const r = tapTempo({ taps: [1000, 1500], now: 9000 });
  assert.deepEqual(r.taps, [9000]);
  assert.equal(r.bpm, null);
});

test('tapTempo: rundet auf eine Nachkommastelle', () => {
  assert.equal(tapTempo({ taps: [0], now: 487 }).bpm, 123.2);
});
