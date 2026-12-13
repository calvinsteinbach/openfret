# OpenFret entwickeln

Verwende Node.js 24, npm und Python 3. Im Projektordner startet npm ci die Installation. npm run dev öffnet einen lokalen Vite-Server für public. npm run check prüft Format, Typen, Abhängigkeiten und Tests und baut die PWA. npm run format formatiert den neuen Bereich.

## Stand der Migration

Die App startet über public/index.html und public/app.js; dort wird nur `startApp` aus dem Bundle mit den Adressen aufgerufen, die Verdrahtung und der Router liegen in src/app/main.ts (Player-Zusammenbau in src/app/player-system.ts). src/app/bridge.ts ist der einzige Einstieg von src in die Oberfläche: `npm run bundle` (tools/build_bundle.mjs, Vite im Bibliotheksmodus) erzeugt daraus build/bundle/core.js und die beiden Worker beats-worker.js und beat-this-worker.js, der Python-Build kopiert es nach dist/pwa/bundle/, versioniert die Importe und Worker-Adressen und nimmt die Datei in den Offline-Cache des Service Workers auf. `npm run build` führt beide Schritte aus, auch im Veröffentlichungsworkflow. Im Entwicklungsserver (`npm run dev`) liefert eine Vite-Middleware /bundle/core.js direkt aus dem TypeScript-Einstieg. Fortschritt, Entscheidungen und technische Schulden stehen in docs/MIGRATION.md und docs/ENTSCHEIDUNGEN.md.

## Zulässige interne Importe

| Modul | Darf zusätzlich zum eigenen Modul verwenden |
|---|---|
| core | keine anderen Module |
| music, ui, storage | core |
| audio, ai, workers | core, music |
| features | core, music, ui |
| app | alle |

npm run arch kontrolliert die Regeln in .dependency-cruiser.cjs einschließlich Typimporten, Zyklen und Verweisen aus src nach public. Gemeinsame Worker gehören nach workers, Inferenz nach ai/workers und Audioverarbeitung nach audio/worklets. Halte den Store serialisierbar. Der Mixer und die Laufzeit besitzen die aktiven Ressourcen.

## Tests

`npm run check` führt Format, Typen, Architektur, vitest (*.test.ts und die älteren *.test.mjs) und den Build aus. Die Browsertests `npm run test:e2e` (45 Schritte, Player) und `npm run test:smoke` (alle Bereiche, JavaScript-Fehler) brauchen Chromium und vorher `npm run build`, sie gehören nicht zu check. tests/unit prüft reine Logik, tests/integration das Zusammenspiel und Migrationen, tests/audio Timing und Signalverarbeitung, tests/models Referenzdaten und tests/e2e Browserabläufe. Vitest findet *.test.ts. Modelltests benötigen noch eine eigene Testumgebung.
