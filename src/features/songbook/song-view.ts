/** Song: Ansicht mit Akkorden, Tabs, PDF und Bild, Menü. */
import type { ChordDb, Instrument, ParsedSong } from "../../core/types/music";
import type { StoredFile, StoredSong } from "../../core/types/storage";
import { isChord, parseChord } from "../../music/chords/parse";
import { lookupChord } from "../../music/chords/lookup";
import { parseSong, songChords } from "../../music/chordpro/parse";
import { prefersFlat } from "../../music/pitch/note";
import { transposeChord } from "../../music/transpose/transpose";
import {
  $,
  $$,
  $opt,
  I,
  INST,
  S,
  download,
  esc,
  keepAwake,
  main,
  nav,
  onLeave,
  own,
  pick,
  route,
  save,
  setTop,
  sheet,
} from "../../ui";
import { chordMidis, chordSvg, type ChordPosition } from "../chords/diagram";
import type { ChordsData } from "../chords/view";
import { AUDIO_EXT } from "./import";
import type { LibrarySong } from "./library";
import { songLinesHtml, songMetaLine } from "./song-render";

export interface SongViewDeps {
  audio: { strum(midis: number[]): unknown; warm(): unknown };
  songs: {
    get(id: string): Promise<StoredSong | undefined | null>;
    del(id: string): Promise<void>;
  };
  files: {
    get(id: string): Promise<StoredFile | undefined | null>;
    put(file: StoredFile): Promise<unknown>;
    del(id: string): Promise<void>;
  };
  uid(): string;
  persist(): unknown;
  getSong(id: string): Promise<LibrarySong | null>;
  saveSong(song: LibrarySong): Promise<void>;
  chordDb(): ChordsData | null;
  chordDbReady: Promise<unknown>;
  renderPdf(blob: Blob, box: HTMLElement, isGone: () => boolean): Promise<void>;
  /** Der Player unter dem Song */
  player: {
    show(song: LibrarySong): Promise<unknown>;
    hide(): void;
    songId(): string | null;
  };
  markOpened(id: string): void;
  removeSong(song: LibrarySong): Promise<void>;
}

interface SongState {
  transpose: number;
  capo: number;
  fs: number;
  scroll: number;
  speed: number;
  inst: string;
  chords: boolean;
}
interface OpenSong {
  id: string;
  st: SongState;
  act(a: string): void;
}

/** Wurzelton der Tonart (Moll auf die parallele Dur-Tonleiter gelegt), aus {key} oder dem ersten Akkord. */
export function songKeyRoot(
  parsed: ParsedSong,
  chords: readonly string[],
): number {
  const k = parsed.meta.key ? parseChord(parsed.meta.key) : null;
  if (k) return /m(?!aj)/.test(k.qual) ? k.root + 3 : k.root;
  const first = chords[0];
  const c = first ? parseChord(first) : null;
  return c ? (/^m(?!aj)/.test(c.qual) ? c.root + 3 : c.root) : 0;
}

