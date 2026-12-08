// Musiktheorie: Akkorde erkennen, transponieren, ChordPro und Text-Tabs einlesen.
'use strict';

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, H: 11 };

// Grundton lesen. Deutsche Schreibweise: H = B, B = Bb (nur wenn german = true).
export function parseRoot(s, german) {
  const m = /^([A-H])(#|b)?/.exec(s);
  if (!m) return null;
  const L = m[1], acc = m[2] || '';
  let pc = LETTER[L], flat = acc === 'b';
  if (L === 'B' && german) { pc = 10; flat = true; } // deutsch: B = Bb, auch "Bb" bleibt Bb
  else if (acc === '#') pc += 1;
  else if (acc === 'b') pc -= 1;
  return { pc: (pc + 12) % 12, len: m[0].length, flat };
}

const QUAL = /^(maj|min|m|M|dim|aug|sus|add|°|ø|\+|Δ|-|[0-9]|b|#|\(|\)|\/|alt|no)*/;
const CHORD_RE = /^[A-H](#|b)?(maj|min|m|M|dim|aug|sus|add|alt|°|ø|\+|Δ|[0-9]|b|#|\(|\))*(\/[A-H](#|b)?)?\*?$/;

export function isChord(tok) {
  if (!tok || tok.length > 14) return false;
  return CHORD_RE.test(tok) || tok === 'N.C.' || tok === 'NC';
}

export function parseChord(tok, german) {
  const r = parseRoot(tok, german);
  if (!r) return null;
  let rest = tok.slice(r.len), bass = null;
  const sl = rest.lastIndexOf('/');
  if (sl >= 0) {
    const b = parseRoot(rest.slice(sl + 1), german);
    if (b) { bass = b; rest = rest.slice(0, sl); }
  }
  const q = QUAL.exec(rest);
  return { root: r.pc, flat: r.flat, qual: rest, bass: bass && bass.pc, ok: q && q[0].length === rest.length };
}

export function noteName(pc, { flat = false, german = false } = {}) {
  let n = (flat ? FLAT : SHARP)[((pc % 12) + 12) % 12];
  if (german) { if (n === 'B') n = 'H'; else if (n === 'Bb' || n === 'A#') n = 'B'; }
  return n;
}

// Akkord als Text, transponiert um semis.
export function transposeChord(tok, semis, opts = {}) {
  const c = parseChord(tok, opts.germanIn);
  if (!c) return tok;
  const flat = opts.flat ?? c.flat;
  const o = { flat, german: opts.german };
  let s = noteName(c.root + semis, o) + c.qual;
  if (c.bass != null) s += '/' + noteName(c.bass + semis, o);
  return s;
}

// Qualität → Suffix in chords-db.
const QMAP = {
  '': 'major', 'maj': 'major', 'M': 'major', 'm': 'minor', 'min': 'minor', '-': 'minor',
  '7': '7', 'maj7': 'maj7', 'M7': 'maj7', 'Δ': 'maj7', 'Δ7': 'maj7', 'j7': 'maj7', 'm7': 'm7', 'min7': 'm7', '-7': 'm7',
  'dim': 'dim', '°': 'dim', 'dim7': 'dim7', '°7': 'dim7', 'aug': 'aug', '+': 'aug', '+7': 'aug7', 'aug7': 'aug7', '7#5': 'aug7',
  'sus': 'sus4', 'sus4': 'sus4', 'sus2': 'sus2', '7sus4': '7sus4', '7sus': '7sus4', 'add9': 'add9', 'add2': 'add9', '2': 'sus2', '4': 'sus4', 'madd9': 'madd9',
  '6': '6', 'm6': 'm6', '69': '69', '6/9': '69', 'm69': 'm69', '9': '9', 'm9': 'm9', 'maj9': 'maj9', '11': '11', 'm11': 'm11', '13': '13', 'maj13': 'maj13',
  'm7b5': 'm7b5', 'ø': 'm7b5', 'ø7': 'm7b5', '7b5': '7b5', '7b9': '7b9', '7#9': '7#9', 'mmaj7': 'mmaj7', 'mM7': 'mmaj7', 'm(maj7)': 'mmaj7', '5': 'major',
};
const SUFFIX_LABEL = { major: '', minor: 'm' };
export const suffixLabel = s => SUFFIX_LABEL[s] ?? s;

export function lookupChord(db, inst, tok, german) {
  const c = parseChord(tok, german);
  if (!c) return null;
  const d = db[inst];
  const suf = QMAP[c.qual] ?? (d.suffixes.includes(c.qual) ? c.qual : null);
  if (!suf) return null;
  if (c.bass != null && inst === 'guitar') {
    const bassName = SHARP[c.bass].replace('A#', 'Bb').replace('D#', 'D#');
    const s2 = (suf === 'minor' ? 'm' : '') + '/' + bassName;
    if ((suf === 'major' || suf === 'minor') && d.chords[`${c.root}|${s2}`]) return { key: `${c.root}|${s2}`, positions: d.chords[`${c.root}|${s2}`] };
  }
  const k = `${c.root}|${suf}`;
  return d.chords[k] ? { key: k, positions: d.chords[k] } : null;
}

// ---------- Text erkennen ----------
const TAB_LINE = /^\s*[A-Ga-g][#b]?\s*[|:]?[-0-9|hpbr\/\\~xX.()<>^*= ]{6,}\|?\s*$/;
export const isTabLine = l => TAB_LINE.test(l) && (l.match(/-/g) || []).length >= 4;

export function isChordLine(l) {
  const toks = l.trim().split(/\s+/).filter(Boolean);
  if (!toks.length) return false;
  let ch = 0;
  for (const t of toks) {
    const c = t.replace(/^[(\[]|[)\],]$/g, '');
    if (isChord(c)) ch++;
    else if (!/^(\||x\d+|\(?x?\d+\)?|-+|\/+|%|\.+|:\|?|\|:)$/i.test(c)) return false;
  }
  return ch > 0;
}

// Song in Zeilen zerlegen. Ergebnis: {meta, lines:[{type, ...}]}
// type: 'pair' (Akkorde + Text), 'chords', 'tab', 'text', 'section', 'comment', 'empty'
export function parseSong(src) {
  const meta = {}, lines = [];
  const raw = String(src || '').replace(/\r\n?/g, '\n').split('\n');
  const isChordPro = raw.some(l => /\[[A-H][^\]\s]{0,12}\]/.test(l) || /^\s*\{[a-z_]+[:}]/i.test(l));
  let inTab = false;
  for (let i = 0; i < raw.length; i++) {
    const l = raw[i];
    const dir = /^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i.exec(l);
    if (dir) {
      const k = dir[1].toLowerCase(), v = (dir[2] || '').trim();
      if (['t', 'title'].includes(k)) meta.title = v;
      else if (['st', 'subtitle', 'artist', 'a'].includes(k)) meta.artist = v;
      else if (k === 'key') meta.key = v;
      else if (k === 'capo') meta.capo = +v || 0;
      else if (k === 'tempo') meta.tempo = +v || 0;
      else if (k === 'time') meta.time = v;
      else if (k === 'instrument') meta.instrument = v;
      else if (['c', 'comment', 'ci', 'comment_italic', 'cb', 'comment_box'].includes(k)) lines.push({ type: 'comment', text: v });
      else if (['soc', 'start_of_chorus'].includes(k)) lines.push({ type: 'section', text: v || 'Refrain', chorus: true });
      else if (['sov', 'start_of_verse'].includes(k)) lines.push({ type: 'section', text: v || 'Strophe' });
      else if (['sob', 'start_of_bridge'].includes(k)) lines.push({ type: 'section', text: v || 'Bridge' });
      else if (['sot', 'start_of_tab'].includes(k)) { inTab = true; if (v) lines.push({ type: 'section', text: v }); }
      else if (['eot', 'end_of_tab'].includes(k)) inTab = false;
      else if (['eoc', 'end_of_chorus', 'eov', 'end_of_verse', 'eob', 'end_of_bridge'].includes(k)) lines.push({ type: 'end' });
      else if (['chorus'].includes(k)) lines.push({ type: 'section', text: v || 'Refrain', chorus: true, ref: true });
      continue;
    }
    if (inTab) { lines.push({ type: 'tab', text: l }); continue; }
    if (!l.trim()) { lines.push({ type: 'empty' }); continue; }
    if (/^\s*#/.test(l) && isChordPro) continue;
    const sec = /^\s*\[?\s*(Intro|Outro|Strophe|Vers|Verse|Refrain|Chorus|Bridge|Pre-?Chorus|Interlude|Solo|Zwischenspiel|Ende|Coda)\b[^\]]*\]?\s*:?\s*$/i.exec(l);
    if (sec) { lines.push({ type: 'section', text: l.trim().replace(/^\[|\]$|:$/g, '') }); continue; }
    if (isTabLine(l)) { lines.push({ type: 'tab', text: l }); continue; }
    if (isChordPro && /\[[^\]]*\]/.test(l)) {
      const segs = []; const re = /\[([^\]]*)\]/g; let last = 0, m, chord = null;
      while ((m = re.exec(l))) { segs.push({ chord, text: l.slice(last, m.index) }); chord = m[1]; last = re.lastIndex; }
      segs.push({ chord, text: l.slice(last) });
      if (!segs[0].chord && !segs[0].text) segs.shift();
      lines.push({ type: 'inline', segs });
      continue;
    }
    if (isChordLine(l)) {
      const next = raw[i + 1];
      if (next != null && next.trim() && !isChordLine(next) && !isTabLine(next) && !/^\s*\{/.test(next)) {
        lines.push({ type: 'pair', chords: l, text: next }); i++;
      } else lines.push({ type: 'chords', chords: l });
      continue;
    }
    lines.push({ type: 'text', text: l });
  }
  return { meta, lines, chordpro: isChordPro };
}

// Alle Akkorde eines Songs in Reihenfolge des ersten Auftretens.
export function songChords(parsed) {
  const seen = new Set(), out = [];
  const add = t => { t = t.replace(/\*$/, ''); if (isChord(t) && !seen.has(t) && t !== 'N.C.' && t !== 'NC') { seen.add(t); out.push(t); } };
  for (const l of parsed.lines) {
    if (l.type === 'inline') l.segs.forEach(s => s.chord && add(s.chord));
    if (l.type === 'pair' || l.type === 'chords') l.chords.trim().split(/\s+/).forEach(t => add(t.replace(/^[(\[]|[)\],]$/g, '')));
  }
  return out;
}

// Tonart schätzen (erster Akkord), für Kreuz- oder b-Vorzeichen beim Transponieren.
const FLAT_KEYS = new Set([5, 10, 3, 8, 1]);
export function prefersFlat(rootPc) { return FLAT_KEYS.has(((rootPc % 12) + 12) % 12); }

export const midiToFreq = m => 440 * Math.pow(2, (m - 69) / 12);
export const freqToMidi = f => 69 + 12 * Math.log2(f / 440);
export function midiName(m, opts) { return noteName(Math.round(m), opts) + (Math.floor(Math.round(m) / 12) - 1); }
