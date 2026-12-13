/** Zeichenfläche, die alle Aufrufe und gesetzten Eigenschaften aufzeichnet (für Referenztests der Wellenform). */
export type CanvasLog = unknown[];

export function fakeContext(log: CanvasLog): CanvasRenderingContext2D {
  const props: Record<string, unknown> = {};
  return new Proxy({} as CanvasRenderingContext2D, {
    get(_t, k: string) {
      if (k in props) return props[k];
      return (...a: unknown[]) =>
        void log.push([
          k,
          ...a.map((v) => (typeof v === "number" ? +v.toFixed(6) : v)),
        ]);
    },
    set(_t, k: string, v: unknown) {
      props[k] = v;
      log.push(["set " + k, typeof v === "number" ? +v.toFixed(6) : v]);
      return true;
    },
  });
}

export interface FakeCanvas {
  clientWidth: number;
  clientHeight: number;
  width: number;
  height: number;
  getContext(kind: string): CanvasRenderingContext2D;
}
export function fakeCanvas(
  log: CanvasLog,
  clientWidth: number,
  clientHeight: number,
  width = 0,
): FakeCanvas {
  const ctx = fakeContext(log);
  return { clientWidth, clientHeight, width, height: 0, getContext: () => ctx };
}
