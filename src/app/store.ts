import type { Route } from "./router";
export interface AppState {
  readonly route: Route;
  readonly activeTrackId: string | null;
}
