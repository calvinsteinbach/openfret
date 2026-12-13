export interface RuntimeManager {
  select(modelId: string): Promise<"webgpu" | "wasm">;
  dispose(): Promise<void>;
}
