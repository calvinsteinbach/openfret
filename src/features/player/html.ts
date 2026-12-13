/**
 * HTML des Players als reine Funktionen: Ein View-Model rein, eine Zeichenkette raus. Kein DOM, kein Zustand, daher testbar.
 * Das View-Model baut die jeweilige Ansicht (compact-view, deck-view) aus Zustand und Wiedergabe.
 */
import { esc, fmtTime } from "../../core/format";
import { I } from "../../ui/icons";

export const RATES: readonly number[] = [
  0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1, 1.1, 1.25,
];
const PADS: readonly number[] = [1, 2, 4, 8, 16];
const GAPS: readonly number[] = [0, 1, 2, 3, 5];
const baseName = (name: string): string => name.replace(/\.[^.]+$/, "");

export interface CompactModel {
  title: string;
  tracks: readonly { name: string }[];
  idx: number;
  playing: boolean;
  loopOn: boolean;
  rate: number;
  cur: number;
  dur: number;
}

/** Kompakte Leiste unten (Abspielen, Titel oder Spurwahl, Looper, Tempo, Position). */
export function compactHtml(vm: CompactModel): string {
  const nm = `<div class="nm2">${
    vm.tracks.length > 1
      ? `<select class="inp" id="tsel">${vm.tracks.map((t: { name: string }, i: number) => `<option value="${i}"${i === vm.idx ? " selected" : ""}>${esc(baseName(t.name))}</option>`).join("")}</select>`
      : `<b>${esc(vm.title || baseName(vm.tracks[0]?.name ?? ""))}</b>`
  }<span class="num"><span id="cur">${fmtTime(vm.cur)}</span> / <span id="dur">${fmtTime(vm.dur)}</span></span></div>`;
  const rates = [...new Set([...RATES, vm.rate])].sort((x, y) => x - y);
  return `<div class="in">
      <div class="row" style="gap:8px;flex-wrap:nowrap">
        <button class="btn icon pri" id="pp" aria-label="Abspielen">${vm.playing ? I.pause : I.play}</button>${nm}
        <button class="btn sm${vm.loopOn ? " on" : ""}" id="lo" title="Looper öffnen" aria-label="Looper öffnen">${I.loop}</button>
        <select class="inp" id="rt" style="min-height:34px;width:72px;padding:4px" aria-label="Tempo">${rates.map((r) => `<option value="${r}"${r === vm.rate ? " selected" : ""}>${Math.round(r * 100)} %</option>`).join("")}</select>
      </div>
      <input type="range" id="sk" min="0" max="${vm.dur}" step="0.1" value="${vm.cur}" class="pk" aria-label="Position">
    </div>`;
}

export interface GridSheetModel {
  hasGrid: boolean;
  dynamic: boolean;
  beatCount: number;
  bpm: number;
  drag: boolean;
  quant: boolean;
  /** Schläge pro Takt; die Auswahl erscheint nur, wenn der Wert angegeben ist */
  bpb?: number;
  models: {
    key: string;
    label: string;
    size: string;
    have: boolean;
    selected: boolean;
  }[];
  busy: boolean;
  percent: number;
  have: boolean;
  status: string;
  note: string;
}

