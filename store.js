// Speicher: alles bleibt auf dem Gerät. Songs und Dateien in IndexedDB, Einstellungen in localStorage.
// Die Umsetzung liegt in src/storage (über bundle/core.js). Diese Datei reicht sie unter den bisherigen Namen weiter.
import { storage } from './bundle/core.js?v=110';

export const { songs, files, settings, uid, persist, usage, exportBackup, importBackup } = storage;
