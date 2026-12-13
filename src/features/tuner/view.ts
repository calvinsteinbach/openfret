/**
 * Stimmgerät als Effektpedal: Der Fußschalter schaltet das Mikrofon. Der linke Drehregler wählt Polyphonic oder
 * Chromatic, der rechte die Stimmung (eine Raste je Stimmung, nach Instrument gruppiert; Tippen = nächste Raste,
 * Ziehen = drehen). Der Taster in der Mitte wechselt im Chromatic-Modus zwischen Nadel und Strobe. Die Anzeige
 * zeichnet live ins Fenster, oben steht die Stimmung.
 */
import { noteName } from "../../music";
import { $, $opt, S, keepAwake, main, onLeave, save, setTop } from "../../ui";
import { centsFrom, createTuneHold, pickGoal } from "./display";
import {
  KNOB_CENTERS,
  PEDAL_ASPECT,
  PEDAL_HITS,
  extraFor,
  pedalHeight,
  TUNING_ANGLES,
  createPedal,
  fraction,
  type PedalState,
  type Rect,
} from "./device";
import { approach, clamp } from "./motion";
import { createPolyScene } from "./scene-poly";
import { createSingleScene } from "./scene-single";
import {
  TUNINGS,
  TUNING_IDS,
  nameToMidi,
  stepInstrument,
  stepTuning,
  type TuningId,
} from "./tunings";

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

const tuningNotes = (id: TuningId): readonly string[] => TUNINGS[id][1];
/** Name der Stimmung für die LED-Schrift im Display */
const tuningTitle = (id: TuningId): string =>
  TUNINGS[id][0]
    .toUpperCase()
    .replace("CHROMATISCH (ALLE TÖNE)", "CHROMATISCH");

