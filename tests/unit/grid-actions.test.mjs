import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createGridActions } from '../../src/features/player/grid-actions.ts';
import { makeGrid } from '../../src/music/rhythm/grid.ts';

// Echte Grid-Rechnung auf einer Attrappen-Meta, Wiedergabe und Speicher sind Attrappen.
function setup({ bpm = 0, off = 0, cur = 0, beats } = {}) {
  const meta = { bpm, off, cues: [null, null, null, null], auto: false }; if (beats) { meta.beats = beats; meta.downs = []; }
  let pos = cur, saved = 0, changed = 0, clock = 0; const notes = [];
  const state = { beatMsg: 'x' };
  const engine = { cur: () => pos };
  const data = { meta: () => meta, save: () => { saved++; } };
  const grid = makeGrid({ md: () => meta, cur: () => pos, quantOn: () => true });
  const a = createGridActions({ state, engine, grid, data, notify: m => notes.push(m), changed: () => { changed++; }, now: () => clock });
  return { a, meta, state, notes, at: t => { pos = t; }, time: ms => { clock = ms; }, get saved() { return saved; }, get changed() { return changed; } };
}

test('TAP: der erste Tap meldet nur, der zweite setzt das Tempo', () => {
  const t = setup({ cur: 3 });
  t.time(1000); t.a.tap();
  assert.deepEqual(t.notes, ['Weiter im Takt tippen']);
  assert.equal(t.saved, 0);
  t.time(1500); t.a.tap();
  assert.equal(t.meta.bpm, 120);
  assert.equal(t.meta.auto, false);
  assert.equal(t.meta.off, 3); // neues Grid: die Eins liegt an der Abspielposition
  assert.equal(t.saved, 1);
});

test('TAP: weitere Taps verfeinern das Tempo (die Zeitpunkte bleiben über das Neuzeichnen erhalten)', () => {
  const t = setup({ cur: 3 });
  t.time(0); t.a.tap(); t.time(500); t.a.tap(); t.time(1010); t.a.tap();
  assert.equal(t.meta.bpm, 118.8); // 2 Abstände in 1010 ms
  t.time(9000); t.a.tap(); // lange Pause: von vorn
  assert.equal(t.notes.at(-1), 'Weiter im Takt tippen');
});

test('TAP behält eine vorhandene Eins', () => {
  const t = setup({ bpm: 100, off: 1.25, cur: 3 });
  t.time(0); t.a.tap(); t.time(600); t.a.tap();
  assert.equal(t.meta.bpm, 100);
  assert.equal(t.meta.off, 1.25);
});

test('Verschieben: ohne Grid ein Hinweis, mit Grid um Millisekunden und als bearbeitet markiert', () => {
  const t = setup();
  t.a.shift(50);
  assert.equal(t.notes[0], 'Erst ein Grid setzen (TAP oder Erkennung)');
  assert.equal(t.saved, 0);

  const g = setup({ bpm: 120, off: 1 });
  g.a.shift(50);
  assert.equal(g.meta.off.toFixed(3), '1.050'); // 50 ms, nicht 500 und nicht 5
  assert.equal(g.saved, 1);
  g.a.shift(-1000);
  assert.equal(g.meta.off.toFixed(3), '0.050'); // 1,05 - 1,0
});

test('Verschieben markiert neuronale Gitter als bearbeitet', () => {
  const t = setup({ bpm: 120, off: 1 }); t.meta.auto = 'neuronal';
  t.a.shift(10);
  assert.equal(t.meta.auto, 'neuronal, bearbeitet');
});

test('Tempo ändern: ohne Grid beginnt es bei 120 an der Abspielposition', () => {
  const t = setup({ cur: 4 });
  t.a.nudgeBpm(1);
  assert.equal(t.meta.bpm, 121);
  assert.equal(t.saved, 1);
});

test('Halbieren und Verdoppeln brauchen ein Grid', () => {
  const t = setup(); t.a.scaleBpm(2);
  assert.equal(t.notes[0], 'Erst ein Grid setzen (TAP oder Erkennung)');
  const g = setup({ bpm: 100, off: 0 });
  g.a.scaleBpm(2); assert.equal(g.meta.bpm, 200);
  g.a.scaleBpm(0.5); assert.equal(g.meta.bpm, 100);
});

