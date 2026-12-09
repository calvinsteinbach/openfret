// OpenFret: Songbuch, Tabs, Akkorde, Stimmgerät und Metronom. Alles bleibt auf dem Gerät.
'use strict';
import * as M from './music.js?v=69';
import { chordSvg, chordMidis } from './diagram.js?v=69';
import { strum, warm, refTone, Metronome, Tuner, PolyTuner, ac, audioMode, meterInfo, defaultAccents, tempoMarking, beatUnit, SOUNDS } from './audio.js?v=69';
import { songs as songDb, files as fileDb, settings, uid, persist, usage, exportBackup, importBackup } from './store.js?v=69';
import { PD_SONGS } from './songs.js?v=69';
import { detectBeats } from './beats.js?v=69';
import { MODELS, nnHas, nnDownload, nnRemove, nnDetect, nnPersisted, mb } from './nn.js?v=69';

// Angezeigte Version (Mehr, ganz unten). Setzt tools/build_pwa.py beim Veröffentlichen automatisch auf 1.0.<Anzahl Commits>.
const APP_VERSION = '1.0.69';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const main = $('#main'), top = $('#top');
let S = settings.get();
let chordDb = null;
const chordDbReady = fetch('./chords.json').then(r => r.json()).then(j => (chordDb = j));

// ---------- Symbole ----------
const I = {
  songs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 4h12v16H4zM16 7h4v13h-4"/><path d="M7 8h6M7 12h6M7 16h4"/></svg>',
  chords: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 3h14v18H5zM5 7h14M5 11h14M5 15h14M9.5 3v18M14.5 3v18"/><rect x="8" y="8.5" width="3" height="3" fill="currentColor" stroke="none"/><rect x="13" y="12.5" width="3" height="3" fill="currentColor" stroke="none"/></svg>',
  tuner: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 18h18M5 18V9M19 18V9M12 18V5M8.5 18v-6M15.5 18v-6"/></svg>',
  metro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 3h6l4 18H5zM12 17l5-10M8 14h8"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 5l-7 7 7 7"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>',
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 16V4M7 9l5-5 5 5M4 15v5h16v-5"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l13 8-13 8z"/></svg>',
  skip: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 4h3v16H5zM20 4v16L9 12z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
  starOn: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
  dots: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="10.5" width="3" height="3"/><rect x="10.5" y="10.5" width="3" height="3"/><rect x="17" y="10.5" width="3" height="3"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11"/></svg>',
  loop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 12V8h14l-3-3M20 12v4H6l3 3"/></svg>',
};

// ---------- Hilfen ----------
function toast(msg, ms = 2600, act = null) {
  $$('.toast').forEach(x => x.remove());
  const t = document.createElement('div'); t.className = 'toast'; const sp = document.createElement('span'); sp.textContent = msg; t.appendChild(sp);
  if (act) { const b = document.createElement('button'); b.className = 'tact'; b.textContent = act.label || 'Rückgängig'; b.onclick = () => { t.remove(); act.fn(); }; t.appendChild(b); t.classList.add('has-act'); }
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}
function setTop(html, compact = false) { top.innerHTML = html; top.parentElement.classList.toggle('compact', compact); }
function applyTheme() {
  const d = document.documentElement.dataset;
  if (S.theme === 'system') delete d.theme; else d.theme = S.theme;
  if (!S.accent || S.accent === 'indigo') delete d.accent; else d.accent = S.accent;
}
const ACCENTS = [['indigo', '#5c5ad8', 'Indigo'], ['violett', '#a74acf', 'Violett'], ['pink', '#d5346f', 'Rose'], ['salbei', '#2a845a', 'Salbei'], ['ozean', '#1b73de', 'Ozean'], ['bernstein', '#b65d0f', 'Bernstein']];
function save(patch) { S = settings.set(patch); }
const INST = { guitar: 'Gitarre', ukulele: 'Ukulele' };
const fmtTime = s => !isFinite(s) ? '0:00' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const own = async (f, type) => new Blob([await f.arrayBuffer()], { type: type || f.type || '' });
function pick({ accept = '', multiple = false, dir = false } = {}) {
  return new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; if (!isIOS) i.accept = accept; i.multiple = multiple;
    if (dir) { i.webkitdirectory = true; i.setAttribute('webkitdirectory', ''); }
    i.style.cssText = 'position:fixed;left:-9999px;opacity:0'; document.body.appendChild(i);
    i.onchange = () => { res([...i.files]); setTimeout(() => i.remove(), 1000); }; i.oncancel = () => { res([]); i.remove(); }; i.click();
  });
}
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => (wakeLock = null)); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* nicht unterstützt */ }
}

// ---------- Bibliothek ----------
// Startsongs + eigene Songs aus IndexedDB. Ein eigener Eintrag mit gleicher ID überschreibt den Startsong.
async function library() {
  const own = await songDb.all();
  const byId = new Map(own.map(s => [s.id, s]));
  const out = [];
  for (const p of PD_SONGS) {
    const o = byId.get(p.id); byId.delete(p.id);
    if (o && o.deleted) continue;
    out.push(enrich({ ...p, builtin: true, kind: 'chordpro', ...(o || {}) }));
  }
  for (const s of byId.values()) if (!s.deleted) out.push(enrich(s));
  return out;
}
function enrich(s) {
  if (s.kind === 'chordpro' || s.kind === 'text' || !s.kind) {
    const p = M.parseSong(s.text || '');
    s.title = s.title || p.meta.title || 'Ohne Titel';
    s.artist = s.artist ?? p.meta.artist ?? '';
    s.hasTab = s.hasTab ?? p.lines.some(l => l.type === 'tab');
  }
  s.title = s.title || 'Ohne Titel';
  return s;
}
async function getSong(id) {
  const p = PD_SONGS.find(x => x.id === id), o = await songDb.get(id);
  if (!p && !o) return null;
  return enrich({ ...(p ? { ...p, builtin: true, kind: 'chordpro' } : {}), ...(o || {}) });
}
async function saveSong(s) {
  const { builtin, hasTab, ...rest } = s;
  if (builtin) {
    const orig = PD_SONGS.find(x => x.id === rest.id), p = M.parseSong(rest.text);
    if (rest.title === p.meta.title) delete rest.title;
    if (rest.artist === p.meta.artist) delete rest.artist;
    if (orig && rest.text === orig.text) delete rest.text;
    delete rest.level; delete rest.tags; delete rest.kind;
  }
  rest.createdAt = rest.createdAt || Date.now();
  await songDb.put(rest);
}

