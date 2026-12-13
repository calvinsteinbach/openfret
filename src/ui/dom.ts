/** Gemeinsame Bausteine der Oberfläche: Kurzschreibweisen, Hinweise, Einstellungen, Dateiauswahl, Dialogblatt. */
import { clamp, esc, fmtTime } from "../core/format";
import type { SettingsStore } from "../core/types/settings-store";
import type { Settings } from "../core/types/storage";
import { I } from "./icons";

export { clamp, esc, fmtTime, I };

/** Erstes passendes Element. Wirft, wenn es fehlt: die Ansichten setzen ihr HTML selbst und erwarten ihre Elemente. */
export function $<T extends HTMLElement = HTMLElement>(
  selector: string,
  root: ParentNode = document,
): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error("Element fehlt: " + selector);
  return el;
}
/** Wie $, aber null statt Fehler. */
export const $opt = <T extends HTMLElement = HTMLElement>(
  selector: string,
  root: ParentNode = document,
): T | null => root.querySelector<T>(selector);
export const $$ = <T extends HTMLElement = HTMLElement>(
  selector: string,
  root: ParentNode = document,
): T[] => [...root.querySelectorAll<T>(selector)];

/** Der Inhaltsbereich der Seite (erst beim Zugriff gesucht, damit Tests ohne Seite laden). */
export const main: HTMLElement = new Proxy({} as HTMLElement, {
  get: (_t, k) => {
    const el = $("#main");
    const v: unknown = Reflect.get(el, k);
    return typeof v === "function"
      ? (v as (...a: unknown[]) => unknown).bind(el)
      : v;
  },
  set: (_t, k, v) => Reflect.set($("#main"), k, v),
});

// ---------- Einstellungen ----------
let store: SettingsStore | null = null;
/** Die aktuellen Einstellungen. Das Objekt bleibt dasselbe und wird bei Änderungen nur aktualisiert. */
export const S: Settings = {} as Settings;
const refresh = (next: Settings): void => {
  const target = S as Record<string, unknown>;
  for (const k of Object.keys(target)) Reflect.deleteProperty(target, k);
  Object.assign(S, next);
};
export function useSettings(s: SettingsStore): void {
  store = s;
  refresh(s.get());
}
const settingsStore = (): SettingsStore => {
  if (!store) throw new Error("Einstellungen nicht eingerichtet");
  return store;
};
export function save(patch: Record<string, unknown>): void {
  refresh(settingsStore().set(patch));
}
export function reloadSettings(): void {
  refresh(settingsStore().get());
}
/** Rohzugriff auf die Ablage (zum Beispiel für Ansichten, die eigene Schlüssel schreiben). */
export const settings = {
  get: (): Settings => settingsStore().get(),
  set: (patch: Record<string, unknown>): Settings => settingsStore().set(patch),
};

// ---------- Hilfen ----------
export interface ToastAction {
  label?: string;
  fn: () => void;
}
export function toast(
  msg: string,
  ms = 2600,
  act: ToastAction | null = null,
): void {
  $$(".toast").forEach((x) => x.remove());
  const t = document.createElement("div");
  t.className = "toast";
  const sp = document.createElement("span");
  sp.textContent = msg;
  t.appendChild(sp);
  if (act) {
    const b = document.createElement("button");
    b.className = "tact";
    b.textContent = act.label || "Rückgängig";
    b.onclick = () => {
      t.remove();
      act.fn();
    };
    t.appendChild(b);
    t.classList.add("has-act");
  }
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
export function setTop(html: string, compact = false): void {
  const top = $("#top");
  top.innerHTML = html;
  top.parentElement?.classList.toggle("compact", compact);
}
export function applyTheme(): void {
  const d = document.documentElement.dataset;
  if (S.theme === "system") Reflect.deleteProperty(d, "theme");
  else d["theme"] = S.theme;
  if (!S.accent || S.accent === "indigo") Reflect.deleteProperty(d, "accent");
  else d["accent"] = S.accent;
}
export const ACCENTS: readonly (readonly [string, string, string])[] = [
  ["indigo", "#5c5ad8", "Indigo"],
  ["violett", "#a74acf", "Violett"],
  ["pink", "#d5346f", "Rose"],
  ["salbei", "#2a845a", "Salbei"],
  ["ozean", "#1b73de", "Ozean"],
  ["bernstein", "#b65d0f", "Bernstein"],
];
export const INST: Record<string, string> = {
  guitar: "Gitarre",
  ukulele: "Ukulele",
};
export function download(blob: Blob, name: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}
export const isIOS =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const own = async (f: Blob, type?: string): Promise<Blob> =>
  new Blob([await f.arrayBuffer()], { type: type || f.type || "" });
export function pick({
  accept = "",
  multiple = false,
  dir = false,
}: { accept?: string; multiple?: boolean; dir?: boolean } = {}): Promise<
  File[]
> {
  return new Promise((res) => {
    const i = document.createElement("input");
    i.type = "file";
    if (!isIOS) i.accept = accept;
    i.multiple = multiple;
    if (dir) {
      i.webkitdirectory = true;
      i.setAttribute("webkitdirectory", "");
    }
    i.style.cssText = "position:fixed;left:-9999px;opacity:0";
    document.body.appendChild(i);
    i.onchange = () => {
      res([...(i.files ?? [])]);
      setTimeout(() => i.remove(), 1000);
    };
    i.oncancel = () => {
      res([]);
      i.remove();
    };
    i.click();
  });
}
let wakeLock: WakeLockSentinel | null = null;
export async function keepAwake(on: boolean): Promise<void> {
  try {
    if (on && !wakeLock && navigator.wakeLock) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => (wakeLock = null));
    }
    if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {
    /* nicht unterstützt */
  }
}
/** Stabile Farbe (0 bis 4) je Song. */
export const hue = (id: string): number => {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 5;
};
export function nav(h: string): void {
  location.hash = h;
}
// Anschluss an den Router: Ansichten melden, was beim Verlassen aufzuräumen ist, und können sich neu zeichnen lassen
let cleanup: (() => void) | null = null;
let routeFn: (() => unknown) | null = null;
export const onLeave = (fn: () => void): void => {
  cleanup = fn;
};
export function leave(): void {
  if (cleanup) {
    try {
      cleanup();
    } catch (e) {
      console.error(e);
    }
    cleanup = null;
  }
}
export const setRoute = (fn: () => unknown): void => {
  routeFn = fn;
};
export const route = (): unknown => routeFn?.();

/** Dialogblatt. onMount bekommt das Blatt und die Schließfunktion. */
export function sheet(
  html: string,
  onMount?: (el: HTMLElement, close: () => void) => void,
): () => void {
  const bg = document.createElement("div");
  bg.className = "sheet-bg";
  bg.innerHTML = `<div class="sheet" role="dialog">${html}</div>`;
  const close = (): void => bg.remove();
  bg.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t === bg || t.closest("[data-close]")) close();
  });
  document.body.appendChild(bg);
  onMount?.($(".sheet", bg), close);
  return close;
}
