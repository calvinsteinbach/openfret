# Migrationsplan und Fortschritt

Nach jedem Schritt: `npm run check` und `npm run test:e2e` grün, dann ein Commit auf `architektur-migration`.

## Bestand (2026-12-13)
public/: rund 3.700 Zeilen JavaScript ohne Typen. Größte Dateien: songs.js (Startsongs, Daten), player.js und player/* (neu gebaut, mit Unit- und Browsertests), audio.js (Gitarrenklang, Stimmgerät, Metronom), song-view.js, tuner-view.js, music.js (Akkorde, Transponieren, ChordPro), store.js (Speicher, Sicherung). src/ enthält Verträge ohne Implementierung (Transport, Mixer, Looper …) und isDownbeat.

## Reihenfolge (nach Risiko und Nutzen)
1. **Bundle-Brücke und erste Funktion** (fertig): isDownbeat ersetzt die Taktrechnung in grid.js.
2. **Reine Logik nach src/music**: music.js, loop-math, grid (erledigt), Tuning-Tabellen aus tuner-view.js. Kein DOM, gut testbar, geringes Risiko. Je Datei: Referenztests zuerst, dann Wechsel.
3. **Speicher nach src/storage** (erledigt).
4. **Audio-Kern**: audio.js (erledigt). Wiedergabe-Motor (erledigt). Offen: Mixer und Looper-Verträge (src/audio/Mixer.ts, Looper.ts, Recorder.ts sind noch reine Schnittstellen ohne Implementierung, weil die App keine Mehrspur-Funktion hat), beats.js (klassische Takt-Erkennung) nach src/audio/dsp.
5. **KI-Schicht**: nn.js und beatnn-worker.js nach src/ai (ModelManager mit Quelle, Version, Lizenz, Prüfsumme; Worker mit Abbruch und Fortschritt).
6. **Oberfläche**: Views nach src/features und src/ui, zuletzt, weil sie von allem abhängen. Stem-Modell nur nach gesonderter Prüfung (Lizenz, Laufzeit, Speicher).

## Erledigt
- Gerüst auf aktuellen main-Stand übertragen, check-Skript um alte Tests erweitert.
- Schritt 6: Wiedergabe-Motor des Players (player/engine.js) nach src/audio/PlaybackEngine. Prüfung: ein festes Drehbuch mit 21 Aufnahmepunkten (Element und Engine, Wechsel, Loop setzen und verschieben, Sprung aus dem Loop, Tempo und Training, Pause zwischen Runden, Hintergrund, Ende, Abbau) lief durch den alten Code und ergab tests/golden/engine-scenario.json. Der neue Code erzeugt dieselbe Aufzeichnung (Positionen, Hook-Aufrufe, Aufrufe an Kontext und Audio-Element).
- Schritt 5 (Audio, erster Teil): audio.js ist zerlegt. Reine Teile: music/rhythm/meter (Taktarten, Tempobezeichnungen), audio/dsp/pitch (MPM mit Oberton-Verfeinerung) und audio/dsp/polyphonic (Spektrumanalyse und Glättung). Web-Audio-Teile mit eingespeisten Browser-Schnittstellen: audio/context (Kontext, iOS-Freischaltung), Metronome (Vorausplanung), Sampler (Gitarrenaufnahmen, Strum), Tuner (Mikrofon). Referenzen aus dem alten Code: tests/golden/pitch.json (14 synthetische Signale, bitgleiche Ergebnisse), polyphonic.json (Zustandsfolge über 12 Messungen), metronome-schedule.json (12 Szenen, alle Klicks und Anzeige-Rückrufe auf der Audiozeit). tests/audio nutzt eine Attrappe des Audio-Kontexts (tests/helpers/fake-audio.ts). public/audio.js ist nur noch Verdrahtung, public/pitch.js entfällt. Der Rauschtest startet echte Anschläge und den Taktgeber im Browser.
- Schritt 4: Speicher nach src/storage (database/idb mit Migrationen, repositories für Songs und Einstellungen, files, backup). Gleiche Datenbank (openfret, Version 1), gleiche Datensatzformen, gleiche Sicherungsdatei (Version 1). Neu: Sicherungen werden vor dem Schreiben vollständig geprüft und entschlüsselt (kaputte oder neuere Dateien ändern nichts). 25 Tests mit Fake-IndexedDB (inklusive simuliertem Abbruch der Transaktion) und tests/e2e/storage.mjs in echtem Chromium mit Altdaten im früheren Format, auch über einen Seitenneustart. public/store.js reicht nur noch weiter. `npm run test:browser` führt alle drei Browsertests aus.
- Schritt 3: Player-Logik nach TypeScript: core/format (clamp, esc, fmtTime, createId), music/rhythm/grid und loop-math (inkl. Tap-Tempo), features/player/{state, format, loops, grid-actions}. Die fünf bestehenden Testdateien laufen unverändert in ihren Aussagen weiter, nur die Importe zeigen auf src (jetzt unter vitest, 163 Tests). public/util.js, grid.js und player/{loop-math, format, loops, grid-actions, state}.js sind entfernt. Der Ablauf in loops.ts bekommt die ID-Erzeugung als Parameter statt store.js zu importieren.
- Schritt 2: music.js nach src/music (pitch, chords, transpose, chordpro) in strengem TypeScript. Referenz: tests/golden/music.json, erzeugt aus dem alten Code (1.505 Transponierfälle, 32 Songs, Akkordsuche). Alle sieben Oberflächendateien importieren aus bundle/core.js, public/music.js ist entfernt. Neuer Rauchtest tests/e2e/smoke.mjs (`npm run test:smoke`) öffnet alle Bereiche und meldet JavaScript-Fehler.
- Schritt 1: Bundle-Pipeline (Vite → build/bundle/core.js → dist/pwa/bundle, im SW-Cache, im Workflow). grid.js nutzt isDownbeat. Zusatztests für gridLines mit Auftakt.

## Technische Schulden
- Der Import einer Sicherung schreibt Dateien, Songs und Einstellungen in getrennten Transaktionen. Geprüft wird vorher alles, aber ein Abbruch mitten im Schreiben (Speicher voll) lässt einen Teil eingespielt. Eine Transaktion über beide Speicher wäre möglich, braucht aber große Mengen Arbeitsspeicher bei Audiodateien.
- library.js und die Ansichten greifen noch auf die Songs-Struktur ohne Typen zu (StoredSong hat einen offenen Index).
- Das Grid kennt keine Taktart (fest 4 Schläge). shiftGrid und fitConst rechnen ebenfalls mit 4. Für 3/4 oder 6/8 braucht meta einen Wert beatsPerBar.
- Offline-Neustart mit dem neuen Bundle ist nur über die SW-Dateiliste geprüft, nicht im Browser. Gerätetest auf iPhone und Android steht aus.
- Der Player-Browsertest ist einmal von sechs Läufen direkt nach einem Build mit einer Abweichung gescheitert (die Ausgabe wurde nicht gesichert) und danach fünfmal ohne Abweichung durchgelaufen. Als mögliche Flatterstelle merken (Zeittoleranz ±1 s bei laufender Wiedergabe).
- Die Python-Build-Schritte setzen jetzt npm voraus (README „ohne npm“ ist überholt).
- e2e gehört nicht zu `npm run check` (braucht Chromium) und ist nicht in check.yml.
- Die leeren Zielordner in src/ sind in Git unsichtbar, bis sie Dateien enthalten.
