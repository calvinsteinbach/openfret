# Tests

Keine Zusatzpakete nötig, nur Node (ab Version 22) und für den Browsertest Chromium.

| Befehl | Was | Dauer |
|---|---|---|
| `node --test tests/unit/` | Unit-Tests der reinen Logik und der Steuerungen (Loops, Grid, Formate) ohne Browser | unter 1 s |
| `node tests/e2e/run.mjs` | Verhaltenstests in echtem Chromium gegen die Referenzen: Player (45 Schritte) und Metronom (44 Schritte) | etwa 2 Minuten |
| `node tests/e2e/run.mjs metronome` | nur ein Test (`player` oder `metronome`) | etwa 1 Minute |
| `node tests/e2e/run.mjs --update` | Referenzen neu schreiben, nachdem eine Änderung am Verhalten oder am HTML gewollt war | etwa 2 Minuten |

**Warum zwei Arten?** Die Unit-Tests prüfen Rechnung und Bedienlogik genau (zum Beispiel exakte Zeiten und Fehlermeldungen). Der Browsertest prüft, dass alles zusammenspielt, und vergleicht auch das erzeugte HTML. Er sieht keine Werte, die die Anzeige rundet, und hört keinen Ton. Beides ergänzt sich.

Die Steuerungen (`player/loops.js`, `player/grid-actions.js`) bekommen Wiedergabe, Grid und Speicher übergeben. In den Tests sind das einfache Attrappen.

Die Browsertests teilen sich `tests/e2e/harness.mjs` (Server, Chromium, Protokoll). Ein neuer Test braucht nur sein Szenario und eine Referenz `<name>.golden.json`.

`metronome.golden.json` enthält eine bewusste Verbesserung gegenüber dem alten Code: Das von Hand eingetippte Tempo wird jetzt übernommen und angezeigt (vorher wirkte der Fehler `TypeError` in `header()` und das Eingabefeld blieb stehen).
