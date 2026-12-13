/** PDF-Anzeige (pdf.js wird erst beim ersten PDF geladen). */

interface PdfViewport {
  width: number;
  height: number;
}
interface PdfPage {
  getViewport(options: { scale: number }): PdfViewport;
  render(options: {
    canvasContext: CanvasRenderingContext2D;
    viewport: PdfViewport;
  }): { promise: Promise<unknown> };
}
interface PdfDocument {
  numPages: number;
  getPage(n: number): Promise<PdfPage>;
}
interface PdfJs {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(options: { data: ArrayBuffer }): {
    promise: Promise<PdfDocument>;
  };
}
type PdfCanvas = HTMLCanvasElement & { _done?: boolean; _n?: number };

let pdfjsP: Promise<PdfJs> | null = null;
const pdfWindow = (): Window & { pdfjsLib?: PdfJs } => window;

function loadPdfjs(): Promise<PdfJs> {
  const have = pdfWindow().pdfjsLib;
  if (have) return Promise.resolve(have);
  return (pdfjsP ??= new Promise<PdfJs>((ok, no) => {
    const sc = document.createElement("script");
    sc.src = "./pdf.min.js";
    sc.onload = () => {
      const lib = pdfWindow().pdfjsLib;
      if (!lib) {
        pdfjsP = null;
        no(new Error("pdf.js fehlt"));
        return;
      }
      lib.GlobalWorkerOptions.workerSrc = "./pdf.worker.min.js";
      ok(lib);
    };
    sc.onerror = () => {
      pdfjsP = null;
      no(new Error("pdf.js fehlt"));
    };
    document.head.appendChild(sc);
  }));
}

/** Alle Seiten untereinander (ein iframe zeigt auf dem iPhone nur Seite 1). Gezeichnet wird erst beim Hinscrollen. */
export async function renderPdf(
  blob: Blob,
  box: HTMLElement,
  isGone: () => boolean,
): Promise<void> {
  const lib = await loadPdfjs();
  const doc = await lib.getDocument({ data: await blob.arrayBuffer() }).promise;
  if (isGone()) return;
  box.innerHTML = "";
  const width = (): number => Math.max(260, box.clientWidth || 360);
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const draw = async (page: PdfPage, cv: HTMLCanvasElement): Promise<void> => {
    const v0 = page.getViewport({ scale: 1 });
    const sc = width() / v0.width;
    const v = page.getViewport({ scale: sc * dpr });
    cv.width = Math.floor(v.width);
    cv.height = Math.floor(v.height);
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    await page.render({ canvasContext: ctx, viewport: v }).promise;
  };
  const io =
    "IntersectionObserver" in window
      ? new IntersectionObserver(
          (es) =>
            es.forEach((e) => {
              const cv = e.target as PdfCanvas;
              if (!e.isIntersecting || cv._done) return;
              cv._done = true;
              io?.unobserve(cv);
              doc
                .getPage(cv._n ?? 1)
                .then(async (pg) => {
                  if (!isGone()) await draw(pg, cv);
                })
                .catch(() => undefined);
            }),
          { rootMargin: "600px 0px" },
        )
      : null;
  for (let n = 1; n <= doc.numPages; n++) {
    const pg = await doc.getPage(n);
    if (isGone()) return;
    const v0 = pg.getViewport({ scale: 1 });
    const cv: PdfCanvas = document.createElement("canvas");
    cv.className = "pdfpg";
    cv.style.aspectRatio = `${v0.width} / ${v0.height}`;
    cv.setAttribute("aria-label", `Seite ${n} von ${doc.numPages}`);
    cv._n = n;
    box.appendChild(cv);
    if (io) io.observe(cv);
    else await draw(pg, cv);
  }
}
