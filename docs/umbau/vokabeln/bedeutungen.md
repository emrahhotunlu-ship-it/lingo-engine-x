# Mehrere Bedeutungen je Wort (Großpaket „Bedeutungen“, 30.11.2026)

Auslöser: Emrah 30.11.2026 – „appeal hat mehrere Bedeutungen … oft wird nur eine gelernt … oder eine Bedeutung in falschem Beispielsatz … ich will mehrere (wirklich wichtige) Definitionen im richtigen Kontext und richtige Übungen dazu“.

Befund `vocab/appeal` (live): nur „Berufung“, ein Gerichtssatz, `pos` und `def` leer. Über den Übersetzer angelegt (`saveLookupCard`, `src: translate`). Weitere Sinne gibt es im Datenmodell schon (M62: jeder Sinn ein eigenes, über `lex.sense` verknüpftes Lexem, `Catalog.siblingsOf`), angelegt wird aber nie einer.

## Emrahs Entscheidungen (Auswahlfenster 30.11.2026)
1. **Hinzufügen: B – automatisch alle** wichtigen Bedeutungen (höchstens 3) als Karten, ohne Nachfrage.
2. **Lernen: A – nacheinander.** Zuerst die häufigste Bedeutung; die nächste wird erst eingeführt, wenn die vorige sitzt. Danach mischt die Übung „Welche Bedeutung ist hier gemeint?“ die Geschwister.
3. **Bestand: A – komplett prüfen.** Alle Wörter einmal durchsehen (fehlende wichtige Bedeutungen, Sätze, die nicht zur gelernten Bedeutung passen wie bei „treat“), Lehrer-Gegenlesung, Liste an Emrah, Schreiben erst nach seinem OK; danach Teil der wöchentlichen Pflege.

## Bausteine
- **S1 Datenmodell:** Geschwister-Karte = eigenes Dokument `vocab/<slug>~<n>` (n = 2, 3), `lex.sense` → Pfad der ersten Bedeutung, Feld `sw` (wartet auf) = Pfad der vorigen Bedeutung. `word` bleibt das Stichwort. Eigene `de`, `pos`, `def`, `ex`, Sätze, Wortpartner, eigener Lernstand.
- **S2 Wartezeit (nacheinander):** Eine Karte mit `sw` wird nicht eingeführt, solange die vorige nicht „sitzt“ (Stabilität ≥ 7 Tage oder Stufe ≥ 4, wie im Code festgelegt und getestet). Zählt nicht als „neues Wort“ des Tages, solange sie wartet.
- **S3 Anlegen beim Hinzufügen:** Vorlage `word-senses@1` (Claude, Stufe `default`): bis zu 3 wichtige Bedeutungen (B2–C1, Beruf/Alltag), je Wortart, deutsche Bedeutung, englische Kurzdefinition, 2 Sätze mit genau dieser Bedeutung, 2–3 Wortpartner. Prüfung wie `acceptKnow` (Satz enthält das Wort, keine Mischung). Die bereits angelegte Karte wird der passenden Bedeutung zugeordnet (Satz des Nutzers), die übrigen werden Geschwister.
- **S4 Übung „Welche Bedeutung?“:** Satz mit dem Wort (nicht verdeckt), Auswahl unter den deutschen Bedeutungen der Geschwister. Nur, wenn ≥ 2 Geschwister eingeführt sind; mit Erklärung (Kap. 2 Nr. 4).
- **S5 Pflege-Auftrag `sense`:** neue Art in `vmod/care` (`k: "sense"`, Pfad der Hauptkarte, Liste der neuen Bedeutungen) – legt Geschwister wie S1/S2 an. Dazu `sent` (Satz stilllegen mit Grund) über die vorhandene `bad`-Markierung.
- **S6 Bestandsprüfung:** alle Karten, Vorschläge in Portionen, Gegenlesung `english-teacher`, Liste an Emrah, danach Aufträge nach `vmod/care`.

## Prüftore
Unit-Tests je Baustein, E2E Hinzufügen → Geschwister, Wartezeit, Übung; `test:ui`; learning-scientist (S2/S4), data-guard (S1/S5), english-teacher (Inhalte S3/S6). Ein Test-Link am Ende.

