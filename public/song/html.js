// Song-Ansicht: HTML als reine Funktionen (kein DOM-Zugriff).
import { I } from '../icons.js';
import { isChord } from '../music.js';
import { esc } from '../util.js';

/** Die Kopfzeile: Zurück, Titel mit Interpret, Favorit, Bearbeiten (nur bei Text-Songs), Menü */
export const headerHtml = (s, editable) => `<button class="btn icon ghost" id="bk" aria-label="Zurück">${I.back}</button>
    <h1>${esc(s.title)}<small>${esc(s.artist || '')}</small></h1>
    <button class="btn icon ghost" id="fav" aria-label="Favorit">${s.fav ? I.starOn : I.star}</button>
    ${editable ? `<button class="btn icon ghost" id="ed" aria-label="Bearbeiten">${I.edit}</button>` : ''}
    <button class="btn icon ghost" id="mn" aria-label="Mehr">${I.dots}</button>`;
export const favoriteIcon = fav => (fav ? I.starOn : I.star);

/** Die Werkzeugleiste: Tonhöhe, Capo, Auto-Scroll. `scrolling` sagt, ob der Auto-Scroll läuft. */
export const toolsHtml = (st, scrolling) => `
      <div class="tg${st.transpose ? ' on' : ''}"><button data-a="t-" aria-label="Tiefer">−</button><div class="v">Ton<b>${st.transpose > 0 ? '+' : ''}${st.transpose}</b></div><button data-a="t+" aria-label="Höher">+</button></div>
      <div class="tg${st.capo ? ' on' : ''}"><button data-a="c-" aria-label="Capo tiefer">−</button><div class="v">Capo<b>${st.capo || 'aus'}</b></div><button data-a="c+" aria-label="Capo höher">+</button></div>
      <div class="tg${scrolling ? ' on' : ''}"><button data-a="s" aria-label="Auto-Scroll">${scrolling ? I.pause : I.play}</button><div class="v">Scroll<b>${st.speed}</b></div><button data-a="s-" aria-label="Langsamer">−</button><button data-a="s+" aria-label="Schneller">+</button></div>`;

/** Eine Zeile mit Akkorden über dem Text in Akkord-Spannen. `show` übersetzt einen Akkord für die Anzeige. */
export function chordLineHtml(line, show) {
  let out = '', col = 0; const re = /\S+/g; let m;
  while ((m = re.exec(line))) {
    const raw = m[0], core = raw.replace(/^[(\[]|[)\],]$/g, '');
    const isC = isChord(core.replace(/\*$/, ''));
    const t = isC ? raw.replace(core, show(core)) : raw;
    const pad = Math.max(m.index - col, col ? 1 : 0);
    out += ' '.repeat(pad) + (isC ? `<span data-c="${esc(core)}">${esc(t)}</span>` : esc(t));
    col += pad + t.length;
  }
  return out;
}

/** Eine Zeile mit eingebetteten Akkorden: je Wort eine Spalte, der Akkord steht über dem ersten Wort seines Abschnitts */
function inlineHtml(segs, show) {
  let h = '<div class="il">';
  for (const sg of segs) {
    const words = sg.text.split(/(?<=\s)/);
    const ch = sg.chord != null ? (isChord(sg.chord.replace(/\*$/, '')) ? show(sg.chord) : sg.chord) : '';
    if (!words.length || (words.length === 1 && !words[0])) { h += `<span class="w"><span class="c" data-c="${esc(sg.chord || '')}">${esc(ch)}</span><span class="t"> </span></span>`; continue; }
    words.forEach((w, i) => { h += `<span class="w"><span class="c"${i === 0 && sg.chord ? ` data-c="${esc(sg.chord)}"` : ''}>${i === 0 ? esc(ch) : ''}</span><span class="t">${esc(w)}</span></span>`; });
  }
  return h + '</div>';
}

/** Alle Zeilen des Songs. Refrains und Tabulatur-Blöcke werden zusammengefasst. */
export function linesHtml(lines, show) {
  let h = '', inChorus = false, tabs = [];
  const flushTabs = () => { if (tabs.length) { h += `<div class="tabblock"><pre class="tab">${esc(tabs.join('\n'))}</pre></div>`; tabs = []; } };
  const closeChorus = () => { if (inChorus) { h += '</div>'; inChorus = false; } };
  for (const l of lines) {
    if (l.type !== 'tab') flushTabs();
    switch (l.type) {
      case 'tab': tabs.push(l.text); break;
      case 'section':
        if (l.ref) { h += `<div class="sec">${esc(l.text)}</div>`; break; }
        closeChorus(); inChorus = !!l.chorus;
        h += `<div class="sec">${esc(l.text)}</div>`;
        if (inChorus) h += '<div class="chorus">';
        break;
      case 'end': closeChorus(); break;
      case 'empty': closeChorus(); h += '<div class="ln"></div>'; break;
      case 'comment': h += `<div class="cm">${esc(l.text)}</div>`; break;
      case 'text': h += `<div class="ln">${esc(l.text)}</div>`; break;
      case 'inline': h += inlineHtml(l.segs, show); break;
      case 'pair': case 'chords':
        h += `<div class="pair"><span class="pc">${chordLineHtml(l.chords, show)}</span>${l.type === 'pair' ? `<span class="pt">${esc(l.text)}</span>` : ''}</div>`;
        break;
    }
  }
  flushTabs(); closeChorus();
  return h;
}

