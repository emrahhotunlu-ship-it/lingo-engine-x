# Farbe „B: Lebendig“ (27.12.2026)

Emrah: „extrem trist und farblos .. kein Grün kein rot nix“, danach Wahl **B** im Auswahlfenster. Es gibt nur diesen einen Stand, keinen Schalter. Branch `claude/umbau-farbe`. Werte in `src/styles/index.css` (Token-Blöcke), Regeln in `src/styles/parts/farbe.css`.

## Regel
| Farbe | heißt | wo |
|---|---|---|
| Grün `--ok` | richtig, erledigt, sicher | Urteil, Lösung (hinterlegt), Häkchen, fertiger Schritt, Lerntag |
| Rot `--bad` | falsch | Urteil, eigene falsche Eingabe (durchgestrichen) |
| Bernstein `--near` | fast richtig, fast sicher, noch üben | Urteil, Status-Punkt |
| Indigo `--mark` | das gelernte Wort im Satz | Markierung mit Linie |
| `--bereich` | Wörter Indigo `--ch-words` · Grammatik Blau `--ch-gram` · Anwenden Türkis `--ch-speak` · Lesen/Hören Beere `--ch-listen` | Balken, Symbole, Schrittnummer, aktiver Reiter, Stufen, Kurve, kleine Überzeilen, Formeln |

- `*-soft` = Füllung hinter Schrift, `*-voll` = Kreis, Balken, Punkt (Zeichen darauf weiß).
- Nie: als Grundfarbe oder große Fläche, auf Knöpfen, im Fließtext, ohne Zeichen und Wort. Grün nie für etwas, das nicht richtig oder erledigt heißt. Keine zwei Bereichsfarben auf einer Karte (Ausnahme: Listen, die Bereiche aufzählen, wie „Heute“).
- Der Bereich gilt je Seite von selbst (`data-lx-tab`, `data-lx-area`, `data-screen`, `data-duty`). Blätter, die außerhalb der Seite liegen, setzen `data-bereich="grammar"`; Einstellungen `data-bereich="none"` (graue Überzeilen).
- Akzent „Graphit“ nimmt nur den Flieder aus Grund und Hauptknopf; alle Farben hier bleiben.

## Werte
Als Hex, in Klammern Kontrast der Schrift auf der Karte (Pflicht 4,5).

| | Hell | Gedämpft | Dunkel |
|---|---|---|---|
| richtig `--ok` | #016a33 (6,5) | #74eaa5 (7,4) | #50dc8e (8,1) |
| fast `--near` | #874b00 (6,6) | #feca7f (7,4) | #fdb85b (8,2) |
| falsch `--bad` | #b01017 (6,9) | #feb2ac (6,5) | #fe9993 (6,9) |
| Wörter `--ch-words` | #5648b8 (6,7) | #c4c4fd (6,7) | #b0adfb (6,9) |
| Grammatik `--ch-gram` | #045aa3 (6,7) | #9fd1fc (6,9) | #75bffc (7,1) |
| Anwenden `--ch-speak` | #066472 (6,6) | #88deeb (7,2) | #5fd1e1 (7,8) |
| Lesen/Hören `--ch-listen` | #93306f (7,0) | #f6b3d8 (6,5) | #ee97c9 (6,7) |
| Kreis richtig `--ok-voll` | #0c994f | #049d56 | #049d56 |
| Kreis fast `--near-voll` | #ce7316 | #cf7611 | #cf7611 |
| Kreis falsch `--bad-voll` | #e23436 | #e9544e | #e23f3d |
| Linie am Zielwort `--mark-linie` | #5a56c7 (5,6) | #9ea0fa (4,7) | #9ea0fa (6,0) |

Weißes Zeichen auf den Kreisen 3,4 bis 4,4 (Pflicht für Zeichen 3). Das Urteilswort mischt Schrift- und Kreisfarbe (`--wort`, hell 48 %, sonst 62 % Schriftfarbe). Alles rechnet `tests/unit/contrast.test.ts` nach (3 Modi × 2 Akzente); `shellColors.spec.ts` prüft im Browser, dass Lösung grün, eigene falsche Eingabe rot und eine Auswahl neutral ist.

## Beim Durchgehen behoben
- Regelblatt und „Verstehe ich nicht“ zeigten Formeln je nach Reiter in Indigo statt im Grammatik-Blau.
- „Typischer Fehler“, „Deine Fehler“ am Rundenende, Fehlerliste und „Nach der Stunde“: Falsches war rot, das Richtige daneben schwarz. Jetzt grün.
- Einstellungen: Überzeilen halb Indigo, halb schwarz. Jetzt alle neutral. Zählzeile „20 Wörter“ ebenfalls neutral.
- Überblick Wörter: „Sicher“ war schwarz, in der Wortliste grün. Jetzt überall grün, „Fast sicher“ bernstein.
- Status-Punkte am Ende der Grammatikrunde waren dunkelbraun, jetzt klares Bernstein.
- Formel in der Mini-Lektion war grau, jetzt wie jede andere Formel.
