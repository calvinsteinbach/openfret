import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Die Oberfläche in public/ importiert ./bundle/core.js, das erst der Build erzeugt. In Tests ist es src/app/bridge.ts.
    alias: [
      {
        find: /^.*\/bundle\/core\.js$/,
        replacement: fileURLToPath(
          new URL("src/app/bridge.ts", import.meta.url),
        ),
      },
    ],
  },
  test: { include: ["tests/**/*.test.{ts,mjs}"] },
});
