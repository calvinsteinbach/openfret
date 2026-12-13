import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS, applyAction, createViewState, prefsOf } from '../../public/song/view-state.js';
import { createSpelling, songKeyRoot, usesGermanH } from '../../public/song/spelling.js';
import { createAutoScroll, pixelsPerSecond } from '../../public/song/auto-scroll.js';

const settings = { fontSize: 16, instrument: 'guitar' };
const fresh = (song = {}, fileCapo) => createViewState(song, settings, fileCapo);
const act = (st, ...actions) => actions.reduce((s, a) => applyAction(s, a).st, st);

test('Anfangszustand: Vorgaben des Songs vor den Einstellungen der App', () => {
  const a = fresh();
  assert.deepEqual([a.transpose, a.capo, a.font, a.speed, a.inst, a.instrument, a.chords], [0, 0, 16, 3, 'guitar', undefined, true]);
  const b = fresh({ transpose: -2, capo: 4, speed: 7, instrument: 'ukulele' });
  assert.deepEqual([b.transpose, b.capo, b.speed, b.inst, b.instrument], [-2, 4, 7, 'ukulele', 'ukulele']);
});
test('Capo: gespeichertes vor dem aus der Datei; ein gespeichertes Capo 0 gilt', () => {
  assert.equal(fresh({}, 3).capo, 3);
  assert.equal(fresh({ capo: 2 }, 3).capo, 2);
  assert.equal(fresh({ capo: 0 }, 3).capo, 0);
  assert.equal(fresh({ capo: null }, 3).capo, 3);
  assert.equal(fresh({}, undefined).capo, 0);
});

test('Tonhöhe: ±1, springt hinter ±11 auf 0', () => {
  assert.equal(act(fresh(), 't+').transpose, 1);
  assert.equal(act(fresh(), 't-').transpose, -1);
  assert.equal(act(fresh({ transpose: 11 }), 't+').transpose, 0);
  assert.equal(act(fresh({ transpose: -11 }), 't-').transpose, 0);
  assert.equal(act(fresh({ transpose: 10 }), 't+').transpose, 11);
  assert.equal(LIMITS.transpose, 11);
});
test('Capo: zwischen 0 und 11', () => {
  assert.equal(act(fresh(), 'c-').capo, 0);
  assert.equal(act(fresh({ capo: 11 }), 'c+').capo, 11);
  assert.equal(act(fresh({ capo: 5 }), 'c+').capo, 6);
});
test('Scroll-Tempo zwischen 1 und 10, Schrift zwischen 11 und 30', () => {
  assert.equal(act(fresh({ speed: 1 }), 's-').speed, 1);
  assert.equal(act(fresh({ speed: 10 }), 's+').speed, 10);
  assert.equal(act(fresh({}), 's+', 's+').speed, 5);
  assert.equal(applyAction(fresh(), 'f+').st.font, 17);
  assert.equal(applyAction({ ...fresh(), font: 11 }, 'f-').st.font, 11);
  assert.equal(applyAction({ ...fresh(), font: 30 }, 'f+').st.font, 30);
});
test('Nur eine Änderung der Schrift gehört in die Einstellungen der App', () => {
  assert.equal(applyAction(fresh(), 'f+').fontChanged, true);
  for (const a of ['t+', 'c+', 's+', 'ig', 'iu', 'hc']) assert.equal(applyAction(fresh(), a).fontChanged, false, a);
});
test('Instrument und Akkord-Schalter', () => {
  const u = act(fresh(), 'iu'); assert.deepEqual([u.inst, u.instrument], ['ukulele', 'ukulele']);
  assert.deepEqual([act(u, 'ig').inst, act(u, 'ig').instrument], ['guitar', 'guitar']);
  assert.equal(act(fresh(), 'hc').chords, false); assert.equal(act(fresh(), 'hc', 'hc').chords, true);
});
test('Ohne ausdrückliche Wahl bleibt das gespeicherte Instrument leer', () => {
  assert.equal(prefsOf(act(fresh(), 't+')).instrument, undefined);
  assert.equal(prefsOf(act(fresh(), 'iu')).instrument, 'ukulele');
});
test('Gespeichert werden Tonhöhe, Capo, Tempo und Instrument, sonst nichts', () => {
  assert.deepEqual(prefsOf(fresh({ transpose: 2, capo: 1, speed: 4 })), { transpose: 2, capo: 1, speed: 4, instrument: undefined });
});
test('Unbekannte Bedienung wird abgelehnt; der Zustand bleibt unverändert', () => {
  assert.throws(() => applyAction(fresh(), 'x'), RangeError);
  const st = fresh(), copy = { ...st }; applyAction(st, 't+'); assert.deepEqual(st, copy);
});

