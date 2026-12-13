import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createLoopControls } from '../../src/features/player/loops.ts';

// Attrappen für Wiedergabe, Grid und Daten: so lassen sich die Bedienung und ihre Folgen ohne Browser prüfen.
function setup({ cur = 0, dur = 60, grid: gridOverride = {}, playing = false } = {}) {
  const calls = [], notes = [];
  let pos = cur, isPlaying = playing, saved = 0, changedCount = 0;
  const state = { A: null, B: null, loopOn: false, rounds: 0, idx: 0, tracks: [{ id: 't1' }], loops: [], meta: {} };
  const meta = { cues: [null, null, null, null] };
  const engine = {
    cur: () => pos, dur: () => dur, playing: () => isPlaying, play: () => { calls.push('play'); isPlaying = true; },
    seek: t => { calls.push(['seek', t]); pos = t; }, jump: t => { calls.push(['jump', t]); pos = t; },
    loopChanged: p => { calls.push(['loopChanged', p ? { parkIfPast: p(state.B ?? 0), parkIfBefore: p((state.A ?? 0) - 1) } : null]); },
  };
  const grid = { hasGrid: () => false, snap: t => t, qnt: t => t, beatsFrom: (t, n) => t + n, beatsBetween: (a, b) => b - a, ...gridOverride };
  const data = { meta: () => meta, loops: () => state.loops.filter(l => l.file === 't1'), save: async () => { saved++; } };
  const loops = createLoopControls({ state, engine, grid, data, notify: (m, ms, a) => notes.push({ m, ms, a }), changed: () => { changedCount++; } });
  return { state, engine, meta, loops, calls, notes, at: t => { pos = t; }, get saved() { return saved; }, get changedCount() { return changedCount; } };
}

test('IN setzt den Anfang, rastet ein und zeichnet das Deck neu', () => {
  const t = setup({ cur: 2.3, grid: { qnt: x => Math.round(x * 2) / 2 } });
  t.loops.loopIn();
  assert.equal(t.state.A, 2.5);
  assert.equal(t.changedCount, 1);
  assert.deepEqual(t.calls[0], ['loopChanged', null]);
});

test('IN hinter OUT beendet den Loop und löscht OUT', () => {
  const t = setup({ cur: 9 });
  Object.assign(t.state, { A: 2, B: 6, loopOn: true });
  t.loops.loopIn();
  assert.deepEqual([t.state.A, t.state.B, t.state.loopOn], [9, null, false]);
});

test('OUT ohne IN: Hinweis, nichts ändert sich', () => {
  const t = setup({ cur: 5 });
  t.loops.loopOut();
  assert.equal(t.notes[0].m, 'Erst IN setzen');
  assert.equal(t.state.B, null);
  assert.equal(t.changedCount, 0);
});

test('OUT vor IN: Hinweis', () => {
  const t = setup({ cur: 1 }); t.state.A = 4;
  t.loops.loopOut();
  assert.equal(t.notes[0].m, 'OUT muss nach IN liegen');
});

test('OUT setzt den Loop, springt zum Anfang und startet die Wiedergabe', () => {
  const t = setup({ cur: 6 }); t.state.A = 2;
  t.loops.loopOut();
  assert.deepEqual([t.state.A, t.state.B, t.state.loopOn, t.state.rounds], [2, 6, true, 0]);
  assert.deepEqual(t.calls, [['jump', 2], 'play']);
});

test('OUT startet nicht noch einmal, wenn schon gespielt wird', () => {
  const t = setup({ cur: 6, playing: true }); t.state.A = 2;
  t.loops.loopOut();
  assert.deepEqual(t.calls, [['jump', 2]]);
});

test('Reloop ohne Loop: Hinweis', () => {
  const t = setup();
  t.loops.reloop();
  assert.equal(t.notes[0].m, 'Erst IN und OUT setzen');
  assert.equal(t.state.loopOn, false);
});

