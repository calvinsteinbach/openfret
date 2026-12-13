// Baut das TypeScript-Bundle nach build/bundle: den Hauptteil (core.js, ES-Modul) und die beiden Web Worker
// (klassische Skripte im IIFE-Format, weil der Beat-This!-Worker die ONNX-Laufzeit per importScripts lädt).
import { build } from 'vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = p => path.join(root, p);
const common = { configFile: false, root, publicDir: false, logLevel: 'warn' };
const lib = (entryFile, name, format, empty) => ({
  ...common,
  build: { target: 'es2022', outDir: 'build/bundle', emptyOutDir: empty, minify: false, sourcemap: false,
    lib: { entry: entry(entryFile), formats: [format], name: 'OpenFretWorker', fileName: () => name } },
});

await build(lib('src/app/bridge.ts', 'core.js', 'es', true));
await build(lib('src/audio/worklets/beats.worker.ts', 'beats-worker.js', 'iife', false));
await build(lib('src/ai/workers/beat-this.worker.ts', 'beat-this-worker.js', 'iife', false));
await build(lib('src/ai/workers/stems.worker.ts', 'stems-worker.js', 'iife', false));
console.log('Bundle fertig: build/bundle/core.js, beats-worker.js, beat-this-worker.js, stems-worker.js');