test('Tonart: Dur, Moll als paralleles Dur, ersatzweise der erste Akkord', () => {
  assert.equal(songKeyRoot({ key: 'C' }, []), 0);
  assert.equal(songKeyRoot({ key: 'Am' }, []), 9 + 3);
  assert.equal(songKeyRoot({ key: 'Amaj7' }, []), 9);
  assert.equal(songKeyRoot({}, ['Em', 'G']), 4 + 3);
  assert.equal(songKeyRoot({}, ['G']), 7);
  assert.equal(songKeyRoot({}, []), 0);
  assert.equal(songKeyRoot({ key: 'ungültig' }, []), 0);
});
test('Deutsches H im Text erkennen', () => {
  for (const t of ['[H7]', 'H', 'Am H7 E', '(Hm)', 'x\nHmaj7 y']) assert.equal(usesGermanH(t), true, t);
  for (const t of ['Hallo Welt', 'Haus', '[Bm]', '', undefined]) assert.equal(usesGermanH(t), false, String(t));
});
test('Schreibweise: Transponieren und Capo verschieben, die Tonart nur das Transponieren', () => {
  const spell = createSpelling({ keyRoot: 0, german: false, germanIn: false });
  const st = { transpose: 2, capo: 0 };
  assert.equal(spell.show('C', st), 'D');
  assert.equal(spell.show('C', { transpose: 2, capo: 2 }), 'C'); // Capo gleicht aus: gegriffen wie im Original
  assert.equal(spell.keyName('C', { transpose: 2, capo: 2 }), 'D'); // klingt aber höher
  assert.equal(spell.show('Am*', { transpose: 0, capo: 0 }), 'Am'); // Sternchen fällt weg
});
test('Schreibweise: Bs bei flachen Tonarten, deutsches H nach Einstellung', () => {
  assert.equal(createSpelling({ keyRoot: 5, german: false, germanIn: false }).show('Bb', { transpose: 0, capo: 0 }), 'Bb');
  const none = { transpose: 0, capo: 0 };
  assert.equal(createSpelling({ keyRoot: 0, german: true, germanIn: false }).show('B', none), 'H'); // Anzeige deutsch: B (englisch) heißt H
  assert.equal(createSpelling({ keyRoot: 0, german: false, germanIn: false }).show('B', none), 'B');
});
test('Schreibt der Song selbst H, ist sein B das deutsche B (Halbton tiefer)', () => {
  const song = createSpelling({ keyRoot: 0, german: true, germanIn: true }), none = { transpose: 0, capo: 0 };
  assert.deepEqual([song.show('H', none), song.show('B', none), song.lookupToken('H', none), song.lookupToken('B', none)], ['H', 'B', 'B', 'A#']);
});
test('Suchschlüssel hängt nicht von der Anzeige ab', () => {
  const a = createSpelling({ keyRoot: 0, german: true, germanIn: false }), b = createSpelling({ keyRoot: 0, german: false, germanIn: false });
  assert.equal(a.lookupToken('C', { transpose: 3, capo: 0 }), b.lookupToken('C', { transpose: 3, capo: 0 }));
});

// Auto-Scroll mit Attrappen: die Bilder laufen erst, wenn man sie anstößt
function scrollSetup({ bottomAfter = Infinity, speed = 3 } = {}) {
  const log = []; let pending = null, id = 0, scrolled = 0, on = true;
  const s = createAutoScroll({
    speed: () => speed, scrollBy: px => { scrolled += px; log.push('scroll ' + px); }, atBottom: () => scrolled >= bottomAfter,
    requestFrame: cb => { pending = cb; return ++id; }, cancelFrame: () => { pending = null; }, keepAwake: v => log.push('awake ' + v), onChange: () => log.push('change ' + s.isOn()),
  });
  return { s, log, frame: t => { const cb = pending; pending = null; if (cb) cb(t); }, hasFrame: () => pending !== null, scrolled: () => scrolled };
}
test('Auto-Scroll: Geschwindigkeit wächst mit der Stufe', () => {
  assert.ok(Math.abs(pixelsPerSecond(1) - 7.6) < 1e-9); assert.ok(pixelsPerSecond(10) > pixelsPerSecond(5));
});
test('Auto-Scroll: Start meldet, hält den Bildschirm wach und scrollt nach Zeit', () => {
  const t = scrollSetup(); t.s.toggle();
  assert.deepEqual(t.log, ['awake true', 'change true']);
  t.frame(1000); assert.equal(t.scrolled(), 0); // das erste Bild legt nur den Zeitpunkt fest
  t.frame(2000); assert.equal(t.scrolled(), Math.floor(pixelsPerSecond(3))); // 1 s bei Stufe 3
});
test('Auto-Scroll: Bruchteile von Pixeln gehen nicht verloren', () => {
  const t = scrollSetup({ speed: 1 }); t.s.toggle(); t.frame(0 + 1);
  for (let k = 1; k <= 10; k++) t.frame(1 + k * 100); // 10 mal 0,1 s mit 7,6 px/s
  assert.equal(t.scrolled(), 7);
});
test('Auto-Scroll: am Seitenende hört er selbst auf und meldet es', () => {
  const t = scrollSetup({ bottomAfter: 5 }); t.s.toggle(); t.log.length = 0;
  t.frame(0 + 1); t.frame(1001);
  assert.equal(t.s.isOn(), false); assert.deepEqual(t.log.slice(-2), ['change false', 'awake false']); assert.equal(t.hasFrame(), false);
});
test('Auto-Scroll: Aus-Schalten und Anhalten bei Berührung', () => {
  const t = scrollSetup(); t.s.stop(); assert.deepEqual(t.log, []); // läuft nicht: nichts melden
  t.s.toggle(); t.log.length = 0; t.s.stop();
  assert.deepEqual(t.log, ['awake false', 'change false']); assert.equal(t.hasFrame(), false);
  t.s.toggle(); t.s.toggle(); assert.equal(t.s.isOn(), false);
});
test('Auto-Scroll: nach dem Verlassen läuft nichts mehr', () => {
  const t = scrollSetup(); t.s.toggle(); t.s.dispose(); assert.equal(t.s.isOn(), false); assert.equal(t.hasFrame(), false);
});
