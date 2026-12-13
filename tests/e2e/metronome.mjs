// Verhaltenstest für die Metronom-Ansicht in einem echten Chromium (headless), ohne Zusatzpakete.
// Bedient alle Einstellungen (Tempo, Tippen, Taktart, Gruppen, Betonung, Unterteilung, Trainer, stumme Takte, Start/Stopp)
// und schreibt nach jedem Schritt Anzeige, Fingerabdruck des HTML und gespeicherte Einstellungen als JSON.
// Aufruf: node tests/e2e/metronome.mjs <Ordner mit der App> <Port> <Ausgabe.json>. Ablauf siehe run.mjs.
import { writeFileSync } from 'node:fs';
import { PAGE_HELPERS, launch, sleep } from './harness.mjs';

const [root, port, outFile] = process.argv.slice(2);
const { ev, errors, close } = await launch({ root, port });
await ev(PAGE_HELPERS);

const pageHash = `const hs = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);`;
const trace = [];
const observe = async (label) => {
  const r = await ev(`(() => { ${pageHash}
    const main = document.querySelector('#main'); const html = main.innerHTML.replace(/ lit/g, '');
    const sh = document.querySelector('.sheet'); const shtml = sh ? sh.innerHTML : '';
    const st = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /settings|openfret/i.test(k) && localStorage.getItem(k).includes('metro')) || '') || '{}');
    return { main: hs(html), sheet: hs(shtml), bpm: document.querySelector('#bpm')?.textContent, mu: document.querySelector('#mu')?.textContent, bn: document.querySelector('#bn')?.textContent.trim(),
      status: (document.querySelector('#mst')?.textContent || '').replace(/\d+/g, '#'), btn: document.querySelector('#ss')?.textContent, sl: document.querySelector('#sl')?.value,
      acc: [...document.querySelectorAll('#bt .mp')].map(b => b.className.replace(/ lit/g, '').slice(-2) + b.getAttribute('aria-label').slice(-6)).join(','),
      metro: JSON.stringify(st.metro || null) + '|' + st.bpm + '|' + st.beats + '|' + st.sub }; })()`);
  trace.push({ label, ...r });
};
const step = async (label, js, wait = 150) => { try { await ev(`(() => { const t = window.__t; ${js} })()`); } catch (e) { errors.push('STEP ' + label + ': ' + e.message); } await sleep(wait); await observe(label); };

await ev(`location.hash = '#/metronome'`); await sleep(1500); await observe('öffnen');
await step('BPM-Feld', `t.click('#bpm'); const i = document.querySelector('input.bpmin'); i.value = 101; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));`);
await step('+5', `t.click('[data-d="5"]')`);
await step('−1', `t.click('[data-d="-1"]')`);
await step('−5', `t.click('[data-d="-5"]')`);
await step('Regler 133', `t.setv('#sl', 133, 'input')`);
await step('Regler 5 (Grenze)', `t.setv('#sl', 5, 'input')`);
await step('BPM-Feld 999', `t.click('#bpm'); const i = document.querySelector('input.bpmin'); i.value = 999; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));`);
await step('BPM-Feld Escape', `t.click('#bpm'); const i = document.querySelector('input.bpmin'); i.value = 55; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));`);
await step('TAP 4x', `let n = 1000; const real = performance.now.bind(performance); performance.now = () => n; for (let k = 0; k < 4; k++) { t.click('#tap'); n += 600; } performance.now = real;`);
await step('Impuls antippen', `t.click('.mp[data-p="1"]')`);
await step('Impuls 2x', `t.click('.mp[data-p="1"]'); t.click('.mp[data-p="2"]'); t.click('.mp[data-p="2"]')`);
await step('Taktart-Blatt', `t.click('#ts')`);
await step('Taktart 6/8', `t.click('[data-sg="6/8"]')`);
await step('Gruppen', `const g = document.querySelectorAll('#gr .chip'); if (g[1]) g[1].click();`);
await step('Taktart-Blatt 7/8', `t.click('#ts'); t.click('[data-sg="7/8"]')`);
await step('Gruppen 7/8', `const g = document.querySelectorAll('#gr .chip'); if (g[2]) g[2].click();`);
await step('Taktart eigene +', `t.click('#ts'); document.querySelector('.sheet [data-st="sn+"]').click()`);
await step('Taktart eigene Nenner 16', `t.click('#ts'); document.querySelector('.sheet #sd [data-d="16"]').click()`);
await step('Taktart 4/4', `t.click('#ts'); t.click('[data-sg="4/4"]')`);
await step('Unterteilung 1/8', `t.click('#sb [data-v="2"]')`);
await step('Unterteilung Triole', `t.click('#sb [data-v="3"]')`);
await step('Swing', `t.click('#sb [data-v="sw"]')`);
await step('Unterteilung Aus', `t.click('#sb [data-v="1"]')`);
await step('Vorzähler 2', `t.click('#ci [data-v="2"]')`);
await step('Klang', `t.setv('#so', 'wood', 'change')`);
await step('Lautstärke', `t.setv('#vo', 0.35, 'input')`);
await step('Trainer an', `t.click('#trs')`);
await step('Trainer Schritt +', `t.click('[data-st="trs+"]'); t.click('[data-st="trs+"]')`);
await step('Trainer Schritt −−', `for (let k = 0; k < 8; k++) t.click('[data-st="trs-"]')`);
await step('Trainer alle +', `t.click('[data-st="tre+"]')`);
await step('Trainer Ziel +', `t.click('[data-st="trt+"]'); t.click('[data-st="trt+"]')`);
await step('Stumm an', `t.click('#mus')`);
await step('Stumm Takte', `t.click('[data-st="mup+"]'); t.click('[data-st="mum+"]'); t.click('[data-st="mum+"]')`);
await step('Stumm Grenze', `for (let k = 0; k < 20; k++) t.click('[data-st="mup+"]')`);
await step('Start', `t.click('#ss')`, 3200);
await step('läuft: Tempo +5', `t.click('[data-d="5"]')`, 400);
await step('Stopp', `t.click('#ss')`);
await step('Trainer aus, Stumm aus', `t.click('#trs'); t.click('#mus')`);
await step('Start ohne Trainer', `t.click('#ss')`, 1500);
await ev(`location.hash = '#/tuner'`); await sleep(900); await observe('Stimmgerät (läuft weiter)');
await ev(`location.hash = '#/metronome'`); await sleep(900); await observe('zurück');
await step('Stopp 2', `t.click('#ss')`);
await ev(`location.reload()`); await sleep(2500);
await ev(`location.hash = '#/metronome'`); await sleep(1200); await observe('nach Neuladen');
trace.push({ errors });
writeFileSync(outFile, JSON.stringify(trace, null, 1));
console.log('Schritte:', trace.length - 1, 'Fehler:', errors.length, errors.slice(0, 4));
close(); process.exit(0);
