// Vergleicht zwei Spuren Schritt für Schritt, Feld für Feld. Aufruf: node compare-steps.mjs <Referenz.json> <Spur.json>
import { readFileSync } from 'node:fs';
const [a, b] = process.argv.slice(2).map(f => JSON.parse(readFileSync(f, 'utf8')));
let diffs = 0;
for (let i = 0; i < Math.max(a.length, b.length); i++) {
  const x = a[i] || {}, y = b[i] || {};
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
    if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) { diffs++; console.log(`#${i} ${x.label || y.label} · ${k}: ${JSON.stringify(x[k])}  ≠  ${JSON.stringify(y[k])}`); }
  }
}
console.log(diffs ? diffs + ' Abweichungen' : 'identisch');
process.exit(diffs ? 1 : 0);