// ---------- Import ----------
const TEXT_EXT = ['txt', 'cho', 'chopro', 'chordpro', 'crd', 'pro', 'tab', 'chord', 'md'];
const AUDIO_EXT = ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus', 'flac', 'webm'];
const IMG_EXT = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic'];
const extOf = n => (n.split('.').pop() || '').toLowerCase();
const baseOf = n => n.replace(/\.[^.]+$/, '');
// "Song - Backing Track", "Song (backing)", "Song_bt" → "Song"
const groupKey = n => baseOf(n).toLowerCase().replace(/[\s_-]*[\(\[]?(backing[\s_-]*track|backing|playalong|play-along|bt|jam[\s_-]*track|instrumental|karaoke|minus[\s_-]*one)[\)\]]?$/i, '').replace(/[\s_]+/g, ' ').trim();
function titleFromName(n) {
  let b = baseOf(n).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  b = b.replace(/[\s-]*[\(\[]?(backing\s*track|backing|playalong|bt|jam\s*track|instrumental)[\)\]]?$/i, '').trim();
  const m = /^(.+?)\s+-\s+(.+)$/.exec(b);
  return m ? { artist: m[1].trim(), title: m[2].trim() } : { artist: '', title: b };
}
function guessInstrument(text, path) {
  if (/ukulele|\buke\b/i.test(path || '')) return 'ukulele';
  if (/ukulele|\buke\b/i.test(text.slice(0, 400))) return 'ukulele';
  const tabs = text.split('\n').filter(M.isTabLine);
  if (tabs.length >= 4) { const starts = tabs.slice(0, 8).map(l => l.trim()[0]?.toUpperCase()); if (starts.includes('A') && starts.includes('G') && !starts.includes('B') && !starts.includes('D')) return 'ukulele'; }
  return '';
}

// ZIP-Dateien entpacken (Deflate über DecompressionStream, kein Zusatzpaket nötig)
async function unzip(file) {
  const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer), out = [];
  let e = buf.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Keine gültige ZIP-Datei');
  let n = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true);
  const dec = new TextDecoder('utf-8');
  for (; n > 0; n--) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const path = dec.decode(buf.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    if (path.endsWith('/') || path.startsWith('__MACOSX/') || path.split('/').pop().startsWith('.')) continue;
    const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), raw = buf.subarray(start, start + csize);
    let data;
    if (method === 0) data = raw;
    else if (method === 8) data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else continue;
    const name = path.split('/').pop(), f = new File([data], name, { type: AUDIO_EXT.includes(extOf(name)) ? 'audio/' + (extOf(name) === 'mp3' ? 'mpeg' : extOf(name)) : extOf(name) === 'pdf' ? 'application/pdf' : '' });
    out.push(f);
  }
  return out;
}
async function expandZips(list) {
  const out = [];
  for (const f of list) out.push(...(extOf(f.name) === 'zip' ? await unzip(f) : [f]));
  return out;
}

async function importFiles(list) {
  list = await expandZips(list);
  const groups = new Map(), skipped = [];
  for (const f of list) {
    const e = extOf(f.name);
    if (f.name.startsWith('.')) continue;
    const kind = TEXT_EXT.includes(e) ? 'text' : e === 'pdf' ? 'pdf' : IMG_EXT.includes(e) ? 'image' : AUDIO_EXT.includes(e) || f.type.startsWith('audio/') ? 'audio' : null;
    if (!kind) { skipped.push(f.name); continue; }
    const k = groupKey(f.name);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push({ f, kind, path: f.webkitRelativePath || f.name });
  }
  let nSongs = 0, nTracks = 0;
  for (const items of groups.values()) {
    const docs = items.filter(i => i.kind !== 'audio'), tracks = items.filter(i => i.kind === 'audio');
    const trackIds = [];
    for (const t of tracks) { const id = uid(); await fileDb.put({ id, name: t.f.name, type: t.f.type || 'audio/mpeg', size: t.f.size, blob: await own(t.f, t.f.type || 'audio/mpeg') }); trackIds.push(id); nTracks++; }
    const mk = async d => {
      const nm = titleFromName(d.f.name), song = { id: uid(), createdAt: Date.now(), tracks: [], fav: false, source: d.path };
      if (d.kind === 'text') {
        const text = await d.f.text(); const p = M.parseSong(text);
        Object.assign(song, { kind: 'chordpro', text, title: p.meta.title || nm.title, artist: p.meta.artist || nm.artist, instrument: guessInstrument(text, d.path) });
      } else {
        const id = uid(); await fileDb.put({ id, name: d.f.name, type: d.f.type || (d.kind === 'pdf' ? 'application/pdf' : 'image/*'), size: d.f.size, blob: await own(d.f, d.f.type || (d.kind === 'pdf' ? 'application/pdf' : '')) });
        Object.assign(song, { kind: d.kind, fileId: id, title: nm.title, artist: nm.artist, instrument: guessInstrument('', d.path) });
      }
      return song;
    };
    if (docs.length) {
      for (let i = 0; i < docs.length; i++) { const s = await mk(docs[i]); if (i === 0) s.tracks = trackIds; await songDb.put(s); nSongs++; }
    } else if (tracks.length) {
      const nm = titleFromName(tracks[0].f.name);
      await songDb.put({ id: uid(), kind: 'chordpro', text: '', title: nm.title, artist: nm.artist, tracks: trackIds, createdAt: Date.now(), source: tracks[0].path, instrument: guessInstrument('', tracks[0].path) });
      nSongs++;
    }
  }
  persist();
  return { nSongs, nTracks, skipped };
}

// ---------- PDF-Anzeige (pdf.js, wird erst beim ersten PDF geladen) ----------
let pdfjsP = null;
function loadPdfjs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  return pdfjsP || (pdfjsP = new Promise((ok, no) => {
    const sc = document.createElement('script'); sc.src = './pdf.min.js';
    sc.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = './pdf.worker.min.js'; ok(window.pdfjsLib); };
    sc.onerror = () => { pdfjsP = null; no(new Error('pdf.js fehlt')); }; document.head.appendChild(sc);
  }));
}
// Alle Seiten untereinander (ein iframe zeigt auf dem iPhone nur Seite 1). Gezeichnet wird erst beim Hinscrollen.
async function renderPdf(blob, box, isGone) {
  const lib = await loadPdfjs();
  const doc = await lib.getDocument({ data: await blob.arrayBuffer() }).promise;
  if (isGone()) return;
  box.innerHTML = '';
  const width = () => Math.max(260, box.clientWidth || 360), dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const draw = async (page, cv) => {
    const v0 = page.getViewport({ scale: 1 }), sc = width() / v0.width, v = page.getViewport({ scale: sc * dpr });
    cv.width = Math.floor(v.width); cv.height = Math.floor(v.height);
    await page.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise;
  };
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting || e.target._done) return; e.target._done = true; io.unobserve(e.target);
    doc.getPage(e.target._n).then(pg => isGone() || draw(pg, e.target)).catch(() => {});
  }), { rootMargin: '600px 0px' }) : null;
  for (let n = 1; n <= doc.numPages; n++) {
    const pg = await doc.getPage(n); if (isGone()) return;
    const v0 = pg.getViewport({ scale: 1 }), cv = document.createElement('canvas');
    cv.className = 'pdfpg'; cv.style.aspectRatio = `${v0.width} / ${v0.height}`; cv.setAttribute('aria-label', `Seite ${n} von ${doc.numPages}`);
    cv._n = n; box.appendChild(cv);
    if (io) io.observe(cv); else await draw(pg, cv);
  }
}

