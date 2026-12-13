import test from 'node:test';
import assert from 'node:assert/strict';
import { REFERENCE_PAUSE_MS, createSession } from '../../public/tuner/session.js';

// Attrappen: eine Erkennung, die man steuern kann, und Zeitgeber, die erst auf Befehl laufen
function setup({ failStart = false, audioRunning = true } = {}) {
  const log = [], tuners = []; let alive = true, fail = failStart, now = 0; const timers = new Map(); let id = 0;
  const session = createSession({
    makeTuner: () => { const t = { stopped: false, async start() { log.push('start'); if (fail) throw new Error('keine Freigabe'); }, stop() { log.push('stop'); this.stopped = true; } }; tuners.push(t); return t; },
    audio: { unlock: () => log.push('unlock'), setMode: m => log.push('mode ' + m), playTone: m => log.push('ton ' + m), running: () => audioRunning },
    keepAwake: on => log.push('awake ' + on), isAlive: () => alive,
    ui: { micLabel: r => log.push('label ' + r), micDenied: () => log.push('verweigert') },
    setTimer: (fn, ms) => { timers.set(++id, { fn, at: now + ms }); return id; }, clearTimer: i => timers.delete(i),
  });
  return { session, log, tuners, setFail: v => { fail = v; }, kill: () => { alive = false; }, advance: async ms => { now += ms; for (const [i, t] of [...timers]) if (t.at <= now) { timers.delete(i); await t.fn(); } }, pending: () => timers.size };
}

test('Knopf: starten, dann stoppen', async () => {
  const t = setup();
  await t.session.toggle();
  assert.deepEqual(t.log, ['start', 'label true', 'awake true']); assert.equal(t.session.running(), true);
  t.log.length = 0; await t.session.toggle();
  assert.deepEqual(t.log, ['stop', 'label false', 'awake false']); assert.equal(t.session.running(), false);
});
test('Knopf ohne Freigabe: Meldung, nichts bleibt aktiv', async () => {
  const t = setup({ failStart: true });
  await t.session.toggle();
  assert.deepEqual(t.log, ['start', 'verweigert']); assert.equal(t.session.running(), false);
});
test('Beim Öffnen: sofort starten; ohne laufenden Audiokontext wieder stoppen', async () => {
  const a = setup(); await a.session.autoStart(); assert.equal(a.session.running(), true);
  const b = setup({ audioRunning: false }); await b.session.autoStart(); assert.equal(b.session.running(), false);
  assert.deepEqual(b.log.slice(-3), ['stop', 'label false', 'awake false']);
});
test('Beim Öffnen: ohne Freigabe bleibt der Knopf bereit; nach dem Verlassen passiert nichts', async () => {
  const a = setup({ failStart: true }); await a.session.autoStart();
  assert.deepEqual(a.log, ['start', 'label false']);
  const b = setup(); b.kill(); await b.session.autoStart(); assert.deepEqual(b.log, []);
  const c = setup(); await c.session.autoStart(); c.log.length = 0; await c.session.autoStart(); assert.deepEqual(c.log, []); // läuft schon
});
test('Neustart nur, wenn es lief; mit neuer Erkennung', async () => {
  const t = setup(); await t.session.restart(); assert.deepEqual(t.log, []);
  await t.session.toggle(); t.log.length = 0; await t.session.restart();
  assert.deepEqual(t.log, ['stop', 'start', 'label true', 'awake true']); assert.equal(t.tuners.length, 2);
});
test('Scheitert der Neustart, ist danach nichts aktiv und der Knopf startet wieder (früher blieb ein totes Objekt stehen)', async () => {
  const t = setup(); await t.session.toggle(); t.setFail(true); await t.session.restart();
  assert.equal(t.session.running(), false); assert.deepEqual(t.log.slice(-2), ['label false', 'awake false']);
  t.setFail(false); t.log.length = 0; await t.session.toggle();
  assert.deepEqual(t.log, ['start', 'label true', 'awake true']); // startet, statt ein totes Mikrofon zu "stoppen"
});
test('Referenzton ohne Mikrofon: nur Ton', () => {
  const t = setup(); t.session.playReference(64);
  assert.deepEqual(t.log, ['mode playback', 'unlock', 'ton 64']); assert.equal(t.pending(), 0);
});
test('Referenzton mit Mikrofon: pausiert, spielt, startet nach 3,8 Sekunden wieder', async () => {
  const t = setup(); await t.session.toggle(); t.log.length = 0;
  t.session.playReference(40);
  assert.deepEqual(t.log, ['stop', 'label false', 'awake false', 'mode playback', 'unlock', 'ton 40']);
  await t.advance(REFERENCE_PAUSE_MS - 1); assert.equal(t.session.running(), false);
  await t.advance(1); assert.equal(t.session.running(), true);
});
test('Referenzton: ein zweiter Ton verschiebt den Neustart (früher blieb das Mikrofon dann aus)', async () => {
  const t = setup(); await t.session.toggle();
  t.session.playReference(40); await t.advance(2000);
  t.session.playReference(45);
  await t.advance(REFERENCE_PAUSE_MS - 1); assert.equal(t.session.running(), false);
  await t.advance(1); assert.equal(t.session.running(), true);
});
test('Referenzton: nach dem Verlassen startet das Mikrofon nicht mehr', async () => {
  const t = setup(); await t.session.toggle(); t.session.playReference(40); t.kill(); await t.advance(5000);
  assert.equal(t.session.running(), false);
});
test('Referenzton ohne Mikrofon plant nie einen Neustart, auch nicht nach einem früheren Ton', async () => {
  const t = setup(); t.session.playReference(40); t.session.playReference(45);
  assert.equal(t.pending(), 0);
  await t.session.toggle(); t.session.playReference(40); await t.advance(REFERENCE_PAUSE_MS); await t.session.toggle(); // läuft wieder, dann Stopp
  t.session.playReference(50); assert.equal(t.pending(), 0);
});
test('Verlassen: alles beenden', async () => {
  const t = setup(); await t.session.toggle(); t.session.dispose();
  assert.equal(t.tuners[0].stopped, true); assert.equal(t.session.running(), false); assert.equal(t.log.at(-1), 'awake false');
  const u = setup(); await u.session.toggle(); u.session.playReference(40); u.session.dispose(); assert.equal(u.pending(), 0);
});

test('Referenzton: lief das Mikrofon inzwischen von Hand wieder, startet der Neustart kein zweites', async () => {
  const t = setup(); await t.session.toggle();
  t.session.playReference(40); await t.session.toggle(); // Nutzer startet selbst, bevor die Pause um ist
  assert.equal(t.tuners.length, 2);
  await t.advance(REFERENCE_PAUSE_MS); assert.equal(t.tuners.length, 2); assert.equal(t.session.running(), true);
});