## Umsetzung (S1–S5, 30.11.2026)
- **Kennung:** Geschwister `vocab/<kennung>~2`, `~3` (Zeichen `~` erlaubt laut `contract/db.d.ts`). Gruppe = Hauptkarte + Karten mit `lex.sense` = Hauptkarte (`domain/senses.ts` `senseGroup`). Neue Felder am Kartendokument: `sw` (wartet auf, Pfad der vorigen Bedeutung) und `sns` `{t, pv, n}` (Bedeutungen geprüft), tolerant in `src/data/schemas.ts`.
- **„Sitzt“ (S2, `domain/senseWait.ts`):** eingeführt UND (Stufe ≥ 4 ODER Stabilität der führenden Spur ≥ 7 Tage). Stufe 3 reicht nicht, weil die Lernschritte sie schon am Einführungstag erreichen. Solange die vorige nicht sitzt, ist die wartende Karte nicht im Bestand des Planers (`Catalog.waiting`): kein neues Wort des Tages, kein Vorrat, keine Vorschau. Fehlt die vorige (pausiert, zusammengeführt), wartet nichts. Planversion bleibt 1, keine neue Regelversion (`u.rv`): es gibt noch keine Geschwister, an bestehenden Plänen ändert sich nichts.
- **Anlegen beim Hinzufügen (S3):** `saveLookupCard` (Wort-Fenster, Übersetzer, Leser, Druck) und „Eigenes Wort“/Lehrer-Feedback (`addWord`) rufen nach dem NEU-Anlegen `api.addWordSenses` (Hintergrund, `word-senses@1`, Stufe `default`, nie Cache, Hintergrund-Budget 8/Tag innerhalb des gemeinsamen Deckels). Prüfung `acceptSenses`; Zuordnung der Karte `matchCard`; die Hauptkarte bekommt fehlende `pos`/`def`, ein leeres Lexem (falls noch keins) und `sns`. Nur bei eingeschalteter Wörter-App.
- **Übung (S4):** ersetzt nur „Bedeutung lesen“ (nie eine Hör-Form), wenn ≥ 2 Bedeutungen der Gruppe eingeführt sind: bei einer weiteren Bedeutung (`lex.sense`) schon die erste Verstehen-Abfrage nach der Einführung, sonst ab Stufe 3 jede 3. (`senseSlot`; die Auswahl zählt nicht in `fq.h.meaning`, sie setzt `fq.l = 'choice'`, also nie zweimal in Folge). Nur sichere Sätze: Ankersatz der Karte und geprüfte Sätze dieser Bedeutung (`wx` mit `pv` word-senses@1 bzw. `care:`). Satz mit dem Wort markiert, Auswahl unter den deutschen Bedeutungen (`ui/SenseCard.tsx`); Warum mit Hinweiswort im Satz (`cue`, gespeichert als `scue`), anderer Bedeutung, englischer Kurzdefinition (`lang="en"`) und – falls gespeichert – dem Satz auf Deutsch. Gebucht als `meaning` mit `FLAG.sense` (256): richtig bis 15 s „Gut“, danach „Schwer“; falsch mild wie ein zweiter Versuch („Nochmal“ für Verstehen, kein Abstieg, kein Fehlerzähler, keine Beleg-Tage weg). Keine neue Form, damit der Rückweg Lexem und Verlauf weiter liest.
- **Im Satz zählt nur die gemeinte Bedeutung:** In „Bedeutung lesen“ mit Satz ist die deutsche Bedeutung eines Geschwisters falsch („die andere Bedeutung von …“, `vmWhyMeanSense`); ohne Satz zählt sie als „stimmt auch“.
- **Einführung einer weiteren Bedeutung:** die Karte sagt „Neue Bedeutung – du kennst … schon als …“ (`vmSenseNew`).
- **Pflege (S5):** `sense`, `sent` und `fix.def`, siehe `pflege.md` Abschnitt 6.
- Tests: `tests/unit/vocab/senses.test.ts`, `tests/unit/vocab/careSense.test.ts`, `tests/e2e/senses.spec.ts`.
