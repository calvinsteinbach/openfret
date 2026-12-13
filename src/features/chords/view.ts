/** Akkorde: Griffbilder nachschlagen. */
import {
  lookupChord,
  noteName,
  parseChord,
  suffixLabel,
  transposeChord,
} from "../../music";
import type { ChordDb } from "../../music";
import { $, $$, S, esc, main, setTop } from "../../ui";
import { chordMidis, chordSvg, type ChordPosition } from "./diagram";

/** Eine Instrument-Tabelle der Akkorddatenbank (public/chords.json). */
export interface InstrumentData {
  tuning: number[];
  strings: number;
  suffixes: string[];
  chords: Record<string, ChordPosition[]>;
}
export type ChordsData = Record<"guitar" | "ukulele", InstrumentData>;

export interface ChordsViewDeps {
  /** Klang beim Antippen eines Griffs und Vorladen der Gitarrenaufnahmen */
  audio: { strum(midis: number[]): unknown; warm(): unknown };
  /** Die geladene Akkorddatenbank, und ein Versprechen, das erfüllt ist, sobald sie da ist */
  chordDb(): ChordsData | null;
  chordDbReady: Promise<unknown>;
}

const COMMON: readonly (readonly [string, string])[] = [
  ["major", "Dur"],
  ["minor", "Moll"],
  ["7", "7"],
  ["maj7", "maj7"],
  ["m7", "m7"],
  ["sus2", "sus2"],
  ["sus4", "sus4"],
  ["add9", "add9"],
  ["6", "6"],
  ["m6", "m6"],
  ["9", "9"],
  ["dim", "dim"],
  ["dim7", "dim7"],
  ["aug", "aug"],
  ["7sus4", "7sus4"],
  ["m7b5", "m7b5"],
];
const FLAT_ROOTS = [3, 10, 8, 1];

interface ChordState {
  inst: "guitar" | "ukulele";
  root: number;
  suf: string;
}

export function createChordsView({
  audio,
  chordDb: getDb,
  chordDbReady,
}: ChordsViewDeps) {
  let chordState: ChordState | null = null;
  const db = (): ChordsData => {
    const d = getDb();
    if (!d) throw new Error("Akkorddatenbank nicht geladen");
    return d;
  };

  return async function viewChords(): Promise<void> {
    audio.warm();
    await chordDbReady;
    chordState = chordState || {
      inst: S.instrument === "ukulele" ? "ukulele" : "guitar",
      root: 0,
      suf: "major",
    };
    const cs = chordState;
    setTop(
      `<h1>Akkorde</h1><div class="seg" id="ins"><button data-i="guitar" class="${cs.inst === "guitar" ? "on" : ""}">Gitarre</button><button data-i="ukulele" class="${cs.inst === "ukulele" ? "on" : ""}">Ukulele</button></div>`,
    );
    main.innerHTML = `<div class="search"><input class="inp" id="cq" placeholder="Akkord suchen, z. B. F#m7 oder Hm" autocomplete="off" autocapitalize="off"></div>
    <div class="roots" id="roots"></div>
    <div class="chips" id="sufs" style="margin-top:10px"></div>
    <div id="more" style="margin-top:8px"></div>
    <div class="bigname" id="nm"></div><div class="notes" id="nt"></div>
    <div class="grid" id="pos"></div>`;
    const draw = (): void => {
      const d = db()[cs.inst];
      $$("#ins button").forEach((b) =>
        b.classList.toggle("on", b.dataset["i"] === cs.inst),
      );
      $("#roots").innerHTML = Array.from(
        { length: 12 },
        (_, i) =>
          `<button data-r="${i}" class="${i === cs.root ? "on" : ""}">${esc(noteName(i, { flat: FLAT_ROOTS.includes(i), german: S.german }))}</button>`,
      ).join("");
      const avail = COMMON.filter(([k]) => d.suffixes.includes(k));
      $("#sufs").innerHTML = avail
        .map(
          ([k, l]) =>
            `<button class="chip${k === cs.suf ? " on" : ""}" data-s="${k}">${l}</button>`,
        )
        .join("");
      const rest = d.suffixes.filter((x) => !COMMON.some(([k]) => k === x));
      $("#more").innerHTML =
        `<select class="inp" id="ms" style="max-width:220px"><option value="">Weitere Akkorde …</option>${rest.map((x) => `<option value="${esc(x)}"${x === cs.suf ? " selected" : ""}>${esc(suffixLabel(x).replace(/^\//, "Bass /"))}</option>`).join("")}</select>`;
      $<HTMLSelectElement>("#ms").onchange = (e) => {
        const v = (e.target as HTMLSelectElement).value;
        if (v) {
          cs.suf = v;
          draw();
        }
      };
      const label =
        noteName(cs.root, {
          flat: FLAT_ROOTS.includes(cs.root),
          german: S.german,
        }) + suffixLabel(cs.suf);
      $("#nm").textContent = label;
      const pos = d.chords[`${cs.root}|${cs.suf}`] || [];
      const first = pos[0];
      const notes = first
        ? [
            ...new Set(
              chordMidis(first, d.tuning).map((m) =>
                noteName(m % 12, {
                  flat: [...FLAT_ROOTS, 5].includes(cs.root),
                  german: S.german,
                }),
              ),
            ),
          ].join(" · ")
        : "";
      $("#nt").textContent = notes ? "Töne: " + notes : "";
      $("#pos").innerHTML = pos.length
        ? pos
            .map(
              (p, i) =>
                `<div class="pos" data-p="${i}">${chordSvg(p, d.strings, { lefty: S.lefty, size: 1.15 })}<div class="n">${i === 0 ? "Standard" : `Variante ${i + 1}`}${p[2] > 1 ? ` · ${p[2]}. Bund` : ""} · antippen zum Hören</div></div>`,
            )
            .join("")
        : '<p class="empty">Für dieses Instrument gibt es diesen Akkord nicht.</p>';
    };
    draw();
    $("#ins").onclick = (e) => {
      const i = (e.target as HTMLElement).closest<HTMLElement>("[data-i]")
        ?.dataset["i"];
      if (i !== "guitar" && i !== "ukulele") return;
      cs.inst = i;
      if (!db()[i].suffixes.includes(cs.suf)) cs.suf = "major";
      draw();
    };
    main.onclick = (e) => {
      const t = e.target as HTMLElement;
      const r = t.closest<HTMLElement>("[data-r]");
      const sf = t.closest<HTMLElement>("[data-s]");
      const p = t.closest<HTMLElement>("[data-p]");
      if (r) {
        cs.root = +(r.dataset["r"] ?? 0);
        draw();
      }
      if (sf) {
        cs.suf = sf.dataset["s"] ?? "major";
        draw();
      }
      if (p) {
        const d = db()[cs.inst];
        const pos = d.chords[`${cs.root}|${cs.suf}`]?.[+(p.dataset["p"] ?? 0)];
        if (pos) audio.strum(chordMidis(pos, d.tuning));
      }
    };
    $<HTMLInputElement>("#cq").oninput = (e) => {
      const v = (e.target as HTMLInputElement).value.trim();
      if (!v) return;
      const c = parseChord(v, S.german);
      if (!c) return;
      const tok = transposeChord(v, 0, { german: false, germanIn: S.german });
      const hit = lookupChord(db() as unknown as ChordDb, cs.inst, tok);
      if (hit) {
        const [r, sfx] = hit.key.split("|");
        cs.root = +(r ?? 0);
        cs.suf = sfx ?? "major";
        draw();
      }
    };
  };
}
