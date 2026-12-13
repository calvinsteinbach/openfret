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

## E13: Spurtrennung zurückgenommen
Die Spurtrennung (HTDemucs im Browser) läuft auf Mobilgeräten nicht stabil (Absturz auf iPhone 13 Pro Max) und am Desktop nicht verlässlich, die App kann ohne Cross-Origin-Isolation nur einen Prozessorkern nutzen. Statt ein fehleranfälliges Feature zu behalten, wurde es samt Mixer entfernt. Beibehalten wurden das Löschen einzelner Spuren, die Taktart im Grid und das atomare Einspielen von Sicherungen.

## E14: Stimmgerät robuster und neue Anzeige
Erkennung: Das chromatische Gerät nimmt ein Fenster von 16384 Werten (tiefe Saiten brauchen viele Perioden), akzeptiert Klarheit ab 0,7 und korrigiert Oktavfehler nach oben, wenn bei 1,5 und 2,5 mal der gefundenen Frequenz Obertöne liegen (tiefes E mit schwachem Grundton). Das polyphone Gerät nutzt bis zu acht Obertöne je Saite. Es wertet in zwei Durchgängen: Zuerst zählen nur Töne, die keine andere Saite überdeckt. Danach dürfen klingende Saiten auch Töne verwenden, die nur mit stillen Saiten zusammenfallen, und die verstimmte Lage klingender Nachbarn wird mitgerechnet. Eine Saite gilt als aktiv, wenn mindestens zwei Obertöne herausragen (Netzbrummen mit einer einzelnen Spitze löst nichts aus). Bekannte Grenze: Schlägt man alle sechs Saiten gleichzeitig an, fallen bei der hohen E-Saite alle Teiltöne mit denen der tiefen zusammen; sie wird dann erst beim Einzelanschlag gemessen.
Anzeige: Statt der Punktmatrix zeichnen scene-poly.ts und scene-single.ts auf Canvas, bewusst ruhig nach dem Vorbild klarer Tuner-Apps (großer Notenname, waagerechte Skala mit Marker, Streifenband beim Strobe; senkrechte Skala je Saite); motion.ts enthält die testbare Rechnung. Die Browsertests prüfen nur noch, dass die Zeichenflächen etwas zeigen, weil sich die Bilder bewegen.

## E15: Stabilität des Stimmgeräts
Nach dem Vorbild guter Tuner (Median gegen Ausreißer, Note-Lock mit Bestätigung, Glättung in Cent, Zurücksetzen bei Stille und Sprüngen): src/audio/dsp/stabilizer.ts im chromatischen Gerät, dazu eine Quelle zur Zeit (Obertonsuche der Sollsaiten, sonst allgemeine Erkennung). Polyphon: Median über die letzten fünf Messwerte und adaptive Glättung je Saite. "Gestimmt" braucht eine Haltezeit (250 ms chromatisch, 350 ms je Saite) und bleibt bis 5,5 Cent. Ein neuronales Netz (SwiftF0, MIT, 135 KB) wurde geprüft, aber nicht eingebaut: Es gibt keinen Gitarren-Test, und die Genauigkeit unter 10 Cent liegt im Benchmark bei etwa 68 %.

## E16: Retro-LED-Anzeige
Die Anzeige ist ein LED-Gerät: Notenname als Punktmatrix, LED-Zeile von -50 bis +50 Cent mit weich gleitender Marke, Lampen für zu tief, gestimmt und zu hoch, beim Einschalten ein Lichtlauf, im Leerlauf ein Scanner. Strobe als zwei gegenläufige LED-Ketten, die bei gestimmtem Ton stehen bleiben. Polyphon: eine LED-Säule je Saite mit Lampe oben und einer Lichtwelle, wenn alle gestimmt sind. Zeichner und Zeichensatz in led.ts.

## E17: Gerät statt Fläche
Das Stimmgerät wird wie ein echtes Gerät gezeichnet (device.ts): gebürstetes Graphitgehäuse mit Fase, Schrauben, Siebdruck, eingelassenes Fenster mit Glasreflex. Gehäuse und Glas werden einmal pro Größe vorgerendert, die Szenen zeichnen nur ins Fenster. LEDs haben Fassung, Linse mit Glanzpunkt, weißglühenden Kern und Schein (led.ts). Es sind reine Canvas-Zeichnungen, keine Bilder.

