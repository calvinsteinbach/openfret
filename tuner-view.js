// Stimmgerät: die Ansicht. Rechnung steht in tuner/ (Stimmungen, Tonrechnung, Nadel, Szenen), das Mikrofon in tuner/session.js.
import { ac, audioMode, ChromaticTuner, PolyphonicTuner, refTone, warm } from './audio.js?v=81';
import * as M from './music.js?v=81';
import { $, $$, keepAwake, main, onLeave, S, save, setTop } from './ui.js?v=81';
import { polyColumnsHtml, stringsHtml, tunerHtml } from './tuner/html.js?v=81';
import { advance, createNeedle, hear } from './tuner/needle-model.js?v=81';
import { paintPoly, paintSingle } from './tuner/painter.js?v=81';
import { evaluatePitch, readout } from './tuner/pitch-goal.js?v=81';
import { SINGLE_COLS, SINGLE_ROWS, polyScene, polySummary, singleScene } from './tuner/scenes.js?v=81';
import { createSession } from './tuner/session.js?v=81';
import { a4Offset, knownTuning, nameToMidi, stringFrequencies, tuningNotes } from './tuner/tunings.js?v=81';

const DENIED = 'Kein Zugriff aufs Mikrofon. Bitte in den Einstellungen des Browsers erlauben.';
const toggleOn = (selector, isOn) => $$(selector).forEach(b => b.classList.toggle('on', isOn(b)));

export async function viewTuner() {
  warm(); // Gitarrenaufnahmen für den Referenzton im Hintergrund laden
  setTop(`<h1>Stimmen</h1>`);
  main.innerHTML = tunerHtml(knownTuning(S.tuning));
  const offset = a4Offset(S.a4);
  const noteLabel = pitchClass => M.noteName(pitchClass, { german: S.german, flat: false });
  const notesNow = () => tuningNotes($('#tu').value);
  const modeNow = () => notesNow().length >= 2 && S.tunerMode !== 'single' ? 'poly' : 'single';
  const gridColumns = n => `repeat(${Math.max(1, n)},1fr)`;
  let target = null; // von Hand gewählte Saite (MIDI), sonst die nächstliegende

  // ---- Polyphonic: eine Spalte je Saite ----
  let lastStrings = [], polyOk = [];
  const paintMatrix = strings => {
    const cv = $('#pcv'); if (!cv) return;
    const scene = polyScene({ count: notesNow().length, strings, wasOk: polyOk, now: performance.now() });
    polyOk = scene.ok;
    const pitch = paintPoly(cv, scene), py = $('#py');
    if (py) Object.assign(py.style, { maxWidth: '420px', margin: '0 auto', padding: `0 ${10 + pitch / 2}px`, gap: '0' });
  };
  const drawPoly = () => {
    const notes = notesNow(); $('#py').style.gridTemplateColumns = gridColumns(notes.length);
    $('#py').innerHTML = polyColumnsHtml(notes, noteLabel);
    lastStrings = []; requestAnimationFrame(() => paintMatrix([]));
  };
  const onPoly = strings => {
    lastStrings = strings; paintMatrix(strings);
    const cols = $$('#py .pcol'), { columns, status, allTuned } = polySummary(strings, polyOk, cols.length);
    columns.forEach((c, i) => { cols[i].className = c.className; cols[i].querySelector('.pc').textContent = c.text; });
    $('#pst').textContent = status; $('#pst').style.color = allTuned ? 'var(--os-color-success)' : '';
  };

  // ---- Chromatic: Nadel oder Strobe ----
  let needle = createNeedle();
  const paintNeedle = () => {
    const cv = $('#pcs'); if (!cv) return;
    paintSingle(cv, singleScene(needle, { strobe: S.tunerView === 'strobe', label: needle.note == null ? null : noteLabel(needle.note % 12) }), SINGLE_COLS, SINGLE_ROWS);
  };
  let frame = 0, lastFrame = 0;
  const animate = t => {
    frame = requestAnimationFrame(animate);
    const dt = Math.min(.1, (t - (lastFrame || t)) / 1000); lastFrame = t;
    if ($('#tn') && $('#tn').dataset.mode !== 'single') return;
    needle = advance(needle, dt, performance.now()); paintNeedle();
  };
  const onPitch = (midi, rms) => {
    if (midi == null) return;
    const heard = evaluatePitch({ midi, offset, a4: S.a4, notes: notesNow().map(nameToMidi), target });
    needle = hear(needle, { ...heard, rms }, performance.now());
    $('#hz').textContent = readout(heard);
    toggleOn('#ss button', b => +b.dataset.m === heard.goal && Math.abs(heard.cents) <= 5);
  };

  // ---- Mikrofon ----
  const session = createSession({
    makeTuner: () => modeNow() === 'poly' ? new PolyphonicTuner(() => stringFrequencies(notesNow(), S.a4), onPoly) : new ChromaticTuner(onPitch),
    audio: { unlock: ac, setMode: audioMode, playTone: refTone, running: () => ac().state === 'running' },
    keepAwake, isAlive: () => !!$('#go'),
    ui: { micLabel: running => { const go = $('#go'); if (go) go.textContent = running ? 'Stoppen' : 'Mikrofon starten'; }, micDenied: () => { $('#pst').textContent = $('#hz').textContent = DENIED; } },
  });

  // ---- Bedienung ----
  const drawStrings = () => {
    const notes = notesNow(); $('#ss').style.gridTemplateColumns = gridColumns(notes.length);
    $('#ss').innerHTML = stringsHtml(notes, noteLabel);
  };
  const applyMode = () => {
    const mode = modeNow(); $('#tn').dataset.mode = mode; toggleOn('#tm button', b => b.dataset.m === mode);
    $('#tm').style.display = notesNow().length >= 2 ? '' : 'none';
    if (mode === 'poly') drawPoly(); else requestAnimationFrame(paintNeedle);
  };
  const drawView = () => toggleOn('#tv button', b => b.dataset.v === (S.tunerView || 'needle'));
  $('#tm').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; save({ tunerMode: b.dataset.m }); applyMode(); session.restart(); };
  $('#tu').onchange = e => { save({ tuning: e.target.value }); target = null; drawStrings(); applyMode(); session.restart(); };
  $('#tv').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; save({ tunerView: b.dataset.v }); drawView(); };
  $('#py').onclick = e => { const b = e.target.closest('.pn'); if (b) session.playReference(+b.dataset.m - offset); };
  $('#ss').onclick = e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    target = +b.dataset.m; $$('#ss button').forEach(x => x.classList.toggle('hit', x === b)); session.playReference(target - offset);
  };
  $('#go').onclick = () => session.toggle();
  const onResize = () => { paintMatrix(lastStrings); paintNeedle(); };
  addEventListener('resize', onResize);

  drawStrings(); applyMode(); drawView();
  frame = requestAnimationFrame(animate);
  // Mikrofon startet sofort (nach der einmaligen Freigabe)
  setTimeout(() => session.autoStart(), 0);
  onLeave(() => { session.dispose(); cancelAnimationFrame(frame); removeEventListener('resize', onResize); });
}
