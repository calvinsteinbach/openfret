export interface Recorder {
  start(stream: MediaStream): Promise<void>;
  stop(): Promise<Blob>;
  cancel(): void;
}