## E18: Stimmpedal, Bedienung am Gerät, keine Referenztöne
Das Stimmgerät ist ein Effektpedal nach dem Vorbild klassischer Stimmpedale (weißes Gussgehäuse, große Trittfläche mit Gummiauflage, Klinkenbuchsen an den Seiten, schwarze Frontplatte mit Display), ohne fremde Marken: Beschriftung OPENFRET, "Polyphonic Tuner" bzw. "Chromatic Tuner". Ersetzt E17.
Bilder: tools/render_pedal.py baut das Pedal in Blender und rendert es mit Cycles (Draufsicht, orthografisch, damit das Displayfenster ein Rechteck bleibt). Lack mit Klarlack und Orangenhaut, gebürstetes Alu am Knopf, Gummi mit Korn, Glas mit Fresnel-Reflex und Staub, weiche Softbox-Beleuchtung, Schatten über einen Schattenfänger (nur vom Oberlicht, per Light Linking, damit er ins Bild passt). Maße in Bildpixeln stehen in src/features/tuner/device-layout.json, gelesen von Blender und App. Die Szene wird zusätzlich als tools/pedal.blend gespeichert.
Schichten: body.webp (ganzes Pedal, Fenster leer), darüber deckungsgleiche Ausschnitte mit weichem Rand: knob-0..4 (Drehregler in fünf Stellungen, das Licht bleibt fest, Zwischenstellungen werden überblendet), title-chromatic, foot-down, button-down, led-mic/needle/strobe. Die LEDs zeichnet die App live ins Fenster (scene-poly.ts, scene-single.ts, ans breite Fenster angepasst, Notennamen jetzt unter den Säulen), darüber der Glasreflex additiv und ein Innenschatten der Lünette. Zusammen rund 230 KB.
Bedienung: Unsichtbare Knöpfe liegen über den Teilen (Tastatur, Screenreader). Fußschalter = Mikrofon an/aus, gestartet direkt im Klick (iOS-Freigabe); bei aus zeigt das Display "MIC OFF". Drehregler: Tippen, Ziehen oder Pfeiltasten (role=switch) wechselt Polyphonic/Chromatic; der Knopf dreht animiert, der Titel blendet um, das Display geht kurz aus. Taster VIEW wechselt Nadel/Strobe, zwei LEDs zeigen die Wahl. Die MIC-LED leuchtet, solange das Mikrofon läuft.
Referenztöne entfallen samt Saiten-Knöpfen, Zielsaiten-Wahl (pickGoal nimmt immer die nächste Saite) und Sampler.refTone; Akkorde, Songs und Metronom nutzen den Sampler unverändert.

## E19: Kompaktes Doppelpedal, Stimmung am Pedal, flüssiger Regler
Das Pedal ist kompakter (Bild 860 × 1080, Gehäuse etwa 1,32 hoch zu breit) und hat wie Doppelpedale zwei Fußschalter nebeneinander: links MIC ON/OFF (Mikrofon), rechts TUNING ▸. Tippen auf TUNING schaltet zur nächsten Stimmung (ringsum, alle 14 bleiben erreichbar), lang halten (550 ms) springt zum nächsten Instrument; Tastatur: Pfeil links/rechts = Stimmung zurück/vor, hoch/runter = Instrument. Die Stimmung steht als LED-Schrift oben im Display (immer in normalen Proportionen: zu lang wird gleichmäßig kleiner, notfalls ruhiger Lauftext), nach einem Wechsel kurz groß und an Leerzeichen umbrochen; sie bleibt auch bei ausgeschaltetem Mikrofon lesbar. Gespeichert wird sie wie bisher (S.tuning). Das Auswahlfeld, die Statuszeilen und der Hilfetext unter dem Pedal entfallen; für Screenreader gibt es eine unsichtbare Statuszeile (Stimmung, Mikrofonfehler, alle Saiten gestimmt), Mikrofonfehler stehen zusätzlich im Display.
Größe: Das Pedal passt sich Breite und sichtbarer Höhe an (visualViewport, unterer Seitenabstand mit Tab-Leiste und Safe Area); die kleinere Grenze gewinnt. Bei 390 × 844 und 375 × 667 ist die ganze Seite ohne Scrollen sichtbar.
Regler: 21 vorgerenderte Stellungen in 5°-Schritten statt 5 überblendeter (kein Doppelbild), Drehung mit Easing in 180 ms, die Anzeige geht nur beim Überstreichen der Mitte für rund 50 ms aus, beim Umschalten läuft kein Einschaltlauf. Polyphonic und Chromatic teilen sich das Mikrofon über einen Pool mit 600 ms Nachlauf (createMicPool in src/audio/Tuner.ts): Beim Umschalten wird nur die Analyse getauscht, das Mikrofon nicht neu angefragt und der iOS-Audiomodus nicht hin- und hergeschaltet. Messung im Headless-Browser bei 12 schnellen Umschaltungen mit laufendem Mikrofon: 119 Bilder, Mittel 16,7 ms, Maximum 16,8 ms, keine Aussetzer.

