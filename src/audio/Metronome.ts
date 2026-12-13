export interface Metronome {
  start(bpm: number, beatsPerBar: number): void;
  stop(): void;
}
