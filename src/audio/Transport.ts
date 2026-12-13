export interface Transport {
  readonly positionSeconds: number;
  readonly durationSeconds: number;
  play(): Promise<void>;
  pause(): void;
  stop(): void;
  seek(seconds: number): void;
  setTempo(factor: number): void;
  setPitch(semitones: number): void;
  setLoop(startSeconds: number, endSeconds: number): void;
  clearLoop(): void;
}
