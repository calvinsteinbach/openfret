// Song-Ansicht: PDF- und Bild-Songs.
import { files as fileDb } from '../store.js';
import { renderPdf } from '../pdfview.js';
import { $, esc, main, onLeave } from '../ui.js';
import { documentHtml } from './html.js';

const MISSING = '<p class="empty">Die Datei fehlt. Vielleicht wurde eine Sicherung ohne Dateien eingespielt.</p>';

/** Das PDF oder Bild des Songs anzeigen. Das PDF wird seitenweise gezeichnet; gelingt das nicht, zeigt der Browser es selbst. */
export async function showDocument(song) {
  const file = await fileDb.get(song.fileId);
  if (!file) { main.innerHTML = MISSING; return; }
  const url = URL.createObjectURL(file.blob);
  main.innerHTML = documentHtml(song.kind, { url, fileName: file.name, title: song.title });
  let gone = false;
  onLeave(() => { gone = true; URL.revokeObjectURL(url); });
  if (song.kind !== 'pdf') return;
  renderPdf(file.blob, $('#pdfp'), () => gone).catch(() => {
    if (!gone && $('#pdfp')) $('#pdfp').innerHTML = `<iframe class="pdf" src="${url}#view=FitH" title="${esc(song.title)}"></iframe>`;
  });
}
