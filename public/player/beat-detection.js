// Takt-Erkennung: klassisch (im Browser gerechnet) oder mit dem neuronalen Netz "Beat This!" (optional geladen).
import { detectBeats } from '../beats.js';
import { nnDetect, nnDownload, nnHas } from '../nn.js';
import { settings } from '../store.js';
import { decodeTrack } from '../decode.js';
import { currentTrack } from '../bundle/core.js';

/**
 * @param {{state: import('../../src/features/player/state').PlayerState, grid: object, data: object, changed:()=>void, progress:()=>void,
 *   notify:(msg:string, ms?:number)=>void, saveSetting:(patch:object)=>void}} o
 *   changed = Deck neu zeichnen, progress = nur den Fortschrittsbalken aktualisieren
 */
export function createBeatDetection({ state, grid, data, changed, progress, notify, saveSetting }) {
  const alive = my => !state.gone && my === state.idx;

  /** Klassische Erkennung auf dem dekodierten Mono-Signal. */
  const analyse = async (mono, sr, my) => {
    state.beatMsg = 'Takt wird erkannt …'; changed();
    try {
      const r = await detectBeats(mono, sr); if (!alive(my)) return;
      const m = data.meta(); delete m.beats; delete m.downs; m.bpm = Math.round(r.bpm * 100) / 100; m.off = r.off; m.auto = 'klassisch'; data.save();
      state.beatMsg = 'Automatisch erkannt'; changed();
    } catch { state.beatMsg = 'Takt nicht erkannt, bitte mit TAP setzen'; changed(); }
  };
  /** Erkennung mit dem neuronalen Netz id. */
  const runNn = async (id, my = state.idx) => {
    if (state.nnBusy) return;
    const job = nnDetect(state.tracks[my].blob, id, (p, stage) => { if (state.nnBusy) { state.nnBusy.p = p; state.nnBusy.stage = stage; progress(); } });
    state.nnBusy = { kind: 'run', p: 0, stage: 'Starte', cancel: () => job.cancel() }; state.beatMsg = 'Neuronales Netz erkennt den Takt …'; changed();
    try {
      const r = await job.promise; if (!alive(my)) { state.nnBusy = null; return; }
      if (r.beats.length < 8) throw new Error('zu wenige Beats gefunden');
      const m = data.meta(), iv = r.beats.slice(1).map((b, i) => b - r.beats[i]).sort((x, y) => x - y), med = iv[iv.length >> 1];
      m.beats = r.beats.map(grid.r3); m.downs = r.downs.map(grid.r3); m.bpm = grid.r2(60 / med); m.off = r.downs.length ? r.downs[0] : r.beats[0]; m.auto = 'neuronal';
      state.nnBusy = null; state.beatMsg = 'Mit neuronalem Netz erkannt'; data.save(); changed();
    } catch (e) { state.nnBusy = null; state.beatMsg = e.message === 'abgebrochen' ? '' : 'Erkennung mit neuronalem Netz fehlgeschlagen: ' + e.message; changed(); }
  };
  /** Das neuronale Netz id herunterladen (abbrechbar). */
  const download = async id => {
    if (state.nnBusy) return;
    const ctl = new AbortController(); state.nnBusy = { kind: 'dl', p: 0, stage: 'Lade', cancel: () => ctl.abort() }; changed();
    try { await nnDownload(id, p => { state.nnBusy.p = p; progress(); }, ctl.signal); state.nnHave[id] = true; saveSetting({ nnModel: id }); state.nnBusy = null; changed(); notify('Neuronales Netz geladen'); }
    catch (e) { state.nnBusy = null; changed(); if (e.name !== 'AbortError') notify('Download fehlgeschlagen: ' + e.message, 4500); }
  };
  /** Nach dem Dekodieren: vorhandene Netze erkennen und, wenn noch kein Grid steht, automatisch eines erkennen. */
  const autoDetect = async (decoded, my) => {
    state.nnHave = { final0: await nnHas('final0'), small0: await nnHas('small0') }; changed(); // vorhandene Netze immer erkennen, auch wenn das Grid schon steht
    if (grid.hasGrid()) return; // schon erkannt oder von Hand gesetzt
    const want = settings.get().nnModel; // freiwillig geladenes neuronales Netz, falls vorhanden
    if (want && state.nnHave[want]) await runNn(want, my); else await analyse(decoded.mono, decoded.sr, my);
  };
  /** "Klassisch erkennen": das bisherige Grid verwerfen und neu rechnen. */
  const reanalyse = async resetGrid => {
    if (state.nnBusy) return;
    resetGrid();
    try { const d = await decodeTrack(currentTrack(state).blob); await analyse(d.mono, d.sr, state.idx); }
    catch { state.beatMsg = 'Takt nicht erkannt'; changed(); }
  };
  return { analyse, runNn, download, autoDetect, reanalyse };
}
