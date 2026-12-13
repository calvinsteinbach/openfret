import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  createImporter,
  groupKey,
  guessInstrument,
  titleFromName,
} from "../../src/features/songbook";
import { buildZip } from "../helpers/zip";

interface Golden {
  name: string;
  result: unknown;
  puts: { kind: string; rec: Record<string, unknown> }[];
}
const golden = JSON.parse(
  readFileSync("tests/golden/import.json", "utf8"),
) as Golden[];
const file = (name: string, body: string, type = ""): File =>
  new File([body], name, { type });

const zip = buildZip([
  {
    name: "ordner/Band - Lied.txt",
    data: new TextEncoder().encode("{title: Z}\n[C]x"),
  },
  { name: "__MACOSX/x.txt", data: new Uint8Array(1) },
  { name: "ordner/.versteckt", data: new Uint8Array(1) },
  { name: "ordner/Band - Lied (backing).mp3", data: new Uint8Array(5) },
]);
const inputs: Record<string, File[]> = {
  text: [
    file("Artist - Titel.txt", "{title: Mein Lied}\n{artist: Wer}\n[Am]Hallo"),
  ],
  "text+audio": [
    file("Song.cho", "[C]a"),
    file("Song (backing).mp3", "abc", "audio/mpeg"),
    file("Song_bt.wav", "abcd"),
  ],
  "nur audio": [file("Band - Stück.m4a", "xx")],
  "pdf+bild+unbekannt": [
    file("Noten.pdf", "p", "application/pdf"),
    file("Foto.jpg", "j"),
    file("x.exe", "x"),
    file(".hidden.txt", "h"),
  ],
  ukulele: [file("Uke Song.txt", "Ukulele Lied\n[C]a")],
  zip: [new File([zip as BlobPart], "paket.zip")],
};

describe("Import entspricht dem früheren Verhalten", () => {
  it.each(golden)("$name", async (g) => {
    const puts: Golden["puts"] = [];
    let n = 0;
    const importer = createImporter({
      uid: () => "id" + ++n,
      persist: () => puts.push({ kind: "persist", rec: {} }),
      songs: {
        put: async (r) => void puts.push({ kind: "song", rec: { ...r } }),
      },
      files: {
        put: async (r) =>
          void puts.push({
            kind: "file",
            rec: {
              ...r,
              blob: undefined,
              blobSize: r.blob?.size,
              blobType: r.blob?.type,
            },
          }),
      },
    });
    const result = await importer.importFiles(inputs[g.name] ?? []);
    const normalized = JSON.parse(
      JSON.stringify(puts, (k, v: unknown) => (k === "createdAt" ? "T" : v)),
    ) as unknown;
    expect(result).toEqual(g.result);
    expect(normalized).toEqual(g.puts);
  });
});

describe("Hilfen des Imports", () => {
  it("Gruppenschlüssel entfernt Backing-Track-Zusätze", () => {
    expect(groupKey("Song - Backing Track.mp3")).toBe("song");
    expect(groupKey("Song (backing).mp3")).toBe("song");
    expect(groupKey("Song_bt.wav")).toBe("song");
    expect(groupKey("Anderes Lied.txt")).toBe("anderes lied");
  });
  it("Titel und Interpret aus dem Dateinamen", () => {
    expect(titleFromName("Band - Lied.txt")).toEqual({
      artist: "Band",
      title: "Lied",
    });
    expect(titleFromName("Mein_Lied.txt")).toEqual({
      artist: "",
      title: "Mein Lied",
    });
  });
  it("Ukulele wird am Namen oder Text erkannt", () => {
    expect(guessInstrument("", "Ukulele/Lied.txt")).toBe("ukulele");
    expect(guessInstrument("für Uke", "")).toBe("ukulele");
    expect(guessInstrument("[C]", "x.txt")).toBe("");
  });
  it("kaputte ZIP-Datei wird gemeldet", async () => {
    const importer = createImporter({
      uid: () => "x",
      persist: () => 0,
      songs: { put: async () => 0 },
      files: { put: async () => 0 },
    });
    await expect(
      importer.importFiles([new File(["kein zip"], "a.zip")]),
    ).rejects.toThrow("Keine gültige ZIP-Datei");
  });
});
