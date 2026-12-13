/** Songliste: Sortieren, Filtern und die Liste der zuletzt geöffneten Songs (reine Funktionen). */
import type { LibrarySong } from "./library";

export type SortKey = "az" | "new" | "recent";
export type FilterKey =
  "all" | "fav" | "track" | "own" | "pd" | "tab" | "ukulele";
/** Song-ID → Zeitpunkt des letzten Öffnens */
export type RecentMap = Record<string, number>;

export const RECENT_KEY = "of:recent";
const KEEP_RECENT = 40;

const byTitle = (a: LibrarySong, b: LibrarySong): number =>
  a.title.localeCompare(b.title, "de");

/** Sortierte Kopie. "new": zuletzt hinzugefügt zuerst, "recent": zuletzt geöffnet zuerst, sonst alphabetisch. */
export function sortSongs(
  list: readonly LibrarySong[],
  sort: SortKey,
  recent: RecentMap,
): LibrarySong[] {
  const copy = [...list];
  return copy.sort((a, b) =>
    sort === "new"
      ? (b.createdAt || 0) - (a.createdAt || 0) || byTitle(a, b)
      : sort === "recent"
        ? (recent[b.id] || 0) - (recent[a.id] || 0) || byTitle(a, b)
        : byTitle(a, b),
  );
}

const tagsOf = (s: LibrarySong): string[] =>
  Array.isArray(s["tags"]) ? (s["tags"] as string[]) : [];
const tracksOf = (s: LibrarySong): unknown[] =>
  Array.isArray(s["tracks"]) ? (s["tracks"] as unknown[]) : [];

/** Songs, die zum Filter und zum Suchtext passen. Gesucht wird in Titel, Interpret, Text und Tags. */
export function filterSongs(
  list: readonly LibrarySong[],
  filter: FilterKey,
  query: string,
): LibrarySong[] {
  const q = query.trim().toLowerCase();
  return list.filter((s) => {
    if (filter === "fav" && !s["fav"]) return false;
    if (filter === "own" && s.builtin) return false;
    if (filter === "pd" && !s.builtin) return false;
    if (filter === "tab" && !(s.hasTab || tagsOf(s).includes("Tab")))
      return false;
    if (filter === "track" && !tracksOf(s).length) return false;
    if (
      filter === "ukulele" &&
      s["instrument"] !== "ukulele" &&
      !tagsOf(s).includes("Ukulele")
    )
      return false;
    if (!q) return true;
    return (
      s.title +
      " " +
      (s.artist || "") +
      " " +
      (s.text || "") +
      " " +
      tagsOf(s).join(" ")
    )
      .toLowerCase()
      .includes(q);
  });
}

/** Die bis zu drei zuletzt geöffneten Songs, neueste zuerst. */
export function recentSongs(
  list: readonly LibrarySong[],
  recent: RecentMap,
  count = 3,
): LibrarySong[] {
  return Object.entries(recent)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => list.find((x) => x.id === id))
    .filter((x): x is LibrarySong => !!x)
    .slice(0, count);
}

/** Liest die gemerkten Öffnungen. Unlesbare Daten ergeben eine leere Liste. */
export function readRecent(storage: Pick<Storage, "getItem">): RecentMap {
  try {
    const v: unknown = JSON.parse(storage.getItem(RECENT_KEY) || "{}");
    return v && typeof v === "object" && !Array.isArray(v)
      ? (v as RecentMap)
      : {};
  } catch {
    return {};
  }
}

/** Merkt sich, dass der Song jetzt geöffnet wurde. Es bleiben die 40 neuesten. */
export function markRecent(
  storage: Pick<Storage, "getItem" | "setItem">,
  id: string,
  now: number,
): void {
  try {
    const r = readRecent(storage);
    r[id] = now;
    const keep = Object.entries(r)
      .sort((a, b) => b[1] - a[1])
      .slice(0, KEEP_RECENT);
    storage.setItem(RECENT_KEY, JSON.stringify(Object.fromEntries(keep)));
  } catch {
    /* Speicher gesperrt: die Liste ist nur eine Hilfe */
  }
}
