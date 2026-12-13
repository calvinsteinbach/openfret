/** Tab-Leiste mit Linse (wie OpenBite: federt zum aktiven Tab, lässt sich mit dem Finger ziehen). */
import { $, I, nav } from "./dom";

export interface TabSpec {
  key: string;
  label: string;
  icon: string;
}
export const TABS: readonly TabSpec[] = [
  { key: "songs", label: "Songs", icon: I.songs },
  { key: "chords", label: "Akkorde", icon: I.chords },
  { key: "tuner", label: "Stimmen", icon: I.tuner },
  { key: "metronome", label: "Metronom", icon: I.metro },
  { key: "more", label: "Mehr", icon: I.more },
];

/** HTML der Leiste: zuerst die Linse, dann ein Link je Tab. */
export const tabsHtml = (tabs: readonly TabSpec[] = TABS): string =>
  '<span class="lens glass" aria-hidden="true"></span>' +
  tabs
    .map(
      (t) =>
        `<a href="#/${t.key}" data-t="${t.key}" draggable="false">${t.icon}<span>${t.label}</span></a>`,
    )
    .join("");

export function renderTabs(): void {
  $("#tabs").innerHTML = tabsHtml();
  initLens();
}

// ---------- Tab-Linse: federt zum aktiven Tab, lässt sich mit dem Finger ziehen ----------
let curTab = "songs";
let lensSnap: ReturnType<typeof setTimeout> | undefined;
let lensX: number | null = null;
let lensV = 0;
let lensT = 0;
let lensS = 0;
let lensRun = false;
let dragging = false;
let dragMoved = false;
let dsx = 0;
const reducedMotion = (): boolean =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

function lensApply(): void {
  const ln = document.querySelector<HTMLElement>(".lens");
  if (!ln || lensX === null) return;
  lensS = lensS * 0.85 + Math.abs(lensV) * 0.15;
  const g = dragging ? 0.1 : 0;
  ln.style.transform = `translate3d(${lensX.toFixed(2)}px,0,0) scale(${(1 + Math.min(0.32, lensS / 2600) + g).toFixed(3)},${(1 - Math.min(0.14, lensS / 5600) + g).toFixed(3)})`;
}
function lensDone(): void {
  lensX = lensT;
  lensV = 0;
  lensS = 0;
  lensRun = false;
  lensApply();
}
function lensAnim(): void {
  if (reducedMotion() && !dragging) return lensDone();
  // Sicherheitsnetz: falls Animationsbilder ausbleiben (App im Hintergrund), nach 1 s am Ziel einrasten
  clearTimeout(lensSnap);
  lensSnap = setTimeout(() => {
    if (!dragging) lensDone();
  }, 1000);
  if (lensRun) return;
  lensRun = true;
  let t0 = performance.now();
  const step = (t: number): void => {
    const dt = Math.min(0.05, (t - t0) / 1000);
    t0 = t;
    const n = Math.max(1, Math.ceil(dt * 240));
    const h = dt / n;
    const k = dragging ? 620 : 380;
    const c = dragging ? 50 : 30;
    for (let i = 0; i < n; i++) {
      lensV += (-k * ((lensX ?? 0) - lensT) - c * lensV) * h;
      lensX = (lensX ?? 0) + lensV * h;
    }
    if (
      dragging ||
      Math.abs((lensX ?? 0) - lensT) > 0.25 ||
      Math.abs(lensV) > 3
    ) {
      lensApply();
      requestAnimationFrame(step);
    } else lensDone();
  };
  requestAnimationFrame(step);
}
export function placeLens(): void {
  const tb = document.querySelector<HTMLElement>("#tabs");
  const ln = tb?.querySelector<HTMLElement>(".lens");
  const on = tb?.querySelector<HTMLElement>("a.on");
  if (!ln || !on || !on.offsetWidth) return;
  ln.style.width = on.offsetWidth + "px";
  lensT = on.offsetLeft;
  if (lensX === null) lensX = lensT;
  lensApply();
  if (Math.abs(lensX - lensT) > 0.25 || Math.abs(lensV) > 3 || dragging)
    lensAnim();
}
function endDrag(): void {
  if (!dragging) return;
  dragging = false;
  const tb = $("#tabs");
  if (dragMoved) {
    const bs = [...tb.querySelectorAll<HTMLElement>("a")];
    const c = (lensX ?? 0) + $(".lens", tb).offsetWidth / 2;
    let bi = 0;
    let bd = 1e9;
    bs.forEach((x, i) => {
      const dd = Math.abs(x.offsetLeft + x.offsetWidth / 2 - c);
      if (dd < bd) {
        bd = dd;
        bi = i;
      }
    });
    const nt = bs[bi]?.dataset["t"];
    if (nt && nt !== curTab) nav("#/" + nt);
    else placeLens();
    setTimeout(() => {
      dragMoved = false;
    }, 50);
  } else lensAnim();
}
function dStart(x: number): void {
  dragging = true;
  dragMoved = false;
  dsx = x;
  lensAnim();
}
function dMove(x: number): boolean {
  if (!dragging) return false;
  const tb = $("#tabs");
  const ln = $(".lens", tb);
  const rc = tb.getBoundingClientRect();
  const w = ln.offsetWidth;
  if (!dragMoved && Math.abs(x - dsx) > 6) dragMoved = true;
  if (dragMoved) {
    lensT = Math.max(5, Math.min(rc.width - 5 - w, x - rc.left - w / 2));
    lensAnim();
  }
  return dragMoved;
}
let lensReady = false;
function initLens(): void {
  if (lensReady) return;
  lensReady = true;
  const tb = $("#tabs");
  tb.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" || e.button > 0) return;
    dStart(e.clientX);
  });
  tb.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" || !dragging) return;
    if (dMove(e.clientX)) {
      try {
        if (!tb.hasPointerCapture(e.pointerId))
          tb.setPointerCapture(e.pointerId);
      } catch {
        /* Zeiger schon weg */
      }
    }
  });
  tb.addEventListener("pointerup", (e) => {
    if (e.pointerType !== "touch") endDrag();
  });
  tb.addEventListener("pointercancel", (e) => {
    if (e.pointerType !== "touch") endDrag();
  });
  tb.addEventListener("dragstart", (e) => e.preventDefault());
  tb.addEventListener(
    "touchstart",
    (e) => {
      const t = e.touches[0];
      if (e.touches.length === 1 && t) dStart(t.clientX);
    },
    { passive: true },
  );
  tb.addEventListener(
    "touchmove",
    (e) => {
      const t = e.touches[0];
      if (dragging && e.touches.length === 1 && t && dMove(t.clientX))
        e.preventDefault();
    },
    { passive: false },
  );
  tb.addEventListener(
    "touchend",
    (e) => {
      if (dragging) {
        const m = dragMoved;
        endDrag();
        if (m) e.preventDefault();
      }
    },
    { passive: false },
  );
  tb.addEventListener("touchcancel", () => endDrag());
  // Nach dem Ziehen keinen zusätzlichen Klick auf den Tab unter dem Finger auslösen
  tb.addEventListener(
    "click",
    (e) => {
      if (dragMoved) e.preventDefault();
    },
    true,
  );
  let gt: ReturnType<typeof setTimeout> | undefined;
  new ResizeObserver(() => {
    clearTimeout(gt);
    gt = setTimeout(placeLens, 120);
  }).observe(document.body);
}

export function setTab(tab: string): void {
  curTab = tab;
  placeLens();
}
