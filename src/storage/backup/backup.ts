import type {
  BackupDocument,
  BackupFile,
  ImportResult,
  StoredFile,
  StoredSong,
} from "../../core/types/storage";
import type { FileRepository } from "../files/files";
import type { SongRepository } from "../repositories/songs";
import type { SettingsRepository } from "../repositories/settings";
import { base64ToBlob, blobToBase64 } from "./base64";

export const BACKUP_VERSION = 1;
export const NOT_A_BACKUP = "Das ist keine OpenFret-Sicherung.";

export interface BackupDeps {
  songs: SongRepository;
  files: FileRepository;
  settings: SettingsRepository;
  now?: () => Date;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);

/** Prüft eine Sicherung vollständig, bevor irgendetwas geschrieben wird. Wirft mit einer verständlichen Meldung. */
export function parseBackup(text: string): BackupDocument {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(NOT_A_BACKUP);
  }
  if (!isRecord(json) || json.app !== "OpenFret") throw new Error(NOT_A_BACKUP);
  if (typeof json.version === "number" && json.version > BACKUP_VERSION)
    throw new Error(
      "Die Sicherung stammt aus einer neueren OpenFret-Version. Bitte die App aktualisieren.",
    );
  const songs = json.songs ?? [];
  const files = json.files ?? [];
  if (!Array.isArray(songs) || !Array.isArray(files))
    throw new Error(
      "Die Sicherung ist beschädigt (Songs oder Dateien fehlen).",
    );
  songs.forEach((s, i) => {
    if (!isRecord(s) || typeof s.id !== "string" || !s.id)
      throw new Error(
        `Die Sicherung ist beschädigt (Song ${i + 1} ohne Kennung).`,
      );
  });
  files.forEach((f, i) => {
    if (
      !isRecord(f) ||
      typeof f.id !== "string" ||
      !f.id ||
      typeof f.data !== "string"
    )
      throw new Error(`Die Sicherung ist beschädigt (Datei ${i + 1}).`);
  });
  if (json.settings !== undefined && !isRecord(json.settings))
    throw new Error("Die Sicherung ist beschädigt (Einstellungen).");
  return json as unknown as BackupDocument;
}

export function createBackupService({
  songs,
  files,
  settings,
  now = () => new Date(),
}: BackupDeps) {
  /** Sicherung als JSON-Datei. Ohne Dateien: Songs verlieren ihre Verweise auf Dateien. */
  async function exportBackup(withFiles: boolean): Promise<Blob> {
    const out: BackupDocument = {
      app: "OpenFret",
      version: BACKUP_VERSION,
      date: now().toISOString(),
      settings: settings.get(),
      songs: await songs.all(),
      files: [],
    };
    if (withFiles) {
      for (const f of await files.all()) {
        if (!f.blob) continue;
        out.files.push({
          id: f.id,
          name: f.name,
          type: f.type,
          size: f.size,
          data: await blobToBase64(f.blob),
        } as BackupFile);
      }
    } else {
      out.songs = out.songs.map((s) => ({ ...s, fileId: null, tracks: [] }));
    }
    return new Blob([JSON.stringify(out)], { type: "application/json" });
  }

  /**
   * Sicherung einspielen. Erst wird alles geprüft und entschlüsselt, dann geschrieben. Bei einem Fehler davor oder
   * beim Schreiben bleibt der Bestand unverändert (das Schreiben wird zurückgenommen). Vorhandene Einträge mit gleicher Kennung werden überschrieben.
   */
  async function importBackup(file: Blob): Promise<ImportResult> {
    const doc = parseBackup(await file.text());
    const decoded: StoredFile[] = (doc.files ?? []).map((f) => {
      try {
        return {
          id: f.id,
          name: f.name,
          type: f.type,
          size: f.size,
          blob: base64ToBlob(f.data, f.type ?? ""),
        };
      } catch {
        throw new Error(
          `Die Sicherung ist beschädigt (Datei „${f.name ?? f.id}“).`,
        );
      }
    });
    const songList: StoredSong[] = doc.songs ?? [];
    // Schreiben mit Rückgängig-Liste: scheitert etwas mittendrin (z. B. Speicher voll), wird der vorherige Stand wiederhergestellt
    const undo: (() => Promise<unknown>)[] = [];
    const before = settings.get();
    try {
      for (const f of decoded) {
        const prev = await files.get(f.id);
        await files.put(f);
        undo.push(prev ? () => files.put(prev) : () => files.del(f.id));
      }
      for (const s of songList) {
        const prev = await songs.get(s.id);
        await songs.put(s);
        undo.push(prev ? () => songs.put(prev) : () => songs.del(s.id));
      }
      if (doc.settings) settings.set(doc.settings);
    } catch (e) {
      let failed = 0;
      for (const u of undo.reverse()) {
        try {
          await u();
        } catch {
          failed++;
        }
      }
      try {
        settings.reset();
        settings.set(before);
      } catch {
        failed++;
      }
      const why = e instanceof Error ? e.message : String(e);
      throw new Error(
        failed
          ? `Einspielen fehlgeschlagen (${why}). Das Zurücksetzen gelang nicht vollständig.`
          : `Einspielen fehlgeschlagen (${why}). Der vorherige Stand ist unverändert.`,
      );
    }
    return { songs: songList.length, files: decoded.length };
  }

  return { exportBackup, importBackup };
}
