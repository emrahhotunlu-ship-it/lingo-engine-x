# O3 Leiser Flieder (23.12.2026)

> **Stand 27.12.2026:** Grund und Hauptknopf gelten weiter. Balken, Kurve, Lerntage, Reiter-Symbol und Häkchen tragen seitdem die Farben aus `farbe-b.md`; `--fort` gibt es nicht mehr.

Emrah: „So ein Flieder aber nur schwach transparent mit farbverlauf“. Weiter gilt: nicht „zu extrem flieder / lila / pink“, nicht „zu feminin“. Kupfer, Kastanie und Weinrot sind verworfen und aus dem Code entfernt. Branch `claude/offensive-farbe` (von `claude/offensive-look`). „Graphit“ zeigt weiter die Fassung ohne Farbe.

## Gewählt: „2: Auch Knopf“ (Emrah, 23.12.2026), jetzt Standard
Verlauf von zartem Flieder oben nach Grau unten (im Hellen ist das Glas oben dünner, dort scheint er leicht durch), dazu ein durchscheinender Verlauf im Hauptknopf und im laufenden Schritt, Balken, Kurve und Lerntage von Graphit bzw. Platin nach Flieder, Ring und Symbol des aktiven Reiters mit leisem Schimmer. Vorschlag 1 („Nur Hintergrund“) ist entfernt.

**Gespeicherte Werte** (`app/profile.theme.a`, lokal `lx:accent`; `accentOf` in `src/app/settings.ts`):
| gespeichert | angezeigt |
|---|---|
| nichts, `iris` (früherer Standard), `amber` (alte zweite Farbe), `lilac`, Unbekanntes | Flieder |
| `graphite` (neuer Wert, nur durch ausdrückliche Wahl in Einstellungen › Akzentfarbe) | Graphit, ohne Farbe |

Beim Öffnen wird nichts geschrieben, der alte Wert bleibt stehen (`accent.test.ts`, zwei Klicktests in `settings.spec.ts`). Auf dem Rückweg zu v133 kennt die alte App `graphite` nicht und zeigt ihren Standard.

## Werte (OKLCH)
| | Hell | Gedämpft | Dunkel |
|---|---|---|---|
| Grund oben `--fleck-1` | 0.966 0.02 298 | 0.355 0.014 298 | 0.305 0.014 298 |
| Grund Mitte `--fleck-2` | 0.918 0.011 295 | 0.31 0.017 294 | 0.25 0.017 294 |
| Grund unten `--fleck-3` | 0.872 0.0035 286 | 0.255 0.011 286 | 0.195 0.011 286 |
| Ende des Verlaufs `--flieder` | 0.59 0.075 293 | 0.75 0.065 293 | 0.75 0.065 293 |

`--schimmer` im Knopf: Flieder 0.66 0.095 293, höchstens 38 % deckend, unter dem Glanz.

## Messwerte (`farbe.py`, Farbigkeit gegen `gelobt-kontakte-hell` bzw. `-dunkel`, fünf Bildschirme × iPhone und Laptop)
| | Hell | Dunkel |
|---|---|---|
| Ohne Farbe | 10–35 %, Mittel 20 % | 11–14 %, Mittel 12 % |
| 1 Nur Hintergrund | 34–72 %, Mittel 50 % | 45–52 %, Mittel 47 % |
| 2 Auch Knopf und Fortschritt | 35–74 %, Mittel 55 % | 45–52 %, Mittel 48 % |

Die Vorgabe der Prüfung für Mitte und unten (0,015 / 0,005) ergab bis 97 % auf der Wort-Karte am Laptop, daher unten schwächer. Kein Rosa, kein Pink messbar. Helligkeit im Hellen auf jedem Bild gleich oder höher als ohne Farbe. Knopf zu Tafel auf „Heute“: hell 13,0 (rechts im Flieder 8,0), dunkel 9,0 (rechts 7,1). Keine Stufen im Verlauf (Sprung zwischen zwei Zeilen unter 0,7 Farbstufen, das vorhandene feine Korn bleibt). Rollen mit vierfach gebremstem Prozessor: 16,0 ms je Bild, mit und ohne Flieder.

## Regeln
- Schrift nie in Flieder. Logo und Häkchen bei „richtig“ bleiben Graphit bzw. Platin, „noch nicht richtig“ bleibt Bernstein.
- `contrast.test.ts` hält die Grenzen fest: Grund höchstens Chroma 0,020 (hell am 23.12.2026 bewusst von 0,010 angehoben), oben mehr Farbe als unten, Farbton 284–300, nicht dunkler als der graue Grund.
- „Noch nicht richtig“ im Dunkeln: Füllung etwas gelblicher (`--near-soft` 0.83 0.11 82), sonst mischt sie sich mit Flieder zu Rosig-Braun.
- Deckende Flächen (`--surface`, `-2`, `-3`) haben in Dunkel und Gedämpft für beide Akzente einen kaum messbaren Hauch (Chroma 0,007 statt 0,003): Ihr reines Grau wirkte neben Flieder grünlich (Einstufung, Wortschatztest, Bausteine, Zeichenplatten).
- CSS-Größe auf diesem Zweig: 43.800 von 43.800 B.

## Zusammenführen mit `claude/offensive-feinschliff` (Probe am 23.12.2026 mit Stand `8484f004`, wiederholt mit `77fbcd03`)
- **Einziger Konflikt: `src/features/progress/stand/WordCurve.tsx`.** Auflösung: die Datei von **diesem** Zweig ganz nehmen (`git checkout --ours` bzw. `--theirs`, je nachdem, wohin zusammengeführt wird). Sie enthält schon beide Änderungen: Fläche unter der Kurve in `--act` (vom Feinschliff), Linie mit dem Verlauf `url(#…l)` von `--act` nach `--flieder` und Endpunkt in `var(--flieder, var(--act))` (von hier). Bei „Graphit“ fällt beides auf `--act` zurück, genau wie im Feinschliff.
- **CSS-Größe der Zusammenführung: 43.719 von 43.800 B** (mit `77fbcd03`; mit `8484f004` waren es 43.683). Es ist keine Freigabe nötig, 81 B bleiben frei.
- Kontrast-, Farb- und Größentests sind in beiden Proben grün. Mit `8484f004` zusätzlich: alle 8.341 Einzeltests, `screens.spec.ts` 111/111 und der Rundgang unten.

## Rundgang in der Zusammenführung (hell und dunkel; iPhone und Laptop je 24 Ansichten, dazu die Wort-Karte; Duo innen und 40 Zoll je 8)
Der Flieder kommt überall an: Hintergrund, Hauptknöpfe, Balken, Lerntage, aktiver Reiter. Nichts wirkt rosa, nichts ist doppelt. Feste Farbwerte stehen nur in `WordSky.tsx` (Ersatzwerte der Leinwand, greifen nicht). Auf diesem Zweig behoben: grünliche Flächen und der Ring „Fertig für heute“, der grau geblieben war.
Kleinigkeiten auf dem anderen Zweig, nicht angefasst:
- `src/modules/vocab/ui/WordPage.tsx:363` `StageBar` („Stand · Stufe 4 von 7“): bleibt grau, weil drei Grautöne die Stufe zeigen. In Ordnung; wer Flieder will, färbt nur das letzte gefüllte Feld mit `var(--fort)`.
- `src/features/nbdrill/NbDrillScreen.tsx:106`: der Hinweis „Finde 2 passende Verben“ steht als `badge` in Bernstein, obwohl nichts falsch ist. Bernstein heißt „noch nicht richtig“; der Standard der Plakette ist `near`, hier fehlt `badgeTone: 'neutral'`.
