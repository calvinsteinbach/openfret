// Gezupfte Gitarrensaite per physikalischem Modell (erweitertes Karplus-Strong), einmal je Ton berechnet.
// Gegenüber dem einfachen Verfahren:
//  - Anzupfen als Dreieck an der Zupfstelle (statt Rauschen): klingt nach Saite, nicht nach Rauschen
//  - genaue Stimmung: Bruchteil-Verzögerung (Allpass) und Ausgleich der Phasenverzögerung des Dämpfungsfilters
//  - frequenzabhängige Dämpfung: Höhen klingen schneller ab, wie bei echten Saiten
//  - zwei Schwingungsebenen mit minimaler Verstimmung: das typische leichte Schweben im Ausklang
//  - Korpus: Resonanzen eines Akustikgitarren-Körpers (Luft- und Deckenresonanz), Stahl oder Nylon
//  - Anschlaggeräusch des Plektrums bzw. des Fingers
'use strict';
const TAU = Math.PI * 2;

// RBJ-Biquads (Direktform), auf ein Signal angewendet
function biquad(x, type, f0, sr, q, gainDb = 0) {
  const w = TAU * f0 / sr, cs = Math.cos(w), sn = Math.sin(w), A = Math.pow(10, gainDb / 40), al = sn / (2 * q);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'peak') { b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; }
  else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = (1 + cs) / 2; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === 'hshelf') { const sq = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) + (A - 1) * cs + sq); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - sq); a0 = (A + 1) - (A - 1) * cs + sq; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - sq; }
  else { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = (1 - cs) / 2; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; } // lp
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; x[i] = v; }
  return x;
}

// Eine schwingende Saite. f in Hz, dur in Sekunden. Rückgabe Float32Array.
function stringSound(sr, f, dur, o, rnd) {
  const n = Math.floor(sr * dur), out = new Float32Array(n), L = sr / f;
  // Dämpfungsfilter y = (1-b) x + b y1; Phasenverzögerung und Betrag bei f
  const b = o.b, w = TAU * f / sr, tau = Math.atan2(b * Math.sin(w), 1 - b * Math.cos(w)) / w, mag = (1 - b) / Math.sqrt(1 - 2 * b * Math.cos(w) + b * b);
  const Ld = L - tau, N = Math.max(2, Math.floor(Ld + 0.5) - 1), D = Ld - N, eta = (1 - D) / (1 + D); // Thiran-Allpass
  const g = Math.pow(10, -3 / (o.t60 * f)) / mag; // Verlust je Umlauf aus der Nachklingzeit
  const ring = new Float32Array(N);
  // Anregung: Dreieck an der Zupfstelle, dann weichgezeichnet (Plektrum/Finger)
  const pp = Math.max(2, Math.min(N - 2, Math.round(o.pos * N)));
  for (let i = 0; i < N; i++) ring[i] = i < pp ? i / pp : (N - i) / (N - pp);
  let m = 0; for (let i = 0; i < N; i++) m += ring[i]; m /= N; for (let i = 0; i < N; i++) ring[i] -= m; // Mittelwert raus
  const soft = o.soft; let s = 0; for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) { s = soft * s + (1 - soft) * ring[i]; ring[i] = s; } // Tiefpass über die Anregung
  for (let i = 0; i < N; i++) ring[i] += (rnd() * 2 - 1) * o.noise; // etwas Rauigkeit der Saite
  let p = 0, lp = 0, ax = 0, ay = 0;
  for (let i = 0; i < n; i++) {
    const v = ring[p]; out[i] = v;
    const a = eta * v + ax - eta * ay; ax = v; ay = a; // Bruchteil-Verzögerung
    lp = (1 - b) * a + b * lp;                          // Dämpfung
    ring[p] = lp * g; p = (p + 1) % N;
  }
  return out;
}

const TIMBRES = {
  // Stahlsaiten, Dreadnought: Luftresonanz um 100 Hz, Deckenresonanz um 200 Hz
  steel: { b: f => 0.10 + f / 22000, t60: f => Math.max(1.4, 4.2 - f / 450), pos: 0.17, soft: 0.35, noise: 0.012, pol2: 0.45, detune: 0.7,
    body: [['hp', 60, .7], ['peak', 98, 3, 6], ['peak', 200, 4, 6], ['peak', 390, 3, 3.5], ['peak', 740, 2, -2.5], ['peak', 1150, 2.5, 2.5], ['peak', 2600, 1.5, 2], ['hshelf', 5500, .7, -4]] },
  // Nylonsaiten (Ukulele, klassische Gitarre): weicher, wärmer, kürzer
  nylon: { b: f => 0.28 + f / 7000, t60: f => Math.max(0.9, 2.6 - f / 600), pos: 0.2, soft: 0.6, noise: 0.01, pol2: 0.35, detune: 0.9,
    body: [['hp', 70, .7], ['peak', 125, 3, 5], ['peak', 235, 4, 5], ['peak', 480, 3, 3], ['peak', 900, 2.5, 1.5], ['peak', 1800, 2, 1.5], ['hshelf', 4200, .7, -5]] },
};

// Mono-Signal einer gezupften Note. vel 0..1 (Stärke), seed für kleine Unterschiede je Anschlag.
export function renderPluck(sr, midi, kind = 'steel', vel = 0.8, seed = 1) {
  const T = TIMBRES[kind] || TIMBRES.steel, f = 440 * Math.pow(2, (midi - 69) / 12);
  let st = (seed * 2654435761) >>> 0; const rnd = () => { st = (st * 1664525 + 1013904223) >>> 0; return st / 4294967296; };
  const t60 = T.t60(f), dur = Math.min(4.6, Math.max(1.4, t60 * 0.95));
  const soft = Math.min(.9, T.soft + (1 - vel) * 0.25); // leise = weicher
  const a = stringSound(sr, f, dur, { b: T.b(f), t60, pos: T.pos, soft, noise: T.noise, }, rnd);
  const f2 = f * Math.pow(2, T.detune / 1200), c = stringSound(sr, f2, dur, { b: T.b(f) + 0.02, t60: t60 * 0.7, pos: T.pos * 1.3, soft: soft + .05, noise: T.noise }, rnd);
  const out = new Float32Array(a.length);
  for (let i = 0; i < out.length; i++) out[i] = a[i] + T.pol2 * c[i];
  // Anschlaggeräusch: kurzer, gefilterter Rauschstoß
  const nb = Math.floor(sr * 0.012), nz = new Float32Array(nb); for (let i = 0; i < nb; i++) nz[i] = (rnd() * 2 - 1) * Math.exp(-i / (sr * 0.0035));
  biquad(nz, 'lp', 6500, sr, .7); for (let i = 0; i < nb; i++) out[i] += nz[i] * 0.07 * (0.4 + vel);
  // Korpus
  for (const [type, f0, q, gdb] of T.body) biquad(out, type, f0, sr, q, gdb || 0);
  // Normieren und ausblenden
  let mx = 0; for (let i = 0; i < out.length; i++) if (Math.abs(out[i]) > mx) mx = Math.abs(out[i]);
  const sc = (0.5 + 0.5 * vel) / (mx || 1), fade = Math.floor(sr * 0.12);
  for (let i = 0; i < out.length; i++) { const e = out.length - i; out[i] *= sc * (e < fade ? e / fade : 1); }
  return out;
}
