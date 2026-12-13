export interface AIEngine<Input, Output> {
  run(
    input: Input,
    options: { signal: AbortSignal; onProgress: (fraction: number) => void },
  ): Promise<Output>;
  dispose(): Promise<void>;
}
