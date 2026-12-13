import type {
  InlineSegment,
  ParsedSong,
  SongLine,
  SongMeta,
} from "../../core/types/music";
import { isChord } from "../chords/parse";
import { isChordLine, isTabLine } from "./detect";

const DIRECTIVE = /^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i;
const SECTION_HEADING =
  /^\s*\[?\s*(Intro|Outro|Strophe|Vers|Verse|Refrain|Chorus|Bridge|Pre-?Chorus|Interlude|Solo|Zwischenspiel|Ende|Coda)\b[^\]]*\]?\s*:?\s*$/i;

const oneOf = (key: string, names: readonly string[]): boolean =>
  names.includes(key);

/** Zerlegt einen Songtext (ChordPro oder Akkordzeilen über dem Text) in Zeilen. */
export function parseSong(source: string | null | undefined): ParsedSong {
  const meta: SongMeta = {};
  const lines: SongLine[] = [];
  const raw = String(source ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n");
  const chordpro = raw.some(
    (l) => /\[[A-H][^\]\s]{0,12}\]/.test(l) || /^\s*\{[a-z_]+[:}]/i.test(l),
  );
  let inTab = false;
  for (let i = 0; i < raw.length; i++) {
    const line = raw[i] ?? "";
    const dir = DIRECTIVE.exec(line);
    if (dir) {
      const k = (dir[1] ?? "").toLowerCase();
      const v = (dir[2] ?? "").trim();
      if (oneOf(k, ["t", "title"])) meta.title = v;
      else if (oneOf(k, ["st", "subtitle", "artist", "a"])) meta.artist = v;
      else if (k === "key") meta.key = v;
      else if (k === "capo") meta.capo = +v || 0;
      else if (k === "tempo") meta.tempo = +v || 0;
      else if (k === "time") meta.time = v;
      else if (k === "instrument") meta.instrument = v;
      else if (
        oneOf(k, ["c", "comment", "ci", "comment_italic", "cb", "comment_box"])
      )
        lines.push({ type: "comment", text: v });
      else if (oneOf(k, ["soc", "start_of_chorus"]))
        lines.push({ type: "section", text: v || "Refrain", chorus: true });
      else if (oneOf(k, ["sov", "start_of_verse"]))
        lines.push({ type: "section", text: v || "Strophe" });
      else if (oneOf(k, ["sob", "start_of_bridge"]))
        lines.push({ type: "section", text: v || "Bridge" });
      else if (oneOf(k, ["sot", "start_of_tab"])) {
        inTab = true;
        if (v) lines.push({ type: "section", text: v });
      } else if (oneOf(k, ["eot", "end_of_tab"])) inTab = false;
      else if (
        oneOf(k, [
          "eoc",
          "end_of_chorus",
          "eov",
          "end_of_verse",
          "eob",
          "end_of_bridge",
        ])
      )
        lines.push({ type: "end" });
      else if (k === "chorus")
        lines.push({
          type: "section",
          text: v || "Refrain",
          chorus: true,
          ref: true,
        });
      continue;
    }
    if (inTab) {
      lines.push({ type: "tab", text: line });
      continue;
    }
    if (!line.trim()) {
      lines.push({ type: "empty" });
      continue;
    }
    if (/^\s*#/.test(line) && chordpro) continue;
    if (SECTION_HEADING.test(line)) {
      lines.push({
        type: "section",
        text: line.trim().replace(/^\[|\]$|:$/g, ""),
      });
      continue;
    }
    if (isTabLine(line)) {
      lines.push({ type: "tab", text: line });
      continue;
    }
    if (chordpro && /\[[^\]]*\]/.test(line)) {
      const segs: InlineSegment[] = [];
      const re = /\[([^\]]*)\]/g;
      let last = 0;
      let chord: string | null = null;
      for (let m = re.exec(line); m; m = re.exec(line)) {
        segs.push({ chord, text: line.slice(last, m.index) });
        chord = m[1] ?? "";
        last = re.lastIndex;
      }
      segs.push({ chord, text: line.slice(last) });
      const first = segs[0];
      if (first && !first.chord && !first.text) segs.shift();
      lines.push({ type: "inline", segs });
      continue;
    }
    if (isChordLine(line)) {
      const next = raw[i + 1];
      if (
        next !== undefined &&
        next.trim() &&
        !isChordLine(next) &&
        !isTabLine(next) &&
        !/^\s*\{/.test(next)
      ) {
        lines.push({ type: "pair", chords: line, text: next });
        i++;
      } else lines.push({ type: "chords", chords: line });
      continue;
    }
    lines.push({ type: "text", text: line });
  }
  return { meta, lines, chordpro };
}

/** Alle Akkorde eines Songs in der Reihenfolge des ersten Auftretens. */
export function songChords(song: ParsedSong): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (raw: string): void => {
    const token = raw.replace(/\*$/, "");
    if (
      isChord(token) &&
      !seen.has(token) &&
      token !== "N.C." &&
      token !== "NC"
    ) {
      seen.add(token);
      out.push(token);
    }
  };
  const words = (chords: string): void =>
    chords
      .trim()
      .split(/\s+/)
      .forEach((t) => add(t.replace(/^[(\[]|[)\],]$/g, "")));
  for (const line of song.lines) {
    if (line.type === "inline")
      line.segs.forEach((s) => s.chord && add(s.chord));
    if (line.type === "pair" || line.type === "chords") words(line.chords);
  }
  return out;
}
