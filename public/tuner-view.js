// Stimmgerät: Polytune, Einzel-Stimmgerät, Nadel und Strobe
import { ac, audioMode, PolyTuner, refTone, Tuner, warm } from './audio.js';
import * as M from './music.js';
import { $, $$, esc, keepAwake, main, onLeave, S, save, setTop } from './ui.js';

// ---------- Stimmgerät ----------
const TUNINGS = {
  'guitar-standard': ['Gitarre Standard', ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']],
  'guitar-dropd': ['Gitarre Drop D', ['D2', 'A2', 'D3', 'G3', 'B3', 'E4']],
  'guitar-half': ['Gitarre Halbton tiefer', ['D#2', 'G#2', 'C#3', 'F#3', 'A#3', 'D#4']],
  'guitar-whole': ['Gitarre Ganzton tiefer', ['D2', 'G2', 'C3', 'F3', 'A3', 'D4']],
  'guitar-dadgad': ['Gitarre DADGAD', ['D2', 'A2', 'D3', 'G3', 'A3', 'D4']],
  'guitar-openg': ['Gitarre Open G', ['D2', 'G2', 'D3', 'G3', 'B3', 'D4']],
  'guitar-opend': ['Gitarre Open D', ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4']],
  'guitar-dropc': ['Gitarre Drop C', ['C2', 'G2', 'C3', 'F3', 'A3', 'D4']],
  'ukulele-standard': ['Ukulele Standard (GCEA)', ['G4', 'C4', 'E4', 'A4']],
  'ukulele-lowg': ['Ukulele Low G', ['G3', 'C4', 'E4', 'A4']],
  'ukulele-d': ['Ukulele D-Stimmung (ADF#H)', ['A4', 'D4', 'F#4', 'B4']],
  'ukulele-baritone': ['Bariton-Ukulele (DGHE)', ['D3', 'G3', 'B3', 'E4']],
  'bass-standard': ['Bass Standard', ['E1', 'A1', 'D2', 'G2']],
  'chromatic': ['Chromatisch (alle Töne)', []],
};
const nameToMidi = n => { const m = /^([A-G])(#|b)?(-?\d)$/.exec(n); return 12 * (+m[3] + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };

export async function viewTuner() {
  warm(); // Gitarrenaufnahmen für den Referenzton im Hintergrund laden
  setTop(`<h1>Stimmen</h1>`);
  const tun = TUNINGS[S.tuning] ? S.tuning : 'guitar-standard';
  main.innerHTML = `<div style="margin-top:14px"><select class="inp" id="tu">${Object.entries(TUNINGS).map(([k, [l]]) => `<option value="${k}"${k === tun ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
    <div class="tuner" id="tn">
      <div class="seg" id="tm" style="margin:12px auto 0;max-width:320px"><button data-m="poly">Polytune</button><button data-m="single">Einzeln</button></div>
      <div class="pt poly" id="ptw"><canvas id="pcv" aria-label="Polytune-Anzeige: eine Spalte pro Saite, Punkte oben bedeuten zu hoch, unten zu tief"></canvas></div>
      <div class="poly" id="py"></div>
      <div class="hz num poly" id="pst" style="margin-top:10px">Alle Saiten zusammen anschlagen</div>
      <div class="seg single" id="tv" style="margin:10px auto 0;max-width:260px"><button data-v="needle">Nadel</button><button data-v="strobe">Strobe</button></div>
      <div class="pt single" id="pts"><canvas id="pcs" aria-label="Stimmgerät: Notenname oben, darunter eine Punktreihe, die bei zu hohem Ton nach oben und bei zu tiefem nach unten wandert"></canvas></div>
      <div class="hz num single" id="hz">Mikrofon starten und eine Saite anschlagen</div>
      <div class="strings single" id="ss"></div>
      <button class="btn pri big" id="go" style="margin-top:12px">Mikrofon starten</button>
      <p class="help" style="margin-top:8px">Saite antippen spielt den Zielton. Das Mikrofon wird nur hier benutzt.</p>
    </div>`;
  const off = 12 * Math.log2(440 / S.a4);
  let target = null;
  const drawStrings = () => {
    const notes = TUNINGS[$('#tu').value][1];
    $('#ss').style.gridTemplateColumns = `repeat(${Math.max(1, notes.length)},1fr)`;
    $('#ss').innerHTML = notes.map((n, i) => { const m = nameToMidi(n); return `<button data-m="${m}" data-i="${i}">${esc(M.noteName(m % 12, { german: S.german, flat: false }))}<small>${n}</small></button>`; }).join('');
  };
  drawStrings();
  let tuner = null, lastSeen = 0;
  const notesNow = () => TUNINGS[$('#tu').value][1];
  const modeNow = () => notesNow().length >= 2 && S.tunerMode !== 'single' ? 'poly' : 'single';
  const freqsNow = () => notesNow().map(n => S.a4 * Math.pow(2, (nameToMidi(n) - 69) / 12));
  // Punktmatrix wie beim Polytune-Pedal: pro Saite ein Paar Leuchtpunkte. Mitte grün = gestimmt, höher = zu hoch, tiefer = zu tief (rot).
  const GLYPH = { A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110', C: '01110 10001 10000 10000 10000 10001 01110', D: '11110 10001 10001 10001 10001 10001 11110',
    E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000', G: '01110 10001 10000 10111 10001 10001 01110', H: '10001 10001 10001 11111 10001 10001 10001',
    '#': '01010 01010 11111 01010 11111 01010 01010', b: '10000 10000 10110 11001 10001 11001 10110' };
  const ROWS = 15, MID = 7, STEP = 6.5; // eine Punktzeile = 6,5 Cent, die Mitte gilt bis ±3 Cent als gestimmt
  let lastSt = [], focus = -1; const polyOk = [];
  const drawMatrix = st => {
    const cv = $('#pcv'); if (!cv) return; const n = Math.max(1, notesNow().length), cols = n * 3 + 1, rows = ROWS, w = cv.clientWidth || 320, pitch = w / cols, h = pitch * rows, d = Math.min(2, window.devicePixelRatio || 1);
    const py = $('#py'); if (py) { py.style.maxWidth = '420px'; py.style.margin = '0 auto'; py.style.padding = `0 ${10 + pitch / 2}px`; py.style.gap = '0'; }
    cv.style.height = h + 'px'; if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    const dot = (c, r, col, a = 1) => { const x = (c + .5) * pitch, y = (r + .5) * pitch; g.beginPath(); g.arc(x, y, pitch * .27, 0, 7); if (col) { g.shadowColor = col; g.shadowBlur = pitch * .6; g.fillStyle = col; g.globalAlpha = a; } else { g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.1)'; g.globalAlpha = 1; } g.fill(); g.shadowBlur = 0; g.globalAlpha = 1; };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) dot(c, r, null);
    // Mittelpunkt: die Soll-Zeile leuchtet schwach grün, Pfeile der Skala oben (zu hoch) und unten (zu tief)
    for (let c = 0; c < cols; c++) dot(c, MID, '#b9f43a', .4);
    for (let i = 0; i < n; i++) { dot(1 + i * 3, MID, '#b9f43a', .4); dot(2 + i * 3, MID, '#b9f43a', .4); }
    let best = -1; st.forEach((x, i) => { if (x.live && (best < 0 || x.seen > st[best].seen)) best = i; });
    if (best >= 0) focus = best;
    st.forEach((x, i) => {
      if (!x.live) return; const was = polyOk[i] === true, ok = Math.abs(x.cents) < (was ? 5.5 : 3.2); polyOk[i] = ok; // Haltezone: einmal grün, bleibt grün bis 5,5 Cent
      let row = Math.max(0, Math.min(ROWS - 1, MID - Math.round(x.cents / STEP))); if (ok) row = MID; else if (row === MID) row = MID - Math.sign(x.cents || 1);
      const col = ok ? '#b9f43a' : '#ff4a2e', a = Math.max(.22, Math.min(1, 1 - (performance.now() - x.seen) / 1500 * .78)) * (ok ? 1 : .7 + .3 * (1 - Math.min(1, Math.abs(x.cents) / 50)));
      dot(1 + i * 3, row, col, a); dot(2 + i * 3, row, col, a);
    });
  };
  const drawPoly = () => {
    const nt = notesNow(); $('#py').style.gridTemplateColumns = `repeat(${Math.max(1, nt.length)},1fr)`;
    $('#py').innerHTML = nt.map((n, i) => { const m = nameToMidi(n); return `<div class="pcol" data-i="${i}"><button class="pn" data-m="${m}">${esc(M.noteName(m % 12, { german: S.german, flat: false }))}<small>${n}</small></button><div class="pc num">·</div></div>`; }).join('');
    lastSt = []; focus = -1; requestAnimationFrame(() => drawMatrix([]));
  };
  const applyMode = () => {
    const md = modeNow(); $('#tn').dataset.mode = md; $$('#tm button').forEach(b => b.classList.toggle('on', b.dataset.m === md));
    $('#tm').style.display = notesNow().length >= 2 ? '' : 'none'; if (md === 'poly') drawPoly(); else requestAnimationFrame(() => typeof drawSingle === 'function' && drawSingle());
  };
  const onPoly = st => {
    lastSt = st; drawMatrix(st);
    const cols = $$('#py .pcol'); let all = st.length > 0;
    st.forEach((x, i) => {
      const c = cols[i]; if (!c) return; const ok = polyOk[i] === true;
      c.className = 'pcol' + (x.live ? (ok ? ' ok' : Math.abs(x.cents) <= 15 ? ' near' : ' far') : '');
      c.querySelector('.pc').textContent = x.live ? (x.cents > 0 ? '+' : '') + Math.round(x.cents) : '·';
      if (!(x.live && ok)) all = false;
    });
    $('#pst').textContent = all ? 'Alle Saiten gestimmt ✓' : st.some(x => x.live) ? 'Rot: noch nicht gestimmt. Höher heißt zu hoch.' : 'Alle Saiten zusammen anschlagen';
    $('#pst').style.color = all ? 'var(--ok)' : '';
  };
  addEventListener('resize', () => drawMatrix(lastSt));
  const startTuner = async () => {
    tuner = modeNow() === 'poly' ? new PolyTuner(freqsNow, onPoly) : new Tuner(onPitch); await tuner.start(); $('#go').textContent = 'Stoppen'; keepAwake(true);
  };
  const restartTuner = async () => { if (!tuner) return; tuner.stop(); tuner = null; try { await startTuner(); } catch { $('#go').textContent = 'Mikrofon starten'; } };
  $('#tm').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; save({ tunerMode: b.dataset.m }); applyMode(); restartTuner(); };
  $('#tu').onchange = e => { save({ tuning: e.target.value }); target = null; drawStrings(); applyMode(); restartTuner(); };
  // Referenzton: Während das Mikrofon läuft, schickt iOS den Ton an die Ohrmuschel wie bei einem Anruf. Deshalb pausiert das Mikrofon für die Dauer des Tons
  // und startet danach wieder.
  let refT = null;
  const playRef = midi => {
    const was = !!tuner; if (was) { tuner.stop(); tuner = null; keepAwake(false); $('#go').textContent = 'Mikrofon starten'; }
    audioMode('playback'); ac(); refTone(midi);
    clearTimeout(refT); if (was) refT = setTimeout(async () => { if (!tuner && $('#go')) { try { await startTuner(); } catch {} } }, 3800);
  };
  $('#py').onclick = e => { const b = e.target.closest('.pn'); if (b) playRef(+b.dataset.m - off); };
  applyMode();
  $('#ss').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; target = +b.dataset.m; $$('#ss button').forEach(x => x.classList.toggle('hit', x === b)); playRef(target - off); };
  const hz = $('#hz');
  // Einzel-Stimmgerät im Stil des Polytune Clip: Note oben als Punktschrift, darunter eine Punktreihe mit Zielmarke
  const GL = { A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110', C: '01110 10001 10000 10000 10000 10001 01110', D: '11110 10001 10001 10001 10001 10001 11110',
    E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000', G: '01110 10001 10000 10111 10001 10001 01110', H: '10001 10001 10001 11111 10001 10001 10001' };
  const SM = { '#': '01010 11111 01010 11111 01010', b: '10000 10000 11100 10010 11100' }; // Kreuz und b, 5 mal 5 Punkte
  // Einzel-Stimmgerät nach dem Vorbild des TC Electronic PolyTune/UniTune Clip (Handbuch 2015):
  //  Hauptanzeige 17 Spalten breit, Zielspalte in der Mitte. Zu tief: LEDs links der Mitte, zu hoch: rechts davon.
  //  Nadel: eine Spalte aus LEDs wandert, bei Treffer leuchten Mittelspalte und Mittelzeile grün.
  //  Strobe: rote LEDs füllen von der Mitte zur Seite, dazu laufen diagonale Segmente, je näher am Ton, desto langsamer.
  //  Nebenanzeige rechts: Notenname (rot). Pfeile oben und unten zeigen die Ausrichtung.
  const SC = 31, SR = 11, CC = 9, SMID = 5, SSTEP = 6.25; // Spalten, Zeilen (Hauptzeilen 2 bis 8), Mittelspalte, Mittelzeile, Cent pro Spalte
  let sNote = null, sCents = 0, sSeen = 0, sRms = 0, sDisp = 0, sLvl = 0, sAmp = 0, sAnim = 0, sT0 = 0, sPhase = 0, sOk = false;
  const drawSingle = () => {
    const cv = $('#pcs'); if (!cv) return; const w = cv.clientWidth || 340, px = w / SC, py = px * 1.25, h = py * SR, d = Math.min(2, window.devicePixelRatio || 1);
    cv.style.height = h + 'px'; if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    const dot = (c, r, col, a = 1) => { g.beginPath(); g.arc((c + .5) * px, (r + .5) * py, px * (.22 + .08 * Math.min(1, a)), 0, 7); if (col && a > .02) { g.shadowColor = col; g.shadowBlur = px * (.15 + .7 * a); g.fillStyle = col; g.globalAlpha = Math.min(1, a); } else { g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.1)'; g.globalAlpha = 1; } g.fill(); g.shadowBlur = 0; g.globalAlpha = 1; };
    for (let r = 0; r < SR; r++) for (let c = 0; c < SC; c++) dot(c, r, null);
    const G = '#4be36a', R = '#ff4a2e', L = sLvl, live = L > .03 && sNote != null, strobe = S.tunerView === 'strobe';
    const dev = Math.max(-8, Math.min(8, sDisp / SSTEP)), nc = CC + Math.round(dev), cl = 1 - Math.min(1, Math.abs(sDisp) / 50);
    // Ausrichtungspfeile (oben ▼ leuchtet, unten ▲ schwach)
    [[CC - 1, 0], [CC, 0], [CC + 1, 0], [CC, 1]].forEach(([c, r]) => dot(c, r, G, live ? .9 : .4));
    [[CC, 9], [CC - 1, 10], [CC, 10], [CC + 1, 10]].forEach(([c, r]) => dot(c, r, G, .12));
    if (!live) return;
    const ok = sOk;
    if (!strobe) {
      // Nadel: Spalte aus 7 LEDs am Ort der Abweichung; bei Treffer Mittelspalte und Mittelzeile grün
      if (ok) { for (let c = 1; c <= 17; c++) dot(c, SMID, G, L * (.25 + .45 * (1 - Math.abs(c - CC) / 8))); for (let r = 2; r <= 8; r++) dot(CC, r, G, L); }
      else for (let r = 2; r <= 8; r++) dot(nc, r, R, L * (.55 + .45 * cl));
    } else {
      // Strobe: rote LEDs von der Mitte bis zur Abweichung, darin laufende Diagonalen; bei Treffer steht alles still, nur die Mittelspalte leuchtet
      for (let r = 2; r <= 8; r++) dot(CC, r, G, L * (ok ? 1 : .7));
      if (!ok) {
        const a = Math.min(CC, nc), b = Math.max(CC, nc);
        for (let c = a; c <= b; c++) { if (c === CC) continue; for (let r = 2; r <= 8; r++) { const sv = Math.sin(sPhase + c * 1.1 + r * .75); dot(c, r, R, L * (sv > .1 ? .35 + .55 * Math.min(1, Math.abs(dev) / 4) : .08)); } }
        for (let c = 1; c <= 17; c++) { if (c >= a && c <= b) continue; for (let r = 2; r <= 8; r++) if (Math.sin(sPhase + c * 1.1 + r * .75) > .55) dot(c, r, G, L * .14); } // schwache Segmente außerhalb
      } else for (let c = 1; c <= 17; c++) if (c !== CC) dot(c, SMID, G, L * .35);
    }
    const nm = M.noteName(sNote % 12, { german: S.german, flat: false }), acc = nm.length > 1 ? (/[#♯]/.test(nm[1]) ? '#' : 'b') : '', la = L * (.55 + .45 * Math.min(1, sAmp));
    GL[nm[0]].split(' ').forEach((rw, r) => [...rw].forEach((v, k) => v === '1' && dot(19 + k, 2 + r, R, la)));
    if (acc) SM[acc].split(' ').forEach((rw, r) => [...rw].forEach((v, k) => v === '1' && dot(25 + k, 2 + r, R, la)));
  };
  const animSingle = t => {
    sAnim = requestAnimationFrame(animSingle);
    const dt = Math.min(.1, (t - (sT0 || t)) / 1000); sT0 = t;
    if ($('#tn') && $('#tn').dataset.mode !== 'single') return;
    const present = sNote != null && performance.now() - sSeen < 450;
    sDisp += (sCents - sDisp) * Math.min(1, dt * 14);
    sLvl += ((present ? 1 : 0) - sLvl) * Math.min(1, dt * (present ? 25 : 2.2)); // schnell an, langsam aus
    sAmp += ((present ? Math.min(1, sRms * 14) : 0) - sAmp) * Math.min(1, dt * 8);
    sOk = Math.abs(sCents) < (sOk ? 5.5 : 3.2); // Haltezone: einmal grün, bleibt grün bis 5,5 Cent
    sPhase += sCents * 0.5 * dt; // Strobe: Drehgeschwindigkeit folgt der Abweichung
    if (sLvl < .02 && !present) sNote = null;
    drawSingle();
  };
  const onPitch = (midi, rms) => {
    if (midi == null) return;
    sSeen = performance.now(); sRms = rms || 0;
    const m = midi + off; // auf A4=440 normiert
    const notes = TUNINGS[$('#tu').value][1].map(nameToMidi);
    let goal = target;
    if (goal == null) goal = notes.length ? notes.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a)) : Math.round(m);
    if (Math.abs(goal - m) > 1.5) goal = Math.round(m); // weit weg: nächster Halbton
    const cents = Math.max(-50, Math.min(50, (m - goal) * 100));
    const hzv = S.a4 * Math.pow(2, (m - 69) / 12);
    if (sNote == null) sDisp = cents; sNote = goal; sCents = cents;
    hz.textContent = `${hzv.toFixed(1)} Hz · ${cents > 0 ? '+' : ''}${Math.round(cents)} Cent`;
    $$('#ss button').forEach(b => b.classList.toggle('on', +b.dataset.m === goal && Math.abs(cents) <= 5));
  };
  const drawTv = () => $$('#tv button').forEach(b => b.classList.toggle('on', b.dataset.v === (S.tunerView || 'needle')));
  $('#tv').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; save({ tunerView: b.dataset.v }); drawTv(); };
  drawTv();
  addEventListener('resize', drawSingle);
  sAnim = requestAnimationFrame(animSingle);
  $('#go').onclick = async () => {
    if (tuner) { tuner.stop(); tuner = null; $('#go').textContent = 'Mikrofon starten'; keepAwake(false); return; }
    try { await startTuner(); }
    catch (e) { tuner = null; $('#pst').textContent = hz.textContent = 'Kein Zugriff aufs Mikrofon. Bitte in den Einstellungen des Browsers erlauben.'; }
  };
  // Mikrofon startet sofort (nach der einmaligen Freigabe). Verweigert iOS den Start ohne Fingertipp, bleibt der Knopf bereit.
  setTimeout(async () => {
    if (tuner || !$('#go')) return;
    try { await startTuner(); if (ac().state !== 'running') { tuner.stop(); tuner = null; $('#go').textContent = 'Mikrofon starten'; keepAwake(false); } }
    catch { tuner = null; if ($('#go')) $('#go').textContent = 'Mikrofon starten'; }
  }, 0);
  onLeave(() => { clearTimeout(refT); if (tuner) tuner.stop(); cancelAnimationFrame(sAnim); keepAwake(false); });
}
