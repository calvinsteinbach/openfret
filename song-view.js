// Song: Ansicht mit Akkorden, Tabs, PDF und Bild, Menü
import { strum, warm } from './audio.js?v=77';
import { chordMidis, chordSvg } from './diagram.js?v=77';
import * as M from './music.js?v=77';
import { files as fileDb, persist, songs as songDb, uid } from './store.js?v=77';
import { AUDIO_EXT } from './import.js?v=77';
import { chordDb, chordDbReady, getSong, saveSong } from './library.js?v=77';
import { renderPdf } from './pdfview.js?v=77';
import { hidePlayer, playerSongId, showPlayer } from './player.js?v=77';
import { markOpened, removeSong } from './songs-view.js?v=77';
import { $, $$, download, esc, I, INST, keepAwake, main, nav, onLeave, own, pick, route, S, save, setTop, sheet } from './ui.js?v=77';

let songView = null; // Zugriff des ⋯-Menüs auf die Anzeige der offenen Song-Ansicht
// ---------- Song: Ansicht ----------
function songKeyRoot(parsed, chords) {
  const k = parsed.meta.key && M.parseChord(parsed.meta.key);
  if (k) return /m(?!aj)/.test(k.qual) ? k.root + 3 : k.root;
  const c = chords[0] && M.parseChord(chords[0]);
  return c ? (/^m(?!aj)/.test(c.qual) ? c.root + 3 : c.root) : 0;
}

