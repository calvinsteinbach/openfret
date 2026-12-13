/** Typen für JavaScript-Hilfsdateien der Tests. */
declare module "*/engine-scenario.mjs" {
  export function runScenario(
    createEngine: (deps: never) => unknown,
    options: { timers: { advance(ms: number): Promise<unknown> } },
  ): Promise<unknown[]>;
}
