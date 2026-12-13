/** Dünne, getestete Schicht über IndexedDB: Öffnen mit Migrationen und Transaktionen als Promise. */

export interface Migration {
  /** Datenbankversion, die diese Migration herstellt. */
  readonly version: number;
  upgrade(db: IDBDatabase): void;
}

export const STORAGE_ERROR =
  "Speichern abgebrochen (Speicher voll oder gesperrt?)";

/** Öffnet die Datenbank und führt alle Migrationen aus, die neuer sind als die gefundene Version. */
export function openDatabase(
  factory: IDBFactory,
  name: string,
  migrations: readonly Migration[],
): Promise<IDBDatabase> {
  const version = Math.max(0, ...migrations.map((m) => m.version));
  const ordered = [...migrations].sort((a, b) => a.version - b.version);
  return new Promise((resolve, reject) => {
    const request = factory.open(name, version);
    request.onupgradeneeded = (event) => {
      for (const m of ordered)
        if (m.version > event.oldVersion) m.upgrade(request.result);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Datenbank nicht verfügbar"));
  });
}

export type StoreName = string;

/** Liefert die geöffnete Datenbank. Wird bei jedem Zugriff aufgerufen und muss selbst zwischenspeichern. */
export type OpenDatabase = () => Promise<IDBDatabase>;

/**
 * Eine Transaktion auf einem Objektspeicher. `work` startet höchstens eine Anfrage; ihr Ergebnis wird geliefert,
 * sobald die Transaktion vollständig abgeschlossen ist. Bricht sie ab, wird der Fehler gemeldet und nichts bleibt halb geschrieben.
 */
export async function transaction<T>(
  open: OpenDatabase,
  store: StoreName,
  mode: IDBTransactionMode,
  work: (objectStore: IDBObjectStore) => IDBRequest | undefined,
): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    let result: unknown;
    const request = work(tx.objectStore(store));
    if (request)
      request.onsuccess = () => {
        result = request.result;
      };
    tx.oncomplete = () => resolve(result as T);
    tx.onerror = tx.onabort = () =>
      reject(tx.error ?? new Error(STORAGE_ERROR));
  });
}
