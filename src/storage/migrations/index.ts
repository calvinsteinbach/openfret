import type { Migration } from "../database/idb";

export const DB_NAME = "openfret";

/**
 * Alle Datenbankmigrationen. Version 1 ist der Stand der ersten veröffentlichten App; spätere Änderungen kommen
 * als weitere Einträge dazu und dürfen bestehende Daten nie verwerfen.
 */
export const migrations: readonly Migration[] = [
  {
    version: 1,
    upgrade(db) {
      for (const name of ["songs", "files"])
        if (!db.objectStoreNames.contains(name))
          db.createObjectStore(name, { keyPath: "id" });
    },
  },
];
