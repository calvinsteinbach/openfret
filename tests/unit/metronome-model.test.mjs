import { test } from 'vitest';
import assert from 'node:assert/strict';
import { ACCENT_NAMES, BPM_MAX, BPM_MIN, DEFAULTS, accentKey, accentsOf, clampBpm, createSettings, engineConfig, groupsOf, reduce } from '../../src/features/metronome/model';

const fresh = (patch = {}) => createSettings({ bpm: 100, ...patch });

test('Tempo wird gerundet und auf 20 bis 300 begrenzt', () => {
  assert.equal(clampBpm(100.4), 100);
  assert.equal(clampBpm(100.5), 101);
  assert.equal(clampBpm(5), BPM_MIN);
  assert.equal(clampBpm(999), BPM_MAX);
});

test('Einstellungen: Standardwerte, Altbestand (bpm, beats, sub) und gespeicherter Stand', () => {
  const a = createSettings({ bpm: 120 });
  assert.deepEqual([a.bpm, a.num, a.den, a.sub, a.sound], [120, 4, 4, 1, 'click']);
  const b = createSettings({ bpm: 80, beats: 3, sub: 2 });
  assert.deepEqual([b.num, b.sub], [3, 2]);
  const c = createSettings({ bpm: 80, beats: 3, metro: { num: 6, den: 8, trainer: { on: true } } });
  assert.deepEqual([c.num, c.den, c.trainer.on, c.trainer.step], [6, 8, true, 2]); // fehlende Felder kommen aus den Standardwerten
});

test('createSettings verändert weder die Standardwerte noch den gespeicherten Stand', () => {
  const saved = { bpm: 90, metro: { acc: { '4/4:1+1+1+1': [3, 1, 1, 1] }, trainer: { on: true } } };
  const a = createSettings(saved);
  reduce(a, { type: 'accent', index: 0 }); a.acc.x = [1]; a.trainer.step = 9; a.mute.play = 9;
  assert.deepEqual(saved.metro.acc, { '4/4:1+1+1+1': [3, 1, 1, 1] });
  assert.equal(DEFAULTS.trainer.step, 2);
  assert.equal(DEFAULTS.mute.play, 2);
});

test('Schlaggruppen: gewählte nur, wenn sie zur Taktlänge passen', () => {
  assert.deepEqual(groupsOf(fresh({ metro: { num: 7, den: 8, groups: [2, 2, 3] } })), [2, 2, 3]);
  const wrong = groupsOf(fresh({ metro: { num: 7, den: 8, groups: [3, 3] } })); // Summe 6, nicht 7: Standard
  assert.equal(wrong.reduce((x, y) => x + y, 0), 7);
});

test('Betonung: Standard, gemerkte Betonung je Taktart und Gruppierung', () => {
  const ms = fresh();
  assert.equal(accentKey(ms), '4/4:1+1+1+1');
  assert.equal(accentsOf(ms)[0], 3); // erster Schlag stark
  const changed = reduce(ms, { type: 'accent', index: 1 });
  assert.equal(accentsOf(changed)[1], (accentsOf(ms)[1] + 1) % 4);
  assert.equal(accentsOf(ms)[1], accentsOf(fresh())[1]); // das Original bleibt unverändert
  const other = reduce(changed, { type: 'signature', num: 3, den: 4 });
  assert.notEqual(accentKey(other), accentKey(changed)); // andere Taktart: eigene Betonung
  assert.equal(accentsOf(other).length, 3);
});

test('Betonung wechselt reihum von stumm bis stark', () => {
  let ms = fresh({ metro: { acc: { '4/4:1+1+1+1': [0, 1, 2, 3] } } });
  const seen = [];
  for (let i = 0; i < 5; i++) { ms = reduce(ms, { type: 'accent', index: 0 }); seen.push(accentsOf(ms)[0]); }
  assert.deepEqual(seen, [1, 2, 3, 0, 1]);
  assert.equal(ACCENT_NAMES.length, 4);
});

test('Gemerkte Betonung mit falscher Länge wird ignoriert', () => {
  assert.equal(accentsOf(fresh({ metro: { acc: { '4/4:1+1+1+1': [3, 3] } } })).length, 4);
});

test('Tempo setzen: begrenzt und gerundet', () => {
  assert.equal(reduce(fresh(), { type: 'bpm', value: 133.6 }).bpm, 134);
  assert.equal(reduce(fresh(), { type: 'bpm', value: 1 }).bpm, 20);
  assert.equal(reduce(fresh(), { type: 'bpm', value: 1000 }).bpm, 300);
});

