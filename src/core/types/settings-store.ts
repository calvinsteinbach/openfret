import type { Settings } from "./storage";

/** Was die Oberfläche von der Einstellungsablage braucht (umgesetzt in storage). */
export interface SettingsStore {
  get(): Settings;
  set(patch: Record<string, unknown>): Settings;
}
