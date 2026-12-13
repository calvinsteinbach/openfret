/** LED-Zeichner und Punktmatrix-Zeichensatz für die Stimmgerät-Anzeige im Retro-Stil. */

/** Großbuchstaben A bis H als 5 mal 7 Punkte, Zeilen durch Leerzeichen getrennt (H ist die deutsche Note). */
export const LETTERS: Readonly<Record<string, string>> = {
  A: "01110 10001 10001 11111 10001 10001 10001",
  B: "11110 10001 10001 11110 10001 10001 11110",
  C: "01110 10001 10000 10000 10000 10001 01110",
  D: "11110 10001 10001 10001 10001 10001 11110",
  E: "11111 10000 10000 11110 10000 10000 11111",
  F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01110 10001 10000 10111 10001 10001 01110",
  H: "10001 10001 10001 11111 10001 10001 10001",
  "-": "00000 00000 00000 01110 00000 00000 00000",
};
export const ACCIDENTALS: Readonly<Record<string, string>> = {
  "#": "01010 11111 01010 11111 01010",
  b: "10000 10000 11100 10010 11100",
};
export const DIGITS: Readonly<Record<string, string>> = {
  "0": "111 101 101 101 111",
  "1": "010 110 010 010 111",
  "2": "111 001 111 100 111",
  "3": "111 001 111 001 111",
  "4": "101 101 111 001 001",
  "5": "111 100 111 001 111",
  "6": "111 100 111 101 111",
  "7": "111 001 001 001 001",
  "8": "111 101 111 101 111",
  "9": "111 101 111 001 111",
};

/** Die leuchtenden Punkte eines Zeichens als [Spalte, Zeile]. */
export function glyphDots(glyph: string | undefined): [number, number][] {
  const out: [number, number][] = [];
  (glyph ?? "").split(" ").forEach((row, r) => {
    [...row].forEach((v, c) => {
      if (v === "1") out.push([c, r]);
    });
  });
  return out;
}

/**
 * Eine LED wie im Gerät: eingelassene Fassung, Linse mit Glanzpunkt. Leuchtend mit weißglühendem Kern, gesättigtem Rand
 * und Schein (additiv). Aus: dunkle, leicht getönte Linse.
 */
export function drawLed(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  hue: number,
  on: number,
): void {
  const h = hue.toFixed(0);
  // Fassung
  g.fillStyle = "rgba(0,0,0,.85)";
  g.beginPath();
  g.arc(x, y, r * 1.22, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "rgba(255,255,255,.08)";
  g.lineWidth = 1;
  g.beginPath();
  g.arc(x, y + 0.5, r * 1.22, 0.15, Math.PI - 0.15);
  g.stroke();
  const a = Math.min(1, Math.max(0, on));
  if (a <= 0.02) {
    g.fillStyle = `hsl(${h},35%,13%)`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  } else {
    const core = g.createRadialGradient(x - r * 0.15, y - r * 0.15, 0, x, y, r);
    core.addColorStop(0, `hsl(${h},100%,${70 + 22 * a}%)`);
    core.addColorStop(0.5, `hsl(${h},100%,${48 + 12 * a}%)`);
    core.addColorStop(1, `hsl(${h},90%,${22 + 18 * a}%)`);
    g.globalAlpha = 0.45 + 0.55 * a;
    g.fillStyle = core;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    g.globalCompositeOperation = "lighter";
    const bloom = g.createRadialGradient(x, y, 0, x, y, r * 2.8);
    bloom.addColorStop(0, `hsla(${h},100%,60%,${(0.42 * a).toFixed(3)})`);
    bloom.addColorStop(1, `hsla(${h},100%,60%,0)`);
    g.fillStyle = bloom;
    g.beginPath();
    g.arc(x, y, r * 2.8, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = "source-over";
  }
  // Glanzpunkt der Linse
  g.fillStyle = `rgba(255,255,255,${(0.16 + 0.3 * a).toFixed(3)})`;
  g.beginPath();
  g.ellipse(x - r * 0.3, y - r * 0.38, r * 0.3, r * 0.2, -0.5, 0, Math.PI * 2);
  g.fill();
}

/** Farbton einer LED an der Stelle cents der Skala: grün in der Mitte, Bernstein, Rot außen. */
export function ledHue(cents: number): number {
  const a = Math.abs(cents);
  if (a < 6) return 135;
  if (a < 20) return 135 - ((a - 6) / 14) * 90;
  return Math.max(4, 45 - ((a - 20) / 30) * 41);
}

/** Helligkeit einer LED an Position pos (in LED-Schritten), wenn die Marke bei at steht: weiche Verteilung auf Nachbarn. */
export const spread = (pos: number, at: number): number =>
  Math.max(0, 1 - Math.abs(pos - at));
