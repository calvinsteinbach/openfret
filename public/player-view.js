// Backing-Track-Player: Ansicht (kompakte Leiste und Deck mit Wellenform, Loop-Pult und Grid-Blatt)
import { decodeTrack } from './decode.js';
import { pal, paintOverview, paintZoom } from './waveform.js';
import { mb, MODELS, nnRemove } from './nn.js';
import { settings, uid } from './store.js';
import { $, clamp, esc, fmtTime, I, save, toast } from './ui.js';
import { ft } from './player-state.js';

const RATES = [0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1, 1.1, 1.25];
export function setupView(P) {
  // ---------- Zeichnen ----------
  P.view = () => ({ t: P.cur(), A: P.A, B: P.B, peaks: P.peaks, zoom: P.zoom, dur: P.dur(), cues: P.md().cues, gridLines: P.gridLines });
  P.paintAll = () => { if (!P.deck) return; const v = P.view(); paintZoom(P.deck, v); paintOverview(P.deck, v); };
  // ---------- Kompakter Player ----------
  P.draw = () => {
    const nm = `<div class="nm2">${P.tracks.length > 1
      ? `<select class="inp" id="tsel">${P.tracks.map((t, i) => `<option value="${i}"${i === P.idx ? ' selected' : ''}>${esc(t.name.replace(/\.[^.]+$/, ''))}</option>`).join('')}</select>`
      : `<b>${esc(P.song.title || P.tracks[0].name.replace(/\.[^.]+$/, ''))}</b>`}<span class="num"><span id="cur">${fmtTime(P.cur())}</span> / <span id="dur">${fmtTime(P.dur())}</span></span></div>`;
    const rates = [...new Set([...RATES, P.rate])].sort((x, y) => x - y);
    P.el.innerHTML = `<div class="in">
      <div class="row" style="gap:8px;flex-wrap:nowrap">
        <button class="btn icon pri" id="pp" aria-label="Abspielen">${!P.playing() ? I.play : I.pause}</button>${nm}
        <button class="btn sm${P.loopOn ? ' on' : ''}" id="lo" title="Looper öffnen" aria-label="Looper öffnen">${I.loop}</button>
        <select class="inp" id="rt" style="min-height:34px;width:72px;padding:4px" aria-label="Tempo">${rates.map(r => `<option value="${r}"${r === P.rate ? ' selected' : ''}>${Math.round(r * 100)} %</option>`).join('')}</select>
      </div>
      <input type="range" id="sk" min="0" max="${P.dur()}" step="0.1" value="${P.cur()}" class="pk" aria-label="Position">
    </div>`;
    $('#pp').onclick = P.toggle;
    if ($('#tsel')) $('#tsel').onchange = e => { P.idx = +e.target.value; P.load(); };
    $('#lo').onclick = P.openDeck;
    $('#rt').onchange = e => { P.train = false; P.setRate(+e.target.value); };
    $('#sk').oninput = e => { P.seek(+e.target.value); };
  };
  // ---------- Deck ----------
  P.openDeck = () => { if (P.deck) return; P.deck = document.createElement('div'); P.deck.className = 'deck'; document.body.appendChild(P.deck); document.body.classList.add('deck-open'); P.renderDeck(); };
  P.closeDeck = () => { if (P.deck) { P.deck.remove(); P.deck = null; } document.body.classList.remove('deck-open'); P.draw(); };
  P.loopInfo = () => {
    const b = P.beat(); if (!P.canLoop()) return 'kein Loop'; const len = P.B - P.A;
    return `${ft(P.A)} → ${ft(P.B)} · ${b ? (len / b).toFixed(len / b % 1 ? 1 : 0) + ' Beats' : len.toFixed(1) + ' s'}${P.loopOn && P.rounds ? ' · Runde ' + P.rounds : ''}`;
  };
  P.syncDeck = () => {
    if (!P.deck) return;
    const set = (sel, fn) => { const e = $(sel, P.deck); if (e) fn(e); };
    set('#r1', e => e.textContent = (P.rate * 100).toFixed(0) + ' %'); set('#rg', e => e.value = P.rate);
    set('.dk-li', e => { e.textContent = P.loopInfo(); e.classList.toggle('hot', P.loopOn); }); set('#pl', e => e.innerHTML = !P.playing() ? I.play : I.pause);
  };
  P.gridSheet = () => {
    const m = P.md(), sel = settings.get().nnModel || 'final0', have = !!P.nnHave[sel], busy = P.nnBusy;
    const stat = busy ? `${busy.stage} ${Math.round(busy.p * 100)} %` : have ? 'Bereit, die Erkennung läuft auf dem Gerät' : 'Dieses neuronale Netz ist noch nicht geladen';
    return `<div class="dk-sheet">
      <div class="sh-h"><b>Grid</b><span class="mut">${P.hasGrid() ? (P.dyn() ? 'dynamisch, ' + m.beats.length + ' Beats' : 'fest') : 'noch keins'}</span><button class="dk-b s" id="gx" aria-label="Schließen">${I.x}</button></div>
      <div class="sh-r s5"><button class="dk-b" data-bpm="-1">−1</button><button class="dk-b" data-bpm="-0.1">−0,1</button><span class="sh-v num">${P.hasGrid() ? m.bpm.toFixed(2) : '·'}<small>BPM</small></span><button class="dk-b" data-bpm="0.1">+0,1</button><button class="dk-b" data-bpm="1">+1</button></div>
      <div class="sh-r s5"><button class="dk-b" id="gh">÷2</button><button class="dk-b" id="gd">×2</button><button class="dk-b" id="tap2">TAP</button><button class="dk-b" id="gb" title="Nächste Grid-Linie auf die aktuelle Stelle ziehen">Beat hier</button><button class="dk-b" id="g1" title="Nächsten Beat zur Eins machen">Eins hier</button></div>
      <div class="sh-r s5"><button class="dk-b" data-sh="-50">−50 ms</button><button class="dk-b" data-sh="-10">−10</button><button class="dk-b ${P.gridDrag ? 'lit' : ''}" id="gdrag" title="In der Wellenform ziehen verschiebt das Grid">Ziehen</button><button class="dk-b" data-sh="10">+10</button><button class="dk-b" data-sh="50">+50 ms</button></div>
      <div class="sh-r s3"><button class="dk-b" id="gcl">Klassisch erkennen</button><button class="dk-b" id="gdel">Grid löschen</button><button class="dk-b ${P.quantOn() ? 'lit' : ''}" id="gq" title="IN, OUT, Auto-Loop und Marken rasten am Grid ein">Einrasten</button></div>
      <div class="sh-t">Neuronales Netz „Beat This!“ <small>optional, genauer, auch bei Tempowechseln</small></div>
      <div class="sh-seg" id="nnm" role="radiogroup" aria-label="Neuronales Netz wählen">${Object.entries(MODELS).map(([k, v]) => `<button role="radio" aria-checked="${k === sel}" data-nm="${k}" class="${k === sel ? 'on' : ''}" ${busy ? 'disabled' : ''}><b>${v.label}</b><span>${mb(v.bytes)} · ${P.nnHave[k] ? 'geladen' : 'nicht geladen'}</span></button>`).join('')}</div>
      <div class="sh-r s2">
        ${busy ? '<button class="dk-b" id="nnc">Abbrechen</button><span></span>' : have ? '<button class="dk-b lit" id="nnr">Mit neuronalem Netz erkennen</button><button class="dk-b" id="nnd">Löschen</button>' : '<button class="dk-b lit" id="nnl">Neuronales Netz laden</button><span></span>'}</div>
      <div class="sh-bar"><i id="nnp" style="width:${busy ? Math.round(busy.p * 100) : 0}%"></i></div>
      <small class="sh-n" id="nnt">${esc(stat)}</small>
      <small class="sh-n mut">${MODELS[sel].note}. Der Download kommt einmalig von huggingface.co (nur die Modelldatei, es werden keine Daten von dir gesendet).</small>
    </div>`;
  };
  // ---------- Deck ----------
  const q = sel => $(sel, P.deck);
  const deckHtml = () => {
    const m = P.md(), b = P.beat(), ml = P.myLoops(), unit = b ? 'Beats' : 'Sek.', pads = [1, 2, 4, 8, 16];
    return `<div class="dk">
      <div class="dk-h"><div class="dk-t">${P.tracks.length > 1 ? `<select class="inp" id="dsel">${P.tracks.map((t, i) => `<option value="${i}"${i === P.idx ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select>` : esc(P.tracks[0].name)}</div>
        <span class="dk-zm"><button class="dk-b s" id="zo" aria-label="Verkleinern">−</button><span>Zoom</span><button class="dk-b s" id="zi" aria-label="Vergrößern">+</button></span><button class="dk-b s" id="dx" aria-label="Schließen">${I.x}</button></div>
      ${!settings.get().deckHint ? '<div class="dk-hint"><b>So funktioniert das Deck</b><ul><li><b>IN</b> und <b>OUT</b> setzen die Schleife, <b>Auto-Loop</b> startet sie am Beat-Grid</li><li>Wellenform ziehen spult, die orangen Marken ziehen verschiebt den Loop</li><li><b>Cues</b>: tippen setzt oder springt, halten löscht</li><li><b>Grid ▸</b> stellt Tempo, Versatz und das neuronale Netz zur Takt-Erkennung ein</li></ul><button class="dk-b" id="hx">Verstanden</button></div>' : ''}
      <canvas id="wz" class="wz" aria-label="Wellenform, ziehen zum Spulen, Loop-Marken ziehen zum Verschieben"></canvas>
      <canvas id="wo" class="wo" aria-label="Übersicht, tippen zum Springen"></canvas>
      <div class="dk-tm"><span class="num" id="dt">${ft(P.cur())}</span><span class="num dk-li${P.loopOn ? ' hot' : ''}">${P.loopInfo()}</span><span class="num" id="dr">−${ft(P.dur() - P.cur())}</span></div>
      <div class="dk-r dk-tr">
        <button class="dk-b" id="cue" aria-label="Zum Loop-Start oder Anfang">${I.skip}</button>
        <button class="dk-b play" id="pl" aria-label="Abspielen oder Pause">${!P.playing() ? I.play : I.pause}</button>
        <button class="dk-b" id="bk5" aria-label="5 Sekunden zurück">−5 s</button><button class="dk-b" id="fw5" aria-label="5 Sekunden vor">+5 s</button>
      </div>
      <div class="dk-r c5"><i>Loop</i>
        <button class="dk-b ${P.A != null ? 'lit' : ''}" id="in">IN</button><button class="dk-b ${P.B != null ? 'lit' : ''}" id="out">OUT</button>
        <button class="dk-b ${P.loopOn ? 'hot' : ''}" id="rl">${P.loopOn ? 'EXIT' : P.canLoop() ? 'RELOOP' : 'LOOP'}</button>
        <button class="dk-b" id="hf" aria-label="Loop halbieren">÷2</button><button class="dk-b" id="dbl" aria-label="Loop verdoppeln">×2</button>
      </div>
      <div class="dk-r c5"><i>Auto<small>${unit}</small></i>${pads.map(n => `<button class="dk-b" data-al="${n}">${n}</button>`).join('')}</div>
      <div class="dk-r c4"><i>Cues<small>halten: weg</small></i>${m.cues.map((c, i) => `<button class="dk-b cue" data-cue="${i}" style="--c:${pal().cues[i]}"${c != null ? ' data-set="1"' : ''}>${i + 1}${c != null ? `<small>${ft(c)}</small>` : ''}</button>`).join('')}</div>
      <div class="dk-r tp"><i>Tempo</i><input type="range" id="rg" min="0.5" max="1.25" step="0.01" value="${P.rate}"><button class="dk-b" id="r1">${(P.rate * 100).toFixed(0)} %</button>
        <button class="dk-b ${P.train ? 'lit' : ''}" id="tr" title="Alle zwei Runden 5 % schneller">Training</button>
        <select class="inp" id="gp" aria-label="Pause zwischen den Runden">${[0, 1, 2, 3, 5].map(g => `<option value="${g}"${g === P.gap ? ' selected' : ''}>${g ? 'Pause ' + g + ' s' : 'Pause aus'}</option>`).join('')}</select></div>
      <div class="dk-r rs"><i>${P.hasGrid() ? m.bpm.toFixed(1) : '·'}<small>${P.nnBusy && P.nnBusy.kind === 'run' ? 'erkenne …' : m.auto ? 'BPM ' + (m.auto === true ? 'auto' : String(m.auto).replace(/^Netz/, 'neuronal').replace(', bearbeitet', '')) : 'BPM'}</small></i>
        <button class="dk-b" id="tap">TAP</button><button class="dk-b" id="grid" title="Taktanfang an die aktuelle Stelle setzen">Eins hier</button><button class="dk-b ${P.gridOpen ? 'lit' : ''}" id="gedit">Grid ▸</button></div>
      <div class="dk-r sv"><button class="dk-b s3" id="sv">+ Loop</button><div class="dk-chips">${ml.length ? ml.map(l => `<span class="dk-chip"><button data-l="${l.id}">${esc(l.name)} <small>${ft(l.a)}</small></button><button data-x="${l.id}" aria-label="Löschen">×</button></span>`).join('') : '<span class="mut small">Gespeicherte Loops erscheinen hier</span>'}</div></div>
      ${P.gridOpen ? P.gridSheet() : ''}
    </div>`;
  };
  // Hinweis, Schließen, Spurwahl
  const bindHeader = () => {
    if (q('#hx')) q('#hx').onclick = () => { save({ deckHint: true }); P.renderDeck(); };
    q('#dx').onclick = P.closeDeck; if (q('#dsel')) q('#dsel').onchange = e => { P.idx = +e.target.value; P.load(); P.renderDeck(); };
  };
  // Abspielen, Springen, Zoom
  const bindTransport = () => {
    q('#pl').onclick = () => { P.toggle(); P.syncDeck(); }; q('#cue').onclick = () => P.seek(P.loopOn && P.canLoop() ? P.A : 0);
    q('#bk5').onclick = () => P.seek(P.cur() - 5); q('#fw5').onclick = () => P.seek(P.cur() + 5);
    q('#zi').onclick = () => { P.zoom = Math.max(2, P.zoom / 1.6); }; q('#zo').onclick = () => { P.zoom = Math.min(40, P.zoom * 1.6); };
  };
  // Loop-Pult: IN/OUT, Auto-Loop, Tempo, Training, Pause
  const bindLoopPad = () => {
    q('#in').onclick = P.loopIn; q('#out').onclick = P.loopOut; q('#rl').onclick = P.reloop; q('#hf').onclick = () => P.resize(.5); q('#dbl').onclick = () => P.resize(2);
    P.deck.querySelectorAll('[data-al]').forEach(x => x.onclick = () => P.autoLoop(+x.dataset.al));
    q('#rg').oninput = e => { P.train = false; P.setRate(+e.target.value); }; q('#r1').onclick = () => { P.train = false; P.setRate(1); };
    q('#tr').onclick = () => { P.train = !P.train; if (P.train && P.rate >= 1) { P.setRate(.7); toast('Training startet bei 70 %'); } P.renderDeck(); };
    q('#gp').onchange = e => { P.gap = +e.target.value; };
  };
  // Grid: TAP, Eins hier und das Grid-Blatt (Tap-Zeiten gelten nur bis zum nächsten Neuzeichnen)
  const bindGrid = () => {
    let taps = [];
    const tapBpm = () => {
      const n = performance.now(); if (taps.length && n - taps[taps.length - 1] > 2000) taps = []; taps.push(n);
      if (taps.length < 2) return toast('Weiter im Takt tippen');
      const iv = (taps[taps.length - 1] - taps[0]) / (taps.length - 1), had = P.hasGrid(); P.fitConst(); const t = P.cur();
      P.md().bpm = Math.round(60000 / iv * 10) / 10; P.md().auto = false; if (!had) P.md().off = t; P.saveGrid();
    };
    q('#tap').onclick = tapBpm;
    q('#grid').onclick = () => { if (!P.hasGrid()) return toast('Erst BPM tippen (TAP) oder erkennen'); gridOne(); };
    const gridOne = () => {
      const t = P.cur(), m = P.md(), sn = P.snap(t);
      if (P.dyn()) { const bs = m.beats, i0 = bs.findIndex(x => x === sn); m.downs = bs.filter((_, i) => ((i - i0) % 4 + 4) % 4 === 0).map(P.r3); } else m.off = sn;
      toast('Taktanfang gesetzt (4/4)'); P.saveGrid();
    };
    q('#gedit').onclick = () => { P.gridOpen = !P.gridOpen; P.renderDeck(); };
    if (P.gridOpen) {
      q('#gx').onclick = () => { P.gridOpen = false; P.gridDrag = false; P.renderDeck(); };
      P.deck.querySelectorAll('[data-bpm]').forEach(x => x.onclick = () => { const m = P.md(); if (!P.hasGrid()) { m.bpm = 120; m.off = P.cur(); } P.fitConst(); P.setBpmKeep(m.bpm + +x.dataset.bpm); P.saveGrid(); });
      P.deck.querySelectorAll('[data-sh]').forEach(x => x.onclick = () => { if (!P.gridEdit()) return; P.shiftGrid(+x.dataset.sh / 1000); P.md().auto = /^(Netz|neuronal)$/.test(P.md().auto) ? 'neuronal, bearbeitet' : P.md().auto; P.saveGrid(); });
      q('#gh').onclick = () => { if (!P.gridEdit()) return; P.fitConst(); P.setBpmKeep(P.md().bpm / 2); P.saveGrid(); };
      q('#gd').onclick = () => { if (!P.gridEdit()) return; P.fitConst(); P.setBpmKeep(P.md().bpm * 2); P.saveGrid(); };
      q('#tap2').onclick = tapBpm;
      q('#gb').onclick = () => { if (!P.gridEdit()) return; P.shiftGrid(P.cur() - P.snap(P.cur())); P.saveGrid(); };
      q('#g1').onclick = () => { if (!P.gridEdit()) return; gridOne(); };
      q('#gdrag').onclick = () => { P.gridDrag = !P.gridDrag; P.renderDeck(); if (P.gridDrag) toast('In der Wellenform ziehen verschiebt das Grid'); };
      q('#gcl').onclick = async () => { if (P.nnBusy) return; const m = P.md(); delete m.beats; delete m.downs; m.bpm = 0; m.off = 0; m.auto = false; try { const d = await decodeTrack(P.tracks[P.idx].blob); await P.analyse(d.mono, d.sr, P.idx); } catch { P.beatMsg = 'Takt nicht erkannt'; P.renderDeck(); } };
      q('#gdel').onclick = () => { const m = P.md(); delete m.beats; delete m.downs; m.bpm = 0; m.off = 0; m.auto = false; P.beatMsg = ''; P.saveGrid(); };
      q('#gq').onclick = () => { save({ quant: !P.quantOn() }); P.renderDeck(); };
      const selId = () => settings.get().nnModel || 'final0';
      P.deck.querySelectorAll('[data-nm]').forEach(x => x.onclick = () => { save({ nnModel: x.dataset.nm }); P.renderDeck(); });
      if (q('#nnl')) q('#nnl').onclick = () => P.dlNn(selId());
      if (q('#nnr')) q('#nnr').onclick = () => P.runNn(selId());
      if (q('#nnd')) q('#nnd').onclick = async () => { const id = selId(); if (!confirm(`${MODELS[id].label} vom Gerät löschen? Du kannst es später neu laden.`)) return; await nnRemove(id); P.nnHave[id] = false; P.renderDeck(); };
      if (q('#nnc')) q('#nnc').onclick = () => P.nnBusy && P.nnBusy.cancel();
    }
  };
  // Cues: tippen = setzen oder springen, halten = löschen
  const bindCues = () => {
    // Cues: tippen = setzen/springen, halten = löschen
    P.deck.querySelectorAll('[data-cue]').forEach(x => {
      const i = +x.dataset.cue; let t = null, long = false;
      x.onpointerdown = () => { long = false; t = setTimeout(() => { long = true; if (P.md().cues[i] != null) { P.md().cues[i] = null; P.saveDeck(); P.renderDeck(); } }, 600); };
      x.onpointerup = x.onpointerleave = x.onpointercancel = () => clearTimeout(t);
      x.onclick = () => { if (long) return; if (P.md().cues[i] == null) { P.md().cues[i] = P.cur(); P.saveDeck(); P.renderDeck(); } else { P.seek(P.md().cues[i]); if (!P.playing()) P.play(); } };
    });
  };
  // Gespeicherte Loops: speichern, laden, löschen (mit Rückgängig)
  const bindSavedLoops = () => {
    q('#sv').onclick = async () => {
      if (!P.canLoop()) return toast('Erst IN und OUT setzen');
      const name = (prompt('Name für diesen Loop', `Loop ${P.myLoops().length + 1}`) || '').trim(); if (!name) return;
      P.loops.push({ id: uid(), name, a: P.A, b: P.B, file: P.tracks[P.idx].id }); await P.saveDeck(); P.renderDeck(); toast('Loop gespeichert');
    };
    P.deck.querySelectorAll('[data-l]').forEach(x => x.onclick = () => { const l = P.loops.find(y => y.id === x.dataset.l); if (!l) return; P.A = l.a; P.B = l.b; P.loopOn = true; P.rounds = 0; P.seek(P.A); if (!P.playing()) P.play(); P.renderDeck(); });
    P.deck.querySelectorAll('[data-x]').forEach(x => x.onclick = async () => {
      const l = P.loops.find(y => y.id === x.dataset.x); if (!l) return; P.loops = P.loops.filter(y => y !== l); await P.saveDeck(); P.renderDeck();
      toast(`Loop „${l.name}“ gelöscht`, 6000, { fn: async () => { P.loops.push(l); await P.saveDeck(); P.renderDeck(); } });
    });
  };
  // Zoom-Wellenform: ziehen = spulen, Loop-Marken nahe am Finger = verschieben; Übersicht: tippen = springen
  const bindWaveforms = () => {
    // Zoom-Wellenform: ziehen = spulen, Loop-Marken nahe am Finger = verschieben
    const wz = q('#wz'); let drag = null;
    const pps = () => wz.getBoundingClientRect().width / P.zoom, tAt = e => P.cur() + (e.clientX - wz.getBoundingClientRect().left - wz.getBoundingClientRect().width / 2) / pps();
    wz.style.touchAction = 'none'; wz.classList.toggle('grid-drag', P.gridDrag);
    wz.onpointerdown = e => {
      wz.setPointerCapture(e.pointerId); const t = tAt(e), near = x => x != null && Math.abs(x - t) * pps() < 18;
      if (P.gridDrag) { const m = P.md(); drag = { k: 'grid', x: e.clientX, snap: JSON.stringify({ off: m.off, beats: m.beats, downs: m.downs }) }; return; }
      drag = near(P.A) && (!near(P.B) || Math.abs(P.A - t) <= Math.abs(P.B - t)) ? { k: 'A' } : near(P.B) ? { k: 'B' } : { k: 'scrub', x: e.clientX, t0: P.cur(), was: P.playing() };
    };
    wz.onpointermove = e => {
      if (!drag) return;
      if (drag.k === 'grid') { const m = P.md(), o = JSON.parse(drag.snap); Object.assign(m, { off: o.off, beats: o.beats, downs: o.downs }); if (!o.beats) { delete m.beats; delete m.downs; } P.shiftGrid((e.clientX - drag.x) / pps()); }
      else if (drag.k === 'scrub') P.seek(drag.t0 - (e.clientX - drag.x) / pps());
      else if (drag.k === 'A') P.A = clamp(Math.min(P.qnt(tAt(e)), P.B != null ? P.B - .1 : 1e9), 0, P.dur()); else P.B = clamp(Math.max(P.qnt(tAt(e)), P.A + .1), 0, P.dur());
    };
    wz.onpointerup = wz.onpointercancel = () => { const k = drag && drag.k; drag = null; if (k === 'grid') { P.md().auto = /^(Netz|neuronal)$/.test(P.md().auto) ? 'neuronal, bearbeitet' : P.md().auto; P.saveDeck(); P.renderDeck(); } else if (k === 'A' || k === 'B') { P.engLoop(); P.renderDeck(); } };
    const wo = q('#wo'); const seekO = e => { const r = wo.getBoundingClientRect(); P.seek((e.clientX - r.left) / r.width * P.dur()); }; let od = false;
    wo.style.touchAction = 'none'; wo.onpointerdown = e => { od = true; wo.setPointerCapture(e.pointerId); seekO(e); }; wo.onpointermove = e => { if (od) seekO(e); }; wo.onpointerup = wo.onpointercancel = () => { od = false; };
  };
  P.renderDeck = () => {
    if (!P.deck) return;
    P.deck.innerHTML = deckHtml();
    bindHeader(); bindTransport(); bindLoopPad(); bindGrid(); bindCues(); bindSavedLoops(); bindWaveforms();
    P.paintAll();
  };
}
