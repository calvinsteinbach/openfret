/**
 * Taktarten und Tempobezeichnungen. Einfach (2/4, 3/4, 4/4 …), zusammengesetzt (6/8, 9/8, 12/8: der Schlag ist die
 * punktierte Note, je drei Impulse) und additiv/asymmetrisch (5/8, 7/8, 11/8: Gruppen wie 2+2+3).
 */

export interface MeterInfo {
  readonly compound: boolean;
  readonly additive: boolean;
  /** Impulse pro Schlag: 3 bei zusammengesetzten Taktarten, sonst 1. */
  readonly perBeat: number;
  /** Gruppengrößen in Impulsen. */
  readonly groups: readonly number[];
  /** Wählbare Gruppierungen bei additiven Taktarten, sonst null. */
  readonly options: readonly (readonly number[])[] | null;
}

const ADDITIVE_GROUPS: Readonly<Record<number, readonly number[]>> = {
  5: [3, 2],
  7: [2, 2, 3],
  11: [3, 3, 3, 2],
};
const ADDITIVE_OPTIONS: Readonly<
  Record<number, readonly (readonly number[])[]>
> = {
  5: [
    [3, 2],
    [2, 3],
  ],
  7: [
    [2, 2, 3],
    [3, 2, 2],
    [2, 3, 2],
    [4, 3],
    [3, 4],
  ],
  11: [
    [3, 3, 3, 2],
    [2, 3, 3, 3],
    [3, 2, 3, 3],
    [4, 4, 3],
  ],
};

export function meterInfo(num: number, den: number): MeterInfo {
  const compound = den >= 8 && num >= 6 && num % 3 === 0;
  const additive = !compound && (num === 5 || num === 7 || num === 11);
  const groups: readonly number[] = compound
    ? Array<number>(num / 3).fill(3)
    : additive
      ? (ADDITIVE_GROUPS[num] ?? [])
      : num === 6
        ? [3, 3]
        : Array<number>(num).fill(1);
  return {
    compound,
    additive,
    perBeat: compound ? 3 : 1,
    groups,
    options: additive ? (ADDITIVE_OPTIONS[num] ?? null) : null,
  };
}

/** Betonung je Impuls: 3 stark, 2 mittel, 1 schwach, 0 stumm. */
export function defaultAccents(
  num: number,
  den: number,
  groups?: readonly number[] | null,
): number[] {
  const g =
    groups && groups.reduce((a, b) => a + b, 0) === num
      ? groups
      : meterInfo(num, den).groups;
  const out: number[] = [];
  if (g.every((x) => x === 1)) {
    for (let i = 0; i < num; i++)
      out.push(
        i === 0 ? 3 : (num === 4 && i === 2) || (num === 8 && i === 4) ? 2 : 1,
      );
    return out;
  }
  for (const size of g)
    for (let i = 0; i < size; i++)
      out.push(out.length === 0 ? 3 : i === 0 ? 2 : 1);
  return out;
}

/** Tempobezeichnungen mit oberer Grenze in Viertelschlägen pro Minute. */
export const TEMPO_MARKS: readonly (readonly [number, string])[] = [
  [24, "Larghissimo"],
  [40, "Grave"],
  [60, "Largo"],
  [66, "Larghetto"],
  [76, "Adagio"],
  [108, "Andante"],
  [120, "Moderato"],
  [156, "Allegro"],
  [176, "Vivace"],
  [200, "Presto"],
  [999, "Prestissimo"],
];

export function tempoMarking(quarterBpm: number): {
  name: string;
  lo: number;
  hi: number;
} {
  let lo = 0;
  for (const [hi, name] of TEMPO_MARKS) {
    if (quarterBpm < hi) return { name, lo, hi };
    lo = hi;
  }
  return { name: "Prestissimo", lo: 200, hi: 999 };
}

export interface BeatUnit {
  readonly sym: string;
  readonly word: string;
  /** Länge des Schlags in Viertelnoten. */
  readonly q: number;
}

/** Schlageinheit, auf die sich die BPM-Angabe bezieht, und ihr Faktor zu Viertelnoten. */
export function beatUnit(num: number, den: number): BeatUnit {
  if (meterInfo(num, den).compound)
    return den === 8
      ? { sym: "♩.", word: "punktierte Viertel", q: 1.5 }
      : den === 16
        ? { sym: "♪.", word: "punktierte Achtel", q: 0.75 }
        : { sym: "𝅗𝅥.", word: "punktierte Halbe", q: 3 };
  return den === 2
    ? { sym: "𝅗𝅥", word: "Halbe", q: 2 }
    : den === 4
      ? { sym: "♩", word: "Viertel", q: 1 }
      : den === 8
        ? { sym: "♪", word: "Achtel", q: 0.5 }
        : { sym: "♬", word: "Sechzehntel", q: 0.25 };
}

export const SOUNDS = {
  click: "Klick",
  wood: "Holz",
  hat: "Hi-Hat",
  bell: "Glocke",
  sine: "Sinus",
} as const;
export type SoundName = keyof typeof SOUNDS;
