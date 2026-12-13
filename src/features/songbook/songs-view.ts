/** Songs: Liste, Suche, Sortierung, Import-Dialog. */
import type {
  FileRecord,
  StoredFile,
  StoredSong,
} from "../../core/types/storage";
import {
  $,
  $$,
  I,
  S,
  esc,
  hue,
  isIOS,
  main,
  nav,
  pick,
  route,
  save,
  setTop,
  sheet,
  toast,
} from "../../ui";
import { AUDIO_EXT, IMG_EXT, TEXT_EXT, type ImportSummary } from "./import";
import type { LibrarySong } from "./library";
import {
  filterSongs,
  markRecent,
  readRecent,
  recentSongs,
  sortSongs,
  type FilterKey,
  type SortKey,
} from "./song-list";

export interface SongsViewDeps {
  songs: {
    get(id: string): Promise<StoredSong | undefined | null>;
    put(song: StoredSong): Promise<unknown>;
    del(id: string): Promise<void>;
  };
  files: {
    get(id: string): Promise<StoredFile | FileRecord | undefined | null>;
    put(file: StoredFile): Promise<unknown>;
    del(id: string): Promise<void>;
  };
  persist(): unknown;
  library(): Promise<LibrarySong[]>;
  saveSong(song: LibrarySong): Promise<void>;
  importFiles(list: File[]): Promise<ImportSummary>;
  /** Der Player, der über der Ansicht liegt */
  player: { hide(): void; songId(): string | null };
  storage: Pick<Storage, "getItem" | "setItem">;
}

