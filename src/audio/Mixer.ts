export interface Mixer {
  setGain(trackId: string, linearGain: number): void;
  setPan(trackId: string, pan: number): void;
  setMuted(trackId: string, muted: boolean): void;
  setSolo(trackId: string, solo: boolean): void;
}
