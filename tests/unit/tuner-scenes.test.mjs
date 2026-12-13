import test from 'node:test';
import assert from 'node:assert/strict';
import { POLY_MID, POLY_ROWS, SINGLE_COLS, SINGLE_ROWS, polyColumns, polyScene, polySummary, singleScene } from '../../public/tuner/scenes.js';
import { createNeedle } from '../../public/tuner/needle-model.js';
import { glyphDots, LETTERS } from '../../public/tuner/glyphs.js';
import { polyColumnsHtml, stringsHtml, tunerHtml } from '../../public/tuner/html.js';
import { TUNINGS } from '../../public/tuner/tunings.js';

const lit = dots => dots.filter(d => d.col);
const string = (cents, seen = 1000) => ({ live: true, cents, seen });
const idle = { live: false, cents: 0, seen: 0 };

test('Polyphonic: Raster, Mittelzeile und Spaltenzahl', () => {
  assert.equal(polyColumns(6), 19);
  const s = polyScene({ count: 6, strings: [], wasOk: [], now: 0 });
  assert.deepEqual([s.cols, s.rows], [19, POLY_ROWS]);
  assert.equal(s.dots.filter(d => !d.col).length, 19 * POLY_ROWS);
  assert.equal(lit(s.dots).length, 19 + 12); // Mittelzeile plus zwei Punkte je Saite
  assert.ok(lit(s.dots).every(d => d.r === POLY_MID && d.a === .4));
});
test('Polyphonic: eine gestimmte Saite sitzt auf der Mittelzeile und bleibt in der Haltezone gestimmt', () => {
  const a = polyScene({ count: 6, strings: [string(2)], wasOk: [], now: 1000 });
  assert.deepEqual(a.ok, [true]);
  const mine = lit(a.dots).filter(d => d.a > .4);
  assert.equal(mine.length, 2); assert.ok(mine.every(d => d.r === POLY_MID && d.col === '#b9f43a'));
  assert.equal(polyScene({ count: 6, strings: [string(4.5)], wasOk: [true], now: 1000 }).ok[0], true);  // Haltezone
  assert.equal(polyScene({ count: 6, strings: [string(4.5)], wasOk: [false], now: 1000 }).ok[0], false);
});
test('Polyphonic: zu hohe Saite oben, zu tiefe unten, beide rot; nie auf der Mittelzeile', () => {
  const high = lit(polyScene({ count: 6, strings: [string(40)], wasOk: [], now: 1000 }).dots).filter(d => d.col === '#ff4a2e');
  const low = lit(polyScene({ count: 6, strings: [string(-40)], wasOk: [], now: 1000 }).dots).filter(d => d.col === '#ff4a2e');
  assert.ok(high[0].r < POLY_MID && low[0].r > POLY_MID);
  const nearHigh = lit(polyScene({ count: 6, strings: [string(4)], wasOk: [], now: 1000 }).dots).filter(d => d.col === '#ff4a2e');
  assert.ok(nearHigh[0].r < POLY_MID); // knapp daneben: eine Zeile neben der Mitte, nicht darauf
  const ends = lit(polyScene({ count: 6, strings: [string(500)], wasOk: [], now: 1000 }).dots).filter(d => d.col === '#ff4a2e');
  assert.equal(ends[0].r, 0);
});
test('Polyphonic: alte Messungen verblassen, aber nie ganz', () => {
  const alpha = now => lit(polyScene({ count: 6, strings: [string(40, 0)], wasOk: [], now }).dots).filter(d => d.col === '#ff4a2e')[0].a;
  assert.ok(alpha(0) > alpha(750) && alpha(750) > alpha(5000));
  assert.ok(alpha(1e9) > 0);
});
test('Polyphonic: stumme Saiten ändern die Haltezone nicht, die Eingabe bleibt unverändert', () => {
  const wasOk = [true, false]; const s = polyScene({ count: 2, strings: [idle, idle], wasOk, now: 0 });
  assert.deepEqual(s.ok, [true, false]); assert.notEqual(s.ok, wasOk); assert.deepEqual(wasOk, [true, false]);
});
test('Zusammenfassung: Klassen, Werte und Gesamttext', () => {
  const ok = [true, false, false];
  const r = polySummary([string(1), string(-12), idle], ok, 3);
  assert.deepEqual(r.columns.map(c => c.className), ['pcol ok', 'pcol near', 'pcol']);
  assert.deepEqual(r.columns.map(c => c.text), ['+1', '-12', '·']);
  assert.equal(r.status, 'Rot: noch nicht gestimmt. Höher heißt zu hoch.'); assert.equal(r.allTuned, false);
  assert.equal(polySummary([string(40)], [false], 1).columns[0].className, 'pcol far');
  assert.equal(polySummary([idle], [false], 1).status, 'Alle Saiten zusammen anschlagen');
  assert.equal(polySummary([], [], 0).allTuned, false);
  const all = polySummary([string(0), string(1)], [true, true], 2);
  assert.deepEqual([all.status, all.allTuned], ['Alle Saiten gestimmt ✓', true]);
});
test('Zusammenfassung: Saiten ohne Spalte zählen nicht mit', () => {
  const r = polySummary([string(0), string(0)], [true, true], 1);
  assert.equal(r.columns.length, 1); assert.equal(r.allTuned, true);
});

