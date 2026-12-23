# O3 Politur Schritt 1: neutrales Material, Heute und Wort-Karte (23.12.2026)

Branch `claude/offensive-look`, Basis `4c75b8d1`. Nichts veröffentlicht, keine Daten angefasst.

## Was neu ist
- **Farben in allen drei Modi neutral** (`src/styles/index.css`): Graphit (hell) bzw. Platin (dunkel, gedämpft) statt Petrol und Violett. Bernstein = noch nicht, Rot = echter Fehler, richtig = Häkchen in Graphit. Die zweite Akzentfarbe heißt jetzt Kupfer (Bernstein ist vergeben).
- **Material an einer Stelle** (`src/styles/parts/material.css`): ein glänzender Hauptknopf, leise Knöpfe, Tafeln, Felder. Höchstens drei Ebenen: Grund → Glas (`--glass`) → Tafel (`--tafel`). „Gedämpft“ hat jetzt denselben Aufbau wie Hell und Dunkel.
- **Knöpfe:** überall 12–14 px Rundung statt Kapsel, rund bleiben nur Symbolknöpfe.
- **Heute:** leere Balken, zweiter Zähler und das Abzeichen auf dem eigenen Reiter weg; Schritte ruhig untereinander.
- **Wort-Karte:** Lösung fett im Satz bzw. am größten; „Kommt … wieder“ im Urteil; „Weiter“ direkt unter Antwort und Nachtippen (am Laptop in jeder Übung); Claudes Erklärung am Laptop rechts unter der Wortkarte; das Warum entfällt am Laptop nur, wenn es bloß die Bedeutung wiederholt, die daneben steht (`ECHO_WHY`, `whySide`).
- **Schutz:** „Weiter“ und Enter reagieren erst 400 ms nach dem Ergebnis, eine gehaltene Taste nie (`src/ui/exercise/useSettled.ts`, `tests/e2e/ergebnisSchutz.spec.ts`). Tests, die mit Enter weitergehen, warten mit `settled(page)`.

## Regeln für die nächsten Bildschirme
- Farbwerte nur in den Token-Blöcken. `contrast.test.ts` prüft: alles außer Bernstein und Rot hat Chroma ≤ 0,008, Schrift ist auf jeder Stelle von Glas, Tafel und Knopfglanz lesbar.
- Neue Fläche: erst prüfen, ob sie auf Glas schon Tafel ist. Kein Kasten in der Tafel, sondern Linie oder Abstand.
- 145 Stilregeln ohne Verwendung im Code sind entfernt; die Größengrenze für CSS hält ohne neue Freigabe.

## Geprüft
Alle 8.245 Unit-Tests, Typen, Lint, Größe und Plattform-Prüfung grün. `test:ui` 9/9. Browser-Suite einmal ganz (ohne `perf` und `rueckweg*`), danach alle Dateien mit geänderten Erwartungen noch einmal.
Schon auf der Basis rot, nicht von hier: `phase5-a11y.spec.ts` (6, `tf-words` fehlt), `c1pack.spec.ts` „Wortpartner von Claude: beim ersten Aufdecken“. Schon auf der Basis wackelig: `c1xErr` „Taste N“, `weighting` „jede offene Pflichtzeile“.

## Korrekturen aus der Design-Prüfung (23.12.2026)
- **Hell ist heller:** Grund `--fleck-1/2/3` 0,965 / 0,915 / 0,862, `--bg` 0,895. Messwert Helligkeit ganzes Bild (gelobtes Vorbild 0,930): Laptop Heute 0,889 → 0,917, Wort-Karte 0,877 → 0,910; iPhone Heute 0,881 → 0,896; 40 Zoll Wort-Karte 0,865 → 0,907. Weiter ohne Farbstich.
- **Größere Schrift auf großen Flächen** (`typo.css`): die sechs Rollen wachsen ab 600 px (Duo innen), ab 1280 × 800 (Laptop) und ab 2000 × 900 (40 Zoll); Karte, Ränder, Knöpfe und die Schiene links wachsen mit (`material.css`). Auf iPhone und Duo innen ist die Übungskarte ein ganzes Blatt bis unten.
- **Duo außen** (unter 600 px Höhe): muss man das Wort nachtippen, steht „Weiter“ direkt darunter und die Erklärung danach (`whyLate` in `ExerciseShell.tsx`); nichts gekürzt.
- **Gesperrtes „Weiter“/„Prüfen“:** nur Umriss, keine graue Fläche. **Bindestrich-Wörter** brechen nie im Wort um (`src/ui/keepHyphens.tsx`). **Doppeltes „Warum“** bei „richtig“ ohne Satz ist weg. **Fortschritt auf Duo innen** sitzt im Glas ohne leeren Streifen.
- **Eigene Antwort** wird beim Prüfen sichtbar durchgestrichen (kurze CSS-Bewegung, aus bei „weniger Bewegung“).
- **Notiz für den nächsten Schritt:** Die Lösung gleitet noch nicht aus der Lücke an ihren Platz; dafür müsste die Lücke beim Prüfen dasselbe Element bleiben.

Geprüft: 8.269 Unit-Tests (zwei liefen unter Last in die Zeitgrenze, allein grün), Typen, Lint, Größe, `test:ui` 9/9, `perf` 16/16, Browser-Suite einmal ganz (ohne `rueckweg*`). Rot bleiben nur Fälle, die auch auf der Basis rot sind oder dort inzwischen behoben wurden:
- Nach O6 veraltet, auch auf `claude/umbau-fokus` rot: `migration` „Trockenlauf“, `vplace` „Einstufung“ (2), `vswitch` „Einschalten“ (2) – sie suchen die alte Fortschritt-Seite.
- Auf `claude/umbau-fokus` schon behoben (`3f6575b7`), kommt mit der nächsten Zusammenführung: `phase5-a11y` (6), `c1pack` „beim ersten Aufdecken“, `c1xErr` „Taste N“.
