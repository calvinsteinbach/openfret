// Gemeinsame Bausteine: Kurzschreibweisen, Symbole, Hinweise, Einstellungen, Dateiauswahl, Dialogblatt
import { settings } from './store.js?v=72';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const main = $('#main'), top = $('#top');
export let S = settings.get();
// ---------- Symbole ----------
export const I = {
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
export function toast(msg, ms = 2600, act = null) {
  $$('.toast').forEach(x => x.remove());
  const t = document.createElement('div'); t.className = 'toast'; const sp = document.createElement('span'); sp.textContent = msg; t.appendChild(sp);
  if (act) { const b = document.createElement('button'); b.className = 'tact'; b.textContent = act.label || 'Rückgängig'; b.onclick = () => { t.remove(); act.fn(); }; t.appendChild(b); t.classList.add('has-act'); }
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}
export function setTop(html, compact = false) { top.innerHTML = html; top.parentElement.classList.toggle('compact', compact); }
export function applyTheme() {
  const d = document.documentElement.dataset;
  if (S.theme === 'system') delete d.theme; else d.theme = S.theme;
  if (!S.accent || S.accent === 'indigo') delete d.accent; else d.accent = S.accent;
}
export const ACCENTS = [['indigo', '#5c5ad8', 'Indigo'], ['violett', '#a74acf', 'Violett'], ['pink', '#d5346f', 'Rose'], ['salbei', '#2a845a', 'Salbei'], ['ozean', '#1b73de', 'Ozean'], ['bernstein', '#b65d0f', 'Bernstein']];
export function save(patch) { S = settings.set(patch); }
export function reloadSettings() { S = settings.get(); }
export const INST = { guitar: 'Gitarre', ukulele: 'Ukulele' };
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const fmtTime = s => !isFinite(s) ? '0:00' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
export const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const own = async (f, type) => new Blob([await f.arrayBuffer()], { type: type || f.type || '' });
export function pick({ accept = '', multiple = false, dir = false } = {}) {
  return new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; if (!isIOS) i.accept = accept; i.multiple = multiple;
    if (dir) { i.webkitdirectory = true; i.setAttribute('webkitdirectory', ''); }
    i.style.cssText = 'position:fixed;left:-9999px;opacity:0'; document.body.appendChild(i);
    i.onchange = () => { res([...i.files]); setTimeout(() => i.remove(), 1000); }; i.oncancel = () => { res([]); i.remove(); }; i.click();
  });
}
let wakeLock = null;
export async function keepAwake(on) {
  try {
    if (on && !wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => (wakeLock = null)); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* nicht unterstützt */ }
}
export const hue = id => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 5; }; // stabile Farbe je Song
export function nav(h) { location.hash = h; }
// Anschluss an den Router (app.js): Ansichten melden, was beim Verlassen aufzuräumen ist, und können sich neu zeichnen lassen
let cleanup = null, routeFn = null;
export const onLeave = fn => { cleanup = fn; };
export function leave() { if (cleanup) { try { cleanup(); } catch {} cleanup = null; } }
export const setRoute = fn => { routeFn = fn; };
export const route = () => routeFn();
export function sheet(html, onMount) {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog">${html}</div>`;
  const close = () => bg.remove();
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
  document.body.appendChild(bg);
  onMount && onMount($('.sheet', bg), close);
  return close;
}
