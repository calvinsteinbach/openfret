import type { AppState } from "./store";
import { capabilities } from "./capabilities";
export function bootstrap() {
  const state: AppState = { route: "songbook", activeTrackId: null };
  return { state, capabilities: capabilities() };
}