export async function viewSong(id) {
  const s = await getSong(id);
  if (!s) { main.innerHTML = '<p class="empty">Song nicht gefunden.</p>'; return; }
  await chordDbReady; markOpened(id);
  const st = { transpose: s.transpose || 0, capo: s.capo ?? null, fs: S.fontSize, scroll: 0, speed: s.speed || 3, inst: s.instrument || S.instrument, chords: true };
  const parsed = s.kind === 'chordpro' || !s.kind ? M.parseSong(s.text || '') : null;
  if (st.capo == null) st.capo = parsed?.meta.capo || 0;
  const germanIn = parsed ? /(^|[\s\[(])H(m|7|maj|sus|dim|\]|\s|$)/m.test(s.text || '') : false;

  setTop(`<button class="btn icon ghost" id="bk" aria-label="Zurück">${I.back}</button>
    <h1>${esc(s.title)}<small>${esc(s.artist || '')}</small></h1>
    <button class="btn icon ghost" id="fav" aria-label="Favorit">${s.fav ? I.starOn : I.star}</button>
    ${s.kind === 'chordpro' || !s.kind ? `<button class="btn icon ghost" id="ed" aria-label="Bearbeiten">${I.edit}</button>` : ''}
    <button class="btn icon ghost" id="mn" aria-label="Mehr">${I.dots}</button>`, true);
  $('#bk').onclick = () => history.length > 1 ? history.back() : nav('#/songs');
  if ($('#ed')) $('#ed').onclick = () => nav('#/edit/' + encodeURIComponent(s.id));
  $('#fav').onclick = async () => { s.fav = !s.fav; await saveSong({ ...s }); $('#fav').innerHTML = s.fav ? I.starOn : I.star; };
  $('#mn').onclick = () => songMenu(s);

  const persistPrefs = () => saveSong({ ...s, transpose: st.transpose, capo: st.capo, speed: st.speed, instrument: s.instrument });

  if (s.kind === 'pdf' || s.kind === 'image') {
    const f = await fileDb.get(s.fileId);
    if (!f) { main.innerHTML = '<p class="empty">Die Datei fehlt. Vielleicht wurde eine Sicherung ohne Dateien eingespielt.</p>'; }
    else {
      const url = URL.createObjectURL(f.blob);
      main.innerHTML = s.kind === 'pdf'
        ? `<div class="row" style="margin:12px 0"><a class="btn sm" href="${url}" target="_blank" rel="noopener">PDF groß öffnen</a><span class="mut small">${esc(f.name)}</span></div><div class="pdfpages" id="pdfp"><p class="mut small">Lade Seiten …</p></div>`
        : `<img class="imgdoc" src="${url}" alt="${esc(s.title)}">`;
      let gone = false; onLeave(() => { gone = true; URL.revokeObjectURL(url); });
      if (s.kind === 'pdf') renderPdf(f.blob, $('#pdfp'), () => gone).catch(() => {
        if (!gone && $('#pdfp')) $('#pdfp').innerHTML = `<iframe class="pdf" src="${url}#view=FitH" title="${esc(s.title)}"></iframe>`;
      });
    }
    await showPlayer(s);
    return;
  }

  main.innerHTML = `<div class="tools" id="tools"></div><div class="song" id="song"></div>`;
  const songEl = $('#song');
  const chordsUsed = M.songChords(parsed);
  const keyRoot = songKeyRoot(parsed, chordsUsed);
  const optsFor = semis => ({ flat: M.prefersFlat(keyRoot + semis), german: S.german, germanIn });
  const show = tok => M.transposeChord(tok.replace(/\*$/, ''), st.transpose - st.capo, optsFor(st.transpose - st.capo));
  const lookupTok = tok => M.transposeChord(tok.replace(/\*$/, ''), st.transpose - st.capo, { flat: false, german: false, germanIn });

  const drawTools = () => {
    $('#tools').innerHTML = `
      <div class="tg${st.transpose ? ' on' : ''}"><button data-a="t-" aria-label="Tiefer">−</button><div class="v">Ton<b>${st.transpose > 0 ? '+' : ''}${st.transpose}</b></div><button data-a="t+" aria-label="Höher">+</button></div>
      <div class="tg${st.capo ? ' on' : ''}"><button data-a="c-" aria-label="Capo tiefer">−</button><div class="v">Capo<b>${st.capo || 'aus'}</b></div><button data-a="c+" aria-label="Capo höher">+</button></div>
      <div class="tg${st.scroll ? ' on' : ''}"><button data-a="s" aria-label="Auto-Scroll">${st.scroll ? I.pause : I.play}</button><div class="v">Scroll<b>${st.speed}</b></div><button data-a="s-" aria-label="Langsamer">−</button><button data-a="s+" aria-label="Schneller">+</button></div>`;
  };
  const drawSong = () => {
    songEl.style.setProperty('--fs', st.fs + 'px');
    songEl.classList.toggle('nochords', !st.chords);
    let h = '';
    const meta = [];
    const k0 = parsed.meta.key || chordsUsed[0];
    if (k0) meta.push('Tonart ' + M.transposeChord(k0, st.transpose, optsFor(st.transpose)));
    if (st.capo && k0) meta.push(`Capo ${st.capo}, gegriffen wie ${show(k0)}`);
    if (parsed.meta.time) meta.push(parsed.meta.time + '-Takt');
    if (parsed.meta.tempo) meta.push(parsed.meta.tempo + ' BPM');
    if (meta.length) h += `<div class="meta">${esc(meta.join(' · '))}</div>`;
    if (chordsUsed.length) {
      h += '<div class="strip">' + chordsUsed.map(c => {
        const name = show(c), hit = M.lookupChord(chordDb, st.inst, lookupTok(c));
        return `<div class="ch${hit ? '' : ' miss'}" data-c="${esc(c)}"><b>${esc(name)}</b>${hit ? chordSvg(hit.positions[0], chordDb[st.inst].strings, { lefty: S.lefty, size: 0.62, showFingers: false }) : '<div class="small mut" style="width:70px;padding:20px 0">kein Griff</div>'}</div>`;
      }).join('') + '</div>';
    }
    let inChorus = false, tabBuf = [];
    const flushTab = () => { if (tabBuf.length) { h += `<div class="tabblock"><pre class="tab">${esc(tabBuf.join('\n'))}</pre></div>`; tabBuf = []; } };
    const chorusRefs = {}; let curSec = null, secHtml = '';
    for (const l of parsed.lines) {
      if (l.type !== 'tab') flushTab();
      if (l.type === 'tab') { tabBuf.push(l.text); continue; }
      if (l.type === 'section') {
        if (l.ref) { h += `<div class="sec">${esc(l.text)}</div>`; continue; }
        if (inChorus) h += '</div>';
        inChorus = !!l.chorus;
        h += `<div class="sec">${esc(l.text)}</div>`;
        if (inChorus) h += '<div class="chorus">';
        continue;
      }
      if (l.type === 'end') { if (inChorus) { h += '</div>'; inChorus = false; } continue; }
      if (l.type === 'empty') { if (inChorus) { h += '</div>'; inChorus = false; } h += '<div class="ln"></div>'; continue; }
      if (l.type === 'comment') { h += `<div class="cm">${esc(l.text)}</div>`; continue; }
      if (l.type === 'text') { h += `<div class="ln">${esc(l.text)}</div>`; continue; }
      if (l.type === 'inline') {
        h += '<div class="il">';
        for (const sg of l.segs) {
          const words = sg.text.split(/(?<=\s)/);
          const ch = sg.chord != null ? (M.isChord(sg.chord.replace(/\*$/, '')) ? show(sg.chord) : sg.chord) : '';
          if (!words.length || (words.length === 1 && !words[0])) { h += `<span class="w"><span class="c" data-c="${esc(sg.chord || '')}">${esc(ch)}</span><span class="t"> </span></span>`; continue; }
          words.forEach((w, i) => { h += `<span class="w"><span class="c"${i === 0 && sg.chord ? ` data-c="${esc(sg.chord)}"` : ''}>${i === 0 ? esc(ch) : ''}</span><span class="t">${esc(w)}</span></span>`; });
        }
        h += '</div>';
        continue;
      }
      if (l.type === 'pair' || l.type === 'chords') {
        h += `<div class="pair"><span class="pc">${chordLineHtml(l.chords)}</span>${l.type === 'pair' ? `<span class="pt">${esc(l.text)}</span>` : ''}</div>`;
      }
    }
    flushTab();
    if (inChorus) h += '</div>';
    if (!parsed.lines.some(l => l.type !== 'empty')) h += `<p class="empty">Noch kein Text. Über den Stift oben kannst du Akkorde oder Tabs eintragen.</p>`;
    songEl.innerHTML = h;
  };
  function chordLineHtml(line) {
    let out = '', col = 0; const re = /\S+/g; let m;
    while ((m = re.exec(line))) {
      const raw = m[0], core = raw.replace(/^[(\[]|[)\],]$/g, '');
      const isC = M.isChord(core.replace(/\*$/, ''));
      const t = isC ? raw.replace(core, show(core)) : raw;
      const pad = Math.max(m.index - col, col ? 1 : 0);
      out += ' '.repeat(pad) + (isC ? `<span data-c="${esc(core)}">${esc(t)}</span>` : esc(t));
      col += pad + t.length;
    }
    return out;
  }
  drawTools(); drawSong();

  // Auto-Scroll
  let raf = 0, last = 0, acc = 0;
  const step = t => {
    if (!st.scroll) return;
    if (last) { acc += (t - last) / 1000 * (st.speed * st.speed * 1.6 + 6); const px = Math.floor(acc); if (px) { window.scrollBy(0, px); acc -= px; } }
    last = t;
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) { st.scroll = 0; drawTools(); keepAwake(false); return; }
    raf = requestAnimationFrame(step);
  };
  const toggleScroll = on => { st.scroll = on; last = 0; cancelAnimationFrame(raf); if (on) raf = requestAnimationFrame(step); keepAwake(on); drawTools(); };
  const stopOnTouch = () => { if (st.scroll) toggleScroll(0); };
  songEl.addEventListener('touchstart', stopOnTouch, { passive: true });

  const act = a => {
    if (a === 't-') st.transpose = st.transpose <= -11 ? 0 : st.transpose - 1;
    if (a === 't+') st.transpose = st.transpose >= 11 ? 0 : st.transpose + 1;
    if (a === 'c-') st.capo = Math.max(0, st.capo - 1);
    if (a === 'c+') st.capo = Math.min(11, st.capo + 1);
    if (a === 's') return toggleScroll(st.scroll ? 0 : 1);
    if (a === 's-') st.speed = Math.max(1, st.speed - 1);
    if (a === 's+') st.speed = Math.min(10, st.speed + 1);
    if (a === 'f-') { st.fs = Math.max(11, st.fs - 1); save({ fontSize: st.fs }); }
    if (a === 'f+') { st.fs = Math.min(30, st.fs + 1); save({ fontSize: st.fs }); }
    if (a === 'ig' || a === 'iu') { st.inst = a === 'ig' ? 'guitar' : 'ukulele'; s.instrument = st.inst; }
    if (a === 'hc') st.chords = !st.chords;
    drawTools(); drawSong(); persistPrefs();
  };
  $('#tools').onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) act(a); };
  songView = { id: s.id, st, act };
  markOpened(s.id);
  songEl.onclick = e => {
    const c = e.target.closest('[data-c]')?.dataset.c; if (!c || !M.isChord(c.replace(/\*$/, ''))) return;
    chordSheet(lookupTok(c), show(c), st.inst);
  };
  onLeave(() => { cancelAnimationFrame(raf); keepAwake(false); songView = null; });
  await showPlayer(s);
}

