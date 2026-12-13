/** Import: Text, ChordPro, PDF, Bilder, Audio und ZIP (auch ganze Ordner). */
import { parseSong } from "../../music/chordpro/parse";
import { isTabLine } from "../../music/chordpro/detect";
import type { FileRecord, StoredSong } from "../../core/types/storage";
import { own } from "../../ui";

export const TEXT_EXT = [
  "txt",
  "cho",
  "chopro",
  "chordpro",
  "crd",
  "pro",
  "tab",
  "chord",
  "md",
];
export const AUDIO_EXT = [
  "mp3",
  "m4a",
  "aac",
  "wav",
  "ogg",
  "oga",
  "opus",
  "flac",
  "webm",
];
export const IMG_EXT = ["jpg", "jpeg", "png", "gif", "webp", "heic"];

/** Was der Import vom Speicher braucht (umgesetzt in storage). */
export interface ImportStore {
  songs: { put(song: StoredSong): Promise<unknown> };
  files: { put(file: FileRecord): Promise<unknown> };
  uid(): string;
  persist(): unknown;
}
export interface ImportSummary {
  nSongs: number;
  nTracks: number;
  skipped: string[];
}

const extOf = (n: string): string => (n.split(".").pop() || "").toLowerCase();
const baseOf = (n: string): string => n.replace(/\.[^.]+$/, "");
// "Song - Backing Track", "Song (backing)", "Song_bt" → "Song"
export const groupKey = (n: string): string =>
  baseOf(n)
    .toLowerCase()
    .replace(
      /[\s_-]*[(\[]?(backing[\s_-]*track|backing|playalong|play-along|bt|jam[\s_-]*track|instrumental|karaoke|minus[\s_-]*one)[)\]]?$/i,
      "",
    )
    .replace(/[\s_]+/g, " ")
    .trim();

export function titleFromName(n: string): { artist: string; title: string } {
  let b = baseOf(n).replace(/_/g, " ").replace(/\s+/g, " ").trim();
  b = b
    .replace(
      /[\s-]*[(\[]?(backing\s*track|backing|playalong|bt|jam\s*track|instrumental)[)\]]?$/i,
      "",
    )
    .trim();
  const m = /^(.+?)\s+-\s+(.+)$/.exec(b);
  return m
    ? { artist: (m[1] ?? "").trim(), title: (m[2] ?? "").trim() }
    : { artist: "", title: b };
}

export function guessInstrument(text: string, path: string): string {
  if (/ukulele|\buke\b/i.test(path || "")) return "ukulele";
  if (/ukulele|\buke\b/i.test(text.slice(0, 400))) return "ukulele";
  const tabs = text.split("\n").filter(isTabLine);
  if (tabs.length >= 4) {
    const starts = tabs.slice(0, 8).map((l) => l.trim()[0]?.toUpperCase());
    if (
      starts.includes("A") &&
      starts.includes("G") &&
      !starts.includes("B") &&
      !starts.includes("D")
    )
      return "ukulele";
  }
  return "";
}

/** ZIP-Dateien entpacken (Deflate über DecompressionStream, kein Zusatzpaket nötig). */
export async function unzip(file: Blob): Promise<File[]> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(buf.buffer);
  const out: File[] = [];
  let e = buf.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("Keine gültige ZIP-Datei");
  let n = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  const dec = new TextDecoder("utf-8");
  for (; n > 0; n--) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true);
    const xl = dv.getUint16(p + 30, true);
    const cl = dv.getUint16(p + 32, true);
    const lo = dv.getUint32(p + 42, true);
    const path = dec.decode(buf.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    const name = path.split("/").pop() ?? "";
    if (
      path.endsWith("/") ||
      path.startsWith("__MACOSX/") ||
      name.startsWith(".")
    )
      continue;
    const start =
      lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
    const raw = buf.subarray(start, start + csize);
    let data: Uint8Array;
    if (method === 0) data = raw;
    else if (method === 8)
      data = new Uint8Array(
        await new Response(
          new Blob([raw as BlobPart])
            .stream()
            .pipeThrough(new DecompressionStream("deflate-raw")),
        ).arrayBuffer(),
      );
    else continue;
    const ext = extOf(name);
    out.push(
      new File([data as BlobPart], name, {
        type: AUDIO_EXT.includes(ext)
          ? "audio/" + (ext === "mp3" ? "mpeg" : ext)
          : ext === "pdf"
            ? "application/pdf"
            : "",
      }),
    );
  }
  return out;
}
async function expandZips(list: readonly File[]): Promise<File[]> {
  const out: File[] = [];
  for (const f of list)
    out.push(...(extOf(f.name) === "zip" ? await unzip(f) : [f]));
  return out;
}