test('Taktart setzen vergisst die gewählten Gruppen; Schlagzahl bleibt zwischen 1 und 24', () => {
  const g = reduce(fresh(), { type: 'groups', groups: [2, 2] });
  assert.deepEqual(g.groups, [2, 2]);
  assert.equal(reduce(g, { type: 'signature', num: 6, den: 8 }).groups, null);
  assert.equal(reduce(fresh(), { type: 'beats', delta: 1 }).num, 5);
  assert.equal(reduce(fresh({ metro: { num: 24 } }), { type: 'beats', delta: 1 }).num, 24);
  assert.equal(reduce(fresh({ metro: { num: 1 } }), { type: 'beats', delta: -1 }).num, 1);
  assert.equal(reduce(g, { type: 'beats', delta: 1 }).groups, null);
});

test('Unterteilung: Swing und Teilung schließen sich aus', () => {
  const sw = reduce(fresh(), { type: 'subdivision', value: 'sw' });
  assert.equal(sw.swing, true);
  assert.equal(engineConfig(sw).sub, 2);
  const triplet = reduce(sw, { type: 'subdivision', value: 3 });
  assert.deepEqual([triplet.swing, triplet.sub], [false, 3]);
});

test('Tempo-Trainer einschalten schlägt ein Ziel über dem Tempo vor, nur wenn nötig', () => {
  const low = reduce(fresh({ bpm: 100, metro: { trainer: { target: 90 } } }), { type: 'toggleTrainer' });
  assert.deepEqual([low.trainer.on, low.trainer.target], [true, 130]);
  const ok = reduce(fresh({ bpm: 100, metro: { trainer: { target: 150 } } }), { type: 'toggleTrainer' });
  assert.equal(ok.trainer.target, 150);
  const near = reduce(fresh({ bpm: 290, metro: { trainer: { target: 100 } } }), { type: 'toggleTrainer' });
  assert.equal(near.trainer.target, 300);
  const off = reduce(low, { type: 'toggleTrainer' });
  assert.deepEqual([off.trainer.on, off.trainer.target], [false, 130]); // Ausschalten ändert das Ziel nicht
});

test('Stepper: Grenzen und Sprung über null beim Schritt', () => {
  const step = (ms, id, dir) => reduce(ms, { type: 'step', id, dir });
  const t = fresh({ metro: { trainer: { step: 1 } } });
  assert.equal(step(t, 'trs', -1).trainer.step, -1); // 0 BPM wird übersprungen
  assert.equal(step(fresh({ metro: { trainer: { step: -1 } } }), 'trs', 1).trainer.step, 1);
  assert.equal(step(fresh({ metro: { trainer: { step: 20 } } }), 'trs', 1).trainer.step, 20);
  assert.equal(step(fresh({ metro: { trainer: { step: -20 } } }), 'trs', -1).trainer.step, -20);
  assert.equal(step(fresh({ metro: { trainer: { every: 32 } } }), 'tre', 1).trainer.every, 32);
  assert.equal(step(fresh({ metro: { trainer: { every: 1 } } }), 'tre', -1).trainer.every, 1);
  assert.equal(step(fresh({ metro: { trainer: { target: 140 } } }), 'trt', 1).trainer.target, 145); // 5 BPM je Klick
  assert.equal(step(fresh({ metro: { trainer: { target: 298 } } }), 'trt', 1).trainer.target, 300);
  assert.equal(step(fresh({ metro: { trainer: { target: 22 } } }), 'trt', -1).trainer.target, 20);
  assert.equal(step(fresh({ metro: { mute: { play: 16 } } }), 'mup', 1).mute.play, 16);
  assert.equal(step(fresh({ metro: { mute: { mute: 1 } } }), 'mum', -1).mute.mute, 1);
});

test('Stepper: das Ergebnis enthält nur Einstellungen, nichts Zusätzliches', () => {
  const before = Object.keys(fresh()).sort();
  assert.deepEqual(Object.keys(reduce(fresh(), { type: 'step', id: 'tre', dir: 1 })).sort(), before);
});

test('unbekannte Änderung und unbekannter Stepper werden abgelehnt', () => {
  assert.throws(() => reduce(fresh(), { type: 'gibt-es-nicht' }), RangeError);
  assert.throws(() => reduce(fresh(), { type: 'step', id: 'x', dir: 1 }), RangeError);
});

test('reduce verändert die Eingabe nicht', () => {
  const ms = fresh(); const copy = structuredClone(ms);
  for (const a of [{ type: 'bpm', value: 150 }, { type: 'accent', index: 2 }, { type: 'toggleMute' }, { type: 'step', id: 'mup', dir: 1 }, { type: 'sound', value: 'wood' }, { type: 'volume', value: .3 }, { type: 'countIn', value: 2 }])
    reduce(ms, a);
  assert.deepEqual(ms, copy);
});

test('Einstellung der Klangquelle enthält Gruppen, Betonung und Kopien der Untereinstellungen', () => {
  const ms = fresh({ metro: { num: 6, den: 8 } });
  const cfg = engineConfig(ms);
  assert.deepEqual([cfg.num, cfg.den, cfg.sub, cfg.volume], [6, 8, 1, .8]);
  assert.equal(cfg.accents.length, 6);
  assert.notEqual(cfg.trainer, ms.trainer);
});
