# Tests

Keine Zusatzpakete nötig, nur Node (ab Version 22) und für den Browsertest Chromium.

| Befehl | Was | Dauer |
|---|---|---|
| `node --test tests/unit/` | Unit-Tests der reinen Logik und der Steuerungen (Loops, Grid, Formate) ohne Browser | unter 1 s |
| `node tests/e2e/run.mjs` | Verhaltenstest des Players in echtem Chromium (45 Schritte) gegen die Referenz | etwa 1 Minute |
| `node tests/e2e/run.mjs --update` | Referenz neu schreiben, nachdem eine Änderung am Verhalten oder am HTML gewollt war | etwa 1 Minute |

**Warum zwei Arten?** Die Unit-Tests prüfen Rechnung und Bedienlogik genau (zum Beispiel exakte Zeiten und Fehlermeldungen). Der Browsertest prüft, dass alles zusammenspielt, und vergleicht auch das erzeugte HTML. Er sieht keine Werte, die die Anzeige rundet, und hört keinen Ton. Beides ergänzt sich.

Die Steuerungen (`player/loops.js`, `player/grid-actions.js`) bekommen Wiedergabe, Grid und Speicher übergeben. In den Tests sind das einfache Attrappen.
