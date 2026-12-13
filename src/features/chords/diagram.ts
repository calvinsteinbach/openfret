/** Griffbild als SVG. Eckiger Stil: Fingerpunkte sind kleine Quadrate mit leicht abgerundeten Ecken. */

/** Ein Griff: Bünde je Saite (-1 = nicht gespielt), Finger je Saite, erster Bund des Ausschnitts, Barré-Bünde. */
export type ChordPosition = readonly [
  frets: readonly number[],
  fingers: readonly number[] | undefined,
  baseFret: number,
  barres?: readonly number[] | undefined,
];

export interface DiagramOptions {
  lefty?: boolean;
  size?: number;
  showFingers?: boolean;
}

export function chordSvg(
  pos: ChordPosition,
  strings: number,
  { lefty = false, size = 1, showFingers = true }: DiagramOptions = {},
): string {
  const [fretsIn, fingersIn, baseFret, barres] = pos;
  const frets = [...fretsIn];
  const fingers = [...(fingersIn ?? [])];
  if (lefty) {
    frets.reverse();
    fingers.reverse();
  }
  const rows = 4;
  const gap = 18;
  const rowH = 22;
  const padL = 22;
  const padT = 24;
  const w = padL + gap * (strings - 1) + 14;
  const h = padT + rowH * rows + 22;
  const x = (i: number): number => padL + i * gap;
  const y = (r: number): number => padT + r * rowH;
  let s = `<svg class="dia" viewBox="0 0 ${w} ${h}" width="${Math.round(w * size)}" height="${Math.round(h * size)}" role="img" aria-label="Griffbild">`;
  // Sattel oder Bundzahl
  if (baseFret <= 1)
    s += `<rect x="${x(0) - 1}" y="${y(0) - 4}" width="${x(strings - 1) - x(0) + 2}" height="4" class="nut"/>`;
  else
    s += `<text x="${x(0) - 8}" y="${y(0) + rowH / 2 + 4}" class="bf" text-anchor="end">${baseFret}</text>`;
  for (let r = 0; r <= rows; r++)
    s += `<line x1="${x(0)}" x2="${x(strings - 1)}" y1="${y(r)}" y2="${y(r)}" class="fr"/>`;
  for (let i = 0; i < strings; i++)
    s += `<line x1="${x(i)}" x2="${x(i)}" y1="${y(0)}" y2="${y(rows)}" class="st"/>`;
  // Barré als Balken
  for (const b of barres ?? []) {
    const idx = frets.map((f, i) => (f === b ? i : -1)).filter((i) => i >= 0);
    if (idx.length < 2) continue;
    const a = Math.min(...idx);
    const z = Math.max(...idx);
    s += `<rect x="${x(a) - 6}" y="${y(b - 1) + rowH / 2 - 6}" width="${x(z) - x(a) + 12}" height="12" rx="2" class="dot"/>`;
  }
  frets.forEach((f, i) => {
    if (f < 0)
      s += `<text x="${x(i)}" y="${y(0) - 9}" class="mx" text-anchor="middle">×</text>`;
    else if (f === 0)
      s += `<rect x="${x(i) - 4}" y="${y(0) - 15}" width="8" height="8" rx="1" class="open"/>`;
    else {
      const isBarre =
        (barres ?? []).includes(f) && frets.filter((v) => v === f).length > 1;
      if (!isBarre)
        s += `<rect x="${x(i) - 6.5}" y="${y(f - 1) + rowH / 2 - 6.5}" width="13" height="13" rx="2" class="dot"/>`;
      if (showFingers && fingers[i])
        s += `<text x="${x(i)}" y="${y(f - 1) + rowH / 2 + 4}" class="fg" text-anchor="middle">${fingers[i]}</text>`;
    }
  });
  return s + "</svg>";
}

/** MIDI-Töne eines Griffs (für das Anhören). tuning: leere Saiten als MIDI-Töne. */
export function chordMidis(
  pos: ChordPosition,
  tuning: readonly number[],
): number[] {
  const [frets, , baseFret] = pos;
  const out: number[] = [];
  frets.forEach((f, i) => {
    if (f >= 0) out.push((tuning[i] ?? 0) + (f === 0 ? 0 : f + baseFret - 1));
  });
  return out;
}
