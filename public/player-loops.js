// Backing-Track-Player: Loop-Bedienung wie am DJ-Pult (IN, OUT, Reloop, Auto-Loop, Halbieren und Verdoppeln)
import { clamp, toast } from './ui.js';

export function setupLoops(P) {
  // Loop-Bedienung wie am DJ-Pult
  P.loopIn = () => { P.A = P.qnt(P.cur()); if (P.B != null && P.B <= P.A + .1) { P.B = null; P.loopOn = false; } P.engLoop(); P.renderDeck(); };
  P.loopOut = () => {
    if (P.A == null) return toast('Erst IN setzen'); if (P.cur() <= P.A + .1) return toast('OUT muss nach IN liegen');
    P.B = P.qnt(P.cur()); if (P.B <= P.A + .1 && P.hasGrid()) P.B = P.beatsFrom(P.A, 1); P.loopOn = true; P.rounds = 0;
    if (P.eng) P.engStart(P.A); else { P.idlePos = P.A; P.audio.currentTime = P.A; if (!P.playing()) P.play(); }
    P.renderDeck();
  };
  P.reloop = () => {
    if (!P.canLoop()) return toast('Erst IN und OUT setzen'); P.loopOn = !P.loopOn; P.rounds = 0;
    if (P.eng) P.engLoop(); else if (P.loopOn && (P.cur() < P.A || P.cur() >= P.B)) { P.idlePos = P.A; P.audio.currentTime = P.A; }
    P.renderDeck();
  };
  P.autoLoop = n => {
    // am Grid: Start auf dem nächsten Beat, Ende n Beats später (folgt dem Grid, auch bei Tempowechseln)
    const g = P.hasGrid(), st = g ? P.snap(P.cur()) : P.cur(), en = g ? P.beatsFrom(st, n) : st + n;
    P.A = clamp(st, 0, Math.max(0, P.dur() - .2)); P.B = Math.min(P.dur(), en); P.loopOn = true; P.rounds = 0;
    if (P.eng) P.engLoop(); else { if (P.cur() < P.A || P.cur() >= P.B) { P.idlePos = P.A; P.audio.currentTime = P.A; } if (!P.playing()) P.play(); }
    P.renderDeck();
  };
  P.resize = f => {
    if (!P.canLoop()) return; let nb = P.hasGrid() ? P.beatsFrom(P.A, P.beatsBetween(P.A, P.B) * f) : P.A + (P.B - P.A) * f;
    P.B = clamp(nb, P.A + .1, P.dur()); if (P.eng) P.engLoop(); else if (P.cur() >= P.B) { P.idlePos = P.A; P.audio.currentTime = P.A; } P.renderDeck();
  };
}
