/** Song bearbeiten. */
import { parseSong } from "../../music/chordpro/parse";
import { $, S, esc, main, nav, setTop } from "../../ui";
import type { LibrarySong } from "./library";

export interface EditViewDeps {
  uid(): string;
  persist(): unknown;
  getSong(id: string): Promise<LibrarySong | null>;
  saveSong(song: LibrarySong): Promise<void>;
}

const TAB6 =
  "\n{start_of_tab}\ne|----------------|\nB|----------------|\nG|----------------|\nD|----------------|\nA|----------------|\nE|----------------|\n{end_of_tab}\n";
const TAB4 =
  "\n{start_of_tab}\nA|----------------|\nE|----------------|\nC|----------------|\nG|----------------|\n{end_of_tab}\n";

export function createEditView({
  uid,
  persist,
  getSong,
  saveSong,
}: EditViewDeps) {
  return async function viewEdit(id?: string): Promise<void> {
    const isNew = id === "new";
    const s: LibrarySong | null = isNew
      ? {
          id: uid(),
          kind: "chordpro",
          text: "",
          title: "",
          artist: "",
          instrument: S.instrument,
          tracks: [],
          createdAt: Date.now(),
        }
      : await getSong(id ?? "");
    if (!s) {
      main.innerHTML = '<p class="empty">Song nicht gefunden.</p>';
      return;
    }
    setTop(
      `<button class="btn ghost" id="cx">Abbrechen</button><h1 style="text-align:center">${isNew ? "Neuer Song" : "Bearbeiten"}</h1><button class="btn pri" id="sv">Sichern</button>`,
      true,
    );
    main.innerHTML = `<div style="margin-top:14px">
    <label class="field"><span>Titel</span><input class="inp" id="ti" value="${esc(s.title)}" placeholder="Wird sonst aus {title: …} gelesen"></label>
    <label class="field"><span>Interpret</span><input class="inp" id="ar" value="${esc(s.artist || "")}"></label>
    <label class="field"><span>Instrument</span><select class="inp" id="in"><option value="">egal</option><option value="guitar"${s["instrument"] === "guitar" ? " selected" : ""}>Gitarre</option><option value="ukulele"${s["instrument"] === "ukulele" ? " selected" : ""}>Ukulele</option></select></label>
    <div class="row" style="margin-bottom:8px"><button class="btn sm" data-ins="[]">[Akkord]</button><button class="btn sm" data-ins="sec">Abschnitt</button><button class="btn sm" data-ins="tab6">Tab Gitarre</button><button class="btn sm" data-ins="tab4">Tab Ukulele</button></div>
    <textarea class="inp" id="tx" spellcheck="false" autocapitalize="off" placeholder="[G]Text mit [C]Akkorden in Klammern&#10;&#10;oder Akkorde über dem Text:&#10;G        C&#10;Text mit Akkorden">${esc(s.text || "")}</textarea>
    <p class="help">Zwei Schreibweisen gehen: ChordPro mit Akkorden in eckigen Klammern im Text, zum Beispiel <code>[Am]Hallo [F]Welt</code>, oder Akkorde in einer eigenen Zeile über dem Text. Tabs werden automatisch erkannt. Nützlich sind auch <code>{title: …}</code>, <code>{key: G}</code>, <code>{capo: 2}</code>, <code>{start_of_chorus}</code> und <code>{end_of_chorus}</code>.</p>
  </div>`;
    const tx = $<HTMLTextAreaElement>("#tx");
    const insert = (str: string): void => {
      tx.setRangeText(str, tx.selectionStart, tx.selectionEnd, "end");
      tx.focus();
    };
    main.onclick = (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>("[data-ins]")
        ?.dataset["ins"];
      if (!k) return;
      if (k === "[]") {
        const a = tx.selectionStart;
        insert("[]");
        tx.setSelectionRange(a + 1, a + 1);
      }
      if (k === "sec") insert("\n{start_of_chorus}\n\n{end_of_chorus}\n");
      if (k === "tab6") insert(TAB6);
      if (k === "tab4") insert(TAB4);
    };
    $("#cx").onclick = () => history.back();
    $("#sv").onclick = async () => {
      const text = tx.value;
      const p = parseSong(text);
      const out: LibrarySong = {
        ...s,
        text,
        title:
          $<HTMLInputElement>("#ti").value.trim() ||
          p.meta.title ||
          "Ohne Titel",
        artist: $<HTMLInputElement>("#ar").value.trim() || p.meta.artist || "",
        instrument: $<HTMLSelectElement>("#in").value,
        hasTab: undefined as unknown as boolean,
      };
      await saveSong(out);
      persist();
      nav("#/song/" + encodeURIComponent(out.id));
    };
  };
}
