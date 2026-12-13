/**
 * Modelldateien für die freiwillige KI-Erkennung: Download nur nach Nutzeraktion, Prüfung von Größe und SHA-256
 * vor der Aktivierung, zwei Ablagen (Cache Storage und IndexedDB). iOS räumt die Cache API eher auf, IndexedDB bleibt
 * meist erhalten. Fehlt ein Eintrag im Cache, wird er von dort wiederhergestellt. Es werden keine Daten gesendet,
 * nur die Modelldatei wird abgerufen.
 */
import type { ModelSpec } from "./models/beat-this/catalog";

/** Einfacher Schlüssel-Wert-Speicher für große Binärdaten (IndexedDB). */
export interface BinaryStore {
  get(id: string): Promise<ArrayBuffer | undefined>;
  put(id: string, data: ArrayBuffer): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface ModelManagerDeps {
  /** Alle bekannten Modelle. */
  models: Readonly<Record<string, ModelSpec>>;
  /** Adresse des Ordners mit den Modelldateien, mit Schrägstrich am Ende. */
  baseUrl: string;
  fetch(url: string, init?: { signal?: AbortSignal }): Promise<Response>;
  /** Cache Storage, falls vorhanden. Fehler und Hänger werden abgefangen. */
  caches: Pick<CacheStorage, "open"> | undefined;
  cacheName: string;
  /** Schlüssel der Datei im Cache (muss über App-Versionen gleich bleiben, sonst gehen geladene Modelle verloren). */
  cacheKey(file: string): string;
  store: BinaryStore;
  sha256(data: ArrayBuffer): Promise<ArrayBuffer>;
  /** navigator.storage, für die Dauerhaftigkeit. */
  storage?: Pick<StorageManager, "persist" | "persisted"> | undefined;
  setTimeout(handler: () => void, ms: number): unknown;
  /** Wartezeit für hängende Speicher in ms. */
  timeoutMs?: number;
}

const hex = (buf: ArrayBuffer): string =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

export function createModelManager(deps: ModelManagerDeps) {
  const timeoutMs = deps.timeoutMs ?? 4000;
  const spec = (id: string): ModelSpec => {
    const m = deps.models[id];
    if (!m) throw new Error("Unbekanntes Modell: " + id);
    return m;
  };
  const key = (id: string): Request =>
    new Request(deps.cacheKey(spec(id).file));

  /** Ergebnis von work, oder null, wenn der Speicher länger als timeoutMs hängt oder fehlschlägt. */
  const guarded = <T>(work: () => Promise<T>): Promise<T | null> =>
    Promise.race([
      work().catch(() => null),
      new Promise<null>((resolve) =>
        deps.setTimeout(() => resolve(null), timeoutMs),
      ),
    ]);

  const fromCache = async (id: string): Promise<ArrayBuffer | null> => {
    if (!deps.caches) return null;
    try {
      const hit = await (await deps.caches.open(deps.cacheName)).match(key(id));
      if (!hit) return null;
      const buf = await hit.arrayBuffer();
      return buf.byteLength === spec(id).bytes ? buf : null;
    } catch {
      return null;
    }
  };
  const toCache = async (id: string, data: Blob): Promise<boolean> => {
    if (!deps.caches) return false;
    try {
      await (
        await deps.caches.open(deps.cacheName)
      ).put(
        key(id),
        new Response(data, {
          headers: { "content-type": "application/octet-stream" },
        }),
      );
      return true;
    } catch {
      return false;
    }
  };
  const fromStore = async (id: string): Promise<ArrayBuffer | null> => {
    try {
      const b = await deps.store.get(id);
      return b && b.byteLength === spec(id).bytes ? b : null;
    } catch {
      return null;
    }
  };

  /** Ob das Modell auf dem Gerät liegt. Mit Zeitlimit: in manchen Browsern (privater Modus) hängt die Cache-API. */
  async function has(id: string): Promise<boolean> {
    const inCache = await guarded(async () => {
      if (!deps.caches) return false;
      return !!(await (await deps.caches.open(deps.cacheName)).match(key(id)));
    });
    if (inCache) return true;
    return !!(await guarded(() => fromStore(id)));
  }

  /** Modelldaten holen. Fehlt der Eintrag im Cache, wird er aus IndexedDB wiederhergestellt. */
  async function load(id: string): Promise<ArrayBuffer | null> {
    const cached = await fromCache(id);
    if (cached) return cached;
    const stored = await fromStore(id);
    if (stored) {
      await toCache(id, new Blob([stored]));
      return stored;
    }
    return null;
  }

  async function remove(id: string): Promise<void> {
    try {
      await deps.caches?.open(deps.cacheName).then((c) => c.delete(key(id)));
    } catch {
      /* Cache nicht erreichbar */
    }
    try {
      await deps.store.delete(id);
    } catch {
      /* Speicher nicht erreichbar */
    }
  }

  /** Lädt das Modell herunter, prüft Größe und Prüfsumme und legt es in beiden Ablagen ab. Bricht über signal ab. */
  async function download(
    id: string,
    onProgress?: (fraction: number) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const m = spec(id);
    const res = await deps.fetch(
      deps.baseUrl + m.file,
      signal ? { signal } : {},
    );
    if (!res.ok)
      throw new Error("Download fehlgeschlagen (" + res.status + ")");
    if (!res.body) throw new Error("Download fehlgeschlagen (keine Daten)");
    const total = Number(res.headers.get("content-length")) || m.bytes;
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      onProgress?.(Math.min(1, got / total));
    }
    const blob = new Blob(parts as BlobPart[]);
    const buf = await blob.arrayBuffer();
    if (buf.byteLength !== m.bytes || hex(await deps.sha256(buf)) !== m.sha)
      throw new Error("Prüfsumme stimmt nicht, Datei verworfen");
    let stored = await toCache(id, blob);
    try {
      await deps.store.put(id, buf);
      stored = true;
    } catch {
      /* die andere Ablage genügt */
    }
    if (!stored) throw new Error("Speichern nicht möglich (Speicher voll?)");
    // Speicher als dauerhaft anfragen, damit iOS ihn nicht aufräumt
    try {
      await deps.storage?.persist?.();
    } catch {
      /* Anfrage abgelehnt */
    }
  }

