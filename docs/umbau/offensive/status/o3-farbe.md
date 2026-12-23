# O3 Zwei Vorschläge mit etwas Farbe (23.12.2026)

Emrah zum neutralen Look: „B: Ja, mit etwas Farbe“. Branch `claude/offensive-farbe` (von `claude/offensive-look`), nur Farb-Variablen über `[data-accent]`. **Es wird nur EINE Fassung behalten.** Ohne Farbe (`iris`) ist unverändert.

## Farbwerte (OKLCH)
| | Hell | Gedämpft | Dunkel |
|---|---|---|---|
| **1 Kupfer** (`amber`) Knopf | 0.42 0.094 39 | 0.561 0.094 43 | 0.561 0.094 43 |
| Kupfer Fortschritt | 0.42 0.094 39 | 0.665 0.094 43 | 0.655 0.096 43 |
| **2 Kastanie** (`chestnut`) Knopf | 0.33 0.06 45 | 0.557 0.066 51 | 0.557 0.066 51 |
| Kastanie Fortschritt | 0.33 0.06 45 | 0.67 0.068 51 | 0.66 0.07 51 |

Kastanie ersetzt Weinrot. Weinrot verschwand im Dunkeln auf der Tafel (Abstand 1,0 : 1); heller gestellt wirkte es wie „Löschen“, Balken und Kurve wurden rosa oder alarmrot.

## Abstand Knopf zu Tafel auf „Heute“ (gemessen, Knopfmitte; oben im Glanz)
| | Hell | Gedämpft | Dunkel |
|---|---|---|---|
| Ohne Farbe | 13,0 | 7,5 | 8,9 |
| Kupfer | 8,0 | 2,1 (2,8) | 2,4 (3,2) |
| Kastanie | 11,2 | 2,1 (2,8) | 2,4 (3,3) |

2,4 (dunkel) und 2,1 (gedämpft) sind die Obergrenze: heller fällt die weiße Schrift unter 4,5 : 1. `contrast.test.ts` prüft beides.

## Regeln
- Farbe haben nur: Hauptknopf (samt Zahl des laufenden Schritts), Fortschritt (Balken, Kurve, erledigte Tage), Symbol des aktiven Reiters.
- Neutral bleiben: Hintergrund, Schrift, Flächen (auch unter der Kurve), leise Knöpfe, Logo, kleine Zahl am Reiter, Häkchen bei „richtig“, Rahmen um Eingabefelder.
- „Noch nicht richtig“ ist in beiden Fassungen grau mit Kreuz: Orange läge zu nah am Braun.
- Glanz im eigenen Ton aufgehellt, nie weiß.

## Nach Emrahs Wahl
1. Die gewählte Fassung zum Standard machen (`src/app/settings.ts`, `index.html`), die andere löschen, Auswahl „Akzentfarbe“ in den Einstellungen anpassen. `chestnut` ist noch nicht auswählbar.
2. **CSS-Größe:** mit beiden Fassungen 406 B über der Grenze, mit nur einer rund 90 bis 110 B. Wird die gewählte in die Grundblöcke geschrieben statt daneben, sollte der Rest wegfallen (noch nicht gemessen).
