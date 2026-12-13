// Verhaltenstest für die Song-Ansicht in einem echten Chromium (headless), ohne Zusatzpakete.
// Öffnet einen ChordPro-Song mit allen Zeilenarten, bedient Transponieren, Capo, Auto-Scroll, Schrift, Instrument, Akkord-Blatt und Menü,
// dazu ein Bild und eine fehlende PDF-Datei. Pro Schritt: Fingerabdruck von Kopfzeile, Werkzeugleiste, Text und Blatt, Texte, gespeicherte Werte.
// Aufruf: node tests/e2e/song.mjs <Ordner mit der App> <Port> <Ausgabe.json>. Ablauf siehe run.mjs.
import { writeFileSync } from 'node:fs';
import { PAGE_HELPERS, launch, sleep } from './harness.mjs';

const [root, port, outFile] = process.argv.slice(2);
const { ev, errors, close } = await launch({ root, port });
await ev(PAGE_HELPERS);

const VERSE = `{start_of_verse: Strophe}
[Am]Hallo [G]Welt, wir [F]spielen [E7]heute
Wie geht es [Dm]dir und [H7]mir
{end_of_verse}
`;
const TEXT = `{title: Teststück}
{artist: Tester}
{key: Am}
{time: 4/4}
{tempo: 96}
{comment: Langsam beginnen}
${VERSE}
{start_of_chorus: Refrain}
[C]Lalala [G]lala [Am]la
{end_of_chorus}
{chorus}
Am       G        F
Das ist eine Akkordzeile
Nur Text ohne Akkorde

Am  G  F  C

{start_of_tab}
e|---0---3---|
B|---1---0---|
G|---0---0---|
{end_of_tab}
${Array(14).fill(VERSE).join('\n')}`;
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

await ev(`(async () => {
  const { storage: st } = await import('./bundle/core.js');
  await st.songs.put({ id: 't1', kind: 'chordpro', text: ${JSON.stringify(TEXT)}, title: 'Teststück', artist: 'Tester', createdAt: 1 });
  await st.songs.put({ id: 't2', kind: 'chordpro', text: '{title: Kapo}\\n{capo: 3}\\n[C]Eins [G]zwei', title: 'Kapo', artist: '', createdAt: 2 });
  await st.songs.put({ id: 't3', kind: 'image', fileId: 'img1', title: 'Bildsong', artist: '', createdAt: 3 });
  await st.songs.put({ id: 't4', kind: 'pdf', fileId: 'fehlt', title: 'Ohne Datei', artist: '', createdAt: 4 });
  await st.songs.put({ id: 't5', kind: 'chordpro', text: '', title: 'Leer', artist: '', createdAt: 5 });
  const bin = atob('${PNG}'), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
  await st.files.put({ id: 'img1', name: 'bild.png', type: 'image/png', size: u.length, blob: new Blob([u], { type: 'image/png' }) });
  window.__downloads = []; window.__prints = 0;
  window.print = () => { window.__prints++; };
  const real = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__downloads.push(this.download); else real.call(this); };
  return 1;
})()`);

const trace = [];
const observe = async (label) => {
  trace.push({ label, ...await ev(`(async () => {
    const hs = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7), q = s => document.querySelector(s), clean = s => s.replace(/blob:[^"']+/g, 'blob:X');
    const { storage: st } = await import('./bundle/core.js'), id = location.hash.split('/')[2], song = id ? await st.songs.get(decodeURIComponent(id)) : null, cfg = JSON.parse(localStorage.getItem('of:settings') || '{}');
    const sh = q('.sheet');
    return { hash: location.hash, top: hs(clean(q('#top')?.innerHTML || '')), tools: hs(q('#tools')?.innerHTML || ''), main: hs(clean(q('#main').innerHTML)), sheet: hs(sh ? sh.innerHTML : ''),
      tg: [...document.querySelectorAll('#tools .tg')].map(t => t.className.includes('on') + ':' + t.querySelector('.v')?.textContent).join(' | '),
      fs: q('#song')?.style.getPropertyValue('--fs'), nochords: q('#song')?.classList.contains('nochords'), scrolled: window.scrollY > 0,
      strip: [...document.querySelectorAll('.strip .ch')].map(c => c.querySelector('b').textContent + (c.className.includes('miss') ? '?' : '')).join(' '),
      meta: q('.meta')?.textContent, sheetTitle: sh?.querySelector('h3')?.textContent, sheetInfo: sh?.textContent.replace(/\\s+/g, ' ').slice(0, 120),
      saved: song && [song.transpose, song.capo, song.speed, song.instrument, song.fav, song.title, song.artist].join(),
      cfgFont: cfg.fontSize, downloads: window.__downloads.join(), prints: window.__prints, hasPlayer: !q('#player')?.hidden };
  })()`) });
};
const step = async (label, js, wait = 250) => {
  try { await ev(`(() => { const t = window.__t; ${js} })()`); } catch (e) { errors.push('STEP ' + label + ': ' + e.message); }
  await sleep(wait); await observe(label);
};
const go = async (label, hash) => { await ev(`location.hash = '${hash}'`); await sleep(900); await observe(label); };
const tool = a => `t.click('#tools [data-a="${a}"]')`;

