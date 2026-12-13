// src/music/rhythm/bar.ts
/** Zählzeiten ab der Eins. Negative Werte erlauben einen Auftakt. */
function isDownbeat(index, beatsPerBar) {
	if (!Number.isSafeInteger(index) || !Number.isSafeInteger(beatsPerBar) || beatsPerBar < 1) throw new RangeError("Ungültige Zählzeit oder Taktlänge");
	return index % beatsPerBar === 0;
}
// src/music/pitch/note.ts
var SHARP_NAMES = [
	"C",
	"C#",
	"D",
	"D#",
	"E",
	"F",
	"F#",
	"G",
	"G#",
	"A",
	"A#",
	"B"
];
var FLAT_NAMES = [
	"C",
	"Db",
	"D",
	"Eb",
	"E",
	"F",
	"Gb",
	"G",
	"Ab",
	"A",
	"Bb",
	"B"
];
var LETTER = {
	C: 0,
	D: 2,
	E: 4,
	F: 5,
	G: 7,
	A: 9,
	B: 11,
	H: 11
};
/** Tonarten, deren Akkorde meist mit b geschrieben werden: F, Bb, Eb, Ab, Db. */
var FLAT_KEYS = /* @__PURE__ */ new Set([
	5,
	10,
	3,
	8,
	1
]);
var mod12 = (n) => (n % 12 + 12) % 12;
/** Liest den Grundton am Textanfang. Deutsch: H ist B-natur, B ist Bb. */
function parseRoot(text, german = false) {
	const m = /^([A-H])(#|b)?/.exec(text);
	const letter = m?.[1];
	if (!m || letter === void 0) return null;
	const accidental = m[2] ?? "";
	let pc = LETTER[letter] ?? 0;
	let flat = accidental === "b";
	if (letter === "B" && german) {
		pc = 10;
		flat = true;
	} else if (accidental === "#") pc += 1;
	else if (accidental === "b") pc -= 1;
	return {
		pc: mod12(pc),
		len: m[0].length,
		flat
	};
}
function noteName(pc, { flat = false, german = false } = {}) {
	let name = (flat ? FLAT_NAMES : SHARP_NAMES)[mod12(pc)] ?? "C";
	if (german) {
		if (name === "B") name = "H";
		else if (name === "Bb" || name === "A#") name = "B";
	}
	return name;
}
/** Ob zu dieser Tonart eher b-Vorzeichen passen. */
function prefersFlat(rootPc) {
	return FLAT_KEYS.has(mod12(rootPc));
}
var midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
var freqToMidi = (hz) => 69 + 12 * Math.log2(hz / 440);
function midiName(midi, options) {
	const rounded = Math.round(midi);
	return noteName(rounded, options) + (Math.floor(rounded / 12) - 1);
}
// src/music/chords/parse.ts
var QUALITY = /^(maj|min|m|M|dim|aug|sus|add|°|ø|\+|Δ|-|[0-9]|b|#|\(|\)|\/|alt|no)*/;
var CHORD = /^[A-H](#|b)?(maj|min|m|M|dim|aug|sus|add|alt|°|ø|\+|Δ|[0-9]|b|#|\(|\))*(\/[A-H](#|b)?)?\*?$/;
/** Ob das Wort wie ein Akkordsymbol aussieht (inklusive N.C.). */
function isChord(token) {
	if (!token || token.length > 14) return false;
	return CHORD.test(token) || token === "N.C." || token === "NC";
}
function parseChord(token, german = false) {
	const root = parseRoot(token, german);
	if (!root) return null;
	let rest = token.slice(root.len);
	let bass = null;
	const slash = rest.lastIndexOf("/");
	if (slash >= 0) {
		const b = parseRoot(rest.slice(slash + 1), german);
		if (b) {
			bass = b.pc;
			rest = rest.slice(0, slash);
		}
	}
	const matched = QUALITY.exec(rest);
	return {
		root: root.pc,
		flat: root.flat,
		qual: rest,
		bass,
		ok: matched !== null && matched[0].length === rest.length
	};
}
// src/music/chords/lookup.ts
/** Qualität im Songtext → Suffix in chords-db. */
var SUFFIX_OF_QUALITY = {
	"": "major",
	maj: "major",
	M: "major",
	m: "minor",
	min: "minor",
	"-": "minor",
	"7": "7",
	maj7: "maj7",
	M7: "maj7",
	Δ: "maj7",
	Δ7: "maj7",
	j7: "maj7",
	m7: "m7",
	min7: "m7",
	"-7": "m7",
	dim: "dim",
	"°": "dim",
	dim7: "dim7",
	"°7": "dim7",
	aug: "aug",
	"+": "aug",
	"+7": "aug7",
	aug7: "aug7",
	"7#5": "aug7",
	sus: "sus4",
	sus4: "sus4",
	sus2: "sus2",
	"7sus4": "7sus4",
	"7sus": "7sus4",
	add9: "add9",
	add2: "add9",
	"2": "sus2",
	"4": "sus4",
	madd9: "madd9",
	"6": "6",
	m6: "m6",
	"69": "69",
	"6/9": "69",
	m69: "m69",
	"9": "9",
	m9: "m9",
	maj9: "maj9",
	"11": "11",
	m11: "m11",
	"13": "13",
	maj13: "maj13",
	m7b5: "m7b5",
	ø: "m7b5",
	ø7: "m7b5",
	"7b5": "7b5",
	"7b9": "7b9",
	"7#9": "7#9",
	mmaj7: "mmaj7",
	mM7: "mmaj7",
	"m(maj7)": "mmaj7",
	"5": "major"
};
var SUFFIX_LABEL = {
	major: "",
	minor: "m"
};
/** Anzeigetext für einen chords-db-Suffix: Dur und Moll sind kurz. */
function suffixLabel(suffix) {
	return Object.hasOwn(SUFFIX_LABEL, suffix) ? SUFFIX_LABEL[suffix] ?? suffix : suffix;
}
function lookupChord(db, instrument, token, german = false) {
	const chord = parseChord(token, german);
	if (!chord) return null;
	const data = db[instrument];
	const suffix = Object.hasOwn(SUFFIX_OF_QUALITY, chord.qual) ? SUFFIX_OF_QUALITY[chord.qual] ?? null : data.suffixes.includes(chord.qual) ? chord.qual : null;
	if (suffix === null) return null;
	if (chord.bass !== null && instrument === "guitar") {
		const bassName = (SHARP_NAMES[chord.bass] ?? "").replace("A#", "Bb");
		const slashKey = `${chord.root}|${suffix === "minor" ? "m" : ""}/${bassName}`;
		const slash = data.chords[slashKey];
		if ((suffix === "major" || suffix === "minor") && slash) return {
			key: slashKey,
			positions: slash
		};
	}
	const key = `${chord.root}|${suffix}`;
	const positions = data.chords[key];
	return positions ? {
		key,
		positions
	} : null;
}
// src/music/chordpro/detect.ts
var TAB_LINE = /^\s*[A-Ga-g][#b]?\s*[|:]?[-0-9|hpbr/\\~xX.()<>^*= ]{6,}\|?\s*$/;
var CHORD_LINE_FILLER = /^(\||x\d+|\(?x?\d+\)?|-+|\/+|%|\.+|:\|?|\|:)$/i;
/** Zeile aus einer Text-Tabulatur wie `e|---0---3---|`. */
var isTabLine = (line) => TAB_LINE.test(line) && (line.match(/-/g) ?? []).length >= 4;
/** Ob eine Zeile nur aus Akkorden und Taktzeichen besteht. */
function isChordLine(line) {
	const tokens = line.trim().split(/\s+/).filter(Boolean);
	if (tokens.length === 0) return false;
	let chords = 0;
	for (const token of tokens) {
		const word = token.replace(/^[(\[]|[)\],]$/g, "");
		if (isChord(word)) chords++;
		else if (!CHORD_LINE_FILLER.test(word)) return false;
	}
	return chords > 0;
}
// src/music/chordpro/parse.ts
var DIRECTIVE = /^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i;
var SECTION_HEADING = /^\s*\[?\s*(Intro|Outro|Strophe|Vers|Verse|Refrain|Chorus|Bridge|Pre-?Chorus|Interlude|Solo|Zwischenspiel|Ende|Coda)\b[^\]]*\]?\s*:?\s*$/i;
var oneOf = (key, names) => names.includes(key);
/** Zerlegt einen Songtext (ChordPro oder Akkordzeilen über dem Text) in Zeilen. */
function parseSong(source) {
	const meta = {};
	const lines = [];
	const raw = String(source ?? "").replace(/\r\n?/g, "\n").split("\n");
	const chordpro = raw.some((l) => /\[[A-H][^\]\s]{0,12}\]/.test(l) || /^\s*\{[a-z_]+[:}]/i.test(l));
	let inTab = false;
	for (let i = 0; i < raw.length; i++) {
		const line = raw[i] ?? "";
		const dir = DIRECTIVE.exec(line);
		if (dir) {
			const k = (dir[1] ?? "").toLowerCase();
			const v = (dir[2] ?? "").trim();
			if (oneOf(k, ["t", "title"])) meta.title = v;
			else if (oneOf(k, [
				"st",
				"subtitle",
				"artist",
				"a"
			])) meta.artist = v;
			else if (k === "key") meta.key = v;
			else if (k === "capo") meta.capo = +v || 0;
			else if (k === "tempo") meta.tempo = +v || 0;
			else if (k === "time") meta.time = v;
			else if (k === "instrument") meta.instrument = v;
			else if (oneOf(k, [
				"c",
				"comment",
				"ci",
				"comment_italic",
				"cb",
				"comment_box"
			])) lines.push({
				type: "comment",
				text: v
			});
			else if (oneOf(k, ["soc", "start_of_chorus"])) lines.push({
				type: "section",
				text: v || "Refrain",
				chorus: true
			});
			else if (oneOf(k, ["sov", "start_of_verse"])) lines.push({
				type: "section",
				text: v || "Strophe"
			});
			else if (oneOf(k, ["sob", "start_of_bridge"])) lines.push({
				type: "section",
				text: v || "Bridge"
			});
			else if (oneOf(k, ["sot", "start_of_tab"])) {
				inTab = true;
				if (v) lines.push({
					type: "section",
					text: v
				});
			} else if (oneOf(k, ["eot", "end_of_tab"])) inTab = false;
			else if (oneOf(k, [
				"eoc",
				"end_of_chorus",
				"eov",
				"end_of_verse",
				"eob",
				"end_of_bridge"
			])) lines.push({ type: "end" });
			else if (k === "chorus") lines.push({
				type: "section",
				text: v || "Refrain",
				chorus: true,
				ref: true
			});
			continue;
		}
		if (inTab) {
			lines.push({
				type: "tab",
				text: line
			});
			continue;
		}
		if (!line.trim()) {
			lines.push({ type: "empty" });
			continue;
		}
		if (/^\s*#/.test(line) && chordpro) continue;
		if (SECTION_HEADING.test(line)) {
			lines.push({
				type: "section",
				text: line.trim().replace(/^\[|\]$|:$/g, "")
			});
			continue;
		}
		if (isTabLine(line)) {
			lines.push({
				type: "tab",
				text: line
			});
			continue;
		}
		if (chordpro && /\[[^\]]*\]/.test(line)) {
			const segs = [];
			const re = /\[([^\]]*)\]/g;
			let last = 0;
			let chord = null;
			for (let m = re.exec(line); m; m = re.exec(line)) {
				segs.push({
					chord,
					text: line.slice(last, m.index)
				});
				chord = m[1] ?? "";
				last = re.lastIndex;
			}
			segs.push({
				chord,
				text: line.slice(last)
			});
			const first = segs[0];
			if (first && !first.chord && !first.text) segs.shift();
			lines.push({
				type: "inline",
				segs
			});
			continue;
		}
		if (isChordLine(line)) {
			const next = raw[i + 1];
			if (next !== void 0 && next.trim() && !isChordLine(next) && !isTabLine(next) && !/^\s*\{/.test(next)) {
				lines.push({
					type: "pair",
					chords: line,
					text: next
				});
				i++;
			} else lines.push({
				type: "chords",
				chords: line
			});
			continue;
		}
		lines.push({
			type: "text",
			text: line
		});
	}
	return {
		meta,
		lines,
		chordpro
	};
}
/** Alle Akkorde eines Songs in der Reihenfolge des ersten Auftretens. */
function songChords(song) {
	const seen = /* @__PURE__ */ new Set();
	const out = [];
	const add = (raw) => {
		const token = raw.replace(/\*$/, "");
		if (isChord(token) && !seen.has(token) && token !== "N.C." && token !== "NC") {
			seen.add(token);
			out.push(token);
		}
	};
	const words = (chords) => chords.trim().split(/\s+/).forEach((t) => add(t.replace(/^[(\[]|[)\],]$/g, "")));
	for (const line of song.lines) {
		if (line.type === "inline") line.segs.forEach((s) => s.chord && add(s.chord));
		if (line.type === "pair" || line.type === "chords") words(line.chords);
	}
	return out;
}
// src/music/transpose/transpose.ts
/** Akkord als Text, um `semitones` Halbtöne verschoben. Unbekannte Wörter bleiben unverändert. */
function transposeChord(token, semitones, options = {}) {
	const chord = parseChord(token, options.germanIn ?? false);
	if (!chord) return token;
	const names = {
		flat: options.flat ?? chord.flat,
		german: options.german ?? false
	};
	let out = noteName(chord.root + semitones, names) + chord.qual;
	if (chord.bass !== null) out += "/" + noteName(chord.bass + semitones, names);
	return out;
}
// src/core/format.ts
/** Kleine reine Hilfen: Zahlen, Zeit, Text. Kein Browserzugriff. */
var clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
/** 65 s → "1:05". Nicht endliche Werte ergeben "0:00". */
var fmtTime = (seconds) => !Number.isFinite(seconds) ? "0:00" : `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
var HTML_ENTITIES = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;",
	"'": "&#39;"
};
/** Text für HTML maskieren. null und undefined ergeben einen leeren Text. */
var esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => HTML_ENTITIES[c] ?? c);
/** Eindeutige Kennung für neue Datensätze (Zeit plus Zufall, wie bisher in store.js). */
var createId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
/** Dateigröße für die Anzeige: 10557237 → "10,1 MB", ab 20 MB ohne Nachkommastelle. */
var mb = (bytes) => (bytes / 1048576).toFixed(bytes > 2e7 ? 0 : 1).replace(".", ",") + " MB";
/** Schläge pro Takt des Tracks, auf den gültigen Bereich begrenzt. */
var beatsPerBar = (m) => Number.isInteger(m.bpb) && (m.bpb ?? 0) >= 2 && (m.bpb ?? 0) <= 12 ? m.bpb : 4;
var r3 = (v) => Math.round(v * 1e3) / 1e3;
var r2 = (v) => Math.round(v * 100) / 100;
var mod = (v, n) => (v % n + n) % n;
/** Erster Index mit arr[i] >= t. */
function lowerBound(arr, t) {
	let lo = 0;
	let hi = arr.length;
	while (lo < hi) {
		const mid = lo + hi >> 1;
		if ((arr[mid] ?? 0) < t) lo = mid + 1;
		else hi = mid;
	}
	return lo;
}
function makeGrid({ md, cur, quantOn, isDownbeat }) {
	/** Beat-Zeiten, wenn das Grid dynamisch ist (mehr als 8 Beats), sonst null. */
	const beatsOf = () => {
		const b = md().beats;
		return b && b.length > 8 ? b : null;
	};
	const at = (arr, i) => arr[i] ?? 0;
	const dyn = () => beatsOf() !== null;
	const hasGrid = () => dyn() || md().bpm > 0;
	const beat = () => {
		const bs = beatsOf();
		if (bs) {
			const i = clamp(lowerBound(bs, cur()), 1, bs.length - 1);
			return at(bs, i) - at(bs, i - 1);
		}
		return md().bpm > 0 ? 60 / md().bpm : 0;
	};
	const snap = (t) => {
		const bs = beatsOf();
		if (bs) {
			const i = lowerBound(bs, t);
			const candidates = [bs[i - 1], bs[i]].filter((x) => x != null);
			return candidates.length ? candidates.reduce((p, q) => Math.abs(q - t) < Math.abs(p - t) ? q : p) : t;
		}
		const b = beat();
		const off = md().off;
		return b ? Math.max(0, off + Math.round((t - off) / b) * b) : t;
	};
	const nearIdx = (bs, t) => {
		const i = lowerBound(bs, t);
		if (i <= 0) return 0;
		if (i >= bs.length) return bs.length - 1;
		return Math.abs(at(bs, i) - t) < Math.abs(at(bs, i - 1) - t) ? i : i - 1;
	};
	/** Zeit, die n Beats nach einer Grid-Zeit liegt (n darf gebrochen sein), folgt auch schwankendem Tempo. */
	const beatsFrom = (t0, n) => {
		const bs = beatsOf();
		if (!bs) return t0 + n * 60 / md().bpm;
		const i0 = nearIdx(bs, t0);
		const whole = Math.floor(n);
		const frac = n - whole;
		const j = clamp(i0 + whole, 0, bs.length - 2);
		const lo = at(bs, j);
		return lo + ((bs[j + 1] ?? lo) - lo) * frac;
	};
	const beatsBetween = (t0, t1) => {
		const bs = beatsOf();
		if (!bs) return (t1 - t0) / (60 / md().bpm);
		const i0 = nearIdx(bs, t0);
		const i1 = nearIdx(bs, t1);
		const seg = at(bs, Math.min(i1 + 1, bs.length - 1)) - at(bs, i1) || 1;
		return i1 - i0 + (t1 - at(bs, i1)) / seg;
	};
	const qnt = (t) => quantOn() && hasGrid() ? snap(t) : t;
	const gridLines = (t0, t1) => {
		const m = md();
		const out = [];
		const bs = beatsOf();
		if (bs) {
			const downs = new Set((m.downs ?? []).map((x) => Math.round(x * 1e3)));
			for (let i = lowerBound(bs, t0); i < bs.length && at(bs, i) <= t1; i++) out.push({
				t: at(bs, i),
				bar: downs.has(Math.round(at(bs, i) * 1e3))
			});
		} else if (m.bpm > 0) {
			const b = 60 / m.bpm;
			for (let k = Math.ceil((t0 - m.off) / b); k <= Math.floor((t1 - m.off) / b); k++) out.push({
				t: m.off + k * b,
				bar: isDownbeat(k, beatsPerBar(m))
			});
		}
		return out;
	};
	/** Dynamisches Grid in ein festes umwandeln (Ausgleichsgerade durch alle Beats). */
	const fitConst = () => {
		const bs = beatsOf();
		if (!bs) return;
		const m = md();
		const n = bs.length;
		let sx = 0;
		let sy = 0;
		let sxx = 0;
		let sxy = 0;
		for (let i = 0; i < n; i++) {
			sx += i;
			sy += at(bs, i);
			sxx += i * i;
			sxy += i * at(bs, i);
		}
		const c1 = (n * sxy - sx * sy) / (n * sxx - sx * sx);
		const c0 = (sy - c1 * sx) / n;
		const firstDown = m.downs?.[0];
		const id = firstDown !== void 0 ? Math.max(0, bs.findIndex((t) => Math.abs(t - firstDown) < .002)) : 0;
		const bar = beatsPerBar(m) * c1;
		m.bpm = r2(60 / c1);
		m.off = mod(c0 + c1 * id, bar);
		delete m.beats;
		delete m.downs;
	};
	const shiftGrid = (dt) => {
		const m = md();
		if (dyn() && m.beats) {
			m.beats = m.beats.map((t) => r3(t + dt));
			m.downs = (m.downs ?? []).map((t) => r3(t + dt));
		} else m.off = mod(m.off + dt, beatsPerBar(m) * 60 / m.bpm);
	};
	/** Tempo ändern, die Grid-Linie am Abspielkopf bleibt stehen. */
	const setBpmKeep = (nb) => {
		const m = md();
		const t = cur();
		fitConst();
		if (!(m.bpm > 0)) {
			m.bpm = r2(nb);
			m.off = t;
		} else {
			const p = 60 / m.bpm;
			const k = Math.round((t - m.off) / p);
			const tl = m.off + k * p;
			m.bpm = r2(clamp(nb, 20, 300));
			const np = 60 / m.bpm;
			m.off = mod(tl - k * np, beatsPerBar(m) * np);
		}
		m.auto = false;
	};
	return {
		r2,
		r3,
		dyn,
		hasGrid,
		beat,
		snap,
		beatsFrom,
		beatsBetween,
		qnt,
		gridLines,
		fitConst,
		shiftGrid,
		setBpmKeep
	};
}
// src/music/rhythm/loop-math.ts
/**
* Rechnung rund um Loops, Position und Tap-Tempo. Reine Funktionen ohne Browser und Zustand.
* Zeiten sind Sekunden. Ein Loop läuft von a (IN) bis b (OUT). null bedeutet: nicht gesetzt.
*/
/** Kürzester erlaubter Loop in Sekunden. */
var MIN_LOOP = .1;
/** Ein Loop zählt erst, wenn IN und OUT gesetzt sind und mehr als MIN_LOOP auseinanderliegen. */
var canLoop = (a, b) => a != null && b != null && b - a > .1;
/**
* Abspielposition einer laufenden Quelle: Startposition plus verstrichene Zeit.
* Läuft sie in einem Loop, wird die Position in den Loop gefaltet. Nie hinter dem Ende.
*/
function enginePosition(o) {
	let p = o.p0 + Math.max(0, o.elapsed);
	if (o.loop && p >= o.loop.b) p = o.loop.a + (p - o.loop.a) % (o.loop.b - o.loop.a);
	return Math.min(p, o.dur);
}
/** Trainingsmodus: nach jeder zweiten Runde 5 % schneller bis 100 %. null = Tempo bleibt. */
var trainingRate = (rate, rounds, train) => train && rate < 1 && rounds % 2 === 0 ? Math.min(1, rate + .05) : null;
/** IN setzen. Liegt OUT nicht mehr hinter IN, wird OUT gelöscht und der Loop beendet. */
function setLoopIn(o) {
	const drop = o.b != null && o.b <= o.t + .1;
	return {
		a: o.t,
		b: drop ? null : o.b,
		loopOn: drop ? false : o.loopOn
	};
}
/** OUT setzen. Wird der Loop durch das Einrasten zu kurz, wird er am Grid auf einen Beat verlängert. */
function computeLoopOut(o) {
	if (o.a == null) return { error: "Erst IN setzen" };
	if (o.t <= o.a + .1) return { error: "OUT muss nach IN liegen" };
	let b = o.quantize(o.t);
	if (b <= o.a + .1 && o.grid.has) b = o.grid.beatsFrom(o.a, 1);
	return { b };
}
/** Auto-Loop: Start auf dem nächsten Beat, Ende n Beats später (ohne Grid: n Sekunden). */
function autoLoopRange(o) {
	const start = o.grid.has ? o.grid.snap(o.t) : o.t;
	const end = o.grid.has ? o.grid.beatsFrom(start, o.n) : start + o.n;
	return {
		a: clamp(start, 0, Math.max(0, o.dur - .2)),
		b: Math.min(o.dur, end)
	};
}
/** Neues OUT, wenn der Loop um factor gestreckt wird (0,5 = halbieren, 2 = verdoppeln). */
function resizedLoopEnd(o) {
	return clamp(o.grid.has ? o.grid.beatsFrom(o.a, o.grid.beatsBetween(o.a, o.b) * o.factor) : o.a + (o.b - o.a) * o.factor, o.a + MIN_LOOP, o.dur);
}
/** Welche Loop-Marke liegt am Finger? Näher als radius Pixel zählt; sind beide nah, gewinnt die nähere. */
function pickMarker(o) {
	const radius = o.radius ?? 18;
	const near = (x) => x != null && Math.abs(x - o.t) * o.pxPerSec < radius;
	const nearA = near(o.a);
	const nearB = near(o.b);
	if (nearA && (!nearB || Math.abs((o.a ?? 0) - o.t) <= Math.abs((o.b ?? 0) - o.t))) return "A";
	return nearB ? "B" : null;
}
/** Eine Loop-Marke verschieben. IN bleibt vor OUT und umgekehrt. */
function dragMarker(o) {
	if (o.kind === "A") return {
		a: clamp(Math.min(o.t, o.b != null ? o.b - MIN_LOOP : 1e9), 0, o.dur),
		b: o.b
	};
	return {
		a: o.a,
		b: clamp(Math.max(o.t, (o.a ?? 0) + MIN_LOOP), 0, o.dur)
	};
}
/** Tap-Tempo aus den Zeitpunkten der Taps (ms). Eine Pause über maxGap ms beginnt neu. */
function tapTempo(o) {
	const maxGap = o.maxGap ?? 2e3;
	const last = o.taps[o.taps.length - 1];
	const next = [...last !== void 0 && o.now - last > maxGap ? [] : o.taps, o.now];
	const first = next[0] ?? o.now;
	if (next.length < 2) return {
		taps: next,
		bpm: null
	};
	const interval = (o.now - first) / (next.length - 1);
	return {
		taps: next,
		bpm: Math.round(6e4 / interval * 10) / 10
	};
}
// src/features/player/format.ts
/** Texte und Beschriftungen für den Player. Reine Funktionen. */
/** Zeit mit Zehntelsekunde: 65,3 → "1:05.3". */
var ft = (seconds) => {
	const t = Math.max(0, seconds || 0);
	return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
};
/** Beschreibung des Loops: "0:02.0 → 0:06.0 · 8 Beats · Runde 3". beat = Sekunden pro Beat (0 = kein Grid). */
function loopInfo(o) {
	if (o.a == null || o.b == null || !canLoop(o.a, o.b)) return "kein Loop";
	const len = o.b - o.a;
	const beats = len / o.beat;
	const size = o.beat ? `${beats.toFixed(beats % 1 ? 1 : 0)} Beats` : `${len.toFixed(1)} s`;
	return `${ft(o.a)} → ${ft(o.b)} · ${size}${o.loopOn && o.rounds ? " · Runde " + o.rounds : ""}`;
}
/** Beschriftung unter dem Tempo: woher das Grid stammt. */
function bpmLabel(o) {
	if (o.running) return "erkenne …";
	if (!o.auto) return "BPM";
	return "BPM " + (o.auto === true ? "auto" : String(o.auto).replace(/^Netz/, "neuronal").replace(", bearbeitet", ""));
}
/** Ein von Hand verschobenes neuronales Grid wird als "bearbeitet" markiert, alles andere bleibt. */
var markEdited = (auto) => typeof auto === "string" && /^(Netz|neuronal)$/.test(auto) ? "neuronal, bearbeitet" : auto;
// src/features/player/grid-actions.ts
function createGridActions({ state, engine, grid, data, notify, changed, now = () => performance.now() }) {
	let taps = [];
	const commit = () => {
		data.save();
		changed();
	};
	const requireGrid = () => {
		if (grid.hasGrid()) return true;
		notify("Erst ein Grid setzen (TAP oder Erkennung)");
		return false;
	};
	/** Tempo antippen. Ab dem zweiten Tap gilt der Mittelwert, nach über zwei Sekunden Pause beginnt es neu. */
	const tap = () => {
		const r = tapTempo({
			taps,
			now: now()
		});
		taps = r.taps;
		if (r.bpm == null) return notify("Weiter im Takt tippen");
		const had = grid.hasGrid();
		grid.fitConst();
		const t = engine.cur();
		const m = data.meta();
		m.bpm = r.bpm;
		m.auto = false;
		if (!had) m.off = t;
		commit();
	};
	/** Das Tempo um delta BPM ändern, die Grid-Linie am Abspielkopf bleibt stehen. */
	const nudgeBpm = (delta) => {
		const m = data.meta();
		if (!grid.hasGrid()) {
			m.bpm = 120;
			m.off = engine.cur();
		}
		grid.fitConst();
		grid.setBpmKeep(m.bpm + delta);
		commit();
	};
	const scaleBpm = (factor) => {
		if (!requireGrid()) return;
		grid.fitConst();
		grid.setBpmKeep(data.meta().bpm * factor);
		commit();
	};
	/** Schläge pro Takt ändern. Bei dynamischem Grid werden die Taktanfänge ab dem ersten neu gesetzt. */
	const setBeatsPerBar = (n) => {
		if (!requireGrid()) return;
		const m = data.meta();
		const bpb = Math.round(n);
		if (bpb < 2 || bpb > 12) return;
		if (bpb === 4) Reflect.deleteProperty(m, "bpb");
		else m.bpb = bpb;
		if (grid.dyn() && m.beats) {
			const first = m.downs?.[0];
			const i0 = first === void 0 ? 0 : Math.max(0, m.beats.findIndex((x) => Math.abs(x - first) < .002));
			m.downs = m.beats.filter((_, i) => ((i - i0) % bpb + bpb) % bpb === 0).map(grid.r3);
		}
		m.auto = markEdited(m.auto);
		notify(`Takt: ${bpb}/4`);
		commit();
	};
	/** Das ganze Grid um ms Millisekunden verschieben. */
	const shift = (ms) => {
		if (!requireGrid()) return;
		grid.shiftGrid(ms / 1e3);
		const m = data.meta();
		m.auto = markEdited(m.auto);
		commit();
	};
	/** Die nächste Grid-Linie auf die aktuelle Stelle ziehen. */
	const beatHere = () => {
		if (!requireGrid()) return;
		grid.shiftGrid(engine.cur() - grid.snap(engine.cur()));
		commit();
	};
	const setDownbeat = () => {
		const m = data.meta();
		const sn = grid.snap(engine.cur());
		if (grid.dyn() && m.beats) {
			const i0 = m.beats.findIndex((x) => x === sn);
			const n = beatsPerBar(m);
			m.downs = m.beats.filter((_, i) => ((i - i0) % n + n) % n === 0).map(grid.r3);
		} else m.off = sn;
		notify(`Taktanfang gesetzt (${beatsPerBar(m)}/4)`);
		commit();
	};
	/** Den nächsten Beat zur Eins machen. Aus dem Deck: ohne Grid der Hinweis aufs Tippen oder Erkennen. */
	const oneHere = () => {
		if (!grid.hasGrid()) return notify("Erst BPM tippen (TAP) oder erkennen");
		setDownbeat();
	};
	/** Dasselbe aus dem Grid-Blatt: dort lautet der Hinweis ohne Grid anders. */
	const oneHereInSheet = () => {
		if (requireGrid()) setDownbeat();
	};
	const reset = () => {
		const m = data.meta();
		delete m.beats;
		delete m.downs;
		m.bpm = 0;
		m.off = 0;
		m.auto = false;
	};
	const clear = () => {
		reset();
		state.beatMsg = "";
		commit();
	};
	/** Beim Ziehen in der Wellenform: das Grid aus dem Zustand beim Anfassen heraus um dt Sekunden verschieben. */
	const dragFrom = (snapshot, dt) => {
		const m = data.meta();
		Object.assign(m, {
			off: snapshot.off,
			beats: snapshot.beats,
			downs: snapshot.downs
		});
		if (!snapshot.beats) {
			delete m.beats;
			delete m.downs;
		}
		grid.shiftGrid(dt);
	};
	const snapshot = () => {
		const m = data.meta();
		return {
			off: m.off,
			beats: m.beats,
			downs: m.downs
		};
	};
	const dragEnded = () => {
		const m = data.meta();
		m.auto = markEdited(m.auto);
		data.save();
		changed();
	};
	return {
		tap,
		nudgeBpm,
		scaleBpm,
		shift,
		setBeatsPerBar,
		beatHere,
		oneHere,
		oneHereInSheet,
		clear,
		reset,
		snapshot,
		dragFrom,
		dragEnded
	};
}
// src/features/player/state.ts
function createState(song, tracks) {
	return {
		song,
		tracks,
		idx: 0,
		A: null,
		B: null,
		loopOn: false,
		rounds: 0,
		rate: 1,
		gap: 0,
		train: false,
		peaks: null,
		zoom: 8,
		loops: [...song.loops ?? []],
		meta: JSON.parse(JSON.stringify(song.deck ?? {})),
		nnBusy: null,
		nnHave: {},
		beatMsg: "",
		gone: false
	};
}
/** Die gewählte Spur. */
function currentTrack(state) {
	const track = state.tracks[state.idx];
	if (!track) throw new RangeError("Keine Spur gewählt");
	return track;
}
// src/features/player/loops.ts
/**
* Loop-Bedienung wie am DJ-Pult: IN, OUT, Reloop, Auto-Loop, Halbieren und Verdoppeln, dazu Cues und gespeicherte
* Loops. Die Rechnung steckt in music/rhythm/loop-math, hier wird sie auf Zustand und Wiedergabe angewendet.
*/
function createLoopControls({ state, engine, grid, data, notify, changed, newId = createId }) {
	const gridInfo = () => grid.hasGrid() ? {
		has: true,
		snap: grid.snap,
		beatsFrom: grid.beatsFrom,
		beatsBetween: grid.beatsBetween
	} : { has: false };
	const ready = () => canLoop(state.A, state.B);
	const loopIn = () => {
		const r = setLoopIn({
			t: grid.qnt(engine.cur()),
			b: state.B,
			loopOn: state.loopOn
		});
		state.A = r.a;
		state.B = r.b;
		state.loopOn = r.loopOn;
		engine.loopChanged();
		changed();
	};
	const loopOut = () => {
		const r = computeLoopOut({
			a: state.A,
			t: engine.cur(),
			quantize: grid.qnt,
			grid: gridInfo()
		});
		if (r.error !== void 0) return notify(r.error);
		state.B = r.b;
		state.loopOn = true;
		state.rounds = 0;
		engine.jump(state.A ?? 0);
		if (!engine.playing()) engine.play();
		changed();
	};
	const reloop = () => {
		if (!ready()) return notify("Erst IN und OUT setzen");
		state.loopOn = !state.loopOn;
		state.rounds = 0;
		engine.loopChanged((t) => state.loopOn && (t < (state.A ?? 0) || t >= (state.B ?? 1e400)));
		changed();
	};
	const autoLoop = (n) => {
		const r = autoLoopRange({
			t: engine.cur(),
			n,
			dur: engine.dur(),
			grid: gridInfo()
		});
		state.A = r.a;
		state.B = r.b;
		state.loopOn = true;
		state.rounds = 0;
		engine.loopChanged((t) => t < r.a || t >= r.b);
		if (!engine.playing()) engine.play();
		changed();
	};
	const resize = (factor) => {
		if (state.A == null || state.B == null || !ready()) return;
		const b = resizedLoopEnd({
			a: state.A,
			b: state.B,
			factor,
			dur: engine.dur(),
			grid: gridInfo()
		});
		state.B = b;
		engine.loopChanged((t) => t >= b);
		changed();
	};
	/** IN oder OUT per Ziehen an die Marke gesetzt. Die Ansicht ruft das während des Ziehens auf. */
	const setMarkers = ({ a, b }) => {
		state.A = a;
		state.B = b;
	};
	/** Ziehen beendet: die laufende Quelle auf die neuen Grenzen umstellen. */
	const markersSettled = () => {
		engine.loopChanged();
		changed();
	};
	const setCue = (i) => {
		data.meta().cues[i] = engine.cur();
		data.save();
		changed();
	};
	const clearCue = (i) => {
		if (data.meta().cues[i] == null) return;
		data.meta().cues[i] = null;
		data.save();
		changed();
	};
	const jumpToCue = (i) => {
		engine.seek(data.meta().cues[i] ?? 0);
		if (!engine.playing()) engine.play();
	};
	const cueIsSet = (i) => data.meta().cues[i] != null;
	/** Den aktuellen Loop unter einem Namen speichern. */
	const saveLoop = async (name) => {
		state.loops.push({
			id: newId(),
			name,
			a: state.A,
			b: state.B,
			file: currentTrack(state).id
		});
		await data.save();
		changed();
		notify("Loop gespeichert");
	};
	const recallLoop = (id) => {
		const l = state.loops.find((x) => x.id === id);
		if (!l) return;
		state.A = l.a;
		state.B = l.b;
		state.loopOn = true;
		state.rounds = 0;
		engine.seek(state.A ?? 0);
		if (!engine.playing()) engine.play();
		changed();
	};
	/** Löschen mit Rückgängig-Knopf. */
	const deleteLoop = async (id) => {
		const l = state.loops.find((x) => x.id === id);
		if (!l) return;
		state.loops = state.loops.filter((x) => x !== l);
		await data.save();
		changed();
		notify(`Loop „${l.name}“ gelöscht`, 6e3, { fn: async () => {
			state.loops.push(l);
			await data.save();
			changed();
		} });
	};
	return {
		ready,
		loopIn,
		loopOut,
		reloop,
		autoLoop,
		resize,
		setMarkers,
		markersSettled,
		setCue,
		clearCue,
		jumpToCue,
		cueIsSet,
		saveLoop,
		recallLoop,
		deleteLoop
	};
}
// src/features/player/beat-detection.ts
var message$2 = (e) => e instanceof Error ? e.message : String(e);
function createBeatDetection({ state, grid, data, changed, progress, notify, saveSetting, settings, detectBeats, decodeTrack, nn }) {
	const alive = (my) => !state.gone && my === state.idx;
	/** Klassische Erkennung auf dem dekodierten Mono-Signal. */
	const analyse = async (mono, sr, my) => {
		state.beatMsg = "Takt wird erkannt …";
		changed();
		try {
			const r = await detectBeats(mono, sr);
			if (!alive(my)) return;
			const m = data.meta();
			delete m.beats;
			delete m.downs;
			m.bpm = Math.round(r.bpm * 100) / 100;
			m.off = r.off;
			m.auto = "klassisch";
			data.save();
			state.beatMsg = "Automatisch erkannt";
			changed();
		} catch {
			state.beatMsg = "Takt nicht erkannt, bitte mit TAP setzen";
			changed();
		}
	};
	/** Erkennung mit dem neuronalen Netz id. */
	const runNn = async (id, my = state.idx) => {
		if (state.nnBusy) return;
		const blob = state.tracks[my]?.blob;
		if (!blob) return;
		const job = nn.detect(blob, id, (p, stage) => {
			if (state.nnBusy) {
				state.nnBusy.p = p;
				state.nnBusy.stage = stage;
				progress();
			}
		});
		state.nnBusy = {
			kind: "run",
			p: 0,
			stage: "Starte",
			cancel: () => job.cancel()
		};
		state.beatMsg = "Neuronales Netz erkennt den Takt …";
		changed();
		try {
			const r = await job.promise;
			if (!alive(my)) {
				state.nnBusy = null;
				return;
			}
			if (r.beats.length < 8) throw new Error("zu wenige Beats gefunden");
			const m = data.meta();
			const iv = r.beats.slice(1).map((b, i) => b - (r.beats[i] ?? 0)).sort((x, y) => x - y);
			const med = iv[iv.length >> 1] ?? 1;
			m.beats = r.beats.map(grid.r3);
			m.downs = r.downs.map(grid.r3);
			m.bpm = grid.r2(60 / med);
			m.off = r.downs.length ? r.downs[0] ?? 0 : r.beats[0] ?? 0;
			m.auto = "neuronal";
			state.nnBusy = null;
			state.beatMsg = "Mit neuronalem Netz erkannt";
			data.save();
			changed();
		} catch (e) {
			state.nnBusy = null;
			state.beatMsg = message$2(e) === "abgebrochen" ? "" : "Erkennung mit neuronalem Netz fehlgeschlagen: " + message$2(e);
			changed();
		}
	};
	/** Das neuronale Netz id herunterladen (abbrechbar). */
	const download = async (id) => {
		if (state.nnBusy) return;
		const ctl = new AbortController();
		state.nnBusy = {
			kind: "dl",
			p: 0,
			stage: "Lade",
			cancel: () => ctl.abort()
		};
		changed();
		try {
			await nn.download(id, (p) => {
				if (state.nnBusy) state.nnBusy.p = p;
				progress();
			}, ctl.signal);
			state.nnHave[id] = true;
			saveSetting({ nnModel: id });
			state.nnBusy = null;
			changed();
			notify("Neuronales Netz geladen");
		} catch (e) {
			state.nnBusy = null;
			changed();
			if (e?.name !== "AbortError") notify("Download fehlgeschlagen: " + message$2(e), 4500);
		}
	};
	/** Nach dem Dekodieren: vorhandene Netze erkennen und, wenn noch kein Grid steht, automatisch eines erkennen. */
	const autoDetect = async (decoded, my) => {
		state.nnHave = {
			final0: await nn.has("final0"),
			small0: await nn.has("small0")
		};
		changed();
		if (grid.hasGrid()) return;
		const want = settings.get()["nnModel"];
		if (want && state.nnHave[want]) await runNn(want, my);
		else await analyse(decoded.mono, decoded.sr, my);
	};
	/** "Klassisch erkennen": das bisherige Grid verwerfen und neu rechnen. */
	const reanalyse = async (resetGrid) => {
		if (state.nnBusy) return;
		resetGrid();
		try {
			const blob = currentTrack(state).blob;
			if (!blob) throw new Error("keine Datei");
			const d = await decodeTrack(blob);
			await analyse(d.mono, d.sr, state.idx);
		} catch {
			state.beatMsg = "Takt nicht erkannt";
			changed();
		}
	};
	return {
		analyse,
		runNn,
		download,
		autoDetect,
		reanalyse
	};
}
// src/ui/icons.ts
/** Symbole (SVG-Zeichenketten). Reine Daten, ohne Abhängigkeiten. */
var I = {
	songs: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M4 4h12v16H4zM16 7h4v13h-4\"/><path d=\"M7 8h6M7 12h6M7 16h4\"/></svg>",
	chords: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M5 3h14v18H5zM5 7h14M5 11h14M5 15h14M9.5 3v18M14.5 3v18\"/><rect x=\"8\" y=\"8.5\" width=\"3\" height=\"3\" fill=\"currentColor\" stroke=\"none\"/><rect x=\"13\" y=\"12.5\" width=\"3\" height=\"3\" fill=\"currentColor\" stroke=\"none\"/></svg>",
	tuner: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M3 18h18M5 18V9M19 18V9M12 18V5M8.5 18v-6M15.5 18v-6\"/></svg>",
	metro: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M9 3h6l4 18H5zM12 17l5-10M8 14h8\"/></svg>",
	more: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M4 6h16M4 12h16M4 18h16\"/></svg>",
	back: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><path d=\"M15 5l-7 7 7 7\"/></svg>",
	edit: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M4 20h4L19 9l-4-4L4 16zM13 7l4 4\"/></svg>",
	plus: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><path d=\"M12 5v14M5 12h14\"/></svg>",
	upload: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M12 16V4M7 9l5-5 5 5M4 15v5h16v-5\"/></svg>",
	play: "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\"><path d=\"M7 4l13 8-13 8z\"/></svg>",
	skip: "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\"><path d=\"M5 4h3v16H5zM20 4v16L9 12z\"/></svg>",
	x: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><path d=\"M6 6l12 12M18 6L6 18\"/></svg>",
	pause: "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\"><path d=\"M6 4h4v16H6zM14 4h4v16h-4z\"/></svg>",
	star: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z\"/></svg>",
	starOn: "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\"><path d=\"M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z\"/></svg>",
	dots: "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\"><rect x=\"4\" y=\"10.5\" width=\"3\" height=\"3\"/><rect x=\"10.5\" y=\"10.5\" width=\"3\" height=\"3\"/><rect x=\"17\" y=\"10.5\" width=\"3\" height=\"3\"/></svg>",
	sound: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11\"/></svg>",
	loop: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M4 12V8h14l-3-3M20 12v4H6l3 3\"/></svg>"
};
// src/ui/dom.ts
/** Gemeinsame Bausteine der Oberfläche: Kurzschreibweisen, Hinweise, Einstellungen, Dateiauswahl, Dialogblatt. */
/** Erstes passendes Element. Wirft, wenn es fehlt: die Ansichten setzen ihr HTML selbst und erwarten ihre Elemente. */
function $(selector, root = document) {
	const el = root.querySelector(selector);
	if (!el) throw new Error("Element fehlt: " + selector);
	return el;
}
/** Wie $, aber null statt Fehler. */
var $opt = (selector, root = document) => root.querySelector(selector);
var $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
/** Der Inhaltsbereich der Seite (erst beim Zugriff gesucht, damit Tests ohne Seite laden). */
var main = new Proxy({}, {
	get: (_t, k) => {
		const el = $("#main");
		const v = Reflect.get(el, k);
		return typeof v === "function" ? v.bind(el) : v;
	},
	set: (_t, k, v) => Reflect.set($("#main"), k, v)
});
var store = null;
/** Die aktuellen Einstellungen. Das Objekt bleibt dasselbe und wird bei Änderungen nur aktualisiert. */
var S = {};
var refresh = (next) => {
	const target = S;
	for (const k of Object.keys(target)) Reflect.deleteProperty(target, k);
	Object.assign(S, next);
};
function useSettings(s) {
	store = s;
	refresh(s.get());
}
var settingsStore = () => {
	if (!store) throw new Error("Einstellungen nicht eingerichtet");
	return store;
};
function save(patch) {
	refresh(settingsStore().set(patch));
}
function reloadSettings() {
	refresh(settingsStore().get());
}
/** Rohzugriff auf die Ablage (zum Beispiel für Ansichten, die eigene Schlüssel schreiben). */
var settings = {
	get: () => settingsStore().get(),
	set: (patch) => settingsStore().set(patch)
};
function toast(msg, ms = 2600, act = null) {
	$$(".toast").forEach((x) => x.remove());
	const t = document.createElement("div");
	t.className = "toast";
	const sp = document.createElement("span");
	sp.textContent = msg;
	t.appendChild(sp);
	if (act) {
		const b = document.createElement("button");
		b.className = "tact";
		b.textContent = act.label || "Rückgängig";
		b.onclick = () => {
			t.remove();
			act.fn();
		};
		t.appendChild(b);
		t.classList.add("has-act");
	}
	document.body.appendChild(t);
	setTimeout(() => t.remove(), ms);
}
function setTop(html, compact = false) {
	const top = $("#top");
	top.innerHTML = html;
	top.parentElement?.classList.toggle("compact", compact);
}
function applyTheme() {
	const d = document.documentElement.dataset;
	if (S.theme === "system") Reflect.deleteProperty(d, "theme");
	else d["theme"] = S.theme;
	if (!S.accent || S.accent === "indigo") Reflect.deleteProperty(d, "accent");
	else d["accent"] = S.accent;
}
var ACCENTS = [
	[
		"indigo",
		"#5c5ad8",
		"Indigo"
	],
	[
		"violett",
		"#a74acf",
		"Violett"
	],
	[
		"pink",
		"#d5346f",
		"Rose"
	],
	[
		"salbei",
		"#2a845a",
		"Salbei"
	],
	[
		"ozean",
		"#1b73de",
		"Ozean"
	],
	[
		"bernstein",
		"#b65d0f",
		"Bernstein"
	]
];
var INST = {
	guitar: "Gitarre",
	ukulele: "Ukulele"
};
function download(blob, name) {
	const a = document.createElement("a");
	a.href = URL.createObjectURL(blob);
	a.download = name;
	document.body.appendChild(a);
	a.click();
	setTimeout(() => {
		URL.revokeObjectURL(a.href);
		a.remove();
	}, 1e3);
}
var isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
var own = async (f, type) => new Blob([await f.arrayBuffer()], { type: type || f.type || "" });
function pick({ accept = "", multiple = false, dir = false } = {}) {
	return new Promise((res) => {
		const i = document.createElement("input");
		i.type = "file";
		if (!isIOS) i.accept = accept;
		i.multiple = multiple;
		if (dir) {
			i.webkitdirectory = true;
			i.setAttribute("webkitdirectory", "");
		}
		i.style.cssText = "position:fixed;left:-9999px;opacity:0";
		document.body.appendChild(i);
		i.onchange = () => {
			res([...i.files ?? []]);
			setTimeout(() => i.remove(), 1e3);
		};
		i.oncancel = () => {
			res([]);
			i.remove();
		};
		i.click();
	});
}
var wakeLock = null;
async function keepAwake(on) {
	try {
		if (on && !wakeLock && navigator.wakeLock) {
			wakeLock = await navigator.wakeLock.request("screen");
			wakeLock.addEventListener("release", () => wakeLock = null);
		}
		if (!on && wakeLock) {
			await wakeLock.release();
			wakeLock = null;
		}
	} catch {}
}
/** Stabile Farbe (0 bis 4) je Song. */
var hue = (id) => {
	let h = 0;
	for (const ch of String(id)) h = h * 31 + ch.charCodeAt(0) >>> 0;
	return h % 5;
};
function nav(h) {
	location.hash = h;
}
var cleanup = null;
var routeFn = null;
var onLeave = (fn) => {
	cleanup = fn;
};
function leave() {
	if (cleanup) {
		try {
			cleanup();
		} catch (e) {
			console.error(e);
		}
		cleanup = null;
	}
}
var setRoute = (fn) => {
	routeFn = fn;
};
var route = () => routeFn?.();
/** Dialogblatt. onMount bekommt das Blatt und die Schließfunktion. */
function sheet(html, onMount) {
	const bg = document.createElement("div");
	bg.className = "sheet-bg";
	bg.innerHTML = `<div class="sheet" role="dialog">${html}</div>`;
	const close = () => bg.remove();
	bg.addEventListener("click", (e) => {
		const t = e.target;
		if (t === bg || t.closest("[data-close]")) close();
	});
	document.body.appendChild(bg);
	onMount?.($(".sheet", bg), close);
	return close;
}
// src/ui/waveform.ts
/**
* Wellenform im Deck: Zoom-Ansicht um den Abspielkopf und Übersicht über den ganzen Track.
* Gezeichnet wird aus einem Schnappschuss (WaveView), der Player hält den Zustand.
*/
var palKey = null;
var palV = null;
var CUE_FALLBACK = [
	"#ff453a",
	"#30d158",
	"#0a84ff",
	"#ffd60a"
];
var pal = () => {
	const k = document.documentElement.dataset["accent"] || "indigo";
	if (k !== palKey || !palV) {
		const cs = getComputedStyle(document.documentElement);
		const g = (n) => cs.getPropertyValue(n).trim();
		const c = g("--dkc") || "#ff9f0a";
		const n = parseInt(c.slice(1), 16);
		palV = {
			c,
			w: g("--dkw") || "#5ac8fa",
			cues: [
				g("--dk1"),
				g("--dk2"),
				g("--dk3"),
				g("--dk4")
			].map((x, i) => x || CUE_FALLBACK[i] || "#fff"),
			rgb: `${n >> 16 & 255},${n >> 8 & 255},${n & 255}`
		};
		palKey = k;
	}
	return palV;
};
function canvasSize(cv) {
	const w = cv.clientWidth || 300;
	const h = cv.clientHeight || 80;
	const d = Math.min(2, window.devicePixelRatio || 1);
	if (cv.width !== Math.round(w * d)) {
		cv.width = Math.round(w * d);
		cv.height = Math.round(h * d);
	}
	const g = cv.getContext("2d");
	if (!g) throw new Error("Zeichenfläche nicht verfügbar");
	g.setTransform(d, 0, 0, d, 0, 0);
	g.clearRect(0, 0, w, h);
	return [
		g,
		w,
		h
	];
}
var ovCache = null;
var resetOverview = () => {
	ovCache = null;
};
var at$2 = (a, i) => a[i] ?? 0;
function paintZoom(deck, v) {
	const { A, B, peaks, zoom, gridLines } = v;
	const cv = $opt("#wz", deck);
	if (!cv) return;
	const [g, w, h] = canvasSize(cv);
	const t0 = v.t;
	const pps = w / zoom;
	const left = t0 - zoom / 2;
	const X = (t) => (t - left) * pps;
	if (A != null) {
		const xa = X(A);
		const xb = B != null ? X(B) : w + 5;
		g.fillStyle = `rgba(${pal().rgb},.22)`;
		g.fillRect(xa, 0, xb - xa, h);
	}
	for (const { t, bar } of gridLines(left, left + zoom)) {
		const x = Math.round(X(t)) + .5;
		g.strokeStyle = bar ? "rgba(255,255,255,.4)" : "rgba(255,255,255,.16)";
		g.lineWidth = bar ? 1.5 : 1;
		g.beginPath();
		g.moveTo(x, bar ? 0 : h * .3);
		g.lineTo(x, bar ? h : h * .7);
		g.stroke();
	}
	if (peaks) {
		const i0 = Math.max(0, Math.floor(left * 100) - 1);
		const i1 = Math.min(peaks.length - 1, Math.ceil((left + zoom) * 100) + 1);
		const mid = h / 2;
		const amp = (h - 10) / 2;
		if (i1 > i0) {
			const step = Math.max(1, Math.floor((i1 - i0) / (w * 1.2)));
			const pts = [];
			for (let q = i0; q <= i1; q += step) {
				let m = at$2(peaks, q);
				for (let r = 1; r < step && q + r <= i1; r++) if (at$2(peaks, q + r) > m) m = at$2(peaks, q + r);
				pts.push([X((q + step / 2) / 100), Math.max(.6, m * amp)]);
			}
			g.beginPath();
			pts.forEach(([x, a], k) => k ? g.lineTo(x, mid - a) : g.moveTo(x, mid - a));
			for (let k = pts.length - 1; k >= 0; k--) g.lineTo(pts[k]?.[0] ?? 0, mid + (pts[k]?.[1] ?? 0));
			g.closePath();
			g.fillStyle = pal().w;
			g.fill();
		}
	}
	g.font = "700 11px system-ui";
	v.cues.forEach((c, i) => {
		if (c == null) return;
		const x = X(c);
		if (x < -4 || x > w + 4) return;
		g.fillStyle = pal().cues[i] ?? "#fff";
		g.fillRect(x - 1, 0, 2, h);
		g.fillRect(x, 0, 14, 14);
		g.fillStyle = "#000";
		g.fillText(String(i + 1), x + 4, 11);
	});
	const marks = [[A, "IN"], [B, "OUT"]];
	for (const [t, lab] of marks) if (t != null) {
		const x = X(t);
		g.fillStyle = pal().c;
		g.fillRect(x - 1.5, 0, 3, h);
		g.fillText(lab, clamp(x + (lab === "IN" ? 5 : -24), 2, w - 26), h - 5);
	}
	g.fillStyle = "#fff";
	g.fillRect(w / 2 - 1, 0, 2, h);
}
function paintOverview(deck, v) {
	const { A, B, peaks } = v;
	const cv = $opt("#wo", deck);
	if (!cv) return;
	const [g, w, h] = canvasSize(cv);
	const D = v.dur || 1;
	const X = (t) => clamp(t / D, 0, 1) * w;
	if (peaks && (!ovCache || ovCache.w !== w || ovCache.h !== h || ovCache.pk !== peaks)) {
		const oc = document.createElement("canvas");
		oc.width = cv.width;
		oc.height = cv.height;
		const og = oc.getContext("2d");
		if (!og) throw new Error("Zeichenfläche nicht verfügbar");
		const d = cv.width / w;
		og.setTransform(d, 0, 0, d, 0, 0);
		og.fillStyle = pal().w;
		og.globalAlpha = .8;
		const per = peaks.length / w;
		og.beginPath();
		const top = [];
		const bot = [];
		for (let x = 0; x < w; x++) {
			let m = 0;
			for (let j = Math.floor(x * per); j < Math.min(peaks.length, Math.floor((x + 1) * per) + 1); j++) if (at$2(peaks, j) > m) m = at$2(peaks, j);
			const a = Math.max(.5, m * (h - 4) / 2);
			top.push([x + .5, h / 2 - a]);
			bot.push([x + .5, h / 2 + a]);
		}
		top.forEach(([x, y], k) => k ? og.lineTo(x, y) : og.moveTo(x, y));
		for (let k = bot.length - 1; k >= 0; k--) og.lineTo(bot[k]?.[0] ?? 0, bot[k]?.[1] ?? 0);
		og.closePath();
		og.fill();
		ovCache = {
			c: oc,
			w,
			h,
			pk: peaks
		};
	}
	if (A != null) {
		g.fillStyle = `rgba(${pal().rgb},.3)`;
		g.fillRect(X(A), 0, (B != null ? X(B) : w) - X(A), h);
	}
	if (ovCache) {
		g.save();
		g.setTransform(1, 0, 0, 1, 0, 0);
		g.drawImage(ovCache.c, 0, 0);
		g.restore();
	}
	v.cues.forEach((c, i) => {
		if (c != null) {
			g.fillStyle = pal().cues[i] ?? "#fff";
			g.fillRect(X(c) - 1, 0, 2, h);
		}
	});
	g.fillStyle = "#fff";
	g.fillRect(X(v.t) - 1, 0, 2, h);
}
// src/ui/tabs.ts
/** Tab-Leiste mit Linse (wie OpenBite: federt zum aktiven Tab, lässt sich mit dem Finger ziehen). */
var TABS = [
	{
		key: "songs",
		label: "Songs",
		icon: I.songs
	},
	{
		key: "chords",
		label: "Akkorde",
		icon: I.chords
	},
	{
		key: "tuner",
		label: "Stimmen",
		icon: I.tuner
	},
	{
		key: "metronome",
		label: "Metronom",
		icon: I.metro
	},
	{
		key: "more",
		label: "Mehr",
		icon: I.more
	}
];
/** HTML der Leiste: zuerst die Linse, dann ein Link je Tab. */
var tabsHtml = (tabs = TABS) => "<span class=\"lens glass\" aria-hidden=\"true\"></span>" + tabs.map((t) => `<a href="#/${t.key}" data-t="${t.key}" draggable="false">${t.icon}<span>${t.label}</span></a>`).join("");
function renderTabs() {
	$("#tabs").innerHTML = tabsHtml();
	initLens();
}
var curTab = "songs";
var lensSnap;
var lensX = null;
var lensV = 0;
var lensT = 0;
var lensS = 0;
var lensRun = false;
var dragging = false;
var dragMoved = false;
var dsx = 0;
var reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function lensApply() {
	const ln = document.querySelector(".lens");
	if (!ln || lensX === null) return;
	lensS = lensS * .85 + Math.abs(lensV) * .15;
	const g = dragging ? .1 : 0;
	ln.style.transform = `translate3d(${lensX.toFixed(2)}px,0,0) scale(${(1 + Math.min(.32, lensS / 2600) + g).toFixed(3)},${(1 - Math.min(.14, lensS / 5600) + g).toFixed(3)})`;
}
function lensDone() {
	lensX = lensT;
	lensV = 0;
	lensS = 0;
	lensRun = false;
	lensApply();
}
function lensAnim() {
	if (reducedMotion() && !dragging) return lensDone();
	clearTimeout(lensSnap);
	lensSnap = setTimeout(() => {
		if (!dragging) lensDone();
	}, 1e3);
	if (lensRun) return;
	lensRun = true;
	let t0 = performance.now();
	const step = (t) => {
		const dt = Math.min(.05, (t - t0) / 1e3);
		t0 = t;
		const n = Math.max(1, Math.ceil(dt * 240));
		const h = dt / n;
		const k = dragging ? 620 : 380;
		const c = dragging ? 50 : 30;
		for (let i = 0; i < n; i++) {
			lensV += (-k * ((lensX ?? 0) - lensT) - c * lensV) * h;
			lensX = (lensX ?? 0) + lensV * h;
		}
		if (dragging || Math.abs((lensX ?? 0) - lensT) > .25 || Math.abs(lensV) > 3) {
			lensApply();
			requestAnimationFrame(step);
		} else lensDone();
	};
	requestAnimationFrame(step);
}
function placeLens() {
	const tb = document.querySelector("#tabs");
	const ln = tb?.querySelector(".lens");
	const on = tb?.querySelector("a.on");
	if (!ln || !on || !on.offsetWidth) return;
	ln.style.width = on.offsetWidth + "px";
	lensT = on.offsetLeft;
	if (lensX === null) lensX = lensT;
	lensApply();
	if (Math.abs(lensX - lensT) > .25 || Math.abs(lensV) > 3 || dragging) lensAnim();
}
function endDrag() {
	if (!dragging) return;
	dragging = false;
	const tb = $("#tabs");
	if (dragMoved) {
		const bs = [...tb.querySelectorAll("a")];
		const c = (lensX ?? 0) + $(".lens", tb).offsetWidth / 2;
		let bi = 0;
		let bd = 1e9;
		bs.forEach((x, i) => {
			const dd = Math.abs(x.offsetLeft + x.offsetWidth / 2 - c);
			if (dd < bd) {
				bd = dd;
				bi = i;
			}
		});
		const nt = bs[bi]?.dataset["t"];
		if (nt && nt !== curTab) nav("#/" + nt);
		else placeLens();
		setTimeout(() => {
			dragMoved = false;
		}, 50);
	} else lensAnim();
}
function dStart(x) {
	dragging = true;
	dragMoved = false;
	dsx = x;
	lensAnim();
}
function dMove(x) {
	if (!dragging) return false;
	const tb = $("#tabs");
	const ln = $(".lens", tb);
	const rc = tb.getBoundingClientRect();
	const w = ln.offsetWidth;
	if (!dragMoved && Math.abs(x - dsx) > 6) dragMoved = true;
	if (dragMoved) {
		lensT = Math.max(5, Math.min(rc.width - 5 - w, x - rc.left - w / 2));
		lensAnim();
	}
	return dragMoved;
}
var lensReady = false;
function initLens() {
	if (lensReady) return;
	lensReady = true;
	const tb = $("#tabs");
	tb.addEventListener("pointerdown", (e) => {
		if (e.pointerType === "touch" || e.button > 0) return;
		dStart(e.clientX);
	});
	tb.addEventListener("pointermove", (e) => {
		if (e.pointerType === "touch" || !dragging) return;
		if (dMove(e.clientX)) try {
			if (!tb.hasPointerCapture(e.pointerId)) tb.setPointerCapture(e.pointerId);
		} catch {}
	});
	tb.addEventListener("pointerup", (e) => {
		if (e.pointerType !== "touch") endDrag();
	});
	tb.addEventListener("pointercancel", (e) => {
		if (e.pointerType !== "touch") endDrag();
	});
	tb.addEventListener("dragstart", (e) => e.preventDefault());
	tb.addEventListener("touchstart", (e) => {
		const t = e.touches[0];
		if (e.touches.length === 1 && t) dStart(t.clientX);
	}, { passive: true });
	tb.addEventListener("touchmove", (e) => {
		const t = e.touches[0];
		if (dragging && e.touches.length === 1 && t && dMove(t.clientX)) e.preventDefault();
	}, { passive: false });
	tb.addEventListener("touchend", (e) => {
		if (dragging) {
			const m = dragMoved;
			endDrag();
			if (m) e.preventDefault();
		}
	}, { passive: false });
	tb.addEventListener("touchcancel", () => endDrag());
	tb.addEventListener("click", (e) => {
		if (dragMoved) e.preventDefault();
	}, true);
	let gt;
	new ResizeObserver(() => {
		clearTimeout(gt);
		gt = setTimeout(placeLens, 120);
	}).observe(document.body);
}
function setTab(tab) {
	curTab = tab;
	placeLens();
}
// src/features/player/html.ts
/**
* HTML des Players als reine Funktionen: Ein View-Model rein, eine Zeichenkette raus. Kein DOM, kein Zustand, daher testbar.
* Das View-Model baut die jeweilige Ansicht (compact-view, deck-view) aus Zustand und Wiedergabe.
*/
var RATES = [
	.5,
	.6,
	.7,
	.75,
	.8,
	.9,
	1,
	1.1,
	1.25
];
var PADS = [
	1,
	2,
	4,
	8,
	16
];
var GAPS = [
	0,
	1,
	2,
	3,
	5
];
var baseName = (name) => name.replace(/\.[^.]+$/, "");
/** Kompakte Leiste unten (Abspielen, Titel oder Spurwahl, Looper, Tempo, Position). */
function compactHtml(vm) {
	const nm = `<div class="nm2">${vm.tracks.length > 1 ? `<select class="inp" id="tsel">${vm.tracks.map((t, i) => `<option value="${i}"${i === vm.idx ? " selected" : ""}>${esc(baseName(t.name))}</option>`).join("")}</select>` : `<b>${esc(vm.title || baseName(vm.tracks[0]?.name ?? ""))}</b>`}<span class="num"><span id="cur">${fmtTime(vm.cur)}</span> / <span id="dur">${fmtTime(vm.dur)}</span></span></div>`;
	const rates = [.../* @__PURE__ */ new Set([...RATES, vm.rate])].sort((x, y) => x - y);
	return `<div class="in">
      <div class="row" style="gap:8px;flex-wrap:nowrap">
        <button class="btn icon pri" id="pp" aria-label="Abspielen">${vm.playing ? I.pause : I.play}</button>${nm}
        <button class="btn sm${vm.loopOn ? " on" : ""}" id="lo" title="Looper öffnen" aria-label="Looper öffnen">${I.loop}</button>
        <select class="inp" id="rt" style="min-height:34px;width:72px;padding:4px" aria-label="Tempo">${rates.map((r) => `<option value="${r}"${r === vm.rate ? " selected" : ""}>${Math.round(r * 100)} %</option>`).join("")}</select>
      </div>
      <input type="range" id="sk" min="0" max="${vm.dur}" step="0.1" value="${vm.cur}" class="pk" aria-label="Position">
    </div>`;
}
/** Blatt "Grid" im Deck (Tempo, Verschieben, Erkennung, neuronales Netz). */
function gridSheetHtml(vm) {
	return `<div class="dk-sheet">
      <div class="sh-h"><b>Grid</b><span class="mut">${vm.hasGrid ? vm.dynamic ? "dynamisch, " + vm.beatCount + " Beats" : "fest" : "noch keins"}</span><button class="dk-b s" id="gx" aria-label="Schließen">${I.x}</button></div>
      <div class="sh-r s5"><button class="dk-b" data-bpm="-1">−1</button><button class="dk-b" data-bpm="-0.1">−0,1</button><span class="sh-v num">${vm.hasGrid ? vm.bpm.toFixed(2) : "·"}<small>BPM</small></span><button class="dk-b" data-bpm="0.1">+0,1</button><button class="dk-b" data-bpm="1">+1</button></div>
      <div class="sh-r s5"><button class="dk-b" id="gh">÷2</button><button class="dk-b" id="gd">×2</button><button class="dk-b" id="tap2">TAP</button><button class="dk-b" id="gb" title="Nächste Grid-Linie auf die aktuelle Stelle ziehen">Beat hier</button><button class="dk-b" id="g1" title="Nächsten Beat zur Eins machen">Eins hier</button></div>
      <div class="sh-r s5"><button class="dk-b" data-sh="-50">−50 ms</button><button class="dk-b" data-sh="-10">−10</button><button class="dk-b ${vm.drag ? "lit" : ""}" id="gdrag" title="In der Wellenform ziehen verschiebt das Grid">Ziehen</button><button class="dk-b" data-sh="10">+10</button><button class="dk-b" data-sh="50">+50 ms</button></div>
      <div class="sh-r s3"><button class="dk-b" id="gcl">Klassisch erkennen</button><button class="dk-b" id="gdel">Grid löschen</button><button class="dk-b ${vm.quant ? "lit" : ""}" id="gq" title="IN, OUT, Auto-Loop und Marken rasten am Grid ein">Einrasten</button></div>
      ${vm.bpb === void 0 ? "" : `<div class="sh-t">Takt <small>Schläge pro Takt (Viertel)</small></div><div class="sh-seg" id="bpbs" role="radiogroup" aria-label="Schläge pro Takt">${[
		2,
		3,
		4,
		5,
		6,
		7
	].map((n) => `<button role="radio" aria-checked="${n === vm.bpb}" data-bpb="${n}" class="${n === vm.bpb ? "on" : ""}"><b>${n}/4</b></button>`).join("")}</div>`}<div class="sh-t">Neuronales Netz „Beat This!“ <small>optional, genauer, auch bei Tempowechseln</small></div>
      <div class="sh-seg" id="nnm" role="radiogroup" aria-label="Neuronales Netz wählen">${vm.models.map((m) => `<button role="radio" aria-checked="${m.selected}" data-nm="${m.key}" class="${m.selected ? "on" : ""}" ${vm.busy ? "disabled" : ""}><b>${m.label}</b><span>${m.size} · ${m.have ? "geladen" : "nicht geladen"}</span></button>`).join("")}</div>
      <div class="sh-r s2">
        ${vm.busy ? "<button class=\"dk-b\" id=\"nnc\">Abbrechen</button><span></span>" : vm.have ? "<button class=\"dk-b lit\" id=\"nnr\">Mit neuronalem Netz erkennen</button><button class=\"dk-b\" id=\"nnd\">Löschen</button>" : "<button class=\"dk-b lit\" id=\"nnl\">Neuronales Netz laden</button><span></span>"}</div>
      <div class="sh-bar"><i id="nnp" style="width:${vm.percent}%"></i></div>
      <small class="sh-n" id="nnt">${esc(vm.status)}</small>
      <small class="sh-n mut">${vm.note}. Der Download kommt einmalig von huggingface.co (nur die Modelldatei, es werden keine Daten von dir gesendet).</small>
    </div>`;
}
var HINT = "<div class=\"dk-hint\"><b>So funktioniert das Deck</b><ul><li><b>IN</b> und <b>OUT</b> setzen die Schleife, <b>Auto-Loop</b> startet sie am Beat-Grid</li><li>Wellenform ziehen spult, die orangen Marken ziehen verschiebt den Loop</li><li><b>Cues</b>: tippen setzt oder springt, halten löscht</li><li><b>Grid ▸</b> stellt Tempo, Versatz und das neuronale Netz zur Takt-Erkennung ein</li></ul><button class=\"dk-b\" id=\"hx\">Verstanden</button></div>";
/** Das Deck (Wellenform, Transport, Loop-Pult, Cues, Tempo, Grid, gespeicherte Loops). */
function deckHtml(vm) {
	return `<div class="dk">
      <div class="dk-h"><div class="dk-t">${vm.tracks.length > 1 ? `<select class="inp" id="dsel">${vm.tracks.map((t, i) => `<option value="${i}"${i === vm.idx ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select>` : esc(vm.tracks[0]?.name ?? "")}</div>
        ${vm.canRemoveTrack ? `<button class="dk-b s" id="dtr" aria-label="Diese Spur löschen" title="Diese Spur löschen">${I.x}</button>` : ""}<span class="dk-zm"><button class="dk-b s" id="zo" aria-label="Verkleinern">−</button><span>Zoom</span><button class="dk-b s" id="zi" aria-label="Vergrößern">+</button></span><button class="dk-b s" id="dx" aria-label="Schließen">${I.x}</button></div>
      ${vm.showHint ? HINT : ""}
      <canvas id="wz" class="wz" aria-label="Wellenform, ziehen zum Spulen, Loop-Marken ziehen zum Verschieben"></canvas>
      <canvas id="wo" class="wo" aria-label="Übersicht, tippen zum Springen"></canvas>
      <div class="dk-tm"><span class="num" id="dt">${vm.curText}</span><span class="num dk-li${vm.loopOn ? " hot" : ""}">${vm.loopInfo}</span><span class="num" id="dr">−${vm.remText}</span></div>
      <div class="dk-r dk-tr">
        <button class="dk-b" id="cue" aria-label="Zum Loop-Start oder Anfang">${I.skip}</button>
        <button class="dk-b play" id="pl" aria-label="Abspielen oder Pause">${vm.playing ? I.pause : I.play}</button>
        <button class="dk-b" id="bk5" aria-label="5 Sekunden zurück">−5 s</button><button class="dk-b" id="fw5" aria-label="5 Sekunden vor">+5 s</button>
      </div>
      <div class="dk-r c5"><i>Loop</i>
        <button class="dk-b ${vm.hasIn ? "lit" : ""}" id="in">IN</button><button class="dk-b ${vm.hasOut ? "lit" : ""}" id="out">OUT</button>
        <button class="dk-b ${vm.loopOn ? "hot" : ""}" id="rl">${vm.loopOn ? "EXIT" : vm.canLoop ? "RELOOP" : "LOOP"}</button>
        <button class="dk-b" id="hf" aria-label="Loop halbieren">÷2</button><button class="dk-b" id="dbl" aria-label="Loop verdoppeln">×2</button>
      </div>
      <div class="dk-r c5"><i>Auto<small>${vm.unit}</small></i>${PADS.map((n) => `<button class="dk-b" data-al="${n}">${n}</button>`).join("")}</div>
      <div class="dk-r c4"><i>Cues<small>halten: weg</small></i>${vm.cues.map((c, i) => `<button class="dk-b cue" data-cue="${i}" style="--c:${c.color}"${c.set ? " data-set=\"1\"" : ""}>${i + 1}${c.set ? `<small>${c.text}</small>` : ""}</button>`).join("")}</div>
      <div class="dk-r tp"><i>Tempo</i><input type="range" id="rg" min="0.5" max="1.25" step="0.01" value="${vm.rate}"><button class="dk-b" id="r1">${(vm.rate * 100).toFixed(0)} %</button>
        <button class="dk-b ${vm.train ? "lit" : ""}" id="tr" title="Alle zwei Runden 5 % schneller">Training</button>
        <select class="inp" id="gp" aria-label="Pause zwischen den Runden">${GAPS.map((g) => `<option value="${g}"${g === vm.gap ? " selected" : ""}>${g ? "Pause " + g + " s" : "Pause aus"}</option>`).join("")}</select></div>
      <div class="dk-r rs"><i>${vm.bpmText}<small>${vm.bpmLabel}</small></i>
        <button class="dk-b" id="tap">TAP</button><button class="dk-b" id="grid" title="Taktanfang an die aktuelle Stelle setzen">Eins hier</button><button class="dk-b ${vm.gridOpen ? "lit" : ""}" id="gedit">Grid ▸</button></div>
      <div class="dk-r sv"><button class="dk-b s3" id="sv">+ Loop</button><div class="dk-chips">${vm.loops.length ? vm.loops.map((l) => `<span class="dk-chip"><button data-l="${l.id}">${esc(l.name)} <small>${l.aText}</small></button><button data-x="${l.id}" aria-label="Löschen">×</button></span>`).join("") : "<span class=\"mut small\">Gespeicherte Loops erscheinen hier</span>"}</div></div>
      ${vm.gridOpen ? vm.gridSheet : ""}
    </div>`;
}
// src/features/player/compact-view.ts
/** Kompakte Leiste unten: Abspielen, Spur und Tempo wählen, Position ziehen, Looper öffnen. */
function createCompactView({ el, state, engine, actions }) {
	const draw = () => {
		el.innerHTML = compactHtml({
			title: state.song.title ?? "",
			tracks: state.tracks.map((t) => ({ name: t.name ?? "" })),
			idx: state.idx,
			playing: engine.playing(),
			loopOn: state.loopOn,
			rate: state.rate,
			cur: engine.cur(),
			dur: engine.dur()
		});
		$("#pp").onclick = engine.toggle;
		const tsel = $opt("#tsel");
		if (tsel) tsel.onchange = (e) => {
			state.idx = +e.target.value;
			actions.loadTrack();
		};
		$("#lo").onclick = actions.openDeck;
		$("#rt").onchange = (e) => {
			state.train = false;
			engine.setRate(+e.target.value);
		};
		$("#sk").oninput = (e) => {
			engine.seek(+e.target.value);
		};
	};
	/** Abspielen- oder Pause-Symbol nachführen. */
	const syncPlay = () => {
		const p = $opt("#pp");
		if (p) p.innerHTML = engine.playing() ? I.pause : I.play;
	};
	/** Das Tempo wurde gesetzt: Auswahl nachführen oder neu zeichnen, wenn der Wert noch nicht in der Liste steht. */
	const syncRate = () => {
		const rt = $opt("#rt");
		if (!rt) return;
		if (![...rt.options].some((o) => +o.value === state.rate)) draw();
		else rt.value = String(state.rate);
	};
	/** Die Länge der Spur ist bekannt geworden. */
	const syncDuration = () => {
		const sk = $opt("#sk");
		if (sk) sk.max = String(engine.dur());
		const d = $opt("#dur");
		if (d) d.textContent = fmtTime(engine.dur());
	};
	/** Einmal pro Bild: Zeit und Positionsregler. */
	const update = (t) => {
		const c = $opt("#cur");
		if (c) c.textContent = fmtTime(t);
		const sk = $opt("#sk");
		if (sk && document.activeElement !== sk) sk.value = String(t);
	};
	return {
		draw,
		syncPlay,
		syncRate,
		syncDuration,
		update
	};
}
// src/features/player/deck-view.ts
/**
* Das Deck: Vollbild-Ansicht mit Wellenform, Transport, Loop-Pult, Cues, Tempo, Grid und gespeicherten Loops.
* Aus dem Zustand entsteht ein View-Model (html.ts macht daraus das HTML), danach werden die Knöpfe mit den Steuerungen verbunden.
*/
function createDeckView({ state, engine, grid, data, loops, gridActions, detection, notify, actions, quantOn, settings, models, formatBytes, removeModel, trackRemoval }) {
	let deck = null;
	let gridOpen = false;
	let gridDrag = false;
	let lastPaint = 0;
	const q = (sel) => $(sel, deck ?? document);
	const qo = (sel) => deck ? deck.querySelector(sel) : null;
	const all = (sel) => $$(sel, deck ?? document);
	const loopInfoText = () => loopInfo({
		a: state.A,
		b: state.B,
		beat: grid.beat(),
		loopOn: state.loopOn,
		rounds: state.rounds
	});
	const selectedModel = () => settings.get()["nnModel"] || "final0";
	const sheetModel = () => {
		const m = data.meta();
		const sel = selectedModel();
		const have = !!state.nnHave[sel];
		const busy = state.nnBusy;
		return {
			hasGrid: grid.hasGrid(),
			dynamic: grid.dyn(),
			beatCount: m.beats ? m.beats.length : 0,
			bpm: m.bpm,
			drag: gridDrag,
			bpb: beatsPerBar(m),
			quant: quantOn(),
			models: Object.entries(models).map(([key, v]) => ({
				key,
				label: v.label,
				size: formatBytes(v.bytes),
				have: !!state.nnHave[key],
				selected: key === sel
			})),
			busy: !!busy,
			percent: busy ? Math.round(busy.p * 100) : 0,
			have,
			status: busy ? `${busy.stage} ${Math.round(busy.p * 100)} %` : have ? "Bereit, die Erkennung läuft auf dem Gerät" : "Dieses neuronale Netz ist noch nicht geladen",
			note: models[sel]?.note ?? ""
		};
	};
	const deckModel = () => {
		const m = data.meta();
		const t = engine.cur();
		const colors = pal().cues;
		return {
			tracks: state.tracks.map((tr) => ({ name: tr.name ?? "" })),
			idx: state.idx,
			showHint: !settings.get()["deckHint"],
			curText: ft(t),
			remText: ft(engine.dur() - t),
			loopInfo: loopInfoText(),
			loopOn: state.loopOn,
			hasIn: state.A != null,
			hasOut: state.B != null,
			canLoop: loops.ready(),
			playing: engine.playing(),
			unit: grid.beat() ? "Beats" : "Sek.",
			cues: m.cues.map((c, i) => ({
				set: c != null,
				text: c != null ? ft(c) : "",
				color: colors[i] ?? "#fff"
			})),
			rate: state.rate,
			train: state.train,
			gap: state.gap,
			bpmText: grid.hasGrid() ? m.bpm.toFixed(1) : "·",
			bpmLabel: bpmLabel({
				auto: m.auto,
				running: !!(state.nnBusy && state.nnBusy.kind === "run")
			}),
			gridOpen,
			gridSheet: gridOpen ? gridSheetHtml(sheetModel()) : "",
			loops: data.loops().map((l) => ({
				id: l.id,
				name: l.name,
				aText: ft(l.a)
			})),
			canRemoveTrack: !!trackRemoval?.canRemove()
		};
	};
	const paint = () => {
		if (!deck) return;
		const v = {
			t: engine.cur(),
			A: state.A,
			B: state.B,
			peaks: state.peaks,
			zoom: state.zoom,
			dur: engine.dur(),
			cues: data.meta().cues,
			gridLines: grid.gridLines
		};
		paintZoom(deck, v);
		paintOverview(deck, v);
	};
	/** Anzeigen nachführen, ohne das Deck neu aufzubauen (Tempo, Loop-Info, Abspielen). */
	const sync = () => {
		if (!deck) return;
		const set = (sel, fn) => {
			const e = qo(sel);
			if (e) fn(e);
		};
		set("#r1", (e) => e.textContent = (state.rate * 100).toFixed(0) + " %");
		set("#rg", (e) => e.value = String(state.rate));
		set(".dk-li", (e) => {
			e.textContent = loopInfoText();
			e.classList.toggle("hot", state.loopOn);
		});
		set("#pl", (e) => e.innerHTML = engine.playing() ? I.pause : I.play);
	};
	/** Einmal pro Bild: Wellenform (höchstens alle 30 ms) und Zeitanzeigen. */
	const update = (t) => {
		if (!deck) return;
		if (!lastPaint || performance.now() - lastPaint > 30) {
			paint();
			lastPaint = performance.now();
		}
		const tm = qo("#dt");
		if (tm) tm.textContent = ft(t);
		const rm = qo("#dr");
		if (rm) rm.textContent = "−" + ft(engine.dur() - t);
	};
	/** Nur Fortschrittsbalken und -text der neuronalen Erkennung. */
	const progress = () => {
		if (!deck || !state.nnBusy) return;
		const bar = qo("#nnp");
		const tx = qo("#nnt");
		const pct = Math.round(state.nnBusy.p * 100);
		if (bar) bar.style.width = pct + "%";
		if (tx) tx.textContent = `${state.nnBusy.stage} ${pct} %`;
	};
	const render = () => {
		if (!deck) return;
		deck.innerHTML = deckHtml(deckModel());
		bindHeader();
		bindTransport();
		bindLoopPad();
		bindGrid();
		bindTrackRemoval();
		bindCues();
		bindSavedLoops();
		bindWaveforms();
		paint();
	};
	const open = () => {
		if (deck) return;
		deck = document.createElement("div");
		deck.className = "deck";
		document.body.appendChild(deck);
		document.body.classList.add("deck-open");
		render();
	};
	const close = () => {
		if (deck) {
			deck.remove();
			deck = null;
		}
		document.body.classList.remove("deck-open");
		actions.closed();
	};
	const isOpen = () => !!deck;
	function bindHeader() {
		const hx = qo("#hx");
		if (hx) hx.onclick = () => {
			save({ deckHint: true });
			render();
		};
		q("#dx").onclick = close;
		const dsel = qo("#dsel");
		if (dsel) dsel.onchange = (e) => {
			state.idx = +e.target.value;
			actions.loadTrack();
			render();
		};
	}
	function bindTransport() {
		q("#pl").onclick = () => {
			engine.toggle();
			sync();
		};
		q("#cue").onclick = () => engine.seek(state.loopOn && loops.ready() ? state.A ?? 0 : 0);
		q("#bk5").onclick = () => engine.seek(engine.cur() - 5);
		q("#fw5").onclick = () => engine.seek(engine.cur() + 5);
		q("#zi").onclick = () => {
			state.zoom = Math.max(2, state.zoom / 1.6);
		};
		q("#zo").onclick = () => {
			state.zoom = Math.min(40, state.zoom * 1.6);
		};
	}
	function bindLoopPad() {
		q("#in").onclick = loops.loopIn;
		q("#out").onclick = loops.loopOut;
		q("#rl").onclick = loops.reloop;
		q("#hf").onclick = () => loops.resize(.5);
		q("#dbl").onclick = () => loops.resize(2);
		all("[data-al]").forEach((x) => x.onclick = () => loops.autoLoop(+(x.dataset["al"] ?? 0)));
		q("#rg").oninput = (e) => {
			state.train = false;
			engine.setRate(+e.target.value);
		};
		q("#r1").onclick = () => {
			state.train = false;
			engine.setRate(1);
		};
		q("#tr").onclick = () => {
			state.train = !state.train;
			if (state.train && state.rate >= 1) {
				engine.setRate(.7);
				notify("Training startet bei 70 %");
			}
			render();
		};
		q("#gp").onchange = (e) => {
			state.gap = +e.target.value;
		};
	}
	function bindGrid() {
		q("#tap").onclick = gridActions.tap;
		q("#grid").onclick = gridActions.oneHere;
		q("#gedit").onclick = () => {
			gridOpen = !gridOpen;
			render();
		};
		if (gridOpen) bindGridSheet();
	}
	function bindTrackRemoval() {
		const dtr = qo("#dtr");
		if (dtr && trackRemoval) dtr.onclick = async () => {
			if (!confirm("Diese Spur vom Gerät löschen? Das lässt sich nicht rückgängig machen.")) return;
			if (await trackRemoval.removeCurrent()) render();
		};
	}
	function bindGridSheet() {
		q("#gx").onclick = () => {
			gridOpen = false;
			gridDrag = false;
			render();
		};
		all("[data-bpm]").forEach((x) => x.onclick = () => gridActions.nudgeBpm(+(x.dataset["bpm"] ?? 0)));
		all("[data-sh]").forEach((x) => x.onclick = () => gridActions.shift(+(x.dataset["sh"] ?? 0)));
		q("#gh").onclick = () => gridActions.scaleBpm(.5);
		q("#gd").onclick = () => gridActions.scaleBpm(2);
		q("#tap2").onclick = gridActions.tap;
		q("#gb").onclick = gridActions.beatHere;
		q("#g1").onclick = gridActions.oneHereInSheet;
		q("#gdrag").onclick = () => {
			gridDrag = !gridDrag;
			render();
			if (gridDrag) notify("In der Wellenform ziehen verschiebt das Grid");
		};
		all("[data-bpb]").forEach((x) => x.onclick = () => gridActions.setBeatsPerBar(+(x.dataset["bpb"] ?? 4)));
		q("#gcl").onclick = () => void detection.reanalyse(gridActions.reset);
		q("#gdel").onclick = gridActions.clear;
		q("#gq").onclick = () => {
			save({ quant: !quantOn() });
			render();
		};
		all("[data-nm]").forEach((x) => x.onclick = () => {
			save({ nnModel: x.dataset["nm"] });
			render();
		});
		const nnl = qo("#nnl");
		if (nnl) nnl.onclick = () => void detection.download(selectedModel());
		const nnr = qo("#nnr");
		if (nnr) nnr.onclick = () => void detection.runNn(selectedModel());
		const nnd = qo("#nnd");
		if (nnd) nnd.onclick = async () => {
			const id = selectedModel();
			if (!confirm(`${models[id]?.label ?? id} vom Gerät löschen? Du kannst es später neu laden.`)) return;
			await removeModel(id);
			state.nnHave[id] = false;
			render();
		};
		const nnc = qo("#nnc");
		if (nnc) nnc.onclick = () => state.nnBusy?.cancel();
	}
	function bindCues() {
		all("[data-cue]").forEach((x) => {
			const i = +(x.dataset["cue"] ?? 0);
			let timer;
			let long = false;
			x.onpointerdown = () => {
				long = false;
				timer = setTimeout(() => {
					long = true;
					loops.clearCue(i);
				}, 600);
			};
			x.onpointerup = x.onpointerleave = x.onpointercancel = () => clearTimeout(timer);
			x.onclick = () => {
				if (long) return;
				if (loops.cueIsSet(i)) loops.jumpToCue(i);
				else loops.setCue(i);
			};
		});
	}
	function bindSavedLoops() {
		q("#sv").onclick = async () => {
			if (!loops.ready()) return notify("Erst IN und OUT setzen");
			const name = (prompt("Name für diesen Loop", `Loop ${data.loops().length + 1}`) || "").trim();
			if (!name) return;
			await loops.saveLoop(name);
		};
		all("[data-l]").forEach((x) => x.onclick = () => loops.recallLoop(x.dataset["l"] ?? ""));
		all("[data-x]").forEach((x) => x.onclick = () => loops.deleteLoop(x.dataset["x"] ?? ""));
	}
	function bindWaveforms() {
		const wz = q("#wz");
		let drag = null;
		const pxPerSec = () => wz.getBoundingClientRect().width / state.zoom;
		const timeAt = (e) => {
			const r = wz.getBoundingClientRect();
			return engine.cur() + (e.clientX - r.left - r.width / 2) / pxPerSec();
		};
		wz.style.touchAction = "none";
		wz.classList.toggle("grid-drag", gridDrag);
		wz.onpointerdown = (e) => {
			wz.setPointerCapture(e.pointerId);
			if (gridDrag) {
				drag = {
					k: "grid",
					x: e.clientX,
					snap: gridActions.snapshot()
				};
				return;
			}
			const kind = pickMarker({
				t: timeAt(e),
				a: state.A,
				b: state.B,
				pxPerSec: pxPerSec()
			});
			drag = kind ? { k: kind } : {
				k: "scrub",
				x: e.clientX,
				t0: engine.cur()
			};
		};
		wz.onpointermove = (e) => {
			if (!drag) return;
			if (drag.k === "grid") gridActions.dragFrom(drag.snap, (e.clientX - drag.x) / pxPerSec());
			else if (drag.k === "scrub") engine.seek(drag.t0 - (e.clientX - drag.x) / pxPerSec());
			else loops.setMarkers(dragMarker({
				kind: drag.k,
				t: grid.qnt(timeAt(e)),
				a: state.A,
				b: state.B,
				dur: engine.dur()
			}));
		};
		wz.onpointerup = wz.onpointercancel = () => {
			const k = drag && drag.k;
			drag = null;
			if (k === "grid") gridActions.dragEnded();
			else if (k === "A" || k === "B") loops.markersSettled();
		};
		const wo = q("#wo");
		let down = false;
		const seekTo = (e) => {
			const r = wo.getBoundingClientRect();
			engine.seek((e.clientX - r.left) / r.width * engine.dur());
		};
		wo.style.touchAction = "none";
		wo.onpointerdown = (e) => {
			down = true;
			wo.setPointerCapture(e.pointerId);
			seekTo(e);
		};
		wo.onpointermove = (e) => {
			if (down) seekTo(e);
		};
		wo.onpointerup = wo.onpointercancel = () => {
			down = false;
		};
	}
	return {
		open,
		close,
		isOpen,
		render,
		sync,
		update,
		paint,
		progress
	};
}
// src/features/player/track-data.ts
function createTrackData({ state, getSong, saveSong, persist }) {
	/** Deck-Daten der gewählten Spur, bei Bedarf neu angelegt. */
	const meta = () => {
		const id = currentTrack(state).id;
		return state.meta[id] ??= {
			bpm: 0,
			off: 0,
			cues: [
				null,
				null,
				null,
				null
			]
		};
	};
	/** Gespeicherte Loops der gewählten Spur. */
	const loops = () => state.loops.filter((l) => l.file === currentTrack(state).id);
	/** Loops und Deck-Daten mit dem Song speichern. */
	const save = async () => {
		const song = await getSong(state.song.id);
		if (!song) return;
		song["loops"] = state.loops;
		song["deck"] = state.meta;
		await saveSong(song);
		persist();
	};
	return {
		meta,
		loops,
		save
	};
}
// src/features/player/tracks.ts
/** Eine Spur aus dem Song entfernen: Datei, Eintrag im Song, Deck-Daten, gespeicherte Loops. */
function createTrackRemoval({ state, files, getSong, saveSong, persist, loadTrack, tracksChanged }) {
	/** Gibt es mehr als eine Spur? Die letzte bleibt immer. */
	const canRemove = () => state.tracks.length > 1;
	/** Die gewählte Spur entfernen. Liefert false, wenn es die einzige Spur ist. */
	const removeCurrent = async () => {
		if (!canRemove()) return false;
		const id = currentTrack(state).id;
		const song = await getSong(state.song.id);
		if (song) {
			song["tracks"] = (song["tracks"] ?? []).filter((t) => t !== id);
			const deck = { ...song["deck"] ?? {} };
			Reflect.deleteProperty(deck, id);
			song["deck"] = deck;
			song["loops"] = (song["loops"] ?? []).filter((l) => l.file !== id);
			await saveSong(song);
		}
		await files.del(id);
		persist();
		Reflect.deleteProperty(state.meta, id);
		state.loops = state.loops.filter((l) => l.file !== id);
		state.tracks.splice(state.idx, 1);
		state.idx = Math.min(state.idx, state.tracks.length - 1);
		tracksChanged();
		loadTrack();
		return true;
	};
	return {
		canRemove,
		removeCurrent
	};
}
// src/storage/backup/base64.ts
var CHUNK = 32768;
/** Inhalt eines Blobs als Base64 (ohne Data-URL-Vorspann). */
async function blobToBase64(blob) {
	const bytes = new Uint8Array(await blob.arrayBuffer());
	let binary = "";
	for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
	return btoa(binary);
}
/** Base64 → Blob. Wirft bei ungültigem Base64. */
function base64ToBlob(data, type) {
	const binary = atob(data);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return new Blob([bytes], { type });
}
var NOT_A_BACKUP = "Das ist keine OpenFret-Sicherung.";
var isRecord = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
/** Prüft eine Sicherung vollständig, bevor irgendetwas geschrieben wird. Wirft mit einer verständlichen Meldung. */
function parseBackup(text) {
	let json;
	try {
		json = JSON.parse(text);
	} catch {
		throw new Error(NOT_A_BACKUP);
	}
	if (!isRecord(json) || json.app !== "OpenFret") throw new Error(NOT_A_BACKUP);
	if (typeof json.version === "number" && json.version > 1) throw new Error("Die Sicherung stammt aus einer neueren OpenFret-Version. Bitte die App aktualisieren.");
	const songs = json.songs ?? [];
	const files = json.files ?? [];
	if (!Array.isArray(songs) || !Array.isArray(files)) throw new Error("Die Sicherung ist beschädigt (Songs oder Dateien fehlen).");
	songs.forEach((s, i) => {
		if (!isRecord(s) || typeof s.id !== "string" || !s.id) throw new Error(`Die Sicherung ist beschädigt (Song ${i + 1} ohne Kennung).`);
	});
	files.forEach((f, i) => {
		if (!isRecord(f) || typeof f.id !== "string" || !f.id || typeof f.data !== "string") throw new Error(`Die Sicherung ist beschädigt (Datei ${i + 1}).`);
	});
	if (json.settings !== void 0 && !isRecord(json.settings)) throw new Error("Die Sicherung ist beschädigt (Einstellungen).");
	return json;
}
function createBackupService({ songs, files, settings, now = () => /* @__PURE__ */ new Date() }) {
	/** Sicherung als JSON-Datei. Ohne Dateien: Songs verlieren ihre Verweise auf Dateien. */
	async function exportBackup(withFiles) {
		const out = {
			app: "OpenFret",
			version: 1,
			date: now().toISOString(),
			settings: settings.get(),
			songs: await songs.all(),
			files: []
		};
		if (withFiles) for (const f of await files.all()) {
			if (!f.blob) continue;
			out.files.push({
				id: f.id,
				name: f.name,
				type: f.type,
				size: f.size,
				data: await blobToBase64(f.blob)
			});
		}
		else out.songs = out.songs.map((s) => ({
			...s,
			fileId: null,
			tracks: []
		}));
		return new Blob([JSON.stringify(out)], { type: "application/json" });
	}
	/**
	* Sicherung einspielen. Erst wird alles geprüft und entschlüsselt, dann geschrieben. Bei einem Fehler davor oder
	* beim Schreiben bleibt der Bestand unverändert (das Schreiben wird zurückgenommen). Vorhandene Einträge mit gleicher Kennung werden überschrieben.
	*/
	async function importBackup(file) {
		const doc = parseBackup(await file.text());
		const decoded = (doc.files ?? []).map((f) => {
			try {
				return {
					id: f.id,
					name: f.name,
					type: f.type,
					size: f.size,
					blob: base64ToBlob(f.data, f.type ?? "")
				};
			} catch {
				throw new Error(`Die Sicherung ist beschädigt (Datei „${f.name ?? f.id}“).`);
			}
		});
		const songList = doc.songs ?? [];
		const undo = [];
		const before = settings.get();
		try {
			for (const f of decoded) {
				const prev = await files.get(f.id);
				await files.put(f);
				undo.push(prev ? () => files.put(prev) : () => files.del(f.id));
			}
			for (const s of songList) {
				const prev = await songs.get(s.id);
				await songs.put(s);
				undo.push(prev ? () => songs.put(prev) : () => songs.del(s.id));
			}
			if (doc.settings) settings.set(doc.settings);
		} catch (e) {
			let failed = 0;
			for (const u of undo.reverse()) try {
				await u();
			} catch {
				failed++;
			}
			try {
				settings.reset();
				settings.set(before);
			} catch {
				failed++;
			}
			const why = e instanceof Error ? e.message : String(e);
			throw new Error(failed ? `Einspielen fehlgeschlagen (${why}). Das Zurücksetzen gelang nicht vollständig.` : `Einspielen fehlgeschlagen (${why}). Der vorherige Stand ist unverändert.`);
		}
		return {
			songs: songList.length,
			files: decoded.length
		};
	}
	return {
		exportBackup,
		importBackup
	};
}
/** Öffnet die Datenbank und führt alle Migrationen aus, die neuer sind als die gefundene Version. */
function openDatabase(factory, name, migrations) {
	const version = Math.max(0, ...migrations.map((m) => m.version));
	const ordered = [...migrations].sort((a, b) => a.version - b.version);
	return new Promise((resolve, reject) => {
		const request = factory.open(name, version);
		request.onupgradeneeded = (event) => {
			for (const m of ordered) if (m.version > event.oldVersion) m.upgrade(request.result);
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error ?? /* @__PURE__ */ new Error("Datenbank nicht verfügbar"));
	});
}
/**
* Eine Transaktion auf einem Objektspeicher. `work` startet höchstens eine Anfrage; ihr Ergebnis wird geliefert,
* sobald die Transaktion vollständig abgeschlossen ist. Bricht sie ab, wird der Fehler gemeldet und nichts bleibt halb geschrieben.
*/
async function transaction(open, store, mode, work) {
	const db = await open();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(store, mode);
		let result;
		const request = work(tx.objectStore(store));
		if (request) request.onsuccess = () => {
			result = request.result;
		};
		tx.oncomplete = () => resolve(result);
		tx.onerror = tx.onabort = () => reject(tx.error ?? /* @__PURE__ */ new Error("Speichern abgebrochen (Speicher voll oder gesperrt?)"));
	});
}
// src/storage/files/files.ts
/** Blob → Datensatz mit ArrayBuffer. Dateien ohne Blob bleiben unverändert. */
async function toRecord(file) {
	const { blob, ...rest } = file;
	if (!(blob instanceof Blob)) return file;
	return {
		...rest,
		buf: await blob.arrayBuffer(),
		type: file.type || blob.type
	};
}
/** Datensatz → Datei mit Blob. Ältere Einträge, die schon einen Blob haben, bleiben wie sie sind. */
function fromRecord(record) {
	if (!record?.buf) return record;
	return {
		...record,
		blob: new Blob([record.buf], { type: record.type ?? "" })
	};
}
function createFileRepository(open) {
	const run = (mode, work) => transaction(open, "files", mode, work);
	return {
		all: async () => (await run("readonly", (s) => s.getAll())).map((r) => fromRecord(r)),
		count: () => run("readonly", (s) => s.count()),
		get: async (id) => fromRecord(await run("readonly", (s) => s.get(id))),
		put: async (file) => {
			const record = await toRecord(file);
			return run("readwrite", (s) => s.put(record));
		},
		del: (id) => run("readwrite", (s) => s.delete(id)),
		clear: () => run("readwrite", (s) => s.clear())
	};
}
// src/storage/migrations/index.ts
var DB_NAME = "openfret";
/**
* Alle Datenbankmigrationen. Version 1 ist der Stand der ersten veröffentlichten App; spätere Änderungen kommen
* als weitere Einträge dazu und dürfen bestehende Daten nie verwerfen.
*/
var migrations = [{
	version: 1,
	upgrade(db) {
		for (const name of ["songs", "files"]) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
	}
}];
// src/storage/repositories/settings.ts
var SETTINGS_KEY = "of:settings";
var DEFAULT_SETTINGS = {
	theme: "system",
	instrument: "guitar",
	german: true,
	lefty: false,
	fontSize: 16,
	tuning: "guitar-standard",
	bpm: 90,
	beats: 4,
	sub: 1,
	accentBeat: true,
	accent: "indigo",
	a4: 440,
	sound: "click"
};
/** Einstellungen in einem Key-Value-Speicher (localStorage). Unlesbare Daten ergeben die Standardwerte. */
function createSettingsRepository(storage) {
	const get = () => {
		try {
			const saved = JSON.parse(storage.getItem("of:settings") ?? "{}");
			const object = saved !== null && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
			return {
				...DEFAULT_SETTINGS,
				...object
			};
		} catch {
			return { ...DEFAULT_SETTINGS };
		}
	};
	return {
		get,
		set(patch) {
			const next = {
				...get(),
				...patch
			};
			storage.setItem(SETTINGS_KEY, JSON.stringify(next));
			return next;
		},
		reset: () => storage.removeItem(SETTINGS_KEY)
	};
}
// src/storage/repositories/songs.ts
function createSongRepository(open, now = Date.now) {
	const run = (mode, work) => transaction(open, "songs", mode, work);
	return {
		all: () => run("readonly", (s) => s.getAll()),
		get: (id) => run("readonly", (s) => s.get(id)),
		put: (song) => run("readwrite", (s) => s.put({
			...song,
			updatedAt: now()
		})),
		del: (id) => run("readwrite", (s) => s.delete(id)),
		clear: () => run("readwrite", (s) => s.clear())
	};
}
// src/storage/index.ts
/** Baut den gesamten Speicher aus den übergebenen Browser-Schnittstellen. Die Datenbank wird erst beim ersten Zugriff geöffnet. */
function createStorage(env) {
	let opened = null;
	/** Öffnet die Datenbank beim ersten Zugriff und merkt sich das Ergebnis. */
	const database = () => opened ??= openDatabase(env.indexedDB, DB_NAME, migrations);
	const songs = createSongRepository(database, env.now);
	const files = createFileRepository(database);
	const settings = createSettingsRepository({
		getItem: (key) => env.localStorage.getItem(key),
		setItem: (key, value) => env.localStorage.setItem(key, value),
		removeItem: (key) => env.localStorage.removeItem(key)
	});
	return {
		songs,
		files,
		settings,
		...createBackupService({
			songs,
			files,
			settings
		}),
		uid: createId,
		/** Bittet den Browser, die Daten nicht ungefragt zu löschen. */
		persist() {
			env.storageManager?.persist?.().catch(() => void 0);
		},
		/** Belegter und verfügbarer Speicher, oder null. */
		async usage() {
			try {
				return await env.storageManager?.estimate?.() ?? null;
			} catch {
				return null;
			}
		}
	};
}
// src/app/browser-storage.ts
/**
* Der Speicher der laufenden App, verdrahtet mit den Schnittstellen des Browsers. Die Browser-Objekte werden erst
* beim Zugriff gelesen, damit das Modul auch ohne Browser (in Tests) geladen werden kann.
*/
var storage = createStorage({
	get indexedDB() {
		return indexedDB;
	},
	get localStorage() {
		return localStorage;
	},
	get storageManager() {
		return navigator.storage;
	}
});
// src/music/rhythm/meter.ts
var ADDITIVE_GROUPS = {
	5: [3, 2],
	7: [
		2,
		2,
		3
	],
	11: [
		3,
		3,
		3,
		2
	]
};
var ADDITIVE_OPTIONS = {
	5: [[3, 2], [2, 3]],
	7: [
		[
			2,
			2,
			3
		],
		[
			3,
			2,
			2
		],
		[
			2,
			3,
			2
		],
		[4, 3],
		[3, 4]
	],
	11: [
		[
			3,
			3,
			3,
			2
		],
		[
			2,
			3,
			3,
			3
		],
		[
			3,
			2,
			3,
			3
		],
		[
			4,
			4,
			3
		]
	]
};
function meterInfo(num, den) {
	const compound = den >= 8 && num >= 6 && num % 3 === 0;
	const additive = !compound && (num === 5 || num === 7 || num === 11);
	const groups = compound ? Array(num / 3).fill(3) : additive ? ADDITIVE_GROUPS[num] ?? [] : num === 6 ? [3, 3] : Array(num).fill(1);
	return {
		compound,
		additive,
		perBeat: compound ? 3 : 1,
		groups,
		options: additive ? ADDITIVE_OPTIONS[num] ?? null : null
	};
}
/** Betonung je Impuls: 3 stark, 2 mittel, 1 schwach, 0 stumm. */
function defaultAccents(num, den, groups) {
	const g = groups && groups.reduce((a, b) => a + b, 0) === num ? groups : meterInfo(num, den).groups;
	const out = [];
	if (g.every((x) => x === 1)) {
		for (let i = 0; i < num; i++) out.push(i === 0 ? 3 : num === 4 && i === 2 || num === 8 && i === 4 ? 2 : 1);
		return out;
	}
	for (const size of g) for (let i = 0; i < size; i++) out.push(out.length === 0 ? 3 : i === 0 ? 2 : 1);
	return out;
}
/** Tempobezeichnungen mit oberer Grenze in Viertelschlägen pro Minute. */
var TEMPO_MARKS = [
	[24, "Larghissimo"],
	[40, "Grave"],
	[60, "Largo"],
	[66, "Larghetto"],
	[76, "Adagio"],
	[108, "Andante"],
	[120, "Moderato"],
	[156, "Allegro"],
	[176, "Vivace"],
	[200, "Presto"],
	[999, "Prestissimo"]
];
function tempoMarking(quarterBpm) {
	let lo = 0;
	for (const [hi, name] of TEMPO_MARKS) {
		if (quarterBpm < hi) return {
			name,
			lo,
			hi
		};
		lo = hi;
	}
	return {
		name: "Prestissimo",
		lo: 200,
		hi: 999
	};
}
/** Schlageinheit, auf die sich die BPM-Angabe bezieht, und ihr Faktor zu Viertelnoten. */
function beatUnit(num, den) {
	if (meterInfo(num, den).compound) return den === 8 ? {
		sym: "♩.",
		word: "punktierte Viertel",
		q: 1.5
	} : den === 16 ? {
		sym: "♪.",
		word: "punktierte Achtel",
		q: .75
	} : {
		sym: "𝅗𝅥.",
		word: "punktierte Halbe",
		q: 3
	};
	return den === 2 ? {
		sym: "𝅗𝅥",
		word: "Halbe",
		q: 2
	} : den === 4 ? {
		sym: "♩",
		word: "Viertel",
		q: 1
	} : den === 8 ? {
		sym: "♪",
		word: "Achtel",
		q: .5
	} : {
		sym: "♬",
		word: "Sechzehntel",
		q: .25
	};
}
var SOUNDS = {
	click: "Klick",
	wood: "Holz",
	hat: "Hi-Hat",
	bell: "Glocke",
	sine: "Sinus"
};
// src/core/dsp/fft.ts
/** Schnelle Fourier-Transformation (Radix 2) – eine gemeinsame Umsetzung für Tonhöhe, Takterkennung und Beat This!. */
/** Schnelle Fourier-Transformation (Radix 2) an Ort und Stelle. Die Länge muss eine Zweierpotenz sein. */
function fft(re, im) {
	const n = re.length;
	for (let i = 1, j = 0; i < n; i++) {
		let bit = n >> 1;
		for (; j & bit; bit >>= 1) j ^= bit;
		j ^= bit;
		if (i < j) {
			const tr = re[i] ?? 0;
			re[i] = re[j] ?? 0;
			re[j] = tr;
			const ti = im[i] ?? 0;
			im[i] = im[j] ?? 0;
			im[j] = ti;
		}
	}
	for (let len = 2; len <= n; len <<= 1) {
		const ang = -2 * Math.PI / len;
		const wr = Math.cos(ang);
		const wi = Math.sin(ang);
		const h = len >> 1;
		for (let i = 0; i < n; i += len) {
			let cr = 1;
			let ci = 0;
			for (let k = 0; k < h; k++) {
				const a = i + k;
				const b = a + h;
				const bre = re[b] ?? 0;
				const bim = im[b] ?? 0;
				const tr = bre * cr - bim * ci;
				const ti = bre * ci + bim * cr;
				re[b] = (re[a] ?? 0) - tr;
				im[b] = (im[a] ?? 0) - ti;
				re[a] = (re[a] ?? 0) + tr;
				im[a] = (im[a] ?? 0) + ti;
				const nr = cr * wr - ci * wi;
				ci = cr * wi + ci * wr;
				cr = nr;
			}
		}
	}
}
// src/audio/dsp/pitch.ts
/**
* Tonhöhenerkennung für das Einzel-Stimmgerät.
* 1. McLeod Pitch Method (MPM): normalisierte Autokorrelation über FFT, erste starke Spitze (vermeidet Oktavfehler),
*    parabolische Interpolation. Liefert eine grobe Grundfrequenz und einen Klarheitswert.
* 2. Verfeinerung: Die Obertöne bis ca. 3 kHz werden einzeln mit einer fensterbasierten DFT vermessen (Parabel durch
*    drei Punkte). Jeder Oberton liefert eine Schätzung der Grundfrequenz, gewichtet nach Pegel. Das ergibt
*    Zehntelcent-Genauigkeit bei sauberem Signal, auch bei schwachem Grundton (tiefe Saiten, Handy-Mikrofon).
* Reine Rechnung auf Zahlenfeldern, ohne Browser.
*/
/** Erzeugt einen Analysator mit eigenen Arbeitspuffern (sie werden zwischen Aufrufen wiederverwendet). */
function createPitchAnalyzer() {
	let fr = /* @__PURE__ */ new Float32Array(0);
	let fi = /* @__PURE__ */ new Float32Array(0);
	const at = (a, i) => a[i] ?? 0;
	/** Normalisierte quadratische Differenzfunktion (NSDF) wie bei McLeod. */
	function nsdf(x, maxLag) {
		const n = x.length;
		let size = 1;
		while (size < 2 * n) size <<= 1;
		if (fr.length !== size) {
			fr = new Float32Array(size);
			fi = new Float32Array(size);
		}
		fr.fill(0);
		fi.fill(0);
		fr.set(x);
		fft(fr, fi);
		for (let i = 0; i < size; i++) {
			fr[i] = at(fr, i) * at(fr, i) + at(fi, i) * at(fi, i);
			fi[i] = 0;
		}
		fft(fr, fi);
		const pre = new Float64Array(n + 1);
		for (let i = 0; i < n; i++) pre[i + 1] = at(pre, i) + at(x, i) * at(x, i);
		const out = new Float32Array(maxLag + 1);
		for (let t = 0; t <= maxLag; t++) {
			const m = at(pre, n - t) + (at(pre, n) - at(pre, t));
			out[t] = m > 1e-12 ? 2 * (at(fr, t) / size) / m : 0;
		}
		return out;
	}
	function mpm(x, sr, minF = 55, maxF = 1400) {
		const maxLag = Math.min(x.length >> 1, Math.floor(sr / minF));
		const minLag = Math.max(2, Math.floor(sr / maxF));
		const c = nsdf(x, maxLag);
		const peaks = [];
		let i = 1;
		while (i < maxLag && at(c, i) > 0) i++;
		while (i < maxLag) {
			while (i < maxLag && at(c, i) <= 0) i++;
			let best = -1;
			let bv = -1;
			while (i < maxLag && at(c, i) > 0) {
				if (at(c, i) > bv && at(c, i) >= at(c, i - 1) && at(c, i) >= at(c, i + 1)) {
					bv = at(c, i);
					best = i;
				}
				i++;
			}
			if (best >= minLag) peaks.push(best);
		}
		if (!peaks.length) return null;
		const mx = Math.max(...peaks.map((p) => at(c, p)));
		const p = peaks.find((q) => at(c, q) >= .9 * mx) ?? 0;
		const a = at(c, p - 1);
		const b = at(c, p);
		const d = at(c, p + 1);
		const den = a - 2 * b + d;
		return {
			f: sr / (den < 0 ? p + .5 * (a - d) / den : p),
			clarity: Math.min(1, b)
		};
	}
	/** Betrag der DFT bei der Frequenz f (das Hann-Fenster ist schon in w eingerechnet). */
	function dftMag(w, sr, f) {
		const n = w.length;
		const th = 2 * Math.PI * f / sr;
		const cr = Math.cos(th);
		const ci = Math.sin(th);
		let re = 0;
		let im = 0;
		let pr = 1;
		let pi = 0;
		for (let i = 0; i < n; i++) {
			re += at(w, i) * pr;
			im -= at(w, i) * pi;
			const nr = pr * cr - pi * ci;
			pi = pr * ci + pi * cr;
			pr = nr;
		}
		return Math.sqrt(re * re + im * im);
	}
	/** Größte DFT-Stärke in ±25 Cent um f. */
	function peakMag(w, sr, f) {
		let m = 0;
		for (const c of [
			-25,
			-12,
			0,
			12,
			25
		]) m = Math.max(m, dftMag(w, sr, f * Math.pow(2, c / 1200)));
		return m;
	}
	/**
	* Oktavfehler nach oben (tiefe Saiten mit schwachem Grundton): Liegt zwischen den Obertönen von f0 jeweils ein Ton
	* bei 1,5 · f0 und 2,5 · f0, dann ist f0 selbst der zweite Oberton und die Grundfrequenz liegt bei f0 / 2.
	*/
	function octaveDown(x, sr, f0, minF) {
		const half = f0 / 2;
		if (half < minF || f0 * 2.5 > 3200) return f0;
		const n = x.length;
		const w = new Float32Array(n);
		for (let i = 0; i < n; i++) w[i] = at(x, i) * (.5 - .5 * Math.cos(2 * Math.PI * i / (n - 1)));
		const m1 = peakMag(w, sr, f0);
		return Math.min(peakMag(w, sr, f0 * 1.5), peakMag(w, sr, f0 * 2.5)) > .3 * m1 ? half : f0;
	}
	function refine(x, sr, f0) {
		const n = x.length;
		const w = new Float32Array(n);
		for (let i = 0; i < n; i++) w[i] = at(x, i) * (.5 - .5 * Math.cos(2 * Math.PI * i / (n - 1)));
		const est = [];
		let maxAmp = 0;
		const grid = [
			-40,
			-25,
			-12,
			0,
			12,
			25,
			40
		];
		for (let h = 1; h <= 6 && f0 * h < 3200; h++) {
			const fh = f0 * h;
			const mags = grid.map((cents) => dftMag(w, sr, fh * Math.pow(2, cents / 1200)));
			let bm = -1;
			let k = 0;
			mags.forEach((m, idx) => {
				if (m > bm) {
					bm = m;
					k = idx;
				}
			});
			if (k === 0 || k === grid.length - 1) continue;
			const l = Math.log(at(mags, k - 1) + 1e-12);
			const m0 = Math.log(at(mags, k) + 1e-12);
			const r = Math.log(at(mags, k + 1) + 1e-12);
			const den = l - 2 * m0 + r;
			const off = den < 0 ? .5 * (l - r) / den : 0;
			const cents = at(grid, k) + off * (at(grid, k + 1) - at(grid, k));
			const amp = at(mags, k);
			maxAmp = Math.max(maxAmp, amp);
			est.push({
				h,
				amp,
				f: fh * Math.pow(2, cents / 1200) / h
			});
		}
		const use = est.filter((e) => e.amp > maxAmp * .12);
		if (!use.length) return f0;
		let sw = 0;
		let sf = 0;
		for (const e of use) {
			const wt = e.amp * Math.sqrt(e.h);
			sw += wt;
			sf += wt * e.f;
		}
		return sf / sw;
	}
	function analyzePitch(buf, sr, opts = {}) {
		const n = buf.length;
		let mean = 0;
		for (let i = 0; i < n; i++) mean += at(buf, i);
		mean /= n;
		const x = new Float32Array(n);
		let rms = 0;
		for (let i = 0; i < n; i++) {
			x[i] = at(buf, i) - mean;
			rms += at(x, i) * at(x, i);
		}
		rms = Math.sqrt(rms / n);
		if (rms < (opts.minRms ?? .002)) return {
			f: 0,
			clarity: 0,
			rms
		};
		const r = mpm(x, sr, opts.minF, opts.maxF);
		if (!r || r.clarity < (opts.minClarity ?? .7)) return {
			f: 0,
			clarity: r ? r.clarity : 0,
			rms
		};
		return {
			f: refine(x, sr, octaveDown(x, sr, r.f, opts.minF ?? 30)),
			clarity: r.clarity,
			rms
		};
	}
	return {
		mpm,
		analyzePitch
	};
}
var shared = createPitchAnalyzer();
/** Tonhöhe eines Zeitsignals. f = 0, wenn zu leise oder zu unklar. */
var analyzePitch = shared.analyzePitch;
var mpm = shared.mpm;
// src/audio/dsp/polyphonic.ts
var at$1 = (a, i) => a[i] ?? 0;
var MAX_HARMONIC = 8;
var MAX_HZ = 3e3;
/** Zwei Töne näher als so viele Cent gelten als dieselbe Spitze (Suchfenster ist ±60 Cent, daher zählt nur echtes Zusammenfallen). */
var COLLIDE_CENTS = 50;
/** Suchfenster um jeden Oberton (± Cent). */
var WINDOW_CENTS = 60;
/** Obertöne anderer Saiten, die als Störer zählen (höhere sind zu schwach). */
var COLLIDE_HARMONIC = 5;
/** Spitzen einer Saite an ihren Obertönen. skip(fk) gibt true für Töne, die mit einer anderen Saite zusammenfallen. */
function findPeaks(db, hz, f0, skip) {
	const n = db.length;
	const median = (lo, hi) => {
		const a = [];
		for (let i = lo; i <= hi; i += 2) a.push(at$1(db, i));
		a.sort((x, y) => x - y);
		return at$1(a, a.length >> 1);
	};
	const found = [];
	for (let k = 1; k <= MAX_HARMONIC; k++) {
		const fk = f0 * k;
		if (fk > MAX_HZ) break;
		if (skip(fk)) continue;
		const lo = Math.max(2, Math.floor(fk * Math.pow(2, -.05) / hz));
		const hi = Math.min(n - 3, Math.ceil(fk * Math.pow(2, WINDOW_CENTS / 1200) / hz));
		if (hi <= lo) continue;
		let pi = lo;
		for (let q = lo; q <= hi; q++) if (at$1(db, q) > at$1(db, pi)) pi = q;
		if (pi === lo || pi === hi) continue;
		const floor = median(Math.max(2, Math.floor(fk * .8 / hz)), Math.min(n - 3, Math.ceil(fk * 1.25 / hz)));
		const a = at$1(db, pi - 1);
		const b = at$1(db, pi);
		const d = at$1(db, pi + 1);
		const den = a - 2 * b + d;
		const delta = den < 0 ? .5 * (a - d) / den : 0;
		found.push({
			k,
			prom: b - floor,
			amp: b,
			cents: 1200 * Math.log2((pi + delta) * hz / fk)
		});
	}
	return found;
}
function judge(found) {
	const strong = found.filter((x) => x.prom > 14 && x.amp > -95);
	if (!(strong.length >= 2)) return {
		active: false,
		cents: null
	};
	const strength = strong.reduce((s, x) => s + x.prom, 0);
	const sorted = strong.map((x) => x.cents).sort((x, y) => x - y);
	const med = at$1(sorted, sorted.length >> 1);
	const good = strong.filter((x) => Math.abs(x.cents - med) < 25);
	let sw = 0;
	let sc = 0;
	for (const x of good) {
		const w = x.prom * Math.min(x.k, 4) ** 2;
		sw += w;
		sc += w * x.cents;
	}
	return {
		active: true,
		cents: sc / sw,
		strength
	};
}
/**
* Misst, welche Saiten klingen und wie weit sie neben der Sollfrequenz liegen. db ist das Pegelspektrum in dB.
* Zwei Durchgänge: Zuerst zählen nur Töne, die keine andere Saite überdeckt (Grundton und Obertöne anderer Saiten).
* Danach dürfen klingende Saiten auch Töne benutzen, die nur mit stillen Saiten zusammenfallen. So bekommt die tiefe
* E-Saite beim Einzelstimmen alle ihre Obertöne, obwohl h und e1 darüber liegen.
*/
function analyzeSpectrum(db, sampleRate, fftSize, freqs) {
	const hz = sampleRate / fftSize;
	const collides = (i, fk, maxH, only) => {
		for (let j = 0; j < freqs.length; j++) {
			if (j === i || only && !only.has(j)) continue;
			const shift = only?.get(j) ?? 0;
			for (let kk = 1; kk <= maxH; kk++) {
				const base = at$1(freqs, j) * kk;
				const near = only ? 65 : COLLIDE_CENTS;
				if (Math.abs(1200 * Math.log2(fk / base)) < near) return true;
				if (only && Math.abs(1200 * Math.log2(fk / base) - shift) < near) return true;
			}
		}
		return false;
	};
	const strict = freqs.map((f0, i) => judge(findPeaks(db, hz, f0, (fk) => collides(i, fk, COLLIDE_HARMONIC))));
	const loud = /* @__PURE__ */ new Map();
	strict.forEach((r, i) => {
		if (r.active && r.cents !== null) loud.set(i, r.cents);
	});
	return freqs.map((f0, i) => judge(findPeaks(db, hz, f0, (fk) => collides(i, fk, MAX_HARMONIC, loud))));
}
function smoothStrings(previous, readings, now) {
	return readings.map((r, i) => {
		const s = previous[i] ?? {
			cents: 0,
			seen: 0,
			live: false,
			fresh: false,
			recent: []
		};
		let { cents, seen, live } = s;
		let recent = s.recent ?? [];
		if (r.active && r.cents !== null) {
			if (!live || Math.abs(r.cents - cents) > 40) recent = [];
			recent = [...recent, r.cents].slice(-9);
			const sorted = [...recent].sort((a, b) => a - b);
			const target = sorted[sorted.length >> 1] ?? r.cents;
			if (!live || recent.length === 1) cents = r.cents;
			else {
				const alpha = Math.min(.5, .09 + Math.abs(target - cents) / 60);
				cents += (target - cents) * alpha;
			}
			seen = now;
			live = true;
		} else if (now - seen > 1500) {
			live = false;
			recent = [];
		}
		return {
			cents,
			seen,
			live,
			fresh: r.active,
			recent
		};
	});
}
/**
* Chromatisches Stimmgerät: die letzten sieben Töne (MIDI) glätten. Ausreißer (Oktav- oder Sprungfehler) werden
* verworfen, nur Werte nahe am Median zählen. null, solange weniger als drei Werte zusammenpassen.
*/
function smoothMidi(history) {
	const sorted = [...history].sort((x, y) => x - y);
	const med = at$1(sorted, sorted.length >> 1);
	const good = history.filter((v) => Math.abs(v - med) < .4);
	return good.length >= 3 ? good.reduce((s, v) => s + v, 0) / good.length : null;
}
/** Verlauf um einen neuen Wert ergänzen, höchstens sieben Werte. */
function pushHistory(history, midi) {
	const next = [...history, midi];
	if (next.length > 7) next.shift();
	return next;
}
/**
* Einzelner Ton, bei bekannten Saiten: Das Zeitsignal wird gefenstert und im Spektrum an den Obertönen der Sollsaiten
* gesucht. Das findet auch tiefe Saiten, deren Grundton das Handy-Mikrofon kaum aufnimmt (es zählen die Obertöne),
* und kennt keine Oktavfehler. Gibt die stärkste Saite als Frequenz zurück, sonst null.
*/
function analyzeKnownString(buf, sampleRate, freqs, fft) {
	const n = buf.length;
	let size = 1;
	while (size < n * 4) size <<= 1;
	const re = new Float32Array(size);
	const im = new Float32Array(size);
	let mean = 0;
	for (let i = 0; i < n; i++) mean += at$1(buf, i);
	mean /= n;
	for (let i = 0; i < n; i++) re[i] = (at$1(buf, i) - mean) * (.5 - .5 * Math.cos(2 * Math.PI * i / (n - 1)));
	fft(re, im);
	const db = new Float32Array(size / 2);
	for (let i = 0; i < size / 2; i++) db[i] = 20 * Math.log10(Math.hypot(at$1(re, i), at$1(im, i)) / (n / 4) + 1e-9);
	const r = analyzeSpectrum(db, sampleRate, size, freqs);
	let best = null;
	r.forEach((x, i) => {
		if (!x.active || x.cents === null) return;
		const s = x.strength ?? 0;
		if (!best || s > best.strength) best = {
			f: at$1(freqs, i) * Math.pow(2, x.cents / 1200),
			string: i,
			strength: s
		};
	});
	return best;
}
// src/audio/context.ts
function createAudioContextProvider(env) {
	let ctx = null;
	let unlocked = false;
	const audioMode = (type) => {
		try {
			if (env.audioSession) env.audioSession.type = type;
		} catch {}
	};
	const ac = () => {
		if (!ctx) {
			const created = env.createContext();
			ctx = created;
			audioMode("playback");
			created.onstatechange = () => {
				if (created.state !== "running") unlocked = false;
			};
		}
		if (ctx.state === "suspended" || ctx.state === "interrupted") ctx.resume();
		return ctx;
	};
	const unlock = () => {
		try {
			const c = ac();
			if (c.state !== "running") c.resume().catch(() => void 0);
			if (!unlocked) {
				const source = c.createBufferSource();
				source.buffer = c.createBuffer(1, 1, 22050);
				source.connect(c.destination);
				source.start(0);
				unlocked = true;
			}
		} catch {}
	};
	const doc = env.document;
	if (doc) {
		for (const type of [
			"touchend",
			"pointerup",
			"click",
			"keydown"
		]) doc.addEventListener(type, () => {
			if (!ctx || ctx.state !== "running") unlock();
		}, {
			capture: true,
			passive: true
		});
		doc.addEventListener("visibilitychange", () => {
			if (!doc.hidden && ctx && ctx.state !== "running") ctx.resume().catch(() => void 0);
		});
	}
	return {
		ac,
		audioMode,
		current: () => ctx
	};
}
// src/audio/Metronome.ts
/**
* Taktgeber mit Vorausplanung auf der Audiozeit: alle 25 ms werden die Klicks der nächsten 120 ms auf dem
* Audio-Kontext eingeplant. So bleibt der Takt auch dann stabil, wenn die Oberfläche kurz ruckelt.
*/
/** Vorausschau und Takt der Planungsschleife. */
var LOOKAHEAD_S = .12;
var TICK_MS = 25;
var Metronome = class {
	audio;
	timers;
	onBeat = null;
	onBar = null;
	onBpm = null;
	bpm = 90;
	num = 4;
	den = 4;
	groups = null;
	accents = null;
	sub = 1;
	swing = false;
	sound = "click";
	volume = .8;
	countIn = 0;
	trainer = {
		on: false,
		step: 2,
		every: 4,
		target: 140
	};
	mute = {
		on: false,
		play: 2,
		mute: 1
	};
	running = false;
	timer = null;
	out = null;
	noise = null;
	keep = null;
	bar = 0;
	pulse = 0;
	subIdx = 0;
	next = 0;
	constructor(audio, timers = {
		setTimeout: (h, ms) => setTimeout(h, ms),
		clearTimeout: (h) => clearTimeout(h)
	}) {
		this.audio = audio;
		this.timers = timers;
	}
	ensureOut() {
		const c = this.audio.ac();
		if (!this.out) {
			this.out = c.createGain();
			this.out.connect(c.destination);
		}
		this.out.gain.value = Math.max(0, Math.min(1, this.volume));
		if (!this.noise) {
			const buffer = c.createBuffer(1, Math.floor(c.sampleRate * .12), c.sampleRate);
			const data = buffer.getChannelData(0);
			for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
			this.noise = buffer;
		}
		return this.out;
	}
	/** Ein Klick zur Audiozeit `time`. level: 3 stark, 2 mittel, 1 schwach, 0 Unterteilung. */
	click(time, level) {
		const out = this.out ?? this.ensureOut();
		const c = this.audio.ac();
		const v = [
			.22,
			.5,
			.72,
			1
		][level] ?? 1;
		const pick = (values) => values[level] ?? values[0];
		const g = c.createGain();
		g.connect(out);
		const tone = (f, dur, vol, type) => {
			const o = c.createOscillator();
			const gg = c.createGain();
			o.type = type;
			o.frequency.value = f;
			gg.gain.setValueAtTime(0, time);
			gg.gain.linearRampToValueAtTime(vol, time + .001);
			gg.gain.exponentialRampToValueAtTime(1e-4, time + dur);
			o.connect(gg).connect(g);
			o.start(time);
			o.stop(time + dur + .02);
		};
		switch (this.sound) {
			case "hat": {
				const s = c.createBufferSource();
				const hp = c.createBiquadFilter();
				const gg = c.createGain();
				s.buffer = this.noise;
				hp.type = "highpass";
				hp.frequency.value = level === 3 ? 5500 : 7500;
				gg.gain.setValueAtTime(0, time);
				gg.gain.linearRampToValueAtTime(.8 * v, time + .0015);
				gg.gain.exponentialRampToValueAtTime(1e-4, time + (level === 3 ? .09 : .035));
				s.connect(hp).connect(gg).connect(g);
				s.start(time);
				s.stop(time + .11);
				break;
			}
			case "wood":
				tone(pick([
					800,
					1e3,
					1250,
					1600
				]), .07, .85 * v, "triangle");
				break;
			case "bell": {
				const f = pick([
					1046,
					1319,
					1568,
					2093
				]);
				tone(f, .3, .5 * v, "sine");
				tone(f * 2.76, .18, .2 * v, "sine");
				break;
			}
			case "sine":
				tone(pick([
					660,
					800,
					990,
					1320
				]), .09, .8 * v, "sine");
				break;
			default: tone(pick([
				800,
				1e3,
				1320,
				1760
			]), .05, .35 * v, "square");
		}
	}
	start() {
		if (this.running) return;
		const c = this.audio.ac();
		this.ensureOut();
		this.running = true;
		try {
			const keep = c.createOscillator();
			const kg = c.createGain();
			kg.gain.value = 2e-5;
			keep.frequency.value = 40;
			keep.connect(kg).connect(c.destination);
			keep.start();
			this.keep = keep;
		} catch {}
		this.bar = 0;
		this.pulse = 0;
		this.subIdx = 0;
		this.next = c.currentTime + .1;
		this.look();
	}
	stop() {
		this.running = false;
		this.timers.clearTimeout(this.timer);
		try {
			if (this.keep) {
				this.keep.stop();
				this.keep.disconnect();
				this.keep = null;
			}
		} catch {}
	}
	look = () => {
		if (!this.running) return;
		const c = this.audio.ac();
		while (this.next < c.currentTime + LOOKAHEAD_S) {
			const n = this.num;
			const info = meterInfo(n, this.den);
			const acc = this.accents && this.accents.length === n ? this.accents : defaultAccents(n, this.den, this.groups);
			const counting = this.bar < this.countIn;
			const rb = this.bar - this.countIn;
			const m = this.mute;
			const muted = !counting && m.on && rb % (m.play + m.mute) >= m.play;
			const at = this.next;
			const delay = Math.max(0, (at - c.currentTime) * 1e3);
			if (this.subIdx === 0) {
				if (this.pulse === 0) {
					const t = this.trainer;
					if (!counting && t.on && rb > 0 && rb % t.every === 0) {
						const nb = t.step >= 0 ? Math.min(t.target, this.bpm + t.step) : Math.max(t.target, this.bpm + t.step);
						if (nb !== this.bpm) {
							this.bpm = nb;
							this.later(delay, () => this.onBpm?.(nb));
						}
					}
					this.later(delay, () => this.onBar?.(rb, counting));
				}
				const level = acc[this.pulse] ?? 0;
				if (!muted && level > 0) this.click(at, level);
				const p = this.pulse;
				const beat = {
					bar: rb,
					counting,
					muted,
					level
				};
				this.later(delay, () => this.onBeat?.(p, beat));
			} else if (!muted) this.click(at, 0);
			const pulseSec = 60 / this.bpm / info.perBeat;
			const subs = this.swing ? 2 : this.sub;
			this.next += this.swing ? this.subIdx === 0 ? pulseSec * 2 / 3 : pulseSec / 3 : pulseSec / subs;
			this.subIdx++;
			if (this.subIdx >= subs) {
				this.subIdx = 0;
				this.pulse++;
				if (this.pulse >= n) {
					this.pulse = 0;
					this.bar++;
				}
			}
		}
		this.timer = this.timers.setTimeout(this.look, TICK_MS);
	};
	/** Rückruf zur Anzeige im richtigen Moment, nur solange der Takt läuft. */
	later(delayMs, fn) {
		this.timers.setTimeout(() => {
			if (this.running) fn();
		}, delayMs);
	}
};
// src/audio/Sampler.ts
var OPEN_STRINGS = [
	40,
	45,
	50,
	55,
	59,
	64
];
function createSampler(deps) {
	const { audio, baseUrl } = deps;
	const now = deps.now ?? (() => performance.now());
	const random = deps.random ?? Math.random;
	const later = deps.setTimeout ?? ((h, ms) => setTimeout(h, ms));
	let meta = null;
	let byMidi = /* @__PURE__ */ new Map();
	let keys = [];
	const loaded = /* @__PURE__ */ new Map();
	const loads = /* @__PURE__ */ new Map();
	let allLoaded = null;
	/** Anzahl wartender Anschläge: solange gewartet wird, lädt der Hintergrund nicht weiter. */
	let waiting = 0;
	let bus = null;
	async function getMeta() {
		if (meta) return meta;
		const r = await deps.fetch(baseUrl + "samples.json");
		if (!r.ok) throw new Error("samples.json");
		const m = await r.json();
		meta = m;
		byMidi = new Map(Object.entries(m).map(([name, s]) => [s.m, name]));
		keys = [...byMidi.keys()].sort((x, y) => x - y);
		return m;
	}
	const nearestKey = (midi) => {
		let best = keys[0] ?? midi;
		let bestDistance = 1e400;
		for (const k of keys) {
			const d = Math.abs(k - midi);
			if (d < bestDistance) {
				bestDistance = d;
				best = k;
			}
		}
		return best;
	};
	/** Eine Aufnahme laden und dekodieren (nur einmal, bei Fehlern darf es später noch einmal versucht werden). */
	function loadNote(name) {
		const existing = loads.get(name);
		if (existing) return existing;
		const p = (async () => {
			const c = audio.ac();
			const r = await deps.fetch(baseUrl + name + ".mp3");
			if (!r.ok) throw new Error(name);
			const bytes = await r.arrayBuffer();
			const raw = await new Promise((ok, no) => {
				const q = c.decodeAudioData(bytes, ok, no);
				if (q && q.then) q.then(ok, no);
			});
			const len = Math.min(raw.length, Math.floor(raw.sampleRate * 6));
			const buf = c.createBuffer(1, len, raw.sampleRate);
			const src = raw.getChannelData(0).subarray(0, len);
			const out = buf.getChannelData(0);
			const fade = Math.floor(raw.sampleRate * .5);
			for (let i = 0; i < len; i++) out[i] = (src[i] ?? 0) * (len - i < fade ? (len - i) / fade : 1);
			const m = meta?.[name];
			if (!m) throw new Error(name);
			loaded.set(m.m, {
				buf,
				cents: m.cents ?? 0,
				gain: Math.max(.4, Math.min(1.6, .14 / (m.rms || .14)))
			});
		})();
		loads.set(name, p);
		p.catch(() => loads.delete(name));
		return p;
	}
	/** Genau die Aufnahme laden, die für diesen Ton gebraucht wird (schnell, ca. 100 bis 300 KB). */
	async function ensureNote(midi) {
		waiting++;
		try {
			await getMeta();
			const k = nearestKey(midi);
			const name = byMidi.get(k);
			if (name === void 0) throw new Error("Keine Aufnahme");
			await loadNote(name);
			return k;
		} finally {
			waiting--;
		}
	}
	/** Alle Aufnahmen im Hintergrund laden (drei gleichzeitig, das schont den Speicher). */
	function warm() {
		if (allLoaded) return allLoaded;
		allLoaded = (async () => {
			const m = await getMeta();
			const rank = (n) => {
				const midi = m[n]?.m ?? 0;
				return Math.min(...OPEN_STRINGS.map((x) => Math.abs(x - midi))) * 10 + Math.abs(midi - 55);
			};
			const names = [...byMidi.values()].sort((x, y) => rank(x) - rank(y));
			let k = 0;
			await Promise.all([
				0,
				1,
				2
			].map(async () => {
				while (k < names.length) {
					while (waiting > 0) await new Promise((r) => later(() => r(null), 40));
					try {
						await loadNote(names[k++] ?? "");
					} catch {}
				}
			}));
		})().catch(() => {
			allLoaded = null;
		});
		return allLoaded;
	}
	/** Ausgang: leichter Raum und ein Begrenzer, damit sechs Saiten zusammen nicht übersteuern. */
	function getBus() {
		const c = audio.ac();
		if (bus && bus.ctx === c) return bus;
		const input = c.createGain();
		const dry = c.createGain();
		const wet = c.createGain();
		const comp = c.createDynamicsCompressor();
		const conv = c.createConvolver();
		dry.gain.value = .86;
		wet.gain.value = .2;
		comp.threshold.value = -14;
		comp.knee.value = 12;
		comp.ratio.value = 4;
		comp.attack.value = .004;
		comp.release.value = .2;
		const sr = c.sampleRate;
		const n = Math.floor(sr * .45);
		const ir = c.createBuffer(2, n, sr);
		for (let ch = 0; ch < 2; ch++) {
			const d = ir.getChannelData(ch);
			let lp = 0;
			for (let k = 0; k < n; k++) {
				lp = .72 * lp + .28 * (random() * 2 - 1);
				d[k] = lp * Math.exp(-k / (sr * .11)) * (k < 90 ? k / 90 : 1);
			}
		}
		conv.buffer = ir;
		input.connect(dry).connect(comp);
		input.connect(conv).connect(wet).connect(comp);
		comp.connect(c.destination);
		bus = {
			ctx: c,
			input
		};
		return bus;
	}
	function playSample(midi, when, gain, pan, key) {
		const s = loaded.get(key);
		if (!s) return null;
		const c = audio.ac();
		const src = c.createBufferSource();
		const g = c.createGain();
		const out = getBus().input;
		const t = c.currentTime + when;
		src.buffer = s.buf;
		src.playbackRate.value = Math.pow(2, ((midi - key) * 100 - s.cents) / 1200);
		g.gain.value = gain * s.gain;
		if (c.createStereoPanner && pan) {
			const p = c.createStereoPanner();
			p.pan.value = pan;
			src.connect(g).connect(p).connect(out);
		} else src.connect(g).connect(out);
		src.start(t);
		return src;
	}
	/**
	* Eine Saite anzupfen. Ist die Aufnahme noch nicht geladen, kommt der Ton, sobald genau sie da ist, und
	* die Wartezeit wird von der Verzögerung abgezogen.
	*/
	function pluck(midi, when = 0, gain = .5, opts = {}) {
		audio.ac();
		if (meta) {
			const k = nearestKey(midi);
			if (loaded.has(k)) return playSample(midi, when, gain, opts.pan, k);
		}
		const t0 = now();
		ensureNote(midi).then((k) => playSample(midi, Math.max(0, when - (now() - t0) / 1e3), gain, opts.pan, k)).catch(() => void 0);
		warm();
		return null;
	}
	/**
	* Akkord anschlagen wie mit der Hand: abwärts von tief nach hoch (oder aufwärts), mit kleinen Unregelmäßigkeiten in
	* Abstand, Lautstärke und Stimmung und leichter Verteilung im Stereobild.
	*/
	function strum(midis, spreadOrOptions = .03, options = {}) {
		let spread;
		let opts;
		if (typeof spreadOrOptions === "object") {
			opts = spreadOrOptions;
			spread = opts.spread ?? .03;
		} else {
			spread = spreadOrOptions;
			opts = options;
		}
		const up = opts.dir === "up";
		const order = up ? [...midis].reverse() : [...midis];
		const n = order.length;
		const rnd = () => random() * 2 - 1;
		later(() => {
			const c = audio.current();
			if (c && c.state !== "running") deps.onBlocked?.();
		}, 700);
		let t = 0;
		order.forEach((m, i) => {
			const pos = i / Math.max(1, n - 1);
			const vel = (up ? .78 + .22 * pos : 1 - .22 * pos) * (1 + rnd() * .08);
			pluck(m, t + Math.max(0, rnd() * .004), .34 * vel, { pan: (up ? 1 - pos : pos) * .6 - .3 });
			t += spread * (1 + rnd() * .25);
		});
	}
	return {
		pluck,
		strum,
		warm
	};
}
// src/audio/dsp/stabilizer.ts
var median = (xs) => {
	const s = [...xs].sort((a, b) => a - b);
	const m = s.length >> 1;
	return s.length % 2 ? s[m] ?? 0 : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2;
};
function createStabilizer(opts = {}) {
	const size = opts.window ?? 9;
	const confirm = opts.confirm ?? 3;
	const gapMs = opts.gapMs ?? 300;
	const base = opts.smoothing ?? .14;
	let hist = [];
	let note = null;
	let shown = 0;
	let lastAt = -1e400;
	let cand = null;
	let misses = 0;
	const reset = () => {
		hist = [];
		note = null;
		shown = 0;
		cand = null;
		misses = 0;
	};
	return {
		reset,
		push(midi, now) {
			if (midi === null) {
				misses++;
				if (now - lastAt > gapMs) reset();
				return note === null ? null : note + shown / 100;
			}
			if (now - lastAt > gapMs) reset();
			lastAt = now;
			misses = 0;
			const n = Math.round(midi);
			if (note === null) {
				note = n;
				hist = [];
				shown = (midi - n) * 100;
			}
			if (n !== note) {
				if (cand && cand.note === n) cand.n++;
				else cand = {
					note: n,
					n: 1
				};
				if (cand.n >= confirm) {
					note = n;
					hist = [];
					shown = (midi - n) * 100;
					cand = null;
				}
				return note + shown / 100;
			}
			cand = null;
			const dev = (midi - note) * 100;
			hist.push(dev);
			if (hist.length > size) hist.shift();
			const med = median(hist);
			if (hist.length >= 4 && Math.abs(dev - med) > 30) return note + shown / 100;
			const target = hist.length >= 3 ? med : dev;
			const delta = Math.abs(target - shown);
			const alpha = Math.min(.6, base + delta / 60);
			shown += (target - shown) * alpha;
			return note + shown / 100;
		}
	};
}
// src/audio/Tuner.ts
/** Stimmgeräte mit Mikrofon: chromatisch (ein Ton) und polyphon (alle Saiten gleichzeitig). */
function createMicPool(getUserMedia, setTimer, graceMs = 600) {
	let stream = null;
	let pending = null;
	let users = 0;
	let gen = 0;
	const live = (s) => s.getTracks().every((t) => t.readyState !== "ended");
	return {
		async acquire(c) {
			users++;
			gen++;
			if (stream && live(stream)) return stream;
			pending ??= getUserMedia(c).finally(() => pending = null);
			try {
				stream = await pending;
			} catch (e) {
				users--;
				throw e;
			}
			return stream;
		},
		release(s, onClosed) {
			users = Math.max(0, users - 1);
			if (users > 0) return;
			const my = ++gen;
			setTimer(() => {
				if (my !== gen || users > 0) return;
				s.getTracks().forEach((t) => t.stop());
				if (stream === s) stream = null;
				onClosed();
			}, graceMs);
		}
	};
}
var RAW_AUDIO = { audio: {
	echoCancellation: false,
	noiseSuppression: false,
	autoGainControl: false
} };
/** Gemeinsame Mikrofonanbindung: öffnen, Quelle und Analyse anlegen, sauber wieder verlassen. */
var MicSession = class {
	deps;
	stopped = false;
	stream = null;
	source = null;
	raf = 0;
	constructor(deps) {
		this.deps = deps;
	}
	/** Öffnet das Mikrofon. Gibt null zurück, wenn die Ansicht inzwischen verlassen wurde. */
	async open(fftSize, smoothing) {
		const c = this.deps.audio.ac();
		this.deps.audio.audioMode("auto");
		this.stopped = false;
		const { mic } = this.deps;
		const stream = mic ? await mic.acquire(RAW_AUDIO) : await this.deps.getUserMedia(RAW_AUDIO);
		if (this.stopped) {
			if (mic) mic.release(stream, () => this.resetAudio());
			else stream.getTracks().forEach((t) => t.stop());
			return null;
		}
		this.stream = stream;
		const source = c.createMediaStreamSource(stream);
		this.source = source;
		const analyser = c.createAnalyser();
		analyser.fftSize = fftSize;
		analyser.smoothingTimeConstant = smoothing;
		source.connect(analyser);
		return {
			c,
			analyser
		};
	}
	/** Mikrofon verlassen: Quelle trennen, Audiomodus zurück auf Wiedergabe, Kontext wecken (sonst bleibt iOS stumm). */
	leave() {
		this.stopped = true;
		this.deps.cancelFrame(this.raf);
		try {
			this.source?.disconnect();
		} catch {}
		this.source = null;
		const stream = this.stream;
		this.stream = null;
		if (this.deps.mic) {
			if (stream) this.deps.mic.release(stream, () => this.resetAudio());
			return;
		}
		stream?.getTracks().forEach((t) => t.stop());
		this.resetAudio();
	}
	resetAudio() {
		const { audio } = this.deps;
		audio.audioMode("playback");
		try {
			const c = audio.ac();
			c.resume().catch(() => void 0);
			this.deps.setTimeout(() => {
				audio.audioMode("playback");
				if (c.state !== "running") c.resume().catch(() => void 0);
			}, 150);
		} catch {}
	}
};
/** Chromatisch: MPM mit Oberton-Verfeinerung, Fenster 16384 Werte (tiefe Saiten brauchen viele Perioden), rund 20 Messungen pro Sekunde. */
var ChromaticTuner = class extends MicSession {
	onPitch;
	getFreqs;
	stab = createStabilizer();
	last = 0;
	/** onPitch bekommt den geglätteten MIDI-Ton (null, wenn unsicher), den Pegel und die Klarheit. */
	constructor(deps, onPitch, getFreqs = () => []) {
		super(deps);
		this.onPitch = onPitch;
		this.getFreqs = getFreqs;
	}
	async start() {
		const session = await this.open(16384, 0);
		if (!session) return;
		const { c, analyser } = session;
		const buf = new Float32Array(analyser.fftSize);
		const loop = (t) => {
			this.raf = this.deps.requestFrame(loop);
			if (t - this.last < 45) return;
			this.last = t;
			analyser.getFloatTimeDomainData(buf);
			const r = analyzePitch(buf, c.sampleRate, {
				minF: 30,
				maxF: 1400,
				minRms: .001
			});
			const freqs = this.getFreqs();
			const known = freqs.length ? analyzeKnownString(buf, c.sampleRate, freqs, fft) : null;
			const raw = known ? freqToMidi(known.f) : r.f > 0 ? freqToMidi(r.f) : null;
			const out = this.stab.push(raw, t);
			const rms = known ? Math.max(r.rms, .002) : r.rms;
			this.onPitch(out, rms, known ? 1 : r.clarity);
		};
		this.raf = this.deps.requestFrame(loop);
	}
	stop() {
		this.stab.reset();
		this.leave();
	}
};
/** Polyphon: Spektrum mit 32768 Punkten, pro Saite werden die ersten Obertöne an der Sollfrequenz gesucht. */
var PolyphonicTuner = class extends MicSession {
	getFreqs;
	onFrame;
	state = [];
	constructor(deps, getFreqs, onFrame) {
		super(deps);
		this.getFreqs = getFreqs;
		this.onFrame = onFrame;
	}
	async start() {
		const session = await this.open(32768, .55);
		if (!session) return;
		const { c, analyser } = session;
		analyser.minDecibels = -120;
		analyser.maxDecibels = -10;
		const db = new Float32Array(analyser.frequencyBinCount);
		let lastAnalysis = -1e400;
		const loop = () => {
			const now = this.deps.now();
			if (now - lastAnalysis >= 40) {
				lastAnalysis = now;
				analyser.getFloatFrequencyData(db);
				const readings = analyzeSpectrum(db, c.sampleRate, analyser.fftSize, this.getFreqs());
				this.state = smoothStrings(this.state, readings, now);
			}
			this.onFrame(this.state);
			this.raf = this.deps.requestFrame(loop);
		};
		loop();
	}
	stop() {
		this.state = [];
		this.leave();
	}
};
// src/audio/PlaybackEngine.ts
/**
* Wiedergabe des Backing-Tracks. Kennt weder DOM noch Ansicht: Änderungen meldet sie über hooks.
* Zwei Wege, je nach Lage:
*  - Engine: der ganze Track liegt dekodiert im Speicher und läuft über Web Audio. Springen, Loop setzen, ändern und
*    verlassen geschehen sofort und samplegenau (Loop-Grenzen der laufenden Quelle werden direkt umgestellt, ein Sprung
*    startet eine neue Quelle).
*  - Audio-Element: bei Tempo ungleich 100 % (die Tonhöhe bleibt erhalten), bei Pause zwischen den Runden und solange
*    der Puffer noch lädt.
*/
function createPlaybackEngine({ audio, state, webAudio, hooks }) {
	const { ac, audioMode } = webAudio;
	let eng = null;
	let buffer = null;
	let idlePos = 0;
	let lastPos = 0;
	let gapTimer = null;
	let playRetry = 0;
	let recovered = false;
	let blob = null;
	let objectUrl = null;
	audio.preload = "auto";
	if ("preservesPitch" in audio) audio.preservesPitch = true;
	else if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = true;
	const canLoop$1 = () => canLoop(state.A, state.B);
	/** Grenzen des gesetzten Loops. Nur aufrufen, wenn canLoop() gilt. */
	const loopA = () => state.A ?? 0;
	const loopB = () => state.B ?? 0;
	const dur = () => Number.isFinite(audio.duration) ? audio.duration : 0;
	const useEngine = () => !!buffer && state.rate === 1 && state.gap === 0 && !state.gone;
	const applyRate = () => {
		audio.defaultPlaybackRate = state.rate;
		audio.playbackRate = state.rate;
	};
	const playElement = () => {
		const pr = audio.play();
		if (!pr || !pr.catch) return;
		pr.catch((e) => {
			if (state.gone || !e) return;
			const name = e.name;
			if (name === "NotAllowedError") hooks.notify("Zum Starten bitte Play antippen");
			else if (name !== "AbortError" && playRetry++ < 2) setTimeout(() => {
				if (!state.gone && audio.paused && !eng) playElement();
			}, 250);
		});
	};
	const enginePos = () => {
		if (!eng) return idlePos;
		return enginePosition({
			p0: eng.p0,
			elapsed: ac().currentTime - eng.t0,
			loop: eng.loop ? {
				a: eng.A ?? 0,
				b: eng.B ?? 0
			} : null,
			dur: dur()
		});
	};
	const cur = () => eng ? enginePos() : audio.paused ? idlePos : audio.currentTime;
	const playing = () => !!eng || !audio.paused;
	const kill = () => {
		if (!eng) return;
		try {
			eng.src.onended = null;
			eng.src.stop();
			eng.src.disconnect();
		} catch {}
		eng = null;
	};
	const start = (pos) => {
		const c = ac();
		kill();
		audioMode("playback");
		const looping = state.loopOn && canLoop$1();
		const p = clamp(looping && pos >= loopB() ? loopA() : pos, 0, Math.max(0, dur() - .02));
		const src = c.createBufferSource();
		const when = c.currentTime + .003;
		src.buffer = buffer;
		if (looping) {
			src.loop = true;
			src.loopStart = loopA();
			src.loopEnd = loopB();
		}
		src.connect(c.destination);
		src.start(when, p);
		eng = {
			src,
			t0: when,
			p0: p,
			A: state.A,
			B: state.B,
			loop: looping
		};
		lastPos = p;
		src.onended = () => {
			if (eng && eng.src === src) {
				idlePos = dur();
				eng = null;
				hooks.playState();
			}
		};
		c.onstatechange = () => {
			if (eng && c.state !== "running") {
				c.resume().catch(() => void 0);
				setTimeout(() => {
					if (eng && ac().state !== "running") toElement(true);
				}, 800);
			}
		};
		hooks.playState();
	};
	const retuneLoop = () => {
		if (!eng) return;
		const p = enginePos();
		const looping = state.loopOn && canLoop$1();
		if (looping && (p >= loopB() || p < loopA() - .5)) {
			start(loopA());
			return;
		}
		eng.p0 = p;
		eng.t0 = ac().currentTime;
		eng.A = state.A;
		eng.B = state.B;
		eng.loop = looping;
		eng.src.loop = looping;
		if (looping) {
			eng.src.loopStart = loopA();
			eng.src.loopEnd = loopB();
		}
		lastPos = p;
	};
	const toElement = (resume) => {
		const p = enginePos();
		kill();
		idlePos = p;
		audio.currentTime = p;
		if (resume) playElement();
		hooks.playState();
	};
	const toEngine = () => {
		const p = audio.currentTime;
		audio.pause();
		idlePos = p;
		start(p);
	};
	const cancelGap = () => {
		if (gapTimer) {
			clearTimeout(gapTimer);
			gapTimer = null;
		}
	};
	/** Position setzen, ohne zu spielen (Audio-Element). */
	const park = (t) => {
		idlePos = t;
		audio.currentTime = t;
	};
	/** Zu t springen, ohne den Loop zu verlassen. */
	const jump = (t) => {
		if (eng) start(t);
		else park(t);
	};
	/** Zu t springen. Liegt t außerhalb des Loops, wird der Loop verlassen. */
	const seek = (target) => {
		const t = clamp(target, 0, dur());
		if (state.loopOn && canLoop$1() && (t < loopA() - .001 || t >= loopB())) {
			state.loopOn = false;
			if (eng) retuneLoop();
			hooks.loopExited();
		}
		if (eng) {
			start(t);
			return;
		}
		park(t);
	};
	const play = () => {
		ac();
		cancelGap();
		let p = cur();
		if (state.loopOn && canLoop$1() && (p < loopA() - .05 || p >= loopB())) p = loopA();
		if (useEngine()) {
			start(p);
			return;
		}
		audio.currentTime = p;
		playElement();
	};
	const pause = () => {
		cancelGap();
		if (eng) {
			idlePos = enginePos();
			kill();
		} else {
			idlePos = audio.currentTime;
			audio.pause();
		}
		hooks.playState();
	};
	const toggle = () => playing() ? pause() : play();
	/**
	* Nach einer Loop-Änderung (neu gesetzt, ein- oder ausgeschaltet, verändert) die Wiedergabe anpassen. Läuft die
	* Engine, werden die Grenzen der Quelle umgestellt. Sonst springt das Audio-Element nach IN, wenn shouldPark(position) gilt.
	*/
	const loopChanged = (shouldPark) => {
		if (eng) retuneLoop();
		else if (shouldPark?.(cur())) park(state.A ?? 0);
	};
	const setRate = (r) => {
		state.rate = clamp(Math.round(r * 100) / 100, .25, 2);
		audio.playbackRate = state.rate;
		if (eng && state.rate !== 1) toElement(true);
		else if (!audio.paused && state.rate === 1 && useEngine()) toEngine();
		hooks.sync();
		hooks.rateChanged();
	};
	const wrap = () => {
		state.rounds++;
		const faster = trainingRate(state.rate, state.rounds, state.train);
		if (faster != null) setRate(faster);
		if (state.gap > 0) {
			audio.pause();
			park(loopA());
			gapTimer = setTimeout(() => {
				gapTimer = null;
				if (!state.gone) playElement();
			}, state.gap * 1e3);
		} else audio.currentTime = loopA();
		hooks.sync();
	};
	/** Neue Spur: Quelle einhängen. Der dekodierte Puffer folgt später (setBuffer). */
	const load = (newBlob) => {
		kill();
		buffer = null;
		idlePos = 0;
		blob = newBlob;
		if (objectUrl) URL.revokeObjectURL(objectUrl);
		objectUrl = URL.createObjectURL(newBlob);
		audio.src = objectUrl;
		applyRate();
	};
	/** Puffer bereit: ab jetzt läuft die Wiedergabe über die Engine (mitten im Spielen nahtlos). */
	const setBuffer = (buf) => {
		buffer = buf;
		if (!audio.paused && state.rate === 1 && state.gap === 0) toEngine();
	};
	/** Einmal pro Bild aufrufen: zählt Runden mit, führt das Audio-Element am Loop-Ende zurück und liefert die Position. */
	const update = () => {
		const t = cur();
		if (eng?.loop) {
			if (t < lastPos - ((eng.B ?? 0) - (eng.A ?? 0)) / 2) {
				state.rounds++;
				hooks.sync();
			}
			lastPos = t;
		}
		if (!eng && state.loopOn && canLoop$1() && !audio.paused && !gapTimer && t >= loopB() - .015) wrap();
		return t;
	};
	/** Die Seite geht in den Hintergrund: iOS hält Web Audio dort an, das Audio-Element läuft weiter. */
	const toBackground = () => {
		if (eng) toElement(true);
	};
	audio.addEventListener("loadedmetadata", () => {
		applyRate();
		hooks.durationKnown();
	});
	audio.addEventListener("canplay", applyRate);
	audio.addEventListener("playing", () => {
		recovered = false;
		playRetry = 0;
		applyRate();
	});
	audio.addEventListener("error", () => {
		if (state.gone || recovered || !blob) return;
		recovered = true;
		const t = audio.currentTime || 0;
		if (objectUrl) URL.revokeObjectURL(objectUrl);
		objectUrl = URL.createObjectURL(blob);
		audio.src = objectUrl;
		audio.currentTime = t;
		hooks.notify("Wiedergabe neu verbunden");
	});
	audio.addEventListener("play", () => {
		applyRate();
		hooks.playState();
		hooks.audioStarted();
	});
	audio.addEventListener("pause", () => hooks.playState());
	audio.addEventListener("ended", () => {
		if (state.loopOn && canLoop$1()) {
			wrap();
			if (!gapTimer) playElement();
		}
	});
	/** Alles anhalten und freigeben. */
	const dispose = () => {
		state.gone = true;
		cancelGap();
		kill();
		buffer = null;
		audio.pause();
		if (objectUrl) {
			URL.revokeObjectURL(objectUrl);
			objectUrl = null;
		}
	};
	return {
		load,
		setBuffer,
		cur,
		dur,
		playing,
		play,
		pause,
		toggle,
		seek,
		jump,
		loopChanged,
		setRate,
		update,
		toBackground,
		dispose
	};
}
// src/audio/dsp/beat-tracking.ts
/**
* Beat-Erkennung: Tempo und Grid eines Tracks automatisch bestimmen. Verfahren wie in der Musikforschung üblich
* (Ellis 2007, "Beat Tracking by Dynamic Programming", mit Tempo-Vorwissen nach Davies/Plumbley):
*  1. Spektrum (36 Mel-artige Bänder, logarithmisch), Onset-Stärke = positiver Spektralfluss
*  2. Tempo aus der Autokorrelation der Onset-Stärke, mit Oktav-Gewichtung und Vorliebe für 120 BPM
*  3. Beat-Folge per dynamischer Programmierung (Taktgefühl gegen Onset-Stärke)
*  4. Ausgleichsgerade durch alle Beats: genaues BPM und Startpunkt, ein starres Grid ohne Wackeln
*  5. Taktanfang (die "Eins") aus dem Bass-Fluss: welche der vier Phasen hat am meisten Kick
* Reine Rechnung auf einem Mono-Signal, läuft in einem Web Worker (siehe workers/beats.worker.ts).
*/
var at = (a, i) => a[i] ?? 0;
function analyseBeats(x, sr) {
	const N = 1024;
	const H = 256;
	const fps = sr / H;
	const frames = Math.floor((x.length - N) / H);
	if (frames < 200) return { error: "zu kurz" };
	const NB = 36;
	const fmin = 40;
	const fmax = Math.min(5e3, sr / 2 - 100);
	const edge = [];
	for (let b = 0; b <= NB; b++) edge.push(Math.round(fmin * Math.pow(fmax / fmin, b / NB) * N / sr));
	for (let b = 1; b <= NB; b++) if (at(edge, b) <= at(edge, b - 1)) edge[b] = at(edge, b - 1) + 1;
	const win = new Float32Array(N);
	for (let i = 0; i < N; i++) win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / 1023);
	const re = new Float32Array(N);
	const im = new Float32Array(N);
	const S = new Float32Array(frames * NB);
	let mx = -1e9;
	for (let f = 0; f < frames; f++) {
		for (let i = 0; i < N; i++) {
			re[i] = at(x, f * H + i) * at(win, i);
			im[i] = 0;
		}
		fft(re, im);
		for (let b = 0; b < NB; b++) {
			let p = 0;
			for (let k = at(edge, b); k < at(edge, b + 1); k++) p += at(re, k) * at(re, k) + at(im, k) * at(im, k);
			p /= at(edge, b + 1) - at(edge, b);
			const d = 10 * Math.log10(p + 1e-10);
			S[f * NB + b] = d;
			if (d > mx) mx = d;
		}
	}
	for (let i = 0; i < S.length; i++) if (at(S, i) < mx - 80) S[i] = mx - 80;
	let lowE = 0;
	while (lowE < NB && at(edge, lowE + 1) * sr / N < 220) lowE++;
	lowE = Math.max(2, lowE);
	const o = new Float32Array(frames);
	const low = new Float32Array(frames);
	for (let f = 1; f < frames; f++) {
		let s = 0;
		let l = 0;
		for (let b = 0; b < NB; b++) {
			const d = at(S, f * NB + b) - at(S, (f - 1) * NB + b);
			if (d > 0) {
				s += d;
				if (b < lowE) l += d;
			}
		}
		o[f] = s / NB;
		low[f] = l / lowE;
	}
	const norm = (a) => {
		let m = 0;
		let v = 0;
		for (let i = 0; i < a.length; i++) m += at(a, i);
		m /= a.length;
		for (let i = 0; i < a.length; i++) v += (at(a, i) - m) * (at(a, i) - m);
		v = Math.sqrt(v / a.length) || 1;
		for (let i = 0; i < a.length; i++) a[i] = Math.max(0, (at(a, i) - m) / v);
	};
	norm(o);
	norm(low);
	const lagMin = Math.floor(fps * 60 / 200);
	const lagMax = Math.ceil(fps * 60 / 55) * 4 + 2;
	const n = frames;
	const ac = new Float32Array(Math.min(lagMax + 2, n - 2));
	for (let l = 1; l < ac.length; l++) {
		let s = 0;
		for (let t = 0; t + l < n; t++) s += at(o, t) * at(o, t + l);
		ac[l] = s / (n - l);
	}
	const acAt = (l) => {
		const i = Math.floor(l);
		const fr = l - i;
		return i + 1 < ac.length ? at(ac, i) * (1 - fr) + at(ac, i + 1) * fr : 0;
	};
	const score = (l) => {
		const bpm = 60 * fps / l;
		const pr = Math.exp(-.5 * Math.pow(Math.log2(bpm / 120) / .8, 2));
		return (acAt(l) + .5 * acAt(2 * l) + .25 * acAt(4 * l)) * pr;
	};
	let best = lagMin;
	let bs = -1;
	let sum = 0;
	let cnt = 0;
	for (let l = lagMin; l <= Math.ceil(fps * 60 / 55); l++) {
		const s = score(l);
		sum += s;
		cnt++;
		if (s > bs) {
			bs = s;
			best = l;
		}
	}
	let lag = best;
	{
		const a = score(best - 1);
		const b = score(best);
		const c = score(best + 1);
		const d = a - 2 * b + c;
		if (d < 0) lag = best + .5 * (a - c) / d;
	}
	while (60 * fps / lag > 165) lag *= 2;
	while (60 * fps / lag < 72) lag /= 2;
	const conf = bs / (sum / cnt + 1e-9);
	const P = lag;
	const loc = new Float32Array(frames);
	for (let t = 0; t < frames; t++) loc[t] = .25 * at(o, t - 1) + .5 * at(o, t) + .25 * at(o, t + 1);
	const lo = Math.round(P / 2);
	const hi = Math.round(2 * P);
	const pen = new Float32Array(hi + 2);
	const TIGHT = 100;
	for (let d = lo; d <= hi; d++) pen[d] = TIGHT * Math.pow(Math.log(d / P), 2);
	const cum = new Float32Array(frames);
	const back = new Int32Array(frames).fill(-1);
	for (let t = 0; t < frames; t++) {
		let bv = -1e9;
		let bi = -1;
		for (let d = lo; d <= hi; d++) {
			const p = t - d;
			if (p < 0) break;
			const v = at(cum, p) - at(pen, d);
			if (v > bv) {
				bv = v;
				bi = p;
			}
		}
		if (bi < 0 || bv < 0) {
			cum[t] = at(loc, t);
			back[t] = -1;
		} else {
			cum[t] = at(loc, t) + bv;
			back[t] = bi;
		}
	}
	let end = frames - 1;
	let ev = -1e9;
	for (let t = frames - 1; t > frames - 1 - Math.round(2 * P) && t >= 0; t--) if (at(cum, t) > ev) {
		ev = at(cum, t);
		end = t;
	}
	const beats = [];
	for (let t = end; t >= 0; t = at(back, t)) {
		beats.push(t);
		if (at(back, t) < 0) break;
	}
	beats.reverse();
	if (beats.length < 8) return { error: "kein Takt gefunden" };
	const first = at(beats, 0);
	const nums = beats.map((b) => Math.round((b - first) / P));
	let keep = beats.map((_, i) => i);
	let c0 = first;
	let c1 = P;
	for (let it = 0; it < 4; it++) {
		let sx = 0;
		let sy = 0;
		let sxx = 0;
		let sxy = 0;
		const m = keep.length;
		for (const i of keep) {
			sx += at(nums, i);
			sy += at(beats, i);
			sxx += at(nums, i) * at(nums, i);
			sxy += at(nums, i) * at(beats, i);
		}
		const den = m * sxx - sx * sx;
		if (!den) break;
		c1 = (m * sxy - sx * sy) / den;
		c0 = (sy - c1 * sx) / m;
		keep = beats.map((_, i) => i).filter((i) => Math.abs(at(beats, i) - (c0 + c1 * at(nums, i))) < .25 * c1);
		if (keep.length < 8) break;
	}
	const spb = c1 * H / sr;
	const lat = N / 4 / sr;
	const bpm = 60 / spb;
	const ph = [
		0,
		0,
		0,
		0
	];
	const pc = [
		0,
		0,
		0,
		0
	];
	for (const i of keep) {
		const t = Math.round(c0 + c1 * at(nums, i));
		const v = at(low, t) + at(low, t - 1) * .5 + at(low, t + 1) * .5;
		const phase = at(nums, i) & 3;
		ph[phase] = at(ph, phase) + v;
		pc[phase] = at(pc, phase) + 1;
	}
	let bp = 0;
	let bq = -1;
	for (let p = 0; p < 4; p++) {
		const q = at(pc, p) ? at(ph, p) / at(pc, p) : 0;
		if (q > bq) {
			bq = q;
			bp = p;
		}
	}
	let off = (c0 * H + N / 2) / sr + lat + bp * spb;
	const bar = 4 * spb;
	off = (off % bar + bar) % bar;
	return {
		bpm,
		off,
		conf,
		beats: keep.length
	};
}
// src/audio/BeatDetector.ts
/**
* Klassische Beat-Erkennung im Worker. Das Signal wird übergeben (nicht kopiert), danach ist mono im Aufrufer leer.
* Der Worker wird nach der Antwort beendet.
*/
function createBeatDetector(createWorker) {
	return (mono, sampleRate) => new Promise((ok, no) => {
		const w = createWorker();
		w.onmessage = (e) => {
			w.terminate();
			const r = e.data;
			if ("error" in r) no(new Error(r.error));
			else ok(r);
		};
		w.onerror = (e) => {
			w.terminate();
			no(new Error(e.message || "Worker-Fehler"));
		};
		w.postMessage({
			x: mono,
			sr: sampleRate
		}, [mono.buffer]);
	});
}
// src/audio/decode.ts
function summarizePcm(buf) {
	const chs = Array.from({ length: buf.numberOfChannels }, (_, k) => buf.getChannelData(k));
	const len = buf.length;
	const per = Math.max(1, Math.floor(buf.sampleRate / 100));
	const n = Math.ceil(len / per);
	const peaks = new Float32Array(n);
	const q = Math.floor(len / 4);
	const mono = new Float32Array(q);
	let mx = 1e-4;
	for (let i = 0; i < n; i++) {
		let m = 0;
		for (let j = i * per, e = Math.min(len, j + per); j < e; j += 2) {
			let v = 0;
			for (const ch of chs) v += Math.abs(ch[j] ?? 0);
			v /= chs.length;
			if (v > m) m = v;
		}
		peaks[i] = m;
		if (m > mx) mx = m;
	}
	for (let i = 0; i < n; i++) peaks[i] = Math.pow((peaks[i] ?? 0) / mx, .75);
	for (let i = 0; i < q; i++) {
		let v = 0;
		for (let k = 0; k < 4; k++) for (const ch of chs) v += ch[4 * i + k] ?? 0;
		mono[i] = v / (4 * chs.length);
	}
	return {
		peaks,
		mono,
		sr: buf.sampleRate / 4
	};
}
/** Audiodatei mit dem Browser dekodieren und auswerten. */
async function decodeTrack(blob) {
	const w = globalThis;
	const Context = w.OfflineAudioContext ?? w.webkitOfflineAudioContext;
	if (!Context) throw new Error("Audio-Dekodierung wird nicht unterstützt");
	const c = new Context(1, 1, 44100);
	const data = await blob.arrayBuffer();
	const buf = await new Promise((ok, no) => {
		const r = c.decodeAudioData(data, ok, no);
		if (r && r.then) r.then(ok, no);
	});
	return {
		...summarizePcm(buf),
		buf
	};
}
// src/ai/BeatThisEngine.ts
function createBeatThisEngine(deps) {
	/** Liefert Beats und Taktanfänge in Sekunden. cancel() bricht ab (Meldung "abgebrochen"). */
	function detect(blob, modelId, onProgress) {
		let worker = null;
		let dead = false;
		let rejectAll = null;
		return {
			promise: (async () => {
				const model = await deps.models.load(modelId);
				if (!model) throw new Error("Modell nicht geladen");
				const pcm = await deps.decodeToMono22k(blob);
				return new Promise((ok, no) => {
					rejectAll = no;
					if (dead) return no(/* @__PURE__ */ new Error("abgebrochen"));
					const w = worker = deps.createWorker();
					w.onmessage = (e) => {
						const d = e.data;
						if (d.type === "progress") onProgress?.(d.p, d.stage);
						else {
							w.terminate();
							if (d.type === "done") ok({
								beats: d.beats,
								downs: d.downs
							});
							else no(new Error(d.error));
						}
					};
					w.onerror = (e) => {
						w.terminate();
						no(new Error(e.message || "Worker-Fehler"));
					};
					w.postMessage({
						pcm,
						model,
						base: deps.baseUrl
					}, [pcm.buffer, model]);
				});
			})(),
			cancel() {
				dead = true;
				worker?.terminate();
				rejectAll?.(/* @__PURE__ */ new Error("abgebrochen"));
			}
		};
	}
	return { detect };
}
// src/ai/ModelManager.ts
var hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
function createModelManager(deps) {
	const timeoutMs = deps.timeoutMs ?? 4e3;
	const spec = (id) => {
		const m = deps.models[id];
		if (!m) throw new Error("Unbekanntes Modell: " + id);
		return m;
	};
	const key = (id) => new Request(deps.cacheKey(spec(id).file));
	/** Ergebnis von work, oder null, wenn der Speicher länger als timeoutMs hängt oder fehlschlägt. */
	const guarded = (work) => Promise.race([work().catch(() => null), new Promise((resolve) => deps.setTimeout(() => resolve(null), timeoutMs))]);
	const fromCache = async (id) => {
		if (!deps.caches) return null;
		try {
			const hit = await (await deps.caches.open(deps.cacheName)).match(key(id));
			if (!hit) return null;
			const buf = await hit.arrayBuffer();
			return buf.byteLength === spec(id).bytes ? buf : null;
		} catch {
			return null;
		}
	};
	const toCache = async (id, data) => {
		if (!deps.caches) return false;
		try {
			await (await deps.caches.open(deps.cacheName)).put(key(id), new Response(data, { headers: { "content-type": "application/octet-stream" } }));
			return true;
		} catch {
			return false;
		}
	};
	const fromStore = async (id) => {
		try {
			const b = await deps.store.get(id);
			return b && b.byteLength === spec(id).bytes ? b : null;
		} catch {
			return null;
		}
	};
	/** Ob das Modell auf dem Gerät liegt. Mit Zeitlimit: in manchen Browsern (privater Modus) hängt die Cache-API. */
	async function has(id) {
		if (await guarded(async () => {
			if (!deps.caches) return false;
			return !!await (await deps.caches.open(deps.cacheName)).match(key(id));
		})) return true;
		return !!await guarded(() => fromStore(id));
	}
	/** Modelldaten holen. Fehlt der Eintrag im Cache, wird er aus IndexedDB wiederhergestellt. */
	async function load(id) {
		const cached = await fromCache(id);
		if (cached) return cached;
		const stored = await fromStore(id);
		if (stored) {
			await toCache(id, new Blob([stored]));
			return stored;
		}
		return null;
	}
	async function remove(id) {
		try {
			await deps.caches?.open(deps.cacheName).then((c) => c.delete(key(id)));
		} catch {}
		try {
			await deps.store.delete(id);
		} catch {}
	}
	/** Lädt das Modell herunter, prüft Größe und Prüfsumme und legt es in beiden Ablagen ab. Bricht über signal ab. */
	async function download(id, onProgress, signal) {
		const m = spec(id);
		const res = await deps.fetch(deps.baseUrl + m.file, signal ? { signal } : {});
		if (!res.ok) throw new Error("Download fehlgeschlagen (" + res.status + ")");
		if (!res.body) throw new Error("Download fehlgeschlagen (keine Daten)");
		const total = Number(res.headers.get("content-length")) || m.bytes;
		const reader = res.body.getReader();
		const parts = [];
		let got = 0;
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			parts.push(value);
			got += value.length;
			onProgress?.(Math.min(1, got / total));
		}
		const blob = new Blob(parts);
		const buf = await blob.arrayBuffer();
		if (buf.byteLength !== m.bytes || hex(await deps.sha256(buf)) !== m.sha) throw new Error("Prüfsumme stimmt nicht, Datei verworfen");
		let stored = await toCache(id, blob);
		try {
			await deps.store.put(id, buf);
			stored = true;
		} catch {}
		if (!stored) throw new Error("Speichern nicht möglich (Speicher voll?)");
		try {
			await deps.storage?.persist?.();
		} catch {}
	}
	async function persisted() {
		try {
			return !!await deps.storage?.persisted?.();
		} catch {
			return false;
		}
	}
	return {
		has,
		load,
		remove,
		download,
		persisted,
		models: deps.models
	};
}
/** Binärspeicher in IndexedDB (Datenbank openfret-nn, Speicher m): dasselbe Format wie die bisherige App. */
function createIdbBinaryStore(factory, name = "openfret-nn", storeName = "m") {
	let opened = null;
	const open = () => opened ??= new Promise((ok, no) => {
		const r = factory.open(name, 1);
		r.onupgradeneeded = () => void r.result.createObjectStore(storeName);
		r.onsuccess = () => ok(r.result);
		r.onerror = () => no(r.error ?? /* @__PURE__ */ new Error("Datenbank nicht verfügbar"));
	});
	const run = async (mode, work) => {
		const db = await open();
		return new Promise((ok, no) => {
			const t = db.transaction(storeName, mode);
			let out;
			const q = work(t.objectStore(storeName));
			if (q) q.onsuccess = () => {
				out = q.result;
			};
			t.oncomplete = () => ok(out);
			t.onerror = t.onabort = () => no(t.error ?? /* @__PURE__ */ new Error("Speichern abgebrochen"));
		});
	};
	return {
		get: (id) => run("readonly", (s) => s.get(id)),
		put: (id, data) => run("readwrite", (s) => s.put(data, id)),
		delete: (id) => run("readwrite", (s) => s.delete(id))
	};
}
var BEAT_THIS_BASE = `https://huggingface.co/openmirlab/beat-this-onnx/resolve/1677583e5382330c61ea206c5b84a1460f5cbe0a/`;
var BEAT_THIS_MODELS = {
	final0: {
		id: "final0",
		label: "Genau",
		file: "beat_this_final0.onnx",
		bytes: 83164295,
		sha: "44405c59fe2448e89bada9b2aba865268f510a4e7643cec91023fdf92497981d",
		note: "beste Genauigkeit, braucht viel Arbeitsspeicher und Zeit"
	},
	small0: {
		id: "small0",
		label: "Schnell",
		file: "beat_this_small0.onnx",
		bytes: 0xa11735,
		sha: "74b5d843cf6ace5fd67045b3fa3825a1ed1d4c04ccc6063631484efa2455846d",
		note: "fast so genau, deutlich schneller und sparsamer"
	}
};
var isBeatThisModel = (id) => Object.hasOwn(BEAT_THIS_MODELS, id);
// src/features/metronome/model.ts
/**
* Metronom: Einstellungen und ihre Regeln als reine Funktionen (kein DOM, kein Audio, keine Zeit).
* reduce() liefert immer ein neues Objekt.
*/
var BPM_MIN = 20;
var BPM_MAX = 300;
var ACCENT_NAMES = [
	"stumm",
	"schwach",
	"mittel",
	"stark"
];
/** Vorgeschlagene Taktarten (Zähler, Nenner) */
var SIGNATURES = [
	[2, 4],
	[3, 4],
	[4, 4],
	[5, 4],
	[6, 4],
	[7, 4],
	[2, 2],
	[3, 2],
	[4, 2],
	[3, 8],
	[5, 8],
	[6, 8],
	[7, 8],
	[9, 8],
	[11, 8],
	[12, 8],
	[6, 16],
	[9, 16]
];
var MAX_BEATS = 24;
var DEFAULTS = {
	bpm: 90,
	num: 4,
	den: 4,
	groups: null,
	acc: {},
	sub: 1,
	swing: false,
	sound: "click",
	volume: .8,
	countIn: 0,
	trainer: {
		on: false,
		step: 2,
		every: 4,
		target: 140
	},
	mute: {
		on: false,
		play: 2,
		mute: 1
	}
};
var clamp$2 = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
var clampBpm = (v) => clamp$2(Math.round(v), 20, 300);
/** Einstellungen aus dem gespeicherten Stand der App aufbauen. */
function createSettings(saved) {
	const m = saved.metro ?? {};
	return {
		...DEFAULTS,
		bpm: saved.bpm,
		num: saved.beats || 4,
		sub: saved.sub || 1,
		...m,
		acc: { ...m.acc ?? {} },
		trainer: {
			...DEFAULTS.trainer,
			...m.trainer ?? {}
		},
		mute: {
			...DEFAULTS.mute,
			...m.mute ?? {}
		}
	};
}
/** Schlaggruppen der Taktart: die gewählten, solange sie zur Taktlänge passen, sonst die Standardgruppen */
function groupsOf(ms) {
	const g = ms.groups;
	return g && g.reduce((x, y) => x + y, 0) === ms.num ? g : meterInfo(ms.num, ms.den).groups;
}
/** Schlüssel, unter dem die Betonungen zu dieser Taktart und Gruppierung gemerkt werden */
var accentKey = (ms) => `${ms.num}/${ms.den}:${groupsOf(ms).join("+")}`;
/** Betonung je Schlag (0 stumm bis 3 stark): die gemerkte, sonst die Standardbetonung */
function accentsOf(ms) {
	const a = ms.acc[accentKey(ms)];
	return a && a.length === ms.num ? a : defaultAccents(ms.num, ms.den, groupsOf(ms));
}
function engineConfig(ms) {
	return {
		num: ms.num,
		den: ms.den,
		groups: groupsOf(ms),
		accents: accentsOf(ms),
		sub: ms.swing ? 2 : ms.sub,
		swing: ms.swing,
		sound: ms.sound,
		volume: ms.volume,
		countIn: ms.countIn,
		trainer: { ...ms.trainer },
		mute: { ...ms.mute }
	};
}
/** Stepper: Schrittweite je Klick und Wertebereich */
var STEPPERS = {
	trs: (s, dir) => ({
		...s,
		trainer: {
			...s.trainer,
			step: clamp$2(s.trainer.step + dir, -20, 20) || dir
		}
	}),
	tre: (s, dir) => ({
		...s,
		trainer: {
			...s.trainer,
			every: clamp$2(s.trainer.every + dir, 1, 32)
		}
	}),
	trt: (s, dir) => ({
		...s,
		trainer: {
			...s.trainer,
			target: clamp$2(s.trainer.target + dir * 5, 20, 300)
		}
	}),
	mup: (s, dir) => ({
		...s,
		mute: {
			...s.mute,
			play: clamp$2(s.mute.play + dir, 1, 16)
		}
	}),
	mum: (s, dir) => ({
		...s,
		mute: {
			...s.mute,
			mute: clamp$2(s.mute.mute + dir, 1, 16)
		}
	})
};
/** Eine Änderung anwenden. */
function reduce(ms, action) {
	switch (action.type) {
		case "bpm": return {
			...ms,
			bpm: clampBpm(action.value)
		};
		case "accent": {
			const a = [...accentsOf(ms)];
			a[action.index] = ((a[action.index] ?? 0) + 1) % 4;
			return {
				...ms,
				acc: {
					...ms.acc,
					[accentKey(ms)]: a
				}
			};
		}
		case "groups": return {
			...ms,
			groups: action.groups
		};
		case "subdivision": return action.value === "sw" ? {
			...ms,
			swing: true
		} : {
			...ms,
			swing: false,
			sub: action.value
		};
		case "countIn": return {
			...ms,
			countIn: action.value
		};
		case "signature": return {
			...ms,
			num: action.num,
			den: action.den,
			groups: null
		};
		case "beats": return {
			...ms,
			num: clamp$2(ms.num + action.delta, 1, 24),
			groups: null
		};
		case "toggleTrainer": {
			const on = !ms.trainer.on;
			return {
				...ms,
				trainer: {
					...ms.trainer,
					on,
					target: on && ms.trainer.target <= ms.bpm ? Math.min(300, ms.bpm + 30) : ms.trainer.target
				}
			};
		}
		case "toggleMute": return {
			...ms,
			mute: {
				...ms.mute,
				on: !ms.mute.on
			}
		};
		case "step": {
			const f = STEPPERS[action.id];
			if (!f) throw new RangeError("Unbekannter Stepper: " + action.id);
			return f(ms, action.dir);
		}
		case "sound": return {
			...ms,
			sound: action.value
		};
		case "volume": return {
			...ms,
			volume: action.value
		};
		default: throw new RangeError("Unbekannte Änderung: " + action.type);
	}
}
// src/features/metronome/tap.ts
/** Tap-Tempo: aus den Zeitpunkten der letzten Tipper das Tempo bestimmen (reine Funktion). */
var WINDOW_MS = 2500;
/** taps: bisherige Zeitpunkte in ms, now: Zeitpunkt des neuen Tippers in ms. */
function registerTap(taps, now) {
	const kept = [...taps.filter((t) => now - t < WINDOW_MS), now].slice(-6);
	const first = kept[0] ?? now;
	const last = kept[kept.length - 1] ?? now;
	if (kept.length < 2) return {
		taps: kept,
		bpm: null
	};
	return {
		taps: kept,
		bpm: 6e4 / ((last - first) / (kept.length - 1))
	};
}
// src/features/metronome/controller.ts
/** Metronom: Ablauf zwischen Einstellungen, Klangquelle und Speicher. Kennt kein DOM; alles Äußere wird übergeben. */
function createController({ engine, load, save, audioClock, keepAwake, now }) {
	let ms = createSettings(load());
	let taps = [];
	const persist = () => save({
		metro: ms,
		bpm: ms.bpm,
		beats: ms.num,
		sub: ms.sub
	});
	const applyVolume = () => {
		engine.volume = ms.volume;
		if (engine.out) engine.out.gain.value = ms.volume;
	};
	/** Die Einstellungen an die Klangquelle übergeben. Das Tempo nur, solange sie nicht läuft: sonst bestimmt es der Trainer. */
	function apply() {
		Object.assign(engine, engineConfig(ms));
		if (!engine.running) engine.bpm = ms.bpm;
		if (engine.out) engine.out.gain.value = ms.volume;
	}
	/** Eine Änderung anwenden, speichern und an die Klangquelle weitergeben. Gibt die neuen Einstellungen zurück. */
	function dispatch(action) {
		ms = reduce(ms, action);
		persist();
		if (action.type === "bpm") engine.bpm = ms.bpm;
		else if (action.type === "volume") applyVolume();
		else apply();
		return ms;
	}
	/** Start oder Stopp. Gibt zurück, ob es danach läuft. */
	function toggleRun() {
		if (engine.running) {
			engine.stop();
			engine.bpm = ms.bpm;
			keepAwake(false);
			return false;
		}
		audioClock.unlock();
		apply();
		engine.bpm = ms.bpm;
		engine.start();
		keepAwake(true);
		return true;
	}
	/** Ein Tipper. Ab dem zweiten wird das Tempo gesetzt; gibt es zurück, sonst null. */
	function tap() {
		const r = registerTap(taps, now());
		taps = r.taps;
		return r.bpm === null ? null : dispatch({
			type: "bpm",
			value: r.bpm
		}).bpm;
	}
	/** Den gewählten Klang einmal anspielen */
	function previewSound() {
		audioClock.unlock();
		engine.ensureOut();
		engine.click(audioClock.now() + .02, 3);
	}
	return {
		settings: () => ms,
		accents: () => accentsOf(ms),
		running: () => engine.running,
		apply,
		dispatch,
		toggleRun,
		tap,
		previewSound
	};
}
// src/features/metronome/hold-repeat.ts
function createHoldRepeat({ onStep, delay = 420, every = 80, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (id) => clearTimeout(id) }) {
	let timer = null;
	let repeated = false;
	let value;
	const tick = () => {
		repeated = true;
		onStep(value);
		timer = setTimer(tick, every);
	};
	function stop() {
		if (timer !== null) clearTimer(timer);
		timer = null;
	}
	return {
		/** Gedrückt: nach delay ms beginnt die Wiederholung mit dem Wert v */
		start(v) {
			stop();
			repeated = false;
			value = v;
			timer = setTimer(tick, delay);
		},
		stop,
		/** Wurde seit dem Drücken schon wiederholt? Dann ist der folgende Klick kein eigener Schritt. Setzt die Anzeige zurück. */
		consumeRepeated() {
			const r = repeated;
			repeated = false;
			return r;
		}
	};
}
// src/features/metronome/html.ts
/** Metronom: HTML als reine Funktionen aus den Einstellungen (kein DOM-Zugriff). */
var SUBDIVISIONS = [
	[1, "Aus"],
	[2, "1/8"],
	[3, "Triole"],
	[4, "1/16"],
	["sw", "Swing"]
];
var COUNT_INS = [
	[0, "Aus"],
	[1, "1 Takt"],
	[2, "2 Takte"]
];
var DENOMINATORS = [
	2,
	4,
	8,
	16
];
/** Zähler mit Minus und Plus. `id` sagt dem Handler, welcher Wert gemeint ist. */
var stepperHtml = (id, value) => `<span class="stp"><button data-st="${id}-" aria-label="weniger">−</button><b class="num">${value}</b><button data-st="${id}+" aria-label="mehr">+</button></span>`;
var segmentHtml = (id, options, isOn) => `<div class="seg" id="${id}">${options.map(([v, l]) => `<button data-v="${v}" class="${isOn(v) ? "on" : ""}">${l}</button>`).join("")}</div>`;
var switchHtml = (id, on, label) => `<button class="sw${on ? " on" : ""}" id="${id}" role="switch" aria-checked="${on}" aria-label="${label}"><i></i></button>`;
var settingRow = (label, control, cls = "") => `<li class="set${cls}"><div class="l">${label}</div>${control}</li>`;
var detailRow = (label, control) => settingRow(label, control, " mdet");
/** Ein Schlag-Knopf. Die Betonung (0 bis 3) bestimmt Aussehen und Beschriftung. */
var pulseHtml = (index, level) => `<button class="mp l${level}" data-p="${index}" aria-label="${pulseLabel(index, level)}"><i></i><i></i><i></i></button>`;
var pulseLabel = (index, level) => `Schlag ${index + 1}, ${ACCENT_NAMES[level]}`;
/** Alle Schläge, nach Gruppen zusammengefasst */
function pulsesHtml(groups, accents) {
	let index = 0;
	return groups.map((n) => `<span class="mg">${Array.from({ length: n }, () => {
		const i = index++;
		return pulseHtml(i, accents[i] ?? 0);
	}).join("")}</span>`).join("");
}
var trainerRows = (t) => t.on ? detailRow("Schritt (BPM)", stepperHtml("trs", (t.step > 0 ? "+" : "") + t.step)) + detailRow("Alle … Takte", stepperHtml("tre", t.every)) + detailRow("Bis Tempo (BPM)", stepperHtml("trt", t.target)) : "";
var muteRows = (m) => m.on ? detailRow("Takte spielen", stepperHtml("mup", m.play)) + detailRow("Takte stumm", stepperHtml("mum", m.mute)) : "";
var groupChips = (options, groups) => options ? `<div class="chips mgr" id="gr">${options.map((o) => `<button class="chip${o.join("+") === groups.join("+") ? " on" : ""}" data-g="${o.join("+")}">${o.join(" + ")}</button>`).join("")}</div>` : "";
var TEMPO_BUTTONS = (d) => `<button class="btn" data-d="${d}">${d > 0 ? "+" : "−"}${Math.abs(d)}</button>`;
/** Die ganze Ansicht. */
function metronomeHtml({ ms, groups, accents, groupOptions, running, again }) {
	return `<div class="metro${again ? " again" : ""}">
      <button class="bpm num" id="bpm" aria-label="BPM eingeben">${ms.bpm}</button>
      <div class="mu" id="mu"></div><div class="mn" id="bn"></div>
      <div class="mpulses" id="bt">${pulsesHtml(groups, accents)}</div>
      ${groupChips(groupOptions, groups)}
      <div class="mslide">${TEMPO_BUTTONS(-5)}${TEMPO_BUTTONS(-1)}
        <input type="range" id="sl" min="20" max="300" value="${ms.bpm}" aria-label="Tempo">${TEMPO_BUTTONS(1)}${TEMPO_BUTTONS(5)}</div>
      <div class="mact"><button class="btn big" id="tap">Tippen</button><button class="btn pri big" id="ss">${running ? "Stopp" : "Start"}</button></div>
      <div class="mst" id="mst" aria-live="polite"></div>
      <div class="card mset"><ul class="list">
        ${settingRow("Taktart", `<button class="mts" id="ts" aria-label="Taktart ändern"><span class="num">${ms.num}</span><i></i><span class="num">${ms.den}</span></button>`)}
        ${settingRow("Unterteilung", segmentHtml("sb", SUBDIVISIONS, (v) => v === "sw" ? ms.swing : !ms.swing && v === ms.sub), " stk")}
        ${settingRow("Klang", `<select class="inp" id="so">${Object.entries(SOUNDS).map(([k, l]) => `<option value="${k}"${k === ms.sound ? " selected" : ""}>${l}</option>`).join("")}</select>`)}
        ${settingRow("Lautstärke", `<input type="range" id="vo" min="0" max="1" step="0.01" value="${ms.volume}" aria-label="Lautstärke">`)}
        ${settingRow("Vorzähler", segmentHtml("ci", COUNT_INS, (v) => ms.countIn === v), " stk")}
        ${settingRow("Tempo-Trainer<small>Erhöht das Tempo Schritt für Schritt</small>", switchHtml("trs", ms.trainer.on, "Tempo-Trainer"))}
        ${trainerRows(ms.trainer)}
        ${settingRow("Stumme Takte<small>Zum Üben des inneren Tempos</small>", switchHtml("mus", ms.mute.on, "Stumme Takte"))}
        ${muteRows(ms.mute)}
      </ul></div></div>`;
}
/** Die beiden Zeilen unter der Tempoanzeige: Schlageinheit und Tempobezeichnung */
function tempoLines(bpm, num, den) {
	const u = beatUnit(num, den), tm = tempoMarking(bpm * u.q);
	return {
		unit: `<b>${u.sym}</b> = ${bpm} <span class="mut">· ${u.word}</span>`,
		name: `${tm.name} <small>${tm.hi > 900 ? tm.lo + "+" : tm.lo + " bis " + tm.hi} ♩</small>`
	};
}
/** Das Blatt zur Wahl der Taktart */
function signatureSheetHtml(ms) {
	return `<div class="row"><h3 class="grow" style="color:var(--os-color-text-primary);font-size:20px">Taktart</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    <div class="sigs">${SIGNATURES.map(([n, d]) => `<button class="sig${n === ms.num && d === ms.den ? " on" : ""}" data-sg="${n}/${d}"><span class="num">${n}</span><i></i><span class="num">${d}</span></button>`).join("")}</div>
    <div class="card" style="margin-top:12px"><ul class="list"><li class="set"><div class="l">Eigene Taktart</div><div class="row" style="gap:8px;flex-wrap:nowrap">${stepperHtml("sn", ms.num)}<b>/</b><div class="seg" id="sd">${DENOMINATORS.map((d) => `<button data-d="${d}" class="${ms.den === d ? "on" : ""}">${d}</button>`).join("")}</div></div></li></ul></div>
    <p class="help" style="margin-top:10px">Bei 6/8, 9/8 und 12/8 zählt das Metronom punktierte Schläge (je drei Achtel), bei 5/8, 7/8 und 11/8 in Gruppen wie 2 + 2 + 3.</p>`;
}
// src/features/metronome/view.ts
/** Metronom: die Ansicht. Regeln stehen in model.ts, HTML in html.ts, der Ablauf in controller.ts. */
var setText = (sel, v) => {
	const e = $opt(sel);
	if (e) e.textContent = String(v);
};
var setHtml = (sel, v) => {
	const e = $opt(sel);
	if (e) e.innerHTML = v;
};
var markOn = (sel, isOn) => $$(sel + " button").forEach((b) => b.classList.toggle("on", isOn(b.dataset["v"] ?? "")));
function createMetronomeView({ createEngine, audioClock }) {
	let engine = null;
	return async function viewMetronome() {
		setTop(`<h1>Metronom</h1>`);
		const eng = engine = engine || createEngine();
		const ctl = createController({
			engine: eng,
			load: () => S,
			save,
			audioClock,
			keepAwake: (on) => void keepAwake(on),
			now: () => performance.now()
		});
		/** Tempo, Schlageinheit und Tempobezeichnung anzeigen (auch für das vom Trainer geänderte Tempo) */
		const showTempo = (bpm) => {
			const { num, den } = ctl.settings();
			const lines = tempoLines(bpm, num, den);
			setHtml("#mu", lines.unit);
			setHtml("#bn", lines.name);
			setText("#bpm", bpm);
			const slider = $opt("#sl");
			if (slider) slider.value = String(bpm);
		};
		const render = () => {
			const sy = scrollY;
			const ms = ctl.settings();
			main.innerHTML = metronomeHtml({
				ms,
				groups: groupsOf(ms),
				accents: accentsOf(ms),
				groupOptions: meterInfo(ms.num, ms.den).options,
				running: ctl.running(),
				again: !!main.querySelector(".metro")
			});
			window.scrollTo(0, sy);
			showTempo(ms.bpm);
		};
		const changeBpm = (v) => showTempo(ctl.dispatch({
			type: "bpm",
			value: v
		}).bpm);
		const apply = (action) => void ctl.dispatch(action);
		const applyAndRender = (action) => {
			apply(action);
			render();
		};
		const setStatus = (txt) => setText("#mst", txt);
		eng.onBeat = (p, info) => {
			const b = $$("#bt .mp")[p];
			if (b) {
				b.classList.add("lit");
				setTimeout(() => b.classList.remove("lit"), 120);
			}
			const bt = $opt("#bt");
			if (bt) bt.classList.toggle("silent", !!info.muted);
			setStatus(info.counting ? `Vorzähler · Schlag ${p + 1}` : `Takt ${info.bar + 1} · Schlag ${p + 1}${info.muted ? " · stumm" : ""}`);
		};
		eng.onBpm = showTempo;
		const hold = createHoldRepeat({ onStep: (d) => changeBpm(ctl.settings().bpm + d) });
		const editBpm = () => {
			const button = $("#bpm");
			const input = document.createElement("input");
			Object.assign(input, {
				type: "number",
				inputMode: "numeric",
				className: "bpm num bpmin",
				value: String(ctl.settings().bpm),
				min: "20",
				max: "300"
			});
			button.replaceWith(input);
			input.focus();
			input.select();
			const finish = (ok) => {
				if (ok && input.value) changeBpm(+input.value);
				render();
			};
			input.onblur = () => finish(true);
			input.onkeydown = (ev) => {
				if (ev.key === "Enter" || ev.key === "Escape") {
					input.onblur = null;
					finish(ev.key === "Enter");
				}
			};
		};
		const openSignatureSheet = () => {
			sheet(signatureSheetHtml(ctl.settings()), (el, close) => {
				const choose = (action) => {
					apply(action);
					close();
					render();
				};
				$$("[data-sg]", el).forEach((b) => b.onclick = () => {
					const [num = 4, den = 4] = (b.dataset["sg"] ?? "").split("/").map(Number);
					choose({
						type: "signature",
						num,
						den
					});
				});
				$$("[data-st]", el).forEach((b) => b.onclick = () => choose({
					type: "beats",
					delta: (b.dataset["st"] ?? "").endsWith("+") ? 1 : -1
				}));
				$$("#sd button", el).forEach((b) => b.onclick = () => choose({
					type: "signature",
					num: ctl.settings().num,
					den: +(b.dataset["d"] ?? 4)
				}));
			});
		};
		const cycleAccent = (pulse) => {
			const i = +(pulse.dataset["p"] ?? 0);
			apply({
				type: "accent",
				index: i
			});
			const level = ctl.accents()[i] ?? 0;
			pulse.className = `mp l${level}`;
			pulse.setAttribute("aria-label", pulseLabel(i, level));
		};
		const chooseSubdivision = (el) => {
			const v = el.dataset["v"] === "sw" ? "sw" : +(el.dataset["v"] ?? 1);
			apply({
				type: "subdivision",
				value: v
			});
			const ms = ctl.settings();
			markOn("#sb", (x) => x === "sw" ? ms.swing : !ms.swing && +x === ms.sub);
		};
		const chooseCountIn = (el) => {
			apply({
				type: "countIn",
				value: +(el.dataset["v"] ?? 0)
			});
			markOn("#ci", (x) => +x === ctl.settings().countIn);
		};
		const toggleRun = () => {
			if (!ctl.toggleRun()) {
				setStatus("");
				showTempo(ctl.settings().bpm);
			}
			$("#ss").textContent = ctl.running() ? "Stopp" : "Start";
		};
		const stepper = (el) => {
			const st = el.dataset["st"] ?? "";
			applyAndRender({
				type: "step",
				id: st.slice(0, -1),
				dir: st.endsWith("+") ? 1 : -1
			});
		};
		const tapTempo = () => {
			const bpm = ctl.tap();
			if (bpm !== null) showTempo(bpm);
		};
		const CLICKS = [
			["[data-d]", (el) => {
				if (!hold.consumeRepeated()) changeBpm(ctl.settings().bpm + +(el.dataset["d"] ?? 0));
			}],
			[".mp", cycleAccent],
			["[data-g]", (el) => applyAndRender({
				type: "groups",
				groups: (el.dataset["g"] ?? "").split("+").map(Number)
			})],
			["#sb [data-v]", chooseSubdivision],
			["#ci [data-v]", chooseCountIn],
			["#ss", toggleRun],
			["#tap", tapTempo],
			["#ts", openSignatureSheet],
			["#trs", () => applyAndRender({ type: "toggleTrainer" })],
			["#mus", () => applyAndRender({ type: "toggleMute" })],
			["[data-st]", stepper],
			["#bpm", editBpm]
		];
		main.onclick = (e) => {
			for (const [selector, handler] of CLICKS) {
				const el = e.target.closest(selector);
				if (el) return handler(el);
			}
		};
		main.onpointerdown = (e) => {
			const d = e.target.closest("[data-d]");
			if (d) hold.start(+(d.dataset["d"] ?? 0));
		};
		main.onpointerup = main.onpointercancel = main.onpointerleave = hold.stop;
		main.oninput = (e) => {
			const t = e.target;
			if (t.id === "sl") changeBpm(+t.value);
			if (t.id === "vo") apply({
				type: "volume",
				value: +t.value
			});
		};
		main.onchange = (e) => {
			const t = e.target;
			if (t.id === "so") {
				apply({
					type: "sound",
					value: t.value
				});
				ctl.previewSound();
			}
		};
		render();
		ctl.apply();
		onLeave(() => {
			hold.stop();
			eng.onBeat = eng.onBar = eng.onBpm = null;
		});
	};
}
// src/app/browser-audio.ts
/** Der Klang der laufenden App, verdrahtet mit Web Audio, Mikrofon und Zeitgeber des Browsers. */
function createBrowserAudio({ samplesUrl }) {
	const provider = createAudioContextProvider({
		createContext: () => {
			const w = globalThis;
			const Context = w.AudioContext ?? w.webkitAudioContext;
			if (!Context) throw new Error("Web Audio wird nicht unterstützt");
			return new Context();
		},
		audioSession: navigator.audioSession,
		document
	});
	const sampler = createSampler({
		audio: provider,
		baseUrl: samplesUrl,
		fetch: (url) => fetch(url),
		onBlocked: () => window.dispatchEvent(new Event("of-audio-blocked"))
	});
	const getUserMedia = (c) => navigator.mediaDevices.getUserMedia(c);
	const tunerDeps = {
		audio: provider,
		getUserMedia,
		mic: createMicPool(getUserMedia, (fn, ms) => setTimeout(fn, ms)),
		requestFrame: (cb) => requestAnimationFrame(cb),
		cancelFrame: (h) => cancelAnimationFrame(h),
		now: () => performance.now(),
		setTimeout: (fn, ms) => setTimeout(fn, ms)
	};
	return {
		ac: provider.ac,
		audioMode: provider.audioMode,
		pluck: sampler.pluck,
		strum: sampler.strum,
		warm: sampler.warm,
		createMetronome: () => new Metronome(provider),
		createChromaticTuner: (onPitch, getFreqs) => new ChromaticTuner(tunerDeps, onPitch, getFreqs),
		createPolyphonicTuner: (getFreqs, onFrame) => new PolyphonicTuner(tunerDeps, getFreqs, onFrame)
	};
}
// src/app/browser-ai.ts
/** Audio dekodieren und auf 22,05 kHz mono mischen (Mittel aus allen Kanälen, wie im Original). */
async function decodeToMono22k(blob) {
	const w = globalThis;
	const Context = w.OfflineAudioContext ?? w.webkitOfflineAudioContext;
	if (!Context) throw new Error("Audio-Dekodierung wird nicht unterstützt");
	const ctx = new Context(1, 1, 22050);
	const data = await blob.arrayBuffer();
	const buf = await new Promise((ok, no) => {
		const r = ctx.decodeAudioData(data, ok, no);
		if (r && r.then) r.then(ok, no);
	});
	const out = new Float32Array(buf.length);
	const channels = Array.from({ length: buf.numberOfChannels }, (_, k) => buf.getChannelData(k));
	for (let i = 0; i < buf.length; i++) {
		let v = 0;
		for (const ch of channels) v += ch[i] ?? 0;
		out[i] = v / channels.length;
	}
	return out;
}
/**
* Früher gab es eine Spurtrennung (HTDemucs, 172 MB). Wer das Modell damals geladen hat, bekommt den Speicher einmalig zurück.
* Die Datei lag unter denselben Schlüsseln wie die Beat-This!-Modelle (Cache Storage und IndexedDB).
*/
var REMOVED_STEM_FLAG = "of:stem-model-purged";
function purgeRemovedStemModel() {
	try {
		if (localStorage.getItem(REMOVED_STEM_FLAG)) return;
		localStorage.setItem(REMOVED_STEM_FLAG, "1");
	} catch {
		return;
	}
	if (typeof caches !== "undefined") caches.open("openfret-nn-v1").then((c) => c.delete(new URL("./nn/htdemucs_embedded.onnx", location.href).href)).catch(() => void 0);
	createIdbBinaryStore(indexedDB).delete("htdemucs").catch(() => void 0);
}
/** Die KI-Erkennung der laufenden App, verdrahtet mit Cache Storage, IndexedDB und Web Workern. */
function createBrowserAi(options) {
	const models = createModelManager({
		models: BEAT_THIS_MODELS,
		baseUrl: BEAT_THIS_BASE,
		fetch: (url, init) => fetch(url, init),
		caches: typeof caches === "undefined" ? void 0 : caches,
		cacheName: "openfret-nn-v1",
		cacheKey: (file) => new URL(`./nn/${file}`, location.href).href,
		store: createIdbBinaryStore(indexedDB),
		sha256: (data) => crypto.subtle.digest("SHA-256", data),
		storage: navigator.storage,
		setTimeout: (fn, ms) => setTimeout(fn, ms)
	});
	const beatThis = createBeatThisEngine({
		models,
		createWorker: () => new Worker(options.beatThisWorkerUrl),
		decodeToMono22k,
		baseUrl: options.baseUrl
	});
	const detectClassic = createBeatDetector(() => new Worker(options.beatsWorkerUrl));
	purgeRemovedStemModel();
	return {
		models,
		beatThis,
		detectClassic
	};
}
// src/features/chords/diagram.ts
function chordSvg(pos, strings, { lefty = false, size = 1, showFingers = true } = {}) {
	const [fretsIn, fingersIn, baseFret, barres] = pos;
	const frets = [...fretsIn];
	const fingers = [...fingersIn ?? []];
	if (lefty) {
		frets.reverse();
		fingers.reverse();
	}
	const rows = 4;
	const gap = 18;
	const rowH = 22;
	const padL = 22;
	const padT = 24;
	const w = padL + gap * (strings - 1) + 14;
	const h = 134;
	const x = (i) => padL + i * gap;
	const y = (r) => padT + r * rowH;
	let s = `<svg class="dia" viewBox="0 0 ${w} ${h}" width="${Math.round(w * size)}" height="${Math.round(h * size)}" role="img" aria-label="Griffbild">`;
	if (baseFret <= 1) s += `<rect x="${x(0) - 1}" y="${y(0) - 4}" width="${x(strings - 1) - x(0) + 2}" height="4" class="nut"/>`;
	else s += `<text x="${x(0) - 8}" y="${y(0) + rowH / 2 + 4}" class="bf" text-anchor="end">${baseFret}</text>`;
	for (let r = 0; r <= rows; r++) s += `<line x1="${x(0)}" x2="${x(strings - 1)}" y1="${y(r)}" y2="${y(r)}" class="fr"/>`;
	for (let i = 0; i < strings; i++) s += `<line x1="${x(i)}" x2="${x(i)}" y1="${y(0)}" y2="${y(rows)}" class="st"/>`;
	for (const b of barres ?? []) {
		const idx = frets.map((f, i) => f === b ? i : -1).filter((i) => i >= 0);
		if (idx.length < 2) continue;
		const a = Math.min(...idx);
		const z = Math.max(...idx);
		s += `<rect x="${x(a) - 6}" y="${y(b - 1) + rowH / 2 - 6}" width="${x(z) - x(a) + 12}" height="12" rx="2" class="dot"/>`;
	}
	frets.forEach((f, i) => {
		if (f < 0) s += `<text x="${x(i)}" y="${y(0) - 9}" class="mx" text-anchor="middle">×</text>`;
		else if (f === 0) s += `<rect x="${x(i) - 4}" y="${y(0) - 15}" width="8" height="8" rx="1" class="open"/>`;
		else {
			if (!((barres ?? []).includes(f) && frets.filter((v) => v === f).length > 1)) s += `<rect x="${x(i) - 6.5}" y="${y(f - 1) + rowH / 2 - 6.5}" width="13" height="13" rx="2" class="dot"/>`;
			if (showFingers && fingers[i]) s += `<text x="${x(i)}" y="${y(f - 1) + rowH / 2 + 4}" class="fg" text-anchor="middle">${fingers[i]}</text>`;
		}
	});
	return s + "</svg>";
}
/** MIDI-Töne eines Griffs (für das Anhören). tuning: leere Saiten als MIDI-Töne. */
function chordMidis(pos, tuning) {
	const [frets, , baseFret] = pos;
	const out = [];
	frets.forEach((f, i) => {
		if (f >= 0) out.push((tuning[i] ?? 0) + (f === 0 ? 0 : f + baseFret - 1));
	});
	return out;
}
// src/features/chords/view.ts
/** Akkorde: Griffbilder nachschlagen. */
var COMMON = [
	["major", "Dur"],
	["minor", "Moll"],
	["7", "7"],
	["maj7", "maj7"],
	["m7", "m7"],
	["sus2", "sus2"],
	["sus4", "sus4"],
	["add9", "add9"],
	["6", "6"],
	["m6", "m6"],
	["9", "9"],
	["dim", "dim"],
	["dim7", "dim7"],
	["aug", "aug"],
	["7sus4", "7sus4"],
	["m7b5", "m7b5"]
];
var FLAT_ROOTS = [
	3,
	10,
	8,
	1
];
function createChordsView({ audio, chordDb: getDb, chordDbReady }) {
	let chordState = null;
	const db = () => {
		const d = getDb();
		if (!d) throw new Error("Akkorddatenbank nicht geladen");
		return d;
	};
	return async function viewChords() {
		audio.warm();
		await chordDbReady;
		chordState = chordState || {
			inst: S.instrument === "ukulele" ? "ukulele" : "guitar",
			root: 0,
			suf: "major"
		};
		const cs = chordState;
		setTop(`<h1>Akkorde</h1><div class="seg" id="ins"><button data-i="guitar" class="${cs.inst === "guitar" ? "on" : ""}">Gitarre</button><button data-i="ukulele" class="${cs.inst === "ukulele" ? "on" : ""}">Ukulele</button></div>`);
		main.innerHTML = `<div class="search"><input class="inp" id="cq" placeholder="Akkord suchen, z. B. F#m7 oder Hm" autocomplete="off" autocapitalize="off"></div>
    <div class="roots" id="roots"></div>
    <div class="chips" id="sufs" style="margin-top:10px"></div>
    <div id="more" style="margin-top:8px"></div>
    <div class="bigname" id="nm"></div><div class="notes" id="nt"></div>
    <div class="grid" id="pos"></div>`;
		const draw = () => {
			const d = db()[cs.inst];
			$$("#ins button").forEach((b) => b.classList.toggle("on", b.dataset["i"] === cs.inst));
			$("#roots").innerHTML = Array.from({ length: 12 }, (_, i) => `<button data-r="${i}" class="${i === cs.root ? "on" : ""}">${esc(noteName(i, {
				flat: FLAT_ROOTS.includes(i),
				german: S.german
			}))}</button>`).join("");
			const avail = COMMON.filter(([k]) => d.suffixes.includes(k));
			$("#sufs").innerHTML = avail.map(([k, l]) => `<button class="chip${k === cs.suf ? " on" : ""}" data-s="${k}">${l}</button>`).join("");
			const rest = d.suffixes.filter((x) => !COMMON.some(([k]) => k === x));
			$("#more").innerHTML = `<select class="inp" id="ms" style="max-width:220px"><option value="">Weitere Akkorde …</option>${rest.map((x) => `<option value="${esc(x)}"${x === cs.suf ? " selected" : ""}>${esc(suffixLabel(x).replace(/^\//, "Bass /"))}</option>`).join("")}</select>`;
			$("#ms").onchange = (e) => {
				const v = e.target.value;
				if (v) {
					cs.suf = v;
					draw();
				}
			};
			const label = noteName(cs.root, {
				flat: FLAT_ROOTS.includes(cs.root),
				german: S.german
			}) + suffixLabel(cs.suf);
			$("#nm").textContent = label;
			const pos = d.chords[`${cs.root}|${cs.suf}`] || [];
			const first = pos[0];
			const notes = first ? [...new Set(chordMidis(first, d.tuning).map((m) => noteName(m % 12, {
				flat: [...FLAT_ROOTS, 5].includes(cs.root),
				german: S.german
			})))].join(" · ") : "";
			$("#nt").textContent = notes ? "Töne: " + notes : "";
			$("#pos").innerHTML = pos.length ? pos.map((p, i) => `<div class="pos" data-p="${i}">${chordSvg(p, d.strings, {
				lefty: S.lefty,
				size: 1.15
			})}<div class="n">${i === 0 ? "Standard" : `Variante ${i + 1}`}${p[2] > 1 ? ` · ${p[2]}. Bund` : ""} · antippen zum Hören</div></div>`).join("") : "<p class=\"empty\">Für dieses Instrument gibt es diesen Akkord nicht.</p>";
		};
		draw();
		$("#ins").onclick = (e) => {
			const i = e.target.closest("[data-i]")?.dataset["i"];
			if (i !== "guitar" && i !== "ukulele") return;
			cs.inst = i;
			if (!db()[i].suffixes.includes(cs.suf)) cs.suf = "major";
			draw();
		};
		main.onclick = (e) => {
			const t = e.target;
			const r = t.closest("[data-r]");
			const sf = t.closest("[data-s]");
			const p = t.closest("[data-p]");
			if (r) {
				cs.root = +(r.dataset["r"] ?? 0);
				draw();
			}
			if (sf) {
				cs.suf = sf.dataset["s"] ?? "major";
				draw();
			}
			if (p) {
				const d = db()[cs.inst];
				const pos = d.chords[`${cs.root}|${cs.suf}`]?.[+(p.dataset["p"] ?? 0)];
				if (pos) audio.strum(chordMidis(pos, d.tuning));
			}
		};
		$("#cq").oninput = (e) => {
			const v = e.target.value.trim();
			if (!v) return;
			if (!parseChord(v, S.german)) return;
			const tok = transposeChord(v, 0, {
				german: false,
				germanIn: S.german
			});
			const hit = lookupChord(db(), cs.inst, tok);
			if (hit) {
				const [r, sfx] = hit.key.split("|");
				cs.root = +(r ?? 0);
				cs.suf = sfx ?? "major";
				draw();
			}
		};
	};
}
// src/features/tuner/tunings.ts
var TUNINGS = {
	"guitar-standard": ["Gitarre Standard", [
		"E2",
		"A2",
		"D3",
		"G3",
		"B3",
		"E4"
	]],
	"guitar-dropd": ["Gitarre Drop D", [
		"D2",
		"A2",
		"D3",
		"G3",
		"B3",
		"E4"
	]],
	"guitar-half": ["Gitarre Halbton tiefer", [
		"D#2",
		"G#2",
		"C#3",
		"F#3",
		"A#3",
		"D#4"
	]],
	"guitar-whole": ["Gitarre Ganzton tiefer", [
		"D2",
		"G2",
		"C3",
		"F3",
		"A3",
		"D4"
	]],
	"guitar-dadgad": ["Gitarre DADGAD", [
		"D2",
		"A2",
		"D3",
		"G3",
		"A3",
		"D4"
	]],
	"guitar-openg": ["Gitarre Open G", [
		"D2",
		"G2",
		"D3",
		"G3",
		"B3",
		"D4"
	]],
	"guitar-opend": ["Gitarre Open D", [
		"D2",
		"A2",
		"D3",
		"F#3",
		"A3",
		"D4"
	]],
	"guitar-dropc": ["Gitarre Drop C", [
		"C2",
		"G2",
		"C3",
		"F3",
		"A3",
		"D4"
	]],
	"ukulele-standard": ["Ukulele Standard (GCEA)", [
		"G4",
		"C4",
		"E4",
		"A4"
	]],
	"ukulele-lowg": ["Ukulele Low G", [
		"G3",
		"C4",
		"E4",
		"A4"
	]],
	"ukulele-d": ["Ukulele D-Stimmung (ADF#H)", [
		"A4",
		"D4",
		"F#4",
		"B4"
	]],
	"ukulele-baritone": ["Bariton-Ukulele (DGHE)", [
		"D3",
		"G3",
		"B3",
		"E4"
	]],
	"bass-standard": ["Bass Standard", [
		"E1",
		"A1",
		"D2",
		"G2"
	]],
	chromatic: ["Chromatisch (alle Töne)", []]
};
var SEMITONE = {
	C: 0,
	D: 2,
	E: 4,
	F: 5,
	G: 7,
	A: 9,
	B: 11
};
/** "F#3" → MIDI-Ton (C4 = 60). Wirft bei ungültiger Schreibweise. */
function nameToMidi(name) {
	const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
	if (!m) throw new RangeError("Ungültiger Notenname: " + name);
	const base = SEMITONE[m[1] ?? ""] ?? 0;
	return 12 * (Number(m[3]) + 1) + base + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
}
/** Saiten einer Stimmung als MIDI-Töne. Unbekannte Kennungen fallen auf die Gitarren-Standardstimmung zurück. */
function tuningMidis(id) {
	return (TUNINGS[id] ?? TUNINGS["guitar-standard"])[1].map(nameToMidi);
}
/** Alle Stimmungen in fester Reihenfolge, nach Instrument gruppiert (so liegen sie auf dem Stimmungs-Regler). */
var TUNING_IDS = Object.keys(TUNINGS);
/** Instrument einer Stimmung: der Teil der Kennung vor dem ersten Bindestrich (guitar, ukulele, bass, chromatic). */
var instrumentOf = (id) => id.split("-")[0] ?? id;
var known = (id) => TUNING_IDS.includes(id) ? id : "guitar-standard";
/** Nächste (dir = 1) oder vorige (dir = -1) Stimmung, ringsum; so erreicht der Regler per Tippen alle Stimmungen. */
function stepTuning(id, dir = 1) {
	const i = TUNING_IDS.indexOf(known(id));
	const n = TUNING_IDS.length;
	return TUNING_IDS[(i + dir + n) % n];
}
/** Erste Stimmung des nächsten (dir = 1) oder vorigen (dir = -1) Instruments, ringsum. */
function stepInstrument(id, dir = 1) {
	const groups = [...new Set(TUNING_IDS.map(instrumentOf))];
	const next = groups[(groups.indexOf(instrumentOf(known(id))) + dir + groups.length) % groups.length];
	return TUNING_IDS.find((t) => instrumentOf(t) === next);
}
// src/features/tuner/display.ts
/** Rechenhilfen der Stimmgerät-Anzeige: Haltezone, Zielnote, Abweichung. */
/** Haltezone: einmal grün, bleibt grün bis 5,5 Cent; neu erst unter 3,2 Cent. */
var isInTune = (cents, wasInTune) => Math.abs(cents) < (wasInTune ? 5.5 : 3.2);
/**
* "Gestimmt" mit Zeitkriterium: Grün erst, wenn der Ton eine Weile (holdMs) in der Haltezone lag, und grün bleibt es
* bis 5,5 Cent. So blitzt die Anzeige nicht bei jedem zufälligen Treffer auf.
*/
function createTuneHold(holdMs = 250) {
	let since = null;
	let ok = false;
	return { update(cents, present, now) {
		if (!present) {
			since = null;
			ok = false;
			return false;
		}
		if (ok) {
			if (Math.abs(cents) >= 5.5) {
				ok = false;
				since = null;
			}
			return ok;
		}
		if (Math.abs(cents) < 3.2) {
			since ??= now;
			if (now - since >= holdMs) ok = true;
		} else since = null;
		return ok;
	} };
}
/** Die Zielnote zu einem gespielten Ton: die nächste Saite, weit weg der nächste Halbton. */
function pickGoal(midi, notes) {
	let goal = notes.length ? notes.reduce((a, b) => Math.abs(b - midi) < Math.abs(a - midi) ? b : a) : Math.round(midi);
	if (Math.abs(goal - midi) > 1.5) goal = Math.round(midi);
	return goal;
}
/** Abweichung in Cent, auf ±50 begrenzt. */
var centsFrom = (midi, goal) => Math.max(-50, Math.min(50, (midi - goal) * 100));
var device_layout_default = {
	image: [860, 1306],
	body: [
		40,
		24,
		820,
		1232
	],
	panel: [
		70,
		56,
		790,
		682
	],
	window: [
		110,
		92,
		750,
		490
	],
	bezel: 14,
	knobR: 44,
	modeKnob: {
		"c": [205, 590],
		"poly": -45,
		"chromatic": 45
	},
	tuningKnob: {
		"c": [655, 590],
		"angles": [
			-125.8,
			-108.8,
			-91.8,
			-74.8,
			-57.8,
			-40.8,
			-23.8,
			-6.8,
			20.4,
			37.4,
			54.4,
			71.4,
			98.6,
			125.8
		],
		"groups": [
			[
				"GTR",
				0,
				7
			],
			[
				"UKE",
				8,
				11
			],
			[
				"BASS",
				12,
				12
			],
			[
				"CHR",
				13,
				13
			]
		]
	},
	micLed: [
		430,
		712,
		9
	],
	button: [
		430,
		584,
		22
	],
	viewLeds: {
		"needle": [
			364,
			584,
			6
		],
		"strobe": [
			496,
			584,
			6
		]
	},
	footswitch: [
		80,
		826,
		780,
		1204
	],
	title: [
		330,
		724,
		800,
		818
	],
	titles: {
		"polyphonic": "Polyphonic",
		"chromatic": "Chromatic"
	},
	jackY: 712,
	stretch: [200, 330],
	stretchMax: 420
};
// src/features/tuner/device.ts
/**
* Das Stimmpedal: ein mit Blender gerendertes Gehäuse (tools/render_pedal.py) mit Fenster, in das die App die LEDs
* live zeichnet. Bewegliche Teile sind vorgerenderte Ausschnitte, die deckungsgleich über das Gehäuse gelegt werden:
* gedrückter Fußschalter und Taster, leuchtende LEDs, Titel "Chromatic Tuner". Die beiden Drehregler sind ohne
* Markierung gerendert (runder Knopf, Licht bleibt beim Drehen gleich); ihre Markierung zeichnet die App als gedrehte
* Linie, so drehen sie stufenlos. Solange die Bilder fehlen, zeichnet ein schlichtes Ersatzpedal.
*/
/**
* Das Pedal wächst mit dem Bildschirm in die Höhe: Ein Streifen mitten durchs Display (Fenster, Lünette, Platten- und
* Gehäuserand laufen dort senkrecht gleichförmig) wird gestreckt. So bekommt ein hoher Bildschirm ein größeres Display
* statt Leerraum, alles darunter rückt einfach nach unten. extra = zusätzliche Höhe in Bildpixeln.
*/
var [B0, B1] = device_layout_default.stretch;
/** Größte zusätzliche Höhe (Bildpixel), damit das Pedal nicht wie ein Turm aussieht */
var PEDAL_MAX_EXTRA = device_layout_default.stretchMax;
/** Höhe des Pedals in CSS-Pixeln bei Breite w und Streckung extra */
var pedalHeight = (w, extra) => w * (IH + extra) / IW;
/** Streckung (Bildpixel), mit der das Pedal bei Breite w die Höhe h ausfüllt, begrenzt auf PEDAL_MAX_EXTRA */
var extraFor = (w, h) => Math.max(0, Math.min(PEDAL_MAX_EXTRA, Math.floor(h * IW / w - IH)));
var stretchY = (y, extra) => y <= B0 ? y : y >= B1 ? y + extra : B0 + (y - B0) * (B1 - B0 + extra) / (B1 - B0);
var [IW, IH] = device_layout_default.image;
var KR = device_layout_default.knobR;
/** Seitenverhältnis (Höhe / Breite) des Pedalbilds */
var PEDAL_ASPECT = IH / IW;
var box = (cx, cy, half) => [
	cx - half,
	cy - half,
	cx + half,
	cy + half
];
var grow = (r, d) => [
	r[0] - d,
	r[1] - d,
	r[2] + d,
	r[3] + d
];
/**
* Bedienflächen im Bild (Pixel des Pedalbilds), großzügiger als das Teil selbst, damit sie sich mit dem Finger
* gut treffen lassen.
*/
var PEDAL_HITS = {
	foot: grow(device_layout_default.footswitch, 6),
	knob: box(device_layout_default.modeKnob.c[0], device_layout_default.modeKnob.c[1] - 4, 84),
	tuning: box(device_layout_default.tuningKnob.c[0], device_layout_default.tuningKnob.c[1] - 4, 84),
	button: [
		device_layout_default.button[0] - 54,
		device_layout_default.button[1] - 50,
		device_layout_default.button[0] + 54,
		device_layout_default.button[1] + 58
	]
};
/** Rastwinkel des Stimmungs-Reglers (Grad), je Stimmung einer, in der Reihenfolge der Stimmungsliste */
var TUNING_ANGLES = device_layout_default.tuningKnob.angles;
/** Mittelpunkte der beiden Regler im Pedalbild */
var KNOB_CENTERS = {
	mode: device_layout_default.modeKnob.c,
	tuning: device_layout_default.tuningKnob.c
};
/** Winkel des Modus-Reglers (Grad) für 0 = Polyphonic bis 1 = Chromatic */
var modeAngle = (m) => device_layout_default.modeKnob.poly + (device_layout_default.modeKnob.chromatic - device_layout_default.modeKnob.poly) * m;
/** Gedruckte Markierung auf der Deckfläche eines Reglers: weiße Linie von der Mitte nach außen */
function knobMark(g, k, c, deg) {
	const a = deg * Math.PI / 180;
	const dx = Math.sin(a);
	const dy = -Math.cos(a);
	const x = c[0] * k;
	const y = c[1] * k;
	const r0 = KR * .22 * k;
	const r1 = KR * .84 * k;
	g.save();
	g.lineCap = "round";
	g.strokeStyle = "rgba(0,0,0,.35)";
	g.lineWidth = 7.5 * k;
	g.beginPath();
	g.moveTo(x + dx * r0, y + dy * r0 + .8 * k);
	g.lineTo(x + dx * r1, y + dy * r1 + .8 * k);
	g.stroke();
	g.strokeStyle = "#f4f3ef";
	g.lineWidth = 5.2 * k;
	g.beginPath();
	g.moveTo(x + dx * r0, y + dy * r0);
	g.lineTo(x + dx * r1, y + dy * r1);
	g.stroke();
	g.restore();
}
/** Rechteck in Bruchteilen von Breite und Höhe, für CSS-Prozentangaben (Pedal um extra Bildpixel gestreckt) */
var fraction = (r, extra = 0) => [
	r[0] / IW,
	stretchY(r[1], extra) / (IH + extra),
	r[2] / IW,
	stretchY(r[3], extra) / (IH + extra)
];
/** Bild senkrecht in drei Teilen zeichnen: über dem Streifen, gestreckter Streifen, darunter (y0 = Bildoberkante im Pedal) */
function drawStretched(g, img, x0, y0, iw, ih, k, extra) {
	const sx = img.naturalWidth / iw;
	const sy = img.naturalHeight / ih;
	const a = clampN(B0 - y0, 0, ih);
	const b = clampN(B1 - y0, 0, ih);
	const part = (s0, s1, d0, d1) => {
		if (s1 <= s0) return;
		g.drawImage(img, 0, s0 * sy, iw * sx, (s1 - s0) * sy, x0 * k, d0 * k, iw * k, (d1 - d0) * k);
	};
	part(0, a, y0, y0 + a);
	part(a, b, y0 + a, y0 + b + (b > a ? extra : 0));
	const e = b > a ? extra : b <= 0 ? extra : 0;
	part(b, ih, y0 + b + e, y0 + ih + e);
}
var clampN = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
var imageCache = /* @__PURE__ */ new Map();
/** Bild laden und dekodieren; derselbe Pfad wird nur einmal geladen (Vorladen beim App-Start, Pedal nutzt es dann sofort). */
function loadImage(src) {
	let img = imageCache.get(src);
	if (!img) {
		img = new Image();
		img.decoding = "async";
		img.src = src;
		img.decode().catch(() => void 0);
		imageCache.set(src, img);
	}
	const im = img;
	return {
		img: im,
		ok: () => im.complete && im.naturalWidth > 0,
		failed: () => im.complete && im.naturalWidth === 0
	};
}
/** Alle Pedal-Bilder im Hintergrund laden, damit beim ersten Öffnen des Stimmen-Tabs nichts nachspringt */
function preloadPedal(base = "./tuner/") {
	if (typeof Image === "undefined") return;
	for (const n of [
		"body",
		"glass",
		"title-chromatic",
		"foot-down",
		"button-down",
		"led-mic",
		"led-needle",
		"led-strobe"
	]) loadImage(`${base}${n}.webp`);
}
/** Ausschnitt an seine Stelle im Pedal legen; k = Pixel pro Bildpixel */
function patch(g, im, r, k, alpha) {
	if (alpha <= .002 || !im.ok()) return;
	g.globalAlpha = Math.min(1, alpha);
	g.drawImage(im.img, r[0] * k, r[1] * k, (r[2] - r[0]) * k, (r[3] - r[1]) * k);
	g.globalAlpha = 1;
}
/** Zusätzlicher Lichtschein um eine leuchtende LED (über das Gerät hinaus, das kann das Render nicht) */
function glow(g, x, y, r, rgb, on) {
	if (on <= .01) return;
	g.save();
	g.globalCompositeOperation = "lighter";
	const gr = g.createRadialGradient(x, y, 0, x, y, r);
	gr.addColorStop(0, `rgba(${rgb},${.55 * on})`);
	gr.addColorStop(.25, `rgba(${rgb},${.22 * on})`);
	gr.addColorStop(1, `rgba(${rgb},0)`);
	g.fillStyle = gr;
	g.fillRect(x - r, y - r, r * 2, r * 2);
	g.restore();
}
/** Innenschatten der Lünette auf dem Anzeigeinhalt: das Fenster liegt tiefer als die Platte */
function innerShade(g, w, h) {
	const t = g.createLinearGradient(0, 0, 0, h * .14);
	t.addColorStop(0, "rgba(0,0,0,.7)");
	t.addColorStop(1, "rgba(0,0,0,0)");
	g.fillStyle = t;
	g.fillRect(0, 0, w, h * .14);
	const l = g.createLinearGradient(0, 0, w * .05, 0);
	l.addColorStop(0, "rgba(0,0,0,.55)");
	l.addColorStop(1, "rgba(0,0,0,0)");
	g.fillStyle = l;
	g.fillRect(0, 0, w * .05, h);
}
var WIN = device_layout_default.window;
var WIN_R = 16;
function createPedal(base = "./tuner/") {
	const body = loadImage(`${base}body.webp`);
	const glass = loadImage(`${base}glass.webp`);
	const title = loadImage(`${base}title-chromatic.webp`);
	const foot = loadImage(`${base}foot-down.webp`);
	const button = loadImage(`${base}button-down.webp`);
	const led = {
		mic: loadImage(`${base}led-mic.webp`),
		needle: loadImage(`${base}led-needle.webp`),
		strobe: loadImage(`${base}led-strobe.webp`)
	};
	const [bx, by] = device_layout_default.button;
	const [mx, my] = device_layout_default.micLed;
	const ledRects = {
		mic: box(mx, my, 30),
		needle: box(device_layout_default.viewLeds.needle[0], device_layout_default.viewLeds.needle[1], 22),
		strobe: box(device_layout_default.viewLeds.strobe[0], device_layout_default.viewLeds.strobe[1], 22)
	};
	return { draw(g, w, h, s, scene) {
		const k = w / IW;
		const E = Math.max(0, h / k - IH);
		g.clearRect(0, 0, w, h);
		if (body.failed()) drawFallback(g, k, s, E);
		else if (body.ok()) drawStretched(g, body.img, 0, 0, IW, IH, k, E);
		g.save();
		g.translate(0, E * k);
		if (body.ok()) {
			patch(g, title, device_layout_default.title, k, s.mode);
			patch(g, foot, grow(device_layout_default.footswitch, 26), k, s.foot);
			patch(g, button, box(bx, by, 40), k, s.button);
			patch(g, led.mic, ledRects.mic, k, s.mic);
			patch(g, led.needle, ledRects.needle, k, s.needle);
			patch(g, led.strobe, ledRects.strobe, k, s.strobe);
		}
		glow(g, mx * k, my * k, 34 * k, "255,40,20", s.mic);
		for (const key of ["needle", "strobe"]) {
			const [lx, ly] = device_layout_default.viewLeds[key];
			glow(g, lx * k, ly * k, 24 * k, "60,255,90", s[key]);
		}
		knobMark(g, k, KNOB_CENTERS.mode, modeAngle(s.mode));
		knobMark(g, k, KNOB_CENTERS.tuning, s.tuning);
		g.restore();
		const wx = WIN[0] * k;
		const wy = WIN[1] * k;
		const ww = (WIN[2] - WIN[0]) * k;
		const wh = (WIN[3] - WIN[1] + E) * k;
		g.save();
		g.beginPath();
		g.roundRect(wx, wy, ww, wh, WIN_R * k);
		g.clip();
		g.translate(wx, wy);
		scene(g, ww, wh);
		innerShade(g, ww, wh);
		g.restore();
		if (glass.ok()) {
			const gr = grow(WIN, device_layout_default.bezel);
			g.save();
			g.globalCompositeOperation = "lighter";
			g.translate(gr[0] * k, 0);
			drawStretched(g, glass.img, 0, gr[1], gr[2] - gr[0], gr[3] - gr[1], k, E);
			g.restore();
		}
	} };
}
/** Schlichtes Ersatzpedal, solange die Bilder laden oder fehlen */
function drawFallback(g, k, s, E) {
	g.save();
	const rr = (r, rad, fill) => {
		g.fillStyle = fill;
		g.beginPath();
		g.roundRect(r[0] * k, r[1] * k, (r[2] - r[0]) * k, (r[3] - r[1]) * k, rad * k);
		g.fill();
	};
	const tall = (r) => [
		r[0],
		r[1],
		r[2],
		r[3] + E
	];
	rr(tall(device_layout_default.body), 64, "#e9e7e2");
	rr(tall(device_layout_default.panel), 34, "#111214");
	rr(tall(grow(WIN, device_layout_default.bezel)), WIN_R + device_layout_default.bezel, "#2a2b2e");
	rr(tall(WIN), WIN_R, "#030304");
	g.translate(0, E * k);
	const F = device_layout_default.footswitch;
	rr(F, 42, s.foot > .5 ? "#d6d4cf" : "#e3e1dc");
	rr([
		F[0] + 30,
		F[1] + 32,
		F[2] - 30,
		F[3] - 36
	], 26, "#18191b");
	g.fillStyle = "#b9bcc1";
	for (const c of [KNOB_CENTERS.mode, KNOB_CENTERS.tuning]) {
		g.beginPath();
		g.arc(c[0] * k, c[1] * k, KR * k, 0, Math.PI * 2);
		g.fill();
	}
	g.fillStyle = "#e33";
	g.font = `700 ${46 * k}px system-ui,sans-serif`;
	g.textAlign = "right";
	g.textBaseline = "middle";
	g.fillText(s.mode > .5 ? "Chromatic Tuner" : "Polyphonic Tuner", 782 * k, (device_layout_default.title[1] + device_layout_default.title[3]) / 2 * k);
	g.restore();
}
// src/features/tuner/motion.ts
/** Feder mit Dämpfung (leichtes Überschwingen). Rechnet in kleinen Schritten, damit lange Bildpausen nichts sprengen. */
function springStep(s, target, dt, stiffness = 190, damping = 17) {
	const steps = Math.max(1, Math.ceil(dt / .008));
	const h = dt / steps;
	for (let i = 0; i < steps; i++) {
		s.v += (stiffness * (target - s.x) - damping * s.v) * h;
		s.x += s.v * h;
	}
}
/** Weich auf einen Wert zulaufen, unabhängig von der Bildrate. */
var approach = (x, target, rate, dt) => x + (target - x) * (1 - Math.exp(-rate * dt));
var clamp$1 = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
// src/features/tuner/led.ts
/** LED-Zeichner und Punktmatrix-Zeichensatz für die Stimmgerät-Anzeige im Retro-Stil. */
/** Großbuchstaben A bis H als 5 mal 7 Punkte, Zeilen durch Leerzeichen getrennt (H ist die deutsche Note). */
var LETTERS = {
	A: "01110 10001 10001 11111 10001 10001 10001",
	B: "11110 10001 10001 11110 10001 10001 11110",
	C: "01110 10001 10000 10000 10000 10001 01110",
	D: "11110 10001 10001 10001 10001 10001 11110",
	E: "11111 10000 10000 11110 10000 10000 11111",
	F: "11111 10000 10000 11110 10000 10000 10000",
	G: "01110 10001 10000 10111 10001 10001 01110",
	H: "10001 10001 10001 11111 10001 10001 10001",
	"-": "00000 00000 00000 01110 00000 00000 00000"
};
var ACCIDENTALS = {
	"#": "01010 11111 01010 11111 01010",
	b: "10000 10000 11100 10010 11100"
};
var DIGITS = {
	"0": "111 101 101 101 111",
	"1": "010 110 010 010 111",
	"2": "111 001 111 100 111",
	"3": "111 001 111 001 111",
	"4": "101 101 111 001 001",
	"5": "111 100 111 001 111",
	"6": "111 100 111 101 111",
	"7": "111 001 001 001 001",
	"8": "111 101 111 101 111",
	"9": "111 101 111 001 111"
};
/** Die leuchtenden Punkte eines Zeichens als [Spalte, Zeile]. */
function glyphDots(glyph) {
	const out = [];
	(glyph ?? "").split(" ").forEach((row, r) => {
		[...row].forEach((v, c) => {
			if (v === "1") out.push([c, r]);
		});
	});
	return out;
}
/**
* Eine LED wie im Gerät: eingelassene Fassung, Linse mit Glanzpunkt. Leuchtend mit weißglühendem Kern, gesättigtem Rand
* und Schein (additiv). Aus: dunkle, leicht getönte Linse.
*/
function drawLed(g, x, y, r, hue, on) {
	const h = hue.toFixed(0);
	g.fillStyle = "rgba(0,0,0,.85)";
	g.beginPath();
	g.arc(x, y, r * 1.22, 0, Math.PI * 2);
	g.fill();
	g.strokeStyle = "rgba(255,255,255,.08)";
	g.lineWidth = 1;
	g.beginPath();
	g.arc(x, y + .5, r * 1.22, .15, Math.PI - .15);
	g.stroke();
	const a = Math.min(1, Math.max(0, on));
	if (a <= .02) {
		g.fillStyle = `hsl(${h},35%,13%)`;
		g.beginPath();
		g.arc(x, y, r, 0, Math.PI * 2);
		g.fill();
	} else {
		const core = g.createRadialGradient(x - r * .15, y - r * .15, 0, x, y, r);
		core.addColorStop(0, `hsl(${h},100%,${70 + 22 * a}%)`);
		core.addColorStop(.5, `hsl(${h},100%,${48 + 12 * a}%)`);
		core.addColorStop(1, `hsl(${h},90%,${22 + 18 * a}%)`);
		g.globalAlpha = .45 + .55 * a;
		g.fillStyle = core;
		g.beginPath();
		g.arc(x, y, r, 0, Math.PI * 2);
		g.fill();
		g.globalAlpha = 1;
		g.globalCompositeOperation = "lighter";
		const bloom = g.createRadialGradient(x, y, 0, x, y, r * 2.8);
		bloom.addColorStop(0, `hsla(${h},100%,60%,${(.42 * a).toFixed(3)})`);
		bloom.addColorStop(1, `hsla(${h},100%,60%,0)`);
		g.fillStyle = bloom;
		g.beginPath();
		g.arc(x, y, r * 2.8, 0, Math.PI * 2);
		g.fill();
		g.globalCompositeOperation = "source-over";
	}
	g.fillStyle = `rgba(255,255,255,${(.16 + .3 * a).toFixed(3)})`;
	g.beginPath();
	g.ellipse(x - r * .3, y - r * .38, r * .3, r * .2, -.5, 0, Math.PI * 2);
	g.fill();
}
/** Farbton einer LED an der Stelle cents der Skala: grün in der Mitte, Bernstein, Rot außen. */
function ledHue(cents) {
	const a = Math.abs(cents);
	if (a < 6) return 135;
	if (a < 20) return 135 - (a - 6) / 14 * 90;
	return Math.max(4, 45 - (a - 20) / 30 * 41);
}
/** Helligkeit einer LED an Position pos (in LED-Schritten), wenn die Marke bei at steht: weiche Verteilung auf Nachbarn. */
var spread = (pos, at) => Math.max(0, 1 - Math.abs(pos - at));
// src/features/tuner/scene-poly.ts
/**
* Polyphon-Szene im Retro-LED-Stil: je Saite eine senkrechte LED-Säule von -50 bis +50 Cent mit Lampe oben.
* Die Marke gleitet weich zwischen den LEDs, der Weg von der Mitte leuchtet matt. Beim Einschalten läuft ein Licht
* durch alle Säulen, im Leerlauf wandert ein Scanner. Sind alle Saiten gestimmt, läuft eine Lichtwelle über die Lampen.
*/
var ROWS = 15;
var MID$1 = 7;
var STEP$1 = 50 / MID$1;
function createPolyScene() {
	let cols = [];
	let time = 0;
	let boot = 0;
	let wave = -1;
	let allOk = false;
	let labels = [];
	return {
		setLabels(l) {
			labels = l;
		},
		update(dt, input, ok) {
			time += dt;
			boot = Math.min(2, boot + dt / 1.2);
			while (cols.length < input.length) cols.push({
				pos: {
					x: 0,
					v: 0
				},
				level: 0,
				ok: 0,
				wasLive: false
			});
			if (cols.length > input.length) cols = cols.slice(0, input.length);
			let all = input.length > 0;
			input.forEach((inp, i) => {
				const c = cols[i];
				if (!c) return;
				if (inp.live) {
					if (!c.wasLive) {
						c.pos.x = inp.cents;
						c.pos.v = 0;
					}
					springStep(c.pos, clamp$1(inp.cents, -60, 60), dt, 200, 28);
				}
				c.wasLive = inp.live;
				const target = inp.live ? clamp$1(1 - inp.age / 1500, .4, 1) : 0;
				c.level = approach(c.level, target, target > c.level ? 22 : 3, dt);
				const isOk = inp.live && ok[i] === true;
				c.ok = approach(c.ok, isOk ? 1 : 0, 10, dt);
				if (!isOk) all = false;
			});
			if (all && !allOk) wave = 0;
			allOk = all;
			if (wave >= 0) {
				wave += dt * 2.2;
				if (wave > 1.6) wave = -1;
			}
		},
		draw(g, w, h) {
			const n = Math.max(1, cols.length);
			const cw = w / n;
			const top = h * .17;
			const bot = h * .8;
			g.font = `700 ${Math.round(Math.min(cw * .34, h * .1))}px ui-monospace,monospace`;
			g.textAlign = "center";
			g.textBaseline = "middle";
			const pitch = (bot - top) / 14;
			const r = Math.min(pitch * .34, cw * .14);
			cols.forEach((c, i) => {
				const x = (i + .5) * cw;
				const live = c.level > .03;
				const at = MID$1 - clamp$1(c.pos.x, -55, 55) / STEP$1;
				const hueNow = c.ok > .5 ? 135 : ledHue(c.pos.x);
				const lampOn = Math.max(c.ok, live ? .35 * c.level : 0, wave >= 0 ? Math.max(0, 1 - Math.abs(i / n - (wave - .3)) * 5) : 0);
				const lab = labels[i];
				if (lab) {
					g.fillStyle = c.ok > .5 ? "hsla(135,90%,60%,.95)" : live ? `hsla(${ledHue(c.pos.x)},95%,60%,${.45 + .5 * c.level})` : "rgba(255,200,150,.28)";
					g.fillText(lab, x, h * .915);
				}
				drawLed(g, x, h * .075, r * 1.7, c.ok > .5 || wave >= 0 ? 135 : 45, lampOn);
				for (let k = 0; k < ROWS; k++) {
					const cents = (MID$1 - k) * STEP$1;
					let on = 0;
					if (live) {
						on = spread(k, at) * c.level;
						if (k >= Math.min(MID$1, at) && k <= Math.max(MID$1, at)) on = Math.max(on, .18 * c.level);
						if (c.ok > .01 && Math.abs(cents) < 8) on = Math.max(on, c.ok * (.75 + .25 * Math.sin(time * 9 + i)));
					} else if (boot < 1.6) {
						const t = boot * 1.3 - i * .12;
						on = Math.max(0, 1 - Math.abs(1 - k / 14 - t) * 6);
					} else {
						const s = (Math.sin(time * 1.1 + i * .5) * .5 + .5) * 14;
						on = .35 * spread(k, s);
					}
					const big = k === MID$1 ? 1.25 : 1;
					drawLed(g, x, top + k * pitch, r * big, hueNow === 135 && c.ok > .5 ? 135 : ledHue(cents), on);
				}
			});
		}
	};
}
// src/features/tuner/scene-single.ts
/**
* Chromatisches Stimmgerät im Retro-LED-Stil: Der Notenname erscheint als Punktmatrix, darunter läuft eine LED-Zeile
* von -50 bis +50 Cent. Die Marke gleitet weich zwischen den LEDs, dahinter leuchtet der Weg von der Mitte matt nach.
* Beim Einschalten läuft ein Lichtstreifen über die Zeile, im Leerlauf wandert ein Scanner. Der Strobe-Modus zeigt zwei
* gegenläufige LED-Ketten, die bei gestimmtem Ton stehen bleiben und grün werden.
*/
var N = 41;
var MID = 20;
var STEP = 2.5;
function createSingleScene() {
	const pos = {
		x: 0,
		v: 0
	};
	let lvl = 0;
	let okAmt = 0;
	let wasPresent = false;
	let time = 0;
	let boot = 0;
	let phase = 0;
	let speed = 0;
	let flash = 0;
	let wasOk = false;
	let input = {
		note: null,
		cents: 0,
		present: false,
		level: 0,
		ok: false,
		strobe: false
	};
	let shown = null;
	return {
		update(dt, inp) {
			input = inp;
			time += dt;
			boot = Math.min(1.4, boot + dt / 1.1);
			if (inp.note) shown = inp.note;
			if (inp.present) {
				if (!wasPresent) {
					pos.x = inp.cents;
					pos.v = 0;
				}
				springStep(pos, inp.cents, dt, 260, 30);
			}
			wasPresent = inp.present;
			lvl = approach(lvl, inp.present ? 1 : 0, inp.present ? 20 : 3, dt);
			const ok = inp.present && inp.ok;
			okAmt = approach(okAmt, ok ? 1 : 0, 10, dt);
			if (ok && !wasOk) flash = 1;
			wasOk = ok;
			flash = Math.max(0, flash - dt * 2.2);
			const want = ok ? 0 : clamp$1(inp.cents, -50, 50) * .55;
			speed = approach(speed, inp.present ? want : 0, 7, dt);
			phase += speed * dt;
		},
		draw(g, w, h) {
			const cx = w / 2;
			const cents = pos.x;
			const live = lvl > .03;
			const okHue = 135;
			const hueNow = okAmt > .5 ? okHue : ledHue(cents);
			const ly = h * .075;
			const lr = Math.max(4, w * .014);
			const flat = live && cents < -5.5 ? 1 : 0;
			const sharp = live && cents > 5.5 ? 1 : 0;
			const tri = (x, dir, on, hue) => {
				const s = lr * 1.9;
				g.fillStyle = on > 0 ? `hsla(${hue},95%,60%,${.4 + .6 * on})` : "rgba(255,255,255,.08)";
				g.beginPath();
				g.moveTo(x + dir * s, ly);
				g.lineTo(x - dir * s * .6, ly - s * .8);
				g.lineTo(x - dir * s * .6, ly + s * .8);
				g.closePath();
				g.fill();
				if (on > 0) {
					g.globalCompositeOperation = "lighter";
					const gr = g.createRadialGradient(x, ly, 0, x, ly, s * 2.2);
					gr.addColorStop(0, `hsla(${hue},100%,60%,${.35 * on})`);
					gr.addColorStop(1, `hsla(${hue},100%,60%,0)`);
					g.fillStyle = gr;
					g.fillRect(x - s * 2.2, ly - s * 2.2, s * 4.4, s * 4.4);
					g.globalCompositeOperation = "source-over";
				}
			};
			tri(w * .12, -1, flat, ledHue(cents));
			tri(w * .88, 1, sharp, ledHue(cents));
			drawLed(g, cx, ly, lr * 1.5, okHue, Math.max(okAmt, flash) * (.85 + .15 * Math.sin(time * 14)));
			g.fillStyle = "rgba(255,255,255,.3)";
			g.font = `600 ${Math.round(w * .028)}px ui-monospace,monospace`;
			g.textAlign = "center";
			g.textBaseline = "middle";
			g.textAlign = "left";
			g.fillText("IN TUNE", cx + lr * 3, ly);
			g.textAlign = "center";
			const p = Math.min(w * .062, h * .068);
			const x0 = cx - 4.7 * p;
			const y0 = h * .19;
			const r = p * .4;
			const lit = (v) => v * (.25 + .75 * lvl);
			const letter = shown?.letter ?? "-";
			const all = (cols, rows, fn, ox, oy, pp, rr, hue) => {
				for (let rowI = 0; rowI < rows; rowI++) for (let c = 0; c < cols; c++) drawLed(g, ox + c * pp, oy + rowI * pp, rr, hue, fn(c, rowI));
			};
			const dots = new Set(glyphDots(LETTERS[shown && live ? letter : "-"]).map(([c, rr]) => `${c},${rr}`));
			const bootGlyph = boot < 1;
			all(5, 7, (c, rr) => dots.has(`${c},${rr}`) ? lit(shown && live ? 1 : .4) : bootGlyph && c / 5 < boot - .1 && c / 5 > boot - .4 ? .5 : 0, x0, y0, p, r, hueNow);
			if (shown && live) {
				const q = p * .62;
				if (shown.acc) {
					const ad = new Set(glyphDots(ACCIDENTALS[shown.acc]).map(([c, rr]) => `${c},${rr}`));
					all(5, 5, (c, rr) => ad.has(`${c},${rr}`) ? lit(1) : 0, x0 + 5.8 * p, y0, q, q * .4, hueNow);
				}
				const dd = new Set(glyphDots(DIGITS[String(clamp$1(shown.octave, 0, 9))]).map(([c, rr]) => `${c},${rr}`));
				all(3, 5, (c, rr) => dd.has(`${c},${rr}`) ? lit(.8) : 0, x0 + 5.8 * p, y0 + 4.2 * p, q, q * .4, hueNow);
			}
			g.font = `700 ${Math.round(w * .04)}px ui-monospace,monospace`;
			g.textBaseline = "alphabetic";
			const rc = Math.round(clamp$1(input.cents, -99, 99));
			g.fillStyle = live ? `hsla(${hueNow},90%,62%,${.55 + .4 * lvl})` : "rgba(255,255,255,.2)";
			g.fillText(live ? `${rc > 0 ? "+" : ""}${rc} CENT` : "-- CENT", cx, h * .75);
			const mx0 = w * .06;
			const mw = w * .88;
			const pitch = mw / 40;
			const mr = Math.max(3, pitch * .4);
			const my = h * .86;
			const at = MID + clamp$1(cents, -55, 55) / STEP;
			if (input.strobe) for (let row = 0; row < 2; row++) {
				const dir = row === 0 ? 1 : -1;
				const per = row === 0 ? 4 : 3;
				const off = phase * dir * (row === 0 ? 1 : 1.5);
				for (let i = 0; i < N; i++) {
					const k = ((i + off) % per + per) % per;
					const on = k < 1 ? 1 : k < 2 ? .35 : 0;
					drawLed(g, mx0 + i * pitch, my - mr * 1.8 + row * mr * 3.6, mr, hueNow, live ? on * lvl : 0);
				}
			}
			else for (let i = 0; i < N; i++) {
				const c = (i - MID) * STEP;
				let on = 0;
				if (live) {
					on = spread(i, at) * lvl;
					if (i >= Math.min(MID, at) && i <= Math.max(MID, at)) on = Math.max(on, .2 * lvl);
					if (okAmt > .01 && Math.abs(c) < 6) on = Math.max(on, okAmt * (.7 + .3 * Math.sin(time * 10)));
				} else if (boot < 1.3) on = Math.max(0, 1 - Math.abs(i / 40 - boot * 1.1 + .05) * 9);
				else {
					const s = (Math.sin(time * 1.3) * .5 + .5) * 40;
					on = .5 * spread(i, s) + .12 * spread(i, s + (Math.cos(time * 1.3) > 0 ? -1 : 1));
				}
				const markBig = i % 4 === 0 ? 1.18 : 1;
				drawLed(g, mx0 + i * pitch, my, mr * markBig, live && okAmt > .5 ? okHue : ledHue(c), on);
			}
			if (!input.strobe) {
				g.fillStyle = "rgba(255,255,255,.35)";
				g.font = `600 ${Math.round(w * .03)}px ui-monospace,monospace`;
				g.textAlign = "left";
				g.fillText("-50", mx0 - 2, my + mr * 4.8);
				g.textAlign = "center";
				g.fillText("0", cx, my + mr * 4.8);
				g.textAlign = "right";
				g.fillText("+50", mx0 + mw + 2, my + mr * 4.8);
			}
		}
	};
}
// src/features/tuner/view.ts
/**
* Stimmgerät als Effektpedal: Der Fußschalter schaltet das Mikrofon. Der linke Drehregler wählt Polyphonic oder
* Chromatic, der rechte die Stimmung (eine Raste je Stimmung, nach Instrument gruppiert; Tippen = nächste Raste,
* Ziehen = drehen). Der Taster in der Mitte wechselt im Chromatic-Modus zwischen Nadel und Strobe. Die Anzeige
* zeichnet live ins Fenster, oben steht die Stimmung.
*/
var tuningNotes = (id) => TUNINGS[id][1];
/** Name der Stimmung für die LED-Schrift im Display */
var tuningTitle = (id) => TUNINGS[id][0].toUpperCase().replace("CHROMATISCH (ALLE TÖNE)", "CHROMATISCH");
/** Dauer einer Drehung des Reglers von Anschlag zu Anschlag */
var TURN_S = .18;
var easeInOut = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
/** Unsichtbare Bedienfläche über einem Teil des Pedals, in Prozent der Pedalgröße */
var hitStyle = (r, extra = 0) => {
	const [x0, y0, x1, y1] = fraction(r, extra);
	return `left:${x0 * 100}%;top:${y0 * 100}%;width:${(x1 - x0) * 100}%;height:${(y1 - y0) * 100}%`;
};
var buzz = (ms) => {
	try {
		navigator.vibrate?.(ms);
	} catch {}
};
function createTunerView({ audio }) {
	return async function viewTuner() {
		setTop(`<h1>Stimmen</h1>`);
		main.innerHTML = `<div class="tuner" id="tn">
      <div class="pedal" id="pd">
        <canvas id="pcv" role="img" aria-label="Stimmpedal mit LED-Anzeige"></canvas>
        <button class="hit knob" id="kn" role="switch" aria-checked="false" style="${hitStyle(PEDAL_HITS.knob)}"></button>
        <button class="hit" id="vb" style="${hitStyle(PEDAL_HITS.button)}"></button>
        <button class="hit knob" id="tk" role="slider" aria-label="Stimmung" aria-valuemin="1" aria-valuemax="${TUNING_IDS.length}" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown PageUp PageDown Home End" style="${hitStyle(PEDAL_HITS.tuning)}"></button>
        <button class="hit" id="ft" aria-pressed="false" style="${hitStyle(PEDAL_HITS.foot)}"></button>
      </div>
      <p class="sr" id="st" role="status"></p>
    </div>`;
		const off = 12 * Math.log2(440 / S.a4);
		let tuningId = Object.hasOwn(TUNINGS, S.tuning) ? S.tuning : "guitar-standard";
		const notesNow = () => tuningNotes(tuningId);
		let tuningFlash = 0;
		let micError = false;
		let tuner = null;
		const canPoly = () => notesNow().length >= 2;
		const modeNow = () => canPoly() && S["tunerMode"] !== "single" ? "poly" : "single";
		const viewNow = () => S["tunerView"] === "strobe" ? "strobe" : "needle";
		const freqsNow = () => notesNow().map((n) => S.a4 * Math.pow(2, (nameToMidi(n) - 69) / 12));
		const label = (m) => noteName(m % 12, {
			german: S.german,
			flat: false
		});
		const pedal = createPedal();
		const ps = {
			mode: modeNow() === "single" ? 1 : 0,
			tuning: TUNING_ANGLES[TUNING_IDS.indexOf(tuningId)] ?? 0,
			foot: 0,
			button: 0,
			mic: 0,
			needle: 0,
			strobe: 0
		};
		let footDown = false;
		/** Zielwinkel des Stimmungs-Reglers; beim Ziehen folgt er dem Finger, sonst rastet er ein */
		let tuningGoal = ps.tuning;
		let tuningDrag = false;
		let turn = {
			from: ps.mode,
			to: ps.mode,
			t: 1
		};
		let buttonDown = false;
		let power = 0;
		let lastSt = [];
		const polyOk = [];
		const polyHold = [];
		let polyScene = createPolyScene();
		let sNote = null;
		let sCents = 0;
		let sSeen = 0;
		let sRms = 0;
		const sHold = createTuneHold(250);
		let singleScene = createSingleScene();
		const noteLabel = (m) => {
			if (m == null) return null;
			const nm = label(m);
			const acc = nm.length > 1 ? /[#♯]/.test(nm[1] ?? "") ? "#" : "b" : "";
			return {
				letter: nm[0] ?? "",
				acc,
				octave: Math.floor(m / 12) - 1
			};
		};
		const fitCanvas = (cv) => {
			const w = cv.clientWidth || 320;
			const h = Math.round(pedalHeight(w, extra));
			const d = Math.min(2, window.devicePixelRatio || 1);
			cv.style.height = h + "px";
			if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
				cv.width = Math.round(w * d);
				cv.height = Math.round(h * d);
			}
			const g = cv.getContext("2d");
			if (!g) return null;
			g.setTransform(d, 0, 0, d, 0, 0);
			return {
				g,
				w,
				h
			};
		};
		/**
		* Pedal so groß wie möglich, aber ganz sichtbar: Es passt in die Breite und in die Höhe zwischen Überschrift und
		* Tab-Leiste (sichtbarer Bildschirmbereich, Safe Area über den unteren Innenabstand der Seite).
		*/
		let extra = 0;
		const sizePedal = () => {
			const pd = $opt("#pd");
			const tn = $opt("#tn");
			if (!pd || !tn) return;
			pd.style.transform = "";
			const vh = window.visualViewport?.height ?? window.innerHeight;
			const top = pd.getBoundingClientRect().top + window.scrollY;
			const below = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
			const h = vh - top - below - 18;
			const w = Math.min(tn.clientWidth || 360, 440, Math.max(240, h / PEDAL_ASPECT));
			pd.style.width = Math.floor(w) + "px";
			extra = extraFor(Math.floor(w), h);
			const free = (document.querySelector("nav.tabs")?.getBoundingClientRect().top ?? vh) - 8 - top + window.scrollY - pedalHeight(Math.floor(w), extra);
			pd.style.transform = `translateY(${Math.max(0, Math.floor(free / 2))}px)`;
			for (const [id, key] of Object.entries({
				kn: "knob",
				vb: "button",
				tk: "tuning",
				ft: "foot"
			})) $(`#${id}`).setAttribute("style", hitStyle(PEDAL_HITS[key], extra));
		};
		const drawOff = (g, w, h, strip) => {
			const a = 1 - power;
			if (a <= .01) return;
			g.fillStyle = `rgba(1,1,2,${.86 * a})`;
			g.fillRect(0, strip, w, h - strip);
			g.textAlign = "center";
			g.textBaseline = "middle";
			g.fillStyle = `rgba(255,120,60,${.5 * a})`;
			g.font = `700 ${Math.round(w * .07)}px ui-monospace,monospace`;
			g.fillText(micError ? "KEIN MIKROFON" : "MIC OFF", w / 2, h * .5);
			g.fillStyle = `rgba(255,255,255,${.32 * a})`;
			g.font = `600 ${Math.round(w * .04)}px system-ui,sans-serif`;
			g.fillText(micError ? "Im Browser erlauben, dann Fußschalter" : "Fußschalter MIC drücken", w / 2, h * .66);
		};
		/** Stimmung als LED-Schrift oben im Display; nach einem Wechsel kurz groß über der Anzeige */
		const drawTuning = (g, w, h, strip) => {
			const name = tuningTitle(tuningId);
			const mono = (px, weight = 700) => `${weight} ${Math.round(px)}px ui-monospace,monospace`;
			g.textBaseline = "middle";
			g.textAlign = "center";
			const room = w * .94;
			let size = strip * .56;
			g.font = mono(size);
			let tw = g.measureText(name).width;
			if (tw > room) {
				size = Math.max(strip * .42, size * room / tw);
				g.font = mono(size);
				tw = g.measureText(name).width;
			}
			g.fillStyle = "rgba(255,170,70,.78)";
			g.shadowColor = "rgba(255,140,40,.6)";
			g.shadowBlur = strip * .3;
			if (tw <= room) g.fillText(name, w / 2, strip * .58);
			else {
				const over = tw - room;
				const speed = 28;
				const cycle = 1.6 + over / speed + 1.2;
				const x = -clamp$1((performance.now() / 1e3 % cycle - 1.6) * speed, 0, over);
				g.textAlign = "left";
				g.fillText(name, (w - room) / 2 + x, strip * .58);
				g.textAlign = "center";
			}
			g.shadowBlur = 0;
			if (tuningFlash <= 0) return;
			const a = clamp$1(tuningFlash / .35, 0, 1);
			g.fillStyle = `rgba(1,1,2,${.88 * a})`;
			g.fillRect(0, strip, w, h - strip);
			const words = name.split(" ");
			let big = h * .15;
			let lines = [];
			for (let tries = 0; tries < 12; tries++, big *= .9) {
				g.font = mono(big, 800);
				lines = [];
				for (const word of words) {
					const last = lines[lines.length - 1];
					if (last && g.measureText(last + " " + word).width <= w * .9) lines[lines.length - 1] = last + " " + word;
					else lines.push(word);
				}
				if (lines.length <= 3 && lines.every((l) => g.measureText(l).width <= w * .9)) break;
			}
			g.fillStyle = `rgba(255,170,70,${a})`;
			g.shadowColor = `rgba(255,140,40,${.7 * a})`;
			g.shadowBlur = big * .35;
			const lh = big * 1.25;
			const y0 = strip + (h - strip) / 2 - (lines.length - 1) * lh / 2;
			lines.forEach((l, k) => g.fillText(l, w / 2, y0 + k * lh));
			g.shadowBlur = 0;
		};
		let sAnim = 0;
		let sT0 = 0;
		const frame = (t) => {
			sAnim = requestAnimationFrame(frame);
			const dt = Math.min(.1, (t - (sT0 || t)) / 1e3);
			sT0 = t;
			const cv = $opt("#pcv");
			if (!cv) return;
			const f = fitCanvas(cv);
			if (!f) return;
			const now = performance.now();
			const goal = modeNow() === "single" ? 1 : 0;
			if (goal !== turn.to) turn = {
				from: ps.mode,
				to: goal,
				t: 0
			};
			turn.t = Math.min(1, turn.t + dt / TURN_S);
			ps.mode = turn.from + (turn.to - turn.from) * easeInOut(turn.t);
			ps.foot = approach(ps.foot, footDown ? 1 : 0, 40, dt);
			ps.tuning = tuningDrag ? tuningGoal : approach(ps.tuning, tuningGoal, 22, dt);
			tuningFlash = Math.max(0, tuningFlash - dt);
			ps.button = approach(ps.button, buttonDown ? 1 : 0, 40, dt);
			ps.mic = approach(ps.mic, tuner ? 1 : 0, 25, dt);
			const single = ps.mode >= .5;
			ps.needle = approach(ps.needle, single && viewNow() === "needle" ? 1 : 0, 25, dt);
			ps.strobe = approach(ps.strobe, single && viewNow() === "strobe" ? 1 : 0, 25, dt);
			power = approach(power, tuner ? 1 : 0, tuner ? 10 : 6, dt);
			const blank = 1 - clamp$1(Math.abs(ps.mode - .5) * 6, 0, 1);
			if (single) {
				const present = sNote != null && now - sSeen < 450;
				singleScene.update(dt, {
					note: noteLabel(sNote),
					cents: sCents,
					present,
					level: sRms,
					ok: sHold.update(sCents, present, now),
					strobe: viewNow() === "strobe"
				});
			} else polyScene.update(dt, notesNow().map((_, i) => {
				const x = lastSt[i];
				return x ? {
					cents: x.cents,
					live: x.live,
					age: now - x.seen
				} : {
					cents: 0,
					live: false,
					age: 1e400
				};
			}), polyOk);
			pedal.draw(f.g, f.w, f.h, ps, (g, iw, ih) => {
				const strip = Math.round(ih * .12);
				g.save();
				g.translate(0, strip);
				if (single) singleScene.draw(g, iw, ih - strip);
				else polyScene.draw(g, iw, ih - strip);
				g.restore();
				if (blank > .01) {
					g.fillStyle = `rgba(1,1,2,${blank})`;
					g.fillRect(0, strip, iw, ih - strip);
				}
				drawOff(g, iw, ih, strip);
				drawTuning(g, iw, ih, strip);
			});
		};
		const updateControls = () => {
			const md = modeNow();
			$("#tn").dataset["mode"] = md;
			const kn = $("#kn");
			kn.setAttribute("aria-checked", md === "single" ? "true" : "false");
			kn.setAttribute("aria-label", `Drehregler Modus: ${md === "single" ? "Chromatic" : "Polyphonic"}. An heißt Chromatic, Pfeiltasten drehen.`);
			if (canPoly()) kn.removeAttribute("aria-disabled");
			else kn.setAttribute("aria-disabled", "true");
			const vb = $("#vb");
			vb.setAttribute("aria-label", `Taster VIEW: Anzeige ${viewNow() === "strobe" ? "Strobe" : "Nadel"}. Drücken wechselt zwischen Nadel und Strobe.`);
			vb.setAttribute("aria-pressed", viewNow() === "strobe" ? "true" : "false");
			const ft = $("#ft");
			ft.setAttribute("aria-pressed", tuner ? "true" : "false");
			ft.setAttribute("aria-label", tuner ? "Fußschalter: Mikrofon ausschalten" : "Fußschalter: Mikrofon einschalten");
			const tk = $("#tk");
			tk.setAttribute("aria-valuenow", String(TUNING_IDS.indexOf(tuningId) + 1));
			tk.setAttribute("aria-valuetext", TUNINGS[tuningId][0]);
		};
		const setupPoly = () => {
			polyScene.setLabels(notesNow().map((n) => label(nameToMidi(n))));
			lastSt = [];
		};
		const onPoly = (st) => {
			lastSt = st;
			st.forEach((x, i) => {
				const h = polyHold[i] ??= createTuneHold(350);
				polyOk[i] = h.update(x.cents, x.live, performance.now());
			});
			const all = st.length > 0 && st.every((x, i) => x.live && polyOk[i]);
			if (all && !wasAll) announce("Alle Saiten gestimmt");
			wasAll = all;
		};
		let wasAll = false;
		/** Ansage für Screenreader (unsichtbar); die Werte stehen im Display */
		const announce = (text) => {
			const st = $opt("#st");
			if (st) st.textContent = text;
		};
		const onPitch = (midi, rms) => {
			if (midi == null) return;
			sSeen = performance.now();
			sRms = rms || 0;
			const m = midi + off;
			const goal = pickGoal(m, notesNow().map(nameToMidi));
			sNote = goal;
			sCents = centsFrom(m, goal);
		};
		const startTuner = async (fresh = true) => {
			const t = modeNow() === "poly" ? audio.createPolyphonicTuner(freqsNow, onPoly) : audio.createChromaticTuner(onPitch, freqsNow);
			tuner = t;
			try {
				await t.start();
			} catch (e) {
				if (tuner === t) tuner = null;
				throw e;
			}
			if (fresh) {
				polyScene = createPolyScene();
				singleScene = createSingleScene();
			}
			setupPoly();
			micError = false;
			updateControls();
			keepAwake(true);
		};
		const stopTuner = () => {
			tuner?.stop();
			tuner = null;
			updateControls();
			keepAwake(false);
		};
		const showMicError = () => {
			micError = true;
			announce("Kein Zugriff aufs Mikrofon. Bitte in den Einstellungen des Browsers erlauben.");
		};
		/** Anderes Stimmgerät oder andere Saiten: altes Gerät aus, neues sofort an. Das Mikrofon bleibt dabei offen. */
		const restartTuner = async () => {
			if (!tuner) return;
			tuner.stop();
			try {
				await startTuner(false);
			} catch {
				tuner = null;
				updateControls();
				keepAwake(false);
			}
		};
		const setMode = (md) => {
			if (!canPoly() || md === modeNow()) return;
			save({ tunerMode: md });
			buzz(8);
			updateControls();
			if (md === "poly") setupPoly();
			restartTuner();
		};
		const ft = $("#ft");
		ft.onpointerdown = () => footDown = true;
		ft.onpointerup = ft.onpointercancel = ft.onpointerleave = () => footDown = false;
		ft.onkeydown = (e) => {
			if (e.key === " " || e.key === "Enter") footDown = true;
		};
		ft.onkeyup = () => footDown = false;
		ft.onclick = async () => {
			buzz(15);
			footDown = false;
			ps.foot = 1;
			if (tuner) {
				stopTuner();
				return;
			}
			try {
				await startTuner();
			} catch {
				updateControls();
				showMicError();
			}
		};
		const kn = $("#kn");
		let drag = null;
		kn.onpointerdown = (e) => {
			drag = {
				x: e.clientX,
				moved: false
			};
			kn.setPointerCapture(e.pointerId);
		};
		kn.onpointermove = (e) => {
			if (!drag) return;
			const dx = e.clientX - drag.x;
			if (Math.abs(dx) < 10) return;
			drag.moved = true;
			setMode(dx > 0 ? "single" : "poly");
		};
		kn.onpointerup = kn.onpointercancel = () => {
			setTimeout(() => drag = null, 0);
		};
		kn.onclick = () => {
			if (drag?.moved) return;
			setMode(modeNow() === "poly" ? "single" : "poly");
		};
		kn.onkeydown = (e) => {
			if (e.key === "ArrowRight" || e.key === "ArrowUp") setMode("single");
			else if (e.key === "ArrowLeft" || e.key === "ArrowDown") setMode("poly");
			else return;
			e.preventDefault();
		};
		const vb = $("#vb");
		vb.onpointerdown = () => buttonDown = true;
		vb.onpointerup = vb.onpointercancel = vb.onpointerleave = () => buttonDown = false;
		vb.onclick = () => {
			buzz(8);
			ps.button = 1;
			save({ tunerView: viewNow() === "strobe" ? "needle" : "strobe" });
			updateControls();
		};
		const setTuning = (id) => {
			tuningGoal = TUNING_ANGLES[TUNING_IDS.indexOf(id)] ?? 0;
			if (id === tuningId) return;
			buzz(8);
			tuningId = id;
			save({ tuning: id });
			tuningFlash = 1.4;
			setupPoly();
			updateControls();
			announce(TUNINGS[id][0]);
			restartTuner();
		};
		const A_MIN = TUNING_ANGLES[0];
		const A_MAX = TUNING_ANGLES[TUNING_ANGLES.length - 1];
		const nearestDetent = (a) => {
			let best = 0;
			TUNING_ANGLES.forEach((d, i) => {
				if (Math.abs(d - a) < Math.abs(TUNING_ANGLES[best] - a)) best = i;
			});
			return TUNING_IDS[best];
		};
		/** Winkel des Fingers um die Reglermitte (0 = oben, im Uhrzeigersinn), oder null zu nah an der Mitte */
		const fingerAngle = (e) => {
			const r = $("#pcv").getBoundingClientRect();
			const [c0, c1] = KNOB_CENTERS.tuning;
			const [fx, fy] = fraction([
				c0,
				c1,
				c0,
				c1
			], extra);
			const dx = e.clientX - (r.left + fx * r.width);
			const dy = e.clientY - (r.top + fy * r.height);
			if (Math.hypot(dx, dy) < 10) return null;
			return Math.atan2(dx, -dy) * 180 / Math.PI;
		};
		const tk = $("#tk");
		let tdrag = null;
		tk.onpointerdown = (e) => {
			const a = fingerAngle(e);
			tdrag = {
				x: e.clientX,
				y: e.clientY,
				moved: false,
				off: (a ?? 0) - ps.tuning
			};
			try {
				tk.setPointerCapture(e.pointerId);
			} catch {}
		};
		tk.onpointermove = (e) => {
			if (!tdrag) return;
			if (!tdrag.moved && Math.hypot(e.clientX - tdrag.x, e.clientY - tdrag.y) < 8) return;
			const a = fingerAngle(e);
			if (a == null) return;
			if (!tdrag.moved) {
				tdrag.moved = true;
				tdrag.off = a - ps.tuning;
			}
			let v = a - tdrag.off;
			v = ((v - ps.tuning + 180) % 360 + 360) % 360 - 180 + ps.tuning;
			v = clamp$1(v, A_MIN, A_MAX);
			tuningDrag = true;
			tuningGoal = v;
			const id = nearestDetent(v);
			if (id !== tuningId) setTuning(id);
			tuningGoal = v;
		};
		tk.onpointerup = tk.onpointercancel = () => {
			tuningDrag = false;
			tuningGoal = TUNING_ANGLES[TUNING_IDS.indexOf(tuningId)] ?? 0;
			setTimeout(() => tdrag = null, 0);
		};
		tk.onclick = () => {
			if (tdrag?.moved) return;
			setTuning(stepTuning(tuningId));
		};
		tk.onkeydown = (e) => {
			const f = {
				ArrowRight: () => stepTuning(tuningId, 1),
				ArrowUp: () => stepTuning(tuningId, 1),
				ArrowLeft: () => stepTuning(tuningId, -1),
				ArrowDown: () => stepTuning(tuningId, -1),
				PageUp: () => stepInstrument(tuningId, 1),
				PageDown: () => stepInstrument(tuningId, -1),
				Home: () => TUNING_IDS[0],
				End: () => TUNING_IDS[TUNING_IDS.length - 1]
			}[e.key];
			if (!f) return;
			e.preventDefault();
			setTuning(f());
		};
		const root = document.documentElement;
		root.classList.add("of-noscroll");
		const noMove = (e) => {
			if (e.cancelable && e.touches.length < 2) e.preventDefault();
		};
		document.addEventListener("touchmove", noMove, { passive: false });
		window.scrollTo(0, 0);
		sizePedal();
		window.addEventListener("resize", sizePedal);
		window.visualViewport?.addEventListener("resize", sizePedal);
		setupPoly();
		updateControls();
		sAnim = requestAnimationFrame(frame);
		setTimeout(async () => {
			if (tuner || !$opt("#ft")) return;
			try {
				await startTuner();
				if (audio.ac().state !== "running") stopTuner();
			} catch {
				tuner = null;
				if ($opt("#ft")) updateControls();
			}
		}, 0);
		onLeave(() => {
			tuner?.stop();
			tuner = null;
			cancelAnimationFrame(sAnim);
			root.classList.remove("of-noscroll");
			document.removeEventListener("touchmove", noMove);
			window.removeEventListener("resize", sizePedal);
			window.visualViewport?.removeEventListener("resize", sizePedal);
			keepAwake(false);
		});
	};
}
// src/features/songbook/import.ts
/** Import: Text, ChordPro, PDF, Bilder, Audio und ZIP (auch ganze Ordner). */
var TEXT_EXT = [
	"txt",
	"cho",
	"chopro",
	"chordpro",
	"crd",
	"pro",
	"tab",
	"chord",
	"md"
];
var AUDIO_EXT = [
	"mp3",
	"m4a",
	"aac",
	"wav",
	"ogg",
	"oga",
	"opus",
	"flac",
	"webm"
];
var IMG_EXT = [
	"jpg",
	"jpeg",
	"png",
	"gif",
	"webp",
	"heic"
];
var extOf = (n) => (n.split(".").pop() || "").toLowerCase();
var baseOf = (n) => n.replace(/\.[^.]+$/, "");
var groupKey = (n) => baseOf(n).toLowerCase().replace(/[\s_-]*[(\[]?(backing[\s_-]*track|backing|playalong|play-along|bt|jam[\s_-]*track|instrumental|karaoke|minus[\s_-]*one)[)\]]?$/i, "").replace(/[\s_]+/g, " ").trim();
function titleFromName(n) {
	let b = baseOf(n).replace(/_/g, " ").replace(/\s+/g, " ").trim();
	b = b.replace(/[\s-]*[(\[]?(backing\s*track|backing|playalong|bt|jam\s*track|instrumental)[)\]]?$/i, "").trim();
	const m = /^(.+?)\s+-\s+(.+)$/.exec(b);
	return m ? {
		artist: (m[1] ?? "").trim(),
		title: (m[2] ?? "").trim()
	} : {
		artist: "",
		title: b
	};
}
function guessInstrument(text, path) {
	if (/ukulele|\buke\b/i.test(path || "")) return "ukulele";
	if (/ukulele|\buke\b/i.test(text.slice(0, 400))) return "ukulele";
	const tabs = text.split("\n").filter(isTabLine);
	if (tabs.length >= 4) {
		const starts = tabs.slice(0, 8).map((l) => l.trim()[0]?.toUpperCase());
		if (starts.includes("A") && starts.includes("G") && !starts.includes("B") && !starts.includes("D")) return "ukulele";
	}
	return "";
}
/** ZIP-Dateien entpacken (Deflate über DecompressionStream, kein Zusatzpaket nötig). */
async function unzip(file) {
	const buf = new Uint8Array(await file.arrayBuffer());
	const dv = new DataView(buf.buffer);
	const out = [];
	let e = buf.length - 22;
	while (e >= 0 && dv.getUint32(e, true) !== 0x6054b50) e--;
	if (e < 0) throw new Error("Keine gültige ZIP-Datei");
	let n = dv.getUint16(e + 10, true);
	let p = dv.getUint32(e + 16, true);
	const dec = new TextDecoder("utf-8");
	for (; n > 0; n--) {
		if (dv.getUint32(p, true) !== 33639248) break;
		const method = dv.getUint16(p + 10, true);
		const csize = dv.getUint32(p + 20, true);
		const nl = dv.getUint16(p + 28, true);
		const xl = dv.getUint16(p + 30, true);
		const cl = dv.getUint16(p + 32, true);
		const lo = dv.getUint32(p + 42, true);
		const path = dec.decode(buf.subarray(p + 46, p + 46 + nl));
		p += 46 + nl + xl + cl;
		const name = path.split("/").pop() ?? "";
		if (path.endsWith("/") || path.startsWith("__MACOSX/") || name.startsWith(".")) continue;
		const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
		const raw = buf.subarray(start, start + csize);
		let data;
		if (method === 0) data = raw;
		else if (method === 8) data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
		else continue;
		const ext = extOf(name);
		out.push(new File([data], name, { type: AUDIO_EXT.includes(ext) ? "audio/" + (ext === "mp3" ? "mpeg" : ext) : ext === "pdf" ? "application/pdf" : "" }));
	}
	return out;
}
async function expandZips(list) {
	const out = [];
	for (const f of list) out.push(...extOf(f.name) === "zip" ? await unzip(f) : [f]);
	return out;
}
function createImporter(store) {
	async function importFiles(input) {
		const list = await expandZips(input);
		const groups = /* @__PURE__ */ new Map();
		const skipped = [];
		for (const f of list) {
			const e = extOf(f.name);
			if (f.name.startsWith(".")) continue;
			const kind = TEXT_EXT.includes(e) ? "text" : e === "pdf" ? "pdf" : IMG_EXT.includes(e) ? "image" : AUDIO_EXT.includes(e) || f.type.startsWith("audio/") ? "audio" : null;
			if (!kind) {
				skipped.push(f.name);
				continue;
			}
			const k = groupKey(f.name);
			const items = groups.get(k) ?? [];
			items.push({
				f,
				kind,
				path: f.webkitRelativePath || f.name
			});
			groups.set(k, items);
		}
		let nSongs = 0;
		let nTracks = 0;
		for (const items of groups.values()) {
			const docs = items.filter((i) => i.kind !== "audio");
			const tracks = items.filter((i) => i.kind === "audio");
			const trackIds = [];
			for (const t of tracks) {
				const id = store.uid();
				await store.files.put({
					id,
					name: t.f.name,
					type: t.f.type || "audio/mpeg",
					size: t.f.size,
					blob: await own(t.f, t.f.type || "audio/mpeg")
				});
				trackIds.push(id);
				nTracks++;
			}
			const mk = async (d) => {
				const nm = titleFromName(d.f.name);
				const song = {
					id: store.uid(),
					createdAt: Date.now(),
					tracks: [],
					fav: false,
					source: d.path
				};
				if (d.kind === "text") {
					const text = await d.f.text();
					const p = parseSong(text);
					Object.assign(song, {
						kind: "chordpro",
						text,
						title: p.meta.title || nm.title,
						artist: p.meta.artist || nm.artist,
						instrument: guessInstrument(text, d.path)
					});
				} else {
					const id = store.uid();
					const type = d.f.type || (d.kind === "pdf" ? "application/pdf" : "image/*");
					await store.files.put({
						id,
						name: d.f.name,
						type,
						size: d.f.size,
						blob: await own(d.f, d.f.type || (d.kind === "pdf" ? "application/pdf" : ""))
					});
					Object.assign(song, {
						kind: d.kind,
						fileId: id,
						title: nm.title,
						artist: nm.artist,
						instrument: guessInstrument("", d.path)
					});
				}
				return song;
			};
			const firstTrack = tracks[0];
			if (docs.length) for (let i = 0; i < docs.length; i++) {
				const doc = docs[i];
				if (!doc) continue;
				const s = await mk(doc);
				if (i === 0) s["tracks"] = trackIds;
				await store.songs.put(s);
				nSongs++;
			}
			else if (firstTrack) {
				const nm = titleFromName(firstTrack.f.name);
				await store.songs.put({
					id: store.uid(),
					kind: "chordpro",
					text: "",
					title: nm.title,
					artist: nm.artist,
					tracks: trackIds,
					createdAt: Date.now(),
					source: firstTrack.path,
					instrument: guessInstrument("", firstTrack.path)
				});
				nSongs++;
			}
		}
		store.persist();
		return {
			nSongs,
			nTracks,
			skipped
		};
	}
	return { importFiles };
}
// src/features/songbook/builtin-songs.ts
var PD_SONGS = [
	{
		id: "pd-stille-nacht",
		level: 1,
		tags: ["Weihnachten", "Deutsch"],
		text: `{title: Stille Nacht}
{artist: Joseph Mohr, Franz Xaver Gruber (1818)}
{key: C}
{time: 3/4}
{start_of_verse: Strophe 1}
[C]Stille Nacht, heilige Nacht!
[G]Alles schläft, [C]einsam wacht
[F]Nur das traute hoch[C]heilige Paar.
[F]Holder Knabe im [C]lockigen Haar,
[G]Schlaf in himmlischer [C]Ruh!
Schlaf in [G]himmlischer [C]Ruh!
{end_of_verse}

{start_of_verse: Strophe 2}
[C]Stille Nacht, heilige Nacht!
[G]Hirten erst [C]kundgemacht,
[F]Durch der Engel Hal[C]leluja
[F]Tönt es laut von [C]fern und nah:
[G]Christ, der Retter, ist [C]da!
Christ, der [G]Retter, ist [C]da!
{end_of_verse}

{start_of_verse: Strophe 3}
[C]Stille Nacht, heilige Nacht!
[G]Gottes Sohn, [C]o wie lacht
[F]Lieb aus deinem [C]göttlichen Mund,
[F]Da uns schlägt die [C]rettende Stund,
[G]Christ, in deiner Ge[C]burt!
Christ, in [G]deiner Ge[C]burt!
{end_of_verse}`
	},
	{
		id: "pd-o-tannenbaum",
		level: 1,
		tags: ["Weihnachten", "Deutsch"],
		text: `{title: O Tannenbaum}
{artist: Ernst Anschütz (1824), Volksweise}
{key: G}
{time: 3/4}
{start_of_verse: Strophe 1}
O [G]Tannenbaum, o [D]Tannen[G]baum,
wie [G]treu sind [D7]deine [G]Blätter!
Du [G]grünst nicht nur zur [D]Sommerzeit,
nein [D7]auch im Winter, [G]wenn es schneit.
O [G]Tannenbaum, o [C]Tannen[G]baum,
wie [G]treu sind [D7]deine [G]Blätter!
{end_of_verse}

{start_of_verse: Strophe 2}
O [G]Tannenbaum, o [D]Tannen[G]baum,
du [G]kannst mir [D7]sehr ge[G]fallen!
Wie [G]oft hat nicht zur [D]Weihnachtszeit
ein [D7]Baum von dir mich [G]hoch erfreut!
O [G]Tannenbaum, o [C]Tannen[G]baum,
du [G]kannst mir [D7]sehr ge[G]fallen!
{end_of_verse}

{start_of_verse: Strophe 3}
O [G]Tannenbaum, o [D]Tannen[G]baum,
dein [G]Kleid will [D7]mich was [G]lehren:
Die [G]Hoffnung und Be[D]ständigkeit
gibt [D7]Trost und Kraft zu [G]jeder Zeit.
O [G]Tannenbaum, o [C]Tannen[G]baum,
dein [G]Kleid will [D7]mich was [G]lehren!
{end_of_verse}`
	},
	{
		id: "pd-leise-rieselt",
		level: 1,
		tags: ["Weihnachten", "Deutsch"],
		text: `{title: Leise rieselt der Schnee}
{artist: Eduard Ebel (1895)}
{key: D}
{start_of_verse: Strophe 1}
[D]Leise rieselt der [A7]Schnee,
still und starr ruht der [D]See,
weihnachtlich [G]glänzet der [D]Wald:
Freue dich, [A7]Christkind kommt [D]bald!
{end_of_verse}

{start_of_verse: Strophe 2}
[D]In den Herzen ist's [A7]warm,
still schweigt Kummer und [D]Harm,
Sorge des [G]Lebens ver[D]hallt:
Freue dich, [A7]Christkind kommt [D]bald!
{end_of_verse}

{start_of_verse: Strophe 3}
[D]Bald ist heilige [A7]Nacht,
Chor der Engel er[D]wacht,
hört nur, wie [G]lieblich es [D]schallt:
Freue dich, [A7]Christkind kommt [D]bald!
{end_of_verse}`
	},
	{
		id: "pd-jingle-bells",
		level: 2,
		tags: ["Weihnachten", "Englisch"],
		text: `{title: Jingle Bells}
{artist: James Lord Pierpont (1857)}
{key: G}
{start_of_verse: Strophe}
[G]Dashing through the snow
in a [C]one-horse open sleigh,
o'er the [D]fields we go,
[D7]laughing all the [G]way.
Bells on bob-tail ring,
making [C]spirits bright,
what [Am]fun it is to [D]ride and sing
a sleighing song to[G]night! [D7]
{end_of_verse}

{start_of_chorus}
[G]Jingle bells, jingle bells,
jingle all the way!
[C]Oh, what fun it [G]is to ride
in a [A7]one-horse open [D7]sleigh, hey!
[G]Jingle bells, jingle bells,
jingle all the way!
[C]Oh, what fun it [G]is to ride
in a [D7]one-horse open [G]sleigh!
{end_of_chorus}`
	},
	{
		id: "pd-gedanken-frei",
		level: 1,
		tags: ["Deutsch", "Volkslied"],
		text: `{title: Die Gedanken sind frei}
{artist: Volkslied (um 1800)}
{key: G}
{time: 3/4}
{start_of_verse: Strophe 1}
Die Ge[G]danken sind [D]frei,
wer [D7]kann sie er[G]raten,
sie [G]fliehen vor[D]bei
wie [D7]nächtliche [G]Schatten.
Kein [C]Mensch kann sie [G]wissen,
kein [C]Jäger er[G]schießen
mit [C]Pulver und [G]Blei:
Die Ge[G]danken sind [D7]frei! [G]
{end_of_verse}

{start_of_verse: Strophe 2}
Ich [G]denke, was ich [D]will
und [D7]was mich be[G]glücket,
doch [G]alles in der [D]Still'
und [D7]wie es sich [G]schicket.
Mein [C]Wunsch und Be[G]gehren
kann [C]niemand ver[G]wehren,
es [C]bleibet da[G]bei:
Die Ge[G]danken sind [D7]frei! [G]
{end_of_verse}

{start_of_verse: Strophe 3}
Und [G]sperrt man mich [D]ein
im [D7]finsteren [G]Kerker,
das [G]alles sind [D]rein
ver[D7]gebliche [G]Werke;
denn [C]meine Ge[G]danken
zer[C]reißen die [G]Schranken
und [C]Mauern ent[G]zwei:
Die Ge[G]danken sind [D7]frei! [G]
{end_of_verse}`
	},
	{
		id: "pd-kein-schoener-land",
		level: 1,
		tags: ["Deutsch", "Volkslied"],
		text: `{title: Kein schöner Land}
{artist: Anton Wilhelm von Zuccalmaglio (1840)}
{key: D}
{time: 3/4}
{start_of_verse: Strophe 1}
Kein [D]schöner Land in [A]dieser [D]Zeit,
als [D]hier das uns're [A]weit und [D]breit,
wo [G]wir uns [D]finden
wohl [A]unter [D]Linden
zur [A7]Abend[D]zeit.
{end_of_verse}

{start_of_verse: Strophe 2}
Da [D]haben wir so [A]manche [D]Stund
ge[D]sessen da in [A]froher [D]Rund
und [G]taten [D]singen;
die [A]Lieder [D]klingen
im [A7]Eichen[D]grund.
{end_of_verse}

{start_of_verse: Strophe 3}
Dass [D]wir uns hier in [A]diesem [D]Tal
noch [D]treffen so viel [A]hundert[D]mal,
Gott [G]mag es [D]schenken,
Gott [A]mag es [D]lenken,
er [A7]hat die [D]Gnad.
{end_of_verse}

{start_of_verse: Strophe 4}
Nun, [D]Brüder, eine [A]gute [D]Nacht,
der [D]Herr im hohen [A]Himmel [D]wacht;
in [G]seiner [D]Güten
uns [A]zu be[D]hüten
ist [A7]er be[D]dacht.
{end_of_verse}`
	},
	{
		id: "pd-mond-aufgegangen",
		level: 2,
		tags: ["Deutsch", "Volkslied"],
		text: `{title: Der Mond ist aufgegangen}
{artist: Matthias Claudius (1779), J. A. P. Schulz (1790)}
{key: D}
{start_of_verse: Strophe 1}
Der [D]Mond ist [G]aufge[D]gangen,
die [G]goldnen [D]Sternlein [A]prangen
am [D]Himmel [G]hell und [A]klar;
der [D]Wald steht [G]schwarz und [D]schweiget,
und [G]aus den [D]Wiesen [A]steiget
der [D]weiße [G]Nebel [A7]wunder[D]bar.
{end_of_verse}

{start_of_verse: Strophe 2}
Wie [D]ist die [G]Welt so [D]stille
und [G]in der [D]Dämm'rung [A]Hülle
so [D]traulich [G]und so [A]hold!
Als [D]eine [G]stille [D]Kammer,
wo [G]ihr des [D]Tages [A]Jammer
ver[D]schlafen [G]und ver[A7]gessen [D]sollt.
{end_of_verse}

{start_of_verse: Strophe 3}
Seht [D]ihr den [G]Mond dort [D]stehen?
Er [G]ist nur [D]halb zu [A]sehen
und [D]ist doch [G]rund und [A]schön.
So [D]sind wohl [G]manche [D]Sachen,
die [G]wir ge[D]trost be[A]lachen,
weil [D]uns're [G]Augen [A7]sie nicht [D]sehn.
{end_of_verse}`
	},
	{
		id: "pd-muss-i-denn",
		level: 2,
		tags: ["Deutsch", "Volkslied"],
		text: `{title: Muss i denn}
{artist: Heinrich Wagner (1824), Friedrich Silcher (1827)}
{key: G}
{start_of_verse: Strophe 1}
[G]Muss i denn, muss i denn
zum [D7]Städtele hinaus,
Städtele hinaus,
und [D7]du, mein Schatz, bleibst [G]hier?
Wenn i komm, wenn i komm,
wenn i [C]wieder, wieder komm,
wieder, wieder komm,
kehr i [G]ein, mein [D7]Schatz, bei [G]dir.
Kann i [D7]gleich net allweil bei dir [G]sein,
han i [D7]doch mei Freud an [G]dir;
wenn i komm, wenn i komm,
wenn i [C]wieder, wieder komm,
wieder, wieder komm,
kehr i [G]ein, mein [D7]Schatz, bei [G]dir.
{end_of_verse}`
	},
	{
		id: "pd-bruennlein",
		level: 1,
		tags: ["Deutsch", "Volkslied"],
		text: `{title: Wenn alle Brünnlein fließen}
{artist: Volkslied}
{key: D}
{start_of_verse: Strophe 1}
Wenn [D]alle Brünnlein [A7]fließen,
so muss man [D]trinken;
wenn ich mein Schatz nicht [G]rufen darf,
tu [A7]ich ihm [D]winken.
Wenn ich mein Schatz nicht [G]rufen darf,
ju [D]ja, rufen [A7]darf,
tu [A7]ich ihm [D]winken.
{end_of_verse}

{start_of_verse: Strophe 2}
Ja, [D]winken mit den [A7]Äugelein
und treten auf den [D]Fuß;
's ist eine in der [G]Stube drin,
die [A7]meine werden [D]muss.
's ist eine in der [G]Stube drin,
ju [D]ja, Stube [A7]drin,
die [A7]meine werden [D]muss.
{end_of_verse}`
	},
	{
		id: "pd-bunt-waelder",
		level: 1,
		tags: ["Deutsch", "Volkslied"],
		text: `{title: Bunt sind schon die Wälder}
{artist: J. G. von Salis-Seewis (1782), J. F. Reichardt (1799)}
{key: G}
{start_of_verse: Strophe 1}
[G]Bunt sind schon die [D]Wälder,
[D7]gelb die Stoppel[G]felder,
und der [C]Herbst be[D7]ginnt.
[G]Rote Blätter [D]fallen,
[D7]graue Nebel [G]wallen,
kühler [C]weht der [D7]Wind. [G]
{end_of_verse}

{start_of_verse: Strophe 2}
[G]Wie die volle [D]Traube
[D7]aus dem Reben[G]laube
purpur[C]farbig [D7]strahlt!
[G]Am Geländer [D]reifen
[D7]Pfirsiche, mit [G]Streifen
rot und [C]weiß be[D7]malt. [G]
{end_of_verse}`
	},
	{
		id: "pd-scarborough",
		level: 2,
		tags: ["Englisch", "Folk"],
		text: `{title: Scarborough Fair}
{artist: Traditional}
{key: Em}
{time: 3/4}
{start_of_verse: Strophe 1}
[Em]Are you going to [D]Scarborough [Em]Fair?
[G]Parsley, [Em]sage, rose[A]mary and [Em]thyme.
Re[Em]member [G]me to one who lives [D]there,
[Em]She once was a [D]true love of [Em]mine.
{end_of_verse}

{start_of_verse: Strophe 2}
[Em]Tell her to make me a [D]cambric [Em]shirt,
[G]Parsley, [Em]sage, rose[A]mary and [Em]thyme,
With[Em]out no [G]seams nor needle[D]work,
[Em]Then she'll be a [D]true love of [Em]mine.
{end_of_verse}

{start_of_verse: Strophe 3}
[Em]Tell her to find me an [D]acre of [Em]land,
[G]Parsley, [Em]sage, rose[A]mary and [Em]thyme,
Be[Em]tween the [G]salt water and the sea [D]strand,
[Em]Then she'll be a [D]true love of [Em]mine.
{end_of_verse}`
	},
	{
		id: "pd-whiskey-jar",
		level: 2,
		tags: [
			"Englisch",
			"Folk",
			"Irisch"
		],
		text: `{title: Whiskey in the Jar}
{artist: Traditional (Irland)}
{key: G}
{start_of_verse: Strophe 1}
As [G]I was going over the [Em]far famed Kerry mountains,
I [C]met with Captain Farrell and his [G]money he was counting.
I [G]first produced my pistol and I [Em]then produced my rapier,
Saying [C]"Stand and deliver, for you [G]are a bold deceiver!"
{end_of_verse}

{start_of_chorus}
[D]Musha ring dumma do damma da,
[G]whack for the daddy-o,
[C]whack for the daddy-o,
there's [G]whiskey [D]in the [G]jar.
{end_of_chorus}

{start_of_verse: Strophe 2}
I [G]counted out his money and it [Em]made a pretty penny,
I [C]put it in my pocket and I [G]took it home to Jenny.
She [G]sighed and she swore that she [Em]never would deceive me,
But the [C]devil take the women, for they [G]never can be easy.
{end_of_verse}

{chorus}`
	},
	{
		id: "pd-wild-rover",
		level: 1,
		tags: [
			"Englisch",
			"Folk",
			"Irisch"
		],
		text: `{title: The Wild Rover}
{artist: Traditional}
{key: G}
{time: 3/4}
{start_of_verse: Strophe 1}
I've [G]been a wild rover for [C]many a [G]year,
and I've [G]spent all my [D]money on [D7]whiskey and [G]beer.
But [G]now I'm returning with [C]gold in great [G]store,
and I [G]never will [D]play the wild [D7]rover no [G]more.
{end_of_verse}

{start_of_chorus}
And it's [D]no, nay, never,
[G]no nay never no [C]more,
will I [G]play the wild [C]rover,
no [D]never, no [G]more.
{end_of_chorus}

{start_of_verse: Strophe 2}
I [G]went to an alehouse I [C]used to fre[G]quent,
and I [G]told the land[D]lady my [D7]money was [G]spent.
I [G]asked her for credit, she [C]answered me [G]"Nay,
such a [G]custom as [D]yours I could [D7]have any [G]day."
{end_of_verse}

{chorus}`
	},
	{
		id: "pd-drunken-sailor",
		level: 1,
		tags: ["Englisch", "Shanty"],
		text: `{title: Drunken Sailor}
{artist: Traditional (Shanty)}
{key: Dm}
{start_of_verse: Strophe 1}
[Dm]What shall we do with a drunken sailor,
[C]what shall we do with a drunken sailor,
[Dm]what shall we do with a drunken sailor,
[C]early in the [Dm]morning?
{end_of_verse}

{start_of_chorus}
[Dm]Way hay and up she rises,
[C]way hay and up she rises,
[Dm]way hay and up she rises,
[C]early in the [Dm]morning!
{end_of_chorus}

{start_of_verse: Strophe 2}
[Dm]Put him in the longboat till he's sober,
[C]put him in the longboat till he's sober,
[Dm]put him in the longboat till he's sober,
[C]early in the [Dm]morning!
{end_of_verse}

{chorus}

{start_of_verse: Strophe 3}
[Dm]Shave his belly with a rusty razor,
[C]shave his belly with a rusty razor,
[Dm]shave his belly with a rusty razor,
[C]early in the [Dm]morning!
{end_of_verse}

{chorus}`
	},
	{
		id: "pd-molly-malone",
		level: 2,
		tags: [
			"Englisch",
			"Folk",
			"Irisch"
		],
		text: `{title: Molly Malone}
{artist: James Yorkston (1883)}
{key: C}
{time: 3/4}
{start_of_verse: Strophe 1}
In [C]Dublin's fair [Am]city, where the [Dm]girls are so [G7]pretty,
I [C]first set my [Am]eyes on sweet [D7]Molly Ma[G7]lone,
As she [C]wheeled her wheel[Am]barrow through [Dm]streets broad and [G7]narrow,
Crying [C]"Cockles and [Am]mussels, a[G7]live, alive, [C]oh!"
{end_of_verse}

{start_of_chorus}
A[C]live, alive, [Am]oh, a[Dm]live, alive, [G7]oh,
Crying [C]"Cockles and [Am]mussels, a[G7]live, alive, [C]oh!"
{end_of_chorus}

{start_of_verse: Strophe 2}
She [C]was a fish[Am]monger, and [Dm]sure 'twas no [G7]wonder,
For [C]so were her [Am]father and [D7]mother be[G7]fore,
And they [C]each wheeled their [Am]barrow through [Dm]streets broad and [G7]narrow,
Crying [C]"Cockles and [Am]mussels, a[G7]live, alive, [C]oh!"
{end_of_verse}

{chorus}

{start_of_verse: Strophe 3}
She [C]died of a [Am]fever, and [Dm]no one could [G7]save her,
And [C]that was the [Am]end of sweet [D7]Molly Ma[G7]lone.
Now her [C]ghost wheels her [Am]barrow through [Dm]streets broad and [G7]narrow,
Crying [C]"Cockles and [Am]mussels, a[G7]live, alive, [C]oh!"
{end_of_verse}

{chorus}`
	},
	{
		id: "pd-amazing-grace",
		level: 1,
		tags: ["Englisch", "Gospel"],
		text: `{title: Amazing Grace}
{artist: John Newton (1779)}
{key: G}
{time: 3/4}
{start_of_verse: Strophe 1}
A[G]mazing [G7]grace! How [C]sweet the [G]sound
that [G]saved a [Em]wretch like [D]me!
I [G]once was [G7]lost, but [C]now am [G]found;
was [Em]blind, but [D]now I [G]see.
{end_of_verse}

{start_of_verse: Strophe 2}
'Twas [G]grace that [G7]taught my [C]heart to [G]fear,
and [G]grace my [Em]fears re[D]lieved;
how [G]precious [G7]did that [C]grace ap[G]pear
the [Em]hour I [D]first be[G]lieved.
{end_of_verse}

{start_of_verse: Strophe 3}
Through [G]many [G7]dangers, [C]toils and [G]snares,
I [G]have al[Em]ready [D]come;
'tis [G]grace hath [G7]brought me [C]safe thus [G]far,
and [Em]grace will [D]lead me [G]home.
{end_of_verse}

{start_of_verse: Strophe 4}
When [G]we've been [G7]there ten [C]thousand [G]years,
bright [G]shining [Em]as the [D]sun,
we've [G]no less [G7]days to [C]sing God's [G]praise
than [Em]when we'd [D]first be[G]gun.
{end_of_verse}`
	},
	{
		id: "pd-saints",
		level: 1,
		tags: ["Englisch", "Gospel"],
		text: `{title: When the Saints Go Marching In}
{artist: Traditional (Spiritual)}
{key: G}
{start_of_chorus}
Oh when the [G]saints go marching in,
oh when the saints go marching [D7]in,
Lord, how I [G]want to [G7]be in that [C]number,
when the [G]saints go [D7]marching [G]in.
{end_of_chorus}

{start_of_verse: Strophe 1}
Oh when the [G]sun refuse to shine,
oh when the sun refuse to [D7]shine,
Lord, how I [G]want to [G7]be in that [C]number,
when the [G]sun re[D7]fuse to [G]shine.
{end_of_verse}

{start_of_verse: Strophe 2}
Oh when the [G]trumpet sounds its call,
oh when the trumpet sounds its [D7]call,
Lord, how I [G]want to [G7]be in that [C]number,
when the [G]trumpet [D7]sounds its [G]call.
{end_of_verse}

{chorus}`
	},
	{
		id: "pd-swing-low",
		level: 1,
		tags: ["Englisch", "Gospel"],
		text: `{title: Swing Low, Sweet Chariot}
{artist: Traditional (Spiritual)}
{key: D}
{start_of_chorus}
[D]Swing low, sweet [G]chari[D]ot,
comin' for to carry me [A7]home,
[D]swing low, sweet [G]chari[D]ot,
comin' for to [A7]carry me [D]home.
{end_of_chorus}

{start_of_verse: Strophe 1}
I [D]looked over Jordan, and [G]what did I [D]see,
comin' for to carry me [A7]home?
A [D]band of angels [G]comin' after [D]me,
comin' for to [A7]carry me [D]home.
{end_of_verse}

{chorus}

{start_of_verse: Strophe 2}
If [D]you get there be[G]fore I [D]do,
comin' for to carry me [A7]home,
tell [D]all my friends I'm [G]comin' [D]too,
comin' for to [A7]carry me [D]home.
{end_of_verse}

{chorus}`
	},
	{
		id: "pd-oh-susanna",
		level: 1,
		tags: ["Englisch", "Folk"],
		text: `{title: Oh! Susanna}
{artist: Stephen Foster (1848)}
{key: C}
{start_of_verse: Strophe}
It [C]rained all night the day I left,
the [G7]weather it was dry,
the [C]sun so hot I froze to death,
Su[G7]sanna, don't you [C]cry.
{end_of_verse}

{start_of_chorus}
[F]Oh! Su[C]sanna, oh [G7]don't you cry for me,
for I [C]come from Alabama with my [G7]banjo on my [C]knee.
{end_of_chorus}`
	},
	{
		id: "pd-red-river",
		level: 1,
		tags: ["Englisch", "Folk"],
		text: `{title: Red River Valley}
{artist: Traditional}
{key: G}
{start_of_verse: Strophe 1}
From this [G]valley they say you are [D7]going,
we will [G]miss your bright eyes and sweet [D]smile,
for they [G]say you are taking the [C]sunshine
that has [D7]brightened our pathway a [G]while.
{end_of_verse}

{start_of_chorus}
Come and [G]sit by my side if you [D7]love me,
do not [G]hasten to bid me a[D]dieu,
but re[G]member the Red River [C]Valley,
and the [D7]one who has loved you so [G]true.
{end_of_chorus}`
	},
	{
		id: "pd-shenandoah",
		level: 2,
		tags: ["Englisch", "Folk"],
		text: `{title: Shenandoah}
{artist: Traditional}
{key: D}
{start_of_verse: Strophe 1}
Oh [D]Shenan[G]doah, I [D]long to see you,
a[Bm]way, you [G]rolling [D]river.
Oh [D]Shenan[G]doah, I [D]long to see you,
a[Bm]way, I'm [A]bound a[D]way,
'cross the [G]wide Mis[A7]sou[D]ri.
{end_of_verse}

{start_of_verse: Strophe 2}
Oh [D]Shenan[G]doah, I [D]love your daughter,
a[Bm]way, you [G]rolling [D]river.
For [D]her I'd [G]cross your [D]roaming waters,
a[Bm]way, I'm [A]bound a[D]way,
'cross the [G]wide Mis[A7]sou[D]ri.
{end_of_verse}`
	},
	{
		id: "pd-danny-boy",
		level: 3,
		tags: ["Englisch", "Irisch"],
		text: `{title: Danny Boy}
{artist: Frederic Weatherly (1913), Londonderry Air}
{key: C}
{start_of_verse}
Oh [C]Danny [C7]boy, the [F]pipes, the pipes are [C]calling,
from glen to [Am]glen, and [F]down the mountain [G]side.
The [C]summer's [C7]gone, and [F]all the roses [C]falling,
it's [C]you, it's [Am]you must [G7]go and I must [C]bide.
But come ye [F]back when [G]summer's in the [C]meadow,
or [Am]when the [F]valley's hushed and [G]white with snow,
it's [C]I'll be [C7]here in [F]sunshine or in [C]shadow,
oh Danny [Am]boy, oh [F]Danny boy, I [G7]love you [C]so!
{end_of_verse}`
	},
	{
		id: "pd-greensleeves",
		level: 2,
		tags: ["Englisch", "Folk"],
		text: `{title: Greensleeves}
{artist: Traditional (16. Jahrhundert)}
{key: Am}
{time: 3/4}
{start_of_verse}
A[Am]las, my [G]love, you [Am]do me [E]wrong
to [Am]cast me [G]off dis[Am]court[E]eously,
for [Am]I have [G]loved you [Am]well and [E]long,
de[Am]lighting [E]in your [Am]company.
{end_of_verse}

{start_of_chorus}
[C]Greensleeves was [G]all my joy,
[Am]Greensleeves was [E]my delight,
[C]Greensleeves was my [G]heart of gold,
and [Am]who but my [E]lady [Am]Greensleeves.
{end_of_chorus}`
	},
	{
		id: "pd-auld-lang-syne",
		level: 1,
		tags: ["Englisch", "Folk"],
		text: `{title: Auld Lang Syne}
{artist: Robert Burns (1788)}
{key: G}
{start_of_verse}
Should [G]auld ac[D7]quaintance be for[G]got,
and [G7]never [C]brought to mind?
Should [G]auld ac[D7]quaintance be for[G]got,
and [Em]auld [C]lang [D7]syne? [G]
{end_of_verse}

{start_of_chorus}
For [G]auld [D7]lang syne, my [G]dear,
for [G7]auld [C]lang syne,
we'll [G]take a [D7]cup o' kindness [G]yet,
for [Em]auld [C]lang [D7]syne. [G]
{end_of_chorus}`
	},
	{
		id: "pd-happy-birthday",
		level: 1,
		tags: ["Englisch", "Anlass"],
		text: `{title: Happy Birthday}
{artist: Mildred und Patty Hill (1893)}
{key: G}
{time: 3/4}
{start_of_verse}
Happy [G]birthday to [D7]you,
happy birthday to [G]you,
happy [G7]birthday, dear [C]Name,
happy [G]birthday [D7]to [G]you!
{end_of_verse}`
	},
	{
		id: "pd-ode-freude-tab",
		level: 1,
		tags: [
			"Tab",
			"Melodie",
			"Klassik"
		],
		text: `{title: Ode an die Freude}
{artist: Ludwig van Beethoven (1824), Melodie}
{key: C}
{comment: Melodie auf den zwei hohen Saiten. Ein Strich zwischen | ist ein Viertel.}
{start_of_tab: Gitarre}
e|-0-0-1-3-|-3-1-0---|---------0-|-0-------|
B|---------|-------3-|-1-1-3-----|-----3-3-|

e|-0-0-1-3-|-3-1-0---|---------0-|---------|
B|---------|-------3-|-1-1-3-----|-3---1-1-|
{end_of_tab}

{start_of_tab: Ukulele}
A|---------|---------|---------|---------|
E|-0-0-1-3-|-3-1-0---|-------0-|-0-------|
C|---------|-------2-|-0-0-2---|-----2-2-|
G|---------|---------|---------|---------|

A|---------|---------|---------|---------|
E|-0-0-1-3-|-3-1-0---|-------0-|---------|
C|---------|-------2-|-0-0-2---|-2---0-0-|
G|---------|---------|---------|---------|
{end_of_tab}`
	},
	{
		id: "pd-fuer-elise-tab",
		level: 2,
		tags: [
			"Tab",
			"Melodie",
			"Klassik"
		],
		text: `{title: Für Elise (Anfang, vereinfacht)}
{artist: Ludwig van Beethoven (1810)}
{key: Am}
{comment: Eine Oktave tiefer als im Original, damit es in der ersten Lage bleibt.}
{start_of_tab: Gitarre}
e|-0-----0-----0---------------|-----------------|---------------|
B|---4-----4-----0-3-1---------|-------------0---|-----------0-1-|
G|---------------------2-------|---------2-------|-------1-------|
D|-----------------------------|-------2---------|-----2---------|
A|-----------------------------|-0-3-------------|---------------|
E|-----------------------------|-----------------|-0-------------|

e|-0-----0-----0---------------|---------------|
B|---4-----4-----0-3-1---------|---------------|
G|---------------------2-------|---------2-----|
D|-----------------------------|-------2-------|
A|-----------------------------|-0-3-----------|
E|-----------------------------|---------------|
{end_of_tab}`
	},
	{
		id: "of-arpeggio-uebung",
		level: 1,
		tags: ["Tab", "Übung"],
		text: `{title: Arpeggio-Übung Am, C, D, F}
{artist: OpenFret Übung}
{key: Am}
{time: 6/8}
{comment: Jeden Akkord greifen, dann die Saiten einzeln anschlagen. Langsam anfangen, Metronom auf 60.}
{start_of_tab}
   Am            C             D             F
e|-------0-----|-------0-----|-------2-----|-------1-----|
B|-----1---1---|-----1---1---|-----3---3---|-----1---1---|
G|---2-------2-|---0-------0-|---2-------2-|---2-------2-|
D|-------------|-------------|-0-----------|-3-----------|
A|-0-----------|-3-----------|-------------|-------------|
E|-------------|-------------|-------------|-------------|
{end_of_tab}

{start_of_tab: Ukulele}
   Am            C             D             F
A|-------0-----|-------3-----|-------0-----|-------0-----|
E|-----0---0---|-----0---0---|-----2---2---|-----1---1---|
C|---0-------0-|---0-------0-|---2-------2-|---0-------0-|
G|-2-----------|-0-----------|-2-----------|-2-----------|
{end_of_tab}`
	}
];
// src/features/songbook/library.ts
/** Bibliothek: Startsongs und eigene Songs, Akkorddatenbank. */
/** Fehlende Felder aus dem Text ableiten (Titel, Interpret, Tabs). */
function enrich(s) {
	if (s.kind === "chordpro" || s.kind === "text" || !s.kind) {
		const p = parseSong(s.text || "");
		s.title = s.title || p.meta.title || "Ohne Titel";
		s.artist = s.artist ?? p.meta.artist ?? "";
		s["hasTab"] = s["hasTab"] ?? p.lines.some((l) => l.type === "tab");
	}
	s.title = s.title || "Ohne Titel";
	return s;
}
function createLibrary({ songs, builtin, loadChords }) {
	let chordDb = null;
	const chordDbReady = loadChords().then((j) => chordDb = j);
	/** Startsongs + eigene Songs aus IndexedDB. Ein eigener Eintrag mit gleicher ID überschreibt den Startsong. */
	async function library() {
		const own = await songs.all();
		const byId = new Map(own.map((s) => [s.id, s]));
		const out = [];
		for (const p of builtin) {
			const o = byId.get(p.id);
			byId.delete(p.id);
			if (o?.deleted) continue;
			out.push(enrich({
				...p,
				builtin: true,
				kind: "chordpro",
				...o ?? {}
			}));
		}
		for (const s of byId.values()) if (!s.deleted) out.push(enrich(s));
		return out;
	}
	async function getSong(id) {
		const p = builtin.find((x) => x.id === id);
		const o = await songs.get(id);
		if (!p && !o) return null;
		return enrich({
			...p ? {
				...p,
				builtin: true,
				kind: "chordpro"
			} : {},
			...o ?? {}
		});
	}
	/** Speichert nur, was vom Startsong abweicht, damit Korrekturen an der App-Version später ankommen. */
	async function saveSong(s) {
		const { builtin: isBuiltin, hasTab: _hasTab, ...rest } = s;
		if (isBuiltin) {
			const orig = builtin.find((x) => x.id === rest.id);
			const p = parseSong(rest.text ?? "");
			if (rest.title === p.meta.title) Reflect.deleteProperty(rest, "title");
			if (rest.artist === p.meta.artist) Reflect.deleteProperty(rest, "artist");
			if (orig && rest.text === orig.text) Reflect.deleteProperty(rest, "text");
			for (const k of [
				"level",
				"tags",
				"kind"
			]) Reflect.deleteProperty(rest, k);
		}
		rest.createdAt = rest.createdAt || Date.now();
		await songs.put(rest);
	}
	return {
		library,
		getSong,
		saveSong,
		chordDb: () => chordDb,
		chordDbReady
	};
}
// src/features/songbook/edit-view.ts
/** Song bearbeiten. */
var TAB6 = "\n{start_of_tab}\ne|----------------|\nB|----------------|\nG|----------------|\nD|----------------|\nA|----------------|\nE|----------------|\n{end_of_tab}\n";
var TAB4 = "\n{start_of_tab}\nA|----------------|\nE|----------------|\nC|----------------|\nG|----------------|\n{end_of_tab}\n";
function createEditView({ uid, persist, getSong, saveSong }) {
	return async function viewEdit(id) {
		const isNew = id === "new";
		const s = isNew ? {
			id: uid(),
			kind: "chordpro",
			text: "",
			title: "",
			artist: "",
			instrument: S.instrument,
			tracks: [],
			createdAt: Date.now()
		} : await getSong(id ?? "");
		if (!s) {
			main.innerHTML = "<p class=\"empty\">Song nicht gefunden.</p>";
			return;
		}
		setTop(`<button class="btn ghost" id="cx">Abbrechen</button><h1 style="text-align:center">${isNew ? "Neuer Song" : "Bearbeiten"}</h1><button class="btn pri" id="sv">Sichern</button>`, true);
		main.innerHTML = `<div style="margin-top:14px">
    <label class="field"><span>Titel</span><input class="inp" id="ti" value="${esc(s.title)}" placeholder="Wird sonst aus {title: …} gelesen"></label>
    <label class="field"><span>Interpret</span><input class="inp" id="ar" value="${esc(s.artist || "")}"></label>
    <label class="field"><span>Instrument</span><select class="inp" id="in"><option value="">egal</option><option value="guitar"${s["instrument"] === "guitar" ? " selected" : ""}>Gitarre</option><option value="ukulele"${s["instrument"] === "ukulele" ? " selected" : ""}>Ukulele</option></select></label>
    <div class="row" style="margin-bottom:8px"><button class="btn sm" data-ins="[]">[Akkord]</button><button class="btn sm" data-ins="sec">Abschnitt</button><button class="btn sm" data-ins="tab6">Tab Gitarre</button><button class="btn sm" data-ins="tab4">Tab Ukulele</button></div>
    <textarea class="inp" id="tx" spellcheck="false" autocapitalize="off" placeholder="[G]Text mit [C]Akkorden in Klammern&#10;&#10;oder Akkorde über dem Text:&#10;G        C&#10;Text mit Akkorden">${esc(s.text || "")}</textarea>
    <p class="help">Zwei Schreibweisen gehen: ChordPro mit Akkorden in eckigen Klammern im Text, zum Beispiel <code>[Am]Hallo [F]Welt</code>, oder Akkorde in einer eigenen Zeile über dem Text. Tabs werden automatisch erkannt. Nützlich sind auch <code>{title: …}</code>, <code>{key: G}</code>, <code>{capo: 2}</code>, <code>{start_of_chorus}</code> und <code>{end_of_chorus}</code>.</p>
  </div>`;
		const tx = $("#tx");
		const insert = (str) => {
			tx.setRangeText(str, tx.selectionStart, tx.selectionEnd, "end");
			tx.focus();
		};
		main.onclick = (e) => {
			const k = e.target.closest("[data-ins]")?.dataset["ins"];
			if (!k) return;
			if (k === "[]") {
				const a = tx.selectionStart;
				insert("[]");
				tx.setSelectionRange(a + 1, a + 1);
			}
			if (k === "sec") insert("\n{start_of_chorus}\n\n{end_of_chorus}\n");
			if (k === "tab6") insert(TAB6);
			if (k === "tab4") insert(TAB4);
		};
		$("#cx").onclick = () => history.back();
		$("#sv").onclick = async () => {
			const text = tx.value;
			const p = parseSong(text);
			const out = {
				...s,
				text,
				title: $("#ti").value.trim() || p.meta.title || "Ohne Titel",
				artist: $("#ar").value.trim() || p.meta.artist || "",
				instrument: $("#in").value,
				hasTab: void 0
			};
			await saveSong(out);
			persist();
			nav("#/song/" + encodeURIComponent(out.id));
		};
	};
}
// src/features/songbook/pdf-view.ts
var pdfjsP = null;
var pdfWindow = () => window;
function loadPdfjs() {
	const have = pdfWindow().pdfjsLib;
	if (have) return Promise.resolve(have);
	return pdfjsP ??= new Promise((ok, no) => {
		const sc = document.createElement("script");
		sc.src = "./pdf.min.js";
		sc.onload = () => {
			const lib = pdfWindow().pdfjsLib;
			if (!lib) {
				pdfjsP = null;
				no(/* @__PURE__ */ new Error("pdf.js fehlt"));
				return;
			}
			lib.GlobalWorkerOptions.workerSrc = "./pdf.worker.min.js";
			ok(lib);
		};
		sc.onerror = () => {
			pdfjsP = null;
			no(/* @__PURE__ */ new Error("pdf.js fehlt"));
		};
		document.head.appendChild(sc);
	});
}
/** Alle Seiten untereinander (ein iframe zeigt auf dem iPhone nur Seite 1). Gezeichnet wird erst beim Hinscrollen. */
async function renderPdf(blob, box, isGone) {
	const doc = await (await loadPdfjs()).getDocument({ data: await blob.arrayBuffer() }).promise;
	if (isGone()) return;
	box.innerHTML = "";
	const width = () => Math.max(260, box.clientWidth || 360);
	const dpr = Math.min(2.5, window.devicePixelRatio || 1);
	const draw = async (page, cv) => {
		const v0 = page.getViewport({ scale: 1 });
		const sc = width() / v0.width;
		const v = page.getViewport({ scale: sc * dpr });
		cv.width = Math.floor(v.width);
		cv.height = Math.floor(v.height);
		const ctx = cv.getContext("2d");
		if (!ctx) return;
		await page.render({
			canvasContext: ctx,
			viewport: v
		}).promise;
	};
	const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => {
		const cv = e.target;
		if (!e.isIntersecting || cv._done) return;
		cv._done = true;
		io?.unobserve(cv);
		doc.getPage(cv._n ?? 1).then(async (pg) => {
			if (!isGone()) await draw(pg, cv);
		}).catch(() => void 0);
	}), { rootMargin: "600px 0px" }) : null;
	for (let n = 1; n <= doc.numPages; n++) {
		const pg = await doc.getPage(n);
		if (isGone()) return;
		const v0 = pg.getViewport({ scale: 1 });
		const cv = document.createElement("canvas");
		cv.className = "pdfpg";
		cv.style.aspectRatio = `${v0.width} / ${v0.height}`;
		cv.setAttribute("aria-label", `Seite ${n} von ${doc.numPages}`);
		cv._n = n;
		box.appendChild(cv);
		if (io) io.observe(cv);
		else await draw(pg, cv);
	}
}
// src/features/songbook/song-list.ts
var RECENT_KEY = "of:recent";
var KEEP_RECENT = 40;
var byTitle = (a, b) => a.title.localeCompare(b.title, "de");
/** Sortierte Kopie. "new": zuletzt hinzugefügt zuerst, "recent": zuletzt geöffnet zuerst, sonst alphabetisch. */
function sortSongs(list, sort, recent) {
	return [...list].sort((a, b) => sort === "new" ? (b.createdAt || 0) - (a.createdAt || 0) || byTitle(a, b) : sort === "recent" ? (recent[b.id] || 0) - (recent[a.id] || 0) || byTitle(a, b) : byTitle(a, b));
}
var tagsOf = (s) => Array.isArray(s["tags"]) ? s["tags"] : [];
var tracksOf$1 = (s) => Array.isArray(s["tracks"]) ? s["tracks"] : [];
/** Songs, die zum Filter und zum Suchtext passen. Gesucht wird in Titel, Interpret, Text und Tags. */
function filterSongs(list, filter, query) {
	const q = query.trim().toLowerCase();
	return list.filter((s) => {
		if (filter === "fav" && !s["fav"]) return false;
		if (filter === "own" && s.builtin) return false;
		if (filter === "pd" && !s.builtin) return false;
		if (filter === "tab" && !(s.hasTab || tagsOf(s).includes("Tab"))) return false;
		if (filter === "track" && !tracksOf$1(s).length) return false;
		if (filter === "ukulele" && s["instrument"] !== "ukulele" && !tagsOf(s).includes("Ukulele")) return false;
		if (!q) return true;
		return (s.title + " " + (s.artist || "") + " " + (s.text || "") + " " + tagsOf(s).join(" ")).toLowerCase().includes(q);
	});
}
/** Die bis zu drei zuletzt geöffneten Songs, neueste zuerst. */
function recentSongs(list, recent, count = 3) {
	return Object.entries(recent).sort((a, b) => b[1] - a[1]).map(([id]) => list.find((x) => x.id === id)).filter((x) => !!x).slice(0, count);
}
/** Liest die gemerkten Öffnungen. Unlesbare Daten ergeben eine leere Liste. */
function readRecent(storage) {
	try {
		const v = JSON.parse(storage.getItem("of:recent") || "{}");
		return v && typeof v === "object" && !Array.isArray(v) ? v : {};
	} catch {
		return {};
	}
}
/** Merkt sich, dass der Song jetzt geöffnet wurde. Es bleiben die 40 neuesten. */
function markRecent(storage, id, now) {
	try {
		const r = readRecent(storage);
		r[id] = now;
		const keep = Object.entries(r).sort((a, b) => b[1] - a[1]).slice(0, KEEP_RECENT);
		storage.setItem(RECENT_KEY, JSON.stringify(Object.fromEntries(keep)));
	} catch {}
}
// src/features/songbook/songs-view.ts
var SVG = (inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
var KI = {
	sort: SVG("<path d=\"M4 7h10M4 12h7M4 17h4M17 5v14m0 0-3-3m3 3 3-3\"/>"),
	song: SVG("<path d=\"M9 18V6l10-2v12\"/><circle cx=\"6.5\" cy=\"18\" r=\"2.5\"/><circle cx=\"16.5\" cy=\"16\" r=\"2.5\"/>"),
	pdf: SVG("<path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\"/><path d=\"M14 3v5h5M9 13h6M9 17h6\"/>"),
	img: SVG("<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"3\"/><circle cx=\"9\" cy=\"10\" r=\"1.6\"/><path d=\"m4 18 5-5 4 4 3-3 4 4\"/>"),
	track: SVG("<path d=\"M4 12h2M8 8v8M12 4v16M16 8v8M20 12h-2\"/>")
};
var FILTERS = [
	["all", "Alle"],
	["fav", "Favoriten"],
	["track", "Tracks"],
	["own", "Eigene"],
	["pd", "Startsongs"],
	["tab", "Tabs"],
	["ukulele", "Ukulele"]
];
var SORTS = [
	["az", "Alphabetisch"],
	["new", "Zuletzt hinzugefügt"],
	["recent", "Zuletzt geöffnet"]
];
var DAY = 864e5;
var tracksOf = (s) => Array.isArray(s["tracks"]) ? s["tracks"] : [];
var message$1 = (e) => e instanceof Error ? e.message : String(e);
function createSongsView(deps) {
	const { songs: songDb, files: fileDb, persist, library, saveSong, importFiles, player, storage } = deps;
	const listState = {
		q: "",
		filter: "all",
		sort: "az"
	};
	const markOpened = (id) => markRecent(storage, id, Date.now());
	/** Song löschen (oder Startsong ausblenden), mit Rückgängig: die Dateien bleiben kurz im Speicher. */
	async function removeSong(s) {
		if (player.songId() === s.id) player.hide();
		const prev = await songDb.get(s.id);
		const ids = [...tracksOf(s), ...s["fileId"] ? [s["fileId"]] : []];
		const files = [];
		for (const id of ids) {
			const f = await fileDb.get(id);
			if (f) files.push(f);
		}
		if (s.builtin) await songDb.put({
			id: s.id,
			deleted: true
		});
		else {
			for (const id of ids) await fileDb.del(id);
			await songDb.del(s.id);
		}
		toast(s.builtin ? "Startsong ausgeblendet" : "Song gelöscht", 7e3, { fn: async () => {
			for (const f of files) await fileDb.put(f);
			if (prev) await songDb.put(prev);
			else await songDb.del(s.id);
			persist();
			route();
			toast("Wiederhergestellt");
		} });
	}
	function importSheet() {
		sheet(`<div class="row"><h3 class="grow" style="color:var(--os-color-text-primary);font-size:20px">Importieren</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    <p class="help">Unterstützt: Text und ChordPro (<code>.txt</code>, <code>.cho</code>, <code>.crd</code>, <code>.pro</code>, <code>.tab</code>), <code>.pdf</code>, Bilder und Audio (<code>.mp3</code>, <code>.m4a</code>, <code>.wav</code>, <code>.ogg</code>, <code>.flac</code>).
    Dateien mit gleichem Namen werden ein Song, Audio wird dabei zum Backing Track. Guitar-Pro-Dateien gehen noch nicht.</p>
    <div class="drop" id="drop">${isIOS ? "Auf dem iPhone: mehrere Dateien auf einmal markieren oder eine ZIP-Datei wählen" : "Dateien hierher ziehen"}</div>
    <div class="row" style="margin-top:12px"><button class="btn pri grow" id="pf">Dateien wählen</button>${isIOS ? "" : "<button class=\"btn grow\" id=\"pd\">Ganzen Ordner</button>"}</div>
    <p class="help" id="st" style="min-height:20px;margin-top:10px"></p>`, (el, close) => {
			const run = async (list) => {
				if (!list.length) return;
				$("#st", el).textContent = `Importiere ${list.length} Dateien …`;
				try {
					const r = await importFiles(list);
					close();
					toast(`${r.nSongs} Songs und ${r.nTracks} Tracks importiert${r.skipped.length ? `, ${r.skipped.length} Dateien übersprungen` : ""}.`, 4e3);
					listState.filter = "own";
					if (location.hash.startsWith("#/songs") || !location.hash) route();
					else nav("#/songs");
				} catch (e) {
					$("#st", el).textContent = "Import fehlgeschlagen: " + message$1(e);
				}
			};
			$("#pf", el).onclick = async () => run(await pick({
				multiple: true,
				accept: [
					...TEXT_EXT,
					"pdf",
					"zip",
					...AUDIO_EXT,
					...IMG_EXT
				].map((e) => "." + e).join(",") + ",audio/*"
			}));
			const pd = document.querySelector("#pd");
			if (pd) pd.onclick = async () => run(await pick({
				multiple: true,
				dir: true
			}));
			const d = $("#drop", el);
			d.ondragover = (e) => {
				e.preventDefault();
				d.classList.add("over");
			};
			d.ondragleave = () => d.classList.remove("over");
			d.ondrop = (e) => {
				e.preventDefault();
				d.classList.remove("over");
				run([...e.dataTransfer?.files ?? []]);
			};
		});
	}
	async function viewSongs() {
		setTop(`<h1>Songs</h1>
    <button class="btn icon" id="imp" aria-label="Importieren" title="Importieren">${I.upload}</button>
    <button class="btn icon pri" id="new" aria-label="Neuer Song" title="Neuer Song">${I.plus}</button>`);
		$("#new").onclick = () => nav("#/edit/new");
		$("#imp").onclick = () => importSheet();
		const rc = readRecent(storage);
		const all = sortSongs(await library(), listState.sort, rc);
		const ownSongs = all.filter((s) => !s.builtin);
		const own = ownSongs.length;
		const now = Date.now();
		const oldestOwn = Math.min(...ownSongs.map((s) => s.createdAt || now), now);
		const lastBackup = Number(S["lastBackup"]) || 0;
		const snooze = Number(S["backupSnooze"]) || 0;
		const needBackup = own > 0 && now - Math.max(lastBackup, oldestOwn) > 30 * DAY && now > snooze;
		main.innerHTML = `
    ${!S["intro"] && !own ? `<div class="card intro"><b>Willkommen bei OpenFret</b><ul><li>Songs mit Akkorden und Tabs, transponieren und Auto-Scroll</li><li>Stimmgerät (auch alle Saiten auf einmal), Metronom und Akkord-Bibliothek</li><li>Backing Tracks mit Looper, Tempo-Training und automatischem Beat-Grid</li></ul><p class="help">Alles bleibt auf deinem Gerät, ohne Konto und ohne Werbung.</p><div class="row"><button class="btn pri" id="in1">Los geht's</button><button class="btn" id="in2">Dateien importieren</button></div></div>` : ""}
    ${needBackup ? `<div class="card intro"><b>Zeit für eine Sicherung</b><p class="help" style="margin:6px 0 10px">Deine Songs liegen nur auf diesem Gerät. Eine Sicherung schützt sie, falls Safari Daten löscht oder du das Handy wechselst.</p><div class="row"><button class="btn pri" id="bk1">Jetzt sichern</button><button class="btn" id="bk2">Später</button></div></div>` : ""}
    <div class="search row" style="flex-wrap:nowrap;gap:8px"><input class="inp grow" id="q" type="search" placeholder="Suchen: Titel, Interpret, Text" value="${esc(listState.q)}" autocomplete="off"><button class="btn icon" id="srt" aria-label="Sortieren" title="Sortieren">${KI.sort}</button></div>
    <div class="chips" id="flt">
      ${FILTERS.map(([k, l]) => `<button class="chip${listState.filter === k ? " on" : ""}" data-f="${k}">${l}</button>`).join("")}
    </div>
    <div id="rc"></div>
    ${own || !S["intro"] ? "" : `<div class="card" style="margin-top:14px;padding:14px">
      <b>Deine Sammlung importieren</b>
      <p class="help" style="margin:6px 0 12px">Text, ChordPro, PDF, Bilder, Backing Tracks oder eine ZIP-Datei. Alles bleibt auf diesem Gerät.</p>
      <button class="btn pri" id="imp2">${I.upload} Dateien importieren</button></div>`}
    <div class="card" style="margin-top:14px"><ul class="list" id="ls"></ul></div>`;
		const on = (sel, fn) => {
			const el = document.querySelector(sel);
			if (el) el.onclick = fn;
		};
		on("#imp2", () => importSheet());
		on("#in1", () => {
			save({ intro: true });
			route();
		});
		on("#in2", () => {
			save({ intro: true });
			importSheet();
		});
		on("#bk1", () => nav("#/more"));
		on("#bk2", () => {
			save({ backupSnooze: Date.now() + 14 * DAY });
			route();
		});
		$("#srt").onclick = () => sheet(`<div class="row"><h3 class="grow" style="color:var(--os-color-text-primary);font-size:20px">Sortieren</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    <ul class="list card" style="margin-top:8px">${SORTS.map(([k, l]) => `<li><a class="item" data-so="${k}">${l}${listState.sort === k ? "<span style=\"margin-left:auto;color:var(--os-color-accent-text)\">✓</span>" : ""}</a></li>`).join("")}</ul>`, (el, close) => {
			$$("[data-so]", el).forEach((a) => a.onclick = () => {
				listState.sort = a.dataset["so"] ?? "az";
				close();
				route();
			});
		});
		const draw = () => {
			const q = listState.q.trim();
			const f = listState.filter;
			const res = filterSongs(all, f, q);
			const ico = (s) => s.kind === "pdf" ? KI.pdf : s.kind === "image" ? KI.img : !(s.text || "").trim() && tracksOf(s).length ? KI.track : KI.song;
			const rcs = !q && f === "all" ? recentSongs(all, rc) : [];
			$("#rc").innerHTML = rcs.length ? `<div class="h2">Zuletzt geöffnet</div><div class="recent">${rcs.map((x) => `<a class="rc" href="#/song/${encodeURIComponent(x.id)}"><span class="kt k-${x.kind === "pdf" ? "pdf" : x.kind === "image" ? "img" : "song hc" + hue(x.id)}">${x.kind === "pdf" ? KI.pdf : x.kind === "image" ? KI.img : KI.song}</span><span class="t">${esc(x.title)}</span></a>`).join("")}</div>` : "";
			$("#ls").innerHTML = res.length ? res.map((s) => `<li class="sw-li" data-id="${esc(s.id)}"><div class="sw-act"><button data-sa="fav" class="sa-fav">${s["fav"] ? "Favorit weg" : "★ Favorit"}</button><button data-sa="del" class="sa-del">${s.builtin ? "Ausblenden" : "Löschen"}</button></div><a class="item" href="#/song/${encodeURIComponent(s.id)}">
      <span class="kt k-${s.kind === "pdf" ? "pdf" : s.kind === "image" ? "img" : !(s.text || "").trim() && tracksOf(s).length ? "track" : "song hc" + hue(s.id)}">${ico(s)}</span>
      <div class="txt"><div class="t">${s["fav"] ? "★ " : ""}${esc(s.title)}</div><div class="s">${esc(s.artist || "")}
        ${s.kind === "pdf" ? "<span class=\"badge b-r\">PDF</span>" : ""}${s.kind === "image" ? "<span class=\"badge b-g\">Bild</span>" : ""}
        ${s.hasTab ? "<span class=\"badge b-g\">Tab</span>" : ""}${tracksOf(s).length ? "<span class=\"badge b-o\">Track</span>" : ""}
        ${s["instrument"] === "ukulele" ? "<span class=\"badge b-t\">Ukulele</span>" : ""}${s.builtin ? "<span class=\"badge b-p\">Start</span>" : ""}</div></div>
      </a></li>`).join("") : `<li class="empty">${q ? "Nichts gefunden." : "Hier ist noch nichts."}</li>`;
			$$("#ls .sw-li").forEach((li) => {
				const it = $(".item", li);
				let x0 = 0;
				let y0 = 0;
				let dx = 0;
				let drag = false;
				let moved = false;
				const base = () => li.dataset["open"] ? -160 : 0;
				it.addEventListener("touchstart", (e) => {
					const t = e.touches[0];
					if (!t) return;
					x0 = t.clientX;
					y0 = t.clientY;
					dx = 0;
					drag = false;
					it.style.transition = "none";
				}, { passive: true });
				it.addEventListener("touchmove", (e) => {
					const t = e.touches[0];
					if (!t) return;
					dx = t.clientX - x0;
					if (!drag && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(t.clientY - y0) * 1.5) drag = true;
					if (drag) {
						moved = true;
						li.classList.add("sw-on");
						it.style.transform = `translateX(${Math.max(-160, Math.min(0, base() + dx))}px)`;
					}
				}, { passive: true });
				it.addEventListener("touchend", () => {
					it.style.transition = "";
					if (drag) {
						if (base() + dx < -70) {
							li.dataset["open"] = "1";
							it.style.transform = "translateX(-160px)";
						} else {
							Reflect.deleteProperty(li.dataset, "open");
							it.style.transform = "";
							setTimeout(() => li.classList.remove("sw-on"), 260);
						}
						setTimeout(() => {
							moved = false;
						}, 60);
					}
				});
				it.addEventListener("click", (e) => {
					if (moved || li.dataset["open"]) {
						e.preventDefault();
						if (!moved) {
							Reflect.deleteProperty(li.dataset, "open");
							it.style.transform = "";
							setTimeout(() => li.classList.remove("sw-on"), 260);
						}
					}
				});
			});
		};
		$("#ls").onclick = async (e) => {
			const b = e.target.closest("[data-sa]");
			if (!b) return;
			const li = b.closest("li");
			const sg = all.find((x) => x.id === li?.dataset["id"]);
			if (!sg) return;
			if (b.dataset["sa"] === "fav") {
				sg["fav"] = !sg["fav"];
				await saveSong({ ...sg });
				draw();
			} else {
				await removeSong(sg);
				route();
			}
		};
		draw();
		$("#q").oninput = (e) => {
			listState.q = e.target.value;
			draw();
		};
		$("#flt").onclick = (e) => {
			const b = e.target.closest("[data-f]");
			if (!b) return;
			listState.filter = b.dataset["f"] ?? "all";
			$$("#flt .chip").forEach((c) => c.classList.toggle("on", c === b));
			draw();
		};
	}
	return {
		viewSongs,
		importSheet,
		removeSong,
		markOpened
	};
}
// src/features/songbook/song-render.ts
/**
* Eine Zeile mit Akkordnamen über dem Text: die Akkorde werden an ihrer Spalte gehalten, auch wenn die
* transponierten Namen länger oder kürzer sind.
*/
function chordLineHtml(line, show) {
	let out = "";
	let col = 0;
	const re = /\S+/g;
	let m;
	while (m = re.exec(line)) {
		const raw = m[0];
		const core = raw.replace(/^[(\[]|[)\],]$/g, "");
		const isC = isChord(core.replace(/\*$/, ""));
		const t = isC ? raw.replace(core, show(core)) : raw;
		const pad = Math.max(m.index - col, col ? 1 : 0);
		out += " ".repeat(pad) + (isC ? `<span data-c="${esc(core)}">${esc(t)}</span>` : esc(t));
		col += pad + t.length;
	}
	return out;
}
/** Die Zeilen des Songs als HTML (ohne Kopfzeile und Akkordleiste). */
function songLinesHtml(lines, show) {
	let h = "";
	let inChorus = false;
	let tabBuf = [];
	const flushTab = () => {
		if (tabBuf.length) {
			h += `<div class="tabblock"><pre class="tab">${esc(tabBuf.join("\n"))}</pre></div>`;
			tabBuf = [];
		}
	};
	for (const l of lines) {
		if (l.type !== "tab") flushTab();
		if (l.type === "tab") {
			tabBuf.push(l.text);
			continue;
		}
		if (l.type === "section") {
			if (l.ref) {
				h += `<div class="sec">${esc(l.text)}</div>`;
				continue;
			}
			if (inChorus) h += "</div>";
			inChorus = !!l.chorus;
			h += `<div class="sec">${esc(l.text)}</div>`;
			if (inChorus) h += "<div class=\"chorus\">";
			continue;
		}
		if (l.type === "end") {
			if (inChorus) {
				h += "</div>";
				inChorus = false;
			}
			continue;
		}
		if (l.type === "empty") {
			if (inChorus) {
				h += "</div>";
				inChorus = false;
			}
			h += "<div class=\"ln\"></div>";
			continue;
		}
		if (l.type === "comment") {
			h += `<div class="cm">${esc(l.text)}</div>`;
			continue;
		}
		if (l.type === "text") {
			h += `<div class="ln">${esc(l.text)}</div>`;
			continue;
		}
		if (l.type === "inline") {
			h += "<div class=\"il\">";
			for (const sg of l.segs) {
				const words = sg.text.split(/(?<=\s)/);
				const ch = sg.chord != null ? isChord(sg.chord.replace(/\*$/, "")) ? show(sg.chord) : sg.chord : "";
				if (!words.length || words.length === 1 && !words[0]) {
					h += `<span class="w"><span class="c" data-c="${esc(sg.chord || "")}">${esc(ch)}</span><span class="t"> </span></span>`;
					continue;
				}
				words.forEach((w, i) => {
					h += `<span class="w"><span class="c"${i === 0 && sg.chord ? ` data-c="${esc(sg.chord)}"` : ""}>${i === 0 ? esc(ch) : ""}</span><span class="t">${esc(w)}</span></span>`;
				});
			}
			h += "</div>";
			continue;
		}
		h += `<div class="pair"><span class="pc">${chordLineHtml(l.chords, show)}</span>${l.type === "pair" ? `<span class="pt">${esc(l.text)}</span>` : ""}</div>`;
	}
	flushTab();
	if (inChorus) h += "</div>";
	if (!lines.some((l) => l.type !== "empty")) h += `<p class="empty">Noch kein Text. Über den Stift oben kannst du Akkorde oder Tabs eintragen.</p>`;
	return h;
}
/** Anzeigetexte über dem Song: Tonart, Capo, Takt, Tempo. */
function songMetaLine(parsed, chordsUsed, capo, transposedKey, show) {
	const meta = [];
	const k0 = parsed.meta.key || chordsUsed[0];
	if (k0) meta.push("Tonart " + transposedKey(k0));
	if (capo && k0) meta.push(`Capo ${capo}, gegriffen wie ${show(k0)}`);
	if (parsed.meta.time) meta.push(parsed.meta.time + "-Takt");
	if (parsed.meta.tempo) meta.push(parsed.meta.tempo + " BPM");
	return meta.length ? `<div class="meta">${esc(meta.join(" · "))}</div>` : "";
}
// src/features/songbook/song-view.ts
/** Wurzelton der Tonart (Moll auf die parallele Dur-Tonleiter gelegt), aus {key} oder dem ersten Akkord. */
function songKeyRoot(parsed, chords) {
	const k = parsed.meta.key ? parseChord(parsed.meta.key) : null;
	if (k) return /m(?!aj)/.test(k.qual) ? k.root + 3 : k.root;
	const first = chords[0];
	const c = first ? parseChord(first) : null;
	return c ? /^m(?!aj)/.test(c.qual) ? c.root + 3 : c.root : 0;
}
function createSongView(deps) {
	const { audio, songs: songDb, files: fileDb, uid, persist, getSong, saveSong, chordDbReady, renderPdf, player, markOpened, removeSong } = deps;
	const db = () => {
		const d = deps.chordDb();
		if (!d) throw new Error("Akkorddatenbank nicht geladen");
		return d;
	};
	const lookup = (inst, tok) => lookupChord(db(), inst, tok);
	let songView = null;
	async function viewSong(id) {
		const s = await getSong(id ?? "");
		if (!s) {
			main.innerHTML = "<p class=\"empty\">Song nicht gefunden.</p>";
			return;
		}
		await chordDbReady;
		markOpened(s.id);
		const isChordPro = s.kind === "chordpro" || !s.kind;
		const parsed = isChordPro ? parseSong(s.text || "") : null;
		const st = {
			transpose: Number(s["transpose"]) || 0,
			capo: s["capo"] ?? parsed?.meta.capo ?? 0,
			fs: S.fontSize,
			scroll: 0,
			speed: Number(s["speed"]) || 3,
			inst: s["instrument"] || S.instrument,
			chords: true
		};
		const germanIn = parsed ? /(^|[\s\[(])H(m|7|maj|sus|dim|\]|\s|$)/m.test(s.text || "") : false;
		setTop(`<button class="btn icon ghost" id="bk" aria-label="Zurück">${I.back}</button>
    <h1>${esc(s.title)}<small>${esc(s.artist || "")}</small></h1>
    <button class="btn icon ghost" id="fav" aria-label="Favorit">${s["fav"] ? I.starOn : I.star}</button>
    ${isChordPro ? `<button class="btn icon ghost" id="ed" aria-label="Bearbeiten">${I.edit}</button>` : ""}
    <button class="btn icon ghost" id="mn" aria-label="Mehr">${I.dots}</button>`, true);
		$("#bk").onclick = () => history.length > 1 ? history.back() : nav("#/songs");
		const ed = $opt("#ed");
		if (ed) ed.onclick = () => nav("#/edit/" + encodeURIComponent(s.id));
		$("#fav").onclick = async () => {
			s["fav"] = !s["fav"];
			await persistPrefs();
			$("#fav").innerHTML = s["fav"] ? I.starOn : I.star;
		};
		$("#mn").onclick = () => songMenu(s);
		const persistPrefs = () => saveSong({
			...s,
			transpose: st.transpose,
			capo: st.capo,
			speed: st.speed,
			instrument: s["instrument"]
		});
		if (s.kind === "pdf" || s.kind === "image") {
			const f = await fileDb.get(String(s["fileId"] ?? ""));
			if (!f || !f.blob) main.innerHTML = "<p class=\"empty\">Die Datei fehlt. Vielleicht wurde eine Sicherung ohne Dateien eingespielt.</p>";
			else {
				const blob = f.blob;
				const url = URL.createObjectURL(blob);
				main.innerHTML = s.kind === "pdf" ? `<div class="row" style="margin:12px 0"><a class="btn sm" href="${url}" target="_blank" rel="noopener">PDF groß öffnen</a><span class="mut small">${esc(f.name ?? "")}</span></div><div class="pdfpages" id="pdfp"><p class="mut small">Lade Seiten …</p></div>` : `<img class="imgdoc" src="${url}" alt="${esc(s.title)}">`;
				let gone = false;
				onLeave(() => {
					gone = true;
					URL.revokeObjectURL(url);
				});
				if (s.kind === "pdf") renderPdf(blob, $("#pdfp"), () => gone).catch(() => {
					const box = $opt("#pdfp");
					if (!gone && box) box.innerHTML = `<iframe class="pdf" src="${url}#view=FitH" title="${esc(s.title)}"></iframe>`;
				});
			}
			await player.show(s);
			return;
		}
		if (!parsed) return;
		main.innerHTML = `<div class="tools" id="tools"></div><div class="song" id="song"></div>`;
		const songEl = $("#song");
		const chordsUsed = songChords(parsed);
		const keyRoot = songKeyRoot(parsed, chordsUsed);
		const optsFor = (semis) => ({
			flat: prefersFlat(keyRoot + semis),
			german: S.german,
			germanIn
		});
		const show = (tok) => transposeChord(tok.replace(/\*$/, ""), st.transpose - st.capo, optsFor(st.transpose - st.capo));
		const lookupTok = (tok) => transposeChord(tok.replace(/\*$/, ""), st.transpose - st.capo, {
			flat: false,
			german: false,
			germanIn
		});
		const drawTools = () => {
			$("#tools").innerHTML = `
      <div class="tg${st.transpose ? " on" : ""}"><button data-a="t-" aria-label="Tiefer">−</button><div class="v">Ton<b>${st.transpose > 0 ? "+" : ""}${st.transpose}</b></div><button data-a="t+" aria-label="Höher">+</button></div>
      <div class="tg${st.capo ? " on" : ""}"><button data-a="c-" aria-label="Capo tiefer">−</button><div class="v">Capo<b>${st.capo || "aus"}</b></div><button data-a="c+" aria-label="Capo höher">+</button></div>
      <div class="tg${st.scroll ? " on" : ""}"><button data-a="s" aria-label="Auto-Scroll">${st.scroll ? I.pause : I.play}</button><div class="v">Scroll<b>${st.speed}</b></div><button data-a="s-" aria-label="Langsamer">−</button><button data-a="s+" aria-label="Schneller">+</button></div>`;
		};
		const drawSong = () => {
			songEl.style.setProperty("--fs", st.fs + "px");
			songEl.classList.toggle("nochords", !st.chords);
			let h = songMetaLine(parsed, chordsUsed, st.capo, (k0) => transposeChord(k0, st.transpose, optsFor(st.transpose)), show);
			if (chordsUsed.length) h += "<div class=\"strip\">" + chordsUsed.map((c) => {
				const name = show(c);
				const hit = lookup(st.inst, lookupTok(c));
				const first = hit?.positions[0];
				return `<div class="ch${hit ? "" : " miss"}" data-c="${esc(c)}"><b>${esc(name)}</b>${first ? chordSvg(first, db()[st.inst].strings, {
					lefty: S.lefty,
					size: .62,
					showFingers: false
				}) : "<div class=\"small mut\" style=\"width:70px;padding:20px 0\">kein Griff</div>"}</div>`;
			}).join("") + "</div>";
			songEl.innerHTML = h + songLinesHtml(parsed.lines, show);
		};
		drawTools();
		drawSong();
		let raf = 0;
		let last = 0;
		let acc = 0;
		const step = (t) => {
			if (!st.scroll) return;
			if (last) {
				acc += (t - last) / 1e3 * (st.speed * st.speed * 1.6 + 6);
				const px = Math.floor(acc);
				if (px) {
					window.scrollBy(0, px);
					acc -= px;
				}
			}
			last = t;
			if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
				st.scroll = 0;
				drawTools();
				keepAwake(false);
				return;
			}
			raf = requestAnimationFrame(step);
		};
		const toggleScroll = (on) => {
			st.scroll = on;
			last = 0;
			cancelAnimationFrame(raf);
			if (on) raf = requestAnimationFrame(step);
			keepAwake(!!on);
			drawTools();
		};
		songEl.addEventListener("touchstart", () => {
			if (st.scroll) toggleScroll(0);
		}, { passive: true });
		const act = (a) => {
			if (a === "t-") st.transpose = st.transpose <= -11 ? 0 : st.transpose - 1;
			if (a === "t+") st.transpose = st.transpose >= 11 ? 0 : st.transpose + 1;
			if (a === "c-") st.capo = Math.max(0, st.capo - 1);
			if (a === "c+") st.capo = Math.min(11, st.capo + 1);
			if (a === "s") return toggleScroll(st.scroll ? 0 : 1);
			if (a === "s-") st.speed = Math.max(1, st.speed - 1);
			if (a === "s+") st.speed = Math.min(10, st.speed + 1);
			if (a === "f-") {
				st.fs = Math.max(11, st.fs - 1);
				save({ fontSize: st.fs });
			}
			if (a === "f+") {
				st.fs = Math.min(30, st.fs + 1);
				save({ fontSize: st.fs });
			}
			if (a === "ig" || a === "iu") {
				st.inst = a === "ig" ? "guitar" : "ukulele";
				s["instrument"] = st.inst;
			}
			if (a === "hc") st.chords = !st.chords;
			drawTools();
			drawSong();
			persistPrefs();
		};
		$("#tools").onclick = (e) => {
			const a = e.target.closest("[data-a]")?.dataset["a"];
			if (a) act(a);
		};
		songView = {
			id: s.id,
			st,
			act
		};
		markOpened(s.id);
		songEl.onclick = (e) => {
			const c = e.target.closest("[data-c]")?.dataset["c"];
			if (!c || !isChord(c.replace(/\*$/, ""))) return;
			chordSheet(lookupTok(c), show(c), st.inst);
		};
		onLeave(() => {
			cancelAnimationFrame(raf);
			keepAwake(false);
			songView = null;
		});
		await player.show(s);
	}
	function chordSheet(tok, label, inst) {
		const hit = lookup(inst, tok);
		let i = 0;
		sheet(`<div class="row"><h3 class="grow">${esc(label)}</h3><span class="mut small">${INST[inst] ?? inst}</span><button class="btn ghost sm" data-close>Schließen</button></div><div id="cs"></div>`, (el) => {
			const draw = () => {
				const p = hit?.positions[i];
				if (!hit || !p) {
					$("#cs", el).innerHTML = "<p class=\"empty\">Für diesen Akkord habe ich kein Griffbild.</p>";
					return;
				}
				audio.warm();
				const data = db()[inst];
				$("#cs", el).innerHTML = `<div style="padding:10px 0">${chordSvg(p, data.strings, {
					lefty: S.lefty,
					size: 1.5
				})}</div>
        <div class="row"><button class="btn" id="pv" ${i ? "" : "disabled"}>‹</button><div class="grow" style="text-align:center" class="mut">Griff ${i + 1} von ${hit.positions.length}</div><button class="btn" id="nx" ${i < hit.positions.length - 1 ? "" : "disabled"}>›</button></div>
        <button class="btn pri" id="pl" style="width:100%;margin-top:10px">${I.sound} Anhören</button>`;
				$("#pv", el).onclick = () => {
					i--;
					draw();
				};
				$("#nx", el).onclick = () => {
					i++;
					draw();
				};
				$("#pl", el).onclick = () => audio.strum(chordMidis(p, data.tuning));
			};
			draw();
		});
	}
	function songMenu(s) {
		const sv = songView;
		const open = sv && sv.id === s.id && (s.kind === "chordpro" || !s.kind) ? sv : null;
		sheet(`<div class="row"><h3 class="grow" style="color:var(--os-color-text-primary);font-size:20px">${esc(s.title)}</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    ${open ? `<div class="card" style="margin-top:10px"><ul class="list">
      <li class="set"><div class="l">Schriftgröße</div><div class="row" style="gap:6px"><button class="btn sm" data-sa="f-">A−</button><span class="num" id="m-fs" style="min-width:28px;text-align:center">${open.st.fs}</span><button class="btn sm" data-sa="f+">A+</button></div></li>
      <li class="set"><div class="l">Instrument</div><div class="seg" id="m-in"><button data-sa="ig" class="${open.st.inst === "guitar" ? "on" : ""}">Gitarre</button><button data-sa="iu" class="${open.st.inst === "ukulele" ? "on" : ""}">Ukulele</button></div></li>
      <li class="set"><div class="l">Akkorde anzeigen</div><button class="sw${open.st.chords ? " on" : ""}" id="m-hc" data-sa="hc" role="switch" aria-checked="${open.st.chords}" aria-label="Akkorde anzeigen"><i></i></button></li></ul></div>` : ""}
    <ul class="list" style="margin-top:8px">
      <li><a class="item" id="m-tr">Backing Track hinzufügen</a></li>
      ${s.builtin ? "" : "<li><a class=\"item\" id=\"m-sw\">Titel und Interpret tauschen</a></li>"}
      ${s.kind === "chordpro" ? "<li><a class=\"item\" id=\"m-ex\">Als ChordPro-Datei sichern</a></li><li><a class=\"item\" id=\"m-pr\">Drucken</a></li>" : ""}
      ${s.builtin && s.updatedAt ? "<li><a class=\"item\" id=\"m-rs\">Auf Original zurücksetzen</a></li>" : ""}
      <li><a class="item" id="m-del" style="color:var(--os-color-danger)">${s.builtin ? "Startsong ausblenden" : "Song löschen"}</a></li>
    </ul>`, (el, close) => {
			$$("[data-sa]", el).forEach((b) => b.onclick = () => {
				if (!open) return;
				open.act(b.dataset["sa"] ?? "");
				const v = open.st;
				$("#m-fs", el).textContent = String(v.fs);
				$$("#m-in button", el).forEach((x) => x.classList.toggle("on", x.dataset["sa"] === "ig" === (v.inst === "guitar")));
				const hc = $("#m-hc", el);
				hc.classList.toggle("on", v.chords);
				hc.setAttribute("aria-checked", String(v.chords));
			});
			$("#m-tr", el).onclick = async () => {
				const fl = await pick({
					accept: AUDIO_EXT.map((e) => "." + e).join(",") + ",audio/*",
					multiple: true
				});
				if (!fl.length) return;
				const ids = [];
				for (const f of fl) {
					const id = uid();
					await fileDb.put({
						id,
						name: f.name,
						type: f.type || "audio/mpeg",
						size: f.size,
						blob: await own(f, f.type || "audio/mpeg")
					});
					ids.push(id);
				}
				const cur = await getSong(s.id);
				if (!cur) return;
				cur["tracks"] = [...cur["tracks"] || [], ...ids];
				await saveSong(cur);
				close();
				persist();
				route();
			};
			const swap = $opt("#m-sw", el);
			if (swap) swap.onclick = async () => {
				const cur = await getSong(s.id);
				if (!cur) return;
				[cur.title, cur.artist] = [cur.artist || "", cur.title || ""];
				await saveSong(cur);
				close();
				persist();
				route();
			};
			const ex = $opt("#m-ex", el);
			if (ex) ex.onclick = () => {
				download(new Blob([s.text ?? ""], { type: "text/plain" }), (s.title || "song").replace(/[\\/:*?"<>|]/g, "_") + ".cho");
				close();
			};
			const pr = $opt("#m-pr", el);
			if (pr) pr.onclick = () => {
				close();
				setTimeout(() => window.print(), 100);
			};
			const rs = $opt("#m-rs", el);
			if (rs) rs.onclick = async () => {
				if (player.songId() === s.id) player.hide();
				const o = await songDb.get(s.id);
				for (const t of o?.["tracks"] || []) await fileDb.del(t);
				await songDb.del(s.id);
				close();
				route();
			};
			$("#m-del", el).onclick = async () => {
				await removeSong(s);
				close();
				nav("#/songs");
			};
		});
	}
	return { viewSong };
}
// src/features/settings/more-view.ts
var mb$1 = (b) => (b / 1048576).toFixed(1).replace(".", ",") + " MB";
var message = (e) => e instanceof Error ? e.message : String(e);
function createMoreView(d) {
	const MODELS = d.models;
	return async function viewMore() {
		setTop(`<h1>Mehr</h1>`);
		const nnHaveMore = {};
		for (const k of Object.keys(MODELS)) nnHaveMore[k] = await d.nn.has(k);
		const u = await d.usage();
		const all = await d.songs.all();
		const own = all.filter((s) => !s.deleted);
		const hidden = all.filter((s) => s.deleted).length;
		const fl = { length: await d.files.count() };
		const APP_VERSION = d.version;
		main.innerHTML = `
    <div class="h2">Darstellung</div>
    <div class="card"><ul class="list">
      <li class="set"><div class="l">Aussehen</div><div class="seg" id="th">${[
			["system", "System"],
			["light", "Hell"],
			["dark", "Dunkel"]
		].map(([k, l]) => `<button data-v="${k}" class="${S.theme === k ? "on" : ""}">${l}</button>`).join("")}</div></li>
      <li class="set"><div class="l">Akzentfarbe</div><div class="accents" id="acc">${ACCENTS.map(([k, c, l]) => `<button data-v="${k}" style="--sw:${c}" class="${(S.accent || "indigo") === k ? "on" : ""}" aria-label="${l}" title="${l}"></button>`).join("")}</div></li>
      <li class="set"><div class="l">Instrument</div><div class="seg" id="si">${[["guitar", "Gitarre"], ["ukulele", "Ukulele"]].map(([k, l]) => `<button data-v="${k}" class="${S.instrument === k ? "on" : ""}">${l}</button>`).join("")}</div></li>
      <li class="set"><div class="l">Akkordnamen<small>Deutsch: H und B, international: B und Bb</small></div><div class="seg" id="ge"><button data-v="1" class="${S.german ? "on" : ""}">H</button><button data-v="0" class="${S.german ? "" : "on"}">B</button></div></li>
      <li class="set"><div class="l">Linkshänder<small>Griffbilder spiegeln</small></div><div class="seg" id="lf"><button data-v="0" class="${S.lefty ? "" : "on"}">Aus</button><button data-v="1" class="${S.lefty ? "on" : ""}">An</button></div></li>
      <li class="set"><div class="l">Kammerton A</div><div class="row"><button class="btn sm" data-a4="-1">−</button><span class="num" id="a4">${S.a4} Hz</span><button class="btn sm" data-a4="1">+</button></div></li>
    </ul></div>

    <div class="h2">Takt-Erkennung mit neuronalem Netz</div>
    <div class="card"><ul class="list">${Object.entries(MODELS).map(([k, v]) => `<li class="set"><div class="l">Neuronales Netz: ${v.label}<small id="nns-${k}">Beat This! · ${mb$1(v.bytes)} · ${v.note}. ${nnHaveMore[k] ? "Geladen." : "Nicht geladen."}</small></div><button class="btn sm" data-nn="${k}">${nnHaveMore[k] ? "Löschen" : "Laden"}</button></li>`).join("")}
      <li class="set stk"><div class="l">Neuronales Netz automatisch nutzen<small>Nimmt das geladene neuronale Netz, wenn ein Track noch kein Grid hat. Sonst die klassische Erkennung.</small></div><div class="seg" id="nnauto"><button data-v="" class="${S.nnModel ? "" : "on"}">Aus</button>${Object.entries(MODELS).filter(([k]) => nnHaveMore[k]).map(([k, v]) => `<button data-v="${k}" class="${S.nnModel === k ? "on" : ""}">${v.label}</button>`).join("")}</div></li></ul>
      <p class="help" id="nnp" style="padding:0 16px 4px"></p>
      <p class="help" style="padding:0 16px 12px">Optionaler Download einer Modelldatei von huggingface.co (MIT-Lizenz, Foscarin, Schlüter, Widmer 2024). Die Erkennung läuft danach auf dem Gerät, es werden keine Daten von dir gesendet. Gespeichert wird die Datei im Speicher der App.</p></div>
    <div class="h2">Sammlung</div>
    <div class="card"><ul class="list">
      <li class="set"><div class="l">Eigene Songs<small>${own.length} ${own.length === 1 ? "Song" : "Songs"}, ${fl.length} ${fl.length === 1 ? "Datei" : "Dateien"}${u ? `, belegt ${mb$1(u.usage || 0)}` : ""}</small></div><button class="btn sm" id="imp">Importieren</button></li>
      ${hidden ? `<li class="set"><div class="l">Ausgeblendete Startsongs<small>${hidden} ausgeblendet</small></div><button class="btn sm" id="unh">Wieder zeigen</button></li>` : ""}
    </ul></div>

    <div class="h2">Sicherung</div>
    <div class="card"><ul class="list">
      <li class="set"><div class="l">Sichern ohne Dateien<small>Songs, Texte und Einstellungen. Klein.</small></div><button class="btn sm" id="ex1">Sichern</button></li>
      <li class="set"><div class="l">Sichern mit Dateien<small>Auch PDFs, Bilder und Backing Tracks. Kann groß werden.</small></div><button class="btn sm" id="ex2">Sichern</button></li>
      <li class="set"><div class="l">Sicherung einspielen</div><button class="btn sm" id="im">Einspielen</button></li>
    </ul></div>
    <p class="help" style="margin:8px 2px 0">Alles liegt nur auf diesem Gerät im Speicher der App. Wer die App vom Home-Bildschirm löscht oder das Handy wechselt, braucht eine Sicherung.</p>

    <div class="h2">Quellen und Lizenzen</div>
    <div class="card" style="padding:14px">
      <p class="help" style="margin:0 0 6px">Teil von OpenSuite. Keine Werbung, kein Abo, kein Konto, kein Server.</p>
      <p class="help" style="margin:0">Akkorddaten: <a href="https://github.com/tombatossals/chords-db" target="_blank" rel="noopener">chords-db</a> von David Rubert, MIT-Lizenz. Startsongs: gemeinfreie Lieder, Akkorde und Tabs für OpenFret geschrieben.</p>
    </div>
    <div class="h2">Zurücksetzen</div>
    <div class="card"><ul class="list"><li class="set"><div class="l">Alle eigenen Songs und Dateien löschen</div><button class="btn sm danger" id="wipe">Löschen</button></li></ul></div>
    <div class="h2">Lizenzen und Quellen</div>
    <div class="card"><ul class="list lic">
      <li><b>OpenFret</b><span>Code unter der PolyForm Noncommercial License 1.0.0, öffentlich auf <a href="https://github.com/calvinsteinbach/openfret" target="_blank" rel="noopener">GitHub</a>.</span></li>
      <li><b>Gitarrentöne</b><span>Aufnahmen einer Akustikgitarre der University of Iowa Electronic Music Studios (Musical Instrument Samples), frei nutzbar, bereitgestellt über tonejs-instruments.</span></li>
      <li><b>Akkordgriffe</b><span>chords-db von David Rubert, MIT-Lizenz.</span></li>
      <li><b>Neuronales Netz</b><span>Beat This! von Foscarin, Schlüter und Widmer (JKU Linz, 2024), MIT-Lizenz. ONNX-Export von OpenMIRLab, ausgeführt mit ONNX Runtime Web (MIT).</span></li>
      <li><b>PDF-Anzeige</b><span>pdf.js von Mozilla, Apache-Lizenz 2.0.</span></li>
      <li><b>Startsongs</b><span>Gemeinfreie Texte und Melodien, Akkorde und Tabs für OpenFret geschrieben.</span></li>
    </ul></div>
    <footer class="about"><svg class="alogo" viewBox="52 52 408 408" aria-hidden="true"><defs><clipPath id="ofHole"><circle cx="256" cy="256" r="125"/></clipPath></defs><circle class="dk" cx="256" cy="256" r="196" fill="none" stroke-width="10"/><circle class="dk" cx="256" cy="256" r="140" fill="none" stroke-width="30"/><rect class="gz" x="193.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="217.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="241.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="265.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="289.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="313.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/></svg><div><b>OpenFret</b><span>frets. not subscriptions</span><small><span id="appVer">Version ${APP_VERSION}</span> · von Calvin Steinbach</small></div></footer>`;
		const segSet = (sel, fn) => {
			$(sel).onclick = (e) => {
				const b = e.target.closest("[data-v]");
				if (!b) return;
				$$(sel + " button").forEach((x) => x.classList.toggle("on", x === b));
				fn(b.dataset["v"] ?? "");
			};
		};
		segSet("#th", (v) => {
			save({ theme: v });
			applyTheme();
		});
		segSet("#si", (v) => save({ instrument: v }));
		segSet("#acc", (v) => {
			save({ accent: v });
			applyTheme();
		});
		segSet("#ge", (v) => save({ german: v === "1" }));
		segSet("#lf", (v) => save({ lefty: v === "1" }));
		main.onclick = (e) => {
			const b = e.target.closest("[data-a4]");
			if (!b) return;
			save({ a4: Math.max(415, Math.min(466, S.a4 + +(b.dataset["a4"] ?? 0))) });
			$("#a4").textContent = S.a4 + " Hz";
		};
		$("#imp").onclick = () => d.importSheet();
		d.nn.persisted().then((pp) => {
			const e = document.querySelector("#nnp");
			if (e) e.innerHTML = pp ? "Speicher: <b>dauerhaft</b>, heruntergeladene neuronale Netze bleiben erhalten." : "Speicher: nicht garantiert. iOS kann Daten von Webseiten nach längerer Nichtbenutzung löschen. Füge OpenFret zum Home-Bildschirm hinzu, dann bleibt alles erhalten.";
		});
		$$("[data-nn]").forEach((btn) => btn.onclick = async () => {
			const id = btn.dataset["nn"] ?? "";
			const st = $("#nns-" + id);
			const info = MODELS[id];
			if (nnHaveMore[id]) {
				if (!confirm(`Beat This! ${info?.label ?? id} vom Gerät löschen?`)) return;
				await d.nn.erase(id);
				if (S["nnModel"] === id) save({ nnModel: "" });
				return route();
			}
			btn.disabled = true;
			try {
				await d.nn.download(id, (p) => {
					st.textContent = `Lade … ${Math.round(p * 100)} %`;
				});
				save({ nnModel: S["nnModel"] || id });
				toast("Neuronales Netz geladen");
				route();
			} catch (e) {
				btn.disabled = false;
				st.textContent = "Download fehlgeschlagen: " + message(e);
			}
		});
		const auto = document.querySelector("#nnauto");
		if (auto) auto.onclick = (e) => {
			const b = e.target.closest("[data-v]");
			if (!b) return;
			save({ nnModel: b.dataset["v"] ?? "" });
			$$("#nnauto button").forEach((x) => x.classList.toggle("on", x === b));
		};
		const unh = document.querySelector("#unh");
		if (unh) unh.onclick = async () => {
			for (const s of await d.songs.all()) if (s.deleted) await d.songs.del(s.id);
			route();
		};
		const stamp = () => (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
		$("#ex1").onclick = async () => {
			download(await d.exportBackup(false), `OpenFret-Sicherung-${stamp()}.json`);
			save({ lastBackup: Date.now() });
		};
		$("#ex2").onclick = async () => {
			toast("Sicherung wird erstellt …");
			download(await d.exportBackup(true), `OpenFret-Sicherung-mit-Dateien-${stamp()}.json`);
			save({ lastBackup: Date.now() });
		};
		$("#im").onclick = async () => {
			const [f] = await pick({ accept: ".json,application/json" });
			if (!f) return;
			try {
				const r = await d.importBackup(f);
				reloadSettings();
				applyTheme();
				toast(`${r.songs} Songs und ${r.files} Dateien eingespielt.`);
				route();
			} catch (e) {
				toast("Einspielen fehlgeschlagen: " + message(e), 4e3);
			}
		};
		$("#wipe").onclick = async () => {
			if (!confirm("Wirklich alle eigenen Songs, Dateien und Änderungen löschen? Das geht nicht rückgängig.")) return;
			await d.songs.clear();
			await d.files.clear();
			toast("Gelöscht.");
			route();
		};
	};
}
// src/app/player-system.ts
/**
* Backing-Track-Player mit Looper, Beat-Grid und Wellenform: setzt die Teile zusammen und hält den Lebenszyklus
* (aufbauen, ans System anbinden, abbauen). Die Teile selbst liegen in features/player (Ansichten und Bedienung),
* audio (Wiedergabe), music (Rechnung) und ui.
*/
var MAX_BUFFER_BYTES = 21e7;
var noop = () => void 0;
function createPlayerSystem(deps) {
	let active = null;
	let stopSystem = null;
	let playerKey = null;
	let playerSongId = null;
	let playerPause = null;
	let playerPending = null;
	function hidePlayer() {
		if (stopSystem) {
			stopSystem();
			stopSystem = null;
		}
		playerKey = playerSongId = playerPause = null;
		if (active) {
			active.dispose();
			active = null;
		}
		$$(".deck").forEach((d) => d.remove());
		document.body.classList.remove("deck-open");
		const el = $("#player");
		el.hidden = true;
		el.innerHTML = "";
		document.body.classList.remove("has-player");
	}
	const pausePlayer = () => {
		if (playerPause) playerPause();
	};
	async function showPlayer(s) {
		const trackIds = s["tracks"] || [];
		const key = s.id + ":" + trackIds.join(",");
		if (!trackIds.length || key === playerKey || key === playerPending) return;
		playerPending = key;
		const tracks = [];
		try {
			for (const id of trackIds) {
				const f = await deps.files.get(id);
				if (f) tracks.push(f);
			}
		} finally {
			if (playerPending === key) playerPending = null;
		}
		if (!tracks.length || key === playerKey) return;
		hidePlayer();
		playerKey = key;
		playerSongId = s.id;
		const el = $("#player");
		el.hidden = false;
		document.body.classList.add("has-player");
		const player = active = buildPlayer(s, tracks, el);
		stopSystem = connectSystem(player, s);
		playerPause = () => player.engine.pause();
		player.start();
	}
	/** Alle Teile erzeugen und miteinander verbinden. Jede Abhängigkeit wird ausdrücklich übergeben. */
	function buildPlayer(song, tracks, el) {
		const state = createState(song, tracks);
		const data = createTrackData({
			state,
			getSong: deps.getSong,
			saveSong: deps.saveSong,
			persist: deps.persist
		});
		const hooks = {
			notify: (m) => toast(m),
			playState: noop,
			sync: noop,
			rateChanged: noop,
			loopExited: noop,
			durationKnown: noop,
			audioStarted: () => void keepAwake(true)
		};
		const engine = createPlaybackEngine({
			audio: new Audio(),
			state,
			webAudio: deps.webAudio,
			hooks
		});
		const quantOn = () => deps.settings.get()["quant"] !== false;
		const grid = makeGrid({
			md: data.meta,
			cur: engine.cur,
			quantOn,
			isDownbeat
		});
		let compact;
		let deck;
		const changed = () => deck.render();
		const notify = (m) => toast(m);
		const loops = createLoopControls({
			state,
			engine,
			grid,
			data,
			notify: toast,
			changed
		});
		const gridActions = createGridActions({
			state,
			engine,
			grid,
			data,
			notify,
			changed
		});
		const detection = createBeatDetection({
			state,
			grid,
			data,
			changed,
			progress: () => deck.progress(),
			notify: toast,
			saveSetting: save,
			settings: deps.settings,
			detectBeats: deps.detectBeats,
			decodeTrack,
			nn: deps.nn
		});
		const actions = {
			loadTrack,
			openDeck: () => deck.open(),
			closed: () => compact.draw()
		};
		const trackRemoval = createTrackRemoval({
			state,
			files: deps.files,
			getSong: deps.getSong,
			saveSong: deps.saveSong,
			persist: deps.persist,
			loadTrack,
			tracksChanged: () => compact.draw()
		});
		compact = createCompactView({
			el,
			state,
			engine,
			actions
		});
		deck = createDeckView({
			state,
			engine,
			grid,
			data,
			loops,
			gridActions,
			detection,
			notify,
			actions,
			quantOn,
			settings: deps.settings,
			models: deps.models,
			formatBytes: deps.formatBytes,
			removeModel: deps.removeModel,
			trackRemoval
		});
		const live = (fn) => () => {
			if (!state.gone) fn();
		};
		Object.assign(hooks, {
			playState: live(() => {
				compact.syncPlay();
				deck.sync();
			}),
			sync: live(() => deck.sync()),
			rateChanged: live(() => compact.syncRate()),
			loopExited: live(() => deck.render()),
			durationKnown: live(() => compact.syncDuration())
		});
		/** Die gewählte Spur laden: Quelle einhängen, Loop zurücksetzen, dekodieren, Wellenform und Takt erkennen. */
		function loadTrack() {
			const track = currentTrack(state);
			if (!track.blob) return;
			engine.load(track.blob);
			state.A = state.B = null;
			state.loopOn = false;
			state.peaks = null;
			state.rounds = 0;
			compact.draw();
			const my = state.idx;
			decodeTrack(track.blob).then(async (decoded) => {
				if (state.gone || my !== state.idx) return;
				state.peaks = decoded.peaks;
				resetOverview();
				deck.paint();
				if (decoded.buf && decoded.buf.length * decoded.buf.numberOfChannels * 4 <= MAX_BUFFER_BYTES) engine.setBuffer(decoded.buf);
				await detection.autoDetect(decoded, my);
			}).catch(() => {
				state.beatMsg = "Takt nicht erkannt";
				deck.render();
			});
		}
		let frame = 0;
		const tick = () => {
			if (state.gone) return;
			const t = engine.update();
			compact.update(t);
			deck.update(t);
			frame = requestAnimationFrame(tick);
		};
		return {
			engine,
			start() {
				loadTrack();
				frame = requestAnimationFrame(tick);
			},
			dispose() {
				cancelAnimationFrame(frame);
				engine.dispose();
			}
		};
	}
	/** An das System anbinden: Hintergrund und Sperrbildschirm. Gibt die Funktion zurück, die alles wieder abmeldet. */
	function connectSystem({ engine }, song) {
		const onVisibility = () => {
			if (document.hidden) engine.toBackground();
		};
		document.addEventListener("visibilitychange", onVisibility);
		const ms = "mediaSession" in navigator ? navigator.mediaSession : null;
		const actions = [
			"play",
			"pause",
			"seekbackward",
			"seekforward"
		];
		if (ms) try {
			ms.metadata = new MediaMetadata({
				title: song.title || "OpenFret",
				artist: song.artist || "OpenFret"
			});
			ms.setActionHandler("play", () => engine.play());
			ms.setActionHandler("pause", () => engine.pause());
			ms.setActionHandler("seekbackward", () => engine.seek(engine.cur() - 10));
			ms.setActionHandler("seekforward", () => engine.seek(engine.cur() + 10));
		} catch {}
		return () => {
			document.removeEventListener("visibilitychange", onVisibility);
			if (ms) try {
				actions.forEach((k) => ms.setActionHandler(k, null));
				ms.metadata = null;
			} catch {}
		};
	}
	return {
		showPlayer,
		hidePlayer,
		pausePlayer,
		songId: () => playerSongId,
		key: () => playerKey
	};
}
// src/app/main.ts
/**
* OpenFret: Songbuch, Tabs, Akkorde, Stimmgerät und Metronom. Alles bleibt auf dem Gerät.
* Hier steht die einzige Stelle, an der die Teile zusammengesteckt werden (Wurzel der Anwendung): Speicher, Klang,
* KI, Bibliothek, Player, Ansichten und der Router.
*/
preloadPedal();
function startApp(options) {
	const { root, version } = options;
	useSettings(storage.settings);
	const audio = createBrowserAudio({ samplesUrl: root + "samples/guitar/" });
	const ai = createBrowserAi({
		baseUrl: root,
		beatsWorkerUrl: options.beatsWorkerUrl,
		beatThisWorkerUrl: options.beatThisWorkerUrl
	});
	const lib = createLibrary({
		songs: storage.songs,
		builtin: PD_SONGS,
		loadChords: () => fetch(root + "chords.json").then((r) => r.json())
	});
	const importer = createImporter({
		songs: storage.songs,
		files: storage.files,
		uid: storage.uid,
		persist: storage.persist
	});
	const nnModels = ai.models;
	const player = createPlayerSystem({
		webAudio: {
			ac: audio.ac,
			audioMode: audio.audioMode
		},
		files: storage.files,
		settings: storage.settings,
		getSong: lib.getSong,
		saveSong: lib.saveSong,
		persist: storage.persist,
		detectBeats: (mono, sr) => ai.detectClassic(mono, sr),
		nn: {
			detect: (blob, id, onProgress) => ai.beatThis.detect(blob, id, onProgress),
			download: (id, onProgress, signal) => nnModels.download(id, onProgress, signal),
			has: (id) => nnModels.has(id)
		},
		models: BEAT_THIS_MODELS,
		formatBytes: (b) => (b / 1048576).toFixed(b > 2e7 ? 0 : 1).replace(".", ",") + " MB",
		removeModel: (id) => nnModels.remove(id)
	});
	const chordDb = () => lib.chordDb();
	const songs = createSongsView({
		songs: storage.songs,
		files: storage.files,
		persist: storage.persist,
		library: lib.library,
		saveSong: lib.saveSong,
		importFiles: importer.importFiles,
		player: {
			hide: player.hidePlayer,
			songId: player.songId
		},
		storage: localStorage
	});
	const views = {
		songs: songs.viewSongs,
		song: createSongView({
			audio,
			songs: storage.songs,
			files: storage.files,
			uid: storage.uid,
			persist: storage.persist,
			getSong: lib.getSong,
			saveSong: lib.saveSong,
			chordDb,
			chordDbReady: lib.chordDbReady,
			renderPdf,
			player: {
				show: player.showPlayer,
				hide: player.hidePlayer,
				songId: player.songId
			},
			markOpened: songs.markOpened,
			removeSong: songs.removeSong
		}).viewSong,
		edit: createEditView({
			uid: storage.uid,
			persist: storage.persist,
			getSong: lib.getSong,
			saveSong: lib.saveSong
		}),
		chords: createChordsView({
			audio,
			chordDb,
			chordDbReady: lib.chordDbReady
		}),
		tuner: createTunerView({ audio }),
		metronome: createMetronomeView({
			createEngine: () => audio.createMetronome(),
			audioClock: {
				unlock: () => void audio.ac(),
				now: () => audio.ac().currentTime
			}
		}),
		more: createMoreView({
			version,
			models: BEAT_THIS_MODELS,
			nn: {
				has: (id) => nnModels.has(id),
				erase: (id) => nnModels.remove(id),
				download: (id, onProgress) => nnModels.download(id, onProgress),
				persisted: () => nnModels.persisted()
			},
			songs: storage.songs,
			files: storage.files,
			usage: storage.usage,
			exportBackup: storage.exportBackup,
			importBackup: storage.importBackup,
			importSheet: songs.importSheet
		})
	};
	const TAB_OF = {
		song: "songs",
		edit: "songs"
	};
	async function route() {
		leave();
		const [name = "", ...args] = (location.hash.replace(/^#\/?/, "") || "songs").split("/").map(decodeURIComponent);
		const known = Object.hasOwn(views, name);
		const fn = known ? views[name] : views["songs"];
		const tab = TAB_OF[name] || (known ? name : "songs");
		$$("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset["t"] === tab));
		setTab(tab);
		if (name === "tuner") player.pausePlayer();
		main.onclick = null;
		$$(".sheet-bg").forEach((x) => x.remove());
		main.innerHTML = "";
		window.scrollTo(0, 0);
		try {
			await fn(...args);
		} catch (e) {
			console.error(e);
			main.innerHTML = `<div class="card" style="margin-top:18px;padding:16px"><b>Hier ist etwas schiefgegangen</b><p class="help" style="margin:8px 0 12px">${esc(String(e?.message || e))}</p><button class="btn pri" id="rl2">Neu laden</button></div>`;
			$("#rl2").onclick = () => location.reload();
		}
	}
	addEventListener("scroll", () => document.querySelector("header.top")?.classList.toggle("scrolled", scrollY > 14), { passive: true });
	applyTheme();
	renderTabs();
	setRoute(route);
	window.addEventListener("hashchange", () => void route());
	const hideSplash = () => {
		const sp = document.getElementById("splash");
		if (!sp || sp.dataset["out"]) return;
		sp.dataset["out"] = "1";
		const wait = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : Math.max(0, 3200 - performance.now());
		setTimeout(() => {
			sp.classList.add("out");
			setTimeout(() => sp.remove(), 520);
		}, wait);
	};
	setTimeout(hideSplash, 6e3);
	route().finally(hideSplash);
	setTimeout(() => audio.warm(), 400);
	window.addEventListener("of-audio-blocked", () => toast("Der Ton ist gerade gesperrt. Bitte noch einmal tippen, oder Klingelschalter und Lautstärke prüfen.", 4e3));
	window.addEventListener("of-update", () => toast("Neue Version bereit", 12e3, {
		label: "Neu laden",
		fn: () => location.reload()
	}));
}
export { $, $$, $opt, ACCENTS, ACCENT_NAMES, AUDIO_EXT, BEAT_THIS_BASE, BEAT_THIS_MODELS, BPM_MAX, BPM_MIN, ChromaticTuner, DEFAULTS, I, IMG_EXT, INST, MAX_BEATS, MIN_LOOP, Metronome, PD_SONGS, PolyphonicTuner, S, SIGNATURES, SOUNDS, TABS, TEMPO_MARKS, TEXT_EXT, TUNINGS, accentKey, accentsOf, analyseBeats, analyzePitch, analyzeSpectrum, applyTheme, autoLoopRange, beatUnit, bpmLabel, canLoop, centsFrom, chordLineHtml, chordMidis, chordSvg, clamp, clampBpm, computeLoopOut, createAudioContextProvider, createBeatDetection, createBeatDetector, createBeatThisEngine, createBrowserAi, createBrowserAudio, createChordsView, createCompactView, createController, createDeckView, createEditView, createGridActions, createHoldRepeat, createId, createIdbBinaryStore, createImporter, createLibrary, createLoopControls, createMetronomeView, createMicPool, createModelManager, createMoreView, createPitchAnalyzer, createPlaybackEngine, createPlayerSystem, createSampler, createSettings, createSongView, createSongsView, createState, createTrackData, createTrackRemoval, createTunerView, currentTrack, decodeTrack, defaultAccents, download, dragMarker, engineConfig, enginePosition, esc, fft, filterSongs, fmtTime, freqToMidi, ft, groupKey, groupsOf, guessInstrument, hue, isBeatThisModel, isChord, isChordLine, isDownbeat, isIOS, isInTune, isTabLine, keepAwake, leave, lookupChord, loopInfo, main, makeGrid, markEdited, markRecent, mb, meterInfo, metronomeHtml, midiName, midiToFreq, mpm, nameToMidi, nav, noteName, onLeave, own, paintOverview, paintZoom, pal, parseChord, parseRoot, parseSong, pick, pickGoal, pickMarker, placeLens, prefersFlat, preloadPedal, pulseHtml, pulseLabel, pulsesHtml, pushHistory, readRecent, recentSongs, reduce, registerTap, reloadSettings, renderPdf, renderTabs, resetOverview, resizedLoopEnd, route, save, setLoopIn, setRoute, setTab, setTop, settings, sheet, signatureSheetHtml, smoothMidi, smoothStrings, songChords, songKeyRoot, songLinesHtml, songMetaLine, sortSongs, startApp, stepperHtml, storage, suffixLabel, summarizePcm, tabsHtml, tapTempo, tempoLines, tempoMarking, titleFromName, toast, trainingRate, transposeChord, tuningMidis, unzip, useSettings };