## E20: Ein Fußschalter, zwei Drehregler, Pedal füllt die Höhe
Ersetzt in E19 das Doppelpedal: Der zweite Fußschalter sah nicht nach Pedal aus, gewünscht war ein Regler. Das Pedal hat wieder einen großen Fußschalter (Mikrofon an/aus, Prägung OPENFRET). Auf der schwarzen Frontplatte unter dem Display sitzen symmetrisch zwei gleiche Alu-Drehregler: links MODE (POLY/CHROM, zwei Stellungen wie bisher), rechts TUNING mit einer Raste je Stimmung (14). Die Rasten sind als Striche rund um den Regler gedruckt, nach Instrument gruppiert: je Gruppe ein Bogen mit Kürzel (GTR, UKE, BASS, CHR) und eine kleine Lücke zur nächsten Gruppe; die Winkel stehen in device-layout.json (tuningKnob.angles, Bereich etwa ±126°). Dazwischen der Taster VIEW mit den LEDs NEEDLE und STROBE links und rechts; die MIC-LED sitzt auf dem Gehäuse zwischen OUTPUT und INPUT.
Bedienung TUNING: Tippen = nächste Raste (nach CHR zurück zu GTR Standard), Ziehen dreht den Knopf stufenlos um seine Mitte (relativ zum Griffpunkt, kein Sprung unter den Finger, am Anschlag Schluss) und wählt dabei laufend die nächste Raste, beim Loslassen rastet er ein. Tastatur: Pfeile = Stimmung zurück/vor, Bild auf/ab = Instrument, Pos1/Ende = erste/letzte. Kein langes Halten mehr: Die Instrumentengruppen sind auf der Skala sichtbar und per Ziehen direkt erreichbar. Für Screenreader ist der Regler ein Schieberegler (role=slider, aria-valuetext = Name der Stimmung).
Bilder: Beide Regler sind ohne Markierung ins Gehäusebild gerendert (rund, das Licht ändert sich beim Drehen nicht). Die Markierung zeichnet die App als gedrehte weiße Linie; so drehen beide stufenlos mit Easing und ohne Doppelbild, und die 21 Reglerbilder entfallen (public/tuner rund 200 KB).
Größe: Form und Proportionen richten sich nach dem Bildschirm. Das Pedal nimmt die volle Breite (bis 440 px); bleibt Höhe übrig, wird ein Streifen mitten durchs Display gestreckt (Fenster, Lünette, Platten- und Gehäuserand laufen dort senkrecht gleichförmig, layout.stretch), höchstens um 420 Bildpixel. Ein hoher Bildschirm bekommt so ein größeres Display statt Leerraum; auf kleinen Bildschirmen (375 × 667) wird das Pedal schmaler und ungestreckt. Die Unterkante endet über dem Verlauf der Tab-Leiste. Bedienflächen: Regler je rund 168 Bildpixel (≥ 60 CSS-Pixel), Fußschalter fast die ganze untere Hälfte.
