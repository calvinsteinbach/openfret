/** Texte und Beschriftungen für den Player. Reine Funktionen. */
import { canLoop } from "../../music/rhythm/loop-math";

/** Zeit mit Zehntelsekunde: 65,3 → "1:05.3". */
export const ft = (seconds: number | null | undefined): string => {
  const t = Math.max(0, seconds || 0);
  return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
};

/** Beschreibung des Loops: "0:02.0 → 0:06.0 · 8 Beats · Runde 3". beat = Sekunden pro Beat (0 = kein Grid). */
export function loopInfo(o: {
  a: number | null;
  b: number | null;
  beat: number;
  loopOn: boolean;
  rounds: number;
}): string {
  if (o.a == null || o.b == null || !canLoop(o.a, o.b)) return "kein Loop";
  const len = o.b - o.a;
  const beats = len / o.beat;
  const size = o.beat
    ? `${beats.toFixed(beats % 1 ? 1 : 0)} Beats`
    : `${len.toFixed(1)} s`;
  return `${ft(o.a)} → ${ft(o.b)} · ${size}${o.loopOn && o.rounds ? " · Runde " + o.rounds : ""}`;
}

/** Beschriftung unter dem Tempo: woher das Grid stammt. */
export function bpmLabel(o: {
  auto: string | boolean | undefined;
  running: boolean;
}): string {
  if (o.running) return "erkenne …";
  if (!o.auto) return "BPM";
  return (
    "BPM " +
    (o.auto === true
      ? "auto"
      : String(o.auto).replace(/^Netz/, "neuronal").replace(", bearbeitet", ""))
  );
}

/** Ein von Hand verschobenes neuronales Grid wird als "bearbeitet" markiert, alles andere bleibt. */
export const markEdited = (
  auto: string | boolean | undefined,
): string | boolean | undefined =>
  typeof auto === "string" && /^(Netz|neuronal)$/.test(auto)
    ? "neuronal, bearbeitet"
    : auto;
