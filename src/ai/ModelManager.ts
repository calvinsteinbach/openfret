export interface ModelManager {
  ensureInstalled(
    id: string,
    version: string,
    signal: AbortSignal,
  ): Promise<void>;
  remove(id: string, version: string): Promise<void>;
}
