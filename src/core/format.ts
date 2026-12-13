/** Kleine reine Hilfen: Zahlen, Zeit, Text. Kein Browserzugriff. */

export const clamp = (value: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, value));

/** 65 s → "1:05". Nicht endliche Werte ergeben "0:00". */
export const fmtTime = (seconds: number): string =>
  !Number.isFinite(seconds)
    ? "0:00"
    : `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

const HTML_ENTITIES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Text für HTML maskieren. null und undefined ergeben einen leeren Text. */
export const esc = (value: unknown): string =>
  String(value ?? "").replace(/[&<>"']/g, (c) => HTML_ENTITIES[c] ?? c);

/** Eindeutige Kennung für neue Datensätze (Zeit plus Zufall, wie bisher in store.js). */
export const createId = (): string =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Dateigröße für die Anzeige: 10557237 → "10,1 MB", ab 20 MB ohne Nachkommastelle. */
export const mb = (bytes: number): string =>
  (bytes / 1048576).toFixed(bytes > 20e6 ? 0 : 1).replace(".", ",") + " MB";
