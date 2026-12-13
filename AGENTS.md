# OpenFret – Regeln für Entwicklungsagenten

## Vor jeder Änderung
- Lies docs/ARCHITEKTUR.md und prüfe git status. Bewahre fremde Änderungen. Benenne das erwartete Nutzerverhalten und einen überprüfbaren Erfolgsfall.
- Halte die Änderung auf eine Aufgabe begrenzt. Trenne Umbauten von Verhaltensänderungen. Ändere generierte Dateien über ihre Quelle.
- Bestehende Nutzerbibliotheken, Backups, Offline-Betrieb und relative Pfade unter /openfret/ müssen weiter funktionieren.

## Verantwortlichkeiten
- Schreibe neuen modularen Code in streng typisiertem TypeScript. Nutze benannte Exporte, präzise Einheiten und unknown mit Validierung an externen Grenzen. Keine stillen Fehler oder pauschalen Typ- und Prüfungsunterdrückungen.
- src/app verdrahtet die Module. Features erhalten ihre Dienste als schmale Schnittstellen. Gemeinsame Verträge liegen in core/types. Vermeide gegenseitige Feature-Imports und global veränderbaren Zustand.
- Keine DOM-, Speicher- oder Netzwerkzugriffe in music. UI enthält Darstellung und Eingaben. Audio, KI und Speicherung bleiben unabhängig von Ansichten.
- Begründe neue Abhängigkeiten über Nutzen, Lizenz, Offline-Verhalten und Bundlegröße. Dokumentiere Änderungen an Modulgrenzen in docs und aktualisiere die Prüfung.

## Audio, KI und Datenschutz
- Synchronisiere Spuren über dieselbe Audiozeit. Vermeide blockierende Arbeit, Logging und laufende Speicherallokationen im AudioWorklet. Räume Nodes, Mikrofonspuren, URLs und Worker bei Abbruch und Fehlern auf.
- Begrenze Speicher und Parallelität. Führe Inferenz im Worker aus. Unterstütze Abbruch, Fortschritt und einen verständlichen Fehler bei fehlender Hardware.
- Keine Nutzerdaten hochladen oder protokollieren. Modelle nur nach Nutzeraktion laden. Dokumentiere Quelle, Version, Gewichts- und Codelizenz, Größe und Prüfsumme. Prüfe Integrität vor Aktivierung.
- Validiere Importe vor dem Schreiben. Teste Migrationen mit alten Daten und simuliertem Abbruch. Bewahre Originaldateien bis zum erfolgreichen Abschluss.

## Abnahme
- Ergänze pro Fehler einen Regressionstest, pro Funktion Erfolgs- und Randfälle. Verwende synthetisches oder freigegebenes Audiomaterial.
- Prüfe UI-Änderungen mit Tastatur, sichtbarem Fokus, Touch und schmalem Display. Prüfe bei PWA-Änderungen Offline-Neustart und Update mit bestehender Bibliothek.
- Führe npm run check aus. Prüfe bei produktiven Änderungen ausdrücklich die Einbindung in dist/pwa. Melde geändertes Verhalten, Tests, offene Risiken und fehlende Gerätetests. Keine Veröffentlichung ohne Auftrag.
