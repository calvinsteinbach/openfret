import type { StoredSong } from "../../core/types/storage";
import { transaction, type OpenDatabase } from "../database/idb";

export interface SongRepository {
  all(): Promise<StoredSong[]>;
  get(id: string): Promise<StoredSong | undefined>;
  /** Speichert den Song und setzt updatedAt. */
  put(song: StoredSong): Promise<IDBValidKey>;
  del(id: string): Promise<void>;
  clear(): Promise<void>;
}

export function createSongRepository(
  open: OpenDatabase,
  now: () => number = Date.now,
): SongRepository {
  const run = <T>(
    mode: IDBTransactionMode,
    work: (s: IDBObjectStore) => IDBRequest | undefined,
  ): Promise<T> => transaction<T>(open, "songs", mode, work);
  return {
    all: () => run("readonly", (s) => s.getAll()),
    get: (id) => run("readonly", (s) => s.get(id)),
    put: (song) =>
      run("readwrite", (s) => s.put({ ...song, updatedAt: now() })),
    del: (id) => run<void>("readwrite", (s) => s.delete(id)),
    clear: () => run<void>("readwrite", (s) => s.clear()),
  };
}
