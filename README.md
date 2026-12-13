[Projektstruktur und lokaler Start](docs/ARCHITEKTUR.md) · [Agentenregeln](AGENTS.md)

<img width="1280" height="640" alt="OpenFret Social Preview" src="public/og.png" />

# OpenFret

**frets. not subscriptions.** Gitarren- und Ukulele-App ohne Werbung, ohne Abo, ohne Konto.
Teil von OpenSuite. Von Calvin Steinbach.

**https://calvinsteinbach.github.io/openfret/**

## Installieren

OpenFret ist eine Web-App (PWA). Kein App Store, keine Anmeldung.

**iPhone:** Link in **Safari** öffnen, Teilen-Symbol → **„Zum Home-Bildschirm“**.

**Android:** Link in **Chrome** öffnen, Menü (drei Punkte) → **„Zum Startbildschirm hinzufügen“** oder **„App installieren“**.

Danach OpenFret vom Startbildschirm öffnen.

**Mindestversionen:** iOS 17.5 (Safari), Chrome 123 oder Firefox 120 (Android und Desktop). Auf älteren Geräten stimmen Farben und Karten nicht, weil die Oberfläche moderne CSS-Funktionen nutzt (`light-dark()`). Die Startsongs sind schon da, eigene Songs kommen über das Import-Symbol dazu.

**Datenschutz:** Alles bleibt **nur auf deinem Gerät** im Speicher der App. Es gibt keinen Server, kein Konto und
keine Werbung. Auch der Entwickler sieht nichts. Das Mikrofon wird nur im Stimmgerät benutzt, nichts wird aufgenommen
oder gesendet.

**Optionaler Download:** Wer die neuronale Takt-Erkennung nutzen will (Mehr → Takt-Erkennung oder im Looper unter Grid), lädt
einmalig eine Modelldatei von huggingface.co (Beat This!, MIT-Lizenz, Foscarin, Schlüter, Widmer, ISMIR 2024, ONNX-Export von OpenMIRLab).
Dabei werden nur die Datei abgerufen und keine Daten von dir gesendet. Die Erkennung läuft danach auf dem Gerät.

**Sicherung:** Mehr → Sicherung, mit oder ohne Dateien (PDFs, Bilder, Backing Tracks). Wer OpenFret vom
Home-Bildschirm löscht oder das Handy wechselt, spielt die Sicherung im neuen OpenFret über **Sicherung einspielen**
wieder ein.

## Funktionen

- Songbuch mit Akkorden über dem Text, als ChordPro (`[Am]Text`) oder klassisch mit Akkordzeilen. Transponieren, Capo, Auto-Scroll, Schriftgröße, Griffbilder aller Akkorde im Song. Tabs für Gitarre (6 Saiten) und Ukulele (4 Saiten) werden im Text erkannt
- Eigene Dateien importieren: Text, ChordPro, PDF, Bilder, Audio und ZIP, auch ganze Ordner. Gleich benannte Dateien gehören zu einem Song, Audio wird zum Backing Track (zum Beispiel `Song.txt` und `Song - Backing Track.mp3`)
- Songliste mit Sortierung, „Zuletzt geöffnet“, Wischen für Favorit und Löschen und Rückgängig nach dem Löschen
- Looper für Backing Tracks: Wellenform, IN, OUT, Auto-Loop, vier Cues, Tempo 50 bis 125 Prozent ohne Tonhöhenänderung, Tempo-Training und benannte Loops. Der Track liegt dekodiert im Speicher, Loops starten und enden ohne Wartezeit
- Beat-Grid für jeden Track. Es wird beim ersten Öffnen erkannt (klassisch oder mit dem neuronalen Netz Beat This!) und lässt sich von Hand ändern: BPM, ÷2 und ×2, Versatz, Ziehen in der Wellenform, Eins setzen. IN, OUT und Auto-Loop rasten am Grid ein
- Stimmgerät mit dem Mikrofon, mit zwei Modi: Polyphonic für alle Saiten gleichzeitig oder Chromatic für einen Ton mit Nadel oder Strobe. Gitarre (Standard, Drop D, Halbton tiefer, DADGAD, Open G und mehr), Ukulele, Bass und chromatisch. Bedient wird es wie ein Effektpedal: Fußschalter für das Mikrofon und zum Weiterschalten der Stimmung, Drehregler für den Modus
- Metronom mit Taktarten von 2/4 bis 12/8 (auch 5/8, 7/8 und 11/8 mit Gruppierung), italienischen Tempobezeichnungen, Betonung je Schlag, Unterteilung (Achtel, Triole, Sechzehntel, Swing), fünf Klängen, Vorzähler, Tempo-Trainer und stummen Takten
- Akkord-Bibliothek mit über 2.000 Griffen für Gitarre und Ukulele, mehrere Varianten, mit Gitarrenaufnahmen zum Anhören
- 28 gemeinfreie Startsongs und Übungen mit selbst geschriebenen Akkorden und Tabs
- Deutsche (H/B) oder internationale Akkordnamen, Griffbilder für Linkshänder, sechs Akzentfarben, hell und dunkel

## Eigene Tabs und Backing Tracks

Deine Sammlung gehört **nicht** ins Repository. Songtexte, Tabs und Aufnahmen bekannter Songs sind meist
urheberrechtlich geschützt, und eine veröffentlichte PWA ist für jeden mit dem Link abrufbar. Importiere sie
stattdessen in der App (Songs → Import-Symbol). Sie liegen dann nur auf deinem Gerät.

