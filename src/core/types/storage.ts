/** Gespeicherter Song. Weitere Felder (zum Beispiel loops, deck, tracks) bleiben beim Speichern erhalten. */
export interface StoredSong {
  id: string;
  title?: string;
  artist?: string;
  text?: string;
  kind?: string;
  deleted?: boolean;
  createdAt?: number;
  updatedAt?: number;
  [field: string]: unknown;
}

/** Datei wie sie die App kennt: mit Blob. */
export interface StoredFile {
  id: string;
  name?: string | undefined;
  type?: string | undefined;
  size?: number | undefined;
  blob?: Blob;
  [field: string]: unknown;
}

/** Datei, wie sie in IndexedDB liegt: Inhalt als ArrayBuffer (iOS-Safari bricht bei Blobs oft ab). Ältere Einträge haben noch blob. */
export interface FileRecord {
  id: string;
  name?: string | undefined;
  type?: string | undefined;
  size?: number | undefined;
  buf?: ArrayBuffer;
  blob?: Blob;
  [field: string]: unknown;
}

/** Einstellungen. Die bekannten Schlüssel haben Standardwerte, weitere (zum Beispiel quant, lastBackup) kommen dazu. */
export interface Settings {
  theme: string;
  instrument: string;
  german: boolean;
  lefty: boolean;
  fontSize: number;
  tuning: string;
  bpm: number;
  beats: number;
  sub: number;
  accentBeat: boolean;
  accent: string;
  a4: number;
  sound: string;
  [key: string]: unknown;
}

export interface BackupFile {
  id: string;
  name?: string | undefined;
  type?: string | undefined;
  size?: number | undefined;
  /** Inhalt als Base64. */
  data: string;
}

/** Sicherungsdatei (JSON). version 1 ist das einzige bisher geschriebene Format. */
export interface BackupDocument {
  app: "OpenFret";
  version: number;
  date?: string;
  settings?: Record<string, unknown>;
  songs: StoredSong[];
  files: BackupFile[];
}

export interface ImportResult {
  songs: number;
  files: number;
}
