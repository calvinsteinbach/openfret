export function capabilities() {
  return {
    audioWorklet: typeof AudioWorkletNode !== "undefined",
    isolated: globalThis.crossOriginIsolated === true,
  };
}
