import type { FileRecord, StoredFile } from "../../core/types/storage";
import { transaction, type OpenDatabase } from "../database/idb";

export interface FileRepository {
  all(): Promise<StoredFile[]>;
  /** Anzahl der Dateien, ohne sie zu laden. */
  count(): Promise<number>;
  get(id: string): Promise<StoredFile | undefined>;
  put(file: StoredFile): Promise<IDBValidKey>;
  del(id: string): Promise<void>;
  clear(): Promise<void>;
}

/** Blob → Datensatz mit ArrayBuffer. Dateien ohne Blob bleiben unverändert. */
async function toRecord(file: StoredFile): Promise<FileRecord> {
  const { blob, ...rest } = file;
  if (!(blob instanceof Blob)) return file;
  return {
    ...rest,
    buf: await blob.arrayBuffer(),
    type: file.type || blob.type,
  };
}

/** Datensatz → Datei mit Blob. Ältere Einträge, die schon einen Blob haben, bleiben wie sie sind. */
function fromRecord(record: FileRecord | undefined): StoredFile | undefined {
  if (!record?.buf) return record;
  return {
    ...record,
    blob: new Blob([record.buf], { type: record.type ?? "" }),
  };
}

export function createFileRepository(open: OpenDatabase): FileRepository {
  const run = <T>(
    mode: IDBTransactionMode,
    work: (s: IDBObjectStore) => IDBRequest | undefined,
  ): Promise<T> => transaction<T>(open, "files", mode, work);
  return {
    all: async () =>
      (await run<FileRecord[]>("readonly", (s) => s.getAll())).map(
        (r) => fromRecord(r) as StoredFile,
      ),
    count: () => run<number>("readonly", (s) => s.count()),
    get: async (id) =>
      fromRecord(
        await run<FileRecord | undefined>("readonly", (s) => s.get(id)),
      ),
    put: async (file) => {
      const record = await toRecord(file);
      return run("readwrite", (s) => s.put(record));
    },
    del: (id) => run<void>("readwrite", (s) => s.delete(id)),
    clear: () => run<void>("readwrite", (s) => s.clear()),
  };
}
