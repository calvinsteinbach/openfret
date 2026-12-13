# OpenFret entwickeln

Verwende Node.js 24, npm und Python 3. Im Projektordner startet npm ci die Installation. npm run dev öffnet einen lokalen Vite-Server für public. npm run check prüft Format, Typen, Abhängigkeiten und Tests und baut die PWA. npm run format formatiert den neuen Bereich.

## Stand der Migration

Die App startet über public/index.html und public/app.js. Der Python-Build erzeugt dist/pwa inklusive Service Worker. Die bisherigen Release-Abläufe bleiben bestehen. src enthält die Zielstruktur, erste Verträge und eine getestete Rhythmusfunktion. Vite dient derzeit der lokalen Entwicklung. Dateien in src gelangen noch nicht in die PWA.

## Zulässige interne Importe

| Modul | Darf zusätzlich zum eigenen Modul verwenden |
|---|---|
| core | keine anderen Module |
| music, ui, storage | core |
| audio, ai, workers | core, music |
| features | core, music, ui |
| app | alle |

npm run arch kontrolliert die Regeln in .dependency-cruiser.cjs einschließlich Typimporten, Zyklen und Verweisen aus src nach public. Gemeinsame Worker gehören nach workers, Inferenz nach ai/workers und Audioverarbeitung nach audio/worklets. Halte den Store serialisierbar. Der Mixer und die Laufzeit besitzen die aktiven Ressourcen.

## Erste produktive Migration

1. Sichere das bisherige Verhalten von public/grid.js mit Referenzfällen. Kläre für 6/8, ob die Eingabe Achtel oder punktierte Viertel zählt.
2. Erzeuge für die erste eingebundene TypeScript-Funktion ein Browser-Bundle. Binde den Bundleschritt auch im Veröffentlichungsworkflow ein und nimm die Ausgabe in den versionierten Offline-Cache auf.
3. Ersetze die entsprechende Berechnung im Player. Teste einen vorhandenen 4/4-Track, 3/4, Auftakt und Offline-Neustart. Entferne den alten Pfad erst nach diesem Vergleich.
4. Migriere anschließend Transport und Mixer aus public/player.js und public/audio.js. Überführe public/nn.js und public/beatnn-worker.js in die KI-Schicht. Prüfe ein Stem-Modell separat auf Lizenz, Laufzeit und Speicher.

## Tests

tests/unit prüft reine Logik, tests/integration das Zusammenspiel und Migrationen, tests/audio Timing und Signalverarbeitung, tests/models Referenzdaten und tests/e2e Browserabläufe. Vitest findet *.test.ts. Bisher sind nur Rhythmus-Unit-Tests enthalten. Browser- und Modelltests benötigen noch eigene Testumgebungen.
