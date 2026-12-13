import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const entry = fileURLToPath(new URL("src/app/bridge.ts", import.meta.url));

/** Im Entwicklungsserver liefert /bundle/core.js direkt den TypeScript-Einstieg aus, so wie der Build es später als Bundle tut. */
function devBundle(): Plugin {
  return {
    name: "openfret-dev-bundle",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url?.split("?")[0] === "/bundle/core.js")
          req.url = "/@fs/" + entry.replace(/^\/+/, "");
        next();
      });
    },
  };
}

export default defineConfig(({ command }) => ({
  root: command === "serve" ? "public" : ".",
  publicDir: false,
  base: "./",
  plugins: [devBundle()],
  server: { fs: { allow: ["."] } },
  build: {
    target: "es2022",
    outDir: "build/bundle",
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
    lib: { entry, formats: ["es"], fileName: () => "core.js" },
  },
}));
