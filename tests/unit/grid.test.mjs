import { test } from 'vitest';
import assert from 'node:assert/strict';
import { makeGrid } from '../../src/music/rhythm/grid.ts';
import { isDownbeat } from '../../src/music/rhythm/bar.ts';

// Ein Grid mit festem Tempo: 120 BPM, Eins bei 1,0 s. Oder ein dynamisches Grid mit eigenen Beat-Zeiten.
function fixed(bpm = 120, off = 1) { const m = { bpm, off }; let t = 0, q = true; const g = makeGrid({ md: () => m, cur: () => t, quantOn: () => q, isDownbeat }); return { g, m, at: v => { t = v; }, quant: v => { q = v; } }; }
function dynamic(beats, downs = []) { const m = { beats, downs, bpm: 0, off: 0 }; let t = 0; const g = makeGrid({ md: () => m, cur: () => t, quantOn: () => true, isDownbeat }); return { g, m, at: v => { t = v; } }; }

test('festes Grid: hasGrid, beat und dyn', () => {
  const { g } = fixed(120);
  assert.equal(g.hasGrid(), true);
  assert.equal(g.dyn(), false);
  assert.equal(g.beat(), 0.5);
});

test('ohne BPM gibt es kein Grid', () => {
  const { g } = fixed(0);
  assert.equal(g.hasGrid(), false);
  assert.equal(g.beat(), 0);
  assert.equal(g.snap(3.3), 3.3); // ohne Grid unverändert
});

test('snap rastet auf den nächsten Beat ein und nie vor Null', () => {
  const { g } = fixed(120, 1);
  assert.equal(g.snap(2.3), 2.5);
  assert.equal(g.snap(2.2), 2);
  assert.equal(g.snap(0.1), 0);
});

test('qnt rastet nur ein, wenn Einrasten an ist', () => {
  const f = fixed(120, 1);
  assert.equal(f.g.qnt(2.3), 2.5);
  f.quant(false);
  assert.equal(f.g.qnt(2.3), 2.3);
});

test('beatsFrom und beatsBetween beim festen Grid', () => {
  const { g } = fixed(120, 1);
  assert.equal(g.beatsFrom(2, 4), 4);
  assert.equal(g.beatsFrom(2, 0.5), 2.25);
  assert.equal(g.beatsBetween(2, 6), 8);
});

test('gridLines: Taktanfänge alle vier Beats', () => {
  const { g } = fixed(120, 1);
  const lines = g.gridLines(1, 4);
  assert.deepEqual(lines.map(l => l.t), [1, 1.5, 2, 2.5, 3, 3.5, 4]);
  assert.deepEqual(lines.map(l => l.bar), [true, false, false, false, true, false, false]);
});

test('shiftGrid verschiebt das Eins-Maß und bleibt im Takt', () => {
  const { g, m } = fixed(120, 1);
  g.shiftGrid(0.2);
  assert.equal(m.off.toFixed(3), '1.200');
  g.shiftGrid(-1.5); // Taktlänge 2 s: 1,2 - 1,5 = -0,3 -> 1,7
  assert.equal(m.off.toFixed(3), '1.700');
});

test('setBpmKeep: Tempo ändern, die Linie am Abspielkopf bleibt stehen', () => {
  const { g, m, at } = fixed(120, 1);
  at(3); // liegt auf einer Linie (1 + 4 * 0,5)
  g.setBpmKeep(60);
  assert.equal(m.bpm, 60);
  const line = m.off + Math.round((3 - m.off) / 1) * 1;
  assert.ok(Math.abs(line - 3) < 1e-6, 'Linie bei 3 s bleibt');
  assert.equal(m.auto, false);
});

test('setBpmKeep begrenzt auf 20 bis 300 BPM', () => {
  const { g, m } = fixed(120, 1);
  g.setBpmKeep(900); assert.equal(m.bpm, 300);
  g.setBpmKeep(1); assert.equal(m.bpm, 20);
});

test('dynamisches Grid: beat, snap, beatsFrom folgen den echten Beat-Zeiten', () => {
  const beats = [0, 0.5, 1.0, 1.4, 1.8, 2.3, 2.8, 3.2, 3.6, 4.1]; // 10 Beats mit schwankendem Tempo
  const { g, at } = dynamic(beats);
  assert.equal(g.dyn(), true);
  assert.equal(g.snap(1.3), 1.4);
  assert.equal(g.snap(1.15), 1.0);
  assert.ok(Math.abs(g.beatsFrom(1.0, 2) - 1.8) < 1e-9);
  at(1.6); assert.ok(Math.abs(g.beat() - 0.4) < 1e-9);
});

test('fitConst wandelt ein dynamisches Grid in ein festes um', () => {
  const beats = Array.from({ length: 20 }, (_, i) => 0.25 + i * 0.5);
  const { g, m } = dynamic(beats, [0.25]);
  g.fitConst();
  assert.equal(m.bpm, 120);
  assert.equal(m.beats, undefined);
  assert.equal(m.downs, undefined);
  assert.ok(Math.abs(m.off - 0.25) < 1e-6);
});

test('gridLines markiert jeden vierten Schlag ab der Eins als Taktanfang, auch davor (Auftakt)', () => {
  const { g } = fixed(120, 1); // Eins bei 1,0 s, Schlag alle 0,5 s
  const lines = g.gridLines(0, 4);
  assert.deepEqual(lines.map(l => l.t), [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]);
  assert.deepEqual(lines.map(l => l.bar), [false, false, true, false, false, false, true, false, false]);
});

test('gridLines mit Versatz 0: Takt bei 0, 2, 4 s', () => {
  const { g } = fixed(120, 0);
  assert.deepEqual(g.gridLines(0, 4).filter(l => l.bar).map(l => l.t), [0, 2, 4]);
});

test('Takt mit drei Schlägen: Taktanfänge im Dreierabstand, 4 bleibt der Standard', () => {
  const { g, m } = fixed(120, 0);
  assert.deepEqual(g.gridLines(0, 3.01).map(l => l.bar), [true, false, false, false, true, false, false]);
  m.bpb = 3;
  assert.deepEqual(g.gridLines(0, 3.01).map(l => l.bar), [true, false, false, true, false, false, true]);
  m.bpb = 4;
  assert.deepEqual(g.gridLines(0, 4.01).map(l => l.bar), [true, false, false, false, true, false, false, false, true]);
  delete m.bpb;
  assert.equal(g.gridLines(0, 2.01).filter(l => l.bar).length, 2);
});

test('Takt mit fünf Schlägen: die Verschiebung des Grids rechnet mit der Taktlänge', () => {
  const { g, m } = fixed(120, 0.2);
  m.bpb = 5;
  g.shiftGrid(3);
  assert.equal(Math.round(m.off * 1000) / 1000, 0.7); // (0,2 + 3) mod 2,5
});

test('ungültige Taktangaben fallen auf 4 zurück', () => {
  const { g, m } = fixed(120, 0);
  for (const bad of [0, 1, 13, 2.5, NaN, '3']) { m.bpb = bad; assert.equal(g.gridLines(0, 2.01).filter(l => l.bar).length, 2, String(bad)); }
});