type Kind = "text" | "pdf" | "image" | "audio";
interface Item {
  f: File;
  kind: Kind;
  path: string;
}

export function createImporter(store: ImportStore) {
  async function importFiles(input: readonly File[]): Promise<ImportSummary> {
    const list = await expandZips(input);
    const groups = new Map<string, Item[]>();
    const skipped: string[] = [];
    for (const f of list) {
      const e = extOf(f.name);
      if (f.name.startsWith(".")) continue;
      const kind: Kind | null = TEXT_EXT.includes(e)
        ? "text"
        : e === "pdf"
          ? "pdf"
          : IMG_EXT.includes(e)
            ? "image"
            : AUDIO_EXT.includes(e) || f.type.startsWith("audio/")
              ? "audio"
              : null;
      if (!kind) {
        skipped.push(f.name);
        continue;
      }
      const k = groupKey(f.name);
      const items = groups.get(k) ?? [];
      items.push({ f, kind, path: f.webkitRelativePath || f.name });
      groups.set(k, items);
    }
    let nSongs = 0;
    let nTracks = 0;
    for (const items of groups.values()) {
      const docs = items.filter((i) => i.kind !== "audio");
      const tracks = items.filter((i) => i.kind === "audio");
      const trackIds: string[] = [];
      for (const t of tracks) {
        const id = store.uid();
        await store.files.put({
          id,
          name: t.f.name,
          type: t.f.type || "audio/mpeg",
          size: t.f.size,
          blob: await own(t.f, t.f.type || "audio/mpeg"),
        });
        trackIds.push(id);
        nTracks++;
      }
      const mk = async (d: Item): Promise<StoredSong> => {
        const nm = titleFromName(d.f.name);
        const song: StoredSong = {
          id: store.uid(),
          createdAt: Date.now(),
          tracks: [],
          fav: false,
          source: d.path,
        };
        if (d.kind === "text") {
          const text = await d.f.text();
          const p = parseSong(text);
          Object.assign(song, {
            kind: "chordpro",
            text,
            title: p.meta.title || nm.title,
            artist: p.meta.artist || nm.artist,
            instrument: guessInstrument(text, d.path),
          });
        } else {
          const id = store.uid();
          const type =
            d.f.type || (d.kind === "pdf" ? "application/pdf" : "image/*");
          await store.files.put({
            id,
            name: d.f.name,
            type,
            size: d.f.size,
            blob: await own(
              d.f,
              d.f.type || (d.kind === "pdf" ? "application/pdf" : ""),
            ),
          });
          Object.assign(song, {
            kind: d.kind,
            fileId: id,
            title: nm.title,
            artist: nm.artist,
            instrument: guessInstrument("", d.path),
          });
        }
        return song;
      };
      const firstTrack = tracks[0];
      if (docs.length) {
        for (let i = 0; i < docs.length; i++) {
          const doc = docs[i];
          if (!doc) continue;
          const s = await mk(doc);
          if (i === 0) s["tracks"] = trackIds;
          await store.songs.put(s);
          nSongs++;
        }
      } else if (firstTrack) {
        const nm = titleFromName(firstTrack.f.name);
        await store.songs.put({
          id: store.uid(),
          kind: "chordpro",
          text: "",
          title: nm.title,
          artist: nm.artist,
          tracks: trackIds,
          createdAt: Date.now(),
          source: firstTrack.path,
          instrument: guessInstrument("", firstTrack.path),
        });
        nSongs++;
      }
    }
    store.persist();
    return { nSongs, nTracks, skipped };
  }
  return { importFiles };
}
