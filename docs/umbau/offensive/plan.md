# Offensive „Richtig gut“ (ab 23.12.2026)

Auftrag Emrah 23.12.2026 (sinngemäß, Wortlaut in `docs/entscheidungen.md`): alles auf einmal richtig verbessern – Design, Bedienung, iPhone Duo und 40 Zoll, Tempo (Claude-Prüfung, Übersetzung, Ladezeit), Stimme, Intelligenz, faire Bewertung (Schutzmechanismen → guardrails zählte als Fehler), verständliche Grammatik- und Anwenden-Aufgaben, Preply-Feedback und Preply-Audio als interaktive Aufgaben, Level und Fortschritt, Lerntempo, Motivation. **Über mehrere Chats, der Hauptchat ist Orchestrator und stellt Fragen als Pop-up.** Das ersetzt „Keine Unterchats mehr“ vom 01.11. für diese Offensive.

**Ziel in einem Satz:** Emrah öffnet die App gern, lernt in derselben Zeit spürbar mehr, wartet nie auf Claude und wird nie unfair bewertet.

## Befunde aus den echten Daten (23.12.2026)
| # | Befund | Beleg |
|---|---|---|
| B1 | Rund 14 Wort-Abfragen je Lerntag statt 40–85 im Oktober | Verlauf `vocab/*.hist` |
| B2 | Seit Anfang November fast immer genau **1 neues Wort je Lerntag** | `lex.intro` |
| B3 | **146 Karten überfällig**, im Mittel 18 Tage, bis 48 Tage; der Plan schiebt sie täglich weiter (`27 spread`) | `lex.b.due`, `vmod/day` |
| B4 | Plan rechnet 50,6 s je Lücken-Karte (`vmod/pace`), wirklich liegen im Median 19–27 s zwischen zwei Karten (Antwort 10 s, danach 9–12 s lesen) | Zeitstempel Okt–Dez |
| B5 | Pausen zählen mit: eine Karte mit 521 s, danach 1.124 s Lücke, Plan endete mit „time cap“ | 23.12. |
| B6 | Tagesziel steht auf 15 min (Wörter 10,3 min) | `app/profile.goalMin`, `vmod/day.min` |
| B7 | guardrail: Deutsch steht im Plural („Schutzmechanismen, …“), erwartet wird nur der Singular | `vocab/guardrail` |
| B8 | Laufzeit-Vertrag der App 0.2.49; aktuell ist 0.2.111. Neu u. a.: `sample` mit `effort: low/medium/high`, `fast`, 256 KiB Eingabe; `tts` (Claude-Stimme ohne Download, nicht überall verfügbar); `dictation`; `ui` | `describe_capabilities` |

## Pakete
| Paket | Branch | Welle | Dateibereich (nur dieser Chat ändert ihn) |
|---|---|---|---|
| **O1 Wörter: Tempo und Fairness** | `claude/offensive-woerter` | 1 | `src/modules/vocab/domain`, `src/modules/vocab/ui/learnRun.ts`, `src/modules/vocab/data`, zugehörige Tests |
| **O2 Geschwindigkeit und Stimme** | `claude/offensive-tempo` | 1 | `src/ai`, `src/platform`, `src/prompts` (nur Stufe/Kürze/Ausgabeform), `contract`, `scripts/*budget*`, Start (`src/app*`, `src/main*`) |
| **O5 Preply: Text und Audio** | `claude/offensive-preply` | 1 | `src/features/teacher`, `src/prompts/teacherFeedback.ts`, neue Dateien `src/features/lesson*`, `src/domain/lesson*` |
| **O3 Design und Bedienung** | `claude/offensive-design` | 2 (Musterseiten vorher zur Auswahl) | `src/ui`, `src/styles`, `src/features/today`, Hüllen und Raster |
| **O4 Grammatik und Anwenden verständlich** | `claude/offensive-grammatik` | 2 | `src/modules/grammar`, `src/modules/apply`, `src/features/grammar`, `src/features/apply`, `src/content/grammar*`, `src/prompts/apply*`, `src/prompts/mistakeWhy.ts` |
| **O6 Mein Stand und Motivation** | `claude/offensive-stand` | 2 | `src/features/progress`, `src/features/levels`, `src/prompts/assess*`, `src/prompts/weeklyReport.ts` |
| **O8 Anschlüsse: Fertiges sichtbar machen** (`auftrag-o8.md`) | `claude/offensive-anschluss` | 3 | laut Auftrag; nicht `src/styles`, `src/features/today`, `LearnCard`, `ExerciseShell` |
| **O3b Feinschliff: neues Aussehen auf allen Seiten** (`auftrag-o3b.md`) | `claude/offensive-feinschliff` | 3 | Oberfläche aller Seiten; Farbwerte nur `claude/offensive-farbe` |
| **O7 Zusammenführen, Gesamtprüfung, Test-Link** | `claude/umbau-fokus` | nach jeder Welle | nur Hauptchat |

