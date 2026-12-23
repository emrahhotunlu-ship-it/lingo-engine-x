# O3b Design-Feinschliff – Status

Branch `claude/offensive-feinschliff`, Basis `3542a52d` (Stand von `claude/umbau-fokus` bis `f7eed0c2` ist eingemischt). Nichts auf Live oder Test-Link veröffentlicht, nichts in echte Daten geschrieben. Farbblöcke, Lernlogik (`src/domain`, `src/modules/vocab/domain`), Prompts und Daten sind unverändert.

## Was Emrah jetzt anders sieht
- **Keine halbleeren Karten mehr.** Jede Übungskarte ist so hoch wie ihr Inhalt. Bei „Richtig“ steht die Wort-Karte auf hohen Bildschirmen gleich offen da.
- **„Weiter“ steht immer in der Karte**, auch in der Grammatik, und nicht mehr lose am unteren Rand.
- **Keine losen Textlinks mehr.** „Gleich nochmal“, „Regel ansehen“, „Nur merken“ und Ähnliches sind leise Knöpfe. „Verstehe ich nicht“ und „Mehr zum Wort“ sind eine Zeile mit Pfeil unten in der Karte.
- **Grammatik:** Übersicht, Kapitel, Buch und Regelkarte liegen auf denselben Tafeln wie Heute. Kapitelzeilen haben Luft. Die erste Frage nach der Regel beginnt oben.
- **Anwenden:** eigener Satz, Mail und Ergebnis sehen aus wie die Wort-Karte. Am Handy steht „Prüfen“ neben „Überspringen“ statt darunter.
- **Kein versehentliches Überspringen:** Ein Doppeltipp auf „Prüfen“ löst nicht mehr „Weiter“, „Trotzdem prüfen“ oder „Fertig“ aus (0,4 Sekunden Schutz).
- **Heute:** sieben Punkte für die Woche mit „3 von 5 Lerntagen“ (dasselbe Ziel wie im Fortschritt, vorher fest 6). Darunter höchstens **ein** Zusatz: geprüfter Satz, sonst Stunde, sonst Wochenrückblick, sonst ein eigener Satz von früher.
- **Fortschritt, Wort-Seite, Wortlisten, Hinzufügen, Einstellungen, Claude, Übersetzer:** gleiche Tafeln, gleiche Knöpfe.
- **„Nach der Stunde“:** oben „‹ Heute“ statt „Schließen“ unten, Wege als Zeilen mit Pfeil.
- **Kleinigkeiten:** richtige Einzahl („1 Wort“), rundes Lautsprecher-Symbol, am Laptop rund 24 Punkte Höhe gespart, gesperrte Knöpfe überall als Umriss, Knopfzeile am Tablet so breit wie das Feld.
- **Lernwirkung:** Kommt ein Wort heute noch einmal, zeigt die Wort-Karte keine weiteren Beispielsätze. Einer davon war oft genau die nächste Abfrage.

## Weggelassen
- **Aufgabe 8, die Lösung gleitet an ihren Platz:** Die Lücke ist nach dem Prüfen ein anderes Element als davor. Das wäre ein Eingriff in jede Übungsart, kein kleiner. Empfehlung: nur mit einem eigenen Paket.

## Bilder (erfundene Daten)
`docs/umbau/offensive/bilder/o3b-*.webp`: eigener-satz-handy, grammatik-falsch-handy, grammatik-frage-laptop, kapitel-handy, nach-der-stunde-handy, wort-richtig-handy, wortliste-laptop

## Commits
- `2fcfb70b` Übungskarte so hoch wie ihr Inhalt, Weiter in der Karte, Grammatik-Regelkarte und Fußzeilen
- `41250b87` Grammatik-Seiten auf Tafeln, Anwenden auf der Übungskarte mit Schutz gegen Überspringen
- `e678b680` Heute mit Wochenreihe, einem Zusatz und dem Wochenziel aus Fortschritt; Karten erst nach dem Start rechnen
- `8484f004` Fortschritt, Wort-Seite, Listen, Einstellungen, Claude-Fenster und Abschlüsse; kleine Funde
- `e5dee4eb` Grammatikfrage beginnt oben, Wochenziel übertroffen verständlich, Senden-Knopf gleich
- `0dd52807` Knopfzeile am Tablet
- `1d128882` Befunde der Prüfer