await go('Song öffnen', '#/song/t1');
await step('Ton +', tool('t+')); await step('Ton +', tool('t+')); await step('Ton −', tool('t-'));
for (let i = 0; i < 12; i++) await ev(`document.querySelector('#tools [data-a="t-"]').click()`);
await observe('Ton −12 (Umbruch)');
for (let i = 0; i < 12; i++) await ev(`document.querySelector('#tools [data-a="t+"]').click()`);
await observe('Ton +12 (Umbruch)');
await step('Capo +', tool('c+')); await step('Capo +', tool('c+')); await step('Capo −', tool('c-'));
for (let i = 0; i < 14; i++) await ev(`document.querySelector('#tools [data-a="c+"]').click()`);
await observe('Capo bis Grenze');
for (let i = 0; i < 14; i++) await ev(`document.querySelector('#tools [data-a="c-"]').click()`);
await observe('Capo bis null');
await step('Tempo Scroll −', tool('s-')); await step('Tempo Scroll +', tool('s+'));
for (let i = 0; i < 12; i++) await ev(`document.querySelector('#tools [data-a="s+"]').click()`);
await observe('Scroll-Tempo Grenze');
await step('Auto-Scroll an', tool('s'), 1500); await step('Auto-Scroll aus', tool('s'), 200);
await step('Auto-Scroll an, Berührung stoppt', tool('s') , 600);
await step('Berührung', `document.querySelector('#song').dispatchEvent(new Event('touchstart', { bubbles: true }))`, 300);
await step('Akkord antippen (Zeile)', `t.click('#song .pair [data-c]')`);
await step('Akkord: nächster Griff', `t.click('.sheet #nx')`);
await step('Akkord: voriger Griff', `t.click('.sheet #pv')`);
await step('Akkord anhören', `t.click('.sheet #pl')`, 400);
await step('Blatt schließen', `t.click('.sheet [data-close]')`);
await step('Akkord antippen (Text)', `t.click('#song .il .c[data-c="G"]')`);
await step('Blatt schließen', `t.click('.sheet [data-close]')`);
await step('Akkord aus dem Streifen', `t.click('.strip .ch')`);
await step('Blatt schließen', `t.click('.sheet [data-close]')`);
await step('Menü öffnen', `t.click('#mn')`);
await step('Schrift größer', `t.click('.sheet [data-sa="f+"]')`); await step('Schrift kleiner', `t.click('.sheet [data-sa="f-"]'); t.click('.sheet [data-sa="f-"]')`);
await step('Instrument Ukulele', `t.click('.sheet [data-sa="iu"]')`);
await step('Akkorde aus', `t.click('.sheet [data-sa="hc"]')`);
await step('Akkorde an', `t.click('.sheet [data-sa="hc"]')`);
await step('Instrument Gitarre', `t.click('.sheet [data-sa="ig"]')`);
await step('Menü schließen', `t.click('.sheet [data-close]')`);
await step('Favorit', `t.click('#fav')`); await step('Favorit zurück', `t.click('#fav')`);
await step('Menü: ChordPro sichern', `t.click('#mn'); t.click('#m-ex')`);
await step('Menü: Drucken', `t.click('#mn'); t.click('#m-pr')`, 400);
await step('Menü: Titel tauschen', `t.click('#mn'); t.click('#m-sw')`, 700);
await step('Bearbeiten', `t.click('#ed')`, 700);
await go('Song mit Capo aus Datei', '#/song/t2');
await go('Bildsong', '#/song/t3');
await step('Menü beim Bildsong', `t.click('#mn')`); await step('Menü zu', `t.click('.sheet [data-close]')`);
await go('PDF ohne Datei', '#/song/t4');
await go('Leerer Song', '#/song/t5');
await go('Unbekannter Song', '#/song/gibtsnicht');
await go('Song öffnen (zweites Mal)', '#/song/t1');
await step('Menü: Song löschen', `t.click('#mn'); t.click('#m-del')`, 900);
await go('Songliste', '#/songs');
trace.push({ label: 'Konsole', errors });
writeFileSync(outFile, JSON.stringify(trace, null, 1));
console.log('Schritte:', trace.length - 1, 'Fehler:', errors.length, errors.slice(0, 4));
close(); process.exit(0);