function chordSheet(tok, label, inst) {
  const hit = M.lookupChord(chordDb, inst, tok);
  let i = 0;
  sheet(`<div class="row"><h3 class="grow">${esc(label)}</h3><span class="mut small">${INST[inst]}</span><button class="btn ghost sm" data-close>Schließen</button></div><div id="cs"></div>`, el => {
    const draw = () => {
      if (!hit) { $('#cs', el).innerHTML = '<p class="empty">Für diesen Akkord habe ich kein Griffbild.</p>'; return; }
      const p = hit.positions[i];
      warm(); // Gitarrenaufnahmen im Hintergrund laden
      $('#cs', el).innerHTML = `<div style="padding:10px 0">${chordSvg(p, chordDb[inst].strings, { lefty: S.lefty, size: 1.5 })}</div>
        <div class="row"><button class="btn" id="pv" ${i ? '' : 'disabled'}>‹</button><div class="grow" style="text-align:center" class="mut">Griff ${i + 1} von ${hit.positions.length}</div><button class="btn" id="nx" ${i < hit.positions.length - 1 ? '' : 'disabled'}>›</button></div>
        <button class="btn pri" id="pl" style="width:100%;margin-top:10px">${I.sound} Anhören</button>`;
      $('#pv', el).onclick = () => { i--; draw(); };
      $('#nx', el).onclick = () => { i++; draw(); };
      $('#pl', el).onclick = () => strum(chordMidis(p, chordDb[inst].tuning));
    };
    draw();
  });
}

