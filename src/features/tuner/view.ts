/**
 * Stimmgerät als Effektpedal: Fußschalter schaltet das Mikrofon, der Drehregler wählt Polyphonic oder Chromatic,
 * der kleine Taster wechselt im Chromatic-Modus zwischen Nadel und Strobe. Die Anzeige zeichnet live ins Fenster.
 */
import { noteName } from "../../music";
import {
  $,
  $opt,
  S,
  esc,
  keepAwake,
  main,
  onLeave,
  save,
  setTop,
} from "../../ui";
import { centsFrom, createTuneHold, pickGoal } from "./display";
import {
  PEDAL_ASPECT,
  PEDAL_HITS,
  createPedal,
  fraction,
  type PedalState,
  type Rect,
} from "./device";
import { approach, clamp } from "./motion";
import { createPolyScene } from "./scene-poly";
import { createSingleScene } from "./scene-single";
import { TUNINGS, nameToMidi } from "./tunings";

/** Messwert einer Saite im polyphonen Modus. */
export interface StringMeasure {
  cents: number;
  seen: number;
  live: boolean;
}
interface Starter {
  start(): Promise<void>;
  stop(): void;
}

export interface TunerViewDeps {
  audio: {
    ac(): { state: string };
    createChromaticTuner(
      onPitch: (midi: number | null, rms: number) => void,
      getFreqs?: () => readonly number[],
    ): Starter;
    createPolyphonicTuner(
      getFreqs: () => readonly number[],
      onFrame: (state: StringMeasure[]) => void,
    ): Starter;
  };
}

const tuningNotes = (id: string): readonly string[] => {
  const t = (TUNINGS as Record<string, readonly [string, readonly string[]]>)[
    id
  ];
  return t ? t[1] : TUNINGS["guitar-standard"][1];
};

/** Unsichtbare Bedienfläche über einem Teil des Pedals, in Prozent der Pedalgröße */
const hitStyle = (r: Rect): string => {
  const [x0, y0, x1, y1] = fraction(r);
  return `left:${x0 * 100}%;top:${y0 * 100}%;width:${(x1 - x0) * 100}%;height:${(y1 - y0) * 100}%`;
};

const buzz = (ms: number): void => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* keine Vibration */
  }
};

