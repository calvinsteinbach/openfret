import { test } from 'vitest';
import assert from 'node:assert/strict';
import { metronomeHtml, pulseLabel, pulsesHtml, signatureSheetHtml, stepperHtml, tempoLines } from '../../src/features/metronome/html';
import { accentsOf, createSettings, groupsOf } from '../../src/features/metronome/model';

const vm = (metro = {}, extra = {}) => { const ms = createSettings({ bpm: 100, metro }); return { ms, groups: groupsOf(ms), accents: accentsOf(ms), groupOptions: undefined, running: false, again: false, ...extra }; };

test('Schläge: ein Knopf je Schlag, nach Gruppen zusammengefasst, mit Beschriftung', () => {
  const html = pulsesHtml([2, 2, 3], [3, 1, 2, 1, 2, 1, 1]);
  assert.equal((html.match(/class="mp /g) || []).length, 7);
  assert.equal((html.match(/class="mg"/g) || []).length, 3);
  assert.ok(html.includes('aria-label="Schlag 1, stark"'));
  assert.equal(pulseLabel(2, 0), 'Schlag 3, stumm');
});

test('Stepper zeigt den Wert zwischen Minus und Plus', () => {
  const h = stepperHtml('tre', 4);
  assert.ok(h.includes('data-st="tre-"') && h.includes('data-st="tre+"') && h.includes('<b class="num">4</b>'));
});

test('Start oder Stopp je nach Zustand', () => {
  assert.ok(metronomeHtml(vm()).includes('id="ss">Start<'));
  assert.ok(metronomeHtml(vm({}, { running: true })).includes('id="ss">Stopp<'));
});

test('Trainer- und Stumm-Zeilen erscheinen nur, wenn sie eingeschaltet sind', () => {
  const off = metronomeHtml(vm());
  assert.ok(!off.includes('Schritt (BPM)') && !off.includes('Takte spielen'));
  const on = metronomeHtml(vm({ trainer: { on: true, step: 3 }, mute: { on: true } }));
  assert.ok(on.includes('Schritt (BPM)') && on.includes('+3') && on.includes('Takte spielen'));
  assert.ok(on.includes('aria-checked="true"'));
});

test('Schrittweite zeigt das Vorzeichen nur bei positiven Werten', () => {
  assert.ok(metronomeHtml(vm({ trainer: { on: true, step: -2 } })).includes('<b class="num">-2</b>'));
});

test('Gruppen-Auswahl nur, wenn die Taktart mehrere Gruppierungen kennt; die aktuelle ist markiert', () => {
  assert.ok(!metronomeHtml(vm()).includes('id="gr"'));
  const html = metronomeHtml(vm({ num: 7, den: 8 }, { groupOptions: [[2, 2, 3], [3, 2, 2]] }));
  assert.ok(html.includes('data-g="2+2+3"') && html.includes('data-g="3+2+2"'));
  assert.equal((html.match(/chip on/g) || []).length, 1);
});

test('Unterteilung: genau eine Auswahl ist aktiv, Swing getrennt von den Teilungen', () => {
  const on = html => (html.match(/<button data-v="([^"]+)" class="on">/g) || []).length;
  assert.equal(on(metronomeHtml(vm({ swing: true }))) >= 1, true);
  assert.ok(metronomeHtml(vm({ swing: true })).match(/data-v="sw" class="on"/));
  assert.ok(metronomeHtml(vm({ swing: false, sub: 3 })).match(/data-v="3" class="on"/));
  assert.ok(!metronomeHtml(vm({ swing: true, sub: 3 })).match(/data-v="3" class="on"/));
});

test('Wiederholte Darstellung trägt die Klasse again', () => {
  assert.ok(metronomeHtml(vm({}, { again: true })).startsWith('<div class="metro again">'));
  assert.ok(metronomeHtml(vm()).startsWith('<div class="metro">'));
});

test('Tempozeilen: Schlageinheit, Wort und Tempobezeichnung', () => {
  const four = tempoLines(100, 4, 4);
  assert.ok(four.unit.includes('= 100') && four.unit.includes('Viertel'));
  assert.ok(four.name.includes('Andante') && four.name.includes('76 bis 108'));
  const six = tempoLines(100, 6, 8); // punktierte Viertel zählen mehr als ein Viertel
  assert.ok(six.unit.includes('punktierte Viertel'));
  assert.ok(tempoLines(300, 4, 4).name.includes('+')); // oberste Stufe ohne Obergrenze
});

test('Taktart-Blatt: aktuelle Taktart markiert, Nenner-Auswahl, Schlagzahl', () => {
  const ms = createSettings({ bpm: 100, metro: { num: 6, den: 8 } });
  const h = signatureSheetHtml(ms);
  assert.ok(h.includes('class="sig on" data-sg="6/8"'));
  assert.equal((h.match(/class="sig on"/g) || []).length, 1);
  assert.ok(h.includes('data-d="8" class="on"'));
  assert.ok(h.includes('<b class="num">6</b>'));
});

test('Tempo-Tasten: −5, −1, +1, +5 mit passendem Wert', () => {
  const h = metronomeHtml(vm());
  for (const [d, label] of [[-5, '−5'], [-1, '−1'], [1, '+1'], [5, '+5']]) assert.ok(h.includes(`<button class="btn" data-d="${d}">${label}</button>`), label);
});
