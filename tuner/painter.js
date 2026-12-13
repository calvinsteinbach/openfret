// Stimmgerät: Punkte einer Szene auf eine Zeichenfläche (Canvas) malen. Ändert nur die Zeichenfläche.
const WHITE_DIM = 'rgba(255,255,255,.1)';

/** Zeichenfläche auf die Größe bringen (scharf auf Displays mit hoher Auflösung, höchstens zweifach) und den Kontext vorbereiten */
function prepare(canvas, w, h) {
  const d = Math.min(2, window.devicePixelRatio || 1);
  canvas.style.height = h + 'px';
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
  const g = canvas.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
  return g;
}
function dot(g, x, y, radius, col, a, glow) {
  g.beginPath(); g.arc(x, y, radius, 0, 7);
  if (col && a > .02) { g.shadowColor = col; g.shadowBlur = glow; g.fillStyle = col; g.globalAlpha = Math.min(1, a); }
  else { g.shadowBlur = 0; g.fillStyle = WHITE_DIM; g.globalAlpha = 1; }
  g.fill(); g.shadowBlur = 0; g.globalAlpha = 1;
}

/** Polyphonic: quadratische Punkte. Gibt den Abstand der Punkte zurück (für die Ausrichtung der Spalten darunter). */
export function paintPoly(canvas, { cols, rows, dots }) {
  const w = canvas.clientWidth || 320, pitch = w / cols, g = prepare(canvas, w, pitch * rows);
  for (const { c, r, col, a } of dots) dot(g, (c + .5) * pitch, (r + .5) * pitch, pitch * .27, col, a, pitch * .6);
  return pitch;
}

/** Chromatic: Punkte 1 : 1,25 hoch, Größe und Glühen folgen der Helligkeit */
export function paintSingle(canvas, dots, cols, rows) {
  const w = canvas.clientWidth || 340, px = w / cols, py = px * 1.25, g = prepare(canvas, w, py * rows);
  for (const { c, r, col, a } of dots) dot(g, (c + .5) * px, (r + .5) * py, px * (.22 + .08 * Math.min(1, a)), col, a, px * (.15 + .7 * a));
}
