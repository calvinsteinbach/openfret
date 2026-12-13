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
import {
  ACCIDENTAL,
  CC,
  GLYPH,
  MID,
  ROWS,
  SC,
  SMID,
  SR,
  SSTEP,
  centsFrom,
  isInTune,
  litColumns,
  pickGoal,
  polyRow,
} from "./display";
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
      <div class="pt poly" id="ptw"><canvas id="pcv" aria-label="Polyphonic-Anzeige: eine Spalte pro Saite, Punkte oben bedeuten zu hoch, unten zu tief"></canvas></div>
      <div class="poly" id="py"></div>
      <div class="hz num poly" id="pst" style="margin-top:10px">Alle Saiten zusammen anschlagen</div>
      <div class="seg single" id="tv" style="margin:10px auto 0;max-width:260px"><button data-v="needle">Nadel</button><button data-v="strobe">Strobe</button></div>
      <div class="pt single" id="pts"><canvas id="pcs" aria-label="Stimmgerät: Notenname oben, darunter eine Punktreihe, die bei zu hohem Ton nach oben und bei zu tiefem nach unten wandert"></canvas></div>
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

    // ---------- Polyphonic: pro Saite ein Paar Leuchtpunkte ----------
    let lastSt: StringMeasure[] = [];
    const polyOk: boolean[] = [];
    const drawMatrix = (st: StringMeasure[]): void => {
      const cv = $opt<HTMLCanvasElement>("#pcv");
      if (!cv) return;
      const n = Math.max(1, notesNow().length);
      const cols = n * 3 + 1;
      const rows = ROWS;
      const w = cv.clientWidth || 320;
      const pitch = w / cols;
      const h = pitch * rows;
      const d = Math.min(2, window.devicePixelRatio || 1);
      const py = $opt("#py");
      if (py) {
        py.style.maxWidth = "420px";
        py.style.margin = "0 auto";
        py.style.padding = `0 ${10 + pitch / 2}px`;
        py.style.gap = "0";
      }
      cv.style.height = h + "px";
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
        cv.width = Math.round(w * d);
        cv.height = Math.round(h * d);
      }
      const g = cv.getContext("2d");
      if (!g) return;
      g.setTransform(d, 0, 0, d, 0, 0);
      g.clearRect(0, 0, w, h);
      const dot = (c: number, r: number, col: string | null, a = 1): void => {
        const x = (c + 0.5) * pitch;
        const y = (r + 0.5) * pitch;
        g.beginPath();
        g.arc(x, y, pitch * 0.27, 0, 7);
        if (col) {
          g.shadowColor = col;
          g.shadowBlur = pitch * 0.6;
          g.fillStyle = col;
          g.globalAlpha = a;
        } else {
          g.shadowBlur = 0;
          g.fillStyle = "rgba(255,255,255,.1)";
          g.globalAlpha = 1;
        }
        g.fill();
        g.shadowBlur = 0;
        g.globalAlpha = 1;
      };
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) dot(c, r, null);
      // Mittelpunkt: die Soll-Zeile leuchtet schwach grün
      for (let c = 0; c < cols; c++) dot(c, MID, "#b9f43a", 0.4);
      for (let i = 0; i < n; i++) {
        dot(1 + i * 3, MID, "#b9f43a", 0.4);
        dot(2 + i * 3, MID, "#b9f43a", 0.4);
      }
      st.forEach((x, i) => {
        if (!x.live) return;
        const ok = isInTune(x.cents, polyOk[i] === true); // Haltezone: einmal grün, bleibt grün bis 5,5 Cent
        polyOk[i] = ok;
        const row = polyRow(x.cents, ok);
        const col = ok ? "#b9f43a" : "#ff4a2e";
        const a =
          Math.max(
            0.22,
            Math.min(1, 1 - ((performance.now() - x.seen) / 1500) * 0.78),
          ) * (ok ? 1 : 0.7 + 0.3 * (1 - Math.min(1, Math.abs(x.cents) / 50)));
        dot(1 + i * 3, row, col, a);
        dot(2 + i * 3, row, col, a);
      });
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
      requestAnimationFrame(() => drawMatrix([]));
    };

    // ---------- Chromatic: Note oben als Punktschrift, darunter eine Punktreihe mit Zielmarke ----------
    let sNote: number | null = null;
    let sCents = 0;
    let sSeen = 0;
    let sRms = 0;
    let sDisp = 0;
    let sLvl = 0;
    let sAmp = 0;
    let sAnim = 0;
    let sT0 = 0;
    let sPhase = 0;
    let sOk = false;
    const drawSingle = (): void => {
      const cv = $opt<HTMLCanvasElement>("#pcs");
      if (!cv) return;
      const w = cv.clientWidth || 340;
      const px = w / SC;
      const py = px * 1.25;
      const h = py * SR;
      const d = Math.min(2, window.devicePixelRatio || 1);
      cv.style.height = h + "px";
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
        cv.width = Math.round(w * d);
        cv.height = Math.round(h * d);
      }
      const g = cv.getContext("2d");
      if (!g) return;
      g.setTransform(d, 0, 0, d, 0, 0);
      g.clearRect(0, 0, w, h);
      const dot = (c: number, r: number, col: string | null, a = 1): void => {
        g.beginPath();
        g.arc(
          (c + 0.5) * px,
          (r + 0.5) * py,
          px * (0.22 + 0.08 * Math.min(1, a)),
          0,
          7,
        );
        if (col && a > 0.02) {
          g.shadowColor = col;
          g.shadowBlur = px * (0.15 + 0.7 * a);
          g.fillStyle = col;
          g.globalAlpha = Math.min(1, a);
        } else {
          g.shadowBlur = 0;
          g.fillStyle = "rgba(255,255,255,.1)";
          g.globalAlpha = 1;
        }
        g.fill();
        g.shadowBlur = 0;
        g.globalAlpha = 1;
      };
      for (let r = 0; r < SR; r++) for (let c = 0; c < SC; c++) dot(c, r, null);
      const G = "#4be36a";
      const R = "#ff4a2e";
      const L = sLvl;
      const live = L > 0.03 && sNote != null;
      const strobe = S["tunerView"] === "strobe";
      const dev = Math.max(-8, Math.min(8, sDisp / SSTEP));
      const nc = CC + Math.round(dev);
      const cl = 1 - Math.min(1, Math.abs(sDisp) / 50);
      // Ausrichtungspfeile (oben ▼ leuchtet, unten ▲ schwach)
      for (const [c, r] of [
        [CC - 1, 0],
        [CC, 0],
        [CC + 1, 0],
        [CC, 1],
      ] as const)
        dot(c, r, G, live ? 0.9 : 0.4);
      for (const [c, r] of [
        [CC, 9],
        [CC - 1, 10],
        [CC, 10],
        [CC + 1, 10],
      ] as const)
        dot(c, r, G, 0.12);
      if (!live || sNote == null) return;
      const ok = sOk;
      if (!strobe) {
        // Nadel: Spalte aus 7 LEDs am Ort der Abweichung; bei Treffer Mittelspalte und Mittelzeile grün
        if (ok) {
          for (let c = 1; c <= 17; c++)
            dot(c, SMID, G, L * (0.25 + 0.45 * (1 - Math.abs(c - CC) / 8)));
          for (let r = 2; r <= 8; r++) dot(CC, r, G, L);
        } else
          for (let r = 2; r <= 8; r++) dot(nc, r, R, L * (0.55 + 0.45 * cl));
      } else {
        // Strobe: rote LEDs von der Mitte bis zur Abweichung, darin laufende Diagonalen; bei Treffer steht alles still
        for (let r = 2; r <= 8; r++) dot(CC, r, G, L * (ok ? 1 : 0.7));
        if (!ok) {
          const a = Math.min(CC, nc);
          const b = Math.max(CC, nc);
          for (let c = a; c <= b; c++) {
            if (c === CC) continue;
            for (let r = 2; r <= 8; r++) {
              const sv = Math.sin(sPhase + c * 1.1 + r * 0.75);
              dot(
                c,
                r,
                R,
                L *
                  (sv > 0.1
                    ? 0.35 + 0.55 * Math.min(1, Math.abs(dev) / 4)
                    : 0.08),
              );
            }
          }
          for (let c = 1; c <= 17; c++) {
            if (c >= a && c <= b) continue;
            for (let r = 2; r <= 8; r++)
              if (Math.sin(sPhase + c * 1.1 + r * 0.75) > 0.55)
                dot(c, r, G, L * 0.14); // schwache Segmente außerhalb
          }
        } else
          for (let c = 1; c <= 17; c++) if (c !== CC) dot(c, SMID, G, L * 0.35);
      }
      const nm = noteName(sNote % 12, { german: S.german, flat: false });
      const acc = nm.length > 1 ? (/[#♯]/.test(nm[1] ?? "") ? "#" : "b") : "";
      const la = L * (0.55 + 0.45 * Math.min(1, sAmp));
      (GLYPH[nm[0] ?? ""] ?? "")
        .split(" ")
        .forEach((rw, r) =>
          litColumns(rw).forEach((k) => dot(19 + k, 2 + r, R, la)),
        );
      if (acc)
        (ACCIDENTAL[acc] ?? "")
          .split(" ")
          .forEach((rw, r) =>
            litColumns(rw).forEach((k) => dot(25 + k, 2 + r, R, la)),
          );
    };
    const animSingle = (t: number): void => {
      sAnim = requestAnimationFrame(animSingle);
      const dt = Math.min(0.1, (t - (sT0 || t)) / 1000);
      sT0 = t;
      const tn = $opt("#tn");
      if (tn && tn.dataset["mode"] !== "single") return;
      const present = sNote != null && performance.now() - sSeen < 450;
      sDisp += (sCents - sDisp) * Math.min(1, dt * 14);
      sLvl +=
        ((present ? 1 : 0) - sLvl) * Math.min(1, dt * (present ? 25 : 2.2)); // schnell an, langsam aus
      sAmp +=
        ((present ? Math.min(1, sRms * 14) : 0) - sAmp) * Math.min(1, dt * 8);
      sOk = isInTune(sCents, sOk); // Haltezone: einmal grün, bleibt grün bis 5,5 Cent
      sPhase += sCents * 0.5 * dt; // Strobe: Drehgeschwindigkeit folgt der Abweichung
      if (sLvl < 0.02 && !present) sNote = null;
      drawSingle();
    };

    const applyMode = (): void => {
      const md = modeNow();
      $("#tn").dataset["mode"] = md;
      $$("#tm button").forEach((b) =>
        b.classList.toggle("on", b.dataset["m"] === md),
      );
      $("#tm").style.display = notesNow().length >= 2 ? "" : "none";
      if (md === "poly") drawPoly();
      else requestAnimationFrame(drawSingle);
    };
    const onPoly = (st: StringMeasure[]): void => {
      lastSt = st;
      drawMatrix(st);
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
    addEventListener("resize", () => drawMatrix(lastSt));
    const hz = $("#hz");
    const onPitch = (midi: number | null, rms: number): void => {
      if (midi == null) return;
      sSeen = performance.now();
      sRms = rms || 0;
      const m = midi + off; // auf A4=440 normiert
      const goal = pickGoal(m, notesNow().map(nameToMidi), target);
      const cents = centsFrom(m, goal);
      const hzv = S.a4 * Math.pow(2, (m - 69) / 12);
      if (sNote == null) sDisp = cents;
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
          : audio.createChromaticTuner(onPitch);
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
    addEventListener("resize", drawSingle);
    sAnim = requestAnimationFrame(animSingle);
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
