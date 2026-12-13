import { createId } from "../core/format";
import { createBackupService } from "./backup/backup";
import { openDatabase, type OpenDatabase } from "./database/idb";
import { createFileRepository } from "./files/files";
import { DB_NAME, migrations } from "./migrations";
import { createSettingsRepository } from "./repositories/settings";
import { createSongRepository } from "./repositories/songs";

export interface StorageEnvironment {
  indexedDB: IDBFactory;
  localStorage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  /** navigator.storage, falls vorhanden. */
  storageManager?: Pick<StorageManager, "persist" | "estimate"> | undefined;
  now?: () => number;
}

/** Baut den gesamten Speicher aus den übergebenen Browser-Schnittstellen. Die Datenbank wird erst beim ersten Zugriff geöffnet. */
export function createStorage(env: StorageEnvironment) {
  let opened: Promise<IDBDatabase> | null = null;
  /** Öffnet die Datenbank beim ersten Zugriff und merkt sich das Ergebnis. */
  const database: OpenDatabase = () =>
    (opened ??= openDatabase(env.indexedDB, DB_NAME, migrations));
  const songs = createSongRepository(database, env.now);
  const files = createFileRepository(database);
  const settings = createSettingsRepository({
    getItem: (key) => env.localStorage.getItem(key),
    setItem: (key, value) => env.localStorage.setItem(key, value),
    removeItem: (key) => env.localStorage.removeItem(key),
  });
  const backup = createBackupService({ songs, files, settings });
  return {
    songs,
    files,
    settings,
    ...backup,
    uid: createId,
    /** Bittet den Browser, die Daten nicht ungefragt zu löschen. */
    persist(): void {
      env.storageManager?.persist?.().catch(() => undefined);
    },
    /** Belegter und verfügbarer Speicher, oder null. */
    async usage(): Promise<StorageEstimate | null> {
      try {
        return (await env.storageManager?.estimate?.()) ?? null;
      } catch {
        return null;
      }
    },
  };
}

export type AppStorage = ReturnType<typeof createStorage>;
