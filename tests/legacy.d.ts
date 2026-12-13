/** Typen für noch nicht migrierte JavaScript-Dateien, soweit Tests sie lesen. */
declare module "*/engine-scenario.mjs" {
  export function runScenario(
    createEngine: (deps: never) => unknown,
    options: { timers: { advance(ms: number): Promise<unknown> } },
  ): Promise<unknown[]>;
}
