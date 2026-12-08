# OpenFret

**play guitar. not subscriptions.** Gitarren- und Ukulele-App ohne Werbung, ohne Abo, ohne Konto.
Teil von OpenSuite. Von Calvin Steinbach.

**https://calvinsteinbach.github.io/openfret/**

## Installieren

OpenFret ist eine Web-App (PWA). Kein App Store, keine Anmeldung.

**iPhone:** Link in **Safari** öffnen, Teilen-Symbol → **„Zum Home-Bildschirm“**.

**Android:** Link in **Chrome** öffnen, Menü (drei Punkte) → **„Zum Startbildschirm hinzufügen“** oder **„App installieren“**.

## Funktionen

- **Songbuch:** Songs mit Akkorden über dem Text, als ChordPro (`[Am]Text`) oder klassisch mit Akkordzeilen über dem Text.
  Transponieren, Capo, Auto-Scroll, Schriftgröße, Griffbilder aller Akkorde im Song, Akkord antippen zum Anhören.
- **Tabs:** werden im Text automatisch erkannt und sauber dargestellt, für Gitarre (6 Saiten) und Ukulele (4 Saiten).
- **Eigene Sammlung importieren:** Text, ChordPro, PDF, Bilder und Audio. Gleich benannte Dateien werden ein Song,
  Audio wird zum Backing Track (zum Beispiel `Song.txt` und `Song - Backing Track.mp3`). Ganze Ordner gehen auch.
- **Backing-Track-Player:** Loop A bis B, Tempo 50 bis 125 Prozent ohne Tonhöhenänderung.
- **Akkord-Bibliothek:** über 2.000 Griffe für Gitarre und Ukulele, mehrere Varianten, zum Anhören.
- **Stimmgerät:** über das Mikrofon, Gitarre (Standard, Drop D, Halbton tiefer, DADGAD, Open G …), Ukulele, Bass, chromatisch.
- **Metronom:** 30 bis 260 BPM, Takt, Unterteilung, Betonung, Tippen.
- **Startsongs:** 28 gemeinfreie Lieder und Übungen, mit selbst geschriebenen Akkorden und Tabs.
- Deutsche (H/B) oder internationale Akkordnamen, Linkshänder-Griffbilder, hell und dunkel.

**Datenschutz:** Alles bleibt **nur auf deinem Gerät** (IndexedDB im Browser). Es gibt keinen Server, kein Konto und
keine Werbung. Das Mikrofon wird nur im Stimmgerät benutzt, nichts wird aufgenommen oder gesendet.

**Sicherung:** Mehr → Sicherung. Mit oder ohne Dateien (PDFs, Backing Tracks).

## Eigene Tabs und Backing Tracks

Deine Sammlung gehört **nicht** ins Repository. Songtexte, Tabs und Aufnahmen bekannter Songs sind meist urheberrechtlich
geschützt, und eine veröffentlichte PWA ist für jeden mit dem Link abrufbar. Importiere sie stattdessen in der App
(Songs → Import-Symbol). Sie liegen dann nur auf dem Gerät.

## Aufbau des Repositorys

| Ordner | Inhalt |
|---|---|
| `public/` | Die App: `index.html`, `app.js` (Oberfläche), `music.js` (Akkorde, Transponieren, ChordPro), `audio.js` (Klang, Stimmgerät, Metronom), `store.js` (Speicher und Sicherung), `diagram.js` (Griffbilder), `songs.js` (Startsongs) |
| `data/chords-db/` | Akkorddaten von chords-db (MIT) |
| `tools/build_chords.py` | Baut `public/chords.json` aus `data/chords-db` |
| `tools/build_pwa.py` | Baut die PWA mit Service Worker nach `dist/pwa` |
| `tools/make_icons.py` | Zeichnet die App-Symbole |
| `.github/workflows/pwa.yml` | Baut die PWA bei jedem Push auf `main` und veröffentlicht sie auf dem Branch `gh-pages` |

Lokal ausprobieren: `python3 -I tools/build_pwa.py` und dann `python3 -m http.server -d dist/pwa 8000`,
im Browser `http://localhost:8000` öffnen. Ohne Framework, ohne npm.

## Quellen und Lizenzen

- Akkordgriffe: [chords-db](https://github.com/tombatossals/chords-db) von David Rubert, MIT-Lizenz (`data/chords-db/LICENSE`).
- Startsongs: gemeinfreie Texte und Melodien. Akkorde, Tabs und Übungen sind für OpenFret geschrieben.

## Lizenz

[PolyForm Noncommercial 1.0.0](LICENSE.md). Für private und nichtkommerzielle Nutzung frei. Beiträge nur mit [CLA](CLA.md),
siehe [CONTRIBUTING.md](CONTRIBUTING.md).
