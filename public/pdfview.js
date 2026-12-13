// PDF-Anzeige (pdf.js wird erst beim ersten PDF geladen)

// ---------- PDF-Anzeige (pdf.js, wird erst beim ersten PDF geladen) ----------
let pdfjsP = null;
function loadPdfjs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  return pdfjsP || (pdfjsP = new Promise((ok, no) => {
    const sc = document.createElement('script'); sc.src = './pdf.min.js';
    sc.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = './pdf.worker.min.js'; ok(window.pdfjsLib); };
    sc.onerror = () => { pdfjsP = null; no(new Error('pdf.js fehlt')); }; document.head.appendChild(sc);
  }));
}
// Alle Seiten untereinander (ein iframe zeigt auf dem iPhone nur Seite 1). Gezeichnet wird erst beim Hinscrollen.
export async function renderPdf(blob, box, isGone) {
  const lib = await loadPdfjs();
  const doc = await lib.getDocument({ data: await blob.arrayBuffer() }).promise;
  if (isGone()) return;
  box.innerHTML = '';
  const width = () => Math.max(260, box.clientWidth || 360), dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const draw = async (page, cv) => {
    const v0 = page.getViewport({ scale: 1 }), sc = width() / v0.width, v = page.getViewport({ scale: sc * dpr });
    cv.width = Math.floor(v.width); cv.height = Math.floor(v.height);
    await page.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise;
  };
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting || e.target._done) return; e.target._done = true; io.unobserve(e.target);
    doc.getPage(e.target._n).then(pg => isGone() || draw(pg, e.target)).catch(() => {});
  }), { rootMargin: '600px 0px' }) : null;
  for (let n = 1; n <= doc.numPages; n++) {
    const pg = await doc.getPage(n); if (isGone()) return;
    const v0 = pg.getViewport({ scale: 1 }), cv = document.createElement('canvas');
    cv.className = 'pdfpg'; cv.style.aspectRatio = `${v0.width} / ${v0.height}`; cv.setAttribute('aria-label', `Seite ${n} von ${doc.numPages}`);
    cv._n = n; box.appendChild(cv);
    if (io) io.observe(cv); else await draw(pg, cv);
  }
}
