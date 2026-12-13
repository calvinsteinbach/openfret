// Backing-Track-Player: Beat-Grid und Takt-Erkennung (klassisch und mit neuronalem Netz)
import { makeGrid } from './grid.js';
import { detectBeats } from './beats.js';
import { nnDetect, nnDownload } from './nn.js';
import { $, save, toast } from './ui.js';

export function setupBeats(P) {
  // ---------- Grid ----------
  Object.assign(P, makeGrid({ md: P.md, cur: () => P.cur(), quantOn: P.quantOn }));
  P.gridEdit = fn => { if (!P.hasGrid() && fn !== 'bpm') { toast('Erst ein Grid setzen (TAP oder Erkennung)'); return false; } return true; };
  P.saveGrid = () => { P.saveDeck(); P.renderDeck(); };
  P.analyse = async (mono, sr, my) => {
    P.beatMsg = 'Takt wird erkannt …'; P.renderDeck();
    try {
      const r = await detectBeats(mono, sr); if (P.gone || my !== P.idx) return;
      const m = P.md(); delete m.beats; delete m.downs; m.bpm = Math.round(r.bpm * 100) / 100; m.off = r.off; m.auto = 'klassisch'; P.saveDeck();
      P.beatMsg = 'Automatisch erkannt'; P.renderDeck();
    } catch (e) { P.beatMsg = 'Takt nicht erkannt, bitte mit TAP setzen'; P.renderDeck(); }
  };
  // Neuronales Netz (Beat This!)
  P.updateNn = () => {
    if (!P.deck || !P.nnBusy) return; const bar = $('#nnp', P.deck), tx = $('#nnt', P.deck);
    if (bar) bar.style.width = Math.round(P.nnBusy.p * 100) + '%'; if (tx) tx.textContent = `${P.nnBusy.stage} ${Math.round(P.nnBusy.p * 100)} %`;
  };
  P.runNn = async (id, my = P.idx) => {
    if (P.nnBusy) return; const job = nnDetect(P.tracks[my].blob, id, (p, stage) => { if (P.nnBusy) { P.nnBusy.p = p; P.nnBusy.stage = stage; P.updateNn(); } });
    P.nnBusy = { kind: 'run', p: 0, stage: 'Starte', cancel: () => job.cancel() }; P.beatMsg = 'Neuronales Netz erkennt den Takt …'; P.renderDeck();
    try {
      const r = await job.promise; if (P.gone || my !== P.idx) { P.nnBusy = null; return; }
      if (r.beats.length < 8) throw new Error('zu wenige Beats gefunden');
      const m = P.md(), iv = r.beats.slice(1).map((b, i) => b - r.beats[i]).sort((x, y) => x - y), med = iv[iv.length >> 1];
      m.beats = r.beats.map(P.r3); m.downs = r.downs.map(P.r3); m.bpm = P.r2(60 / med); m.off = r.downs.length ? r.downs[0] : r.beats[0]; m.auto = 'neuronal';
      P.nnBusy = null; P.beatMsg = 'Mit neuronalem Netz erkannt'; P.saveDeck(); P.renderDeck();
    } catch (e) { P.nnBusy = null; P.beatMsg = e.message === 'abgebrochen' ? '' : 'Erkennung mit neuronalem Netz fehlgeschlagen: ' + e.message; P.renderDeck(); }
  };
  P.dlNn = async id => {
    if (P.nnBusy) return; const ctl = new AbortController(); P.nnBusy = { kind: 'dl', p: 0, stage: 'Lade', cancel: () => ctl.abort() }; P.renderDeck();
    try { await nnDownload(id, p => { P.nnBusy.p = p; P.updateNn(); }, ctl.signal); P.nnHave[id] = true; save({ nnModel: id }); P.nnBusy = null; P.renderDeck(); toast('Neuronales Netz geladen'); }
    catch (e) { P.nnBusy = null; P.renderDeck(); if (e.name !== 'AbortError') toast('Download fehlgeschlagen: ' + e.message, 4500); }
  };
}
