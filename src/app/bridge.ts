/**
 * Brücke zwischen der bisherigen JavaScript-Oberfläche in public/ und den TypeScript-Modulen in src/.
 * Dieser Einstieg wird zu bundle/core.js gebündelt. Nur was hier exportiert ist, sieht die Oberfläche.
 */
export { isDownbeat } from "../music/rhythm/bar";
export * from "../music";
export { clamp, createId, esc, fmtTime, mb } from "../core/format";
export { makeGrid } from "../music/rhythm/grid";
export * from "../music/rhythm/loop-math";
export * from "../features/player";
export { storage } from "./browser-storage";
export * from "../music/rhythm/meter";
export * from "../audio";
export * from "../ai";
export * from "../features/metronome";
export { createBrowserAudio } from "./browser-audio";
export { createBrowserAi } from "./browser-ai";
export * from "../features/chords";
export * from "../features/tuner";
export * from "../ui";
export * from "../features/songbook";
export * from "../features/settings";
export { createPlayerSystem } from "./player-system";
export { startApp } from "./main";
export type { AppOptions } from "./main";