// ---------- Router ----------
const hue = id => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 5; }; // stabile Farbe je Song
let cleanup = null;
const routes = {
  songs: viewSongs, song: viewSong, edit: viewEdit, chords: viewChords, tuner: viewTuner, metronome: viewMetronome, more: viewMore,
};
function nav(h) { location.hash = h; }
async function route() {
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  const [name, ...args] = (location.hash.replace(/^#\/?/, '') || 'songs').split('/').map(decodeURIComponent);
  const fn = routes[name] || viewSongs;
  const tab = { song: 'songs', edit: 'songs' }[name] || (routes[name] ? name : 'songs');
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.t === tab));
  curTab = tab; placeLens();
  if (name === 'tuner') pausePlayer(); // Stimmgerät: Wiedergabe anhalten, sonst hört das Mikrofon den Track mit
  main.onclick = null;
  $$('.sheet-bg').forEach(x => x.remove());
  main.innerHTML = '';
  window.scrollTo(0, 0);
  try { await fn(...args); }
  catch (e) { // statt eines leeren Bildschirms: Fehler zeigen und Neu laden anbieten
    console.error(e); main.innerHTML = `<div class="card" style="margin-top:18px;padding:16px"><b>Hier ist etwas schiefgegangen</b><p class="help" style="margin:8px 0 12px">${esc(String((e && e.message) || e))}</p><button class="btn pri" id="rl2">Neu laden</button></div>`; $('#rl2').onclick = () => location.reload();
  }
}
addEventListener('scroll', () => document.querySelector('header.top').classList.toggle('scrolled', scrollY > 14), { passive: true });
function renderTabs() {
  const t = [['songs', 'Songs', I.songs], ['chords', 'Akkorde', I.chords], ['tuner', 'Stimmen', I.tuner], ['metronome', 'Metronom', I.metro], ['more', 'Mehr', I.more]];
  $('#tabs').innerHTML = '<span class="lens glass" aria-hidden="true"></span>' + t.map(([k, l, i]) => `<a href="#/${k}" data-t="${k}" draggable="false">${i}<span>${l}</span></a>`).join('');
  initLens();
}

// ---------- Tab-Linse (wie OpenBite: federt zum aktiven Tab, lässt sich mit dem Finger ziehen) ----------
let curTab = 'songs', lensSnap = 0, lensX = null, lensV = 0, lensT = 0, lensS = 0, lensRun = false, dragging = false, dragMoved = false, dsx = 0;
const RM = matchMedia('(prefers-reduced-motion: reduce)');
function lensApply() {
  const ln = document.querySelector('.lens'); if (!ln || lensX === null) return;
  lensS = lensS * .85 + Math.abs(lensV) * .15; const g = dragging ? .1 : 0;
  ln.style.transform = `translate3d(${lensX.toFixed(2)}px,0,0) scale(${(1 + Math.min(.32, lensS / 2600) + g).toFixed(3)},${(1 - Math.min(.14, lensS / 5600) + g).toFixed(3)})`;
}
function lensDone() { lensX = lensT; lensV = 0; lensS = 0; lensRun = false; lensApply(); }
function lensAnim() {
  if (RM.matches && !dragging) return lensDone();
  // Sicherheitsnetz: falls Animationsbilder ausbleiben (App im Hintergrund), nach 1 s am Ziel einrasten
  clearTimeout(lensSnap); lensSnap = setTimeout(() => { if (!dragging) lensDone(); }, 1000);
  if (lensRun) return; lensRun = true; let t0 = performance.now();
  const step = t => {
    const dt = Math.min(.05, (t - t0) / 1000); t0 = t; const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n, k = dragging ? 620 : 380, c = dragging ? 50 : 30;
    for (let i = 0; i < n; i++) { lensV += (-k * (lensX - lensT) - c * lensV) * h; lensX += lensV * h; }
    if (dragging || Math.abs(lensX - lensT) > .25 || Math.abs(lensV) > 3) { lensApply(); requestAnimationFrame(step); } else lensDone();
  };
  requestAnimationFrame(step);
}
function placeLens() {
  const tb = $('#tabs'), ln = tb && tb.querySelector('.lens'), on = tb && tb.querySelector('a.on'); if (!ln || !on || !on.offsetWidth) return;
  ln.style.width = on.offsetWidth + 'px'; lensT = on.offsetLeft; if (lensX === null) lensX = lensT; lensApply();
  if (Math.abs(lensX - lensT) > .25 || Math.abs(lensV) > 3 || dragging) lensAnim();
}
function endDrag() {
  if (!dragging) return; dragging = false; const tb = $('#tabs');
  if (dragMoved) {
    const bs = [...tb.querySelectorAll('a')], c = lensX + tb.querySelector('.lens').offsetWidth / 2; let bi = 0, bd = 1e9;
    bs.forEach((x, i) => { const dd = Math.abs(x.offsetLeft + x.offsetWidth / 2 - c); if (dd < bd) { bd = dd; bi = i; } });
    const nt = bs[bi].dataset.t; if (nt !== curTab) nav('#/' + nt); else placeLens(); setTimeout(() => { dragMoved = false; }, 50);
  } else lensAnim();
}
function dStart(x) { dragging = true; dragMoved = false; dsx = x; lensAnim(); }
function dMove(x) {
  if (!dragging) return false; const tb = $('#tabs'), ln = tb.querySelector('.lens'), rc = tb.getBoundingClientRect(), w = ln.offsetWidth;
  if (!dragMoved && Math.abs(x - dsx) > 6) dragMoved = true;
  if (dragMoved) { lensT = Math.max(5, Math.min(rc.width - 5 - w, x - rc.left - w / 2)); lensAnim(); } return dragMoved;
}
let lensReady = false;
function initLens() {
  if (lensReady) return; lensReady = true; const tb = $('#tabs');
  tb.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || e.button > 0) return; dStart(e.clientX); });
  tb.addEventListener('pointermove', e => { if (e.pointerType === 'touch' || !dragging) return; if (dMove(e.clientX)) { try { if (!tb.hasPointerCapture(e.pointerId)) tb.setPointerCapture(e.pointerId); } catch {} } });
  tb.addEventListener('pointerup', e => { if (e.pointerType !== 'touch') endDrag(); });
  tb.addEventListener('pointercancel', e => { if (e.pointerType !== 'touch') endDrag(); });
  tb.addEventListener('dragstart', e => e.preventDefault());
  tb.addEventListener('touchstart', e => { if (e.touches.length === 1) dStart(e.touches[0].clientX); }, { passive: true });
  tb.addEventListener('touchmove', e => { if (dragging && e.touches.length === 1 && dMove(e.touches[0].clientX)) e.preventDefault(); }, { passive: false });
  tb.addEventListener('touchend', e => { if (dragging) { const m = dragMoved; endDrag(); if (m) e.preventDefault(); } }, { passive: false });
  tb.addEventListener('touchcancel', () => endDrag());
  // Nach dem Ziehen keinen zusätzlichen Klick auf den Tab unter dem Finger auslösen
  tb.addEventListener('click', e => { if (dragMoved) e.preventDefault(); }, true);
  let gt = 0; new ResizeObserver(() => { clearTimeout(gt); gt = setTimeout(placeLens, 120); }).observe(document.body);
}

