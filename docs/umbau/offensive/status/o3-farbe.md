# O3 Leiser Flieder (23.12.2026)

Emrah: „So ein Flieder aber nur schwach transparent mit farbverlauf“. Weiter gilt: nicht „zu extrem flieder / lila / pink“, nicht „zu feminin“. Kupfer, Kastanie und Weinrot sind verworfen und aus dem Code entfernt. Branch `claude/offensive-farbe` (von `claude/offensive-look`). Ohne Farbe (`iris`, Graphit) ist unverändert und bleibt Standard.

## Zwei Vorschläge (nur einer bleibt)
- **1 Nur Hintergrund** (`data-accent="lilac1"`, nur für die Bilder): Verlauf von Fliedergrau oben nach kühlem Grau unten; das Glas lässt ihn durch. Knopf und Fortschritt bleiben neutral.
- **2 Auch Knopf und Fortschritt** (`data-accent="lilac"`, in den Einstellungen als „Flieder“ wählbar): dazu ein durchscheinender Verlauf im Hauptknopf und im laufenden Schritt, Balken, Kurve und Lerntage von Graphit bzw. Platin nach Flieder, Symbol des aktiven Reiters mit leisem Schimmer.

## Werte (OKLCH)
| | Hell | Gedämpft | Dunkel |
|---|---|---|---|
| Grund oben `--fleck-1` | 0.967 0.006 298 | 0.355 0.014 298 | 0.305 0.014 298 |
| Grund Mitte `--fleck-2` | 0.918 0.008 294 | 0.31 0.017 294 | 0.25 0.017 294 |
| Grund unten `--fleck-3` | 0.866 0.006 286 | 0.255 0.011 286 | 0.195 0.011 286 |
| Ende des Verlaufs `--flieder` | 0.59 0.075 293 | 0.75 0.065 293 | 0.75 0.065 293 |

`--schimmer` im Knopf: Flieder 0.66 0.095 293, höchstens 38 % deckend, unter dem Glanz.

## Messwerte (`farbe.py`, Farbigkeit gegen `gelobt-kontakte-hell` bzw. `-dunkel`, fünf Bildschirme × iPhone und Laptop)
| | Hell | Dunkel |
|---|---|---|
| Ohne Farbe | 10–35 %, Mittel 20 % | 11–14 %, Mittel 12 % |
| 1 Nur Hintergrund | 26–67 %, Mittel 47 % | 45–52 %, Mittel 47 % |
| 2 Auch Knopf und Fortschritt | 27–69 %, Mittel 51 % | 45–52 %, Mittel 48 % |

Kein Rosa, kein Pink messbar. Helligkeit im Hellen auf jedem Bild gleich oder höher als ohne Farbe. Knopf zu Tafel auf „Heute“: hell 13,0 (rechts im Flieder 8,0), dunkel 9,0 (rechts 7,1). Keine Stufen im Verlauf (Sprung zwischen zwei Zeilen unter 0,7 Farbstufen, das vorhandene feine Korn bleibt). Rollen mit vierfach gebremstem Prozessor: 16,0 ms je Bild, mit und ohne Flieder.

## Regeln
- Schrift nie in Flieder. Logo und Häkchen bei „richtig“ bleiben Graphit bzw. Platin, „noch nicht richtig“ bleibt Bernstein.
- `contrast.test.ts` hält die Grenzen fest: Grund höchstens Chroma 0,010 (hell) bzw. 0,020 (dunkel, gedämpft), Farbton 284–300, nie dunkler als der graue Grund.
- CSS-Größe: 43.800 von 43.800 B, also genau an der Grenze.

## Nach Emrahs Wahl
- Bei 2: `lilac1` aus `index.css` löschen (rund 20 B frei). Bei 1: `--schimmer`, `--flieder`, `--fort` und ihre Verwendungen löschen, `lilac` behält nur den Grund.
- Soll Flieder Standard werden: Vorgabe in `src/app/settings.ts` und `index.html` umstellen.
