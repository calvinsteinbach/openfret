/** Metronom: die Ansicht. Regeln stehen in model.ts, HTML in html.ts, der Ablauf in controller.ts. */
import { meterInfo } from "../../music/rhythm/meter";
import {
  $,
  $$,
  $opt,
  S,
  keepAwake,
  main,
  onLeave,
  save,
  setTop,
  sheet,
} from "../../ui";
import { createController, type MetronomeEngine } from "./controller";
import { createHoldRepeat } from "./hold-repeat";
import {
  metronomeHtml,
  pulseLabel,
  signatureSheetHtml,
  tempoLines,
} from "./html";
import { accentsOf, groupsOf, type Action, type SavedMetronome } from "./model";

/** Was die Ansicht vom Taktgeber (Metronome in src/audio) braucht: Ablauf plus die Rückmeldungen. */
export interface ViewEngine extends MetronomeEngine {
  onBeat:
    | ((
        pulse: number,
        info: { bar: number; counting: boolean; muted: boolean; level: number },
      ) => void)
    | null;
  onBar: ((bar: number, counting: boolean) => void) | null;
  onBpm: ((bpm: number) => void) | null;
}

export interface MetronomeViewDeps {
  createEngine(): ViewEngine;
  audioClock: { unlock(): void; now(): number };
}

const setText = (sel: string, v: string | number): void => {
  const e = $opt(sel);
  if (e) e.textContent = String(v);
};
const setHtml = (sel: string, v: string): void => {
  const e = $opt(sel);
  if (e) e.innerHTML = v;
};
const markOn = (sel: string, isOn: (v: string) => boolean): void =>
  $$(sel + " button").forEach((b) =>
    b.classList.toggle("on", isOn(b.dataset["v"] ?? "")),
  );

