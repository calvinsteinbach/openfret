/** Song-Ansicht: HTML eines Songs mit Akkorden, Tabs und Abschnitten (reine Funktionen, kein DOM). */
import type { ParsedSong, SongLine } from "../../core/types/music";
import { esc } from "../../core/format";
import { isChord } from "../../music/chords/parse";

/** Darstellung eines Akkords im Song (transponiert und passend benannt). */
export type ChordShow = (token: string) => string;

/**
 * Eine Zeile mit Akkordnamen über dem Text: die Akkorde werden an ihrer Spalte gehalten, auch wenn die
 * transponierten Namen länger oder kürzer sind.
 */
export function chordLineHtml(line: string, show: ChordShow): string {
  let out = "";
  let col = 0;
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const raw = m[0];
    const core = raw.replace(/^[(\[]|[)\],]$/g, "");
    const isC = isChord(core.replace(/\*$/, ""));
    const t = isC ? raw.replace(core, show(core)) : raw;
    const pad = Math.max(m.index - col, col ? 1 : 0);
    out +=
      " ".repeat(pad) +
      (isC ? `<span data-c="${esc(core)}">${esc(t)}</span>` : esc(t));
    col += pad + t.length;
  }
  return out;
}

/** Die Zeilen des Songs als HTML (ohne Kopfzeile und Akkordleiste). */
export function songLinesHtml(
  lines: readonly SongLine[],
  show: ChordShow,
): string {
  let h = "";
  let inChorus = false;
  let tabBuf: string[] = [];
  const flushTab = (): void => {
    if (tabBuf.length) {
      h += `<div class="tabblock"><pre class="tab">${esc(tabBuf.join("\n"))}</pre></div>`;
      tabBuf = [];
    }
  };
  for (const l of lines) {
    if (l.type !== "tab") flushTab();
    if (l.type === "tab") {
      tabBuf.push(l.text);
      continue;
    }
    if (l.type === "section") {
      if (l.ref) {
        h += `<div class="sec">${esc(l.text)}</div>`;
        continue;
      }
      if (inChorus) h += "</div>";
      inChorus = !!l.chorus;
      h += `<div class="sec">${esc(l.text)}</div>`;
      if (inChorus) h += '<div class="chorus">';
      continue;
    }
    if (l.type === "end") {
      if (inChorus) {
        h += "</div>";
        inChorus = false;
      }
      continue;
    }
    if (l.type === "empty") {
      if (inChorus) {
        h += "</div>";
        inChorus = false;
      }
      h += '<div class="ln"></div>';
      continue;
    }
    if (l.type === "comment") {
      h += `<div class="cm">${esc(l.text)}</div>`;
      continue;
    }
    if (l.type === "text") {
      h += `<div class="ln">${esc(l.text)}</div>`;
      continue;
    }
    if (l.type === "inline") {
      h += '<div class="il">';
      for (const sg of l.segs) {
        const words = sg.text.split(/(?<=\s)/);
        const ch =
          sg.chord != null
            ? isChord(sg.chord.replace(/\*$/, ""))
              ? show(sg.chord)
              : sg.chord
            : "";
        if (!words.length || (words.length === 1 && !words[0])) {
          h += `<span class="w"><span class="c" data-c="${esc(sg.chord || "")}">${esc(ch)}</span><span class="t"> </span></span>`;
          continue;
        }
        words.forEach((w, i) => {
          h += `<span class="w"><span class="c"${i === 0 && sg.chord ? ` data-c="${esc(sg.chord)}"` : ""}>${i === 0 ? esc(ch) : ""}</span><span class="t">${esc(w)}</span></span>`;
        });
      }
      h += "</div>";
      continue;
    }
    // "pair" oder "chords"
    h += `<div class="pair"><span class="pc">${chordLineHtml(l.chords, show)}</span>${l.type === "pair" ? `<span class="pt">${esc(l.text)}</span>` : ""}</div>`;
  }
  flushTab();
  if (inChorus) h += "</div>";
  if (!lines.some((l) => l.type !== "empty"))
    h += `<p class="empty">Noch kein Text. Über den Stift oben kannst du Akkorde oder Tabs eintragen.</p>`;
  return h;
}

/** Anzeigetexte über dem Song: Tonart, Capo, Takt, Tempo. */
export function songMetaLine(
  parsed: ParsedSong,
  chordsUsed: readonly string[],
  capo: number,
  transposedKey: (token: string) => string,
  show: ChordShow,
): string {
  const meta: string[] = [];
  const k0 = parsed.meta.key || chordsUsed[0];
  if (k0) meta.push("Tonart " + transposedKey(k0));
  if (capo && k0) meta.push(`Capo ${capo}, gegriffen wie ${show(k0)}`);
  if (parsed.meta.time) meta.push(parsed.meta.time + "-Takt");
  if (parsed.meta.tempo) meta.push(parsed.meta.tempo + " BPM");
  return meta.length ? `<div class="meta">${esc(meta.join(" · "))}</div>` : "";
}
