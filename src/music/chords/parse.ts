import type { ParsedChord } from "../../core/types/music";
import { parseRoot } from "../pitch/note";

const QUALITY =
  /^(maj|min|m|M|dim|aug|sus|add|°|ø|\+|Δ|-|[0-9]|b|#|\(|\)|\/|alt|no)*/;
const CHORD =
  /^[A-H](#|b)?(maj|min|m|M|dim|aug|sus|add|alt|°|ø|\+|Δ|[0-9]|b|#|\(|\))*(\/[A-H](#|b)?)?\*?$/;

/** Ob das Wort wie ein Akkordsymbol aussieht (inklusive N.C.). */
export function isChord(token: string): boolean {
  if (!token || token.length > 14) return false;
  return CHORD.test(token) || token === "N.C." || token === "NC";
}

export function parseChord(token: string, german = false): ParsedChord | null {
  const root = parseRoot(token, german);
  if (!root) return null;
  let rest = token.slice(root.len);
  let bass: number | null = null;
  const slash = rest.lastIndexOf("/");
  if (slash >= 0) {
    const b = parseRoot(rest.slice(slash + 1), german);
    if (b) {
      bass = b.pc;
      rest = rest.slice(0, slash);
    }
  }
  const matched = QUALITY.exec(rest);
  return {
    root: root.pc,
    flat: root.flat,
    qual: rest,
    bass,
    ok: matched !== null && matched[0].length === rest.length,
  };
}