export function createMetronomeView({
  createEngine,
  audioClock,
}: MetronomeViewDeps) {
  let engine: ViewEngine | null = null; // der Taktgeber läuft beim Verlassen der Ansicht weiter, bis Stopp gedrückt wird

  return async function viewMetronome(): Promise<void> {
    setTop(`<h1>Metronom</h1>`);
    const eng = (engine = engine || createEngine());
    const ctl = createController({
      engine: eng,
      load: () => S as unknown as SavedMetronome,
      save,
      audioClock,
      keepAwake: (on) => void keepAwake(on),
      now: () => performance.now(),
    });

    /** Tempo, Schlageinheit und Tempobezeichnung anzeigen (auch für das vom Trainer geänderte Tempo) */
    const showTempo = (bpm: number): void => {
      const { num, den } = ctl.settings();
      const lines = tempoLines(bpm, num, den);
      setHtml("#mu", lines.unit);
      setHtml("#bn", lines.name);
      setText("#bpm", bpm);
      const slider = $opt<HTMLInputElement>("#sl");
      if (slider) slider.value = String(bpm);
    };
    const render = (): void => {
      const sy = scrollY;
      const ms = ctl.settings();
      main.innerHTML = metronomeHtml({
        ms,
        groups: groupsOf(ms),
        accents: accentsOf(ms),
        groupOptions: meterInfo(ms.num, ms.den).options as
          number[][] | undefined,
        running: ctl.running(),
        again: !!main.querySelector(".metro"),
      });
      window.scrollTo(0, sy);
      showTempo(ms.bpm);
    };
    const changeBpm = (v: number): void =>
      showTempo(ctl.dispatch({ type: "bpm", value: v }).bpm);
    const apply = (action: Action): void => void ctl.dispatch(action);
    const applyAndRender = (action: Action): void => {
      apply(action);
      render();
    };

    // ---- Anzeige vom Taktgeber: leuchtender Schlag und Takt-Zähler ----
    const setStatus = (txt: string): void => setText("#mst", txt);
    eng.onBeat = (p, info) => {
      const b = $$("#bt .mp")[p];
      if (b) {
        b.classList.add("lit");
        setTimeout(() => b.classList.remove("lit"), 120);
      }
      const bt = $opt("#bt");
      if (bt) bt.classList.toggle("silent", !!info.muted); // stummer Takt: gedimmt, der Takt läuft sichtbar weiter
      setStatus(
        info.counting
          ? `Vorzähler · Schlag ${p + 1}`
          : `Takt ${info.bar + 1} · Schlag ${p + 1}${info.muted ? " · stumm" : ""}`,
      );
    };
    eng.onBpm = showTempo;

    // ---- Bedienung ----
    const hold = createHoldRepeat<number>({
      onStep: (d) => changeBpm(ctl.settings().bpm + d),
    });
    const editBpm = (): void => {
      const button = $("#bpm");
      const input = document.createElement("input");
      Object.assign(input, {
        type: "number",
        inputMode: "numeric",
        className: "bpm num bpmin",
        value: String(ctl.settings().bpm),
        min: "20",
        max: "300",
      });
      button.replaceWith(input);
      input.focus();
      input.select();
      const finish = (ok: boolean): void => {
        if (ok && input.value) changeBpm(+input.value);
        render();
      };
      input.onblur = () => finish(true);
      input.onkeydown = (ev) => {
        if (ev.key === "Enter" || ev.key === "Escape") {
          input.onblur = null;
          finish(ev.key === "Enter");
        }
      };
    };
    const openSignatureSheet = (): void => {
      sheet(signatureSheetHtml(ctl.settings()), (el, close) => {
        const choose = (action: Action): void => {
          apply(action);
          close();
          render();
        };
        $$("[data-sg]", el).forEach(
          (b) =>
            (b.onclick = () => {
              const [num = 4, den = 4] = (b.dataset["sg"] ?? "")
                .split("/")
                .map(Number);
              choose({ type: "signature", num, den });
            }),
        );
        $$("[data-st]", el).forEach(
          (b) =>
            (b.onclick = () =>
              choose({
                type: "beats",
                delta: (b.dataset["st"] ?? "").endsWith("+") ? 1 : -1,
              })),
        );
        $$("#sd button", el).forEach(
          (b) =>
            (b.onclick = () =>
              choose({
                type: "signature",
                num: ctl.settings().num,
                den: +(b.dataset["d"] ?? 4),
              })),
        );
      });
    };
    const cycleAccent = (pulse: HTMLElement): void => {
      const i = +(pulse.dataset["p"] ?? 0);
      apply({ type: "accent", index: i });
      const level = ctl.accents()[i] ?? 0;
      pulse.className = `mp l${level}`;
      pulse.setAttribute("aria-label", pulseLabel(i, level));
    };
    const chooseSubdivision = (el: HTMLElement): void => {
      const v = el.dataset["v"] === "sw" ? "sw" : +(el.dataset["v"] ?? 1);
      apply({ type: "subdivision", value: v });
      const ms = ctl.settings();
      markOn("#sb", (x) =>
        x === "sw" ? ms.swing : !ms.swing && +x === ms.sub,
      );
    };
    const chooseCountIn = (el: HTMLElement): void => {
      apply({ type: "countIn", value: +(el.dataset["v"] ?? 0) });
      markOn("#ci", (x) => +x === ctl.settings().countIn);
    };
    const toggleRun = (): void => {
      if (!ctl.toggleRun()) {
        setStatus("");
        showTempo(ctl.settings().bpm);
      }
      $("#ss").textContent = ctl.running() ? "Stopp" : "Start";
    };
    const stepper = (el: HTMLElement): void => {
      const st = el.dataset["st"] ?? "";
      applyAndRender({
        type: "step",
        id: st.slice(0, -1),
        dir: st.endsWith("+") ? 1 : -1,
      });
    };
    const tapTempo = (): void => {
      const bpm = ctl.tap();
      if (bpm !== null) showTempo(bpm);
    };

    // Die erste passende Zeile gewinnt: [Auswahl, Handler(Element)]
    const CLICKS: readonly (readonly [string, (el: HTMLElement) => void])[] = [
      [
        "[data-d]",
        (el) => {
          if (!hold.consumeRepeated())
            changeBpm(ctl.settings().bpm + +(el.dataset["d"] ?? 0));
        },
      ],
      [".mp", cycleAccent],
      [
        "[data-g]",
        (el) =>
          applyAndRender({
            type: "groups",
            groups: (el.dataset["g"] ?? "").split("+").map(Number),
          }),
      ],
      ["#sb [data-v]", chooseSubdivision],
      ["#ci [data-v]", chooseCountIn],
      ["#ss", toggleRun],
      ["#tap", tapTempo],
      ["#ts", openSignatureSheet],
      ["#trs", () => applyAndRender({ type: "toggleTrainer" })],
      ["#mus", () => applyAndRender({ type: "toggleMute" })],
      ["[data-st]", stepper],
      ["#bpm", editBpm],
    ];
    main.onclick = (e) => {
      for (const [selector, handler] of CLICKS) {
        const el = (e.target as HTMLElement).closest<HTMLElement>(selector);
        if (el) return handler(el);
      }
    };
    main.onpointerdown = (e) => {
      const d = (e.target as HTMLElement).closest<HTMLElement>("[data-d]");
      if (d) hold.start(+(d.dataset["d"] ?? 0));
    };
    main.onpointerup = main.onpointercancel = main.onpointerleave = hold.stop;
    main.oninput = (e) => {
      const t = e.target as HTMLInputElement;
      if (t.id === "sl") changeBpm(+t.value);
      if (t.id === "vo") apply({ type: "volume", value: +t.value });
    };
    main.onchange = (e) => {
      const t = e.target as HTMLSelectElement;
      if (t.id === "so") {
        apply({ type: "sound", value: t.value });
        ctl.previewSound();
      }
    };

    render();
    ctl.apply();
    onLeave(() => {
      hold.stop();
      eng.onBeat = eng.onBar = eng.onBpm = null;
    });
  };
}
