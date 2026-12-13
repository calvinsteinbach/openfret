import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSong, songChords } from '../../public/music.js';
import { chordLineHtml, chordPositionHtml, chordSheetHtml, documentHtml, headerHtml, linesHtml, menuHtml, metaHtml, songBodyHtml, stripHtml, toolsHtml } from '../../public/song/html.js';
import { createSpelling } from '../../public/song/spelling.js';

const spell = createSpelling({ keyRoot: 0, german: false, germanIn: false });
const none = { transpose: 0, capo: 0, speed: 3, font: 16, chords: true };
const show = t => t;
const count = (s, re) => (s.match(re) || []).length;

test('Zeilen: Strophe, Refrain mit Rahmen, Verweis auf den Refrain, Kommentar, Text', () => {
  const p = parseSong('{comment: Hinweis}\n{start_of_chorus: Refrain}\n[C]la\n{end_of_chorus}\n{chorus}\nNur Text');
  const h = linesHtml(p.lines, show);
  assert.ok(h.includes('<div class="cm">Hinweis</div>'));
  assert.ok(h.includes('<div class="sec">Refrain</div><div class="chorus"><div class="il">'));
  assert.equal(count(h, /<div class="chorus">/g), 1); assert.equal(count(h, /<\/div><div class="sec">/g) >= 1, true);
  assert.ok(h.includes('<div class="ln">Nur Text</div>'));
});
test('Zeilen: ein offener Refrain wird am Ende, bei einer Leerzeile und bei einem neuen Abschnitt geschlossen', () => {
  const open = (t) => { const h = linesHtml(parseSong(t).lines, show); return [count(h, /<div class="chorus">/g), count(h, /<\/div>/g)]; };
  const [o1, c1] = open('{start_of_chorus}\n[C]la'); assert.equal(o1, 1); assert.ok(c1 >= 2); // il + chorus
  const h2 = linesHtml(parseSong('{start_of_chorus}\n[C]la\n\nText').lines, show);
  assert.ok(h2.indexOf('</div><div class="ln"></div>') > h2.indexOf('chorus'));
  const h3 = linesHtml(parseSong('{start_of_chorus}\n[C]la\n{start_of_verse: V}\nx').lines, show);
  assert.ok(h3.indexOf('<div class="sec">V</div>') > h3.lastIndexOf('</div>', h3.indexOf('<div class="sec">V')) - 1);
  assert.equal(count(h3, /<div class="chorus">/g), 1);
});
test('Zeilen: aufeinanderfolgende Tabulatur-Zeilen werden ein Block, getrennt durch andere Zeilen zu zwei', () => {
  const p = parseSong('{start_of_tab}\ne|--0--|\nB|--1--|\n{end_of_tab}\nText\n{start_of_tab}\ne|--3--|\n{end_of_tab}');
  const h = linesHtml(p.lines, show);
  assert.equal(count(h, /<div class="tabblock">/g), 2);
  assert.ok(h.includes('<pre class="tab">e|--0--|\nB|--1--|</pre>'));
});
test('Zeilen: Akkorde über dem Text und reine Akkordzeilen', () => {
  const pair = linesHtml(parseSong('Am       G\nText darunter').lines, show);
  assert.ok(pair.startsWith('<div class="pair"><span class="pc">') && pair.includes('<span class="pt">Text darunter</span>'));
  const only = linesHtml(parseSong('Am  G  F  C\n\nText').lines, show);
  assert.ok(only.includes('<div class="pair"><span class="pc">') && !only.split('</div>')[0].includes('class="pt"'));
});
test('Akkordzeile: Abstände bleiben erhalten, Akkorde antippbar, Fremdes unverändert', () => {
  assert.equal(chordLineHtml('Am     G', show), '<span data-c="Am">Am</span>     <span data-c="G">G</span>');
  assert.equal(chordLineHtml('Am  x  G', show), '<span data-c="Am">Am</span>  x  <span data-c="G">G</span>');
  assert.equal(chordLineHtml('(Am)', show), '<span data-c="Am">(Am)</span>'); // Klammern gehören zur Spanne, der Akkord darin zum Antippen
  assert.equal(chordLineHtml('Am  G', t => t === 'Am' ? 'Bm' : 'A').replace(/<[^>]+>/g, ''), 'Bm  A');
  assert.equal(chordLineHtml('<b>', show), '&lt;b&gt;');
});
test('Eingebettete Akkorde: Akkord über dem ersten Wort seines Abschnitts, Leerraum bei Akkord ohne Text', () => {
  const h = linesHtml(parseSong('[Am]Hallo Welt [G]').lines, show);
  assert.ok(h.includes('<span class="w"><span class="c" data-c="Am">Am</span><span class="t">Hallo </span></span>'));
  assert.ok(h.includes('<span class="w"><span class="c"></span><span class="t">Welt </span></span>'));
  assert.ok(h.includes('<span class="w"><span class="c" data-c="G">G</span><span class="t"> </span></span>'));
});
test('Eingebettete Akkorde werden angezeigt wie eingestellt, Nicht-Akkorde bleiben stehen', () => {
  const h = linesHtml(parseSong('[Am]a [N.C.]b').lines, t => t.toUpperCase());
  assert.ok(h.includes('>AM</span>') && h.includes('>N.C.</span>'));
});

