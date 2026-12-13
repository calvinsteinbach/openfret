// Songs: Liste, Suche, Sortierung, Import-Dialog
import { files as fileDb, persist, songs as songDb } from './store.js?v=77';
import { AUDIO_EXT, IMG_EXT, importFiles, TEXT_EXT } from './import.js?v=77';
import { library, saveSong } from './library.js?v=77';
import { hidePlayer, playerSongId } from './player.js?v=77';
import { $, $$, esc, hue, I, isIOS, main, nav, pick, route, S, save, setTop, sheet, toast } from './ui.js?v=77';

// ---------- Songs: Liste ----------
let listState = { q: '', filter: 'all', sort: 'az' };
const getRecent = () => { try { return JSON.parse(localStorage.getItem('of:recent') || '{}'); } catch { return {}; } };
export const markOpened = id => { try { const r = getRecent(); r[id] = Date.now(); const keep = Object.entries(r).sort((a, b) => b[1] - a[1]).slice(0, 40); localStorage.setItem('of:recent', JSON.stringify(Object.fromEntries(keep))); } catch {} };
// Song löschen (oder Startsong ausblenden), mit Rückgängig: die Dateien bleiben kurz im Speicher
export async function removeSong(s) {
  if (playerSongId === s.id) hidePlayer();
  const prev = await songDb.get(s.id), ids = [...(s.tracks || []), ...(s.fileId ? [s.fileId] : [])], files = [];
  for (const id of ids) { const f = await fileDb.get(id); if (f) files.push(f); }
  if (s.builtin) await songDb.put({ id: s.id, deleted: true });
  else { for (const id of ids) await fileDb.del(id); await songDb.del(s.id); }
  toast(s.builtin ? 'Startsong ausgeblendet' : 'Song gelöscht', 7000, { fn: async () => {
    for (const f of files) await fileDb.put(f);
    if (prev) await songDb.put(prev); else await songDb.del(s.id);
    persist(); route(); toast('Wiederhergestellt');
  } });
}
const KI = {
  sort: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h10M4 12h7M4 17h4M17 5v14m0 0-3-3m3 3 3-3"/></svg>',
  song: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
  pdf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
  img: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/></svg>',
  track: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h2M8 8v8M12 4v16M16 8v8M20 12h-2"/></svg>',
};
export async function viewSongs() {
  setTop(`<h1>Songs</h1>
    <button class="btn icon" id="imp" aria-label="Importieren" title="Importieren">${I.upload}</button>
    <button class="btn icon pri" id="new" aria-label="Neuer Song" title="Neuer Song">${I.plus}</button>`);
  $('#new').onclick = () => nav('#/edit/new');
  $('#imp').onclick = () => importSheet();
  const rc = getRecent();
  const all = (await library()).sort((a, b) => listState.sort === 'new' ? (b.createdAt || 0) - (a.createdAt || 0) || a.title.localeCompare(b.title, 'de') : listState.sort === 'recent' ? (rc[b.id] || 0) - (rc[a.id] || 0) || a.title.localeCompare(b.title, 'de') : a.title.localeCompare(b.title, 'de'));
  const own = all.filter(s => !s.builtin).length, DAY = 864e5, now = Date.now();
  const oldestOwn = Math.min(...all.filter(s => !s.builtin).map(s => s.createdAt || now), now);
  const needBackup = own > 0 && now - Math.max(S.lastBackup || 0, oldestOwn) > 30 * DAY && now > (S.backupSnooze || 0);
  main.innerHTML = `
    ${!S.intro && !own ? `<div class="card intro"><b>Willkommen bei OpenFret</b><ul><li>Songs mit Akkorden und Tabs, transponieren und Auto-Scroll</li><li>Stimmgerät (auch alle Saiten auf einmal), Metronom und Akkord-Bibliothek</li><li>Backing Tracks mit Looper, Tempo-Training und automatischem Beat-Grid</li></ul><p class="help">Alles bleibt auf deinem Gerät, ohne Konto und ohne Werbung.</p><div class="row"><button class="btn pri" id="in1">Los geht's</button><button class="btn" id="in2">Dateien importieren</button></div></div>` : ''}
    ${needBackup ? `<div class="card intro"><b>Zeit für eine Sicherung</b><p class="help" style="margin:6px 0 10px">Deine Songs liegen nur auf diesem Gerät. Eine Sicherung schützt sie, falls Safari Daten löscht oder du das Handy wechselst.</p><div class="row"><button class="btn pri" id="bk1">Jetzt sichern</button><button class="btn" id="bk2">Später</button></div></div>` : ''}
    <div class="search row" style="flex-wrap:nowrap;gap:8px"><input class="inp grow" id="q" type="search" placeholder="Suchen: Titel, Interpret, Text" value="${esc(listState.q)}" autocomplete="off"><button class="btn icon" id="srt" aria-label="Sortieren" title="Sortieren">${KI.sort}</button></div>
    <div class="chips" id="flt">
      ${[['all', 'Alle'], ['fav', 'Favoriten'], ['track', 'Tracks'], ['own', 'Eigene'], ['pd', 'Startsongs'], ['tab', 'Tabs'], ['ukulele', 'Ukulele']].map(([k, l]) => `<button class="chip${listState.filter === k ? ' on' : ''}" data-f="${k}">${l}</button>`).join('')}
    </div>
    <div id="rc"></div>
    ${own || !S.intro ? '' : `<div class="card" style="margin-top:14px;padding:14px">
      <b>Deine Sammlung importieren</b>
      <p class="help" style="margin:6px 0 12px">Text, ChordPro, PDF, Bilder, Backing Tracks oder eine ZIP-Datei. Alles bleibt auf diesem Gerät.</p>
      <button class="btn pri" id="imp2">${I.upload} Dateien importieren</button></div>`}
    <div class="card" style="margin-top:14px"><ul class="list" id="ls"></ul></div>`;
  if ($('#imp2')) $('#imp2').onclick = () => importSheet();
  if ($('#in1')) $('#in1').onclick = () => { save({ intro: true }); route(); };
  if ($('#in2')) $('#in2').onclick = () => { save({ intro: true }); importSheet(); };
  if ($('#bk1')) $('#bk1').onclick = () => nav('#/more');
  if ($('#bk2')) $('#bk2').onclick = () => { save({ backupSnooze: Date.now() + 14 * DAY }); route(); };
  $('#srt').onclick = () => sheet(`<div class="row"><h3 class="grow" style="color:var(--os-color-text-primary);font-size:20px">Sortieren</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    <ul class="list card" style="margin-top:8px">${[['az', 'Alphabetisch'], ['new', 'Zuletzt hinzugefügt'], ['recent', 'Zuletzt geöffnet']].map(([k, l]) => `<li><a class="item" data-so="${k}">${l}${listState.sort === k ? '<span style="margin-left:auto;color:var(--os-color-accent-text)">✓</span>' : ''}</a></li>`).join('')}</ul>`, (el, close) => {
    $$('[data-so]', el).forEach(a => a.onclick = () => { listState.sort = a.dataset.so; close(); route(); });
  });
  const draw = () => {
    const q = listState.q.trim().toLowerCase(), f = listState.filter;
    const res = all.filter(s => {
      if (f === 'fav' && !s.fav) return false;
      if (f === 'own' && s.builtin) return false;
      if (f === 'pd' && !s.builtin) return false;
      if (f === 'tab' && !(s.hasTab || (s.tags || []).includes('Tab'))) return false;
      if (f === 'track' && !(s.tracks || []).length) return false;
      if (f === 'ukulele' && s.instrument !== 'ukulele' && !(s.tags || []).includes('Ukulele')) return false;
      if (!q) return true;
      return (s.title + ' ' + (s.artist || '') + ' ' + (s.text || '') + ' ' + (s.tags || []).join(' ')).toLowerCase().includes(q);
    });
    const ico = s => s.kind === 'pdf' ? KI.pdf : s.kind === 'image' ? KI.img : !(s.text || '').trim() && (s.tracks || []).length ? KI.track : KI.song;
    const rcs = !q && f === 'all' ? Object.entries(rc).sort((a, b) => b[1] - a[1]).map(([id]) => all.find(x => x.id === id)).filter(Boolean).slice(0, 3) : [];
    $('#rc').innerHTML = rcs.length ? `<div class="h2">Zuletzt geöffnet</div><div class="recent">${rcs.map(x => `<a class="rc" href="#/song/${encodeURIComponent(x.id)}"><span class="kt k-${x.kind === 'pdf' ? 'pdf' : x.kind === 'image' ? 'img' : 'song hc' + hue(x.id)}">${x.kind === 'pdf' ? KI.pdf : x.kind === 'image' ? KI.img : KI.song}</span><span class="t">${esc(x.title)}</span></a>`).join('')}</div>` : '';
    $('#ls').innerHTML = res.length ? res.map(s => `<li class="sw-li" data-id="${esc(s.id)}"><div class="sw-act"><button data-sa="fav" class="sa-fav">${s.fav ? 'Favorit weg' : '★ Favorit'}</button><button data-sa="del" class="sa-del">${s.builtin ? 'Ausblenden' : 'Löschen'}</button></div><a class="item" href="#/song/${encodeURIComponent(s.id)}">
      <span class="kt k-${s.kind === 'pdf' ? 'pdf' : s.kind === 'image' ? 'img' : !(s.text || '').trim() && (s.tracks || []).length ? 'track' : 'song hc' + hue(s.id)}">${ico(s)}</span>
      <div class="txt"><div class="t">${s.fav ? '★ ' : ''}${esc(s.title)}</div><div class="s">${esc(s.artist || '')}
        ${s.kind === 'pdf' ? '<span class="badge b-r">PDF</span>' : ''}${s.kind === 'image' ? '<span class="badge b-g">Bild</span>' : ''}
        ${s.hasTab ? '<span class="badge b-g">Tab</span>' : ''}${(s.tracks || []).length ? '<span class="badge b-o">Track</span>' : ''}
        ${s.instrument === 'ukulele' ? '<span class="badge b-t">Ukulele</span>' : ''}${s.builtin ? '<span class="badge b-p">Start</span>' : ''}</div></div>
      </a></li>`).join('') : `<li class="empty">${q ? 'Nichts gefunden.' : 'Hier ist noch nichts.'}</li>`;
    // Wischen nach links zeigt Favorit und Löschen
    $$('#ls .sw-li').forEach(li => {
      const it = li.querySelector('.item'); let x0 = 0, y0 = 0, dx = 0, drag = false, moved = false;
      it.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; drag = false; it.style.transition = 'none'; }, { passive: true });
      it.addEventListener('touchmove', e => { const t = e.touches[0]; dx = t.clientX - x0; if (!drag && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(t.clientY - y0) * 1.5) drag = true; if (drag) { moved = true; li.classList.add('sw-on'); it.style.transform = `translateX(${Math.max(-160, Math.min(0, (li.dataset.open ? -160 : 0) + dx))}px)`; } }, { passive: true });
      it.addEventListener('touchend', () => { it.style.transition = ''; if (drag) { if ((li.dataset.open ? -160 : 0) + dx < -70) { li.dataset.open = '1'; it.style.transform = 'translateX(-160px)'; } else { delete li.dataset.open; it.style.transform = ''; setTimeout(() => li.classList.remove('sw-on'), 260); } setTimeout(() => { moved = false; }, 60); } });
      it.addEventListener('click', e => { if (moved || li.dataset.open) { e.preventDefault(); if (!moved) { delete li.dataset.open; it.style.transform = ''; setTimeout(() => li.classList.remove('sw-on'), 260); } } });
    });
  };
  $('#ls').onclick = async e => {
    const b = e.target.closest('[data-sa]'); if (!b) return; const li = b.closest('li'), sg = all.find(x => x.id === li.dataset.id); if (!sg) return;
    if (b.dataset.sa === 'fav') { sg.fav = !sg.fav; await saveSong({ ...sg }); draw(); }
    else { await removeSong(sg); route(); }
  };
  draw();
  $('#q').oninput = e => { listState.q = e.target.value; draw(); };
  $('#flt').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; listState.filter = b.dataset.f; $$('#flt .chip').forEach(c => c.classList.toggle('on', c === b)); draw(); };
}

export function importSheet() {
  sheet(`<div class="row"><h3 class="grow" style="color:var(--os-color-text-primary);font-size:20px">Importieren</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    <p class="help">Unterstützt: Text und ChordPro (<code>.txt</code>, <code>.cho</code>, <code>.crd</code>, <code>.pro</code>, <code>.tab</code>), <code>.pdf</code>, Bilder und Audio (<code>.mp3</code>, <code>.m4a</code>, <code>.wav</code>, <code>.ogg</code>, <code>.flac</code>).
    Dateien mit gleichem Namen werden ein Song, Audio wird dabei zum Backing Track. Guitar-Pro-Dateien gehen noch nicht.</p>
    <div class="drop" id="drop">${isIOS ? 'Auf dem iPhone: mehrere Dateien auf einmal markieren oder eine ZIP-Datei wählen' : 'Dateien hierher ziehen'}</div>
    <div class="row" style="margin-top:12px"><button class="btn pri grow" id="pf">Dateien wählen</button>${isIOS ? '' : '<button class="btn grow" id="pd">Ganzen Ordner</button>'}</div>
    <p class="help" id="st" style="min-height:20px;margin-top:10px"></p>`, (el, close) => {
    const run = async list => {
      if (!list.length) return;
      $('#st', el).textContent = `Importiere ${list.length} Dateien …`;
      try {
        const r = await importFiles(list);
        close();
        toast(`${r.nSongs} Songs und ${r.nTracks} Tracks importiert${r.skipped.length ? `, ${r.skipped.length} Dateien übersprungen` : ''}.`, 4000);
        listState.filter = 'own'; if (location.hash.startsWith('#/songs') || !location.hash) route(); else nav('#/songs');
      } catch (e) { $('#st', el).textContent = 'Import fehlgeschlagen: ' + e.message; }
    };
    $('#pf', el).onclick = async () => run(await pick({ multiple: true, accept: [...TEXT_EXT, 'pdf', 'zip', ...AUDIO_EXT, ...IMG_EXT].map(e => '.' + e).join(',') + ',audio/*' }));
    if ($('#pd', el)) $('#pd', el).onclick = async () => run(await pick({ multiple: true, dir: true }));
    const d = $('#drop', el);
    d.ondragover = e => { e.preventDefault(); d.classList.add('over'); };
    d.ondragleave = () => d.classList.remove('over');
    d.ondrop = e => { e.preventDefault(); d.classList.remove('over'); run([...e.dataTransfer.files]); };
  });
}
