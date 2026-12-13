/**
 * Minimale IndexedDB-Attrappe für Unit-Tests: Objektspeicher mit keyPath, get, getAll, put, delete, clear, count,
 * Versionen mit onupgradeneeded und Transaktionen, die sich abbrechen lassen (dann wird nichts geschrieben).
 * Sie ersetzt nicht den Test in echtem Chromium (tests/e2e/storage.mjs).
 */
type Row = Record<string, unknown>;

export interface FakeFactory extends IDBFactory {
  /** Die nächste Transaktion mit Schreibzugriff bricht ab, ihre Änderungen werden verworfen. */
  failNextWrite(): void;
  /** Direktzugriff auf den Inhalt eines Speichers, ohne Transaktion. */
  dump(db: string, store: string): Row[];
  /** Direkt einen alten Datensatz ablegen (für Tests mit Altdaten). */
  seed(db: string, version: number, store: string, rows: Row[]): void;
}

interface DbData {
  version: number;
  stores: Map<string, Map<unknown, Row>>;
}

export function createFakeIndexedDB(): FakeFactory {
  const dbs = new Map<string, DbData>();
  let failWrite = false;

  const request = <T>(run: () => T) => {
    const req = {
      result: undefined as T,
      error: null,
      onsuccess: null as null | (() => void),
      onerror: null as null | (() => void),
    };
    return { req, fire: () => ((req.result = run()), req.onsuccess?.()) };
  };

  const factory = {
    open(name: string, version: number) {
      const open = {
        result: undefined as unknown,
        error: null,
        onupgradeneeded: null as null | ((e: { oldVersion: number }) => void),
        onsuccess: null as null | (() => void),
        onerror: null as null | (() => void),
      };
      queueMicrotask(() => {
        let data = dbs.get(name);
        const old = data?.version ?? 0;
        if (!data) {
          data = { version, stores: new Map() };
          dbs.set(name, data);
        }
        const db = makeDb(data);
        open.result = db;
        if (version > old) {
          data.version = version;
          open.onupgradeneeded?.({ oldVersion: old });
        }
        open.onsuccess?.();
      });
      return open;
    },
    failNextWrite() {
      failWrite = true;
    },
    dump(db: string, store: string) {
      return [...(dbs.get(db)?.stores.get(store)?.values() ?? [])];
    },
    seed(db: string, version: number, store: string, rows: Row[]) {
      const data = dbs.get(db) ?? { version, stores: new Map() };
      dbs.set(db, data);
      const s = data.stores.get(store) ?? new Map();
      data.stores.set(store, s);
      for (const r of rows) s.set(r.id, structuredClone(r));
    },
  };

  function makeDb(data: DbData) {
    return {
      objectStoreNames: {
        contains: (n: string) => data.stores.has(n),
      },
      createObjectStore(name: string) {
        data.stores.set(name, new Map());
      },
      transaction(name: string, mode: string) {
        const live = data.stores.get(name);
        if (!live) throw new Error("Objektspeicher fehlt: " + name);
        const staged = new Map(live);
        const tx = {
          error: null as Error | null,
          oncomplete: null as null | (() => void),
          onerror: null as null | (() => void),
          onabort: null as null | (() => void),
          objectStore() {
            const op = <T>(run: () => T) => {
              const { req, fire } = request(run);
              queueMicrotask(fire);
              return req;
            };
            return {
              get: (id: unknown) => op(() => structuredClone(staged.get(id))),
              getAll: () =>
                op(() => [...staged.values()].map((r) => structuredClone(r))),
              count: () => op(() => staged.size),
              put: (row: Row) =>
                op(() => (staged.set(row.id, structuredClone(row)), row.id)),
              delete: (id: unknown) => op(() => void staged.delete(id)),
              clear: () => op(() => void staged.clear()),
            };
          },
        };
        const abort = mode === "readwrite" && failWrite;
        if (abort) failWrite = false;
        setTimeout(() => {
          if (abort) {
            tx.error = new Error("QuotaExceededError");
            tx.onabort?.();
          } else {
            data.stores.set(name, staged);
            tx.oncomplete?.();
          }
        }, 0);
        return tx;
      },
    };
  }
  return factory as unknown as FakeFactory;
}