/** Die Zeile über dem Text: Tonart, Capo, Takt, Tempo. Leer, wenn der Song nichts davon sagt. */
export function metaHtml(meta, firstChord, st, spell) {
  const parts = [], k0 = meta.key || firstChord;
  if (k0) parts.push('Tonart ' + spell.keyName(k0, st));
  if (st.capo && k0) parts.push(`Capo ${st.capo}, gegriffen wie ${spell.show(k0, st)}`);
  if (meta.time) parts.push(meta.time + '-Takt');
  if (meta.tempo) parts.push(meta.tempo + ' BPM');
  return parts.length ? `<div class="meta">${esc(parts.join(' · '))}</div>` : '';
}

/** Der Streifen mit den Griffbildern aller Akkorde. `picture(token)` liefert das Bild oder null, wenn es keinen Griff gibt. */
export function stripHtml(chords, st, spell, picture) {
  return '<div class="strip">' + chords.map(c => {
    const pic = picture(c);
    return `<div class="ch${pic ? '' : ' miss'}" data-c="${esc(c)}"><b>${esc(spell.show(c, st))}</b>${pic ?? '<div class="small mut" style="width:70px;padding:20px 0">kein Griff</div>'}</div>`;
  }).join('') + '</div>';
}

/**
 * Der ganze Text samt Kopf.
 * @param {{ parsed: any, chords: string[], st: object, spell: object, picture: (token: string) => string | null }} p
 */
export function songBodyHtml({ parsed, chords, st, spell, picture }) {
  let h = metaHtml(parsed.meta, chords[0], st, spell);
  if (chords.length) h += stripHtml(chords, st, spell, picture);
  h += linesHtml(parsed.lines, tok => spell.show(tok, st));
  if (!parsed.lines.some(l => l.type !== 'empty')) h += `<p class="empty">Noch kein Text. Über den Stift oben kannst du Akkorde oder Tabs eintragen.</p>`;
  return h;
}

/** Ein PDF (die Seiten werden nachgeladen) oder ein Bild */
export const documentHtml = (kind, { url, fileName, title }) => kind === 'pdf'
  ? `<div class="row" style="margin:12px 0"><a class="btn sm" href="${url}" target="_blank" rel="noopener">PDF groß öffnen</a><span class="mut small">${esc(fileName)}</span></div><div class="pdfpages" id="pdfp"><p class="mut small">Lade Seiten …</p></div>`
  : `<img class="imgdoc" src="${url}" alt="${esc(title)}">`;

/** Rahmen des Akkord-Blatts */
export const chordSheetHtml = (label, instrumentName) => `<div class="row"><h3 class="grow">${esc(label)}</h3><span class="mut small">${instrumentName}</span><button class="btn ghost sm" data-close>Schließen</button></div><div id="cs"></div>`;
export const noChordPictureHtml = '<p class="empty">Für diesen Akkord habe ich kein Griffbild.</p>';
/** Ein Griff im Akkord-Blatt mit Blättern und Anhören. `svg` ist das Griffbild. */
export const chordPositionHtml = ({ svg, index, count }) => `<div style="padding:10px 0">${svg}</div>
        <div class="row"><button class="btn" id="pv" ${index ? '' : 'disabled'}>‹</button><div class="grow" style="text-align:center" class="mut">Griff ${index + 1} von ${count}</div><button class="btn" id="nx" ${index < count - 1 ? '' : 'disabled'}>›</button></div>
        <button class="btn pri" id="pl" style="width:100%;margin-top:10px">${I.sound} Anhören</button>`;

/**
 * Das Menü. `view` zeigt Schrift, Instrument und Akkord-Schalter (nur bei offenem ChordPro-Song), sonst null.
 * @param {{ title: string, kind?: string, builtin?: boolean, updatedAt?: number }} s
 * @param {{ fs: number, inst: string, chords: boolean } | null} view
 */
export const menuHtml = (s, view) => `<div class="row"><h3 class="grow" style="color:var(--os-color-text-primary);font-size:20px">${esc(s.title)}</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    ${view ? `<div class="card" style="margin-top:10px"><ul class="list">
      <li class="set"><div class="l">Schriftgröße</div><div class="row" style="gap:6px"><button class="btn sm" data-sa="f-">A−</button><span class="num" id="m-fs" style="min-width:28px;text-align:center">${view.fs}</span><button class="btn sm" data-sa="f+">A+</button></div></li>
      <li class="set"><div class="l">Instrument</div><div class="seg" id="m-in"><button data-sa="ig" class="${view.inst === 'guitar' ? 'on' : ''}">Gitarre</button><button data-sa="iu" class="${view.inst === 'ukulele' ? 'on' : ''}">Ukulele</button></div></li>
      <li class="set"><div class="l">Akkorde anzeigen</div><button class="sw${view.chords ? ' on' : ''}" id="m-hc" data-sa="hc" role="switch" aria-checked="${view.chords}" aria-label="Akkorde anzeigen"><i></i></button></li></ul></div>` : ''}
    <ul class="list" style="margin-top:8px">
      <li><a class="item" id="m-tr">Backing Track hinzufügen</a></li>
      ${s.builtin ? '' : '<li><a class="item" id="m-sw">Titel und Interpret tauschen</a></li>'}
      ${s.kind === 'chordpro' ? '<li><a class="item" id="m-ex">Als ChordPro-Datei sichern</a></li><li><a class="item" id="m-pr">Drucken</a></li>' : ''}
      ${s.builtin && s.updatedAt ? '<li><a class="item" id="m-rs">Auf Original zurücksetzen</a></li>' : ''}
      <li><a class="item" id="m-del" style="color:var(--os-color-danger)">${s.builtin ? 'Startsong ausblenden' : 'Song löschen'}</a></li>
    </ul>`;