// ---------- Songs: Liste ----------
let listState = { q: '', filter: 'all', sort: 'az' };
const getRecent = () => { try { return JSON.parse(localStorage.getItem('of:recent') || '{}'); } catch { return {}; } };
const markOpened = id => { try { const r = getRecent(); r[id] = Date.now(); const keep = Object.entries(r).sort((a, b) => b[1] - a[1]).slice(0, 40); localStorage.setItem('of:recent', JSON.stringify(Object.fromEntries(keep))); } catch {} };
let songView = null; // Zugriff des ⋯-Menüs auf die Anzeige der offenen Song-Ansicht
// Song löschen (oder Startsong ausblenden), mit Rückgängig: die Dateien bleiben kurz im Speicher
async function removeSong(s) {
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
async function viewSongs() {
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
  $('#srt').onclick = () => sheet(`<div class="row"><h3 class="grow" style="color:var(--ink);font-size:20px">Sortieren</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    <ul class="list card" style="margin-top:8px">${[['az', 'Alphabetisch'], ['new', 'Zuletzt hinzugefügt'], ['recent', 'Zuletzt geöffnet']].map(([k, l]) => `<li><a class="item" data-so="${k}">${l}${listState.sort === k ? '<span style="margin-left:auto;color:var(--acc)">✓</span>' : ''}</a></li>`).join('')}</ul>`, (el, close) => {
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

function sheet(html, onMount) {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog">${html}</div>`;
  const close = () => bg.remove();
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
  document.body.appendChild(bg);
  onMount && onMount($('.sheet', bg), close);
  return close;
}

function importSheet() {
  sheet(`<div class="row"><h3 class="grow" style="color:var(--ink);font-size:20px">Importieren</h3><button class="btn ghost sm" data-close>Schließen</button></div>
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

// ---------- Song: Ansicht ----------
function songKeyRoot(parsed, chords) {
  const k = parsed.meta.key && M.parseChord(parsed.meta.key);
  if (k) return /m(?!aj)/.test(k.qual) ? k.root + 3 : k.root;
  const c = chords[0] && M.parseChord(chords[0]);
  return c ? (/^m(?!aj)/.test(c.qual) ? c.root + 3 : c.root) : 0;
}

async function viewSong(id) {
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
      let gone = false; cleanup = () => { gone = true; URL.revokeObjectURL(url); };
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
  cleanup = () => { cancelAnimationFrame(raf); keepAwake(false); songView = null; };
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
  sheet(`<div class="row"><h3 class="grow" style="color:var(--ink);font-size:20px">${esc(s.title)}</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    ${songView && songView.id === s.id && (s.kind === 'chordpro' || !s.kind) ? `<div class="card" style="margin-top:10px"><ul class="list">
      <li class="set"><div class="l">Schriftgröße</div><div class="row" style="gap:6px"><button class="btn sm" data-sa="f-">A−</button><span class="num" id="m-fs" style="min-width:28px;text-align:center">${songView.st.fs}</span><button class="btn sm" data-sa="f+">A+</button></div></li>
      <li class="set"><div class="l">Instrument</div><div class="seg" id="m-in"><button data-sa="ig" class="${songView.st.inst === 'guitar' ? 'on' : ''}">Gitarre</button><button data-sa="iu" class="${songView.st.inst === 'ukulele' ? 'on' : ''}">Ukulele</button></div></li>
      <li class="set"><div class="l">Akkorde anzeigen</div><button class="sw${songView.st.chords ? ' on' : ''}" id="m-hc" data-sa="hc" role="switch" aria-checked="${songView.st.chords}" aria-label="Akkorde anzeigen"><i></i></button></li></ul></div>` : ''}
    <ul class="list" style="margin-top:8px">
      <li><a class="item" id="m-tr">Backing Track hinzufügen</a></li>
      ${s.builtin ? '' : '<li><a class="item" id="m-sw">Titel und Interpret tauschen</a></li>'}
      ${s.kind === 'chordpro' ? '<li><a class="item" id="m-ex">Als ChordPro-Datei sichern</a></li><li><a class="item" id="m-pr">Drucken</a></li>' : ''}
      ${s.builtin && s.updatedAt ? '<li><a class="item" id="m-rs">Auf Original zurücksetzen</a></li>' : ''}
      <li><a class="item" id="m-del" style="color:var(--bad)">${s.builtin ? 'Startsong ausblenden' : 'Song löschen'}</a></li>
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

// ---------- Backing-Track-Player mit Looper ----------
let audioEl = null, playerUrl = null, playerStop = null;
function hidePlayer() {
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
let playerKey = null, playerSongId = null, playerPause = null, playerPending = null;
function pausePlayer() { if (playerPause) playerPause(); }
async function showPlayer(s) {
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
    try { await nnDownload(id, p => { nnBusy.p = p; updateNn(); }, ctl.signal); nnHave[id] = true; settings.set({ nnModel: id }); S = settings.get(); nnBusy = null; renderDeck(); toast('Neuronales Netz geladen'); }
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
    if (q('#hx')) q('#hx').onclick = () => { settings.set({ deckHint: true }); S = settings.get(); renderDeck(); };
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
      q('#gq').onclick = () => { settings.set({ quant: !quantOn() }); S = settings.get(); renderDeck(); };
      const selId = () => settings.get().nnModel || 'final0';
      deck.querySelectorAll('[data-nm]').forEach(x => x.onclick = () => { settings.set({ nnModel: x.dataset.nm }); S = settings.get(); renderDeck(); });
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

// ---------- Editor ----------
async function viewEdit(id) {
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

// ---------- Akkorde ----------
const COMMON = [['major', 'Dur'], ['minor', 'Moll'], ['7', '7'], ['maj7', 'maj7'], ['m7', 'm7'], ['sus2', 'sus2'], ['sus4', 'sus4'], ['add9', 'add9'], ['6', '6'], ['m6', 'm6'], ['9', '9'], ['dim', 'dim'], ['dim7', 'dim7'], ['aug', 'aug'], ['7sus4', '7sus4'], ['m7b5', 'm7b5']];
let chordState = null;
async function viewChords() {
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

async function viewTuner() {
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
  cleanup = () => { clearTimeout(refT); if (tuner) tuner.stop(); cancelAnimationFrame(sAnim); keepAwake(false); };
}

// ---------- Metronom ----------
// ---------- Metronom ----------
let metro = null;
const MDEF = { bpm: 90, num: 4, den: 4, groups: null, acc: {}, sub: 1, swing: false, sound: 'click', volume: .8, countIn: 0, trainer: { on: false, step: 2, every: 4, target: 140 }, mute: { on: false, play: 2, mute: 1 } };
const SIGS = [[2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [2, 2], [3, 2], [4, 2], [3, 8], [5, 8], [6, 8], [7, 8], [9, 8], [11, 8], [12, 8], [6, 16], [9, 16]];
const ACC_NAMES = ['stumm', 'schwach', 'mittel', 'stark'];
async function viewMetronome() {
  setTop(`<h1>Metronom</h1>`);
  metro = metro || new Metronome();
  const mm = S.metro || {};
  const ms = { ...MDEF, bpm: S.bpm, num: S.beats || 4, sub: S.sub || 1, ...mm, acc: { ...(mm.acc || {}) }, trainer: { ...MDEF.trainer, ...(mm.trainer || {}) }, mute: { ...MDEF.mute, ...(mm.mute || {}) } };
  const info = () => meterInfo(ms.num, ms.den);
  const groups = () => { const g = ms.groups; return g && g.reduce((x, y) => x + y, 0) === ms.num ? g : info().groups; };
  const key = () => `${ms.num}/${ms.den}:${groups().join('+')}`;
  const accents = () => { const a = ms.acc[key()]; return a && a.length === ms.num ? a : defaultAccents(ms.num, ms.den, groups()); };
  const persist = () => save({ metro: ms, bpm: ms.bpm, beats: ms.num, sub: ms.sub });
  const apply = () => {
    Object.assign(metro, { num: ms.num, den: ms.den, groups: groups(), accents: accents(), sub: ms.swing ? 2 : ms.sub, swing: ms.swing, sound: ms.sound, volume: ms.volume, countIn: ms.countIn, trainer: { ...ms.trainer }, mute: { ...ms.mute } });
    if (!metro.running) metro.bpm = ms.bpm; if (metro.out) metro.out.gain.value = ms.volume;
  };
  const unit = () => beatUnit(ms.num, ms.den);
  const stepper = (id, v, min, max) => `<span class="stp"><button data-st="${id}-" aria-label="weniger">−</button><b class="num">${v}</b><button data-st="${id}+" aria-label="mehr">+</button></span>`;
  const subLabels = [[1, 'Aus'], [2, '1/8'], [3, 'Triole'], [4, '1/16'], ['sw', 'Swing']];
  const render = () => {
    const sy = scrollY, inf = info(), g = groups(), acc = accents();
    let pi = 0;
    const pulses = g.map((n, gi) => `<span class="mg">${Array.from({ length: n }, () => { const i = pi++, l = acc[i]; return `<button class="mp l${l}" data-p="${i}" aria-label="Schlag ${i + 1}, ${ACC_NAMES[l]}"><i></i><i></i><i></i></button>`; }).join('')}</span>`).join('');
    const again = !!main.querySelector('.metro');
    main.innerHTML = `<div class="metro${again ? ' again' : ''}">
      <button class="bpm num" id="bpm" aria-label="BPM eingeben">${ms.bpm}</button>
      <div class="mu" id="mu"></div><div class="mn" id="bn"></div>
      <div class="mpulses" id="bt">${pulses}</div>
      ${inf.options ? `<div class="chips mgr" id="gr">${inf.options.map(o => `<button class="chip${o.join('+') === g.join('+') ? ' on' : ''}" data-g="${o.join('+')}">${o.join(' + ')}</button>`).join('')}</div>` : ''}
      <div class="mslide"><button class="btn" data-d="-5">−5</button><button class="btn" data-d="-1">−1</button>
        <input type="range" id="sl" min="20" max="300" value="${ms.bpm}" aria-label="Tempo"><button class="btn" data-d="1">+1</button><button class="btn" data-d="5">+5</button></div>
      <div class="mact"><button class="btn big" id="tap">Tippen</button><button class="btn pri big" id="ss">${metro.running ? 'Stopp' : 'Start'}</button></div>
      <div class="mst" id="mst" aria-live="polite"></div>
      <div class="card mset"><ul class="list">
        <li class="set"><div class="l">Taktart</div><button class="mts" id="ts" aria-label="Taktart ändern"><span class="num">${ms.num}</span><i></i><span class="num">${ms.den}</span></button></li>
        <li class="set stk"><div class="l">Unterteilung</div><div class="seg" id="sb">${subLabels.map(([v, l]) => `<button data-v="${v}" class="${(v === 'sw' ? ms.swing : !ms.swing && v === ms.sub) ? 'on' : ''}">${l}</button>`).join('')}</div></li>
        <li class="set"><div class="l">Klang</div><select class="inp" id="so">${Object.entries(SOUNDS).map(([k, l]) => `<option value="${k}"${k === ms.sound ? ' selected' : ''}>${l}</option>`).join('')}</select></li>
        <li class="set"><div class="l">Lautstärke</div><input type="range" id="vo" min="0" max="1" step="0.01" value="${ms.volume}" aria-label="Lautstärke"></li>
        <li class="set stk"><div class="l">Vorzähler</div><div class="seg" id="ci">${[[0, 'Aus'], [1, '1 Takt'], [2, '2 Takte']].map(([v, l]) => `<button data-v="${v}" class="${ms.countIn === v ? 'on' : ''}">${l}</button>`).join('')}</div></li>
        <li class="set"><div class="l">Tempo-Trainer<small>Erhöht das Tempo Schritt für Schritt</small></div><button class="sw${ms.trainer.on ? ' on' : ''}" id="trs" role="switch" aria-checked="${ms.trainer.on}" aria-label="Tempo-Trainer"><i></i></button></li>
        ${ms.trainer.on ? `<li class="set mdet"><div class="l">Schritt (BPM)</div>${stepper('trs', (ms.trainer.step > 0 ? '+' : '') + ms.trainer.step)}</li><li class="set mdet"><div class="l">Alle … Takte</div>${stepper('tre', ms.trainer.every)}</li><li class="set mdet"><div class="l">Bis Tempo (BPM)</div>${stepper('trt', ms.trainer.target)}</li>` : ''}
        <li class="set"><div class="l">Stumme Takte<small>Zum Üben des inneren Tempos</small></div><button class="sw${ms.mute.on ? ' on' : ''}" id="mus" role="switch" aria-checked="${ms.mute.on}" aria-label="Stumme Takte"><i></i></button></li>
        ${ms.mute.on ? `<li class="set mdet"><div class="l">Takte spielen</div>${stepper('mup', ms.mute.play)}</li><li class="set mdet"><div class="l">Takte stumm</div>${stepper('mum', ms.mute.mute)}</li>` : ''}
      </ul></div></div>`;
    window.scrollTo(0, sy); header();
  };
  const header = () => {
    const u = unit(), q = ms.bpm * u.q, tm = tempoMarking(q);
    $('#mu').innerHTML = `<b>${u.sym}</b> = ${ms.bpm} <span class="mut">· ${u.word}</span>`;
    $('#bn').innerHTML = `${tm.name} <small>${tm.hi > 900 ? tm.lo + '+' : tm.lo + ' bis ' + tm.hi} ♩</small>`;
    $('#bpm').textContent = ms.bpm; $('#sl').value = ms.bpm;
  };
  const setBpm = v => { v = Math.max(20, Math.min(300, Math.round(v))); ms.bpm = v; metro.bpm = v; persist(); header(); };
  render(); apply();
  // Anzeige und Takt-Zähler
  const setStatus = (txt) => { const e = $('#mst'); if (e) e.textContent = txt; };
  metro.onBeat = (p, inf) => {
    const sp = $$('#bt .mp'), b = sp[p]; if (b) { b.classList.add('lit'); setTimeout(() => b.classList.remove('lit'), 120); }
    const bt = $('#bt'); if (bt) bt.classList.toggle('silent', !!inf.muted); // stummer Takt: Anzeige gedimmt, der Takt läuft sichtbar weiter
    setStatus(inf.counting ? `Vorzähler · Schlag ${p + 1}` : `Takt ${inf.bar + 1} · Schlag ${p + 1}${inf.muted ? ' · stumm' : ''}`);
  };
  metro.onBpm = nb => { $('#bpm') && ($('#bpm').textContent = nb); const u = unit(), tm = tempoMarking(nb * u.q); $('#mu') && ($('#mu').innerHTML = `<b>${u.sym}</b> = ${nb} <span class="mut">· ${u.word}</span>`); $('#bn') && ($('#bn').innerHTML = `${tm.name} <small>${tm.hi > 900 ? tm.lo + '+' : tm.lo + ' bis ' + tm.hi} ♩</small>`); $('#sl') && ($('#sl').value = nb); };
  const sheetSig = () => sheet(`<div class="row"><h3 class="grow" style="color:var(--ink);font-size:20px">Taktart</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    <div class="sigs">${SIGS.map(([n, d]) => `<button class="sig${n === ms.num && d === ms.den ? ' on' : ''}" data-sg="${n}/${d}"><span class="num">${n}</span><i></i><span class="num">${d}</span></button>`).join('')}</div>
    <div class="card" style="margin-top:12px"><ul class="list"><li class="set"><div class="l">Eigene Taktart</div><div class="row" style="gap:8px;flex-wrap:nowrap">${stepper('sn', ms.num)}<b>/</b><div class="seg" id="sd">${[2, 4, 8, 16].map(d => `<button data-d="${d}" class="${ms.den === d ? 'on' : ''}">${d}</button>`).join('')}</div></div></li></ul></div>
    <p class="help" style="margin-top:10px">Bei 6/8, 9/8 und 12/8 zählt das Metronom punktierte Schläge (je drei Achtel), bei 5/8, 7/8 und 11/8 in Gruppen wie 2 + 2 + 3.</p>`, (el, close) => {
    const setSig = (n, d) => { ms.num = n; ms.den = d; ms.groups = null; persist(); close(); render(); apply(); };
    $$('[data-sg]', el).forEach(b => b.onclick = () => { const [n, d] = b.dataset.sg.split('/').map(Number); setSig(n, d); });
    $$('[data-st]', el).forEach(b => b.onclick = () => { const dlt = b.dataset.st.endsWith('+') ? 1 : -1; setSig(Math.max(1, Math.min(24, ms.num + dlt)), ms.den); });
    $$('#sd button', el).forEach(b => b.onclick = () => setSig(ms.num, +b.dataset.d));
  });
  // Halten zum Wiederholen für die Tempo-Tasten
  let hold = null, held = false;
  const startHold = d => { held = false; hold = setTimeout(function rep() { held = true; setBpm(ms.bpm + d); hold = setTimeout(rep, 80); }, 420); };
  const stopHold = () => { clearTimeout(hold); hold = null; };
  main.onpointerdown = e => { const d = e.target.closest('[data-d]'); if (d) startHold(+d.dataset.d); };
  main.onpointerup = main.onpointercancel = main.onpointerleave = stopHold;
  main.onclick = e => {
    const d = e.target.closest('[data-d]'); if (d) { if (!held) setBpm(ms.bpm + +d.dataset.d); held = false; return; }
    const p = e.target.closest('.mp'); if (p) { const i = +p.dataset.p, a = [...accents()]; a[i] = (a[i] + 1) % 4; ms.acc[key()] = a; persist(); apply(); p.className = `mp l${a[i]}`; p.setAttribute('aria-label', `Schlag ${i + 1}, ${ACC_NAMES[a[i]]}`); return; }
    const gg = e.target.closest('[data-g]'); if (gg) { ms.groups = gg.dataset.g.split('+').map(Number); persist(); render(); apply(); return; }
    const sb = e.target.closest('#sb [data-v]'); if (sb) { const v = sb.dataset.v; if (v === 'sw') { ms.swing = true; } else { ms.swing = false; ms.sub = +v; } persist(); apply(); $$('#sb button').forEach(x => x.classList.toggle('on', x.dataset.v === 'sw' ? ms.swing : !ms.swing && +x.dataset.v === ms.sub)); return; }
    const ci = e.target.closest('#ci [data-v]'); if (ci) { ms.countIn = +ci.dataset.v; persist(); apply(); $$('#ci button').forEach(x => x.classList.toggle('on', +x.dataset.v === ms.countIn)); return; }
    if (e.target.closest('#ss')) return toggleRun();
    if (e.target.closest('#tap')) return tap();
    if (e.target.closest('#ts')) return sheetSig();
    if (e.target.closest('#trs')) { ms.trainer.on = !ms.trainer.on; if (ms.trainer.on && ms.trainer.target <= ms.bpm) ms.trainer.target = Math.min(300, ms.bpm + 30); persist(); apply(); render(); return; }
    if (e.target.closest('#mus')) { ms.mute.on = !ms.mute.on; persist(); apply(); render(); return; }
    const st = e.target.closest('[data-st]');
    if (st) { const [id, sg] = [st.dataset.st.slice(0, -1), st.dataset.st.endsWith('+') ? 1 : -1];
      if (id === 'trs') ms.trainer.step = Math.max(-20, Math.min(20, ms.trainer.step + sg)) || sg; if (id === 'tre') ms.trainer.every = Math.max(1, Math.min(32, ms.trainer.every + sg));
      if (id === 'trt') ms.trainer.target = Math.max(20, Math.min(300, ms.trainer.target + sg * 5));
      if (id === 'mup') ms.mute.play = Math.max(1, Math.min(16, ms.mute.play + sg)); if (id === 'mum') ms.mute.mute = Math.max(1, Math.min(16, ms.mute.mute + sg));
      persist(); apply(); render(); return; }
    if (e.target.closest('#bpm')) {
      const b = $('#bpm'), inp = document.createElement('input'); inp.type = 'number'; inp.inputMode = 'numeric'; inp.className = 'bpm num bpmin'; inp.value = ms.bpm; inp.min = 20; inp.max = 300; b.replaceWith(inp); inp.focus(); inp.select();
      const done = ok => { if (ok && inp.value) setBpm(+inp.value); render(); }; inp.onblur = () => done(true); inp.onkeydown = ev => { if (ev.key === 'Enter') { inp.onblur = null; done(true); } if (ev.key === 'Escape') { inp.onblur = null; done(false); } };
    }
  };
  main.oninput = e => { if (e.target.id === 'sl') setBpm(+e.target.value); if (e.target.id === 'vo') { ms.volume = +e.target.value; metro.volume = ms.volume; if (metro.out) metro.out.gain.value = ms.volume; persist(); } };
  main.onchange = e => { if (e.target.id === 'so') { ms.sound = e.target.value; persist(); apply(); ac(); metro.ensureOut(); metro.click(ac().currentTime + .02, 3); } };
  const toggleRun = () => {
    if (metro.running) { metro.stop(); metro.bpm = ms.bpm; keepAwake(false); setStatus(''); header(); } else { ac(); apply(); metro.bpm = ms.bpm; metro.start(); keepAwake(true); }
    $('#ss').textContent = metro.running ? 'Stopp' : 'Start';
  };
  let taps = [];
  const tap = () => {
    const t = performance.now(); taps = taps.filter(x => t - x < 2500); taps.push(t); taps = taps.slice(-6);
    if (taps.length >= 2) { const iv = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); setBpm(60000 / iv); }
  };
  cleanup = () => { stopHold(); metro.onBeat = null; metro.onBar = null; metro.onBpm = null; }; // läuft im Hintergrund weiter, bis Stopp gedrückt wird
}

// ---------- Mehr ----------
async function viewMore() {
  setTop(`<h1>Mehr</h1>`);
  const nnHaveMore = { final0: await nnHas('final0'), small0: await nnHas('small0') };
  const u = await usage();
  const own = (await songDb.all()).filter(s => !s.deleted);
  const hidden = (await songDb.all()).filter(s => s.deleted).length;
  const fl = { length: await fileDb.count() }; // nur zählen: die Dateien selbst (viele MB) werden hier nicht geladen
  const mb = b => (b / 1048576).toFixed(1).replace('.', ',') + ' MB';
  main.innerHTML = `
    <div class="h2">Darstellung</div>
    <div class="card"><ul class="list">
      <li class="set"><div class="l">Aussehen</div><div class="seg" id="th">${[['system', 'System'], ['light', 'Hell'], ['dark', 'Dunkel']].map(([k, l]) => `<button data-v="${k}" class="${S.theme === k ? 'on' : ''}">${l}</button>`).join('')}</div></li>
      <li class="set"><div class="l">Akzentfarbe</div><div class="accents" id="acc">${ACCENTS.map(([k, c, l]) => `<button data-v="${k}" style="--sw:${c}" class="${(S.accent || 'indigo') === k ? 'on' : ''}" aria-label="${l}" title="${l}"></button>`).join('')}</div></li>
      <li class="set"><div class="l">Instrument</div><div class="seg" id="si">${[['guitar', 'Gitarre'], ['ukulele', 'Ukulele']].map(([k, l]) => `<button data-v="${k}" class="${S.instrument === k ? 'on' : ''}">${l}</button>`).join('')}</div></li>
      <li class="set"><div class="l">Akkordnamen<small>Deutsch: H und B, international: B und Bb</small></div><div class="seg" id="ge"><button data-v="1" class="${S.german ? 'on' : ''}">H</button><button data-v="0" class="${S.german ? '' : 'on'}">B</button></div></li>
      <li class="set"><div class="l">Linkshänder<small>Griffbilder spiegeln</small></div><div class="seg" id="lf"><button data-v="0" class="${S.lefty ? '' : 'on'}">Aus</button><button data-v="1" class="${S.lefty ? 'on' : ''}">An</button></div></li>
      <li class="set"><div class="l">Kammerton A</div><div class="row"><button class="btn sm" data-a4="-1">−</button><span class="num" id="a4">${S.a4} Hz</span><button class="btn sm" data-a4="1">+</button></div></li>
    </ul></div>

    <div class="h2">Takt-Erkennung mit neuronalem Netz</div>
    <div class="card"><ul class="list">${Object.entries(MODELS).map(([k, v]) => `<li class="set"><div class="l">Neuronales Netz: ${v.label}<small id="nns-${k}">Beat This! · ${mb(v.bytes)} · ${v.note}. ${nnHaveMore[k] ? 'Geladen.' : 'Nicht geladen.'}</small></div><button class="btn sm" data-nn="${k}">${nnHaveMore[k] ? 'Löschen' : 'Laden'}</button></li>`).join('')}
      <li class="set stk"><div class="l">Neuronales Netz automatisch nutzen<small>Nimmt das geladene neuronale Netz, wenn ein Track noch kein Grid hat. Sonst die klassische Erkennung.</small></div><div class="seg" id="nnauto"><button data-v="" class="${S.nnModel ? '' : 'on'}">Aus</button>${Object.entries(MODELS).filter(([k]) => nnHaveMore[k]).map(([k, v]) => `<button data-v="${k}" class="${S.nnModel === k ? 'on' : ''}">${v.label}</button>`).join('')}</div></li></ul>
      <p class="help" id="nnp" style="padding:0 16px 4px"></p>
      <p class="help" style="padding:0 16px 12px">Optionaler Download einer Modelldatei von huggingface.co (MIT-Lizenz, Foscarin, Schlüter, Widmer 2024). Die Erkennung läuft danach auf dem Gerät, es werden keine Daten von dir gesendet. Gespeichert wird die Datei im Speicher der App.</p></div>
    <div class="h2">Sammlung</div>
    <div class="card"><ul class="list">
      <li class="set"><div class="l">Eigene Songs<small>${own.length} ${own.length === 1 ? 'Song' : 'Songs'}, ${fl.length} ${fl.length === 1 ? 'Datei' : 'Dateien'}${u ? `, belegt ${mb(u.usage || 0)}` : ''}</small></div><button class="btn sm" id="imp">Importieren</button></li>
      ${hidden ? `<li class="set"><div class="l">Ausgeblendete Startsongs<small>${hidden} ausgeblendet</small></div><button class="btn sm" id="unh">Wieder zeigen</button></li>` : ''}
    </ul></div>

    <div class="h2">Sicherung</div>
    <div class="card"><ul class="list">
      <li class="set"><div class="l">Sichern ohne Dateien<small>Songs, Texte und Einstellungen. Klein.</small></div><button class="btn sm" id="ex1">Sichern</button></li>
      <li class="set"><div class="l">Sichern mit Dateien<small>Auch PDFs, Bilder und Backing Tracks. Kann groß werden.</small></div><button class="btn sm" id="ex2">Sichern</button></li>
      <li class="set"><div class="l">Sicherung einspielen</div><button class="btn sm" id="im">Einspielen</button></li>
    </ul></div>
    <p class="help" style="margin:8px 2px 0">Alles liegt nur auf diesem Gerät im Speicher der App. Wer die App vom Home-Bildschirm löscht oder das Handy wechselt, braucht eine Sicherung.</p>

    <div class="h2">Quellen und Lizenzen</div>
    <div class="card" style="padding:14px">
      <p class="help" style="margin:0 0 6px">Teil von OpenSuite. Keine Werbung, kein Abo, kein Konto, kein Server.</p>
      <p class="help" style="margin:0">Akkorddaten: <a href="https://github.com/tombatossals/chords-db" target="_blank" rel="noopener">chords-db</a> von David Rubert, MIT-Lizenz. Startsongs: gemeinfreie Lieder, Akkorde und Tabs für OpenFret geschrieben.</p>
    </div>
    <div class="h2">Zurücksetzen</div>
    <div class="card"><ul class="list"><li class="set"><div class="l">Alle eigenen Songs und Dateien löschen</div><button class="btn sm danger" id="wipe">Löschen</button></li></ul></div>
    <div class="h2">Lizenzen und Quellen</div>
    <div class="card"><ul class="list lic">
      <li><b>OpenFret</b><span>Code unter der PolyForm Noncommercial License 1.0.0, öffentlich auf <a href="https://github.com/calvinsteinbach/openfret" target="_blank" rel="noopener">GitHub</a>.</span></li>
      <li><b>Gitarrentöne</b><span>Aufnahmen einer Akustikgitarre der University of Iowa Electronic Music Studios (Musical Instrument Samples), frei nutzbar, bereitgestellt über tonejs-instruments.</span></li>
      <li><b>Akkordgriffe</b><span>chords-db von David Rubert, MIT-Lizenz.</span></li>
      <li><b>Neuronales Netz</b><span>Beat This! von Foscarin, Schlüter und Widmer (JKU Linz, 2024), MIT-Lizenz. ONNX-Export von OpenMIRLab, ausgeführt mit ONNX Runtime Web (MIT).</span></li>
      <li><b>PDF-Anzeige</b><span>pdf.js von Mozilla, Apache-Lizenz 2.0.</span></li>
      <li><b>Startsongs</b><span>Gemeinfreie Texte und Melodien, Akkorde und Tabs für OpenFret geschrieben.</span></li>
    </ul></div>
    <footer class="about"><svg class="alogo" viewBox="52 52 408 408" aria-hidden="true"><defs><clipPath id="ofHole"><circle cx="256" cy="256" r="125"/></clipPath></defs><circle class="dk" cx="256" cy="256" r="196" fill="none" stroke-width="10"/><circle class="dk" cx="256" cy="256" r="140" fill="none" stroke-width="30"/><rect class="gz" x="193.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="217.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="241.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="265.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="289.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="313.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/></svg><div><b>OpenFret</b><span>frets. not subscriptions</span><small><span id="appVer">Version ${APP_VERSION}</span> · von Calvin Steinbach</small></div></footer>`;
  const segSet = (sel, fn) => { $(sel).onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; $$(sel + ' button').forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset.v); }; };
  segSet('#th', v => { save({ theme: v }); applyTheme(); });
  segSet('#si', v => save({ instrument: v }));
  segSet('#acc', v => { save({ accent: v }); applyTheme(); });
  segSet('#ge', v => save({ german: v === '1' }));
  segSet('#lf', v => save({ lefty: v === '1' }));
  main.onclick = e => { const b = e.target.closest('[data-a4]'); if (!b) return; save({ a4: Math.max(415, Math.min(466, S.a4 + +b.dataset.a4)) }); $('#a4').textContent = S.a4 + ' Hz'; };
  $('#imp').onclick = () => importSheet();
  nnPersisted().then(pp => { const e = $('#nnp'); if (e) e.innerHTML = pp ? 'Speicher: <b>dauerhaft</b>, heruntergeladene neuronale Netze bleiben erhalten.' : 'Speicher: nicht garantiert. iOS kann Daten von Webseiten nach längerer Nichtbenutzung löschen. Füge OpenFret zum Home-Bildschirm hinzu, dann bleibt alles erhalten.'; });
  $$('[data-nn]').forEach(btn => btn.onclick = async () => {
    const id = btn.dataset.nn, st = $('#nns-' + id);
    if (nnHaveMore[id]) { if (!confirm(`Beat This! ${MODELS[id].label} vom Gerät löschen?`)) return; await nnRemove(id); if (S.nnModel === id) save({ nnModel: '' }); return route(); }
    btn.disabled = true;
    try { await nnDownload(id, p => { st.textContent = `Lade … ${Math.round(p * 100)} %`; }); save({ nnModel: S.nnModel || id }); toast('Neuronales Netz geladen'); route(); }
    catch (e) { btn.disabled = false; st.textContent = 'Download fehlgeschlagen: ' + e.message; }
  });
  if ($('#nnauto')) $('#nnauto').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; save({ nnModel: b.dataset.v }); $$('#nnauto button').forEach(x => x.classList.toggle('on', x === b)); };
  if ($('#unh')) $('#unh').onclick = async () => { for (const s of await songDb.all()) if (s.deleted) await songDb.del(s.id); route(); };
  const stamp = () => new Date().toISOString().slice(0, 10);
  $('#ex1').onclick = async () => { download(await exportBackup(false), `OpenFret-Sicherung-${stamp()}.json`); save({ lastBackup: Date.now() }); };
  $('#ex2').onclick = async () => { toast('Sicherung wird erstellt …'); download(await exportBackup(true), `OpenFret-Sicherung-mit-Dateien-${stamp()}.json`); save({ lastBackup: Date.now() }); };
  $('#im').onclick = async () => {
    const [f] = await pick({ accept: '.json,application/json' }); if (!f) return;
    try { const r = await importBackup(f); S = settings.get(); applyTheme(); toast(`${r.songs} Songs und ${r.files} Dateien eingespielt.`); route(); }
    catch (e) { toast('Einspielen fehlgeschlagen: ' + e.message, 4000); }
  };
  $('#wipe').onclick = async () => { if (!confirm('Wirklich alle eigenen Songs, Dateien und Änderungen löschen? Das geht nicht rückgängig.')) return; await songDb.clear(); await fileDb.clear(); toast('Gelöscht.'); route(); };
}

// ---------- Start ----------
applyTheme();
renderTabs();
window.addEventListener('hashchange', route);
// Startscreen ausblenden, sobald die erste Ansicht steht (mindestens, bis die Saiten angezupft wurden)
function hideSplash() {
  const sp = document.getElementById('splash'); if (!sp || sp.dataset.out) return; sp.dataset.out = 1;
  const wait = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.max(0, 3200 - performance.now());
  setTimeout(() => { sp.classList.add('out'); setTimeout(() => sp.remove(), 520); }, wait);
}
setTimeout(hideSplash, 6000);
route().finally(hideSplash);
setTimeout(() => warm(), 400); // Gitarrenaufnahmen gleich nach dem Start im Hintergrund laden, damit der erste Anschlag sofort kommt
// Neue Version: nicht mehr mitten im Start neu laden, sondern anbieten
window.addEventListener('of-audio-blocked', () => toast('Der Ton ist gerade gesperrt. Bitte noch einmal tippen, oder Klingelschalter und Lautstärke prüfen.', 4000));
window.addEventListener('of-update', () => toast('Neue Version bereit', 12000, { label: 'Neu laden', fn: () => location.reload() }));
