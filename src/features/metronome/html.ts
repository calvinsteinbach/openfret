/** Metronom: HTML als reine Funktionen aus den Einstellungen (kein DOM-Zugriff). */
import { beatUnit, SOUNDS, tempoMarking } from "../../music/rhythm/meter";
import {
  ACCENT_NAMES,
  SIGNATURES,
  type Mute,
  type Settings,
  type Trainer,
} from "./model";

type Option = readonly [number | string, string];

const SUBDIVISIONS: readonly Option[] = [
  [1, "Aus"],
  [2, "1/8"],
  [3, "Triole"],
  [4, "1/16"],
  ["sw", "Swing"],
];
const COUNT_INS: readonly Option[] = [
  [0, "Aus"],
  [1, "1 Takt"],
  [2, "2 Takte"],
];
const DENOMINATORS = [2, 4, 8, 16];

/** Zähler mit Minus und Plus. `id` sagt dem Handler, welcher Wert gemeint ist. */
export const stepperHtml = (id: string, value: string | number): string =>
  `<span class="stp"><button data-st="${id}-" aria-label="weniger">−</button><b class="num">${value}</b><button data-st="${id}+" aria-label="mehr">+</button></span>`;

const segmentHtml = (
  id: string,
  options: readonly Option[],
  isOn: (v: number | string) => boolean,
): string =>
  `<div class="seg" id="${id}">${options.map(([v, l]) => `<button data-v="${v}" class="${isOn(v) ? "on" : ""}">${l}</button>`).join("")}</div>`;
const switchHtml = (id: string, on: boolean, label: string): string =>
  `<button class="sw${on ? " on" : ""}" id="${id}" role="switch" aria-checked="${on}" aria-label="${label}"><i></i></button>`;
const settingRow = (label: string, control: string, cls = ""): string =>
  `<li class="set${cls}"><div class="l">${label}</div>${control}</li>`;
const detailRow = (label: string, control: string): string =>
  settingRow(label, control, " mdet");

/** Ein Schlag-Knopf. Die Betonung (0 bis 3) bestimmt Aussehen und Beschriftung. */
export const pulseHtml = (index: number, level: number): string =>
  `<button class="mp l${level}" data-p="${index}" aria-label="${pulseLabel(index, level)}"><i></i><i></i><i></i></button>`;
export const pulseLabel = (index: number, level: number): string =>
  `Schlag ${index + 1}, ${ACCENT_NAMES[level]}`;

/** Alle Schläge, nach Gruppen zusammengefasst */
export function pulsesHtml(
  groups: readonly number[],
  accents: readonly number[],
): string {
  let index = 0;
  return groups
    .map(
      (n) =>
        `<span class="mg">${Array.from({ length: n }, () => {
          const i = index++;
          return pulseHtml(i, accents[i] ?? 0);
        }).join("")}</span>`,
    )
    .join("");
}

const trainerRows = (t: Trainer): string =>
  t.on
    ? detailRow(
        "Schritt (BPM)",
        stepperHtml("trs", (t.step > 0 ? "+" : "") + t.step),
      ) +
      detailRow("Alle … Takte", stepperHtml("tre", t.every)) +
      detailRow("Bis Tempo (BPM)", stepperHtml("trt", t.target))
    : "";
const muteRows = (m: Mute): string =>
  m.on
    ? detailRow("Takte spielen", stepperHtml("mup", m.play)) +
      detailRow("Takte stumm", stepperHtml("mum", m.mute))
    : "";

const groupChips = (
  options: number[][] | undefined,
  groups: readonly number[],
): string =>
  options
    ? `<div class="chips mgr" id="gr">${options.map((o) => `<button class="chip${o.join("+") === groups.join("+") ? " on" : ""}" data-g="${o.join("+")}">${o.join(" + ")}</button>`).join("")}</div>`
    : "";

const TEMPO_BUTTONS = (d: number): string =>
  `<button class="btn" data-d="${d}">${d > 0 ? "+" : "−"}${Math.abs(d)}</button>`;

/** Alles, was die Ansicht zum Zeichnen braucht. */
export interface MetronomeView {
  ms: Settings;
  groups: readonly number[];
  accents: readonly number[];
  groupOptions: number[][] | undefined;
  running: boolean;
  again: boolean;
}

/** Die ganze Ansicht. */
export function metronomeHtml({
  ms,
  groups,
  accents,
  groupOptions,
  running,
  again,
}: MetronomeView): string {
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
        ${settingRow(
          "Unterteilung",
          segmentHtml("sb", SUBDIVISIONS, (v) =>
            v === "sw" ? ms.swing : !ms.swing && v === ms.sub,
          ),
          " stk",
        )}
        ${settingRow(
          "Klang",
          `<select class="inp" id="so">${Object.entries(SOUNDS)
            .map(
              ([k, l]) =>
                `<option value="${k}"${k === ms.sound ? " selected" : ""}>${l}</option>`,
            )
            .join("")}</select>`,
        )}
        ${settingRow("Lautstärke", `<input type="range" id="vo" min="0" max="1" step="0.01" value="${ms.volume}" aria-label="Lautstärke">`)}
        ${settingRow(
          "Vorzähler",
          segmentHtml("ci", COUNT_INS, (v) => ms.countIn === v),
          " stk",
        )}
        ${settingRow("Tempo-Trainer<small>Erhöht das Tempo Schritt für Schritt</small>", switchHtml("trs", ms.trainer.on, "Tempo-Trainer"))}
        ${trainerRows(ms.trainer)}
        ${settingRow("Stumme Takte<small>Zum Üben des inneren Tempos</small>", switchHtml("mus", ms.mute.on, "Stumme Takte"))}
        ${muteRows(ms.mute)}
      </ul></div></div>`;
}

/** Die beiden Zeilen unter der Tempoanzeige: Schlageinheit und Tempobezeichnung */
export function tempoLines(
  bpm: number,
  num: number,
  den: number,
): { unit: string; name: string } {
  const u = beatUnit(num, den),
    tm = tempoMarking(bpm * u.q);
  return {
    unit: `<b>${u.sym}</b> = ${bpm} <span class="mut">· ${u.word}</span>`,
    name: `${tm.name} <small>${tm.hi > 900 ? tm.lo + "+" : tm.lo + " bis " + tm.hi} ♩</small>`,
  };
}

/** Das Blatt zur Wahl der Taktart */
export function signatureSheetHtml(ms: Settings): string {
  return `<div class="row"><h3 class="grow" style="color:var(--os-color-text-primary);font-size:20px">Taktart</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    <div class="sigs">${SIGNATURES.map(([n, d]) => `<button class="sig${n === ms.num && d === ms.den ? " on" : ""}" data-sg="${n}/${d}"><span class="num">${n}</span><i></i><span class="num">${d}</span></button>`).join("")}</div>
    <div class="card" style="margin-top:12px"><ul class="list"><li class="set"><div class="l">Eigene Taktart</div><div class="row" style="gap:8px;flex-wrap:nowrap">${stepperHtml("sn", ms.num)}<b>/</b><div class="seg" id="sd">${DENOMINATORS.map((d) => `<button data-d="${d}" class="${ms.den === d ? "on" : ""}">${d}</button>`).join("")}</div></div></li></ul></div>
    <p class="help" style="margin-top:10px">Bei 6/8, 9/8 und 12/8 zählt das Metronom punktierte Schläge (je drei Achtel), bei 5/8, 7/8 und 11/8 in Gruppen wie 2 + 2 + 3.</p>`;
}
