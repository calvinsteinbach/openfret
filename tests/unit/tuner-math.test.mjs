import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TUNING, TUNINGS, a4Offset, knownTuning, nameToMidi, stringFrequencies, tuningNotes } from '../../public/tuner/tunings.js';
import { evaluatePitch, isInTune, readout } from '../../public/tuner/pitch-goal.js';
import { advance, createNeedle, hear, PRESENT_MS } from '../../public/tuner/needle-model.js';

test('Töne: MIDI-Nummern mit Kreuz, b und tiefen Oktaven', () => {
  for (const [name, midi] of [['A4', 69], ['C4', 60], ['E2', 40], ['F#3', 54], ['Bb3', 58], ['E1', 28], ['C-1', 0], ['G9', 127]]) assert.equal(nameToMidi(name), midi, name);
  assert.equal(nameToMidi('D#4'), nameToMidi('Eb4'));
});
test('ungültige Töne werden abgelehnt', () => { for (const s of ['H2', 'E', '', 'e2', 'E22', 'E#']) assert.throws(() => nameToMidi(s), RangeError, s); });

test('alle Stimmungen sind lesbar und aufsteigend gestimmt (außer Ukulele mit hohem g)', () => {
  for (const [key, [label, notes]] of Object.entries(TUNINGS)) {
    assert.ok(label.length > 3, key);
    const midis = notes.map(nameToMidi);
    if (!key.startsWith('ukulele-standard') && key !== 'ukulele-d') assert.deepEqual(midis, [...midis].sort((a, b) => a - b), key);
  }
  assert.equal(TUNINGS.chromatic[1].length, 0);
});
test('Gitarre Standard und unbekannte Schlüssel', () => {
  assert.deepEqual(tuningNotes('guitar-standard'), ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
  assert.equal(knownTuning('guitar-dropd'), 'guitar-dropd');
  assert.equal(knownTuning('gibt-es-nicht'), DEFAULT_TUNING);
  assert.equal(knownTuning(undefined), DEFAULT_TUNING);
});
test('Sollfrequenzen folgen dem Kammerton', () => {
  const f = stringFrequencies(['A4', 'E2'], 440);
  assert.equal(f[0], 440); assert.ok(Math.abs(f[1] - 82.407) < .001);
  assert.ok(Math.abs(stringFrequencies(['A4'], 442)[0] - 442) < 1e-9);
});
test('Kammerton-Verschiebung: 440 gleich null, 442 etwas darunter', () => {
  assert.equal(a4Offset(440), 0);
  assert.ok(a4Offset(442) < 0 && a4Offset(442) > -.1);
  assert.ok(Math.abs(69 + a4Offset(442) - 69 + (12 * Math.log2(442 / 440))) < 1e-9);
});

const guitar = tuningNotes('guitar-standard').map(nameToMidi);
test('Zielton: die nächste Saite, Abweichung in Cent', () => {
  const r = evaluatePitch({ midi: 40.1, offset: 0, a4: 440, notes: guitar, target: null });
  assert.equal(r.goal, 40); assert.ok(Math.abs(r.cents - 10) < 1e-9); assert.ok(r.hz > 82 && r.hz < 83);
});
test('Zielton: von Hand gewählte Saite hat Vorrang, solange der Ton nah genug ist', () => {
  assert.equal(evaluatePitch({ midi: 45.2, offset: 0, a4: 440, notes: guitar, target: 45 }).goal, 45);
  assert.equal(evaluatePitch({ midi: 45.2, offset: 0, a4: 440, notes: guitar, target: 40 }).goal, 45); // weit weg: nächster Halbton
});
test('Zielton: chromatisch (ohne Saiten) rundet auf den Halbton', () => {
  const r = evaluatePitch({ midi: 60.3, offset: 0, a4: 440, notes: [], target: null });
  assert.equal(r.goal, 60); assert.ok(Math.abs(r.cents - 30) < 1e-9);
});
test('Abweichung wird auf ±50 Cent begrenzt, ab 1,5 Halbtönen gilt ein anderer Zielton', () => {
  const near = evaluatePitch({ midi: 64.9, offset: 0, a4: 440, notes: [64], target: 64 });
  assert.deepEqual([near.goal, near.cents], [64, 50]);
  const low = evaluatePitch({ midi: 63.2, offset: 0, a4: 440, notes: [64], target: 64 });
  assert.deepEqual([low.goal, low.cents], [64, -50]);
  assert.equal(evaluatePitch({ midi: 66, offset: 0, a4: 440, notes: [64], target: 64 }).goal, 66);
});
test('Kammerton: bei A4 = 442 ist ein Ton von 440 Hz gut 7,9 Cent zu tief für A4', () => {
  const r = evaluatePitch({ midi: 69, offset: a4Offset(442), a4: 442, notes: [], target: null });
  assert.equal(r.goal, 69);
  assert.ok(Math.abs(r.cents - (1200 * Math.log2(440 / 442))) < 1e-6);
  assert.ok(Math.abs(r.hz - 440) < 1e-9);
});
test('Haltezone: einmal gestimmt, bleibt gestimmt bis 5,5 Cent', () => {
  assert.equal(isInTune(3, false), true); assert.equal(isInTune(3.2, false), false); assert.equal(isInTune(5, true), true); assert.equal(isInTune(5.5, true), false); assert.equal(isInTune(-3.1, false), true);
});
test('Text unter der Anzeige', () => {
  assert.equal(readout({ hz: 110, cents: 3.4 }), '110.0 Hz · +3 Cent');
  assert.equal(readout({ hz: 98.04, cents: -12.6 }), '98.0 Hz · -13 Cent');
  assert.equal(readout({ hz: 440, cents: 0 }), '440.0 Hz · 0 Cent');
});

test('Nadel: der erste Ton springt sofort hin, der nächste läuft nach', () => {
  const a = hear(createNeedle(), { goal: 40, cents: 20, rms: .1 }, 1000);
  assert.deepEqual([a.note, a.cents, a.disp, a.seen], [40, 20, 20, 1000]);
  const b = hear(a, { goal: 40, cents: -10, rms: .1 }, 1100);
  assert.equal(b.disp, 20); assert.equal(b.cents, -10);
});
test('Nadel: Anzeige läuft auf die Abweichung zu, schneller bei längerem Bild', () => {
  let n = hear(createNeedle(), { goal: 40, cents: 0, rms: 0 }, 0); n = { ...n, disp: 20 };
  const slow = advance(n, .01, 10), fast = advance(n, .05, 10);
  assert.ok(slow.disp < 20 && slow.disp > 0 && fast.disp < slow.disp);
  assert.ok(advance(n, 10, 10).disp === 0); // sehr langes Bild: höchstens bis zum Ziel
});
test('Nadel: Helligkeit steigt bei Ton und fällt danach; nach der Stille verschwindet die Note', () => {
  let n = hear(createNeedle(), { goal: 40, cents: 2, rms: 1 }, 0);
  n = advance(n, .016, 100); assert.ok(n.level > 0 && n.amp > 0);
  const lit = n.level;
  n = advance(n, .016, PRESENT_MS + 100); assert.ok(n.level < lit && n.note === 40); // zu alt: leise, aber noch da
  for (let t = 1000; t < 6000; t += 16) n = advance(n, .016, t);
  assert.equal(n.note, null);
});
test('Nadel: Haltezone und Strobe-Phase', () => {
  let n = hear(createNeedle(), { goal: 40, cents: 4, rms: 0 }, 0);
  assert.equal(advance(n, .016, 10).ok, false);
  n = { ...n, cents: 4, ok: true }; assert.equal(advance(n, .016, 10).ok, true);
  assert.ok(Math.abs(advance({ ...n, phase: 1, cents: 10 }, .1, 10).phase - 1.5) < 1e-9);
});
test('Nadel: verändert den übergebenen Zustand nicht', () => {
  const n = createNeedle(), copy = { ...n }; advance(n, .016, 5); hear(n, { goal: 1, cents: 1, rms: 1 }, 1);
  assert.deepEqual(n, copy);
});

test('Nadel: Helligkeit folgt genau den Zeitkonstanten (schnell an, langsam aus)', () => {
  const on = advance(hear(createNeedle(), { goal: 40, cents: 0, rms: 0 }, 0), .01, 10); // dt · 25 = 0,25
  assert.ok(Math.abs(on.level - .25) < 1e-12);
  const fading = advance({ ...hear(createNeedle(), { goal: 40, cents: 0, rms: 0 }, 0), level: 1 }, .1, 10000); // zu alt: dt · 2,2 = 0,22
  assert.ok(Math.abs(fading.level - .78) < 1e-12);
  const amp = advance({ ...hear(createNeedle(), { goal: 40, cents: 0, rms: .05 }, 0), amp: 0 }, .05, 10); // Ziel min(1, 0,7), Schritt 0,4
  assert.ok(Math.abs(amp.amp - .28) < 1e-12);
});
