# O3b Feinschliff: das neue Aussehen auf allen Seiten

**Gestartet 23.12.2026.** Emrah hat die Bilder „Jetzt/Neu“ von Heute und Wort-Karte gesehen und gewählt: **„Ja, mit etwas Farbe“**. Aufbau und Material sind damit abgesegnet, die Farbe kommt aus einem Parallel-Paket (siehe Grenzen).
**Ziel:** Jede Seite sieht aus wie Heute und die Wort-Karte: ruhig, hochwertig, nichts leer, nichts doppelt. Kein Umbau: Aufbau und Funktionen bleiben.
**Pflichtlektüre:** `geschmack.md`, `status/o3-look.md` (Regeln für die nächsten Bildschirme), dann die Bilder `gelobt-*` laut `geschmack.md`, falls erreichbar.

## Aufgaben (in dieser Reihenfolge)
1. **Leere Karten füllen, ohne etwas zu erfinden.** Bei „richtig“ steht „Mehr zum Wort“ offen da, wenn der Schirm mindestens 760 px hoch ist. Vor dem Prüfen ist die Karte so hoch wie ihr Inhalt und sitzt ruhig im Bild, keine halbleere Fläche. iPhone, Duo innen, Laptop, 40 Zoll ansehen.
2. **Grammatik** (Übung, Themen, Buch, Test): „Weiter“ steht am Handy noch außerhalb der Karte; lose Textlinks und Zeilen. „Verstehe ich nicht“ und ⓘ (O4) sauber einordnen.
3. **Anwenden** (eigener Satz, Stufen, Schreibaufgabe `TaskScreen`): Zeilen kleben am Kartenrand; Schutz gegen Überspringen (400 ms, `useSettled`) fehlt in der Schreibaufgabe.
4. **Heute-Bausteine einbauen:** Wochenreihe und Kurve bzw. Satz des Tages aus `src/features/progress/stand/index.ts` (Anleitung im Dateikopf) und das alte Wochenziel 6 durch `learnWeek` ersetzen, sonst widersprechen sich Heute und Fortschritt; „Dein Satz ist geprüft“ (späte Ergebnisse aus O4/O8); Einstieg „Nach der Stunde“ am Tag einer Preply-Stunde (`src/features/lesson`). **Heute bleibt eine rote Linie mit einem großen Knopf:** höchstens ein Zusatz ist gleichzeitig sichtbar außer der Wochenreihe. `buildTrainCards` erst nach dem Start-Knopf rechnen (0,4 s auf langsamen Geräten).
5. **Fortschritt** (viel Text, dicke Regler), **Wörter-Übersicht, Wort-Seite, Hinzufügen, „Deine Sätze“ am Rundenende**.
6. **Einstellungen, Claude-Fenster, Übersetzer, „Nach der Stunde“, Hinweise/Fehlerzustände**: erst ansehen, dann angleichen.
7. **Kleine Funde:** „1 weiteres ist fast sicher“ (Einzahl, `lp3/o6.de.ts:12`, Englisch prüfen); Wortkarte am Laptop: nur rundes Lautsprecher-Symbol (44 px) neben dem Wort auf schmaler Spalte; bei „noch nicht richtig“ am Laptop rund 24 px einsparen, damit die rechte Tafel ganz im Bild ist.
8. **Lösung gleitet aus der Lücke an ihren Platz** (nur wenn mit kleinem Eingriff machbar; „weniger Bewegung“ beachten). Sonst weglassen und sagen.

## Grenzen
- **Farbe:** Farbwerte und `[data-accent]` nicht ändern, das macht `claude/offensive-farbe`. Für Hauptknopf, Fortschritt und aktive Auswahl immer die vorhandenen Akzent-Variablen benutzen, nie feste Grauwerte, damit die Farbe später überall ankommt.
- Geräte: iPhone 375 und 390, Duo außen 375 × 533, Duo innen, iPad, Laptop 1280 × 800, 40 Zoll; hell, gedämpft, dunkel; Tastatur offen. Knöpfe mindestens 44 px.
- `src/modules/vocab/domain`, `src/domain`, Prompts und Daten nicht ändern (Punkt 4 liest nur).
- Größengrenzen nicht selbst freigeben; gemessenen Wert und Vorschlag in den Status. Dateizahl steht bei 128 von 130.

## Prüfung
- Nach jeder Seite selbst ansehen (hell zuerst), eine Runde, nicht endlos. Am Ende `emrah-grundlagen:design-kritiker` oder `ux-reviewer` mit frischen Bildern **im Vergleich zum abgesegneten Heute** und `learning-scientist` für Punkt 1 (nichts verrät die Lösung) – je eine Runde und eine gezielte Nachprüfung.
- `npm run test:ui`, Klicktests der geänderten Seiten, am Ende einmal `verify:fast`. Erwartungen nur ändern, wenn die Änderung gewollt ist, und im Status nennen.

**Fertig, wenn:** alle Seiten denselben Stand haben wie Heute und Wort-Karte, Prüfer ohne Blocker, `status/o3b.md` mit Vorher/Nachher-Bildern (Pfad im Arbeitsordner genügt nicht: 6 bis 10 kleine Bilder als webp unter `docs/umbau/offensive/bilder/`, nur erfundene Daten) und genauen Klicks.