export function createSongView(deps: SongViewDeps) {
  const {
    audio,
    songs: songDb,
    files: fileDb,
    uid,
    persist,
    getSong,
    saveSong,
    chordDbReady,
    renderPdf,
    player,
    markOpened,
    removeSong,
  } = deps;
  const db = (): ChordsData => {
    const d = deps.chordDb();
    if (!d) throw new Error("Akkorddatenbank nicht geladen");
    return d;
  };
  const lookup = (
    inst: string,
    tok: string,
  ): { key: string; positions: readonly ChordPosition[] } | null =>
    lookupChord(db() as unknown as ChordDb, inst as Instrument, tok) as {
      key: string;
      positions: readonly ChordPosition[];
    } | null;

  let songView: OpenSong | null = null; // Zugriff des ⋯-Menüs auf die Anzeige der offenen Song-Ansicht

  async function viewSong(id?: string): Promise<void> {
    const s = await getSong(id ?? "");
    if (!s) {
      main.innerHTML = '<p class="empty">Song nicht gefunden.</p>';
      return;
    }
    await chordDbReady;
    markOpened(s.id);
    const isChordPro = s.kind === "chordpro" || !s.kind;
    const parsed = isChordPro ? parseSong(s.text || "") : null;
    const st: SongState = {
      transpose: Number(s["transpose"]) || 0,
      capo: (s["capo"] as number | null | undefined) ?? parsed?.meta.capo ?? 0,
      fs: S.fontSize,
      scroll: 0,
      speed: Number(s["speed"]) || 3,
      inst: (s["instrument"] as string | undefined) || S.instrument,
      chords: true,
    };
    const germanIn = parsed
      ? /(^|[\s\[(])H(m|7|maj|sus|dim|\]|\s|$)/m.test(s.text || "")
      : false;

    setTop(
      `<button class="btn icon ghost" id="bk" aria-label="Zurück">${I.back}</button>
    <h1>${esc(s.title)}<small>${esc(s.artist || "")}</small></h1>
    <button class="btn icon ghost" id="fav" aria-label="Favorit">${s["fav"] ? I.starOn : I.star}</button>
    ${isChordPro ? `<button class="btn icon ghost" id="ed" aria-label="Bearbeiten">${I.edit}</button>` : ""}
    <button class="btn icon ghost" id="mn" aria-label="Mehr">${I.dots}</button>`,
      true,
    );
    $("#bk").onclick = () =>
      history.length > 1 ? history.back() : nav("#/songs");
    const ed = $opt("#ed");
    if (ed) ed.onclick = () => nav("#/edit/" + encodeURIComponent(s.id));
    $("#fav").onclick = async () => {
      s["fav"] = !s["fav"];
      await persistPrefs(); // die gewählten Werte (Ton, Capo, Tempo) bleiben dabei erhalten
      $("#fav").innerHTML = s["fav"] ? I.starOn : I.star;
    };
    $("#mn").onclick = () => songMenu(s);

    const persistPrefs = (): Promise<void> =>
      saveSong({
        ...s,
        transpose: st.transpose,
        capo: st.capo,
        speed: st.speed,
        instrument: s["instrument"],
      });

    if (s.kind === "pdf" || s.kind === "image") {
      const f = await fileDb.get(String(s["fileId"] ?? ""));
      if (!f || !f.blob) {
        main.innerHTML =
          '<p class="empty">Die Datei fehlt. Vielleicht wurde eine Sicherung ohne Dateien eingespielt.</p>';
      } else {
        const blob = f.blob;
        const url = URL.createObjectURL(blob);
        main.innerHTML =
          s.kind === "pdf"
            ? `<div class="row" style="margin:12px 0"><a class="btn sm" href="${url}" target="_blank" rel="noopener">PDF groß öffnen</a><span class="mut small">${esc(f.name ?? "")}</span></div><div class="pdfpages" id="pdfp"><p class="mut small">Lade Seiten …</p></div>`
            : `<img class="imgdoc" src="${url}" alt="${esc(s.title)}">`;
        let gone = false;
        onLeave(() => {
          gone = true;
          URL.revokeObjectURL(url);
        });
        if (s.kind === "pdf")
          renderPdf(blob, $("#pdfp"), () => gone).catch(() => {
            const box = $opt("#pdfp");
            if (!gone && box)
              box.innerHTML = `<iframe class="pdf" src="${url}#view=FitH" title="${esc(s.title)}"></iframe>`;
          });
      }
      await player.show(s);
      return;
    }
    if (!parsed) return;

    main.innerHTML = `<div class="tools" id="tools"></div><div class="song" id="song"></div>`;
    const songEl = $("#song");
    const chordsUsed = songChords(parsed);
    const keyRoot = songKeyRoot(parsed, chordsUsed);
    const optsFor = (semis: number) => ({
      flat: prefersFlat(keyRoot + semis),
      german: S.german,
      germanIn,
    });
    const show = (tok: string): string =>
      transposeChord(
        tok.replace(/\*$/, ""),
        st.transpose - st.capo,
        optsFor(st.transpose - st.capo),
      );
    const lookupTok = (tok: string): string =>
      transposeChord(tok.replace(/\*$/, ""), st.transpose - st.capo, {
        flat: false,
        german: false,
        germanIn,
      });

    const drawTools = (): void => {
      $("#tools").innerHTML = `
      <div class="tg${st.transpose ? " on" : ""}"><button data-a="t-" aria-label="Tiefer">−</button><div class="v">Ton<b>${st.transpose > 0 ? "+" : ""}${st.transpose}</b></div><button data-a="t+" aria-label="Höher">+</button></div>
      <div class="tg${st.capo ? " on" : ""}"><button data-a="c-" aria-label="Capo tiefer">−</button><div class="v">Capo<b>${st.capo || "aus"}</b></div><button data-a="c+" aria-label="Capo höher">+</button></div>
      <div class="tg${st.scroll ? " on" : ""}"><button data-a="s" aria-label="Auto-Scroll">${st.scroll ? I.pause : I.play}</button><div class="v">Scroll<b>${st.speed}</b></div><button data-a="s-" aria-label="Langsamer">−</button><button data-a="s+" aria-label="Schneller">+</button></div>`;
    };
    const drawSong = (): void => {
      songEl.style.setProperty("--fs", st.fs + "px");
      songEl.classList.toggle("nochords", !st.chords);
      let h = songMetaLine(
        parsed,
        chordsUsed,
        st.capo,
        (k0) => transposeChord(k0, st.transpose, optsFor(st.transpose)),
        show,
      );
      if (chordsUsed.length) {
        h +=
          '<div class="strip">' +
          chordsUsed
            .map((c) => {
              const name = show(c);
              const hit = lookup(st.inst, lookupTok(c));
              const first = hit?.positions[0];
              return `<div class="ch${hit ? "" : " miss"}" data-c="${esc(c)}"><b>${esc(name)}</b>${first ? chordSvg(first, db()[st.inst as Instrument].strings, { lefty: S.lefty, size: 0.62, showFingers: false }) : '<div class="small mut" style="width:70px;padding:20px 0">kein Griff</div>'}</div>`;
            })
            .join("") +
          "</div>";
      }
      songEl.innerHTML = h + songLinesHtml(parsed.lines, show);
    };
    drawTools();
    drawSong();

    // Auto-Scroll
    let raf = 0;
    let last = 0;
    let acc = 0;
    const step = (t: number): void => {
      if (!st.scroll) return;
      if (last) {
        acc += ((t - last) / 1000) * (st.speed * st.speed * 1.6 + 6);
        const px = Math.floor(acc);
        if (px) {
          window.scrollBy(0, px);
          acc -= px;
        }
      }
      last = t;
      if (
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 2
      ) {
        st.scroll = 0;
        drawTools();
        void keepAwake(false);
        return;
      }
      raf = requestAnimationFrame(step);
    };
    const toggleScroll = (on: number): void => {
      st.scroll = on;
      last = 0;
      cancelAnimationFrame(raf);
      if (on) raf = requestAnimationFrame(step);
      void keepAwake(!!on);
      drawTools();
    };
    songEl.addEventListener(
      "touchstart",
      () => {
        if (st.scroll) toggleScroll(0);
      },
      { passive: true },
    );

    const act = (a: string): void => {
      if (a === "t-") st.transpose = st.transpose <= -11 ? 0 : st.transpose - 1;
      if (a === "t+") st.transpose = st.transpose >= 11 ? 0 : st.transpose + 1;
      if (a === "c-") st.capo = Math.max(0, st.capo - 1);
      if (a === "c+") st.capo = Math.min(11, st.capo + 1);
      if (a === "s") return toggleScroll(st.scroll ? 0 : 1);
      if (a === "s-") st.speed = Math.max(1, st.speed - 1);
      if (a === "s+") st.speed = Math.min(10, st.speed + 1);
      if (a === "f-") {
        st.fs = Math.max(11, st.fs - 1);
        save({ fontSize: st.fs });
      }
      if (a === "f+") {
        st.fs = Math.min(30, st.fs + 1);
        save({ fontSize: st.fs });
      }
      if (a === "ig" || a === "iu") {
        st.inst = a === "ig" ? "guitar" : "ukulele";
        s["instrument"] = st.inst;
      }
      if (a === "hc") st.chords = !st.chords;
      drawTools();
      drawSong();
      void persistPrefs();
    };
    $("#tools").onclick = (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")
        ?.dataset["a"];
      if (a) act(a);
    };
    songView = { id: s.id, st, act };
    markOpened(s.id);
    songEl.onclick = (e) => {
      const c = (e.target as HTMLElement).closest<HTMLElement>("[data-c]")
        ?.dataset["c"];
      if (!c || !isChord(c.replace(/\*$/, ""))) return;
      chordSheet(lookupTok(c), show(c), st.inst);
    };
    onLeave(() => {
      cancelAnimationFrame(raf);
      void keepAwake(false);
      songView = null;
    });
    await player.show(s);
  }

  function chordSheet(tok: string, label: string, inst: string): void {
    const hit = lookup(inst, tok);
    let i = 0;
    sheet(
      `<div class="row"><h3 class="grow">${esc(label)}</h3><span class="mut small">${INST[inst] ?? inst}</span><button class="btn ghost sm" data-close>Schließen</button></div><div id="cs"></div>`,
      (el) => {
        const draw = (): void => {
          const p = hit?.positions[i];
          if (!hit || !p) {
            $("#cs", el).innerHTML =
              '<p class="empty">Für diesen Akkord habe ich kein Griffbild.</p>';
            return;
          }
          audio.warm(); // Gitarrenaufnahmen im Hintergrund laden
          const data = db()[inst as Instrument];
          $("#cs", el).innerHTML =
            `<div style="padding:10px 0">${chordSvg(p, data.strings, { lefty: S.lefty, size: 1.5 })}</div>
        <div class="row"><button class="btn" id="pv" ${i ? "" : "disabled"}>‹</button><div class="grow" style="text-align:center" class="mut">Griff ${i + 1} von ${hit.positions.length}</div><button class="btn" id="nx" ${i < hit.positions.length - 1 ? "" : "disabled"}>›</button></div>
        <button class="btn pri" id="pl" style="width:100%;margin-top:10px">${I.sound} Anhören</button>`;
          $("#pv", el).onclick = () => {
            i--;
            draw();
          };
          $("#nx", el).onclick = () => {
            i++;
            draw();
          };
          $("#pl", el).onclick = () => audio.strum(chordMidis(p, data.tuning));
        };
        draw();
      },
    );
  }

  function songMenu(s: LibrarySong): void {
    const sv = songView;
    const open =
      sv && sv.id === s.id && (s.kind === "chordpro" || !s.kind) ? sv : null;
    sheet(
      `<div class="row"><h3 class="grow" style="color:var(--os-color-text-primary);font-size:20px">${esc(s.title)}</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    ${
      open
        ? `<div class="card" style="margin-top:10px"><ul class="list">
      <li class="set"><div class="l">Schriftgröße</div><div class="row" style="gap:6px"><button class="btn sm" data-sa="f-">A−</button><span class="num" id="m-fs" style="min-width:28px;text-align:center">${open.st.fs}</span><button class="btn sm" data-sa="f+">A+</button></div></li>
      <li class="set"><div class="l">Instrument</div><div class="seg" id="m-in"><button data-sa="ig" class="${open.st.inst === "guitar" ? "on" : ""}">Gitarre</button><button data-sa="iu" class="${open.st.inst === "ukulele" ? "on" : ""}">Ukulele</button></div></li>
      <li class="set"><div class="l">Akkorde anzeigen</div><button class="sw${open.st.chords ? " on" : ""}" id="m-hc" data-sa="hc" role="switch" aria-checked="${open.st.chords}" aria-label="Akkorde anzeigen"><i></i></button></li></ul></div>`
        : ""
    }
    <ul class="list" style="margin-top:8px">
      <li><a class="item" id="m-tr">Backing Track hinzufügen</a></li>
      ${s.builtin ? "" : '<li><a class="item" id="m-sw">Titel und Interpret tauschen</a></li>'}
      ${s.kind === "chordpro" ? '<li><a class="item" id="m-ex">Als ChordPro-Datei sichern</a></li><li><a class="item" id="m-pr">Drucken</a></li>' : ""}
      ${s.builtin && s.updatedAt ? '<li><a class="item" id="m-rs">Auf Original zurücksetzen</a></li>' : ""}
      <li><a class="item" id="m-del" style="color:var(--os-color-danger)">${s.builtin ? "Startsong ausblenden" : "Song löschen"}</a></li>
    </ul>`,
      (el, close) => {
        $$("[data-sa]", el).forEach(
          (b) =>
            (b.onclick = () => {
              if (!open) return;
              open.act(b.dataset["sa"] ?? "");
              const v = open.st;
              $("#m-fs", el).textContent = String(v.fs);
              $$("#m-in button", el).forEach((x) =>
                x.classList.toggle(
                  "on",
                  (x.dataset["sa"] === "ig") === (v.inst === "guitar"),
                ),
              );
              const hc = $("#m-hc", el);
              hc.classList.toggle("on", v.chords);
              hc.setAttribute("aria-checked", String(v.chords));
            }),
        );
        $("#m-tr", el).onclick = async () => {
          const fl = await pick({
            accept: AUDIO_EXT.map((e) => "." + e).join(",") + ",audio/*",
            multiple: true,
          });
          if (!fl.length) return;
          const ids: string[] = [];
          for (const f of fl) {
            const id = uid();
            await fileDb.put({
              id,
              name: f.name,
              type: f.type || "audio/mpeg",
              size: f.size,
              blob: await own(f, f.type || "audio/mpeg"),
            });
            ids.push(id);
          }
          const cur = await getSong(s.id);
          if (!cur) return;
          cur["tracks"] = [
            ...((cur["tracks"] as string[] | undefined) || []),
            ...ids,
          ];
          await saveSong(cur);
          close();
          persist();
          route();
        };
        const swap = $opt("#m-sw", el);
        if (swap)
          swap.onclick = async () => {
            const cur = await getSong(s.id);
            if (!cur) return;
            [cur.title, cur.artist] = [cur.artist || "", cur.title || ""];
            await saveSong(cur);
            close();
            persist();
            route();
          };
        const ex = $opt("#m-ex", el);
        if (ex)
          ex.onclick = () => {
            download(
              new Blob([s.text ?? ""], { type: "text/plain" }),
              (s.title || "song").replace(/[\\/:*?"<>|]/g, "_") + ".cho",
            );
            close();
          };
        const pr = $opt("#m-pr", el);
        if (pr)
          pr.onclick = () => {
            close();
            setTimeout(() => window.print(), 100);
          };
        const rs = $opt("#m-rs", el);
        if (rs)
          rs.onclick = async () => {
            if (player.songId() === s.id) player.hide();
            const o = await songDb.get(s.id);
            for (const t of (o?.["tracks"] as string[] | undefined) || [])
              await fileDb.del(t);
            await songDb.del(s.id);
            close();
            route();
          };
        $("#m-del", el).onclick = async () => {
          await removeSong(s);
          close();
          nav("#/songs");
        };
      },
    );
  }

  return { viewSong };
}
