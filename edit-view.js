// Song bearbeiten
import * as M from './music.js?v=81';
import { persist, uid } from './store.js?v=81';
import { getSong, saveSong } from './library.js?v=81';
import { $, esc, main, nav, S, setTop } from './ui.js?v=81';

// ---------- Editor ----------
export async function viewEdit(id) {
  const isNew = id === 'new';
  const s = isNew ? { id: uid(), kind: 'chordpro', text: '', title: '', artist: '', instrument: S.instrument, tracks: [], createdAt: Date.now() } : await getSong(id);
  if (!s) { main.innerHTML = '<p class="empty">Song nicht gefunden.</p>'; return; }
  setTop(`<button class="btn ghost" id="cx">Abbrechen</button><h1 style="text-align:center">${isNew ? 'Neuer Song' : 'Bearbeiten'}</h1><button class="btn pri" id="sv">Sichern</button>`, true);
  main.innerHTML = `<div style="margin-top:14px">
    <label class="field"><span>Titel</span><input class="inp" id="ti" value="${esc(s.title)}" placeholder="Wird sonst aus {title: …} gelesen"></label>
    <label class="field"><span>Interpret</span><input class="inp" id="ar" value="${esc(s.artist || '')}"></label>
    <label class="field"><span>Instrument</span><select class="inp" id="in"><option value="">egal</option><option value="guitar"${s.instrument === 'guitar' ? ' selected' : ''}>Gitarre</option><option value="ukulele"${s.instrument === 'ukulele' ? ' selected' : ''}>Ukulele</option></select></label>
    <div class="row" style="margin-bottom:8px"><button class="btn sm" data-ins="[]">[Akkord]</button><button class="btn sm" data-ins="sec">Abschnitt</button><button class="btn sm" data-ins="tab6">Tab Gitarre</button><button class="btn sm" data-ins="tab4">Tab Ukulele</button></div>
    <textarea class="inp" id="tx" spellcheck="false" autocapitalize="off" placeholder="[G]Text mit [C]Akkorden in Klammern&#10;&#10;oder Akkorde über dem Text:&#10;G        C&#10;Text mit Akkorden">${esc(s.text || '')}</textarea>
    <p class="help">Zwei Schreibweisen gehen: ChordPro mit Akkorden in eckigen Klammern im Text, zum Beispiel <code>[Am]Hallo [F]Welt</code>, oder Akkorde in einer eigenen Zeile über dem Text. Tabs werden automatisch erkannt. Nützlich sind auch <code>{title: …}</code>, <code>{key: G}</code>, <code>{capo: 2}</code>, <code>{start_of_chorus}</code> und <code>{end_of_chorus}</code>.</p>
  </div>`;
  const tx = $('#tx');
  const insert = str => { const a = tx.selectionStart, b = tx.selectionEnd; tx.setRangeText(str, a, b, 'end'); tx.focus(); };
  main.onclick = e => {
    const k = e.target.closest('[data-ins]')?.dataset.ins; if (!k) return;
    if (k === '[]') { const a = tx.selectionStart; insert('[]'); tx.setSelectionRange(a + 1, a + 1); }
    if (k === 'sec') insert('\n{start_of_chorus}\n\n{end_of_chorus}\n');
    if (k === 'tab6') insert('\n{start_of_tab}\ne|----------------|\nB|----------------|\nG|----------------|\nD|----------------|\nA|----------------|\nE|----------------|\n{end_of_tab}\n');
    if (k === 'tab4') insert('\n{start_of_tab}\nA|----------------|\nE|----------------|\nC|----------------|\nG|----------------|\n{end_of_tab}\n');
  };
  $('#cx').onclick = () => history.back();
  $('#sv').onclick = async () => {
    const text = tx.value, p = M.parseSong(text);
    const out = { ...s, text, title: $('#ti').value.trim() || p.meta.title || 'Ohne Titel', artist: $('#ar').value.trim() || p.meta.artist || '', instrument: $('#in').value, hasTab: undefined };
    await saveSong(out); persist();
    nav('#/song/' + encodeURIComponent(out.id));
  };
}
