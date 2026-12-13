// Gemeinsame Bausteine: Kurzschreibweisen, Symbole, Hinweise, Einstellungen, Dateiauswahl, Dialogblatt
import { I } from './icons.js?v=81';
import { clamp, esc, fmtTime } from './util.js?v=81';
import { settings } from './store.js?v=81';

export { clamp, esc, fmtTime };

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const main = $('#main'), top = $('#top');
export let S = settings.get();
// ---------- Symbole ----------
export { I };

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
