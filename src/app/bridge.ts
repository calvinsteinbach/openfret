/**
 * Brücke zwischen der bisherigen JavaScript-Oberfläche in public/ und den TypeScript-Modulen in src/.
 * Dieser Einstieg wird zu bundle/core.js gebündelt. Nur was hier exportiert ist, sieht die Oberfläche.
 */
export { isDownbeat } from "../music/rhythm/bar";
export * from "../music";
