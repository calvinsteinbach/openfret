// Stimmgerät: was die beiden Punktmatrix-Anzeigen zeigen, als Liste von Punkten (rein, ohne Zeichnen).
// Ein Punkt ist { c: Spalte, r: Zeile, col: Farbe oder null für einen unbeleuchteten Punkt, a: Helligkeit 0 bis 1 }.
import { ACCIDENTALS, LETTERS, glyphDots } from './glyphs.js?v=81';
import { isInTune } from './pitch-goal.js?v=81';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dim = (c, r) => ({ c, r, col: null, a: 1 });
const lit = (c, r, col, a = 1) => ({ c, r, col, a });

// ---------- Polyphonic: eine Spalte aus zwei Punkten je Saite ----------
export const POLY_ROWS = 15, POLY_MID = 7, POLY_CENTS_PER_ROW = 6.5; // die Mitte gilt bis ±3 Cent als gestimmt
const LIME = '#b9f43a', RED = '#ff4a2e', GREEN = '#4be36a';
export const polyColumns = count => count * 3 + 1;
const FADE_MS = 1500; // eine alte Messung verblasst in dieser Zeit

/**
 * @param {{ count: number, strings: { live: boolean, cents: number, seen: number }[], wasOk: boolean[], now: number }} p
 *   count: Zahl der Saiten, strings: Messung je Saite, wasOk: ob die Saite zuvor gestimmt war (Haltezone), now: Zeit in ms
 * @returns {{ cols: number, rows: number, dots: object[], ok: boolean[] }} ok ist der neue Stand der Haltezone je Saite
 */
export function polyScene({ count, strings, wasOk, now }) {
  const n = Math.max(1, count), cols = polyColumns(n), rows = POLY_ROWS, dots = [], ok = [...wasOk];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) dots.push(dim(c, r));
  // Mittelzeile: die Soll-Zeile leuchtet schwach grün
  for (let c = 0; c < cols; c++) dots.push(lit(c, POLY_MID, LIME, .4));
  for (let i = 0; i < n; i++) dots.push(lit(1 + i * 3, POLY_MID, LIME, .4), lit(2 + i * 3, POLY_MID, LIME, .4));
  strings.forEach((x, i) => {
    if (!x.live) return;
    const good = isInTune(x.cents, ok[i] === true); ok[i] = good;
    let row = clamp(POLY_MID - Math.round(x.cents / POLY_CENTS_PER_ROW), 0, POLY_ROWS - 1);
    if (good) row = POLY_MID; else if (row === POLY_MID) row = POLY_MID - Math.sign(x.cents || 1);
    const age = Math.max(.22, Math.min(1, 1 - (now - x.seen) / FADE_MS * .78));
    const a = age * (good ? 1 : .7 + .3 * (1 - Math.min(1, Math.abs(x.cents) / 50)));
    const col = good ? LIME : RED;
    dots.push(lit(1 + i * 3, row, col, a), lit(2 + i * 3, row, col, a));
  });
  return { cols, rows, dots, ok };
}

/** Anzeige je Saite unter der Matrix: Klasse, Zahl und Gesamttext. Saiten ohne Spalte zählen nicht mit. */
export function polySummary(strings, ok, columnCount) {
  let all = strings.length > 0;
  const columns = [];
  strings.forEach((x, i) => {
    if (i >= columnCount) return;
    const tuned = ok[i] === true;
    columns.push({ className: 'pcol' + (x.live ? (tuned ? ' ok' : Math.abs(x.cents) <= 15 ? ' near' : ' far') : ''), text: x.live ? (x.cents > 0 ? '+' : '') + Math.round(x.cents) : '·' });
    if (!(x.live && tuned)) all = false;
  });
  const status = all ? 'Alle Saiten gestimmt ✓' : strings.some(x => x.live) ? 'Rot: noch nicht gestimmt. Höher heißt zu hoch.' : 'Alle Saiten zusammen anschlagen';
  return { columns, status, allTuned: all };
}

// ---------- Chromatic: Nadel oder Strobe mit Notenname ----------
// Hauptanzeige 31 Spalten breit, Zielspalte in der Mitte. Zu tief: links der Mitte, zu hoch: rechts davon.
// Nadel: eine Spalte aus LEDs wandert; bei Treffer leuchten Mittelspalte und Mittelzeile grün.
// Strobe: rote LEDs füllen von der Mitte zur Seite, dazu laufen diagonale Segmente; je näher am Ton, desto langsamer.
export const SINGLE_COLS = 31, SINGLE_ROWS = 11;
const CC = 9, MID_ROW = 5, CENTS_PER_COL = 6.25;

/**
 * @param {import('./needle-model.js').Needle} n
 * @param {{ strobe: boolean, label: string | null }} opts label: Notenname (z. B. "F#" oder "H"), null solange keiner da ist
 */
export function singleScene(n, { strobe, label }) {
  const dots = [], L = n.level, live = L > .03 && n.note != null;
  for (let r = 0; r < SINGLE_ROWS; r++) for (let c = 0; c < SINGLE_COLS; c++) dots.push(dim(c, r));
  const dev = clamp(n.disp / CENTS_PER_COL, -8, 8), nc = CC + Math.round(dev), closeness = 1 - Math.min(1, Math.abs(n.disp) / 50);
  [[CC - 1, 0], [CC, 0], [CC + 1, 0], [CC, 1]].forEach(([c, r]) => dots.push(lit(c, r, GREEN, live ? .9 : .4))); // Pfeil oben
  [[CC, 9], [CC - 1, 10], [CC, 10], [CC + 1, 10]].forEach(([c, r]) => dots.push(lit(c, r, GREEN, .12)));       // Pfeil unten
  if (!live) return dots;
  const span = (a, b, f) => { for (let i = a; i <= b; i++) f(i); };
  if (!strobe) {
    if (n.ok) { span(1, 17, c => dots.push(lit(c, MID_ROW, GREEN, L * (.25 + .45 * (1 - Math.abs(c - CC) / 8))))); span(2, 8, r => dots.push(lit(CC, r, GREEN, L))); }
    else span(2, 8, r => dots.push(lit(nc, r, RED, L * (.55 + .45 * closeness))));
  } else {
    span(2, 8, r => dots.push(lit(CC, r, GREEN, L * (n.ok ? 1 : .7))));
    if (!n.ok) {
      const a = Math.min(CC, nc), b = Math.max(CC, nc), wave = (c, r) => Math.sin(n.phase + c * 1.1 + r * .75);
      span(a, b, c => { if (c !== CC) span(2, 8, r => dots.push(lit(c, r, RED, L * (wave(c, r) > .1 ? .35 + .55 * Math.min(1, Math.abs(dev) / 4) : .08)))); });
      span(1, 17, c => { if (c < a || c > b) span(2, 8, r => { if (wave(c, r) > .55) dots.push(lit(c, r, GREEN, L * .14)); }); }); // schwache Segmente außerhalb
    } else span(1, 17, c => { if (c !== CC) dots.push(lit(c, MID_ROW, GREEN, L * .35)); });
  }
  if (label) {
    const la = L * (.55 + .45 * Math.min(1, n.amp)), accidental = label.length > 1 ? (/[#♯]/.test(label[1]) ? '#' : 'b') : '';
    glyphDots(LETTERS[label[0]], 19, 2).forEach(([c, r]) => dots.push(lit(c, r, RED, la)));
    if (accidental) glyphDots(ACCIDENTALS[accidental], 25, 2).forEach(([c, r]) => dots.push(lit(c, r, RED, la)));
  }
  return dots;
}