export function createTunerView({ audio }: TunerViewDeps) {
  return async function viewTuner(): Promise<void> {
    setTop(`<h1>Stimmen</h1>`);
    const tun = Object.hasOwn(TUNINGS, S.tuning) ? S.tuning : "guitar-standard";
    main.innerHTML = `<div style="margin-top:14px"><select class="inp" id="tu" aria-label="Stimmung">${Object.entries(
      TUNINGS,
    )
      .map(
        ([k, [l]]) =>
          `<option value="${k}"${k === tun ? " selected" : ""}>${esc(l)}</option>`,
      )
      .join("")}</select></div>
    <div class="tuner" id="tn">
      <div class="pedal" id="pd">
        <canvas id="pcv" role="img" aria-label="Stimmpedal mit LED-Anzeige"></canvas>
        <button class="hit" id="kn" role="switch" aria-checked="false" style="${hitStyle(PEDAL_HITS.knob)}"></button>
        <button class="hit" id="vb" style="${hitStyle(PEDAL_HITS.button)}"></button>
        <button class="hit" id="ft" aria-pressed="false" style="${hitStyle(PEDAL_HITS.foot)}"></button>
      </div>
      <div class="hz num poly" id="pst">Alle Saiten zusammen anschlagen</div>
      <div class="hz num single" id="hz">Eine Saite anschlagen</div>
      <p class="help">Fußschalter: Mikrofon an und aus. Drehregler: Polyphonic oder Chromatic. Taster VIEW: Nadel oder Strobe. Das Mikrofon wird nur hier benutzt.</p>
    </div>`;
    const off = 12 * Math.log2(440 / S.a4);
    const currentTuning = (): string => $<HTMLSelectElement>("#tu").value;
    const notesNow = (): readonly string[] => tuningNotes(currentTuning());
    let tuner: Starter | null = null;
    const canPoly = (): boolean => notesNow().length >= 2;
    const modeNow = (): "poly" | "single" =>
      canPoly() && S["tunerMode"] !== "single" ? "poly" : "single";
    const viewNow = (): "needle" | "strobe" =>
      S["tunerView"] === "strobe" ? "strobe" : "needle";
    const freqsNow = (): number[] =>
      notesNow().map((n) => S.a4 * Math.pow(2, (nameToMidi(n) - 69) / 12));
    const label = (m: number): string =>
      noteName(m % 12, { german: S.german, flat: false });

    // ---------- Pedal: Zustand der beweglichen Teile ----------
    const pedal = createPedal();
    const ps: PedalState = {
      mode: modeNow() === "single" ? 1 : 0,
      foot: 0,
      button: 0,
      mic: 0,
      needle: 0,
      strobe: 0,
    };
    let footDown = false;
    let buttonDown = false;
    let power = 0; // Anzeige an (Mikrofon läuft)

    // ---------- Polyphonic: eine LED-Säule pro Saite ----------
    let lastSt: StringMeasure[] = [];
    const polyOk: boolean[] = [];
    const polyHold: ReturnType<typeof createTuneHold>[] = [];
    let polyScene = createPolyScene();

    // ---------- Chromatic: Punktmatrix und LED-Zeile oder Strobe ----------
    let sNote: number | null = null;
    let sCents = 0;
    let sSeen = 0;
    let sRms = 0;
    const sHold = createTuneHold(250);
    let singleScene = createSingleScene();
    const noteLabel = (
      m: number | null,
    ): { letter: string; acc: string; octave: number } | null => {
      if (m == null) return null;
      const nm = label(m);
      const acc = nm.length > 1 ? (/[#♯]/.test(nm[1] ?? "") ? "#" : "b") : "";
      return { letter: nm[0] ?? "", acc, octave: Math.floor(m / 12) - 1 };
    };

    const fitCanvas = (
      cv: HTMLCanvasElement,
    ): { g: CanvasRenderingContext2D; w: number; h: number } | null => {
      const w = cv.clientWidth || 320;
      const h = Math.round(w * PEDAL_ASPECT);
      const d = Math.min(2, window.devicePixelRatio || 1);
      cv.style.height = h + "px";
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
        cv.width = Math.round(w * d);
        cv.height = Math.round(h * d);
      }
      const g = cv.getContext("2d");
      if (!g) return null;
      g.setTransform(d, 0, 0, d, 0, 0);
      return { g, w, h };
    };
    /** Pedal so groß wie möglich, aber der Fußschalter soll ohne Scrollen sichtbar bleiben. */
    const sizePedal = (): void => {
      const pd = $opt("#pd");
      const tn = $opt("#tn");
      if (!pd || !tn) return;
      const fit = (window.innerHeight - 170) / PEDAL_ASPECT;
      pd.style.width =
        Math.round(Math.min(tn.clientWidth || 360, 440, Math.max(270, fit))) +
        "px";
    };

    const drawOff = (g: CanvasRenderingContext2D, w: number, h: number) => {
      const a = 1 - power;
      if (a <= 0.01) return;
      g.fillStyle = `rgba(1,1,2,${0.86 * a})`;
      g.fillRect(0, 0, w, h);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = `rgba(255,120,60,${0.5 * a})`;
      g.font = `700 ${Math.round(w * 0.07)}px ui-monospace,monospace`;
      g.fillText("MIC OFF", w / 2, h * 0.44);
      g.fillStyle = `rgba(255,255,255,${0.32 * a})`;
      g.font = `600 ${Math.round(w * 0.04)}px system-ui,sans-serif`;
      g.fillText("Fußschalter drücken", w / 2, h * 0.6);
    };

    let sAnim = 0;
    let sT0 = 0;
    const frame = (t: number): void => {
      sAnim = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (t - (sT0 || t)) / 1000);
      sT0 = t;
      const cv = $opt<HTMLCanvasElement>("#pcv");
      if (!cv) return;
      const f = fitCanvas(cv);
      if (!f) return;
      const now = performance.now();
      // Regler dreht mechanisch gleichmäßig, Schalter und LEDs folgen schnell
      const goal = modeNow() === "single" ? 1 : 0;
      ps.mode =
        goal > ps.mode
          ? Math.min(goal, ps.mode + dt / 0.22)
          : Math.max(goal, ps.mode - dt / 0.22);
      ps.foot = approach(ps.foot, footDown ? 1 : 0, 40, dt);
      ps.button = approach(ps.button, buttonDown ? 1 : 0, 40, dt);
      ps.mic = approach(ps.mic, tuner ? 1 : 0, 25, dt);
      const single = ps.mode >= 0.5;
      ps.needle = approach(
        ps.needle,
        single && viewNow() === "needle" ? 1 : 0,
        25,
        dt,
      );
      ps.strobe = approach(
        ps.strobe,
        single && viewNow() === "strobe" ? 1 : 0,
        25,
        dt,
      );
      power = approach(power, tuner ? 1 : 0, tuner ? 10 : 6, dt);
      // Beim Umschalten geht die Anzeige kurz aus, während der Regler über die Mitte dreht
      const blank = 1 - clamp(Math.abs(ps.mode - 0.5) * 2.6, 0, 1);
      if (single) {
        const present = sNote != null && now - sSeen < 450;
        singleScene.update(dt, {
          note: noteLabel(sNote),
          cents: sCents,
          present,
          level: sRms,
          ok: sHold.update(sCents, present, now), // erst nach kurzer Haltezeit grün, bleibt grün bis 5,5 Cent
          strobe: viewNow() === "strobe",
        });
      } else
        polyScene.update(
          dt,
          notesNow().map((_, i) => {
            const x = lastSt[i];
            return x
              ? { cents: x.cents, live: x.live, age: now - x.seen }
              : { cents: 0, live: false, age: Infinity };
          }),
          polyOk,
        );
      pedal.draw(f.g, f.w, f.h, ps, (g, iw, ih) => {
        if (single) singleScene.draw(g, iw, ih);
        else polyScene.draw(g, iw, ih);
        if (blank > 0.01) {
          g.fillStyle = `rgba(1,1,2,${blank})`;
          g.fillRect(0, 0, iw, ih);
        }
        drawOff(g, iw, ih);
      });
    };

    // ---------- Bedienung ----------
    const updateControls = (): void => {
      const md = modeNow();
      $("#tn").dataset["mode"] = md;
      const kn = $("#kn");
      kn.setAttribute("aria-checked", md === "single" ? "true" : "false");
      kn.setAttribute(
        "aria-label",
        `Drehregler Modus: ${md === "single" ? "Chromatic" : "Polyphonic"}. An heißt Chromatic, Pfeiltasten drehen.`,
      );
      if (canPoly()) kn.removeAttribute("aria-disabled");
      else kn.setAttribute("aria-disabled", "true");
      const vb = $("#vb");
      vb.setAttribute(
        "aria-label",
        `Taster VIEW: Anzeige ${viewNow() === "strobe" ? "Strobe" : "Nadel"}. Drücken wechselt zwischen Nadel und Strobe.`,
      );
      vb.setAttribute(
        "aria-pressed",
        viewNow() === "strobe" ? "true" : "false",
      );
      const ft = $("#ft");
      ft.setAttribute("aria-pressed", tuner ? "true" : "false");
      ft.setAttribute(
        "aria-label",
        tuner
          ? "Fußschalter: Mikrofon ausschalten"
          : "Fußschalter: Mikrofon einschalten",
      );
    };
    const setupPoly = (): void => {
      polyScene.setLabels(notesNow().map((n) => label(nameToMidi(n))));
      lastSt = [];
    };
    const onPoly = (st: StringMeasure[]): void => {
      lastSt = st;
      st.forEach((x, i) => {
        const h = (polyHold[i] ??= createTuneHold(350));
        polyOk[i] = h.update(x.cents, x.live, performance.now());
      });
      const all = st.length > 0 && st.every((x, i) => x.live && polyOk[i]);
      $("#pst").textContent = all
        ? "Alle Saiten gestimmt ✓"
        : st.some((x) => x.live)
          ? "Rot: noch nicht gestimmt. Höher heißt zu hoch."
          : "Alle Saiten zusammen anschlagen";
      $("#pst").style.color = all ? "var(--os-color-success)" : "";
    };
    const hz = $("#hz");
    const onPitch = (midi: number | null, rms: number): void => {
      if (midi == null) return;
      sSeen = performance.now();
      sRms = rms || 0;
      const m = midi + off; // auf A4=440 normiert
      const goal = pickGoal(m, notesNow().map(nameToMidi));
      const cents = centsFrom(m, goal);
      const hzv = S.a4 * Math.pow(2, (m - 69) / 12);
      sNote = goal;
      sCents = cents;
      hz.textContent = `${hzv.toFixed(1)} Hz · ${cents > 0 ? "+" : ""}${Math.round(cents)} Cent`;
    };
    const startTuner = async (): Promise<void> => {
      const t =
        modeNow() === "poly"
          ? audio.createPolyphonicTuner(freqsNow, onPoly)
          : audio.createChromaticTuner(onPitch, freqsNow);
      tuner = t;
      try {
        await t.start();
      } catch (e) {
        if (tuner === t) tuner = null;
        throw e;
      }
      // neu einschalten: Einschaltlauf der Anzeige
      polyScene = createPolyScene();
      singleScene = createSingleScene();
      setupPoly();
      updateControls();
      void keepAwake(true);
    };
    const stopTuner = (): void => {
      tuner?.stop();
      tuner = null;
      updateControls();
      void keepAwake(false);
    };
    const showMicError = (): void => {
      $("#pst").textContent = hz.textContent =
        "Kein Zugriff aufs Mikrofon. Bitte in den Einstellungen des Browsers erlauben.";
    };
    const restartTuner = async (): Promise<void> => {
      if (!tuner) return;
      stopTuner();
      try {
        await startTuner();
      } catch {
        updateControls();
      }
    };
    const setMode = (md: "poly" | "single"): void => {
      if (!canPoly() || md === modeNow()) return;
      save({ tunerMode: md });
      buzz(8);
      updateControls();
      if (md === "poly") setupPoly();
      void restartTuner();
    };

    // Fußschalter: Mikrofon direkt aus dem Fingertipp starten (iOS gibt Ton und Mikrofon nur nach einer Geste frei)
    const ft = $("#ft");
    ft.onpointerdown = () => (footDown = true);
    ft.onpointerup =
      ft.onpointercancel =
      ft.onpointerleave =
        () => (footDown = false);
    ft.onkeydown = (e) => {
      if (e.key === " " || e.key === "Enter") footDown = true;
    };
    ft.onkeyup = () => (footDown = false);
    ft.onclick = async () => {
      buzz(15);
      footDown = false;
      ps.foot = 1; // auch bei Tastatur sichtbar durchtreten
      if (tuner) {
        stopTuner();
        return;
      }
      try {
        await startTuner();
      } catch {
        updateControls();
        showMicError();
      }
    };

    // Drehregler: Tippen oder Enter schaltet um, Ziehen nach rechts/links wählt, Pfeiltasten drehen
    const kn = $("#kn");
    let drag: { x: number; moved: boolean } | null = null;
    kn.onpointerdown = (e) => {
      drag = { x: e.clientX, moved: false };
      kn.setPointerCapture(e.pointerId);
    };
    kn.onpointermove = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) < 10) return;
      drag.moved = true;
      setMode(dx > 0 ? "single" : "poly");
    };
    kn.onpointerup = kn.onpointercancel = () => {
      setTimeout(() => (drag = null), 0);
    };
    kn.onclick = () => {
      if (drag?.moved) return;
      setMode(modeNow() === "poly" ? "single" : "poly");
    };
    kn.onkeydown = (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowUp") setMode("single");
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") setMode("poly");
      else return;
      e.preventDefault();
    };

    // Taster VIEW: Nadel oder Strobe
    const vb = $("#vb");
    vb.onpointerdown = () => (buttonDown = true);
    vb.onpointerup =
      vb.onpointercancel =
      vb.onpointerleave =
        () => (buttonDown = false);
    vb.onclick = () => {
      buzz(8);
      ps.button = 1;
      save({ tunerView: viewNow() === "strobe" ? "needle" : "strobe" });
      updateControls();
    };

    $<HTMLSelectElement>("#tu").onchange = (e) => {
      save({ tuning: (e.target as HTMLSelectElement).value });
      setupPoly();
      updateControls();
      void restartTuner();
    };

    sizePedal();
    window.addEventListener("resize", sizePedal);
    setupPoly();
    updateControls();
    sAnim = requestAnimationFrame(frame);
    // Mikrofon startet sofort (nach der einmaligen Freigabe). Verweigert iOS den Start ohne Fingertipp, bleibt der
    // Fußschalter bereit.
    setTimeout(async () => {
      if (tuner || !$opt("#ft")) return;
      try {
        await startTuner();
        if (audio.ac().state !== "running") stopTuner();
      } catch {
        tuner = null;
        if ($opt("#ft")) updateControls();
      }
    }, 0);
    onLeave(() => {
      tuner?.stop();
      tuner = null;
      cancelAnimationFrame(sAnim);
      window.removeEventListener("resize", sizePedal);
      void keepAwake(false);
    });
  };
}