test('Reloop schaltet um, setzt die Runden zurück, springt nur bei eingeschaltetem Loop zurück', () => {
  const t = setup(); Object.assign(t.state, { A: 2, B: 6, rounds: 4 });
  t.loops.reloop();
  assert.deepEqual([t.state.loopOn, t.state.rounds], [true, 0]);
  const park = t.calls.at(-1)[1];
  assert.equal(park.parkIfPast, true);   // hinter dem Ende: zurück zu IN
  assert.equal(park.parkIfBefore, true); // vor dem Anfang: auch
  t.loops.reloop();
  assert.equal(t.state.loopOn, false);
  assert.equal(t.calls.at(-1)[1].parkIfPast, false); // aus: kein Zurückspringen
});

test('Auto-Loop ohne Grid: n Sekunden ab hier, spielt an, wenn nichts läuft', () => {
  const t = setup({ cur: 10 });
  t.loops.autoLoop(4);
  assert.deepEqual([t.state.A, t.state.B, t.state.loopOn], [10, 14, true]);
  assert.ok(t.calls.includes('play'));
});

test('Auto-Loop am Grid rastet auf den nächsten Beat ein', () => {
  const grid = { hasGrid: () => true, snap: t => Math.round(t / 0.5) * 0.5, beatsFrom: (t, n) => t + n * 0.5 };
  const t = setup({ cur: 2.3, grid });
  t.loops.autoLoop(4);
  assert.deepEqual([t.state.A, t.state.B], [2.5, 4.5]);
});

test('Halbieren und Verdoppeln, ohne Loop passiert nichts', () => {
  const t = setup(); t.loops.resize(2);
  assert.equal(t.changedCount, 0);
  Object.assign(t.state, { A: 2, B: 6, loopOn: true });
  t.loops.resize(0.5); assert.equal(t.state.B, 4);
  t.loops.resize(2); assert.equal(t.state.B, 6);
});

test('Cues: setzen speichert die aktuelle Zeit, löschen leert, Springen spielt an', () => {
  const t = setup({ cur: 7.5 });
  t.loops.setCue(1);
  assert.equal(t.meta.cues[1], 7.5);
  assert.equal(t.saved, 1);
  assert.equal(t.loops.cueIsSet(1), true);
  assert.equal(t.loops.cueIsSet(0), false);
  t.at(0); t.loops.jumpToCue(1);
  assert.deepEqual(t.calls.slice(-2), [['seek', 7.5], 'play']);
  t.loops.clearCue(1);
  assert.equal(t.meta.cues[1], null);
  const before = t.saved; t.loops.clearCue(1); // schon leer: nichts speichern
  assert.equal(t.saved, before);
});

test('Loop speichern, laden und löschen mit Rückgängig', async () => {
  const t = setup(); Object.assign(t.state, { A: 1, B: 4, loopOn: false });
  await t.loops.saveLoop('Refrain');
  assert.equal(t.state.loops.length, 1);
  const [saved] = t.state.loops;
  assert.deepEqual([saved.name, saved.a, saved.b, saved.file], ['Refrain', 1, 4, 't1']);
  assert.equal(t.notes.at(-1).m, 'Loop gespeichert');

  Object.assign(t.state, { A: null, B: null });
  t.loops.recallLoop(saved.id);
  assert.deepEqual([t.state.A, t.state.B, t.state.loopOn], [1, 4, true]);
  assert.ok(t.calls.some(c => Array.isArray(c) && c[0] === 'seek' && c[1] === 1));

  await t.loops.deleteLoop(saved.id);
  assert.equal(t.state.loops.length, 0);
  const note = t.notes.at(-1);
  assert.equal(note.m, 'Loop „Refrain“ gelöscht');
  await note.a.fn(); // Rückgängig
  assert.equal(t.state.loops.length, 1);
  assert.equal(t.state.loops[0].name, 'Refrain');
});

test('unbekannte Loop-ID: nichts passiert', async () => {
  const t = setup();
  t.loops.recallLoop('gibt-es-nicht'); await t.loops.deleteLoop('gibt-es-nicht');
  assert.equal(t.changedCount, 0);
});
