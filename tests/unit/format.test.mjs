import { test } from 'vitest';
import assert from 'node:assert/strict';
import { bpmLabel, ft, loopInfo, markEdited } from '../../src/features/player/format.ts';
import { clamp, esc, fmtTime } from '../../src/core/format.ts';

test('ft: Minuten, Sekunden und Zehntel', () => {
  assert.equal(ft(0), '0:00.0');
  assert.equal(ft(65.34), '1:05.3');
  assert.equal(ft(9.96), '0:10.0'); // rundet auf
  assert.equal(ft(-3), '0:00.0');
  assert.equal(ft(undefined), '0:00.0');
});

test('loopInfo: ohne Loop, mit Grid, ohne Grid, mit Runde', () => {
  assert.equal(loopInfo({ a: null, b: null, beat: 0.5, loopOn: false, rounds: 0 }), 'kein Loop');
  assert.equal(loopInfo({ a: 2, b: 6, beat: 0.5, loopOn: false, rounds: 0 }), '0:02.0 → 0:06.0 · 8 Beats');
  assert.equal(loopInfo({ a: 2, b: 5.75, beat: 0.5, loopOn: false, rounds: 0 }), '0:02.0 → 0:05.8 · 7.5 Beats');
  assert.equal(loopInfo({ a: 2, b: 6, beat: 0, loopOn: false, rounds: 0 }), '0:02.0 → 0:06.0 · 4.0 s');
  assert.equal(loopInfo({ a: 2, b: 6, beat: 0.5, loopOn: true, rounds: 3 }), '0:02.0 → 0:06.0 · 8 Beats · Runde 3');
  assert.equal(loopInfo({ a: 2, b: 6, beat: 0.5, loopOn: false, rounds: 3 }), '0:02.0 → 0:06.0 · 8 Beats'); // Runde nur im Loop
});

test('bpmLabel', () => {
  assert.equal(bpmLabel({ auto: false, running: false }), 'BPM');
  assert.equal(bpmLabel({ auto: 'klassisch', running: false }), 'BPM klassisch');
  assert.equal(bpmLabel({ auto: true, running: false }), 'BPM auto');
  assert.equal(bpmLabel({ auto: 'neuronal, bearbeitet', running: false }), 'BPM neuronal');
  assert.equal(bpmLabel({ auto: 'Netz', running: false }), 'BPM neuronal');
  assert.equal(bpmLabel({ auto: 'klassisch', running: true }), 'erkenne …');
});

test('markEdited: nur neuronale Gitter werden als bearbeitet markiert', () => {
  assert.equal(markEdited('neuronal'), 'neuronal, bearbeitet');
  assert.equal(markEdited('Netz'), 'neuronal, bearbeitet');
  assert.equal(markEdited('klassisch'), 'klassisch');
  assert.equal(markEdited(false), false);
});

test('util: clamp, fmtTime, esc', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(fmtTime(65), '1:05');
  assert.equal(fmtTime(Infinity), '0:00');
  assert.equal(esc('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  assert.equal(esc(null), '');
});