const needle = patch => ({ ...createNeedle(), note: 45, level: 1, disp: 0, cents: 0, ok: false, amp: 1, ...patch });
test('Chromatic: ohne Ton nur Raster und Pfeile', () => {
  const dots = singleScene(createNeedle(), { strobe: false, label: null });
  assert.equal(dots.filter(d => !d.col).length, SINGLE_COLS * SINGLE_ROWS);
  assert.equal(lit(dots).length, 8);
  assert.ok(lit(dots).slice(0, 4).every(d => d.a === .4));
});
test('Chromatic: Nadel wandert mit der Abweichung, bei Treffer leuchten Mittelspalte und -zeile', () => {
  const col = n => [...new Set(lit(singleScene(n, { strobe: false, label: 'A' })).filter(d => d.col === '#ff4a2e' && d.c < 18).map(d => d.c))];
  assert.deepEqual(col(needle({ disp: 0 })), [9]);
  assert.deepEqual(col(needle({ disp: 25 })), [13]);
  assert.deepEqual(col(needle({ disp: -25 })), [5]);
  assert.deepEqual(col(needle({ disp: 500 })), [17]); // begrenzt auf 8 Spalten
  const hit = lit(singleScene(needle({ ok: true }), { strobe: false, label: 'A' })).filter(d => d.col === '#4be36a');
  assert.ok(hit.some(d => d.r === 5 && d.c === 1) && hit.some(d => d.c === 9 && d.r === 8));
});
test('Chromatic: Strobe füllt von der Mitte bis zur Abweichung, bei Treffer steht er still', () => {
  const reds = n => lit(singleScene(n, { strobe: true, label: null })).filter(d => d.col === '#ff4a2e');
  const cols = new Set(reds(needle({ disp: 25 })).map(d => d.c));
  assert.ok([10, 11, 12, 13].every(c => cols.has(c)) && !cols.has(9) && !cols.has(14));
  assert.equal(reds(needle({ ok: true })).length, 0);
});
test('Chromatic: Notenbuchstabe und Vorzeichen als Punktschrift', () => {
  const red = label => lit(singleScene(needle({}), { strobe: false, label })).filter(d => d.col === '#ff4a2e' && d.c >= 19);
  assert.equal(red('A').length, glyphDots(LETTERS.A, 19, 2).length);
  assert.ok(red('F#').length > red('F').length);
  assert.ok(red('Bb').some(d => d.c >= 25) && !red('B').some(d => d.c >= 25));
  assert.equal(red(null).length, 0);
  assert.ok(red('H').length > 0);
});
test('Chromatic: zu leise Anzeige zeigt keine Messung', () => {
  assert.equal(lit(singleScene(needle({ level: .02 }), { strobe: false, label: 'A' })).length, 8);
  assert.equal(lit(singleScene(needle({ note: null }), { strobe: false, label: 'A' })).length, 8);
});
test('Punktschrift: Zeichen liegen innerhalb ihres Rasters', () => {
  for (const g of Object.values(LETTERS)) { const d = glyphDots(g, 0, 0); assert.ok(d.length > 5 && d.every(([c, r]) => c < 5 && r < 7)); }
});

test('HTML: Auswahl der Stimmung, Saiten und Spalten', () => {
  const h = tunerHtml('ukulele-lowg');
  assert.equal((h.match(/<option /g) || []).length, Object.keys(TUNINGS).length);
  assert.ok(h.includes('<option value="ukulele-lowg" selected>'));
  assert.equal((h.match(/ selected/g) || []).length, 1);
  assert.ok(h.includes('id="pcv"') && h.includes('id="pcs"') && h.includes('id="go"'));
  const label = pc => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][pc];
  assert.equal(stringsHtml(['E2', 'A2'], label), '<button data-m="40" data-i="0">E<small>E2</small></button><button data-m="45" data-i="1">A<small>A2</small></button>');
  assert.ok(polyColumnsHtml(['F#3'], label).includes('<button class="pn" data-m="54">F#<small>F#3</small></button>'));
  assert.equal(stringsHtml([], label), '');
});
test('HTML: Namen werden maskiert', () => {
  assert.ok(stringsHtml(['E2'], () => '<b>').includes('&lt;b&gt;'));
});

test('Polyphonic: knapp neben der Mitte rutscht eine Zeile weg, in Richtung der Abweichung', () => {
  const row = cents => lit(polyScene({ count: 1, strings: [string(cents)], wasOk: [], now: 1000 }).dots).filter(d => d.col === '#ff4a2e')[0].r;
  assert.equal(row(3.24), POLY_MID - 1); // zu hoch: oben
  assert.equal(row(-3.24), POLY_MID + 1); // zu tief: unten
});
test('Chromatic Strobe: schwache grüne Segmente erscheinen nur außerhalb des roten Bereichs, wo die Welle hoch genug ist', () => {
  const n = needle({ disp: 25, phase: .7 });
  const greens = lit(singleScene(n, { strobe: true, label: null })).filter(d => d.col === '#4be36a' && d.a < .2 && d.a > .1 && d.r >= 2 && d.r <= 8);
  const expected = [];
  for (let c = 1; c <= 17; c++) if (c < 9 || c > 13) for (let r = 2; r <= 8; r++) if (Math.sin(.7 + c * 1.1 + r * .75) > .55) expected.push(c + ',' + r);
  assert.deepEqual(greens.map(d => d.c + ',' + d.r).sort(), expected.sort());
});