const SVG = (inner: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const KI = {
  sort: SVG('<path d="M4 7h10M4 12h7M4 17h4M17 5v14m0 0-3-3m3 3 3-3"/>'),
  song: SVG(
    '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  ),
  pdf: SVG(
    '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  ),
  img: SVG(
    '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
  ),
  track: SVG('<path d="M4 12h2M8 8v8M12 4v16M16 8v8M20 12h-2"/>'),
};

const FILTERS: readonly (readonly [FilterKey, string])[] = [
  ["all", "Alle"],
  ["fav", "Favoriten"],
  ["track", "Tracks"],
  ["own", "Eigene"],
  ["pd", "Startsongs"],
  ["tab", "Tabs"],
  ["ukulele", "Ukulele"],
];
const SORTS: readonly (readonly [SortKey, string])[] = [
  ["az", "Alphabetisch"],
  ["new", "Zuletzt hinzugefügt"],
  ["recent", "Zuletzt geöffnet"],
];
const DAY = 864e5;

const tracksOf = (s: LibrarySong): unknown[] =>
  Array.isArray(s["tracks"]) ? (s["tracks"] as unknown[]) : [];
const message = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

export function createSongsView(deps: SongsViewDeps) {
  const {
    songs: songDb,
    files: fileDb,
    persist,
    library,
    saveSong,
    importFiles,
    player,
    storage,
  } = deps;
  const listState: { q: string; filter: FilterKey; sort: SortKey } = {
    q: "",
    filter: "all",
    sort: "az",
  };

  const markOpened = (id: string): void => markRecent(storage, id, Date.now());

  /** Song löschen (oder Startsong ausblenden), mit Rückgängig: die Dateien bleiben kurz im Speicher. */
  async function removeSong(s: LibrarySong): Promise<void> {
    if (player.songId() === s.id) player.hide();
    const prev = await songDb.get(s.id);
    const ids = [
      ...(tracksOf(s) as string[]),
      ...(s["fileId"] ? [s["fileId"] as string] : []),
    ];
    const files: StoredFile[] = [];
    for (const id of ids) {
      const f = await fileDb.get(id);
      if (f) files.push(f as StoredFile);
    }
    if (s.builtin) await songDb.put({ id: s.id, deleted: true });
    else {
      for (const id of ids) await fileDb.del(id);
      await songDb.del(s.id);
    }
    toast(s.builtin ? "Startsong ausgeblendet" : "Song gelöscht", 7000, {
      fn: async () => {
        for (const f of files) await fileDb.put(f);
        if (prev) await songDb.put(prev);
        else await songDb.del(s.id);
        persist();
        route();
        toast("Wiederhergestellt");
      },
    });
  }

  function importSheet(): void {
    sheet(
      `<div class="row"><h3 class="grow" style="color:var(--os-color-text-primary);font-size:20px">Importieren</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    <p class="help">Unterstützt: Text und ChordPro (<code>.txt</code>, <code>.cho</code>, <code>.crd</code>, <code>.pro</code>, <code>.tab</code>), <code>.pdf</code>, Bilder und Audio (<code>.mp3</code>, <code>.m4a</code>, <code>.wav</code>, <code>.ogg</code>, <code>.flac</code>).
    Dateien mit gleichem Namen werden ein Song, Audio wird dabei zum Backing Track. Guitar-Pro-Dateien gehen noch nicht.</p>
    <div class="drop" id="drop">${isIOS ? "Auf dem iPhone: mehrere Dateien auf einmal markieren oder eine ZIP-Datei wählen" : "Dateien hierher ziehen"}</div>
    <div class="row" style="margin-top:12px"><button class="btn pri grow" id="pf">Dateien wählen</button>${isIOS ? "" : '<button class="btn grow" id="pd">Ganzen Ordner</button>'}</div>
    <p class="help" id="st" style="min-height:20px;margin-top:10px"></p>`,
      (el, close) => {
        const run = async (list: File[]): Promise<void> => {
          if (!list.length) return;
          $("#st", el).textContent = `Importiere ${list.length} Dateien …`;
          try {
            const r = await importFiles(list);
            close();
            toast(
              `${r.nSongs} Songs und ${r.nTracks} Tracks importiert${r.skipped.length ? `, ${r.skipped.length} Dateien übersprungen` : ""}.`,
              4000,
            );
            listState.filter = "own";
            if (location.hash.startsWith("#/songs") || !location.hash) route();
            else nav("#/songs");
          } catch (e) {
            $("#st", el).textContent = "Import fehlgeschlagen: " + message(e);
          }
        };
        $("#pf", el).onclick = async () =>
          run(
            await pick({
              multiple: true,
              accept:
                [...TEXT_EXT, "pdf", "zip", ...AUDIO_EXT, ...IMG_EXT]
                  .map((e) => "." + e)
                  .join(",") + ",audio/*",
            }),
          );
        const pd = document.querySelector<HTMLElement>("#pd");
        if (pd)
          pd.onclick = async () =>
            run(await pick({ multiple: true, dir: true }));
        const d = $("#drop", el);
        d.ondragover = (e) => {
          e.preventDefault();
          d.classList.add("over");
        };
        d.ondragleave = () => d.classList.remove("over");
        d.ondrop = (e) => {
          e.preventDefault();
          d.classList.remove("over");
          void run([...(e.dataTransfer?.files ?? [])]);
        };
      },
    );
  }

  async function viewSongs(): Promise<void> {
    setTop(`<h1>Songs</h1>
    <button class="btn icon" id="imp" aria-label="Importieren" title="Importieren">${I.upload}</button>
    <button class="btn icon pri" id="new" aria-label="Neuer Song" title="Neuer Song">${I.plus}</button>`);
    $("#new").onclick = () => nav("#/edit/new");
    $("#imp").onclick = () => importSheet();
    const rc = readRecent(storage);
    const all = sortSongs(await library(), listState.sort, rc);
    const ownSongs = all.filter((s) => !s.builtin);
    const own = ownSongs.length;
    const now = Date.now();
    const oldestOwn = Math.min(...ownSongs.map((s) => s.createdAt || now), now);
    const lastBackup = Number(S["lastBackup"]) || 0;
    const snooze = Number(S["backupSnooze"]) || 0;
    const needBackup =
      own > 0 &&
      now - Math.max(lastBackup, oldestOwn) > 30 * DAY &&
      now > snooze;
    main.innerHTML = `
    ${!S["intro"] && !own ? `<div class="card intro"><b>Willkommen bei OpenFret</b><ul><li>Songs mit Akkorden und Tabs, transponieren und Auto-Scroll</li><li>Stimmgerät (auch alle Saiten auf einmal), Metronom und Akkord-Bibliothek</li><li>Backing Tracks mit Looper, Tempo-Training und automatischem Beat-Grid</li></ul><p class="help">Alles bleibt auf deinem Gerät, ohne Konto und ohne Werbung.</p><div class="row"><button class="btn pri" id="in1">Los geht's</button><button class="btn" id="in2">Dateien importieren</button></div></div>` : ""}
    ${needBackup ? `<div class="card intro"><b>Zeit für eine Sicherung</b><p class="help" style="margin:6px 0 10px">Deine Songs liegen nur auf diesem Gerät. Eine Sicherung schützt sie, falls Safari Daten löscht oder du das Handy wechselst.</p><div class="row"><button class="btn pri" id="bk1">Jetzt sichern</button><button class="btn" id="bk2">Später</button></div></div>` : ""}
    <div class="search row" style="flex-wrap:nowrap;gap:8px"><input class="inp grow" id="q" type="search" placeholder="Suchen: Titel, Interpret, Text" value="${esc(listState.q)}" autocomplete="off"><button class="btn icon" id="srt" aria-label="Sortieren" title="Sortieren">${KI.sort}</button></div>
    <div class="chips" id="flt">
      ${FILTERS.map(([k, l]) => `<button class="chip${listState.filter === k ? " on" : ""}" data-f="${k}">${l}</button>`).join("")}
    </div>
    <div id="rc"></div>
    ${
      own || !S["intro"]
        ? ""
        : `<div class="card" style="margin-top:14px;padding:14px">
      <b>Deine Sammlung importieren</b>
      <p class="help" style="margin:6px 0 12px">Text, ChordPro, PDF, Bilder, Backing Tracks oder eine ZIP-Datei. Alles bleibt auf diesem Gerät.</p>
      <button class="btn pri" id="imp2">${I.upload} Dateien importieren</button></div>`
    }
    <div class="card" style="margin-top:14px"><ul class="list" id="ls"></ul></div>`;
    const on = (sel: string, fn: () => void): void => {
      const el = document.querySelector<HTMLElement>(sel);
      if (el) el.onclick = fn;
    };
    on("#imp2", () => importSheet());
    on("#in1", () => {
      save({ intro: true });
      route();
    });
    on("#in2", () => {
      save({ intro: true });
      importSheet();
    });
    on("#bk1", () => nav("#/more"));
    on("#bk2", () => {
      save({ backupSnooze: Date.now() + 14 * DAY });
      route();
    });
    $("#srt").onclick = () =>
      sheet(
        `<div class="row"><h3 class="grow" style="color:var(--os-color-text-primary);font-size:20px">Sortieren</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    <ul class="list card" style="margin-top:8px">${SORTS.map(([k, l]) => `<li><a class="item" data-so="${k}">${l}${listState.sort === k ? '<span style="margin-left:auto;color:var(--os-color-accent-text)">✓</span>' : ""}</a></li>`).join("")}</ul>`,
        (el, close) => {
          $$("[data-so]", el).forEach(
            (a) =>
              (a.onclick = () => {
                listState.sort =
                  (a.dataset["so"] as SortKey | undefined) ?? "az";
                close();
                route();
              }),
          );
        },
      );
    const draw = (): void => {
      const q = listState.q.trim();
      const f = listState.filter;
      const res = filterSongs(all, f, q);
      const ico = (s: LibrarySong): string =>
        s.kind === "pdf"
          ? KI.pdf
          : s.kind === "image"
            ? KI.img
            : !(s.text || "").trim() && tracksOf(s).length
              ? KI.track
              : KI.song;
      const rcs = !q && f === "all" ? recentSongs(all, rc) : [];
      $("#rc").innerHTML = rcs.length
        ? `<div class="h2">Zuletzt geöffnet</div><div class="recent">${rcs.map((x) => `<a class="rc" href="#/song/${encodeURIComponent(x.id)}"><span class="kt k-${x.kind === "pdf" ? "pdf" : x.kind === "image" ? "img" : "song hc" + hue(x.id)}">${x.kind === "pdf" ? KI.pdf : x.kind === "image" ? KI.img : KI.song}</span><span class="t">${esc(x.title)}</span></a>`).join("")}</div>`
        : "";
      $("#ls").innerHTML = res.length
        ? res
            .map(
              (
                s,
              ) => `<li class="sw-li" data-id="${esc(s.id)}"><div class="sw-act"><button data-sa="fav" class="sa-fav">${s["fav"] ? "Favorit weg" : "★ Favorit"}</button><button data-sa="del" class="sa-del">${s.builtin ? "Ausblenden" : "Löschen"}</button></div><a class="item" href="#/song/${encodeURIComponent(s.id)}">
      <span class="kt k-${s.kind === "pdf" ? "pdf" : s.kind === "image" ? "img" : !(s.text || "").trim() && tracksOf(s).length ? "track" : "song hc" + hue(s.id)}">${ico(s)}</span>
      <div class="txt"><div class="t">${s["fav"] ? "★ " : ""}${esc(s.title)}</div><div class="s">${esc(s.artist || "")}
        ${s.kind === "pdf" ? '<span class="badge b-r">PDF</span>' : ""}${s.kind === "image" ? '<span class="badge b-g">Bild</span>' : ""}
        ${s.hasTab ? '<span class="badge b-g">Tab</span>' : ""}${tracksOf(s).length ? '<span class="badge b-o">Track</span>' : ""}
        ${s["instrument"] === "ukulele" ? '<span class="badge b-t">Ukulele</span>' : ""}${s.builtin ? '<span class="badge b-p">Start</span>' : ""}</div></div>
      </a></li>`,
            )
            .join("")
        : `<li class="empty">${q ? "Nichts gefunden." : "Hier ist noch nichts."}</li>`;
      // Wischen nach links zeigt Favorit und Löschen
      $$("#ls .sw-li").forEach((li) => {
        const it = $(".item", li);
        let x0 = 0;
        let y0 = 0;
        let dx = 0;
        let drag = false;
        let moved = false;
        const base = (): number => (li.dataset["open"] ? -160 : 0);
        it.addEventListener(
          "touchstart",
          (e) => {
            const t = e.touches[0];
            if (!t) return;
            x0 = t.clientX;
            y0 = t.clientY;
            dx = 0;
            drag = false;
            it.style.transition = "none";
          },
          { passive: true },
        );
        it.addEventListener(
          "touchmove",
          (e) => {
            const t = e.touches[0];
            if (!t) return;
            dx = t.clientX - x0;
            if (
              !drag &&
              Math.abs(dx) > 10 &&
              Math.abs(dx) > Math.abs(t.clientY - y0) * 1.5
            )
              drag = true;
            if (drag) {
              moved = true;
              li.classList.add("sw-on");
              it.style.transform = `translateX(${Math.max(-160, Math.min(0, base() + dx))}px)`;
            }
          },
          { passive: true },
        );
        it.addEventListener("touchend", () => {
          it.style.transition = "";
          if (drag) {
            if (base() + dx < -70) {
              li.dataset["open"] = "1";
              it.style.transform = "translateX(-160px)";
            } else {
              Reflect.deleteProperty(li.dataset, "open");
              it.style.transform = "";
              setTimeout(() => li.classList.remove("sw-on"), 260);
            }
            setTimeout(() => {
              moved = false;
            }, 60);
          }
        });
        it.addEventListener("click", (e) => {
          if (moved || li.dataset["open"]) {
            e.preventDefault();
            if (!moved) {
              Reflect.deleteProperty(li.dataset, "open");
              it.style.transform = "";
              setTimeout(() => li.classList.remove("sw-on"), 260);
            }
          }
        });
      });
    };
    $("#ls").onclick = async (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-sa]");
      if (!b) return;
      const li = b.closest<HTMLElement>("li");
      const sg = all.find((x) => x.id === li?.dataset["id"]);
      if (!sg) return;
      if (b.dataset["sa"] === "fav") {
        sg["fav"] = !sg["fav"];
        await saveSong({ ...sg });
        draw();
      } else {
        await removeSong(sg);
        route();
      }
    };
    draw();
    $<HTMLInputElement>("#q").oninput = (e) => {
      listState.q = (e.target as HTMLInputElement).value;
      draw();
    };
    $("#flt").onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-f]");
      if (!b) return;
      listState.filter = (b.dataset["f"] as FilterKey | undefined) ?? "all";
      $$("#flt .chip").forEach((c) => c.classList.toggle("on", c === b));
      draw();
    };
  }

  return { viewSongs, importSheet, removeSong, markOpened };
}
export type SongsView = ReturnType<typeof createSongsView>;
