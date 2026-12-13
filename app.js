// OpenFret: Songbuch, Tabs, Akkorde, Stimmgerät und Metronom. Alles bleibt auf dem Gerät. Hier: Router und Start.
import { warm } from './audio.js?v=72';
import { viewChords } from './chords-view.js?v=72';
import { viewEdit } from './edit-view.js?v=72';
import { viewMetronome } from './metronome-view.js?v=72';
import { viewMore } from './more-view.js?v=72';
import { pausePlayer } from './player.js?v=72';
import { viewSong } from './song-view.js?v=72';
import { viewSongs } from './songs-view.js?v=72';
import { renderTabs, setTab } from './tabs.js?v=72';
import { viewTuner } from './tuner-view.js?v=72';
import { $, $$, applyTheme, esc, leave, main, setRoute, toast } from './ui.js?v=72';

const routes = {
  songs: viewSongs, song: viewSong, edit: viewEdit, chords: viewChords, tuner: viewTuner, metronome: viewMetronome, more: viewMore,
};
async function route() {
  leave();
  const [name, ...args] = (location.hash.replace(/^#\/?/, '') || 'songs').split('/').map(decodeURIComponent);
  const fn = routes[name] || viewSongs;
  const tab = { song: 'songs', edit: 'songs' }[name] || (routes[name] ? name : 'songs');
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.t === tab));
  setTab(tab);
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
// ---------- Start ----------
applyTheme();
renderTabs();
setRoute(route);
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
