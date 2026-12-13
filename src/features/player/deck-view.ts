/**
 * Das Deck: Vollbild-Ansicht mit Wellenform, Transport, Loop-Pult, Cues, Tempo, Grid und gespeicherten Loops.
 * Aus dem Zustand entsteht ein View-Model (html.ts macht daraus das HTML), danach werden die Knöpfe mit den Steuerungen verbunden.
 */
import { $, $$, I, save } from "../../ui";
import { dragMarker, pickMarker } from "../../music/rhythm/loop-math";
import { beatsPerBar, type Grid } from "../../music/rhythm/grid";
import {
  paintOverview,
  paintZoom,
  pal,
  type WaveView,
} from "../../ui/waveform";
import type { BeatDetection } from "./beat-detection";
import { bpmLabel, ft, loopInfo } from "./format";
import type { GridActions } from "./grid-actions";
import {
  deckHtml,
  gridSheetHtml,
  mixerSheetHtml,
  stemsSheetHtml,
  type DeckModel,
  type GridSheetModel,
  type MixerSheetModel,
  type StemsSheetModel,
} from "./html";
import { MIX_KEYS, type Mixer } from "./mixer";
import type { StemControl } from "./stems";
import type { TrackRemoval } from "./tracks";
import type { LoopControls } from "./loops";
import type { PlayerState } from "./state";
import type { TrackData } from "./track-data";

/** Was das Deck von der Wiedergabe braucht. */
export interface DeckEngine {
  cur(): number;
  dur(): number;
  playing(): boolean;
  toggle(): void;
  seek(t: number): void;
  setRate(rate: number): void;
}

export interface NeuralModelInfo {
  label: string;
  bytes: number;
  note: string;
}

export interface DeckViewDeps {
  state: PlayerState;
  engine: DeckEngine;
  grid: Grid;
  data: TrackData;
  loops: LoopControls;
  gridActions: GridActions;
  detection: BeatDetection;
  notify(message: string): void;
  actions: { loadTrack(): void; closed(): void };
  quantOn(): boolean;
  settings: { get(): Record<string, unknown> };
  /** Modelle der neuronalen Erkennung, Größenanzeige und Löschen */
  models: Readonly<Record<string, NeuralModelInfo>>;
  formatBytes(bytes: number): string;
  removeModel(id: string): Promise<void>;
  /** Spurtrennung (optional: fehlt sie, gibt es den Knopf nicht) */
  /** Mixer für getrennte Spuren (optional) */
  mixer?: {
    control: Mixer;
    labels: Readonly<Record<string, string>>;
    maxMinutes: number;
  };
  /** Spur löschen (optional) */
  trackRemoval?: TrackRemoval;
  stems?: {
    control: StemControl;
    label: string;
    size: string;
    note: string;
    maxSeconds: number;
    removeModel(): Promise<void>;
  };
}

type Drag =
  | { k: "grid"; x: number; snap: ReturnType<GridActions["snapshot"]> }
  | { k: "scrub"; x: number; t0: number }
  | { k: "A" | "B" };

