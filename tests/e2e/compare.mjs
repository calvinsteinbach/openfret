// Vergleicht zwei Aufzeichnungen des Player-Tests. Zeitangaben bei laufender Wiedergabe gelten auf eine Sekunde genau.
import { readFileSync } from 'node:fs';
const norm = s => s.replace(/11[89]\.\d/g, '119.0'); // TAP-Tempo hängt an der Klickzeit im Test
const [a, b] = process.argv.slice(2).map(f => JSON.parse(norm(readFileSync(f, 'utf8'))));
let diffs = 0;
for (let i = 0; i < Math.max(a.length, b.length); i++) {
  const x = a[i] || {}, y = b[i] || {};
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
    // laufende Zeitangaben bei spielender Wiedergabe sind nicht exakt vergleichbar: nur grob (Sekunde) vergleichen
    const timey = ['cur', 'dt'].includes(k) && (x.icon === 'pause' || y.icon === 'pause' || x.icon === 'play');
    let xv = JSON.stringify(x[k]), yv = JSON.stringify(y[k]);
    if (timey && x[k] && y[k]) { const f = s => Math.round(parseFloat(String(s).split(':').pop()) + 60 * parseInt(s)); xv = f(x[k]) + ''; yv = f(y[k]) + ''; if (Math.abs(+xv - +yv) <= 1) continue; }
    if (xv !== yv) { diffs++; console.log(`#${i} ${x.label || y.label} · ${k}: ${xv}  ≠  ${yv}`); }
  }
}
console.log(diffs ? `${diffs} Abweichungen` : 'identisch (Zeitangaben auf ±1 s)');
process.exit(diffs ? 1 : 0);
