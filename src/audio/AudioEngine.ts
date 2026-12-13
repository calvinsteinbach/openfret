import type { Mixer } from "./Mixer";
import type { Transport } from "./Transport";
import type { Track } from "./Track";
export interface AudioEngine {
  readonly mixer: Mixer;
  readonly transport: Transport;
  load(tracks: readonly Track[], signal: AbortSignal): Promise<void>;
  dispose(): Promise<void>;
}
