# Tests

Keine Zusatzpakete nötig, nur Node (ab Version 22) und für den Browsertest Chromium.

| Befehl | Was | Dauer |
|---|---|---|
| `node --test tests/unit/` | Unit-Tests der reinen Logik und der Steuerungen (Loops, Grid, Formate) ohne Browser | unter 1 s |
| `node tests/e2e/run.mjs` | Verhaltenstests in echtem Chromium gegen die Referenzen: Player (45 Schritte), Metronom (44), Stimmgerät (36, mit Test-Ton statt Mikrofon) und Song-Ansicht (51) | etwa 4 Minuten |
| `node tests/e2e/run.mjs metronome` | nur ein Test (`player`, `metronome`, `tuner` oder `song`) | etwa 1 Minute |
| `node tests/e2e/run.mjs --update` | Referenzen neu schreiben, nachdem eine Änderung am Verhalten oder am HTML gewollt war | etwa 4 Minuten |

**Warum zwei Arten?** Die Unit-Tests prüfen Rechnung und Bedienlogik genau (zum Beispiel exakte Zeiten und Fehlermeldungen). Der Browsertest prüft, dass alles zusammenspielt, und vergleicht auch das erzeugte HTML. Er sieht keine Werte, die die Anzeige rundet, und hört keinen Ton. Beides ergänzt sich.

Die Steuerungen (`player/loops.js`, `player/grid-actions.js`) bekommen Wiedergabe, Grid und Speicher übergeben. In den Tests sind das einfache Attrappen.

Die Browsertests teilen sich `tests/e2e/harness.mjs` (Server, Chromium, Protokoll). Ein neuer Test braucht nur sein Szenario und eine Referenz `<name>.golden.json`.

`metronome.golden.json` enthält eine bewusste Verbesserung gegenüber dem alten Code: Das von Hand eingetippte Tempo wird jetzt übernommen und angezeigt (vorher wirkte der Fehler `TypeError` in `header()` und das Eingabefeld blieb stehen).

Beim Stimmgerät prüft der Browsertest alle 14 Stimmungen und die Bedienteile des Pedals (Drehregler MODE und TUNING mit Tippen, Ziehen und Tasten, Taster VIEW, Fußschalter) samt Zustand der Zeichenfläche. Während das Test-Mikrofon läuft, schwanken die Messwerte; dort zählt nur die Form der Anzeige. Die Anzeige-Szenen (`tuner/scenes.js`) und die Nadel sind deshalb zusätzlich als reine Funktionen unit-getestet.

`song.golden.json` enthält eine bewusste Verbesserung gegenüber dem alten Code: Der Favoriten-Knopf überschreibt nicht mehr die gespeicherten Werte für Tonhöhe, Capo und Scroll-Tempo.
