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