  async function persisted(): Promise<boolean> {
    try {
      return !!(await deps.storage?.persisted?.());
    } catch {
      return false;
    }
  }

  return { has, load, remove, download, persisted, models: deps.models };
}

export type ModelManager = ReturnType<typeof createModelManager>;

/** Binärspeicher in IndexedDB (Datenbank openfret-nn, Speicher m): dasselbe Format wie die bisherige App. */
export function createIdbBinaryStore(
  factory: IDBFactory,
  name = "openfret-nn",
  storeName = "m",
): BinaryStore {
  let opened: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> =>
    (opened ??= new Promise((ok, no) => {
      const r = factory.open(name, 1);
      r.onupgradeneeded = () => void r.result.createObjectStore(storeName);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error ?? new Error("Datenbank nicht verfügbar"));
    }));
  const run = async <T>(
    mode: IDBTransactionMode,
    work: (s: IDBObjectStore) => IDBRequest | undefined,
  ): Promise<T> => {
    const db = await open();
    return new Promise<T>((ok, no) => {
      const t = db.transaction(storeName, mode);
      let out: unknown;
      const q = work(t.objectStore(storeName));
      if (q)
        q.onsuccess = () => {
          out = q.result;
        };
      t.oncomplete = () => ok(out as T);
      t.onerror = t.onabort = () =>
        no(t.error ?? new Error("Speichern abgebrochen"));
    });
  };
  return {
    get: (id) => run("readonly", (s) => s.get(id)),
    put: (id, data) => run<void>("readwrite", (s) => s.put(data, id)),
    delete: (id) => run<void>("readwrite", (s) => s.delete(id)),
  };
}