/** Dauer einer Drehung des Reglers von Anschlag zu Anschlag */
const TURN_S = 0.18;
const easeInOut = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** Unsichtbare Bedienfläche über einem Teil des Pedals, in Prozent der Pedalgröße */
const hitStyle = (r: Rect, extra = 0): string => {
  const [x0, y0, x1, y1] = fraction(r, extra);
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
    main.innerHTML = `<div class="tuner" id="tn">
      <div class="pedal" id="pd">
        <canvas id="pcv" role="img" aria-label="Stimmpedal mit LED-Anzeige"></canvas>
        <button class="hit knob" id="kn" role="switch" aria-checked="false" style="${hitStyle(PEDAL_HITS.knob)}"></button>
        <button class="hit" id="vb" style="${hitStyle(PEDAL_HITS.button)}"></button>
        <button class="hit knob" id="tk" role="slider" aria-label="Stimmung" aria-valuemin="1" aria-valuemax="${TUNING_IDS.length}" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown PageUp PageDown Home End" style="${hitStyle(PEDAL_HITS.tuning)}"></button>
        <button class="hit" id="ft" aria-pressed="false" style="${hitStyle(PEDAL_HITS.foot)}"></button>
      </div>
      <p class="sr" id="st" role="status"></p>
    </div>`;
    const off = 12 * Math.log2(440 / S.a4);
    let tuningId: TuningId = Object.hasOwn(TUNINGS, S.tuning)
      ? (S.tuning as TuningId)
      : "guitar-standard";
    const notesNow = (): readonly string[] => tuningNotes(tuningId);
    let tuningFlash = 0; // Sekunden, solange der Name groß im Display steht
    let micError = false;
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
      tuning: TUNING_ANGLES[TUNING_IDS.indexOf(tuningId)] ?? 0,
      foot: 0,
      button: 0,
      mic: 0,
      needle: 0,
      strobe: 0,
    };
    let footDown = false;
    /** Zielwinkel des Stimmungs-Reglers; beim Ziehen folgt er dem Finger, sonst rastet er ein */
    let tuningGoal = ps.tuning;
    let tuningDrag = false;
    let turn = { from: ps.mode, to: ps.mode, t: 1 }; // Drehbewegung des Reglers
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
      const h = Math.round(pedalHeight(w, extra));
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
    /**
     * Pedal so groß wie möglich, aber ganz sichtbar: Es passt in die Breite und in die Höhe zwischen Überschrift und
     * Tab-Leiste (sichtbarer Bildschirmbereich, Safe Area über den unteren Innenabstand der Seite).
     */
    let extra = 0;
    const sizePedal = (): void => {
      const pd = $opt("#pd");
      const tn = $opt("#tn");
      if (!pd || !tn) return;
      pd.style.transform = "";
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const top = pd.getBoundingClientRect().top + window.scrollY;
      const below =
        parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
      const h = vh - top - below - 18; // etwas Luft, sonst rollt die Seite um Rundungspixel
      const w = Math.min(
        tn.clientWidth || 360,
        440,
        Math.max(240, h / PEDAL_ASPECT),
      );
      pd.style.width = Math.floor(w) + "px";
      // Höhe übrig: Pedal (Display) strecken statt Leerraum darunter
      extra = extraFor(Math.floor(w), h);
      // Pedal mittig zwischen Überschrift und Tab-Leiste: den Raum bis zur Leiste gleich auf oben und unten verteilen
      const tabsTop =
        document.querySelector("nav.tabs")?.getBoundingClientRect().top ?? vh;
      const free =
        tabsTop - 8 - top + window.scrollY - pedalHeight(Math.floor(w), extra);
      pd.style.transform = `translateY(${Math.max(0, Math.floor(free / 2))}px)`; // verschiebt nur, vergrößert die Seite nicht
      const ids = {
        kn: "knob",
        vb: "button",
        tk: "tuning",
        ft: "foot",
      } as const;
      for (const [id, key] of Object.entries(ids))
        $(`#${id}`).setAttribute("style", hitStyle(PEDAL_HITS[key], extra));
    };

    const drawOff = (
      g: CanvasRenderingContext2D,
      w: number,
      h: number,
      strip: number,
    ) => {
      const a = 1 - power;
      if (a <= 0.01) return;
      g.fillStyle = `rgba(1,1,2,${0.86 * a})`;
      g.fillRect(0, strip, w, h - strip); // die Stimmung oben bleibt lesbar
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = `rgba(255,120,60,${0.5 * a})`;
      g.font = `700 ${Math.round(w * 0.07)}px ui-monospace,monospace`;
      g.fillText(micError ? "KEIN MIKROFON" : "MIC OFF", w / 2, h * 0.5);
      g.fillStyle = `rgba(255,255,255,${0.32 * a})`;
      g.font = `600 ${Math.round(w * 0.04)}px system-ui,sans-serif`;
      g.fillText(
        micError
          ? "Im Browser erlauben, dann Fußschalter"
          : "Fußschalter MIC drücken",
        w / 2,
        h * 0.66,
      );
    };
    /** Stimmung als LED-Schrift oben im Display; nach einem Wechsel kurz groß über der Anzeige */
    const drawTuning = (
      g: CanvasRenderingContext2D,
      w: number,
      h: number,
      strip: number,
    ): void => {
      const name = tuningTitle(tuningId);
      const mono = (px: number, weight = 700): string =>
        `${weight} ${Math.round(px)}px ui-monospace,monospace`;
      g.textBaseline = "middle";
      g.textAlign = "center";
      // Schrift bleibt immer in normalen Proportionen: zu lang heißt kleiner, und wenn das nicht reicht, Lauftext
      const room = w * 0.94;
      let size = strip * 0.56;
      g.font = mono(size);
      let tw = g.measureText(name).width;
      if (tw > room) {
        size = Math.max(strip * 0.42, (size * room) / tw);
        g.font = mono(size);
        tw = g.measureText(name).width;
      }
      g.fillStyle = "rgba(255,170,70,.78)";
      g.shadowColor = "rgba(255,140,40,.6)";
      g.shadowBlur = strip * 0.3;
      if (tw <= room) g.fillText(name, w / 2, strip * 0.58);
      else {
        // ruhiger Lauftext: Pause am Anfang, langsam durchlaufen, Pause am Ende
        const over = tw - room;
        const speed = 28; // px pro Sekunde
        const cycle = 1.6 + over / speed + 1.2;
        const t = (performance.now() / 1000) % cycle;
        const x = -clamp((t - 1.6) * speed, 0, over);
        g.textAlign = "left";
        g.fillText(name, (w - room) / 2 + x, strip * 0.58);
        g.textAlign = "center";
      }
      g.shadowBlur = 0;
      if (tuningFlash <= 0) return;
      const a = clamp(tuningFlash / 0.35, 0, 1);
      g.fillStyle = `rgba(1,1,2,${0.88 * a})`;
      g.fillRect(0, strip, w, h - strip);
      // groß: an Leerzeichen umbrechen, höchstens drei Zeilen; passt ein Wort nicht, wird alles gleichmäßig kleiner
      const words = name.split(" ");
      let big = h * 0.15;
      let lines: string[] = [];
      for (let tries = 0; tries < 12; tries++, big *= 0.9) {
        g.font = mono(big, 800);
        lines = [];
        for (const word of words) {
          const last = lines[lines.length - 1];
          if (last && g.measureText(last + " " + word).width <= w * 0.9)
            lines[lines.length - 1] = last + " " + word;
          else lines.push(word);
        }
        if (
          lines.length <= 3 &&
          lines.every((l) => g.measureText(l).width <= w * 0.9)
        )
          break;
      }
      g.fillStyle = `rgba(255,170,70,${a})`;
      g.shadowColor = `rgba(255,140,40,${0.7 * a})`;
      g.shadowBlur = big * 0.35;
      const lh = big * 1.25;
      const y0 = strip + (h - strip) / 2 - ((lines.length - 1) * lh) / 2;
      lines.forEach((l, k) => g.fillText(l, w / 2, y0 + k * lh));
      g.shadowBlur = 0;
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
      if (goal !== turn.to) turn = { from: ps.mode, to: goal, t: 0 };
      turn.t = Math.min(1, turn.t + dt / TURN_S);
      ps.mode = turn.from + (turn.to - turn.from) * easeInOut(turn.t);
      ps.foot = approach(ps.foot, footDown ? 1 : 0, 40, dt);
      ps.tuning = tuningDrag
        ? tuningGoal
        : approach(ps.tuning, tuningGoal, 22, dt);
      tuningFlash = Math.max(0, tuningFlash - dt);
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
      // Beim Umschalten geht die Anzeige nur ganz kurz aus, während der Regler über die Mitte dreht (rund 50 ms)
      const blank = 1 - clamp(Math.abs(ps.mode - 0.5) * 6, 0, 1);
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
        // oben ein schmaler Streifen für die Stimmung, darunter die Anzeige
        const strip = Math.round(ih * 0.12);
        g.save();
        g.translate(0, strip);
        if (single) singleScene.draw(g, iw, ih - strip);
        else polyScene.draw(g, iw, ih - strip);
        g.restore();
        if (blank > 0.01) {
          g.fillStyle = `rgba(1,1,2,${blank})`;
          g.fillRect(0, strip, iw, ih - strip);
        }
        drawOff(g, iw, ih, strip);
        drawTuning(g, iw, ih, strip);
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
      const tk = $("#tk");
      tk.setAttribute(
        "aria-valuenow",
        String(TUNING_IDS.indexOf(tuningId) + 1),
      );
      tk.setAttribute("aria-valuetext", TUNINGS[tuningId][0]);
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
      if (all && !wasAll) announce("Alle Saiten gestimmt");
      wasAll = all;
    };
    let wasAll = false;
    /** Ansage für Screenreader (unsichtbar); die Werte stehen im Display */
    const announce = (text: string): void => {
      const st = $opt("#st");
      if (st) st.textContent = text;
    };
    const onPitch = (midi: number | null, rms: number): void => {
      if (midi == null) return;
      sSeen = performance.now();
      sRms = rms || 0;
      const m = midi + off; // auf A4=440 normiert
      const goal = pickGoal(m, notesNow().map(nameToMidi));
      sNote = goal;
      sCents = centsFrom(m, goal);
    };
    const startTuner = async (fresh = true): Promise<void> => {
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
      // neu einschalten: Einschaltlauf der Anzeige (beim Umschalten nicht, die Anzeige läuft einfach weiter)
      if (fresh) {
        polyScene = createPolyScene();
        singleScene = createSingleScene();
      }
      setupPoly();
      micError = false;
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
      micError = true;
      announce(
        "Kein Zugriff aufs Mikrofon. Bitte in den Einstellungen des Browsers erlauben.",
      );
    };
    /** Anderes Stimmgerät oder andere Saiten: altes Gerät aus, neues sofort an. Das Mikrofon bleibt dabei offen. */
    const restartTuner = async (): Promise<void> => {
      if (!tuner) return;
      tuner.stop();
      try {
        await startTuner(false);
      } catch {
        tuner = null;
        updateControls();
        void keepAwake(false);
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

    // Stimmungs-Regler: eine Raste je Stimmung. Tippen = nächste Raste (nach der letzten zurück zur ersten),
    // Ziehen dreht den Knopf um seine Mitte und wählt dabei laufend die nächste Raste, beim Loslassen rastet er ein.
    // Tastatur: Pfeile = Stimmung, Bild auf/ab = Instrument, Pos1/Ende = erste/letzte.
    const setTuning = (id: TuningId): void => {
      tuningGoal = TUNING_ANGLES[TUNING_IDS.indexOf(id)] ?? 0;
      if (id === tuningId) return;
      buzz(8);
      tuningId = id;
      save({ tuning: id });
      tuningFlash = 1.4;
      setupPoly();
      updateControls();
      announce(TUNINGS[id][0]);
      void restartTuner();
    };
    const A_MIN = TUNING_ANGLES[0]!;
    const A_MAX = TUNING_ANGLES[TUNING_ANGLES.length - 1]!;
    const nearestDetent = (a: number): TuningId => {
      let best = 0;
      TUNING_ANGLES.forEach((d, i) => {
        if (Math.abs(d - a) < Math.abs(TUNING_ANGLES[best]! - a)) best = i;
      });
      return TUNING_IDS[best]!;
    };
    /** Winkel des Fingers um die Reglermitte (0 = oben, im Uhrzeigersinn), oder null zu nah an der Mitte */
    const fingerAngle = (e: PointerEvent): number | null => {
      const r = $("#pcv").getBoundingClientRect();
      const [c0, c1] = KNOB_CENTERS.tuning;
      const [fx, fy] = fraction([c0, c1, c0, c1], extra);
      const dx = e.clientX - (r.left + fx * r.width);
      const dy = e.clientY - (r.top + fy * r.height);
      if (Math.hypot(dx, dy) < 10) return null;
      return (Math.atan2(dx, -dy) * 180) / Math.PI;
    };
    const tk = $("#tk");
    let tdrag: { x: number; y: number; moved: boolean; off: number } | null =
      null;
    tk.onpointerdown = (e) => {
      const a = fingerAngle(e);
      // der Knopf dreht relativ zum Griffpunkt, springt also nicht unter den Finger
      tdrag = {
        x: e.clientX,
        y: e.clientY,
        moved: false,
        off: (a ?? 0) - ps.tuning,
      };
      try {
        tk.setPointerCapture(e.pointerId);
      } catch {
        /* Zeiger schon weg */
      }
    };
    tk.onpointermove = (e) => {
      if (!tdrag) return;
      if (
        !tdrag.moved &&
        Math.hypot(e.clientX - tdrag.x, e.clientY - tdrag.y) < 8
      )
        return;
      const a = fingerAngle(e);
      if (a == null) return;
      if (!tdrag.moved) {
        tdrag.moved = true;
        tdrag.off = a - ps.tuning;
      }
      let v = a - tdrag.off;
      // über die Lücke unten hinweg nicht umspringen: am Anschlag bleiben, der näher am bisherigen Winkel liegt
      v = ((((v - ps.tuning + 180) % 360) + 360) % 360) - 180 + ps.tuning;
      v = clamp(v, A_MIN, A_MAX);
      tuningDrag = true;
      tuningGoal = v;
      const id = nearestDetent(v);
      if (id !== tuningId) setTuning(id);
      tuningGoal = v;
    };
    tk.onpointerup = tk.onpointercancel = () => {
      tuningDrag = false;
      tuningGoal = TUNING_ANGLES[TUNING_IDS.indexOf(tuningId)] ?? 0;
      setTimeout(() => (tdrag = null), 0);
    };
    tk.onclick = () => {
      if (tdrag?.moved) return;
      setTuning(stepTuning(tuningId));
    };
    tk.onkeydown = (e) => {
      const go: Record<string, () => TuningId> = {
        ArrowRight: () => stepTuning(tuningId, 1),
        ArrowUp: () => stepTuning(tuningId, 1),
        ArrowLeft: () => stepTuning(tuningId, -1),
        ArrowDown: () => stepTuning(tuningId, -1),
        PageUp: () => stepInstrument(tuningId, 1),
        PageDown: () => stepInstrument(tuningId, -1),
        Home: () => TUNING_IDS[0]!,
        End: () => TUNING_IDS[TUNING_IDS.length - 1]!,
      };
      const f = go[e.key];
      if (!f) return;
      e.preventDefault();
      setTuning(f());
    };

    // Scroll-Sperre: das Pedal füllt den Bildschirm, die Seite soll weder scrollen noch am Rand federn (iOS)
    const root = document.documentElement;
    root.classList.add("of-noscroll");
    const noMove = (e: TouchEvent): void => {
      if (e.cancelable && e.touches.length < 2) e.preventDefault();
    };
    document.addEventListener("touchmove", noMove, { passive: false });
    window.scrollTo(0, 0);

    sizePedal();
    window.addEventListener("resize", sizePedal);
    window.visualViewport?.addEventListener("resize", sizePedal);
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
      root.classList.remove("of-noscroll");
      document.removeEventListener("touchmove", noMove);
      window.removeEventListener("resize", sizePedal);
      window.visualViewport?.removeEventListener("resize", sizePedal);
      void keepAwake(false);
    });
  };
}
