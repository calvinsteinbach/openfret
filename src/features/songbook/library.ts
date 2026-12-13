/** Bibliothek: Startsongs und eigene Songs, Akkorddatenbank. */
import { parseSong } from "../../music/chordpro/parse";
import type { StoredSong } from "../../core/types/storage";
import type { BuiltinSong } from "./builtin-songs";

/** Ein Song, wie ihn die Ansichten sehen: gespeicherte Felder plus abgeleitete. */
export interface LibrarySong extends StoredSong {
  title: string;
  builtin?: boolean;
  hasTab?: boolean;
}

export interface LibraryDeps {
  songs: {
    all(): Promise<StoredSong[]>;
    get(id: string): Promise<StoredSong | undefined | null>;
    put(song: StoredSong): Promise<unknown>;
  };
  builtin: readonly BuiltinSong[];
  /** Lädt die Akkorddatenbank (chords.json). */
  loadChords(): Promise<unknown>;
}

/** Fehlende Felder aus dem Text ableiten (Titel, Interpret, Tabs). */
function enrich(s: StoredSong): LibrarySong {
  if (s.kind === "chordpro" || s.kind === "text" || !s.kind) {
    const p = parseSong(s.text || "");
    s.title = s.title || p.meta.title || "Ohne Titel";
    s.artist = s.artist ?? p.meta.artist ?? "";
    s["hasTab"] = s["hasTab"] ?? p.lines.some((l) => l.type === "tab");
  }
  s.title = s.title || "Ohne Titel";
  return s as LibrarySong;
}

export function createLibrary({ songs, builtin, loadChords }: LibraryDeps) {
  let chordDb: unknown = null;
  const chordDbReady = loadChords().then((j) => (chordDb = j));

  /** Startsongs + eigene Songs aus IndexedDB. Ein eigener Eintrag mit gleicher ID überschreibt den Startsong. */
  async function library(): Promise<LibrarySong[]> {
    const own = await songs.all();
    const byId = new Map(own.map((s) => [s.id, s]));
    const out: LibrarySong[] = [];
    for (const p of builtin) {
      const o = byId.get(p.id);
      byId.delete(p.id);
      if (o?.deleted) continue;
      out.push(enrich({ ...p, builtin: true, kind: "chordpro", ...(o ?? {}) }));
    }
    for (const s of byId.values()) if (!s.deleted) out.push(enrich(s));
    return out;
  }

  async function getSong(id: string): Promise<LibrarySong | null> {
    const p = builtin.find((x) => x.id === id);
    const o = await songs.get(id);
    if (!p && !o) return null;
    return enrich({
      ...(p ? { ...p, builtin: true, kind: "chordpro" } : {}),
      ...(o ?? {}),
    } as StoredSong);
  }

  /** Speichert nur, was vom Startsong abweicht, damit Korrekturen an der App-Version später ankommen. */
  async function saveSong(s: LibrarySong): Promise<void> {
    const { builtin: isBuiltin, hasTab: _hasTab, ...rest } = s;
    void _hasTab;
    if (isBuiltin) {
      const orig = builtin.find((x) => x.id === rest.id);
      const p = parseSong(rest.text ?? "");
      if (rest.title === p.meta.title) Reflect.deleteProperty(rest, "title");
      if (rest.artist === p.meta.artist) Reflect.deleteProperty(rest, "artist");
      if (orig && rest.text === orig.text) Reflect.deleteProperty(rest, "text");
      for (const k of ["level", "tags", "kind"])
        Reflect.deleteProperty(rest, k);
    }
    rest.createdAt = rest.createdAt || Date.now();
    await songs.put(rest as StoredSong);
  }

  return { library, getSong, saveSong, chordDb: () => chordDb, chordDbReady };
}
export type Library = ReturnType<typeof createLibrary>;
