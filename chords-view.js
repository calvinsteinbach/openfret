// Akkorde: Griffbilder nachschlagen
import { strum, warm } from './audio.js?v=72';
import { chordMidis, chordSvg } from './diagram.js?v=72';
import * as M from './music.js?v=72';
import { chordDb, chordDbReady } from './library.js?v=72';
import { $, $$, esc, main, S, setTop } from './ui.js?v=72';

// ---------- Akkorde ----------
const COMMON = [['major', 'Dur'], ['minor', 'Moll'], ['7', '7'], ['maj7', 'maj7'], ['m7', 'm7'], ['sus2', 'sus2'], ['sus4', 'sus4'], ['add9', 'add9'], ['6', '6'], ['m6', 'm6'], ['9', '9'], ['dim', 'dim'], ['dim7', 'dim7'], ['aug', 'aug'], ['7sus4', '7sus4'], ['m7b5', 'm7b5']];
let chordState = null;
export async function viewChords() {
  warm();
  await chordDbReady;
  chordState = chordState || { inst: S.instrument, root: 0, suf: 'major' };
  const cs = chordState;
  setTop(`<h1>Akkorde</h1><div class="seg" id="ins"><button data-i="guitar" class="${cs.inst === 'guitar' ? 'on' : ''}">Gitarre</button><button data-i="ukulele" class="${cs.inst === 'ukulele' ? 'on' : ''}">Ukulele</button></div>`);
  main.innerHTML = `<div class="search"><input class="inp" id="cq" placeholder="Akkord suchen, z. B. F#m7 oder Hm" autocomplete="off" autocapitalize="off"></div>
    <div class="roots" id="roots"></div>
    <div class="chips" id="sufs" style="margin-top:10px"></div>
    <div id="more" style="margin-top:8px"></div>
    <div class="bigname" id="nm"></div><div class="notes" id="nt"></div>
    <div class="grid" id="pos"></div>`;
  const draw = () => {
    const d = chordDb[cs.inst];
    $$('#ins button').forEach(b => b.classList.toggle('on', b.dataset.i === cs.inst));
    $('#roots').innerHTML = Array.from({ length: 12 }, (_, i) => `<button data-r="${i}" class="${i === cs.root ? 'on' : ''}">${esc(M.noteName(i, { flat: [3, 10, 8, 1].includes(i), german: S.german }))}</button>`).join('');
    const avail = COMMON.filter(([k]) => d.suffixes.includes(k));
    $('#sufs').innerHTML = avail.map(([k, l]) => `<button class="chip${k === cs.suf ? ' on' : ''}" data-s="${k}">${l}</button>`).join('');
    const rest = d.suffixes.filter(x => !COMMON.some(([k]) => k === x));
    $('#more').innerHTML = `<select class="inp" id="ms" style="max-width:220px"><option value="">Weitere Akkorde …</option>${rest.map(x => `<option value="${esc(x)}"${x === cs.suf ? ' selected' : ''}>${esc(M.suffixLabel(x).replace(/^\//, 'Bass /'))}</option>`).join('')}</select>`;
    $('#ms').onchange = e => { if (e.target.value) { cs.suf = e.target.value; draw(); } };
    const label = M.noteName(cs.root, { flat: [3, 10, 8, 1].includes(cs.root), german: S.german }) + M.suffixLabel(cs.suf);
    $('#nm').textContent = label;
    const pos = d.chords[`${cs.root}|${cs.suf}`] || [];
    const notes = pos[0] ? [...new Set(chordMidis(pos[0], d.tuning).map(m => M.noteName(m % 12, { flat: [3, 10, 8, 1, 5].includes(cs.root), german: S.german })))].join(' · ') : '';
    $('#nt').textContent = notes ? 'Töne: ' + notes : '';
    $('#pos').innerHTML = pos.length ? pos.map((p, i) => `<div class="pos" data-p="${i}">${chordSvg(p, d.strings, { lefty: S.lefty, size: 1.15 })}<div class="n">${i === 0 ? 'Standard' : `Variante ${i + 1}`}${p[2] > 1 ? ` · ${p[2]}. Bund` : ''} · antippen zum Hören</div></div>`).join('') : '<p class="empty">Für dieses Instrument gibt es diesen Akkord nicht.</p>';
  };
  draw();
  $('#ins').onclick = e => { const i = e.target.closest('[data-i]')?.dataset.i; if (!i) return; cs.inst = i; if (!chordDb[i].suffixes.includes(cs.suf)) cs.suf = 'major'; draw(); };
  main.onclick = e => {
    const r = e.target.closest('[data-r]'), sf = e.target.closest('[data-s]'), p = e.target.closest('[data-p]');
    if (r) { cs.root = +r.dataset.r; draw(); }
    if (sf) { cs.suf = sf.dataset.s; draw(); }
    if (p) { const d = chordDb[cs.inst]; strum(chordMidis(d.chords[`${cs.root}|${cs.suf}`][+p.dataset.p], d.tuning)); }
  };
  $('#cq').oninput = e => {
    const v = e.target.value.trim(); if (!v) return;
    const c = M.parseChord(v, S.german); if (!c) return;
    const tok = M.transposeChord(v, 0, { german: false, germanIn: S.german });
    const hit = M.lookupChord(chordDb, cs.inst, tok);
    if (hit) { const [r, sfx] = hit.key.split('|'); cs.root = +r; cs.suf = sfx; draw(); }
  };
}