test('Kopfzeile: Tonart transponiert, Capo mit gegriffenem Akkord, Takt und Tempo', () => {
  assert.equal(metaHtml({}, undefined, none, spell), '');
  assert.equal(metaHtml({ key: 'C' }, 'Am', { ...none, transpose: 2 }, spell), '<div class="meta">Tonart D</div>');
  assert.equal(metaHtml({}, 'G', none, spell), '<div class="meta">Tonart G</div>'); // ohne Tonart: der erste Akkord
  assert.equal(metaHtml({ key: 'C', time: '3/4', tempo: 90 }, undefined, { ...none, capo: 2 }, spell), '<div class="meta">Tonart C · Capo 2, gegriffen wie Bb · 3/4-Takt · 90 BPM</div>');
  assert.ok(metaHtml({ key: 'C', time: '3/4', tempo: 90 }, undefined, none, spell).endsWith('3/4-Takt · 90 BPM</div>'));
});
test('Akkordstreifen: Griffbild oder "kein Griff"', () => {
  const h = stripHtml(['Am', 'X7'], none, spell, c => c === 'Am' ? '<svg></svg>' : null);
  assert.ok(h.includes('<div class="ch" data-c="Am"><b>Am</b><svg></svg></div>'));
  assert.ok(h.includes('<div class="ch miss" data-c="X7"><b>X7</b><div class="small mut" style="width:70px;padding:20px 0">kein Griff</div></div>'));
});
test('Ganzer Text: Kopf, Streifen und Zeilen in dieser Reihenfolge; Hinweis bei leerem Song', () => {
  const parsed = parseSong('{key: C}\n[C]la\n[G]li'), chords = songChords(parsed);
  const h = songBodyHtml({ parsed, chords, st: none, spell, picture: () => null });
  assert.ok(h.indexOf('class="meta"') < h.indexOf('class="strip"') && h.indexOf('class="strip"') < h.indexOf('class="il"'));
  const empty = parseSong('');
  assert.ok(songBodyHtml({ parsed: empty, chords: [], st: none, spell, picture: () => null }).includes('Noch kein Text.'));
  assert.ok(!songBodyHtml({ parsed, chords, st: none, spell, picture: () => null }).includes('Noch kein Text.'));
  const noChords = songBodyHtml({ parsed: parseSong('Nur Text'), chords: [], st: none, spell, picture: () => null });
  assert.ok(!noChords.includes('class="strip"'));
});
test('Ganzer Text: Anzeige folgt Transponieren', () => {
  const parsed = parseSong('[C]la'), chords = songChords(parsed);
  assert.ok(songBodyHtml({ parsed, chords, st: { ...none, transpose: 2 }, spell, picture: () => null }).includes('<b>D</b>'));
});

