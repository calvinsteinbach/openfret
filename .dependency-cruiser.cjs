const layers = {
  core: [],
  music: ["core"],
  ui: ["core"],
  audio: ["music", "core"],
  ai: ["core", "music"],
  storage: ["core"],
  workers: ["core", "music"],
  features: ["core", "music", "ui"],
  app: ["core", "music", "ui", "features", "audio", "storage", "workers", "ai"],
};
module.exports = {
  forbidden: [
    { name: "cycles", severity: "error", from: {}, to: { circular: true } },
    {
      name: "legacy",
      severity: "error",
      from: { path: "^src/" },
      to: { path: "^public/" },
    },
    ...Object.entries(layers).map(([layer, allowed]) => ({
      name: "imports-" + layer,
      severity: "error",
      from: { path: "^src/" + layer + "/" },
      to: {
        path: "^src/",
        pathNot: "^src/(" + [layer, ...allowed].join("|") + ")/",
      },
    })),
  ],
  options: {
    tsPreCompilationDeps: true,
    doNotFollow: { path: "node_modules" },
  },
};
