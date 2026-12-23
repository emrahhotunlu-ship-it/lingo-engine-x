# O3 Politur Schritt 1: neutrales Material, Heute und Wort-Karte (23.12.2026)

Branch `claude/offensive-look`, Basis `4c75b8d1`. Nichts veröffentlicht, keine Daten angefasst.

## Was neu ist
- **Farben in allen drei Modi neutral** (`src/styles/index.css`): Graphit (hell) bzw. Platin (dunkel, gedämpft) statt Petrol und Violett. Bernstein = noch nicht, Rot = echter Fehler, richtig = Häkchen in Graphit. Die zweite Akzentfarbe heißt jetzt Kupfer (Bernstein ist vergeben).
- **Material an einer Stelle** (`src/styles/parts/material.css`): ein glänzender Hauptknopf, leise Knöpfe, Tafeln, Felder. Höchstens drei Ebenen: Grund → Glas (`--glass`) → Tafel (`--tafel`). „Gedämpft“ hat jetzt denselben Aufbau wie Hell und Dunkel.
- **Knöpfe:** überall 12–14 px Rundung statt Kapsel, rund bleiben nur Symbolknöpfe.
- **Heute:** leere Balken, zweiter Zähler und das Abzeichen auf dem eigenen Reiter weg; Schritte auf einer Linie.
- **Wort-Karte:** Lösung fett im Satz bzw. am größten; „Kommt … wieder“ im Urteil; „Weiter“ direkt unter Antwort und Nachtippen (am Laptop in jeder Übung); Claudes Erklärung am Laptop rechts unter der Wortkarte; das Warum entfällt am Laptop nur, wenn es bloß die Bedeutung wiederholt, die daneben steht (`ECHO_WHY`, `whySide`).
- **Schutz:** „Weiter“ und Enter reagieren erst 400 ms nach dem Ergebnis, eine gehaltene Taste nie (`src/ui/exercise/useSettled.ts`, `tests/e2e/ergebnisSchutz.spec.ts`). Tests, die mit Enter weitergehen, warten mit `settled(page)`.

## Regeln für die nächsten Bildschirme
- Farbwerte nur in den Token-Blöcken. `contrast.test.ts` prüft: alles außer Bernstein und Rot hat Chroma ≤ 0,008, Schrift ist auf jeder Stelle von Glas, Tafel und Knopfglanz lesbar.
- Neue Fläche: erst prüfen, ob sie auf Glas schon Tafel ist. Kein Kasten in der Tafel, sondern Linie oder Abstand.
- 145 Stilregeln ohne Verwendung im Code sind entfernt; die Größengrenze für CSS hält ohne neue Freigabe.

## Geprüft
Alle 8.245 Unit-Tests, Typen, Lint, Größe und Plattform-Prüfung grün. `test:ui` 9/9. Browser-Suite einmal ganz (ohne `perf` und `rueckweg*`), danach alle Dateien mit geänderten Erwartungen noch einmal.
Schon auf der Basis rot, nicht von hier: `phase5-a11y.spec.ts` (6, `tf-words` fehlt), `c1pack.spec.ts` „Wortpartner von Claude: beim ersten Aufdecken“. Schon auf der Basis wackelig: `c1xErr` „Taste N“, `weighting` „jede offene Pflichtzeile“.
