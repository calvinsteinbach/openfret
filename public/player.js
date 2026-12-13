// Backing-Track-Player mit Looper, Beat-Grid und Wellenform
import { ac, audioMode } from './audio.js';
import { detectBeats } from './beats.js';
import { mb, MODELS, nnDetect, nnDownload, nnHas, nnRemove } from './nn.js';
import { files as fileDb, persist, settings, uid } from './store.js';
import { getSong, saveSong } from './library.js';
import { $, $$, esc, fmtTime, I, keepAwake, save, toast } from './ui.js';

// ---------- Backing-Track-Player mit Looper ----------
let audioEl = null, playerUrl = null, playerStop = null;
export function hidePlayer() {
  if (playerStop) { playerStop(); playerStop = null; }
  playerKey = playerSongId = playerPause = null;
  if (audioEl) { audioEl.pause(); audioEl = null; }
  if (playerUrl) { URL.revokeObjectURL(playerUrl); playerUrl = null; }
  $$('.deck').forEach(d => d.remove()); document.body.classList.remove('deck-open');
  $('#player').hidden = true; $('#player').innerHTML = ''; document.body.classList.remove('has-player');
}
// Dekodieren: Wellenform (100 Spitzenwerte pro Sekunde) und Mono-Signal mit 11025 Hz für die Beat-Erkennung.
async function decodeTrack(blob) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext, c = new Ctx(1, 1, 44100), data = await blob.arrayBuffer();
  const buf = await new Promise((ok, no) => { const r = c.decodeAudioData(data, ok, no); if (r && r.then) r.then(ok, no); });
  const chs = [...Array(buf.numberOfChannels).keys()].map(k => buf.getChannelData(k)), len = buf.length, per = Math.max(1, Math.floor(buf.sampleRate / 100)), n = Math.ceil(len / per), peaks = new Float32Array(n);
  const q = Math.floor(len / 4), mono = new Float32Array(q); let mx = 0.0001;
  for (let i = 0; i < n; i++) { let m = 0; for (let j = i * per, e = Math.min(len, j + per); j < e; j += 2) { let v = 0; for (const ch of chs) v += Math.abs(ch[j]); v /= chs.length; if (v > m) m = v; } peaks[i] = m; if (m > mx) mx = m; }
  for (let i = 0; i < n; i++) peaks[i] = Math.pow(peaks[i] / mx, 0.75);
  for (let i = 0; i < q; i++) { let v = 0; for (let k = 0; k < 4; k++) for (const ch of chs) v += ch[4 * i + k]; mono[i] = v / (4 * chs.length); }
  return { peaks, mono, sr: buf.sampleRate / 4, buf };
}
const RATES = [0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1, 1.1, 1.25];
// Deck-Farben kommen aus der gewählten Akzentfarbe (CSS-Variablen --dkc, --dkw, --dk1 bis --dk4), so bleibt die Palette stimmig
let palKey = null, palV = null;
const pal = () => {
  const k = document.documentElement.dataset.accent || 'indigo';
  if (k !== palKey || !palV) {
    const cs = getComputedStyle(document.documentElement), g = n => cs.getPropertyValue(n).trim(), c = g('--dkc') || '#ff9f0a', n = parseInt(c.slice(1), 16);
    palV = { c, w: g('--dkw') || '#5ac8fa', cues: [g('--dk1'), g('--dk2'), g('--dk3'), g('--dk4')].map((x, i) => x || ['#ff453a', '#30d158', '#0a84ff', '#ffd60a'][i]), rgb: `${n >> 16 & 255},${n >> 8 & 255},${n & 255}` }; palKey = k;
  }
  return palV;
};
export let playerKey = null, playerSongId = null, playerPause = null, playerPending = null;
export function pausePlayer() { if (playerPause) playerPause(); }
export async function showPlayer(s) {
  // Der Player läuft beim Wechsel zwischen Songs und Tabs weiter. Neu aufgebaut wird nur für einen anderen Song mit Backing Track.
  const key = s.id + ':' + (s.tracks || []).join(',');
  if (!(s.tracks || []).length || key === playerKey || key === playerPending) return;
  playerPending = key;
  const tracks = [];
  try { for (const id of s.tracks || []) { const f = await fileDb.get(id); if (f) tracks.push(f); } } finally { if (playerPending === key) playerPending = null; }
  if (!tracks.length || key === playerKey) return;
  hidePlayer(); playerKey = key; playerSongId = s.id;
  const p = $('#player'); p.hidden = false; document.body.classList.add('has-player');
  let idx = 0, A = null, B = null, rate = 1, loopOn = false, gap = 0, train = false, rounds = 0, peaks = null, inGap = null, gone = false, raf = 0, zoom = 8, deck = null, gridOpen = false, gridDrag = false, nnBusy = null, nnHave = {};
  let loops = [...(s.loops || [])], meta = JSON.parse(JSON.stringify(s.deck || {}));
  const a = audioEl = new Audio(); a.preload = 'auto';
  if ('preservesPitch' in a) a.preservesPitch = true; else if ('webkitPreservesPitch' in a) a.webkitPreservesPitch = true;
  // a.play() kann abgelehnt werden (iOS verlangt eine Berührung, schnelles Pausieren, Laden). Ablehnungen werden behandelt statt zu verpuffen.
  let playRetry = 0;
  const playEl = () => {
    const pr = a.play(); if (!pr || !pr.catch) return;
    pr.catch(e => {
      if (gone || !e) return;
      if (e.name === 'NotAllowedError') toast('Zum Starten bitte Play antippen');
      else if (e.name !== 'AbortError' && playRetry++ < 2) setTimeout(() => { if (!gone && a.paused && !eng) playEl(); }, 250);
    });
  };
  const applyRate = () => { a.defaultPlaybackRate = rate; a.playbackRate = rate; }; // iOS setzt das Tempo beim Laden und nach Pausen gern zurück
  const dur = () => isFinite(a.duration) ? a.duration : 0;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const ft = t => { t = Math.max(0, t || 0); return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`; };
  const md = () => meta[tracks[idx].id] || (meta[tracks[idx].id] = { bpm: 0, off: 0, cues: [null, null, null, null] });
  const myLoops = () => loops.filter(l => l.file === tracks[idx].id);
  const saveDeck = async () => { const cur = await getSong(s.id); if (!cur) return; cur.loops = loops; cur.deck = meta; await saveSong(cur); persist(); };
  const canLoop = () => A != null && B != null && B - A > .1;
  const quantOn = () => settings.get().quant !== false;
  // ---------- Grid ----------
  // Fest: bpm und off (Zeit der "Eins"). Dynamisch (vom neuronalen Netz): beats = alle Beat-Zeiten, downs = Zeiten der Taktanfänge.
  const r3 = v => Math.round(v * 1000) / 1000, r2 = v => Math.round(v * 100) / 100;
  const lowerBound = (arr, t) => { let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid] < t) lo = mid + 1; else hi = mid; } return lo; };
  const dyn = () => !!(md().beats && md().beats.length > 8);
  const hasGrid = () => dyn() || md().bpm > 0;
  const beat = () => {
    if (dyn()) { const bs = md().beats, i = clamp(lowerBound(bs, cur()), 1, bs.length - 1); return bs[i] - bs[i - 1]; }
    return md().bpm > 0 ? 60 / md().bpm : 0;
  };
  const snap = t => {
    if (dyn()) { const bs = md().beats, i = lowerBound(bs, t), c = [bs[i - 1], bs[i]].filter(x => x != null); return c.length ? c.reduce((p, q) => Math.abs(q - t) < Math.abs(p - t) ? q : p) : t; }
    const b = beat(); return b ? Math.max(0, md().off + Math.round((t - md().off) / b) * b) : t;
  };
  const nearIdx = t => { const bs = md().beats, i = lowerBound(bs, t); return i <= 0 ? 0 : i >= bs.length ? bs.length - 1 : (Math.abs(bs[i] - t) < Math.abs(bs[i - 1] - t) ? i : i - 1); };
  // Zeit, die n Beats nach einer Grid-Zeit liegt (n darf gebrochen sein), folgt auch einem schwankenden Tempo
  const beatsFrom = (t0, n) => {
    if (!dyn()) return t0 + n * 60 / md().bpm;
    const bs = md().beats, i0 = nearIdx(t0), f = Math.floor(n), fr = n - f, j = clamp(i0 + f, 0, bs.length - 2), lo = bs[j], hi = bs[j + 1] ?? lo;
    return lo + (hi - lo) * fr;
  };
  const beatsBetween = (t0, t1) => dyn() ? (() => { const bs = md().beats, i0 = nearIdx(t0), i1 = nearIdx(t1), seg = bs[Math.min(i1 + 1, bs.length - 1)] - bs[i1] || 1; return i1 - i0 + (t1 - bs[i1]) / seg; })() : (t1 - t0) / (60 / md().bpm);
  const qnt = t => quantOn() && hasGrid() ? snap(t) : t;
  const gridLines = (t0, t1) => {
    const m = md(), out = [];
    if (dyn()) { const ds = new Set((m.downs || []).map(x => Math.round(x * 1000))); for (let i = lowerBound(m.beats, t0); i < m.beats.length && m.beats[i] <= t1; i++) out.push({ t: m.beats[i], bar: ds.has(Math.round(m.beats[i] * 1000)) }); }
    else if (m.bpm > 0) { const b = 60 / m.bpm; for (let k = Math.ceil((t0 - m.off) / b); k <= Math.floor((t1 - m.off) / b); k++) out.push({ t: m.off + k * b, bar: ((k % 4) + 4) % 4 === 0 }); }
    return out;
  };
  // dynamisches Grid in ein festes umwandeln (Ausgleichsgerade durch alle Beats)
  const fitConst = () => {
    const m = md(); if (!dyn()) return; const bs = m.beats, n = bs.length; let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) { sx += i; sy += bs[i]; sxx += i * i; sxy += i * bs[i]; }
    const c1 = (n * sxy - sx * sy) / (n * sxx - sx * sx), c0 = (sy - c1 * sx) / n;
    const id = (m.downs && m.downs.length) ? Math.max(0, bs.findIndex(t => Math.abs(t - m.downs[0]) < .002)) : 0, bar = 4 * c1;
    m.bpm = r2(60 / c1); m.off = (((c0 + c1 * id) % bar) + bar) % bar; delete m.beats; delete m.downs;
  };
  const shiftGrid = dt => {
    const m = md(); if (dyn()) { m.beats = m.beats.map(t => r3(t + dt)); m.downs = (m.downs || []).map(t => r3(t + dt)); }
    else { const bar = 240 / m.bpm; m.off = (((m.off + dt) % bar) + bar) % bar; }
  };
  const setBpmKeep = nb => { // Tempo ändern, die Grid-Linie am Abspielkopf bleibt stehen
    const m = md(), t = cur(); fitConst();
    if (!(m.bpm > 0)) { m.bpm = r2(nb); m.off = t; }
    else { const p = 60 / m.bpm, k = Math.round((t - m.off) / p), tl = m.off + k * p; m.bpm = r2(clamp(nb, 20, 300)); const np = 60 / m.bpm, bar = 4 * np; m.off = (((tl - k * np) % bar) + bar) % bar; }
    m.auto = false;
  };
  const gridEdit = fn => { if (!hasGrid() && fn !== 'bpm') { toast('Erst ein Grid setzen (TAP oder Erkennung)'); return false; } return true; };
  const saveGrid = () => { saveDeck(); renderDeck(); };
  const load = () => {
    engKill(); fullBuf = null; idlePos = 0;
    if (playerUrl) URL.revokeObjectURL(playerUrl); playerUrl = URL.createObjectURL(tracks[idx].blob); a.src = playerUrl; applyRate();
    A = B = null; loopOn = false; peaks = null; rounds = 0; draw();
    const my = idx;
    decP = decodeTrack(tracks[idx].blob);
    decP.then(async d => {
      if (gone || my !== idx) return; peaks = d.peaks; ovCache = null; paintAll();
      if (d.buf && d.buf.length * d.buf.numberOfChannels * 4 <= 210e6) { fullBuf = d.buf; if (!a.paused && rate === 1 && gap === 0) toEngine(); } // Puffer bereit: ab jetzt Wiedergabe über die Engine
      nnHave = { final0: await nnHas('final0'), small0: await nnHas('small0') }; renderDeck(); // vorhandene Netze immer erkennen, auch wenn das Grid schon steht
      if (hasGrid()) return; // schon erkannt oder von Hand gesetzt
      const want = settings.get().nnModel; // freiwillig geladenes neuronales Netz, falls vorhanden
      if (want && nnHave[want]) await runNn(want, my); else await analyse(d.mono, d.sr, my);
    }).catch(() => { beatMsg = 'Takt nicht erkannt'; renderDeck(); });
  };
  const setRate = r => { rate = clamp(Math.round(r * 100) / 100, .25, 2); a.playbackRate = rate; if (eng && rate !== 1) toElement(true); else if (!a.paused && rate === 1 && useEng()) toEngine(); syncDeck(); const rt = $('#rt'); if (rt) { if (![...rt.options].some(o => +o.value === rate)) draw(); else rt.value = rate; } };
  // Der ganze Track liegt dekodiert im Speicher und wird über Web Audio abgespielt.
  // Springen, Loop setzen, Loop ändern und Loop verlassen geschehen sofort und samplegenau, ohne zu suchen und ohne Warten:
  //  - Loop setzen oder ändern: loopStart und loopEnd der laufenden Quelle werden direkt umgestellt
  //  - Springen oder Start am Loop-Anfang: eine neue Quelle beginnt in 3 Millisekunden am Zielpunkt
  // Das Audio-Element bleibt nur für Tempo ungleich 100 % (Tonhöhe bleibt erhalten) und solange der Puffer noch lädt.
  let decP = null, fullBuf = null, eng = null, idlePos = 0, lastPos = 0;
  const useEng = () => !!fullBuf && rate === 1 && gap === 0 && !gone;
  const engPos = () => {
    if (!eng) return idlePos; const c = ac().currentTime; let p = eng.p0 + Math.max(0, c - eng.t0);
    if (eng.loop && p >= eng.B) p = eng.A + ((p - eng.A) % (eng.B - eng.A));
    return Math.min(p, dur());
  };
  const cur = () => eng ? engPos() : a.paused ? idlePos : a.currentTime;
  const playing = () => !!eng || !a.paused;
  const engKill = () => { if (!eng) return; try { eng.src.onended = null; eng.src.stop(); eng.src.disconnect(); } catch {} eng = null; };
  const engStart = pos => {
    const c = ac(); engKill(); audioMode('playback'); // hörbar auch bei stummem Klingelschalter
    const lp = loopOn && canLoop(), p = clamp(lp && pos >= B ? A : pos, 0, Math.max(0, dur() - .02)), src = c.createBufferSource(), when = c.currentTime + .003;
    src.buffer = fullBuf; if (lp) { src.loop = true; src.loopStart = A; src.loopEnd = B; }
    src.connect(c.destination); src.start(when, p);
    eng = { src, t0: when, p0: p, A, B, loop: lp }; lastPos = p;
    src.onended = () => { if (eng && eng.src === src) { idlePos = dur(); eng = null; updateIcons(); } };
    c.onstatechange = () => { if (eng && c.state !== 'running') { c.resume().catch(() => {}); setTimeout(() => { if (eng && ac().state !== 'running') toElement(true); }, 800); } };
    updateIcons();
  };
  // Loop an der laufenden Quelle ändern, ohne sie neu zu starten
  const engLoop = () => {
    if (!eng) return; const p = engPos(), lp = loopOn && canLoop();
    if (lp && (p >= B || p < A - .5)) { engStart(A); return; } // außerhalb des Loops: an den Anfang springen
    const c = ac().currentTime; eng.p0 = p; eng.t0 = c; eng.A = A; eng.B = B; eng.loop = lp; eng.src.loop = lp; if (lp) { eng.src.loopStart = A; eng.src.loopEnd = B; }
    lastPos = p;
  };
  // Zwischen Engine und Audio-Element wechseln (Tempo, Hintergrund, Puffer noch nicht fertig)
  const toElement = resume => { const p = engPos(); engKill(); idlePos = p; a.currentTime = p; if (resume) playEl(); updateIcons(); };
  const toEngine = () => { const p = a.currentTime; a.pause(); idlePos = p; engStart(p); };
  const updateIcons = () => { const p = $('#pp'); if (p) p.innerHTML = playing() ? I.pause : I.play; syncDeck(); };
  const cancelGap = () => { if (inGap) { clearTimeout(inGap); inGap = null; } };
  const seek = t => {
    t = clamp(t, 0, dur());
    if (loopOn && canLoop() && (t < A - .001 || t >= B)) { loopOn = false; if (eng) engLoop(); renderDeck(); } // außerhalb des Loops springen: Loop verlassen
    if (eng) { engStart(t); return; }
    idlePos = t; a.currentTime = t;
  };
  const play = () => {
    ac(); cancelGap();
    let p = cur(); if (loopOn && canLoop() && (p < A - .05 || p >= B)) p = A;
    if (useEng()) { engStart(p); return; }
    a.currentTime = p; playEl();
  };
  const pause = () => { cancelGap(); if (eng) { idlePos = engPos(); engKill(); } else { idlePos = a.currentTime; a.pause(); } updateIcons(); };
  const toggle = () => !playing() ? play() : pause();
  const wrap = () => { // nur Audio-Element (Tempo ungleich 100 % oder Pause zwischen den Runden)
    rounds++;
    if (train && rate < 1 && rounds % 2 === 0) setRate(Math.min(1, rate + .05));
    if (gap > 0) { a.pause(); idlePos = A; a.currentTime = A; inGap = setTimeout(() => { inGap = null; if (!gone) playEl(); }, gap * 1000); } else a.currentTime = A;
    syncDeck();
  };
  // Loop-Bedienung wie am DJ-Pult
  const loopIn = () => { A = qnt(cur()); if (B != null && B <= A + .1) { B = null; loopOn = false; } engLoop(); renderDeck(); };
  const loopOut = () => {
    if (A == null) return toast('Erst IN setzen'); if (cur() <= A + .1) return toast('OUT muss nach IN liegen');
    B = qnt(cur()); if (B <= A + .1 && hasGrid()) B = beatsFrom(A, 1); loopOn = true; rounds = 0;
    if (eng) engStart(A); else { idlePos = A; a.currentTime = A; if (!playing()) play(); }
    renderDeck();
  };
  const reloop = () => {
    if (!canLoop()) return toast('Erst IN und OUT setzen'); loopOn = !loopOn; rounds = 0;
    if (eng) engLoop(); else if (loopOn && (cur() < A || cur() >= B)) { idlePos = A; a.currentTime = A; }
    renderDeck();
  };
  const autoLoop = n => {
    // am Grid: Start auf dem nächsten Beat, Ende n Beats später (folgt dem Grid, auch bei Tempowechseln)
    const g = hasGrid(), st = g ? snap(cur()) : cur(), en = g ? beatsFrom(st, n) : st + n;
    A = clamp(st, 0, Math.max(0, dur() - .2)); B = Math.min(dur(), en); loopOn = true; rounds = 0;
    if (eng) engLoop(); else { if (cur() < A || cur() >= B) { idlePos = A; a.currentTime = A; } if (!playing()) play(); }
    renderDeck();
  };
  const resize = f => {
    if (!canLoop()) return; let nb = hasGrid() ? beatsFrom(A, beatsBetween(A, B) * f) : A + (B - A) * f;
    B = clamp(nb, A + .1, dur()); if (eng) engLoop(); else if (cur() >= B) { idlePos = A; a.currentTime = A; } renderDeck();
  };

  let beatMsg = "", ovCache = null, lastPaint = 0;
  const analyse = async (mono, sr, my) => {
    beatMsg = 'Takt wird erkannt …'; renderDeck();
    try {
      const r = await detectBeats(mono, sr); if (gone || my !== idx) return;
      const m = md(); delete m.beats; delete m.downs; m.bpm = Math.round(r.bpm * 100) / 100; m.off = r.off; m.auto = 'klassisch'; saveDeck();
      beatMsg = 'Automatisch erkannt'; renderDeck();
    } catch (e) { beatMsg = 'Takt nicht erkannt, bitte mit TAP setzen'; renderDeck(); }
  };
  // Neuronales Netz (Beat This!)
  const updateNn = () => {
    if (!deck || !nnBusy) return; const bar = $('#nnp', deck), tx = $('#nnt', deck);
    if (bar) bar.style.width = Math.round(nnBusy.p * 100) + '%'; if (tx) tx.textContent = `${nnBusy.stage} ${Math.round(nnBusy.p * 100)} %`;
  };
  const runNn = async (id, my = idx) => {
    if (nnBusy) return; const job = nnDetect(tracks[my].blob, id, (p, stage) => { if (nnBusy) { nnBusy.p = p; nnBusy.stage = stage; updateNn(); } });
    nnBusy = { kind: 'run', p: 0, stage: 'Starte', cancel: () => job.cancel() }; beatMsg = 'Neuronales Netz erkennt den Takt …'; renderDeck();
    try {
      const r = await job.promise; if (gone || my !== idx) { nnBusy = null; return; }
      if (r.beats.length < 8) throw new Error('zu wenige Beats gefunden');
      const m = md(), iv = r.beats.slice(1).map((b, i) => b - r.beats[i]).sort((x, y) => x - y), med = iv[iv.length >> 1];
      m.beats = r.beats.map(r3); m.downs = r.downs.map(r3); m.bpm = r2(60 / med); m.off = r.downs.length ? r.downs[0] : r.beats[0]; m.auto = 'neuronal';
      nnBusy = null; beatMsg = 'Mit neuronalem Netz erkannt'; saveDeck(); renderDeck();
    } catch (e) { nnBusy = null; beatMsg = e.message === 'abgebrochen' ? '' : 'Erkennung mit neuronalem Netz fehlgeschlagen: ' + e.message; renderDeck(); }
  };
  const dlNn = async id => {
    if (nnBusy) return; const ctl = new AbortController(); nnBusy = { kind: 'dl', p: 0, stage: 'Lade', cancel: () => ctl.abort() }; renderDeck();
    try { await nnDownload(id, p => { nnBusy.p = p; updateNn(); }, ctl.signal); nnHave[id] = true; save({ nnModel: id }); nnBusy = null; renderDeck(); toast('Neuronales Netz geladen'); }
    catch (e) { nnBusy = null; renderDeck(); if (e.name !== 'AbortError') toast('Download fehlgeschlagen: ' + e.message, 4500); }
  };
  const tick = () => {
    if (gone) return;
    const t = cur();
    if (eng && eng.loop) { if (t < lastPos - (eng.B - eng.A) / 2) { rounds++; syncDeck(); } lastPos = t; }
    if (!eng && loopOn && canLoop() && !a.paused && !inGap && t >= B - .015) wrap();
    const curEl = $('#cur'); if (curEl) curEl.textContent = fmtTime(t);
    const sk = $('#sk'); if (sk && document.activeElement !== sk) sk.value = t;
    if (deck) { if (!lastPaint || performance.now() - lastPaint > 30) { paintAll(); lastPaint = performance.now(); } const tm = $('#dt', deck); if (tm) tm.textContent = ft(t); const rm = $('#dr', deck); if (rm) rm.textContent = '−' + ft(dur() - t); }
    raf = requestAnimationFrame(tick);
  };

  // ---------- Zeichnen ----------
  const canvasSize = cv => { const w = cv.clientWidth || 300, h = cv.clientHeight || 80, d = Math.min(2, window.devicePixelRatio || 1); if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); } const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]; };
  const paintAll = () => { if (!deck) return; paintZoom(); paintOverview(); };
  const paintZoom = () => {
    const cv = $('#wz', deck); if (!cv) return; const [g, w, h] = canvasSize(cv), t0 = cur(), pps = w / zoom, left = t0 - zoom / 2, X = t => (t - left) * pps;
    if (A != null) { const xa = X(A), xb = B != null ? X(B) : w + 5; g.fillStyle = `rgba(${pal().rgb},.22)`; g.fillRect(xa, 0, xb - xa, h); }
    for (const { t, bar } of gridLines(left, left + zoom)) { const x = Math.round(X(t)) + .5; g.strokeStyle = bar ? 'rgba(255,255,255,.4)' : 'rgba(255,255,255,.16)'; g.lineWidth = bar ? 1.5 : 1; g.beginPath(); g.moveTo(x, bar ? 0 : h * .3); g.lineTo(x, bar ? h : h * .7); g.stroke(); }
    if (peaks) {
      // Ein geschlossener Umriss aus den Spitzenwerten: jeder Wert wirkt anteilig, so wandert das Bild ruhig und ohne Flackern
      const i0 = Math.max(0, Math.floor(left * 100) - 1), i1 = Math.min(peaks.length - 1, Math.ceil((left + zoom) * 100) + 1), mid = h / 2, amp = (h - 10) / 2;
      if (i1 > i0) {
        const step = Math.max(1, Math.floor((i1 - i0) / (w * 1.2))), pts = [];
        for (let q = i0; q <= i1; q += step) { let m = peaks[q]; for (let r = 1; r < step && q + r <= i1; r++) if (peaks[q + r] > m) m = peaks[q + r]; pts.push([X((q + step / 2) / 100), Math.max(.6, m * amp)]); }
        g.beginPath(); pts.forEach(([x, a], k) => k ? g.lineTo(x, mid - a) : g.moveTo(x, mid - a)); for (let k = pts.length - 1; k >= 0; k--) g.lineTo(pts[k][0], mid + pts[k][1]); g.closePath();
        g.fillStyle = pal().w; g.fill();
      }
    }
    g.font = '700 11px system-ui';
    md().cues.forEach((c, i) => { if (c == null) return; const x = X(c); if (x < -4 || x > w + 4) return; g.fillStyle = pal().cues[i]; g.fillRect(x - 1, 0, 2, h); g.fillRect(x, 0, 14, 14); g.fillStyle = '#000'; g.fillText(i + 1, x + 4, 11); });
    for (const [t, lab] of [[A, 'IN'], [B, 'OUT']]) if (t != null) { const x = X(t); g.fillStyle = pal().c; g.fillRect(x - 1.5, 0, 3, h); g.fillText(lab, clamp(x + (lab === 'IN' ? 5 : -24), 2, w - 26), h - 5); }
    g.fillStyle = '#fff'; g.fillRect(w / 2 - 1, 0, 2, h);
  };
  const paintOverview = () => {
    const cv = $('#wo', deck); if (!cv) return; const [g, w, h] = canvasSize(cv), D = dur() || 1, X = t => clamp(t / D, 0, 1) * w;
    if (peaks && (!ovCache || ovCache.w !== w || ovCache.h !== h || ovCache.pk !== peaks)) {
      const oc = document.createElement('canvas'); oc.width = cv.width; oc.height = cv.height; const og = oc.getContext('2d'), d = cv.width / w;
      og.setTransform(d, 0, 0, d, 0, 0); og.fillStyle = pal().w; og.globalAlpha = .8;
      const per = peaks.length / w; og.beginPath(); const top = [], bot = [];
      for (let x = 0; x < w; x++) { let m = 0; for (let j = Math.floor(x * per); j < Math.min(peaks.length, Math.floor((x + 1) * per) + 1); j++) if (peaks[j] > m) m = peaks[j]; const a = Math.max(.5, m * (h - 4) / 2); top.push([x + .5, h / 2 - a]); bot.push([x + .5, h / 2 + a]); }
      top.forEach(([x, y], k) => k ? og.lineTo(x, y) : og.moveTo(x, y)); for (let k = bot.length - 1; k >= 0; k--) og.lineTo(bot[k][0], bot[k][1]); og.closePath(); og.fill();
      ovCache = { c: oc, w, h, pk: peaks };
    }
    if (A != null) { g.fillStyle = `rgba(${pal().rgb},.3)`; g.fillRect(X(A), 0, (B != null ? X(B) : w) - X(A), h); }
    if (ovCache) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(ovCache.c, 0, 0); g.restore(); }
    md().cues.forEach((c, i) => { if (c != null) { g.fillStyle = pal().cues[i]; g.fillRect(X(c) - 1, 0, 2, h); } });
    g.fillStyle = '#fff'; g.fillRect(X(cur()) - 1, 0, 2, h);
  };

  // ---------- Kompakter Player ----------
  const draw = () => {
    const nm = `<div class="nm2">${tracks.length > 1
      ? `<select class="inp" id="tsel">${tracks.map((t, i) => `<option value="${i}"${i === idx ? ' selected' : ''}>${esc(t.name.replace(/\.[^.]+$/, ''))}</option>`).join('')}</select>`
      : `<b>${esc(s.title || tracks[0].name.replace(/\.[^.]+$/, ''))}</b>`}<span class="num"><span id="cur">${fmtTime(cur())}</span> / <span id="dur">${fmtTime(dur())}</span></span></div>`;
    const rates = [...new Set([...RATES, rate])].sort((x, y) => x - y);
    p.innerHTML = `<div class="in">
      <div class="row" style="gap:8px;flex-wrap:nowrap">
        <button class="btn icon pri" id="pp" aria-label="Abspielen">${!playing() ? I.play : I.pause}</button>${nm}
        <button class="btn sm${loopOn ? ' on' : ''}" id="lo" title="Looper öffnen" aria-label="Looper öffnen">${I.loop}</button>
        <select class="inp" id="rt" style="min-height:34px;width:72px;padding:4px" aria-label="Tempo">${rates.map(r => `<option value="${r}"${r === rate ? ' selected' : ''}>${Math.round(r * 100)} %</option>`).join('')}</select>
      </div>
      <input type="range" id="sk" min="0" max="${dur()}" step="0.1" value="${cur()}" class="pk" aria-label="Position">
    </div>`;
    $('#pp').onclick = toggle;
    if ($('#tsel')) $('#tsel').onchange = e => { idx = +e.target.value; load(); };
    $('#lo').onclick = openDeck;
    $('#rt').onchange = e => { train = false; setRate(+e.target.value); };
    $('#sk').oninput = e => { seek(+e.target.value); };
  };

  // ---------- Deck ----------
  const openDeck = () => { if (deck) return; deck = document.createElement('div'); deck.className = 'deck'; document.body.appendChild(deck); document.body.classList.add('deck-open'); renderDeck(); };
  const closeDeck = () => { if (deck) { deck.remove(); deck = null; } document.body.classList.remove('deck-open'); draw(); };
  const loopInfo = () => {
    const b = beat(); if (!canLoop()) return 'kein Loop'; const len = B - A;
    return `${ft(A)} → ${ft(B)} · ${b ? (len / b).toFixed(len / b % 1 ? 1 : 0) + ' Beats' : len.toFixed(1) + ' s'}${loopOn && rounds ? ' · Runde ' + rounds : ''}`;
  };
  const syncDeck = () => {
    if (!deck) return;
    const set = (sel, fn) => { const e = $(sel, deck); if (e) fn(e); };
    set('#r1', e => e.textContent = (rate * 100).toFixed(0) + ' %'); set('#rg', e => e.value = rate);
    set('.dk-li', e => { e.textContent = loopInfo(); e.classList.toggle('hot', loopOn); }); set('#pl', e => e.innerHTML = !playing() ? I.play : I.pause);
  };
  const gridSheet = () => {
    const m = md(), sel = settings.get().nnModel || 'final0', have = !!nnHave[sel], busy = nnBusy;
    const stat = busy ? `${busy.stage} ${Math.round(busy.p * 100)} %` : have ? 'Bereit, die Erkennung läuft auf dem Gerät' : 'Dieses neuronale Netz ist noch nicht geladen';
    return `<div class="dk-sheet">
      <div class="sh-h"><b>Grid</b><span class="mut">${hasGrid() ? (dyn() ? 'dynamisch, ' + m.beats.length + ' Beats' : 'fest') : 'noch keins'}</span><button class="dk-b s" id="gx" aria-label="Schließen">${I.x}</button></div>
      <div class="sh-r s5"><button class="dk-b" data-bpm="-1">−1</button><button class="dk-b" data-bpm="-0.1">−0,1</button><span class="sh-v num">${hasGrid() ? m.bpm.toFixed(2) : '·'}<small>BPM</small></span><button class="dk-b" data-bpm="0.1">+0,1</button><button class="dk-b" data-bpm="1">+1</button></div>
      <div class="sh-r s5"><button class="dk-b" id="gh">÷2</button><button class="dk-b" id="gd">×2</button><button class="dk-b" id="tap2">TAP</button><button class="dk-b" id="gb" title="Nächste Grid-Linie auf die aktuelle Stelle ziehen">Beat hier</button><button class="dk-b" id="g1" title="Nächsten Beat zur Eins machen">Eins hier</button></div>
      <div class="sh-r s5"><button class="dk-b" data-sh="-50">−50 ms</button><button class="dk-b" data-sh="-10">−10</button><button class="dk-b ${gridDrag ? 'lit' : ''}" id="gdrag" title="In der Wellenform ziehen verschiebt das Grid">Ziehen</button><button class="dk-b" data-sh="10">+10</button><button class="dk-b" data-sh="50">+50 ms</button></div>
      <div class="sh-r s3"><button class="dk-b" id="gcl">Klassisch erkennen</button><button class="dk-b" id="gdel">Grid löschen</button><button class="dk-b ${quantOn() ? 'lit' : ''}" id="gq" title="IN, OUT, Auto-Loop und Marken rasten am Grid ein">Einrasten</button></div>
      <div class="sh-t">Neuronales Netz „Beat This!“ <small>optional, genauer, auch bei Tempowechseln</small></div>
      <div class="sh-seg" id="nnm" role="radiogroup" aria-label="Neuronales Netz wählen">${Object.entries(MODELS).map(([k, v]) => `<button role="radio" aria-checked="${k === sel}" data-nm="${k}" class="${k === sel ? 'on' : ''}" ${busy ? 'disabled' : ''}><b>${v.label}</b><span>${mb(v.bytes)} · ${nnHave[k] ? 'geladen' : 'nicht geladen'}</span></button>`).join('')}</div>
      <div class="sh-r s2">
        ${busy ? '<button class="dk-b" id="nnc">Abbrechen</button><span></span>' : have ? '<button class="dk-b lit" id="nnr">Mit neuronalem Netz erkennen</button><button class="dk-b" id="nnd">Löschen</button>' : '<button class="dk-b lit" id="nnl">Neuronales Netz laden</button><span></span>'}</div>
      <div class="sh-bar"><i id="nnp" style="width:${busy ? Math.round(busy.p * 100) : 0}%"></i></div>
      <small class="sh-n" id="nnt">${esc(stat)}</small>
      <small class="sh-n mut">${MODELS[sel].note}. Der Download kommt einmalig von huggingface.co (nur die Modelldatei, es werden keine Daten von dir gesendet).</small>
    </div>`;
  };
  const renderDeck = () => {
    if (!deck) return;
    const m = md(), b = beat(), ml = myLoops(), unit = b ? 'Beats' : 'Sek.', pads = [1, 2, 4, 8, 16];
    deck.innerHTML = `<div class="dk">
      <div class="dk-h"><div class="dk-t">${tracks.length > 1 ? `<select class="inp" id="dsel">${tracks.map((t, i) => `<option value="${i}"${i === idx ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select>` : esc(tracks[0].name)}</div>
        <span class="dk-zm"><button class="dk-b s" id="zo" aria-label="Verkleinern">−</button><span>Zoom</span><button class="dk-b s" id="zi" aria-label="Vergrößern">+</button></span><button class="dk-b s" id="dx" aria-label="Schließen">${I.x}</button></div>
      ${!settings.get().deckHint ? '<div class="dk-hint"><b>So funktioniert das Deck</b><ul><li><b>IN</b> und <b>OUT</b> setzen die Schleife, <b>Auto-Loop</b> startet sie am Beat-Grid</li><li>Wellenform ziehen spult, die orangen Marken ziehen verschiebt den Loop</li><li><b>Cues</b>: tippen setzt oder springt, halten löscht</li><li><b>Grid ▸</b> stellt Tempo, Versatz und das neuronale Netz zur Takt-Erkennung ein</li></ul><button class="dk-b" id="hx">Verstanden</button></div>' : ''}
      <canvas id="wz" class="wz" aria-label="Wellenform, ziehen zum Spulen, Loop-Marken ziehen zum Verschieben"></canvas>
      <canvas id="wo" class="wo" aria-label="Übersicht, tippen zum Springen"></canvas>
      <div class="dk-tm"><span class="num" id="dt">${ft(cur())}</span><span class="num dk-li${loopOn ? ' hot' : ''}">${loopInfo()}</span><span class="num" id="dr">−${ft(dur() - cur())}</span></div>
      <div class="dk-r dk-tr">
        <button class="dk-b" id="cue" aria-label="Zum Loop-Start oder Anfang">${I.skip}</button>
        <button class="dk-b play" id="pl" aria-label="Abspielen oder Pause">${!playing() ? I.play : I.pause}</button>
        <button class="dk-b" id="bk5" aria-label="5 Sekunden zurück">−5 s</button><button class="dk-b" id="fw5" aria-label="5 Sekunden vor">+5 s</button>
      </div>
      <div class="dk-r c5"><i>Loop</i>
        <button class="dk-b ${A != null ? 'lit' : ''}" id="in">IN</button><button class="dk-b ${B != null ? 'lit' : ''}" id="out">OUT</button>
        <button class="dk-b ${loopOn ? 'hot' : ''}" id="rl">${loopOn ? 'EXIT' : canLoop() ? 'RELOOP' : 'LOOP'}</button>
        <button class="dk-b" id="hf" aria-label="Loop halbieren">÷2</button><button class="dk-b" id="dbl" aria-label="Loop verdoppeln">×2</button>
      </div>
      <div class="dk-r c5"><i>Auto<small>${unit}</small></i>${pads.map(n => `<button class="dk-b" data-al="${n}">${n}</button>`).join('')}</div>
      <div class="dk-r c4"><i>Cues<small>halten: weg</small></i>${m.cues.map((c, i) => `<button class="dk-b cue" data-cue="${i}" style="--c:${pal().cues[i]}"${c != null ? ' data-set="1"' : ''}>${i + 1}${c != null ? `<small>${ft(c)}</small>` : ''}</button>`).join('')}</div>
      <div class="dk-r tp"><i>Tempo</i><input type="range" id="rg" min="0.5" max="1.25" step="0.01" value="${rate}"><button class="dk-b" id="r1">${(rate * 100).toFixed(0)} %</button>
        <button class="dk-b ${train ? 'lit' : ''}" id="tr" title="Alle zwei Runden 5 % schneller">Training</button>
        <select class="inp" id="gp" aria-label="Pause zwischen den Runden">${[0, 1, 2, 3, 5].map(g => `<option value="${g}"${g === gap ? ' selected' : ''}>${g ? 'Pause ' + g + ' s' : 'Pause aus'}</option>`).join('')}</select></div>
      <div class="dk-r rs"><i>${hasGrid() ? m.bpm.toFixed(1) : '·'}<small>${nnBusy && nnBusy.kind === 'run' ? 'erkenne …' : m.auto ? 'BPM ' + (m.auto === true ? 'auto' : String(m.auto).replace(/^Netz/, 'neuronal').replace(', bearbeitet', '')) : 'BPM'}</small></i>
        <button class="dk-b" id="tap">TAP</button><button class="dk-b" id="grid" title="Taktanfang an die aktuelle Stelle setzen">Eins hier</button><button class="dk-b ${gridOpen ? 'lit' : ''}" id="gedit">Grid ▸</button></div>
      <div class="dk-r sv"><button class="dk-b s3" id="sv">+ Loop</button><div class="dk-chips">${ml.length ? ml.map(l => `<span class="dk-chip"><button data-l="${l.id}">${esc(l.name)} <small>${ft(l.a)}</small></button><button data-x="${l.id}" aria-label="Löschen">×</button></span>`).join('') : '<span class="mut small">Gespeicherte Loops erscheinen hier</span>'}</div></div>
      ${gridOpen ? gridSheet() : ''}
    </div>`;
    const q = sel => $(sel, deck);
    if (q('#hx')) q('#hx').onclick = () => { save({ deckHint: true }); renderDeck(); };
    q('#dx').onclick = closeDeck; if (q('#dsel')) q('#dsel').onchange = e => { idx = +e.target.value; load(); renderDeck(); };
    q('#pl').onclick = () => { toggle(); syncDeck(); }; q('#cue').onclick = () => seek(loopOn && canLoop() ? A : 0);
    q('#bk5').onclick = () => seek(cur() - 5); q('#fw5').onclick = () => seek(cur() + 5);
    q('#zi').onclick = () => { zoom = Math.max(2, zoom / 1.6); }; q('#zo').onclick = () => { zoom = Math.min(40, zoom * 1.6); };
    q('#in').onclick = loopIn; q('#out').onclick = loopOut; q('#rl').onclick = reloop; q('#hf').onclick = () => resize(.5); q('#dbl').onclick = () => resize(2);
    deck.querySelectorAll('[data-al]').forEach(x => x.onclick = () => autoLoop(+x.dataset.al));
    q('#rg').oninput = e => { train = false; setRate(+e.target.value); }; q('#r1').onclick = () => { train = false; setRate(1); };
    q('#tr').onclick = () => { train = !train; if (train && rate >= 1) { setRate(.7); toast('Training startet bei 70 %'); } renderDeck(); };
    q('#gp').onchange = e => { gap = +e.target.value; };
    // Grid
    let taps = [];
    const tapBpm = () => {
      const n = performance.now(); if (taps.length && n - taps[taps.length - 1] > 2000) taps = []; taps.push(n);
      if (taps.length < 2) return toast('Weiter im Takt tippen');
      const iv = (taps[taps.length - 1] - taps[0]) / (taps.length - 1), had = hasGrid(); fitConst(); const t = cur();
      md().bpm = Math.round(60000 / iv * 10) / 10; md().auto = false; if (!had) md().off = t; saveGrid();
    };
    q('#tap').onclick = tapBpm;
    q('#grid').onclick = () => { if (!hasGrid()) return toast('Erst BPM tippen (TAP) oder erkennen'); gridOne(); };
    const gridOne = () => {
      const t = cur(), m = md(), sn = snap(t);
      if (dyn()) { const bs = m.beats, i0 = bs.findIndex(x => x === sn); m.downs = bs.filter((_, i) => ((i - i0) % 4 + 4) % 4 === 0).map(r3); } else m.off = sn;
      toast('Taktanfang gesetzt (4/4)'); saveGrid();
    };
    q('#gedit').onclick = () => { gridOpen = !gridOpen; renderDeck(); };
    if (gridOpen) {
      q('#gx').onclick = () => { gridOpen = false; gridDrag = false; renderDeck(); };
      deck.querySelectorAll('[data-bpm]').forEach(x => x.onclick = () => { const m = md(); if (!hasGrid()) { m.bpm = 120; m.off = cur(); } fitConst(); setBpmKeep(m.bpm + +x.dataset.bpm); saveGrid(); });
      deck.querySelectorAll('[data-sh]').forEach(x => x.onclick = () => { if (!gridEdit()) return; shiftGrid(+x.dataset.sh / 1000); md().auto = /^(Netz|neuronal)$/.test(md().auto) ? 'neuronal, bearbeitet' : md().auto; saveGrid(); });
      q('#gh').onclick = () => { if (!gridEdit()) return; fitConst(); setBpmKeep(md().bpm / 2); saveGrid(); };
      q('#gd').onclick = () => { if (!gridEdit()) return; fitConst(); setBpmKeep(md().bpm * 2); saveGrid(); };
      q('#tap2').onclick = tapBpm;
      q('#gb').onclick = () => { if (!gridEdit()) return; shiftGrid(cur() - snap(cur())); saveGrid(); };
      q('#g1').onclick = () => { if (!gridEdit()) return; gridOne(); };
      q('#gdrag').onclick = () => { gridDrag = !gridDrag; renderDeck(); if (gridDrag) toast('In der Wellenform ziehen verschiebt das Grid'); };
      q('#gcl').onclick = async () => { if (nnBusy) return; const m = md(); delete m.beats; delete m.downs; m.bpm = 0; m.off = 0; m.auto = false; try { const d = await decodeTrack(tracks[idx].blob); await analyse(d.mono, d.sr, idx); } catch { beatMsg = 'Takt nicht erkannt'; renderDeck(); } };
      q('#gdel').onclick = () => { const m = md(); delete m.beats; delete m.downs; m.bpm = 0; m.off = 0; m.auto = false; beatMsg = ''; saveGrid(); };
      q('#gq').onclick = () => { save({ quant: !quantOn() }); renderDeck(); };
      const selId = () => settings.get().nnModel || 'final0';
      deck.querySelectorAll('[data-nm]').forEach(x => x.onclick = () => { save({ nnModel: x.dataset.nm }); renderDeck(); });
      if (q('#nnl')) q('#nnl').onclick = () => dlNn(selId());
      if (q('#nnr')) q('#nnr').onclick = () => runNn(selId());
      if (q('#nnd')) q('#nnd').onclick = async () => { const id = selId(); if (!confirm(`${MODELS[id].label} vom Gerät löschen? Du kannst es später neu laden.`)) return; await nnRemove(id); nnHave[id] = false; renderDeck(); };
      if (q('#nnc')) q('#nnc').onclick = () => nnBusy && nnBusy.cancel();
    }
    // Cues: tippen = setzen/springen, halten = löschen
    deck.querySelectorAll('[data-cue]').forEach(x => {
      const i = +x.dataset.cue; let t = null, long = false;
      x.onpointerdown = () => { long = false; t = setTimeout(() => { long = true; if (md().cues[i] != null) { md().cues[i] = null; saveDeck(); renderDeck(); } }, 600); };
      x.onpointerup = x.onpointerleave = x.onpointercancel = () => clearTimeout(t);
      x.onclick = () => { if (long) return; if (md().cues[i] == null) { md().cues[i] = cur(); saveDeck(); renderDeck(); } else { seek(md().cues[i]); if (!playing()) play(); } };
    });
    q('#sv').onclick = async () => {
      if (!canLoop()) return toast('Erst IN und OUT setzen');
      const name = (prompt('Name für diesen Loop', `Loop ${ml.length + 1}`) || '').trim(); if (!name) return;
      loops.push({ id: uid(), name, a: A, b: B, file: tracks[idx].id }); await saveDeck(); renderDeck(); toast('Loop gespeichert');
    };
    deck.querySelectorAll('[data-l]').forEach(x => x.onclick = () => { const l = loops.find(y => y.id === x.dataset.l); if (!l) return; A = l.a; B = l.b; loopOn = true; rounds = 0; seek(A); if (!playing()) play(); renderDeck(); });
    deck.querySelectorAll('[data-x]').forEach(x => x.onclick = async () => {
      const l = loops.find(y => y.id === x.dataset.x); if (!l) return; loops = loops.filter(y => y !== l); await saveDeck(); renderDeck();
      toast(`Loop „${l.name}“ gelöscht`, 6000, { fn: async () => { loops.push(l); await saveDeck(); renderDeck(); } });
    });
    // Zoom-Wellenform: ziehen = spulen, Loop-Marken nahe am Finger = verschieben
    const wz = q('#wz'); let drag = null;
    const pps = () => wz.getBoundingClientRect().width / zoom, tAt = e => cur() + (e.clientX - wz.getBoundingClientRect().left - wz.getBoundingClientRect().width / 2) / pps();
    wz.style.touchAction = 'none'; wz.classList.toggle('grid-drag', gridDrag);
    wz.onpointerdown = e => {
      wz.setPointerCapture(e.pointerId); const t = tAt(e), near = x => x != null && Math.abs(x - t) * pps() < 18;
      if (gridDrag) { const m = md(); drag = { k: 'grid', x: e.clientX, snap: JSON.stringify({ off: m.off, beats: m.beats, downs: m.downs }) }; return; }
      drag = near(A) && (!near(B) || Math.abs(A - t) <= Math.abs(B - t)) ? { k: 'A' } : near(B) ? { k: 'B' } : { k: 'scrub', x: e.clientX, t0: cur(), was: playing() };
    };
    wz.onpointermove = e => {
      if (!drag) return;
      if (drag.k === 'grid') { const m = md(), o = JSON.parse(drag.snap); Object.assign(m, { off: o.off, beats: o.beats, downs: o.downs }); if (!o.beats) { delete m.beats; delete m.downs; } shiftGrid((e.clientX - drag.x) / pps()); }
      else if (drag.k === 'scrub') seek(drag.t0 - (e.clientX - drag.x) / pps());
      else if (drag.k === 'A') A = clamp(Math.min(qnt(tAt(e)), B != null ? B - .1 : 1e9), 0, dur()); else B = clamp(Math.max(qnt(tAt(e)), A + .1), 0, dur());
    };
    wz.onpointerup = wz.onpointercancel = () => { const k = drag && drag.k; drag = null; if (k === 'grid') { md().auto = /^(Netz|neuronal)$/.test(md().auto) ? 'neuronal, bearbeitet' : md().auto; saveDeck(); renderDeck(); } else if (k === 'A' || k === 'B') { engLoop(); renderDeck(); } };
    const wo = q('#wo'); const seekO = e => { const r = wo.getBoundingClientRect(); seek((e.clientX - r.left) / r.width * dur()); }; let od = false;
    wo.style.touchAction = 'none'; wo.onpointerdown = e => { od = true; wo.setPointerCapture(e.pointerId); seekO(e); }; wo.onpointermove = e => { if (od) seekO(e); }; wo.onpointerup = wo.onpointercancel = () => { od = false; };
    paintAll();
  };

  a.addEventListener('loadedmetadata', () => { applyRate(); const sk = $('#sk'); if (sk) sk.max = dur(); $('#dur') && ($('#dur').textContent = fmtTime(dur())); });
  a.addEventListener('canplay', applyRate);
  let recovered = false;
  a.addEventListener('playing', () => { recovered = false; playRetry = 0; applyRate(); });
  a.addEventListener('error', () => { // Datei neu anbinden, einmal pro Störung
    if (gone || recovered) return; recovered = true; const t = a.currentTime || 0;
    if (playerUrl) URL.revokeObjectURL(playerUrl); playerUrl = URL.createObjectURL(tracks[idx].blob); a.src = playerUrl; a.currentTime = t; toast('Wiedergabe neu verbunden');
  });
  // In den Hintergrund: die Schleife über Web Audio wird dort von iOS angehalten, das Audio-Element läuft weiter
  const onVis = () => { if (document.hidden && eng) toElement(true); };
  document.addEventListener('visibilitychange', onVis);
  // Sperrbildschirm und Kontrollzentrum: Titel und Tasten
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: s.title || 'OpenFret', artist: s.artist || 'OpenFret' });
      navigator.mediaSession.setActionHandler('play', () => play()); navigator.mediaSession.setActionHandler('pause', () => pause());
      navigator.mediaSession.setActionHandler('seekbackward', () => seek(cur() - 10)); navigator.mediaSession.setActionHandler('seekforward', () => seek(cur() + 10));
    } catch {}
  }
  a.addEventListener('play', () => { applyRate(); updateIcons(); keepAwake(true); });
  a.addEventListener('pause', () => updateIcons());
  a.addEventListener('ended', () => { if (loopOn && canLoop()) { wrap(); if (!inGap) playEl(); } });
  playerStop = () => {
    gone = true; cancelAnimationFrame(raf); cancelGap(); document.removeEventListener('visibilitychange', onVis);
    engKill(); fullBuf = null;
    if ('mediaSession' in navigator) { try { ['play', 'pause', 'seekbackward', 'seekforward'].forEach(k => navigator.mediaSession.setActionHandler(k, null)); navigator.mediaSession.metadata = null; } catch {} }
  };
  playerPause = () => pause();
  load(); raf = requestAnimationFrame(tick);
}
