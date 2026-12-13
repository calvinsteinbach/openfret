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

/** Eine LED: dunkel eingelassen, bei Helligkeit > 0 mit Kern und Schein (additiv). */
export function drawLed(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  hue: number,
  on: number,
): void {
  g.fillStyle = "rgba(255,255,255,.07)";
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  if (on <= 0.02) return;
  const a = Math.min(1, on);
  g.fillStyle = `hsla(${hue.toFixed(0)},95%,${55 + 10 * a}%,${(0.35 + 0.65 * a).toFixed(3)})`;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = "lighter";
  const gr = g.createRadialGradient(x, y, 0, x, y, r * 2.5);
  gr.addColorStop(
    0,
    `hsla(${hue.toFixed(0)},100%,60%,${(0.38 * a).toFixed(3)})`,
  );
  gr.addColorStop(1, `hsla(${hue.toFixed(0)},100%,60%,0)`);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r * 2.5, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = "source-over";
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
