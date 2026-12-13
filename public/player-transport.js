// Backing-Track-Player: Wiedergabe. Zwei Wege, einer pro Tempo: der ganze Track dekodiert über Web Audio ("Engine", samplegenaue Loops)
// oder das Audio-Element (Tempo ungleich 100 %, solange der Puffer lädt). Hier: Laden, Tempo, Springen, Abspielen, Takt der Zeichen-Schleife.
import { ac, audioMode } from './audio.js';
import { decodeTrack } from './decode.js';
import { resetOverview } from './waveform.js';
import { nnHas } from './nn.js';
import { settings } from './store.js';
import { $, clamp, fmtTime, I } from './ui.js';
import { ft } from './player-state.js';

export function setupTransport(P) {
  P.load = () => {
    P.engKill(); P.fullBuf = null; P.idlePos = 0;
    if (P.url) URL.revokeObjectURL(P.url); P.url = URL.createObjectURL(P.tracks[P.idx].blob); P.audio.src = P.url; P.applyRate();
    P.A = P.B = null; P.loopOn = false; P.peaks = null; P.rounds = 0; P.draw();
    const my = P.idx;
    P.decP = decodeTrack(P.tracks[P.idx].blob);
    P.decP.then(async d => {
      if (P.gone || my !== P.idx) return; P.peaks = d.peaks; resetOverview(); P.paintAll();
      if (d.buf && d.buf.length * d.buf.numberOfChannels * 4 <= 210e6) { P.fullBuf = d.buf; if (!P.audio.paused && P.rate === 1 && P.gap === 0) P.toEngine(); } // Puffer bereit: ab jetzt Wiedergabe über die Engine
      P.nnHave = { final0: await nnHas('final0'), small0: await nnHas('small0') }; P.renderDeck(); // vorhandene Netze immer erkennen, auch wenn das Grid schon steht
      if (P.hasGrid()) return; // schon erkannt oder von Hand gesetzt
      const want = settings.get().nnModel; // freiwillig geladenes neuronales Netz, falls vorhanden
      if (want && P.nnHave[want]) await P.runNn(want, my); else await P.analyse(d.mono, d.sr, my);
    }).catch(() => { P.beatMsg = 'Takt nicht erkannt'; P.renderDeck(); });
  };
  P.setRate = r => { P.rate = clamp(Math.round(r * 100) / 100, .25, 2); P.audio.playbackRate = P.rate; if (P.eng && P.rate !== 1) P.toElement(true); else if (!P.audio.paused && P.rate === 1 && P.useEng()) P.toEngine(); P.syncDeck(); const rt = $('#rt'); if (rt) { if (![...rt.options].some(o => +o.value === P.rate)) P.draw(); else rt.value = P.rate; } };
  P.useEng = () => !!P.fullBuf && P.rate === 1 && P.gap === 0 && !P.gone;
  P.engPos = () => {
    if (!P.eng) return P.idlePos; const c = ac().currentTime; let p = P.eng.p0 + Math.max(0, c - P.eng.t0);
    if (P.eng.loop && p >= P.eng.B) p = P.eng.A + ((p - P.eng.A) % (P.eng.B - P.eng.A));
    return Math.min(p, P.dur());
  };
  P.cur = () => P.eng ? P.engPos() : P.audio.paused ? P.idlePos : P.audio.currentTime;
  P.playing = () => !!P.eng || !P.audio.paused;
  P.engKill = () => { if (!P.eng) return; try { P.eng.src.onended = null; P.eng.src.stop(); P.eng.src.disconnect(); } catch {} P.eng = null; };
  P.engStart = pos => {
    const c = ac(); P.engKill(); audioMode('playback'); // hörbar auch bei stummem Klingelschalter
    const lp = P.loopOn && P.canLoop(), p = clamp(lp && pos >= P.B ? P.A : pos, 0, Math.max(0, P.dur() - .02)), src = c.createBufferSource(), when = c.currentTime + .003;
    src.buffer = P.fullBuf; if (lp) { src.loop = true; src.loopStart = P.A; src.loopEnd = P.B; }
    src.connect(c.destination); src.start(when, p);
    P.eng = { src, t0: when, p0: p, A: P.A, B: P.B, loop: lp }; P.lastPos = p;
    src.onended = () => { if (P.eng && P.eng.src === src) { P.idlePos = P.dur(); P.eng = null; P.updateIcons(); } };
    c.onstatechange = () => { if (P.eng && c.state !== 'running') { c.resume().catch(() => {}); setTimeout(() => { if (P.eng && ac().state !== 'running') P.toElement(true); }, 800); } };
    P.updateIcons();
  };
  // Loop an der laufenden Quelle ändern, ohne sie neu zu starten
  P.engLoop = () => {
    if (!P.eng) return; const p = P.engPos(), lp = P.loopOn && P.canLoop();
    if (lp && (p >= P.B || p < P.A - .5)) { P.engStart(P.A); return; } // außerhalb des Loops: an den Anfang springen
    const c = ac().currentTime; P.eng.p0 = p; P.eng.t0 = c; P.eng.A = P.A; P.eng.B = P.B; P.eng.loop = lp; P.eng.src.loop = lp; if (lp) { P.eng.src.loopStart = P.A; P.eng.src.loopEnd = P.B; }
    P.lastPos = p;
  };
  // Zwischen Engine und Audio-Element wechseln (Tempo, Hintergrund, Puffer noch nicht fertig)
  P.toElement = resume => { const p = P.engPos(); P.engKill(); P.idlePos = p; P.audio.currentTime = p; if (resume) P.playEl(); P.updateIcons(); };
  P.toEngine = () => { const p = P.audio.currentTime; P.audio.pause(); P.idlePos = p; P.engStart(p); };
  P.updateIcons = () => { const p = $('#pp'); if (p) p.innerHTML = P.playing() ? I.pause : I.play; P.syncDeck(); };
  P.cancelGap = () => { if (P.inGap) { clearTimeout(P.inGap); P.inGap = null; } };
  P.seek = t => {
    t = clamp(t, 0, P.dur());
    if (P.loopOn && P.canLoop() && (t < P.A - .001 || t >= P.B)) { P.loopOn = false; if (P.eng) P.engLoop(); P.renderDeck(); } // außerhalb des Loops springen: Loop verlassen
    if (P.eng) { P.engStart(t); return; }
    P.idlePos = t; P.audio.currentTime = t;
  };
  P.play = () => {
    ac(); P.cancelGap();
    let p = P.cur(); if (P.loopOn && P.canLoop() && (p < P.A - .05 || p >= P.B)) p = P.A;
    if (P.useEng()) { P.engStart(p); return; }
    P.audio.currentTime = p; P.playEl();
  };
  P.pause = () => { P.cancelGap(); if (P.eng) { P.idlePos = P.engPos(); P.engKill(); } else { P.idlePos = P.audio.currentTime; P.audio.pause(); } P.updateIcons(); };
  P.toggle = () => !P.playing() ? P.play() : P.pause();
  P.wrap = () => { // nur Audio-Element (Tempo ungleich 100 % oder Pause zwischen den Runden)
    P.rounds++;
    if (P.train && P.rate < 1 && P.rounds % 2 === 0) P.setRate(Math.min(1, P.rate + .05));
    if (P.gap > 0) { P.audio.pause(); P.idlePos = P.A; P.audio.currentTime = P.A; P.inGap = setTimeout(() => { P.inGap = null; if (!P.gone) P.playEl(); }, P.gap * 1000); } else P.audio.currentTime = P.A;
    P.syncDeck();
  };
  P.tick = () => {
    if (P.gone) return;
    const t = P.cur();
    if (P.eng && P.eng.loop) { if (t < P.lastPos - (P.eng.B - P.eng.A) / 2) { P.rounds++; P.syncDeck(); } P.lastPos = t; }
    if (!P.eng && P.loopOn && P.canLoop() && !P.audio.paused && !P.inGap && t >= P.B - .015) P.wrap();
    const curEl = $('#cur'); if (curEl) curEl.textContent = fmtTime(t);
    const sk = $('#sk'); if (sk && document.activeElement !== sk) sk.value = t;
    if (P.deck) { if (!P.lastPaint || performance.now() - P.lastPaint > 30) { P.paintAll(); P.lastPaint = performance.now(); } const tm = $('#dt', P.deck); if (tm) tm.textContent = ft(t); const rm = $('#dr', P.deck); if (rm) rm.textContent = '−' + ft(P.dur() - t); }
    P.raf = requestAnimationFrame(P.tick);
  };
}