## In English

OpenFret is a guitar and ukulele app without ads, subscriptions or accounts. It runs as a web app (PWA) on iPhone,
Android and desktop: open the link above and add it to your home screen. It has a songbook with chords and tabs,
import for your own collection (text, ChordPro, PDF, images, ZIP, backing tracks), a looper for backing tracks with an
automatic beat grid (optionally using the Beat This! neural network), a chord library with real guitar recordings,
a polyphonic and a single-string tuner, and a professional metronome. Everything stays on your device, there are no
network requests for your data. The app is in German for now. Free for personal and noncommercial use, see [License](#lizenz).

## Aufbau des Repositorys

| Ordner | Inhalt |
|---|---|
| `public/` | Einstieg der App: `index.html`, `app.js` (startet die App aus dem Bundle), `version.js`, Stylesheets und Assets. Der gesamte Code liegt als TypeScript in `src/` und wird zu `bundle/core.js` gebündelt (siehe `docs/ARCHITEKTUR.md`) |
| `public/samples/guitar/` | 37 Gitarrentöne (D2 bis D5) für den Klang der Akkorde und des Stimmgeräts: Aufnahmen der University of Iowa Electronic Music Studios (Musical Instrument Samples, frei nutzbar ohne Einschränkung), bereitgestellt über [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments). `samples.json` enthält die nachgemessene Stimmung jedes Tons |
| `data/chords-db/` | Akkorddaten von chords-db (MIT) |
| `public/pdf.min.js`, `pdf.worker.min.js` | pdf.js von Mozilla (Apache 2.0), zeigt PDFs mit allen Seiten an. Wird erst beim ersten PDF geladen |
| `public/ort/` | ONNX Runtime Web 1.23.2 (MIT, Microsoft), führt das neuronale Netz im Browser aus. Wird erst geladen, wenn du es benutzt |
| `src/ai/`, `src/ai/workers/` | Download und Ausführung des optionalen neuronalen Netzes (Beat This! zur Takt-Erkennung): Vorverarbeitung, Netz, Nachbearbeitung im Web Worker |
| `tools/build_chords.py` | Baut `public/chords.json` aus `data/chords-db` |
| `tools/build_pwa.py` | Baut die PWA mit Service Worker nach `dist/pwa`, die Versionsnummer ergibt sich aus der Anzahl der Commits |
| `tools/make_icons.py` | Zeichnet die App-Symbole |
| `.github/workflows/pwa.yml` | Baut die PWA bei jedem Push auf `main` und veröffentlicht sie auf dem Branch `gh-pages` |

Lokal ausprobieren: `npm ci && npm run build` und dann `python3 -m http.server -d dist/pwa 8000`,
im Browser `http://localhost:8000` öffnen. Ohne Framework. Für das TypeScript-Bundle braucht der Build Node (siehe docs/ARCHITEKTUR.md): `npm ci && npm run build`.

## Quellen und Lizenzen

- Akkordgriffe: [chords-db](https://github.com/tombatossals/chords-db) von David Rubert, MIT-Lizenz (`data/chords-db/LICENSE`).
- Startsongs: gemeinfreie Texte und Melodien. Akkorde, Tabs und Übungen sind für OpenFret geschrieben.
- Gitarrentöne: Aufnahmen einer Akustikgitarre der [University of Iowa Electronic Music Studios](https://theremin.music.uiowa.edu/) (Musical Instrument Samples, frei nutzbar ohne Einschränkung), bereitgestellt über [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments). Die Stimmung jedes Tons wurde nachgemessen (`public/samples/guitar/samples.json`).
- Neuronales Netz zur Takt-Erkennung (optional, wird von dir geladen): **Beat This!** von Francesco Foscarin, Jan Schlüter und Gerhard Widmer (JKU Linz, ISMIR 2024, MIT-Lizenz), ONNX-Export von [OpenMIRLab](https://huggingface.co/openmirlab/beat-this-onnx). Ausführung mit [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT).
- PDF-Anzeige: [pdf.js](https://github.com/mozilla/pdf.js) von Mozilla (Apache 2.0).

## Lizenz

Copyright © 2026 Calvin Steinbach. Der Code ist öffentlich (source available) und steht unter der
[PolyForm Noncommercial License 1.0.0](LICENSE.md).

Warum keine klassische Open-Source-Lizenz? OpenFret soll für alle Privatleute kostenlos bleiben. Die Lizenz verhindert
nur, dass jemand den Code nimmt und daraus wieder eine App mit Abo oder Werbung macht.

- **Erlaubt:** private Nutzung, Lernen, Hobbyprojekte und Nutzung durch gemeinnützige Organisationen, Schulen und Behörden,
  auch mit eigenen Änderungen.
- **Nicht erlaubt:** kommerzielle Nutzung, zum Beispiel die App oder Teile davon verkaufen, in ein kostenpflichtiges
  Produkt einbauen oder mit Werbung oder Abo anbieten.
- **Kommerzielle Lizenz:** auf Anfrage bei Calvin Steinbach.

Pull Requests sind willkommen. Dafür musst du dem [Contributor License Agreement](CLA.md) zustimmen, siehe
[CONTRIBUTING.md](CONTRIBUTING.md).

Die Lizenz gilt für den Code von OpenFret. Für die eingebundenen Daten und Bibliotheken gelten deren eigene Lizenzen
(siehe „Quellen und Lizenzen“).
