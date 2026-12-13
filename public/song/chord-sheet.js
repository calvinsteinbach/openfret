// Song-Ansicht: das Blatt mit dem Griffbild eines Akkords (blättern und anhören).
import { strum, warm } from '../audio.js';
import { chordMidis, chordSvg } from '../diagram.js';
import { $, INST, sheet } from '../ui.js';
import { chordPositionHtml, chordSheetHtml, noChordPictureHtml } from './html.js';

/** @param {{ hit: { positions: any[] } | null, label: string, inst: string, db: { strings: number[], tuning: number[] }, lefty: boolean }} p  hit ist der Treffer der Griff-Datenbank oder null */
export function openChordSheet({ hit, label, inst, db, lefty }) {
  let index = 0;
  sheet(chordSheetHtml(label, INST[inst]), el => {
    const draw = () => {
      if (!hit) { $('#cs', el).innerHTML = noChordPictureHtml; return; }
      const position = hit.positions[index];
      warm(); // Gitarrenaufnahmen im Hintergrund laden
      $('#cs', el).innerHTML = chordPositionHtml({ svg: chordSvg(position, db.strings, { lefty, size: 1.5 }), index, count: hit.positions.length });
      $('#pv', el).onclick = () => { index--; draw(); };
      $('#nx', el).onclick = () => { index++; draw(); };
      $('#pl', el).onclick = () => strum(chordMidis(position, db.tuning));
    };
    draw();
  });
}
