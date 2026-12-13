import type { Settings } from "../../core/types/storage";

export const SETTINGS_KEY = "of:settings";

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  theme: "system",
  instrument: "guitar",
  german: true,
  lefty: false,
  fontSize: 16,
  tuning: "guitar-standard",
  bpm: 90,
  beats: 4,
  sub: 1,
  accentBeat: true,
  accent: "indigo",
  a4: 440,
  sound: "click",
};

export interface SettingsRepository {
  get(): Settings;
  set(patch: Record<string, unknown>): Settings;
  reset(): void;
}

/** Einstellungen in einem Key-Value-Speicher (localStorage). Unlesbare Daten ergeben die Standardwerte. */
export function createSettingsRepository(
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
): SettingsRepository {
  const get = (): Settings => {
    try {
      const saved: unknown = JSON.parse(storage.getItem(SETTINGS_KEY) ?? "{}");
      const object =
        saved !== null && typeof saved === "object" && !Array.isArray(saved)
          ? (saved as Record<string, unknown>)
          : {};
      return { ...DEFAULT_SETTINGS, ...object };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  };
  return {
    get,
    set(patch) {
      const next = { ...get(), ...patch };
      storage.setItem(SETTINGS_KEY, JSON.stringify(next));
      return next;
    },
    reset: () => storage.removeItem(SETTINGS_KEY),
  };
}