Braucht ein Paket eine Änderung außerhalb seines Bereichs: nicht selbst ändern, sondern als „Wunsch an O…“ in die Statusdatei. Ausnahme: `src/i18n` (nur eigene, neue Schlüssel in der Teil-Datei des Bereichs).

## Regeln für jeden Unterchat
1. Zuerst lesen: `CLAUDE.md` (A1–A3, A6–A8), `docs/umbau/kompass.md` §2/§5, diese Datei, den eigenen Auftrag `docs/umbau/offensive/auftrag-o<n>.md`. `docs/umbau/arbeitsweise.md` §10 für Tests.
2. Arbeiten nur auf dem eigenen Branch, Basis `claude/umbau-fokus`. Kleine Commits, früh pushen. `dist/` nie mitcommitten (`git checkout -q -- dist && git clean -fdq dist`).
3. **Nie veröffentlichen** (weder Live `JLL8…` noch Test-Link `AXHkh6…`), **nie in Live- oder Test-Daten schreiben.** Lesen erlaubt; Auszüge bleiben im Scratchpad, nie im Repository (öffentlich sichtbar wären echte Texte und Namen). Datenänderungen als fertige Auftragsdatei im Scratchpad plus Beschreibung in der Statusdatei; ausführen tut sie der Hauptchat nach Emrahs OK.
4. Daten: nur ergänzen, nie löschen oder umdeuten; neue Felder tolerant (`loose`). Lernstand darf durch keine Änderung sinken.
5. Jede Verbesserung bekommt eine **Messung vorher/nachher** und einen Test, der vorher rot war.
6. Prüfer wie in CLAUDE.md A5 passend zum Paket: eine Runde plus eine gezielte Nachprüfung. Dann `npm run verify:fast` grün. Kein voller Klicktest (den macht O7 einmal).
7. Emrah wird nicht direkt gefragt. Offene Entscheidungen als „FRAGE“ mit Beispiel, Möglichkeiten und Empfehlung in die Statusdatei; mit der Empfehlung weiterbauen, wenn sie umkehrbar ist.
8. Ergebnis in `docs/umbau/offensive/status/o<n>.md` (Vorlage: Was ist neu aus Emrahs Sicht · Messwerte vorher/nachher · Commits · Prüfer-Ergebnis · nicht gelaufen · Fragen · Wünsche an andere Pakete · genaue Klicks zum Testen). Dann eine kurze Nachricht an den Hauptchat (`send_message`, `@parent`) und Schluss.

## Abnahme der Offensive
- Lerntag mit 15 min: mindestens 25 Wort-Karten statt 14, Rückstand nach 3 Wochen unter 20, wieder mehrere neue Wörter je Tag, simuliert und vom learning-scientist geprüft.
- Übersetzen eines Satzes und Claude-Prüfung: sichtbare erste Antwort in höchstens 2 s im Regelfall; Weiterlernen ist nie blockiert.
- Kein Fachwort ohne einfache Erklärung und Beispiel in Aufgaben.
- Keine Bewertung „falsch“ bei Einzahl/Mehrzahl, wenn die Aufgabe die Zahl nicht vorgibt.
- Alle Hauptbildschirme geprüft auf iPhone Duo (außen und innen), iPad, Laptop und 40 Zoll, hell/gedämpft/dunkel.
