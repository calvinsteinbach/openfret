// Stimmgerät: HTML als reine Funktionen (kein DOM-Zugriff).
import { esc } from '../util.js?v=81';
import { TUNINGS, nameToMidi } from './tunings.js?v=81';

/** Die ganze Ansicht. `selected` ist der Schlüssel der gewählten Stimmung. */
export function tunerHtml(selected) {
  return `<div style="margin-top:14px"><select class="inp" id="tu">${Object.entries(TUNINGS).map(([k, [l]]) => `<option value="${k}"${k === selected ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
    <div class="tuner" id="tn">
      <div class="seg" id="tm" style="margin:12px auto 0;max-width:320px"><button data-m="poly">Polyphonic</button><button data-m="single">Chromatic</button></div>
      <div class="pt poly" id="ptw"><canvas id="pcv" aria-label="Polyphonic-Anzeige: eine Spalte pro Saite, Punkte oben bedeuten zu hoch, unten zu tief"></canvas></div>
      <div class="poly" id="py"></div>
      <div class="hz num poly" id="pst" style="margin-top:10px">Alle Saiten zusammen anschlagen</div>
      <div class="seg single" id="tv" style="margin:10px auto 0;max-width:260px"><button data-v="needle">Nadel</button><button data-v="strobe">Strobe</button></div>
      <div class="pt single" id="pts"><canvas id="pcs" aria-label="Stimmgerät: Notenname oben, darunter eine Punktreihe, die bei zu hohem Ton nach oben und bei zu tiefem nach unten wandert"></canvas></div>
      <div class="hz num single" id="hz">Mikrofon starten und eine Saite anschlagen</div>
      <div class="strings single" id="ss"></div>
      <button class="btn pri big" id="go" style="margin-top:12px">Mikrofon starten</button>
      <p class="help" style="margin-top:8px">Saite antippen spielt den Zielton. Das Mikrofon wird nur hier benutzt.</p>
    </div>`;
}

/** Notenname einer Saite mit dem Ton darunter. `label(midi)` liefert den Namen der Tonhöhenklasse. */
const stringLabel = (note, label) => `${esc(label(nameToMidi(note) % 12))}<small>${note}</small>`;

/** Die Saiten-Knöpfe der Chromatic-Anzeige */
export const stringsHtml = (notes, label) => notes.map((n, i) => `<button data-m="${nameToMidi(n)}" data-i="${i}">${stringLabel(n, label)}</button>`).join('');

/** Die Spalten der Polyphonic-Anzeige: je Saite ein Knopf zum Anspielen und ein Wert für die Abweichung */
export const polyColumnsHtml = (notes, label) => notes.map((n, i) => `<div class="pcol" data-i="${i}"><button class="pn" data-m="${nameToMidi(n)}">${stringLabel(n, label)}</button><div class="pc num">·</div></div>`).join('');
