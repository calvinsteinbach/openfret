# Architekturentscheidungen

## E1: Migration im Bestandsrepo, nicht im Zip-Stand (2026-12-13)
Das gelieferte Gerüst (AGENTS.md, src, Konfigurationen) lag auf einem älteren Stand von public/. Es wurde auf den aktuellen Stand von main (neu gebauter Player) übertragen, auf dem Branch `architektur-migration`. Der Zip-Stand ist damit nicht mehr maßgeblich.

## E2: Strangler-Migration über ein Bundle
Die Oberfläche in public/ bleibt ohne Build-Schritt lauffähig und wird Datei für Datei durch TypeScript aus src/ ersetzt. Der einzige Übergang ist src/app/bridge.ts → bundle/core.js. Neue Funktionen kommen nur über diese Brücke in die App. Sobald ein Bereich vollständig in src liegt, wird der alte Pfad entfernt.

## E3: Vite im Bibliotheksmodus statt eigener Bundler
Vite ist bereits Entwicklungsabhängigkeit. Der Bundle-Schritt braucht deshalb keine weitere Abhängigkeit. Ausgabe ohne Hash und unminifiziert (klein, lesbar). Cache-Busting übernimmt der bestehende ?v=-Mechanismus des Python-Builds.

## E4: Abhängigkeitsinjektion zwischen altem und neuem Code
public/grid.js bekommt isDownbeat als Parameter (makeGrid({ …, isDownbeat })). So bleibt grid.js unter Node ohne Browser-Bundle testbar: die Tests importieren src/music/rhythm/bar.ts direkt (Node entfernt die Typen selbst).

## E5: Taktzählung im Grid
isDownbeat(index, beatsPerBar) zählt Schläge, nicht Notenwerte. Das Grid arbeitet mit 4 Schlägen pro Takt (Viertel, wie bisher in grid.js). Für 6/8 als zwei punktierte Viertel müsste ein Aufrufer 2 übergeben, für sechs Achtel 6. Das Grid kennt noch keine Taktart (siehe Schulden).

## E6: Zwei Testläufer
Neue Tests sind *.test.ts unter vitest. Die bestehenden *.test.mjs bleiben unverändert unter node --test (`test:legacy`), Prettier formatiert sie nicht um. Der Browsertest läuft gegen dist/pwa, damit er das echte Bundle und den Offline-Cache-Stand sieht.

## E7: Platzierung nach den Importregeln
Die FFT liegt in core/dsp, weil ai und audio sie beide brauchen und ai nicht auf audio zugreifen darf. Der Worker der klassischen Beat-Erkennung liegt in audio/worklets, der Worker für Beat This! in ai/workers (so sieht es docs/ARCHITEKTUR.md vor). Nur src/app kennt Browser-Globals (browser-storage, browser-audio, browser-ai); alles darunter bekommt seine Schnittstellen übergeben und ist mit Attrappen testbar.

## E8: Ersetzte Platzhalter-Verträge
Die ursprünglichen Schnittstellen in src/ai (AIEngine, JobScheduler, ModelManager mit ensureInstalled, RuntimeManager) und das Metronome-Interface in src/audio waren Skizzen ohne Verwendung. ModelManager und Metronome sind durch die tatsächlich benötigten Verträge ersetzt. Die übrigen Skizzen (Transport, Mixer, Looper, Recorder, Track, AIEngine, JobScheduler, RuntimeManager) bleiben als Verträge stehen, haben aber keine Implementierung, weil die App heute keine Funktion dafür hat (siehe Schulden).

## E9: Worker als klassische Skripte
Der Beat-This!-Worker lädt die ONNX-Laufzeit (public/ort, nicht im Bundle) per importScripts. Das geht nur in klassischen Workern, nicht in Modul-Workern. Deshalb werden beide Worker im IIFE-Format gebündelt (tools/build_bundle.mjs) und über ihre Adresse mit ?v= gestartet.

## E10: Referenztests aus dem alten Code
Wo es keinen Browser braucht, wurde der alte Code einmal mit synthetischem Material ausgeführt und die Ausgabe als Referenz gespeichert (tests/golden). Die neuen Tests verlangen bitgleiche Ergebnisse. Die Erzeuger waren Wegwerfskripte und sind mit dem alten Code gelöscht, damit niemand die Referenz versehentlich aus neuem Code neu schreibt.

## E11: Eine Wurzel der Anwendung
src/app/main.ts ist die einzige Stelle, die Speicher, Klang, KI, Bibliothek, Player und Ansichten verdrahtet und den Router betreibt. public/app.js übergibt nur Adressen (App-Ordner, Version, Worker-Adressen mit ?v=). Ansichten bekommen alle Abhängigkeiten als Parameter und sind dadurch ohne Browser testbar.

## E12: Reine HTML-Funktionen mit Referenz
Ansichten erzeugen ihr HTML in reinen Funktionen (View-Model rein, Text raus). Sie sind gegen die Ausgabe des alten Codes abgesichert (Goldens), die Bedienung gegen Browser-Tests mit echtem Chromium.

## E13: Stem-Spuren als gewöhnliche Spuren
Getrennte Spuren werden als WAV-Dateien gespeichert und an song.tracks gehängt, nicht in einer eigenen Struktur. Dadurch laufen Wiedergabe, Wellenform, Grid, Cues und Loops ohne Änderung, und alte Sicherungen bleiben lesbar (neue Spuren sind einfache Dateien). Preis: kein gleichzeitiges Abspielen mehrerer Stems (Mischer fehlt) und viel Speicher.

## E14: Modell des Stem-Exports
HTDemucs im Export von timcsy, weil er ein einzelnes ONNX mit eingebettetem Gewichtssatz ist, die Spektrogramm-Rechnung aber außerhalb liegt (die haben wir in TypeScript, getestet, und gegen das echte Modell gemessen). Die Größe (172 MB) und der Download bleiben freiwillig und werden vor der Nutzung per Größe und SHA-256 geprüft.
