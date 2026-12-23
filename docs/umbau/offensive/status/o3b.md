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
- `77fbcd03` Reste der Nachprüfung, dieser Status, Bilder
- danach: Tests an die neue Lage von „Weiter“ und die Tafeln angepasst

## Prüfer
- **ux-reviewer:** Runde 1 ohne sicheren Blocker, 10 Punkte. Der einzige Verdacht (leere Fortschritt-Reiter) war ein Fehler meines Foto-Skripts; neue Bilder zeigen die Reiter gefüllt. Nachprüfung: **kein Blocker**. „Gedämpft“ und Englisch hat der Prüfer nicht angesehen; „Gedämpft“ habe ich selbst am Laptop durchgesehen.
- **learning-scientist:** Runde 1 kein Blocker, 6 Befunde (3 wichtig). Nachprüfung: **alle sechs behoben**, aus Lernsicht frei. Der kleine Rest (Wort kommt „heute noch“) ist danach eingebaut und nicht mehr geprüft.

## Tests
- **Einzeltests auf dem Endstand:** 8.328 von 8.328 grün. Typen und Stil ohne Fehler, Plattform-Prüfung frei.
- **`verify:fast` einmal gegen die Basis:** 580 Klicktests grün, 71 übersprungen, **7 rot**, daher insgesamt „ROT“. Nicht noch einmal ganz wiederholt; die Ursachen:
  - `trainer.spec:14`: nur unter Last rot, einzeln grün.
  - `band.spec:221` (2×): verlangte in der Grammatik noch die alte feste Leiste. Jetzt gilt für alle Bereiche die strengere Regel der Wörter („Weiter“ in der Karte, direkt nach dem Warum).
  - `vorschau-grammatik.spec` (4×): Vergleich mit der alten Design-Vorschau. Herausgenommen sind nur die bewusst geänderten Maße: Rundung und Gewicht des Knopfs „Extra-Übungen“, Zeilenhöhe der Themen, Lage und Breite von „Deine Fehler“, die Zeile „Für die Lehrkraft“.
  - Danach `band`, `trainer`, `vorschau-grammatik`, `vlearn`, `progress`, `wortKern`, `senses` auf dem Endstand: 84 von 84 grün.
- **Weiter wackelig: `anwendenBruecke.spec:305` („O4 Stufen“).** Zuletzt 1 von 3 Läufen rot (Zeitgrenze). Auch auf dem alten Stand rot, also nicht aus diesem Paket: Am Ende steht teils die Schlussseite statt Heute.
- **`anwenden.spec:291`** war einmal rot (Lage während des Rollens gemessen), danach 3 von 3 grün.
- **Weitere angepasste Tests:** `progress.spec:74` stoppt erst, wenn die zweite Anfrage läuft; vorher traf der Klick oft schon das Datensammeln davor. `metricsGolden`, `heute`, `heuteAbschluss`, `doneCard3`: Wochenziel 5 statt fest 6.
- **Nicht gelaufen:** `perf.spec` (Startzeit) und der volle `npm run verify`. Bitte vor dem Test-Link.

## Größen (nichts freigegeben)
Alles unter den Grenzen, zwei sind knapp: englische Texte 83.856 von 84.000, Gestaltung 43.355 von 43.800. Vorschlag: englische Texte beim nächsten Paket auf 86.000 anheben.

## Offene Punkte
- „Noch nicht richtig“ am Laptop (1280 × 800): Antwort und Regel sind ganz im Bild, „Beispiel für dich“ von Claude braucht noch etwas Scrollen.
- „Nach der Stunde“: „Korrekturen“ und „Wörter und Wendungen“ sind noch einzelne Aufklapp-Knöpfe.
- Auf dem Außendisplay des Duo liegen Feld und Knöpfe beim eigenen Satz weiter unter dem Bildrand.
- Seite „Datenbank nicht verfügbar“ nur in Dunkel gesehen.

## Fragen an Emrah (mit Empfehlung gebaut, umkehrbar)
1. **„Nach der Stunde“ auf Heute:** Die App kennt deinen Stundenplan nicht. Sie zeigt den Hinweis an dem Wochentag, an dem du in den letzten drei Wochen eine Stunde eingetragen hast, und am Tag danach, solange Aufgaben offen sind. **Empfehlung: so lassen.** Sonst müsstest du feste Tage eintragen.
2. **Breite der Übungskarte am Laptop:** Rechts bleibt auf Karten ohne Wort-Tafel etwa ein Viertel frei, wie auf der abgesegneten Wort-Karte. **Empfehlung: so lassen,** weil lange Zeilen schwerer zu lesen sind.

## So testest du es (sobald der Test-Link da ist)
1. **Heute** öffnen: sieben Punkte, darunter „… von 5 Lerntagen“, höchstens ein Zusatz.
2. Auf den großen Knopf tippen, ein Wort **richtig** beantworten: „Weiter“ steht in der Karte, die Wort-Karte darunter ist offen.
3. **Grammatik → Runde starten**, absichtlich falsch antworten: „Weiter“ steht in der Karte, „Verstehe ich nicht“ als Zeile ganz unten.
4. Beim **eigenen Satz** schnell zweimal auf „Prüfen“ tippen: Der Satz bleibt stehen, nichts wird übersprungen.
5. **Fortschritt** öffnen und „Grammatik“ und „Einschätzung“ antippen: überall gleiche Tafeln.

Stimmt etwas nicht: Stift antippen, Stelle markieren, abschicken.