test('Eins hier: zwei Einstiege mit verschiedenen Hinweisen ohne Grid', () => {
  const t = setup();
  t.a.oneHere(); t.a.oneHereInSheet();
  assert.deepEqual(t.notes, ['Erst BPM tippen (TAP) oder erkennen', 'Erst ein Grid setzen (TAP oder Erkennung)']);
});

test('Eins hier beim festen Grid setzt den Versatz auf den nächsten Beat', () => {
  const t = setup({ bpm: 120, off: 1, cur: 2.3 });
  t.a.oneHere();
  assert.equal(t.meta.off, 2.5);
  assert.equal(t.notes.at(-1), 'Taktanfang gesetzt (4/4)');
});

test('Eins hier beim dynamischen Grid setzt die Taktanfänge im Vierer-Abstand', () => {
  const beats = Array.from({ length: 12 }, (_, i) => i * 0.5);
  const t = setup({ beats, cur: 1.0 });
  t.a.oneHere();
  assert.deepEqual(t.meta.downs, [1, 3, 5]); // Beat 2, 6, 10 (ab 1,0 s jeder vierte, vorwärts und rückwärts)
});

test('Löschen leert das Grid und die Meldung', () => {
  const t = setup({ bpm: 120, off: 1 }); t.meta.auto = 'klassisch';
  t.a.clear();
  assert.deepEqual([t.meta.bpm, t.meta.off, t.meta.auto, t.state.beatMsg], [0, 0, false, '']);
  assert.equal(t.saved, 1);
});

test('Ziehen: aus dem Zustand beim Anfassen heraus, nicht kumulativ', () => {
  const t = setup({ bpm: 120, off: 1 });
  const snap = t.a.snapshot();
  t.a.dragFrom(snap, 0.1); assert.equal(t.meta.off.toFixed(3), '1.100');
  t.a.dragFrom(snap, 0.1); assert.equal(t.meta.off.toFixed(3), '1.100'); // gleiche Strecke, gleiches Ergebnis
  t.a.dragFrom(snap, 0);   assert.equal(t.meta.off.toFixed(3), '1.000');
  assert.equal(t.saved, 0); // erst beim Loslassen speichern
  t.meta.auto = 'neuronal'; t.a.dragEnded();
  assert.equal(t.meta.auto, 'neuronal, bearbeitet');
  assert.equal(t.saved, 1);
});

test('Verschieben bleibt innerhalb eines Takts (2 s bei 120 BPM)', () => {
  const t = setup({ bpm: 120, off: 0.1 });
  t.a.shift(-200); // 0,1 - 0,2 = -0,1 -> 1,9
  assert.equal(t.meta.off.toFixed(3), '1.900');
});

test('Takt ändern: dynamisches Grid setzt die Taktanfänge neu, 4 entfernt die Angabe', () => {
  const beats = Array.from({ length: 13 }, (_, i) => i * 0.5);
  const t = setup({ bpm: 120, beats });
  t.meta.downs = [0, 2, 4, 6];
  t.meta.auto = 'neuronal';
  t.a.setBeatsPerBar(3);
  assert.equal(t.meta.bpb, 3);
  assert.deepEqual(t.meta.downs, [0, 1.5, 3, 4.5, 6]);
  assert.equal(t.meta.auto, 'neuronal, bearbeitet');
  assert.equal(t.saved, 1);
  t.a.setBeatsPerBar(4);
  assert.equal('bpb' in t.meta, false);
  assert.deepEqual(t.meta.downs, [0, 2, 4, 6]);
});

test('Takt ändern: ohne Grid nichts, ungültige Werte werden ignoriert', () => {
  const t = setup({});
  t.a.setBeatsPerBar(3);
  assert.equal(t.meta.bpb, undefined);
  const u = setup({ bpm: 100 });
  u.a.setBeatsPerBar(1); u.a.setBeatsPerBar(20);
  assert.equal(u.meta.bpb, undefined);
  assert.equal(u.saved, 0);
});

test('Eins hier meldet und rastet im gewählten Takt', () => {
  const beats = Array.from({ length: 13 }, (_, i) => i * 0.5);
  const t = setup({ bpm: 120, beats, cur: 1 });
  t.meta.bpb = 3;
  t.a.oneHere();
  assert.deepEqual(t.meta.downs, [1, 2.5, 4, 5.5]);
  assert.match(t.notes.at(-1), /3\/4/);
});
