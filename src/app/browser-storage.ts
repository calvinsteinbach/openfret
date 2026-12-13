import { createStorage } from "../storage";

/**
 * Der Speicher der laufenden App, verdrahtet mit den Schnittstellen des Browsers. Die Browser-Objekte werden erst
 * beim Zugriff gelesen, damit das Modul auch ohne Browser (in Tests) geladen werden kann.
 */
export const storage = createStorage({
  get indexedDB() {
    return indexedDB;
  },
  get localStorage() {
    return localStorage;
  },
  get storageManager() {
    return navigator.storage;
  },
});