export function createDeckView({
  state,
  engine,
  grid,
  data,
  loops,
  gridActions,
  detection,
  notify,
  actions,
  quantOn,
  settings,
  models,
  formatBytes,
  removeModel,
  stems,
  mixer,
  trackRemoval,
}: DeckViewDeps) {
  let deck: HTMLElement | null = null; // das Element des Decks, solange es offen ist
  let gridOpen = false; // Grid-Blatt aufgeklappt
  let stemsOpen = false; // Stems-Blatt aufgeklappt
  let mixerOpen = false; // Mixer-Blatt aufgeklappt
  let gridDrag = false; // Ziehen in der Wellenform verschiebt das Grid
  let lastPaint = 0;
  const q = (sel: string): HTMLElement => $(sel, deck ?? document);
  const qo = (sel: string): HTMLElement | null =>
    deck ? deck.querySelector<HTMLElement>(sel) : null;
  const all = (sel: string): HTMLElement[] => $$(sel, deck ?? document);
  const loopInfoText = (): string =>
    loopInfo({
      a: state.A,
      b: state.B,
      beat: grid.beat(),
      loopOn: state.loopOn,
      rounds: state.rounds,
    });

  // ---------- View-Models ----------
  const selectedModel = (): string =>
    (settings.get()["nnModel"] as string | undefined) || "final0";
  const sheetModel = (): GridSheetModel => {
    const m = data.meta();
    const sel = selectedModel();
    const have = !!state.nnHave[sel];
    const busy = state.nnBusy;
    return {
      hasGrid: grid.hasGrid(),
      dynamic: grid.dyn(),
      beatCount: m.beats ? m.beats.length : 0,
      bpm: m.bpm,
      drag: gridDrag,
      bpb: beatsPerBar(m),
      quant: quantOn(),
      models: Object.entries(models).map(([key, v]) => ({
        key,
        label: v.label,
        size: formatBytes(v.bytes),
        have: !!state.nnHave[key],
        selected: key === sel,
      })),
      busy: !!busy,
      percent: busy ? Math.round(busy.p * 100) : 0,
      have,
      status: busy
        ? `${busy.stage} ${Math.round(busy.p * 100)} %`
        : have
          ? "Bereit, die Erkennung läuft auf dem Gerät"
          : "Dieses neuronale Netz ist noch nicht geladen",
      note: models[sel]?.note ?? "",
    };
  };
  const stemsModel = (): StemsSheetModel => {
    const busy = state.stemBusy;
    const have = state.stemHave;
    const s = stems;
    return {
      label: s?.label ?? "",
      size: s?.size ?? "",
      have,
      busy: !!busy,
      kind: busy?.kind ?? "",
      percent: busy ? Math.round(busy.p * 100) : 0,
      status: busy
        ? `${busy.stage} ${Math.round(busy.p * 100)} %`
        : have
          ? "Bereit, die Trennung läuft auf dem Gerät"
          : "Das Modell ist noch nicht geladen",
      note: s?.note ?? "",
      tooLong: !!s && engine.dur() > s.maxSeconds,
      maxMinutes: s ? Math.round(s.maxSeconds / 60) : 0,
    };
  };
  const mixerModel = (): MixerSheetModel => {
    const lv = mixer?.control.levels();
    return {
      active: !!mixer?.control.isActive(),
      tooLong: !!mixer?.control.tooLong(),
      maxMinutes: mixer?.maxMinutes ?? 0,
      rows: MIX_KEYS.map((k) => ({
        key: k,
        label: mixer?.labels[k] ?? k,
        gain: lv?.[k].gain ?? 1,
        mute: lv?.[k].mute ?? false,
        solo: lv?.[k].solo ?? false,
      })),
    };
  };
  const deckModel = (): DeckModel => {
    const m = data.meta();
    const t = engine.cur();
    const colors = pal().cues;
    return {
      tracks: state.tracks.map((tr) => ({ name: tr.name ?? "" })),
      idx: state.idx,
      showHint: !settings.get()["deckHint"],
      curText: ft(t),
      remText: ft(engine.dur() - t),
      loopInfo: loopInfoText(),
      loopOn: state.loopOn,
      hasIn: state.A != null,
      hasOut: state.B != null,
      canLoop: loops.ready(),
      playing: engine.playing(),
      unit: grid.beat() ? "Beats" : "Sek.",
      cues: m.cues.map((c, i) => ({
        set: c != null,
        text: c != null ? ft(c) : "",
        color: colors[i] ?? "#fff",
      })),
      rate: state.rate,
      train: state.train,
      gap: state.gap,
      bpmText: grid.hasGrid() ? m.bpm.toFixed(1) : "·",
      bpmLabel: bpmLabel({
        auto: m.auto,
        running: !!(state.nnBusy && state.nnBusy.kind === "run"),
      }),
      gridOpen,
      gridSheet: gridOpen ? gridSheetHtml(sheetModel()) : "",
      loops: data
        .loops()
        .map((l) => ({ id: l.id, name: l.name, aText: ft(l.a) })),
      mixerAvailable: !!mixer?.control.available(),
      mixerOpen: mixerOpen && !!mixer?.control.available(),
      mixerSheet: mixerOpen ? mixerSheetHtml(mixerModel()) : "",
      canRemoveTrack: !!trackRemoval?.canRemove(),
      stemsAvailable: !!stems,
      stemsOpen,
      stemsSheet: stemsOpen ? stemsSheetHtml(stemsModel()) : "",
    };
  };

  // ---------- Zeichnen ----------
  const paint = (): void => {
    if (!deck) return;
    const v: WaveView = {
      t: engine.cur(),
      A: state.A,
      B: state.B,
      peaks: state.peaks as Float32Array | null,
      zoom: state.zoom,
      dur: engine.dur(),
      cues: data.meta().cues,
      gridLines: grid.gridLines,
    };
    paintZoom(deck, v);
    paintOverview(deck, v);
  };
  /** Anzeigen nachführen, ohne das Deck neu aufzubauen (Tempo, Loop-Info, Abspielen). */
  const sync = (): void => {
    if (!deck) return;
    const set = (sel: string, fn: (e: HTMLElement) => void): void => {
      const e = qo(sel);
      if (e) fn(e);
    };
    set("#r1", (e) => (e.textContent = (state.rate * 100).toFixed(0) + " %"));
    set("#rg", (e) => ((e as HTMLInputElement).value = String(state.rate)));
    set(".dk-li", (e) => {
      e.textContent = loopInfoText();
      e.classList.toggle("hot", state.loopOn);
    });
    set("#pl", (e) => (e.innerHTML = engine.playing() ? I.pause : I.play));
  };
  /** Einmal pro Bild: Wellenform (höchstens alle 30 ms) und Zeitanzeigen. */
  const update = (t: number): void => {
    if (!deck) return;
    if (!lastPaint || performance.now() - lastPaint > 30) {
      paint();
      lastPaint = performance.now();
    }
    const tm = qo("#dt");
    if (tm) tm.textContent = ft(t);
    const rm = qo("#dr");
    if (rm) rm.textContent = "−" + ft(engine.dur() - t);
  };
  /** Nur Fortschrittsbalken und -text der neuronalen Erkennung. */
  const progress = (): void => {
    if (deck && state.stemBusy) {
      const bar = qo("#stp");
      const tx = qo("#stt");
      const pct = Math.round(state.stemBusy.p * 100);
      if (bar) bar.style.width = pct + "%";
      if (tx) tx.textContent = `${state.stemBusy.stage} ${pct} %`;
    }
    if (!deck || !state.nnBusy) return;
    const bar = qo("#nnp");
    const tx = qo("#nnt");
    const pct = Math.round(state.nnBusy.p * 100);
    if (bar) bar.style.width = pct + "%";
    if (tx) tx.textContent = `${state.nnBusy.stage} ${pct} %`;
  };
  const render = (): void => {
    if (!deck) return;
    deck.innerHTML = deckHtml(deckModel());
    bindHeader();
    bindTransport();
    bindLoopPad();
    bindGrid();
    bindStems();
    bindMixer();
    bindCues();
    bindSavedLoops();
    bindWaveforms();
    paint();
  };

  // ---------- Öffnen und Schließen ----------
  const open = (): void => {
    if (deck) return;
    deck = document.createElement("div");
    deck.className = "deck";
    document.body.appendChild(deck);
    document.body.classList.add("deck-open");
    render();
  };
  const close = (): void => {
    if (deck) {
      deck.remove();
      deck = null;
    }
    document.body.classList.remove("deck-open");
    actions.closed();
  };
  const isOpen = (): boolean => !!deck;

  // ---------- Bedienung ----------
  function bindHeader(): void {
    const hx = qo("#hx");
    if (hx)
      hx.onclick = () => {
        save({ deckHint: true });
        render();
      };
    q("#dx").onclick = close;
    const dsel = qo("#dsel");
    if (dsel)
      dsel.onchange = (e) => {
        state.idx = +(e.target as HTMLSelectElement).value;
        actions.loadTrack();
        render();
      };
  }
  function bindTransport(): void {
    q("#pl").onclick = () => {
      engine.toggle();
      sync();
    };
    q("#cue").onclick = () =>
      engine.seek(state.loopOn && loops.ready() ? (state.A ?? 0) : 0);
    q("#bk5").onclick = () => engine.seek(engine.cur() - 5);
    q("#fw5").onclick = () => engine.seek(engine.cur() + 5);
    q("#zi").onclick = () => {
      state.zoom = Math.max(2, state.zoom / 1.6);
    };
    q("#zo").onclick = () => {
      state.zoom = Math.min(40, state.zoom * 1.6);
    };
  }
  function bindLoopPad(): void {
    q("#in").onclick = loops.loopIn;
    q("#out").onclick = loops.loopOut;
    q("#rl").onclick = loops.reloop;
    q("#hf").onclick = () => loops.resize(0.5);
    q("#dbl").onclick = () => loops.resize(2);
    all("[data-al]").forEach(
      (x) => (x.onclick = () => loops.autoLoop(+(x.dataset["al"] ?? 0))),
    );
    q("#rg").oninput = (e) => {
      state.train = false;
      engine.setRate(+(e.target as HTMLInputElement).value);
    };
    q("#r1").onclick = () => {
      state.train = false;
      engine.setRate(1);
    };
    q("#tr").onclick = () => {
      state.train = !state.train;
      if (state.train && state.rate >= 1) {
        engine.setRate(0.7);
        notify("Training startet bei 70 %");
      }
      render();
    };
    q("#gp").onchange = (e) => {
      state.gap = +(e.target as HTMLSelectElement).value;
    };
  }
  function bindGrid(): void {
    q("#tap").onclick = gridActions.tap;
    q("#grid").onclick = gridActions.oneHere;
    q("#gedit").onclick = () => {
      gridOpen = !gridOpen;
      render();
    };
    if (gridOpen) bindGridSheet();
  }
  function bindMixer(): void {
    const mxedit = qo("#mxedit");
    if (mxedit && mixer) {
      mxedit.onclick = () => {
        mixerOpen = !mixerOpen;
        render();
      };
      if (mixerOpen) {
        const ctl = mixer.control;
        q("#mxx").onclick = () => {
          mixerOpen = false;
          render();
        };
        const mxs = qo("#mxs");
        if (mxs) mxs.onclick = () => void ctl.enable();
        const mxo = qo("#mxo");
        if (mxo) mxo.onclick = () => void ctl.disable();
        const mxr = qo("#mxr");
        if (mxr)
          mxr.onclick = () => {
            ctl.reset();
            render();
          };
        all("[data-mg]").forEach(
          (x) =>
            (x.oninput = (e) =>
              ctl.setGain(
                x.dataset["mg"] as (typeof MIX_KEYS)[number],
                +(e.target as HTMLInputElement).value,
              )),
        );
        all("[data-mm]").forEach(
          (x) =>
            (x.onclick = () => {
              ctl.toggleMute(x.dataset["mm"] as (typeof MIX_KEYS)[number]);
              render();
            }),
        );
        all("[data-ms]").forEach(
          (x) =>
            (x.onclick = () => {
              ctl.toggleSolo(x.dataset["ms"] as (typeof MIX_KEYS)[number]);
              render();
            }),
        );
      }
    }
    const dtr = qo("#dtr");
    if (dtr && trackRemoval)
      dtr.onclick = async () => {
        if (
          !confirm(
            "Diese Spur vom Gerät löschen? Das lässt sich nicht rückgängig machen.",
          )
        )
          return;
        await mixer?.control.disable(false);
        if (await trackRemoval.removeCurrent()) render();
      };
  }
  function bindStems(): void {
    const open = qo("#stedit");
    if (!open || !stems) return;
    open.onclick = () => {
      stemsOpen = !stemsOpen;
      if (stemsOpen) void stems.control.refresh();
      render();
    };
    if (!stemsOpen) return;
    q("#stx").onclick = () => {
      stemsOpen = false;
      render();
    };
    const stl = qo("#stl");
    if (stl) stl.onclick = () => void stems.control.download();
    const str = qo("#str");
    if (str) str.onclick = () => void stems.control.run();
    const stc = qo("#stc");
    if (stc) stc.onclick = () => state.stemBusy?.cancel();
    const std = qo("#std");
    if (std)
      std.onclick = async () => {
        if (
          !confirm(
            `${stems.label} vom Gerät löschen? Du kannst es später neu laden.`,
          )
        )
          return;
        await stems.removeModel();
        state.stemHave = false;
        render();
      };
  }
  function bindGridSheet(): void {
    q("#gx").onclick = () => {
      gridOpen = false;
      gridDrag = false;
      render();
    };
    all("[data-bpm]").forEach(
      (x) => (x.onclick = () => gridActions.nudgeBpm(+(x.dataset["bpm"] ?? 0))),
    );
    all("[data-sh]").forEach(
      (x) => (x.onclick = () => gridActions.shift(+(x.dataset["sh"] ?? 0))),
    );
    q("#gh").onclick = () => gridActions.scaleBpm(0.5);
    q("#gd").onclick = () => gridActions.scaleBpm(2);
    q("#tap2").onclick = gridActions.tap;
    q("#gb").onclick = gridActions.beatHere;
    q("#g1").onclick = gridActions.oneHereInSheet;
    q("#gdrag").onclick = () => {
      gridDrag = !gridDrag;
      render();
      if (gridDrag) notify("In der Wellenform ziehen verschiebt das Grid");
    };
    all("[data-bpb]").forEach(
      (x) =>
        (x.onclick = () =>
          gridActions.setBeatsPerBar(+(x.dataset["bpb"] ?? 4))),
    );
    q("#gcl").onclick = () => void detection.reanalyse(gridActions.reset);
    q("#gdel").onclick = gridActions.clear;
    q("#gq").onclick = () => {
      save({ quant: !quantOn() });
      render();
    };
    all("[data-nm]").forEach(
      (x) =>
        (x.onclick = () => {
          save({ nnModel: x.dataset["nm"] });
          render();
        }),
    );
    const nnl = qo("#nnl");
    if (nnl) nnl.onclick = () => void detection.download(selectedModel());
    const nnr = qo("#nnr");
    if (nnr) nnr.onclick = () => void detection.runNn(selectedModel());
    const nnd = qo("#nnd");
    if (nnd)
      nnd.onclick = async () => {
        const id = selectedModel();
        if (
          !confirm(
            `${models[id]?.label ?? id} vom Gerät löschen? Du kannst es später neu laden.`,
          )
        )
          return;
        await removeModel(id);
        state.nnHave[id] = false;
        render();
      };
    const nnc = qo("#nnc");
    if (nnc) nnc.onclick = () => state.nnBusy?.cancel();
  }
  function bindCues(): void {
    // tippen = setzen oder springen, halten = löschen
    all("[data-cue]").forEach((x) => {
      const i = +(x.dataset["cue"] ?? 0);
      let timer: ReturnType<typeof setTimeout> | undefined;
      let long = false;
      x.onpointerdown = () => {
        long = false;
        timer = setTimeout(() => {
          long = true;
          loops.clearCue(i);
        }, 600);
      };
      x.onpointerup =
        x.onpointerleave =
        x.onpointercancel =
          () => clearTimeout(timer);
      x.onclick = () => {
        if (long) return;
        if (loops.cueIsSet(i)) loops.jumpToCue(i);
        else loops.setCue(i);
      };
    });
  }
  function bindSavedLoops(): void {
    q("#sv").onclick = async () => {
      if (!loops.ready()) return notify("Erst IN und OUT setzen");
      const name = (
        prompt("Name für diesen Loop", `Loop ${data.loops().length + 1}`) || ""
      ).trim();
      if (!name) return;
      await loops.saveLoop(name);
    };
    all("[data-l]").forEach(
      (x) => (x.onclick = () => loops.recallLoop(x.dataset["l"] ?? "")),
    );
    all("[data-x]").forEach(
      (x) => (x.onclick = () => loops.deleteLoop(x.dataset["x"] ?? "")),
    );
  }
  function bindWaveforms(): void {
    // Zoom-Wellenform: ziehen = spulen, Loop-Marken nahe am Finger = verschieben (beim Grid-Ziehen: das Grid)
    const wz = q("#wz");
    let drag: Drag | null = null;
    const pxPerSec = (): number =>
      wz.getBoundingClientRect().width / state.zoom;
    const timeAt = (e: PointerEvent): number => {
      const r = wz.getBoundingClientRect();
      return engine.cur() + (e.clientX - r.left - r.width / 2) / pxPerSec();
    };
    wz.style.touchAction = "none";
    wz.classList.toggle("grid-drag", gridDrag);
    wz.onpointerdown = (e) => {
      wz.setPointerCapture(e.pointerId);
      if (gridDrag) {
        drag = { k: "grid", x: e.clientX, snap: gridActions.snapshot() };
        return;
      }
      const kind = pickMarker({
        t: timeAt(e),
        a: state.A,
        b: state.B,
        pxPerSec: pxPerSec(),
      });
      drag = kind
        ? { k: kind }
        : { k: "scrub", x: e.clientX, t0: engine.cur() };
    };
    wz.onpointermove = (e) => {
      if (!drag) return;
      if (drag.k === "grid")
        gridActions.dragFrom(drag.snap, (e.clientX - drag.x) / pxPerSec());
      else if (drag.k === "scrub")
        engine.seek(drag.t0 - (e.clientX - drag.x) / pxPerSec());
      else
        loops.setMarkers(
          dragMarker({
            kind: drag.k,
            t: grid.qnt(timeAt(e)),
            a: state.A,
            b: state.B,
            dur: engine.dur(),
          }),
        );
    };
    wz.onpointerup = wz.onpointercancel = () => {
      const k = drag && drag.k;
      drag = null;
      if (k === "grid") gridActions.dragEnded();
      else if (k === "A" || k === "B") loops.markersSettled();
    };
    // Übersicht: tippen oder ziehen springt
    const wo = q("#wo");
    let down = false;
    const seekTo = (e: PointerEvent): void => {
      const r = wo.getBoundingClientRect();
      engine.seek(((e.clientX - r.left) / r.width) * engine.dur());
    };
    wo.style.touchAction = "none";
    wo.onpointerdown = (e) => {
      down = true;
      wo.setPointerCapture(e.pointerId);
      seekTo(e);
    };
    wo.onpointermove = (e) => {
      if (down) seekTo(e);
    };
    wo.onpointerup = wo.onpointercancel = () => {
      down = false;
    };
  }

  return { open, close, isOpen, render, sync, update, paint, progress };
}
export type DeckView = ReturnType<typeof createDeckView>;