function songMenu(s) {
  sheet(`<div class="row"><h3 class="grow" style="color:var(--os-color-text-primary);font-size:20px">${esc(s.title)}</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    ${songView && songView.id === s.id && (s.kind === 'chordpro' || !s.kind) ? `<div class="card" style="margin-top:10px"><ul class="list">
      <li class="set"><div class="l">Schriftgröße</div><div class="row" style="gap:6px"><button class="btn sm" data-sa="f-">A−</button><span class="num" id="m-fs" style="min-width:28px;text-align:center">${songView.st.fs}</span><button class="btn sm" data-sa="f+">A+</button></div></li>
      <li class="set"><div class="l">Instrument</div><div class="seg" id="m-in"><button data-sa="ig" class="${songView.st.inst === 'guitar' ? 'on' : ''}">Gitarre</button><button data-sa="iu" class="${songView.st.inst === 'ukulele' ? 'on' : ''}">Ukulele</button></div></li>
      <li class="set"><div class="l">Akkorde anzeigen</div><button class="sw${songView.st.chords ? ' on' : ''}" id="m-hc" data-sa="hc" role="switch" aria-checked="${songView.st.chords}" aria-label="Akkorde anzeigen"><i></i></button></li></ul></div>` : ''}
    <ul class="list" style="margin-top:8px">
      <li><a class="item" id="m-tr">Backing Track hinzufügen</a></li>
      ${s.builtin ? '' : '<li><a class="item" id="m-sw">Titel und Interpret tauschen</a></li>'}
      ${s.kind === 'chordpro' ? '<li><a class="item" id="m-ex">Als ChordPro-Datei sichern</a></li><li><a class="item" id="m-pr">Drucken</a></li>' : ''}
      ${s.builtin && s.updatedAt ? '<li><a class="item" id="m-rs">Auf Original zurücksetzen</a></li>' : ''}
      <li><a class="item" id="m-del" style="color:var(--os-color-danger)">${s.builtin ? 'Startsong ausblenden' : 'Song löschen'}</a></li>
    </ul>`, (el, close) => {
    $$('[data-sa]', el).forEach(b => b.onclick = () => {
      songView.act(b.dataset.sa); const v = songView.st;
      $('#m-fs', el).textContent = v.fs; $$('#m-in button', el).forEach(x => x.classList.toggle('on', (x.dataset.sa === 'ig') === (v.inst === 'guitar')));
      $('#m-hc', el).classList.toggle('on', v.chords); $('#m-hc', el).setAttribute('aria-checked', v.chords);
    });
    $('#m-tr', el).onclick = async () => {
      const fl = await pick({ accept: AUDIO_EXT.map(e => '.' + e).join(',') + ',audio/*', multiple: true }); if (!fl.length) return;
      const ids = [];
      for (const f of fl) { const id = uid(); await fileDb.put({ id, name: f.name, type: f.type || 'audio/mpeg', size: f.size, blob: await own(f, f.type || 'audio/mpeg') }); ids.push(id); }
      const cur = await getSong(s.id); cur.tracks = [...(cur.tracks || []), ...ids]; await saveSong(cur); close(); persist(); route();
    };
    if ($('#m-sw', el)) $('#m-sw', el).onclick = async () => { const cur = await getSong(s.id); [cur.title, cur.artist] = [cur.artist || '', cur.title || '']; await saveSong(cur); close(); persist(); route(); };
    if ($('#m-ex', el)) $('#m-ex', el).onclick = () => { download(new Blob([s.text], { type: 'text/plain' }), (s.title || 'song').replace(/[\\/:*?"<>|]/g, '_') + '.cho'); close(); };
    if ($('#m-pr', el)) $('#m-pr', el).onclick = () => { close(); setTimeout(() => window.print(), 100); };
    if ($('#m-rs', el)) $('#m-rs', el).onclick = async () => { if (playerSongId === s.id) hidePlayer(); const o = await songDb.get(s.id); for (const t of o?.tracks || []) await fileDb.del(t); await songDb.del(s.id); close(); route(); };
    $('#m-del', el).onclick = async () => { await removeSong(s); close(); nav('#/songs'); };
  });
}
