# O3 Zwei Vorschläge mit etwas Farbe (23.12.2026)

Emrah zum neutralen Look: „B: Ja, mit etwas Farbe“. Branch `claude/offensive-farbe` (von `claude/offensive-look`), nur Farb-Variablen über `[data-accent]`. **Es wird nur EINE Fassung behalten.** Ohne Farbe (`iris`) ist auf den Bildern Pixel für Pixel unverändert.

## Farbwerte (OKLCH)
| | Hell | Gedämpft | Dunkel |
|---|---|---|---|
| **1 Kupfer** (`amber`) Knopf | 0.42 0.104 35 | 0.45 0.104 36 | 0.43 0.104 36 |
| Kupfer Fortschritt | 0.42 0.104 35 | 0.66 0.112 39 | 0.6 0.12 38 |
| Kupfer „noch nicht richtig“ | neutral 0.34 | neutral 0.88 | neutral 0.88 |
| **2 Weinrot** (`wine`) Knopf | 0.335 0.102 20 | 0.365 0.102 21 | 0.345 0.1 21 |
| Weinrot Fortschritt | 0.335 0.102 20 | neutral 0.86 | neutral 0.88 |
| Weinrot „noch nicht richtig“ | Orange wie bisher | Orange wie bisher | Orange wie bisher |

## Regeln
- Farbe haben nur: Hauptknopf (samt Zahl des laufenden Schritts), Fortschritt (Balken, Kurve, erledigte Tage, kleine Zahl am Reiter), Symbol des aktiven Reiters.
- Neutral bleiben: Schrift, Flächen, leise Knöpfe, Logo, Häkchen bei „richtig“, Rahmen um Eingabefelder (farbig sähe er wie ein Fehler aus).
- Glanz im eigenen Ton aufgehellt, nie weiß: Weiß auf Weinrot wird rosa.
- Weinrot im Dunkeln nur als Fläche. Für dünne Linien (Kontrast 3 : 1) müsste es so hell sein, dass es rosa oder alarmrot wirkt – beides ausprobiert.
- Fehlerrot im Hellen je Fassung verschoben: bei Kupfer kühler (Ton 20), bei Weinrot heller und kräftiger (Ton 33).

## Nach Emrahs Wahl
1. Die gewählte Fassung in die Grundblöcke übernehmen oder zum Standard machen (`src/app/settings.ts`, `index.html`), die andere löschen, Auswahl „Akzentfarbe“ in den Einstellungen anpassen. `wine` ist noch nicht auswählbar.
2. **CSS-Größe:** mit beiden Fassungen 512 B über der Grenze. Nur Weinrot passt hinein, nur Kupfer liegt rund 180 B darüber.