/** Blatt "Grid" im Deck (Tempo, Verschieben, Erkennung, neuronales Netz). */
export function gridSheetHtml(vm: GridSheetModel): string {
  return `<div class="dk-sheet">
      <div class="sh-h"><b>Grid</b><span class="mut">${vm.hasGrid ? (vm.dynamic ? "dynamisch, " + vm.beatCount + " Beats" : "fest") : "noch keins"}</span><button class="dk-b s" id="gx" aria-label="Schließen">${I.x}</button></div>
      <div class="sh-r s5"><button class="dk-b" data-bpm="-1">−1</button><button class="dk-b" data-bpm="-0.1">−0,1</button><span class="sh-v num">${vm.hasGrid ? vm.bpm.toFixed(2) : "·"}<small>BPM</small></span><button class="dk-b" data-bpm="0.1">+0,1</button><button class="dk-b" data-bpm="1">+1</button></div>
      <div class="sh-r s5"><button class="dk-b" id="gh">÷2</button><button class="dk-b" id="gd">×2</button><button class="dk-b" id="tap2">TAP</button><button class="dk-b" id="gb" title="Nächste Grid-Linie auf die aktuelle Stelle ziehen">Beat hier</button><button class="dk-b" id="g1" title="Nächsten Beat zur Eins machen">Eins hier</button></div>
      <div class="sh-r s5"><button class="dk-b" data-sh="-50">−50 ms</button><button class="dk-b" data-sh="-10">−10</button><button class="dk-b ${vm.drag ? "lit" : ""}" id="gdrag" title="In der Wellenform ziehen verschiebt das Grid">Ziehen</button><button class="dk-b" data-sh="10">+10</button><button class="dk-b" data-sh="50">+50 ms</button></div>
      <div class="sh-r s3"><button class="dk-b" id="gcl">Klassisch erkennen</button><button class="dk-b" id="gdel">Grid löschen</button><button class="dk-b ${vm.quant ? "lit" : ""}" id="gq" title="IN, OUT, Auto-Loop und Marken rasten am Grid ein">Einrasten</button></div>
      ${vm.bpb === undefined ? "" : `<div class="sh-t">Takt <small>Schläge pro Takt (Viertel)</small></div><div class="sh-seg" id="bpbs" role="radiogroup" aria-label="Schläge pro Takt">${[2, 3, 4, 5, 6, 7].map((n) => `<button role="radio" aria-checked="${n === vm.bpb}" data-bpb="${n}" class="${n === vm.bpb ? "on" : ""}"><b>${n}/4</b></button>`).join("")}</div>`}<div class="sh-t">Neuronales Netz „Beat This!“ <small>optional, genauer, auch bei Tempowechseln</small></div>
      <div class="sh-seg" id="nnm" role="radiogroup" aria-label="Neuronales Netz wählen">${vm.models.map((m) => `<button role="radio" aria-checked="${m.selected}" data-nm="${m.key}" class="${m.selected ? "on" : ""}" ${vm.busy ? "disabled" : ""}><b>${m.label}</b><span>${m.size} · ${m.have ? "geladen" : "nicht geladen"}</span></button>`).join("")}</div>
      <div class="sh-r s2">
        ${vm.busy ? '<button class="dk-b" id="nnc">Abbrechen</button><span></span>' : vm.have ? '<button class="dk-b lit" id="nnr">Mit neuronalem Netz erkennen</button><button class="dk-b" id="nnd">Löschen</button>' : '<button class="dk-b lit" id="nnl">Neuronales Netz laden</button><span></span>'}</div>
      <div class="sh-bar"><i id="nnp" style="width:${vm.percent}%"></i></div>
      <small class="sh-n" id="nnt">${esc(vm.status)}</small>
      <small class="sh-n mut">${vm.note}. Der Download kommt einmalig von huggingface.co (nur die Modelldatei, es werden keine Daten von dir gesendet).</small>
    </div>`;
}

const HINT: string =
  '<div class="dk-hint"><b>So funktioniert das Deck</b><ul><li><b>IN</b> und <b>OUT</b> setzen die Schleife, <b>Auto-Loop</b> startet sie am Beat-Grid</li><li>Wellenform ziehen spult, die orangen Marken ziehen verschiebt den Loop</li><li><b>Cues</b>: tippen setzt oder springt, halten löscht</li><li><b>Grid ▸</b> stellt Tempo, Versatz und das neuronale Netz zur Takt-Erkennung ein</li></ul><button class="dk-b" id="hx">Verstanden</button></div>';

export interface DeckModel {
  tracks: readonly { name: string }[];
  idx: number;
  showHint: boolean;
  curText: string;
  remText: string;
  loopInfo: string;
  loopOn: boolean;
  hasIn: boolean;
  hasOut: boolean;
  canLoop: boolean;
  playing: boolean;
  unit: string;
  cues: { set: boolean; text: string; color: string }[];
  rate: number;
  train: boolean;
  gap: number;
  bpmText: string;
  bpmLabel: string;
  gridOpen: boolean;
  gridSheet: string;
  loops: { id: string; name: string; aText: string }[];
  /** Spurtrennung anbieten (Knopf "Stems") */
  stemsAvailable?: boolean;
  /** Mixer anbieten (die Spur gehört zu einer Trennung) */
  mixerAvailable?: boolean;
  mixerOpen?: boolean;
  mixerSheet?: string;
  /** Knopf zum Löschen der gewählten Spur (nur bei mehr als einer Spur) */
  canRemoveTrack?: boolean;
  stemsOpen?: boolean;
  stemsSheet?: string;
}

