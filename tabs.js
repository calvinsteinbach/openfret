// Tab-Leiste mit Linse (wie OpenBite: federt zum aktiven Tab, lässt sich mit dem Finger ziehen)
import { $, I, nav } from './ui.js?v=76';

export function renderTabs() {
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
export function placeLens() {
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

export function setTab(tab) { curTab = tab; placeLens(); }
