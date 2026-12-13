import { createStorage } from "../storage";

/** Der Speicher der laufenden App, verdrahtet mit den Schnittstellen des Browsers. */
export const storage = createStorage({
  indexedDB,
  localStorage,
  storageManager: navigator.storage,
});
