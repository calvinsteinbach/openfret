/** Stimmgerät: polyphon und chromatisch, Nadel und Strobe. */
import { noteName } from "../../music";
import {
  $,
  $$,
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
import { createDevice } from "./device";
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
    audioMode(type: "playback" | "play-and-record"): void;
    refTone(midi: number): unknown;
    warm(): unknown;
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

export function createTunerView({ audio }: TunerViewDeps) {
  return async function viewTuner(): Promise<void> {
    audio.warm(); // Gitarrenaufnahmen für den Referenzton im Hintergrund laden
    setTop(`<h1>Stimmen</h1>`);
    const tun = Object.hasOwn(TUNINGS, S.tuning) ? S.tuning : "guitar-standard";
    main.innerHTML = `<div style="margin-top:14px"><select class="inp" id="tu">${Object.entries(
      TUNINGS,
    )
      .map(
        ([k, [l]]) =>
          `<option value="${k}"${k === tun ? " selected" : ""}>${esc(l)}</option>`,
      )
      .join("")}</select></div>
    <div class="tuner" id="tn">
      <div class="seg" id="tm" style="margin:12px auto 0;max-width:320px"><button data-m="poly">Polyphonic</button><button data-m="single">Chromatic</button></div>
      <div class="pt poly" id="ptw"><canvas id="pcv" aria-label="Polyphonic-Anzeige: eine schwingende Saite pro Spalte, der Punkt oben bedeutet zu hoch, unten zu tief"></canvas></div>
      <div class="poly" id="py"></div>
      <div class="hz num poly" id="pst" style="margin-top:10px">Alle Saiten zusammen anschlagen</div>
      <div class="seg single" id="tv" style="margin:10px auto 0;max-width:260px"><button data-v="needle">Nadel</button><button data-v="strobe">Strobe</button></div>
      <div class="pt single" id="pts"><canvas id="pcs" aria-label="Stimmgerät: Zifferblatt mit Nadel und Notenname, die Nadel zeigt nach rechts bei zu hohem und nach links bei zu tiefem Ton"></canvas></div>
      <div class="hz num single" id="hz">Mikrofon starten und eine Saite anschlagen</div>
      <div class="strings single" id="ss"></div>
      <button class="btn pri big" id="go" style="margin-top:12px">Mikrofon starten</button>
      <p class="help" style="margin-top:8px">Saite antippen spielt den Zielton. Das Mikrofon wird nur hier benutzt.</p>
    </div>`;
    const off = 12 * Math.log2(440 / S.a4);
    let target: number | null = null;
    const currentTuning = (): string => $<HTMLSelectElement>("#tu").value;
    const notesNow = (): readonly string[] => tuningNotes(currentTuning());
    const drawStrings = (): void => {
      const notes = notesNow();
      $("#ss").style.gridTemplateColumns =
        `repeat(${Math.max(1, notes.length)},1fr)`;
      $("#ss").innerHTML = notes
        .map((n, i) => {
          const m = nameToMidi(n);
          return `<button data-m="${m}" data-i="${i}">${esc(noteName(m % 12, { german: S.german, flat: false }))}<small>${n}</small></button>`;
        })
        .join("");
    };
    drawStrings();
    let tuner: Starter | null = null;
    const modeNow = (): "poly" | "single" =>
      notesNow().length >= 2 && S["tunerMode"] !== "single" ? "poly" : "single";
    const freqsNow = (): number[] =>
      notesNow().map((n) => S.a4 * Math.pow(2, (nameToMidi(n) - 69) / 12));

    // ---------- Polyphonic: pro Saite eine schwingende Saite mit Punkt ----------
    let lastSt: StringMeasure[] = [];
    const polyOk: boolean[] = [];
    const polyScene = createPolyScene();
    const polyDevice = createDevice("OPENFRET", "POLYPHONIC TUNER", () => ({
      marginX: 8,
      top: 44,
      bottom: 10,
    }));
    const singleDevice = createDevice("OPENFRET", "CHROMATIC TUNER", (w) => ({
      marginX: w * 0.05,
      top: w * 0.13,
      bottom: w * 0.04,
    }));
    const fitCanvas = (
      cv: HTMLCanvasElement,
      heightFor: (w: number) => number,
    ): { g: CanvasRenderingContext2D; w: number; h: number } | null => {
      const w = cv.clientWidth || 320;
      const h = heightFor(w);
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
    const drawMatrix = (dt: number): void => {
      const cv = $opt<HTMLCanvasElement>("#pcv");
      if (!cv) return;
      const f = fitCanvas(cv, (w) =>
        Math.round(Math.min(330, Math.max(250, w * 0.76))),
      );
      if (!f) return;
      const py = $opt("#py");
      if (py) {
        py.style.maxWidth = "420px";
        py.style.margin = "0 auto";
        py.style.width = f.w + "px";
        py.style.padding = "0";
        py.style.gap = "0";
      }
      const now = performance.now();
      polyScene.update(
        dt,
        lastSt.map((x) => ({
          cents: x.cents,
          live: x.live,
          age: now - x.seen,
        })),
        polyOk,
      );
      polyDevice.draw(f.g, f.w, f.h, (g, iw, ih) => polyScene.draw(g, iw, ih));
    };
    const drawPoly = (): void => {
      const nt = notesNow();
      $("#py").style.gridTemplateColumns =
        `repeat(${Math.max(1, nt.length)},1fr)`;
      $("#py").innerHTML = nt
        .map((n, i) => {
          const m = nameToMidi(n);
          return `<div class="pcol" data-i="${i}"><button class="pn" data-m="${m}">${esc(noteName(m % 12, { german: S.german, flat: false }))}<small>${n}</small></button><div class="pc num">·</div></div>`;
        })
        .join("");
      lastSt = [];
    };

    // ---------- Chromatic: Zifferblatt mit Federnadel oder Strobe-Ringen ----------
    let sNote: number | null = null;
    let sCents = 0;
    let sSeen = 0;
    let sRms = 0;
    let sOk = false;
    const sHold = createTuneHold(250);
    const polyHold: ReturnType<typeof createTuneHold>[] = [];
    let sAnim = 0;
    let sT0 = 0;
    const singleScene = createSingleScene();
    const noteLabel = (
      m: number | null,
    ): { letter: string; acc: string; octave: number } | null => {
      if (m == null) return null;
      const nm = noteName(m % 12, { german: S.german, flat: false });
      const acc = nm.length > 1 ? (/[#♯]/.test(nm[1] ?? "") ? "#" : "b") : "";
      return { letter: nm[0] ?? "", acc, octave: Math.floor(m / 12) - 1 };
    };
    const drawSingle = (dt: number): void => {
      const cv = $opt<HTMLCanvasElement>("#pcs");
      if (!cv) return;
      const f = fitCanvas(cv, singleScene.heightFor);
      if (!f) return;
      const present = sNote != null && performance.now() - sSeen < 450;
      sOk = sHold.update(sCents, present, performance.now()); // erst nach kurzer Haltezeit grün, bleibt grün bis 5,5 Cent
      singleScene.update(dt, {
        note: noteLabel(sNote),
        cents: sCents,
        present,
        level: sRms,
        ok: sOk,
        strobe: S["tunerView"] === "strobe",
      });
      singleDevice.draw(f.g, f.w, f.h, (g, iw, ih) =>
        singleScene.draw(g, iw, ih),
      );
    };
    const frame = (t: number): void => {
      sAnim = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (t - (sT0 || t)) / 1000);
      sT0 = t;
      const tn = $opt("#tn");
      if (!tn) return;
      if (tn.dataset["mode"] === "poly") drawMatrix(dt);
      else drawSingle(dt);
    };

    const applyMode = (): void => {
      const md = modeNow();
      $("#tn").dataset["mode"] = md;
      $$("#tm button").forEach((b) =>
        b.classList.toggle("on", b.dataset["m"] === md),
      );
      $("#tm").style.display = notesNow().length >= 2 ? "" : "none";
      if (md === "poly") drawPoly();
    };
    const onPoly = (st: StringMeasure[]): void => {
      lastSt = st;
      st.forEach((x, i) => {
        const h = (polyHold[i] ??= createTuneHold(350));
        polyOk[i] = h.update(x.cents, x.live, performance.now());
      });
      const cols = $$("#py .pcol");
      let all = st.length > 0;
      st.forEach((x, i) => {
        const c = cols[i];
        if (!c) return;
        const ok = polyOk[i] === true;
        c.className =
          "pcol" +
          (x.live
            ? ok
              ? " ok"
              : Math.abs(x.cents) <= 15
                ? " near"
                : " far"
            : "");
        $(".pc", c).textContent = x.live
          ? (x.cents > 0 ? "+" : "") + Math.round(x.cents)
          : "·";
        if (!(x.live && ok)) all = false;
      });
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
      const goal = pickGoal(m, notesNow().map(nameToMidi), target);
      const cents = centsFrom(m, goal);
      const hzv = S.a4 * Math.pow(2, (m - 69) / 12);
      sNote = goal;
      sCents = cents;
      hz.textContent = `${hzv.toFixed(1)} Hz · ${cents > 0 ? "+" : ""}${Math.round(cents)} Cent`;
      $$("#ss button").forEach((b) =>
        b.classList.toggle(
          "on",
          +(b.dataset["m"] ?? 0) === goal && Math.abs(cents) <= 5,
        ),
      );
    };
    const startTuner = async (): Promise<void> => {
      tuner =
        modeNow() === "poly"
          ? audio.createPolyphonicTuner(freqsNow, onPoly)
          : audio.createChromaticTuner(onPitch, freqsNow);
      await tuner.start();
      $("#go").textContent = "Stoppen";
      void keepAwake(true);
    };
    const restartTuner = async (): Promise<void> => {
      if (!tuner) return;
      tuner.stop();
      tuner = null;
      try {
        await startTuner();
      } catch {
        $("#go").textContent = "Mikrofon starten";
      }
    };
    $("#tm").onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-m]");
      if (!b) return;
      save({ tunerMode: b.dataset["m"] });
      applyMode();
      void restartTuner();
    };
    $<HTMLSelectElement>("#tu").onchange = (e) => {
      save({ tuning: (e.target as HTMLSelectElement).value });
      target = null;
      drawStrings();
      applyMode();
      void restartTuner();
    };
    // Referenzton: Während das Mikrofon läuft, schickt iOS den Ton an die Ohrmuschel wie bei einem Anruf. Deshalb pausiert
    // das Mikrofon für die Dauer des Tons und startet danach wieder.
    let refT: ReturnType<typeof setTimeout> | undefined;
    const playRef = (midi: number): void => {
      const was = !!tuner;
      if (tuner) {
        tuner.stop();
        tuner = null;
        void keepAwake(false);
        $("#go").textContent = "Mikrofon starten";
      }
      audio.audioMode("playback");
      audio.ac();
      audio.refTone(midi);
      clearTimeout(refT);
      if (was)
        refT = setTimeout(async () => {
          if (!tuner && $opt("#go")) {
            try {
              await startTuner();
            } catch {
              /* Mikrofon nicht verfügbar: Knopf bleibt bereit */
            }
          }
        }, 3800);
    };
    $("#py").onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>(".pn");
      if (b) playRef(+(b.dataset["m"] ?? 0) - off);
    };
    applyMode();
    $("#ss").onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-m]");
      if (!b) return;
      target = +(b.dataset["m"] ?? 0);
      $$("#ss button").forEach((x) => x.classList.toggle("hit", x === b));
      playRef(target - off);
    };
    const drawTv = (): void =>
      $$("#tv button").forEach((b) =>
        b.classList.toggle(
          "on",
          b.dataset["v"] === (S["tunerView"] || "needle"),
        ),
      );
    $("#tv").onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-v]");
      if (!b) return;
      save({ tunerView: b.dataset["v"] });
      drawTv();
    };
    drawTv();
    sAnim = requestAnimationFrame(frame);
    $("#go").onclick = async () => {
      if (tuner) {
        tuner.stop();
        tuner = null;
        $("#go").textContent = "Mikrofon starten";
        void keepAwake(false);
        return;
      }
      try {
        await startTuner();
      } catch {
        tuner = null;
        $("#pst").textContent = hz.textContent =
          "Kein Zugriff aufs Mikrofon. Bitte in den Einstellungen des Browsers erlauben.";
      }
    };
    // Mikrofon startet sofort (nach der einmaligen Freigabe). Verweigert iOS den Start ohne Fingertipp, bleibt der Knopf bereit.
    setTimeout(async () => {
      if (tuner || !$opt("#go")) return;
      try {
        await startTuner();
        if (audio.ac().state !== "running") {
          (tuner as Starter | null)?.stop();
          tuner = null;
          $("#go").textContent = "Mikrofon starten";
          void keepAwake(false);
        }
      } catch {
        tuner = null;
        const go = $opt("#go");
        if (go) go.textContent = "Mikrofon starten";
      }
    }, 0);
    onLeave(() => {
      clearTimeout(refT);
      tuner?.stop();
      cancelAnimationFrame(sAnim);
      void keepAwake(false);
    });
  };
}