test('Werkzeugleiste: Zustände und Beschriftungen', () => {
  const off = toolsHtml(none, false), on = toolsHtml({ ...none, transpose: 2, capo: 3 }, true);
  assert.equal(count(off, /class="tg on"/g), 0); assert.equal(count(off, /class="tg"/g), 3);
  assert.equal(count(on, /class="tg on"/g), 3);
  assert.ok(on.includes('Ton<b>+2</b>') && on.includes('Capo<b>3</b>') && off.includes('Capo<b>aus</b>') && off.includes('Scroll<b>3</b>'));
  assert.ok(toolsHtml({ ...none, transpose: -2 }, false).includes('Ton<b>-2</b>'));
  assert.notEqual(off.match(/data-a="s"[^>]*>(.*?)<\/button>/)[1], on.match(/data-a="s"[^>]*>(.*?)<\/button>/)[1]); // Play oder Pause
});
test('Kopfzeile des Songs: Bearbeiten nur bei Text-Songs, Titel maskiert', () => {
  assert.ok(headerHtml({ title: 'A', artist: 'B' }, true).includes('id="ed"'));
  assert.ok(!headerHtml({ title: 'A' }, false).includes('id="ed"'));
  const h = headerHtml({ title: '<x>', artist: '&' }, true);
  assert.ok(h.includes('&lt;x&gt;<small>&amp;</small>'));
  assert.notEqual(headerHtml({ title: 'A', fav: true }, true), headerHtml({ title: 'A', fav: false }, true));
});
test('Dokument: PDF mit Link und Seiten-Platz, Bild mit Beschreibung', () => {
  const pdf = documentHtml('pdf', { url: 'blob:x', fileName: 'a<b>.pdf', title: 'T' });
  assert.ok(pdf.includes('href="blob:x"') && pdf.includes('id="pdfp"') && pdf.includes('a&lt;b&gt;.pdf'));
  assert.equal(documentHtml('image', { url: 'blob:y', fileName: 'x', title: 'Bild "1"' }), '<img class="imgdoc" src="blob:y" alt="Bild &quot;1&quot;">');
});
test('Akkord-Blatt: Titel, Instrument, Blättern nur wo möglich', () => {
  assert.ok(chordSheetHtml('Am', 'Gitarre').includes('<h3 class="grow">Am</h3><span class="mut small">Gitarre</span>'));
  const first = chordPositionHtml({ svg: '<svg/>', index: 0, count: 3 }), last = chordPositionHtml({ svg: '<svg/>', index: 2, count: 3 }), only = chordPositionHtml({ svg: '<svg/>', index: 0, count: 1 });
  assert.ok(first.includes('id="pv" disabled') && !first.includes('id="nx" disabled') && first.includes('Griff 1 von 3'));
  assert.ok(!last.includes('id="pv" disabled') && last.includes('id="nx" disabled') && last.includes('Griff 3 von 3'));
  assert.ok(only.includes('id="pv" disabled') && only.includes('id="nx" disabled'));
  assert.ok(first.includes('id="pl"'));
});
test('Menü: Anzeige-Einstellungen nur mit offenem Song, Einträge nach Art des Songs', () => {
  const song = { title: 'T', kind: 'chordpro' }, view = { fs: 18, inst: 'ukulele', chords: false };
  const withView = menuHtml(song, view), without = menuHtml(song, null);
  assert.ok(withView.includes('id="m-fs"') && withView.includes('>18<') && !without.includes('id="m-fs"'));
  assert.ok(withView.includes('data-sa="iu" class="on"') && withView.includes('data-sa="ig" class=""') && withView.includes('aria-checked="false"'));
  assert.ok(withView.includes('id="m-ex"') && withView.includes('id="m-pr"'));
  assert.ok(!menuHtml({ title: 'P', kind: 'pdf' }, null).includes('id="m-ex"'));
  assert.ok(menuHtml(song, null).includes('Song löschen') && !menuHtml(song, null).includes('Startsong ausblenden'));
  const builtin = menuHtml({ title: 'B', kind: 'chordpro', builtin: true, updatedAt: 5 }, null);
  assert.ok(builtin.includes('Startsong ausblenden') && builtin.includes('id="m-rs"') && !builtin.includes('id="m-sw"'));
  assert.ok(!menuHtml({ title: 'B', kind: 'chordpro', builtin: true }, null).includes('id="m-rs"'));
  assert.ok(menuHtml({ title: '<b>' }, null).includes('&lt;b&gt;'));
});

test('Zeilen: das Ende eines Refrains schließt ihn, auch wenn gleich Text folgt', () => {
  const h = linesHtml(parseSong('{start_of_chorus}\n[C]la\n{end_of_chorus}\nDanach').lines, show);
  assert.ok(h.includes('</span></div></div><div class="ln">Danach</div>')); // erst die Zeile, dann der Refrain zu, dann der Text
  assert.equal(count(h, /<div class="chorus">/g), 1);
  assert.equal(count(h, /<div/g), count(h, /<\/div>/g)); // alles geschlossen
});