/** Das Deck (Wellenform, Transport, Loop-Pult, Cues, Tempo, Grid, gespeicherte Loops). */
export function deckHtml(vm: DeckModel): string {
  return `<div class="dk">
      <div class="dk-h"><div class="dk-t">${vm.tracks.length > 1 ? `<select class="inp" id="dsel">${vm.tracks.map((t: { name: string }, i: number) => `<option value="${i}"${i === vm.idx ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select>` : esc(vm.tracks[0]?.name ?? "")}</div>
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
      <div class="dk-r c4"><i>Cues<small>halten: weg</small></i>${vm.cues.map((c: { set: boolean; text: string; color: string }, i: number) => `<button class="dk-b cue" data-cue="${i}" style="--c:${c.color}"${c.set ? ' data-set="1"' : ""}>${i + 1}${c.set ? `<small>${c.text}</small>` : ""}</button>`).join("")}</div>
      <div class="dk-r tp"><i>Tempo</i><input type="range" id="rg" min="0.5" max="1.25" step="0.01" value="${vm.rate}"><button class="dk-b" id="r1">${(vm.rate * 100).toFixed(0)} %</button>
        <button class="dk-b ${vm.train ? "lit" : ""}" id="tr" title="Alle zwei Runden 5 % schneller">Training</button>
        <select class="inp" id="gp" aria-label="Pause zwischen den Runden">${GAPS.map((g) => `<option value="${g}"${g === vm.gap ? " selected" : ""}>${g ? "Pause " + g + " s" : "Pause aus"}</option>`).join("")}</select></div>
      <div class="dk-r rs"><i>${vm.bpmText}<small>${vm.bpmLabel}</small></i>
        <button class="dk-b" id="tap">TAP</button><button class="dk-b" id="grid" title="Taktanfang an die aktuelle Stelle setzen">Eins hier</button><button class="dk-b ${vm.gridOpen ? "lit" : ""}" id="gedit">Grid ▸</button>${vm.stemsAvailable ? `<button class="dk-b ${vm.stemsOpen ? "lit" : ""}" id="stedit" title="Schlagzeug, Bass, Gesang und Rest in eigene Spuren trennen">Stems ▸</button>` : ""}${vm.mixerAvailable ? `<button class="dk-b ${vm.mixerOpen ? "lit" : ""}" id="mxedit" title="Getrennte Spuren mischen: Lautstärke, Stumm, Solo">Mixer ▸</button>` : ""}</div>
      <div class="dk-r sv"><button class="dk-b s3" id="sv">+ Loop</button><div class="dk-chips">${vm.loops.length ? vm.loops.map((l: { id: string; name: string; aText: string }) => `<span class="dk-chip"><button data-l="${l.id}">${esc(l.name)} <small>${l.aText}</small></button><button data-x="${l.id}" aria-label="Löschen">×</button></span>`).join("") : '<span class="mut small">Gespeicherte Loops erscheinen hier</span>'}</div></div>
      ${vm.gridOpen ? vm.gridSheet : ""}${vm.stemsOpen ? (vm.stemsSheet ?? "") : ""}${vm.mixerOpen ? (vm.mixerSheet ?? "") : ""}
    </div>`;
}

export interface StemsSheetModel {
  label: string;
  size: string;
  have: boolean;
  busy: boolean;
  /** "Modell" lädt oder "Trennung" läuft */
  kind: string;
  percent: number;
  status: string;
  note: string;
  /** Dauer überschreitet die Grenze für die Trennung */
  tooLong: boolean;
  maxMinutes: number;
}

/** Blatt "Stems" im Deck: Spurtrennung mit HTDemucs, optional und nur auf Wunsch geladen. */
export function stemsSheetHtml(vm: StemsSheetModel): string {
  const action = vm.busy
    ? '<button class="dk-b" id="stc">Abbrechen</button><span></span>'
    : vm.have
      ? `<button class="dk-b lit" id="str"${vm.tooLong ? " disabled" : ""}>Spuren trennen</button><button class="dk-b" id="std">Modell löschen</button>`
      : '<button class="dk-b lit" id="stl">Modell laden</button><span></span>';
  return `<div class="dk-sheet" id="stsheet">
      <div class="sh-h"><b>Stems</b><span class="mut">${esc(vm.label)}</span><button class="dk-b s" id="stx" aria-label="Schließen">${I.x}</button></div>
      <div class="sh-t">Spuren trennen <small>Schlagzeug, Bass, Gesang und Rest als eigene Spuren</small></div>
      <div class="sh-r s2">${action}</div>
      <div class="sh-bar"><i id="stp" style="width:${vm.percent}%"></i></div>
      <small class="sh-n" id="stt">${esc(vm.status)}</small>
      ${vm.tooLong ? `<small class="sh-n">Diese Spur ist länger als ${vm.maxMinutes} Minuten und wird nicht getrennt, sonst reicht der Arbeitsspeicher nicht.</small>` : ""}
      <small class="sh-n mut">${esc(vm.note)}. Modell ${esc(vm.size)}, einmaliger Download von huggingface.co (nur die Modelldatei, es werden keine Daten von dir gesendet). HTDemucs von Meta, MIT-Lizenz. Die Trennung läuft auf dem Gerät und dauert je nach Gerät deutlich länger als das Stück selbst; die Ergebnisse (rund 40 MB je Spur und vier Minuten) bleiben im Speicher des Geräts.</small>
    </div>`;
}

export interface MixerSheetModel {
  active: boolean;
  tooLong: boolean;
  maxMinutes: number;
  rows: {
    key: string;
    label: string;
    gain: number;
    mute: boolean;
    solo: boolean;
  }[];
}

/** Blatt "Mixer" im Deck: je getrennter Spur Lautstärke, Stumm und Solo. */
export function mixerSheetHtml(vm: MixerSheetModel): string {
  const head = `<div class="sh-h"><b>Mixer</b><span class="mut">${vm.active ? "an" : "aus"}</span><button class="dk-b s" id="mxx" aria-label="Schließen">${I.x}</button></div>`;
  if (!vm.active)
    return `<div class="dk-sheet" id="mxsheet">${head}
      <div class="sh-t">Getrennte Spuren mischen <small>Schlagzeug, Bass, Andere, Gesang</small></div>
      <div class="sh-r s2">${vm.tooLong ? '<button class="dk-b" id="mxs" disabled>Mixer starten</button>' : '<button class="dk-b lit" id="mxs">Mixer starten</button>'}<span></span></div>
      <small class="sh-n">${vm.tooLong ? `Diese Spur ist länger als ${vm.maxMinutes} Minuten. Der Mixer hält vier Spuren im Arbeitsspeicher und wird dafür nicht angeboten.` : "Der Mixer lädt die vier getrennten Spuren in den Arbeitsspeicher und mischt sie neu, wenn du etwas änderst. Tempo, Loop und Grid gelten für die Mischung."}</small>
    </div>`;
  return `<div class="dk-sheet" id="mxsheet">${head}
      ${vm.rows
        .map(
          (r) =>
            `<div class="sh-r mx-r"><span class="mx-l">${esc(r.label)}</span><input type="range" min="0" max="1.5" step="0.05" value="${r.gain}" data-mg="${r.key}" aria-label="Lautstärke ${esc(r.label)}"><button class="dk-b ${r.mute ? "hot" : ""}" data-mm="${r.key}" aria-label="Stumm ${esc(r.label)}" aria-pressed="${r.mute}">M</button><button class="dk-b ${r.solo ? "lit" : ""}" data-ms="${r.key}" aria-label="Solo ${esc(r.label)}" aria-pressed="${r.solo}">S</button></div>`,
        )
        .join("")}
      <div class="sh-r s2"><button class="dk-b" id="mxr">Zurücksetzen</button><button class="dk-b" id="mxo">Mixer aus</button></div>
    </div>`;
}
