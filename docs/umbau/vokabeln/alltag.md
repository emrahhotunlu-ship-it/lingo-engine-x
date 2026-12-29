# Alltagswörter bis B2+ (Mechanik)

Emrah, 28.12.2026: „Alltag zuerst“, und er will bis B2 fest werden. Am 29.12.2026 („eigentlich will ich alle nötigen Wörter für bis b2+ in der App haben“) kam der ganze Weg auf einmal (2.709 Einträge), am selben Tag dazu 390 Wörter aus Emrahs zwei Listen (Oxford 3000, 4000 Essential Words 1; `auswahl-oxford.tsv`), nach Nützlichkeit ab Platz 401 eingemischt: **3.099 Einträge** (2.367 Wörter, 732 Wendungen; A2 927, B1 1.468, B2 704; 173 mit zweiter Bedeutung) in acht Portionen. Auswahl: `docs/umbau/alltag/auswahl-b2plus.tsv`, Schreibregeln: `docs/umbau/alltag/regeln.md`.

## Inhalt

- `src/content/wt/alltag.json`, danach `alltag-2.json`, `alltag-3.json` …: `{v: 1, src, items: [{r, w, k: 'w'|'ch', p, d, g, s: [{x, xd} × 3], syn, trap: [{w, de}], lvl: 'A2'|'B1'|'B2', m2?: [{p, d, g, s, syn}], also?}]}`. `m2` = weitere wichtige Bedeutung (wird `mns` der Karte), `also` = weitere deutsche Wörter, nur zum Wiedererkennen vorhandener Karten. `r` läuft über alle Portionen weiter; `x` hat genau eine `[Lücke]`.
- **Nach jeder neuen oder geänderten Portion:** `node scripts/alltag-index.mjs` schreibt `alltag-index.json` (Bereich und Anzahl je Niveau). Eine neue Datei wird von selbst gefunden; Code ändert sich nicht. Dazu `alltag-koepfe.json` (alle Stichwörter kurz) für die Karte „Alltagswörter“: ein schon gekonntes eigenes Wort zählt in den Balken, auch wenn seine Portion noch nicht dran war (nur Anzeige, `headTags`). Inhaltsprüfung: `node scripts/wt/check-alltag.mjs`. `tests/unit/vocab/alltag.test.ts` prüft Verzeichnis, eindeutige `r`/Wörter und Lücken.
- `w` und `syn` sind Muster: *someone* steht für eine Person, *your* für jedes Besitzwort, *be* und Verben für ihre Formen. In der Lücke zählt ein `syn` nur in derselben Form wie das Gesuchte (*turned down* → *declined*, *gave her a ride* → *drove her*; `domain/synForm.ts`). Die Person davor bestimmt *yourself*, *your* und *be*: *I envy her* → *am jealous of*, *We had fun* → *enjoyed ourselves*, *I set an alarm* → *set my alarm*. Feste Wendungen behalten ihr „to“ (`verbTo` in `wordForms.ts`). Liste zum Durchlesen: `SYN_LISTE=<Datei> npx vitest run tests/unit/vocab/alltagForms.test.ts`.
- **Neue Wörter nachträglich einmischen** geht nur, solange keine Karte aus dem verschobenen Bereich angelegt ist (`alltag.r` der Karten; am 29.12.2026 lagen alle unter 401). Sonst nur hinten anhängen.
- `trap.de` ist der fertige deutsche Hinweis (höchstens 140 Zeichen), er steht so auf der Karte. Eine unbrauchbare Angabe in `syn` oder `trap` verliert nur sich selbst und steht im Protokoll (`vocab:alltag`).
- Klammern in `d` werden angezeigt, müssen aber nicht getippt werden.
- Geladen wird eine Portion erst beim Nachfüllen neuer Wörter; die nächste kommt dazu, wenn weniger als 40 Wörter übrig sind.

## Welche neuen Wörter kommen (`domain/fresh.ts`)

- Standard „Alltag zuerst“ (`app/profile.newFocus` fehlt): Unterricht höchstens die Hälfte, dazu vier Alltagswörter auf einen eigenen Fund (gerechnet über sieben Lerntage). `v5:band`, `v5:job`, `v5:col`, `pack` warten, auch schon angelegte. Kein Alltagswort mehr da: alte Mischung. `newFocus: 'mix'`: alle Quellen. Der tägliche Zulauf aus dem C1-Paket ruht im Standard; `wtq` wird nur bei „Alles gemischt“ gelesen.
- Karten entstehen nur, wenn sie bald drankommen: die Tagesmenge und Ersatz für jede noch mögliche Vorfrage (bei fünf neuen also 13). Eine vorhandene Karte mit einem Wort der Liste bekommt nur `alltag {r, lvl}`, und nur bei gleicher Bedeutung (`sameEntry`): *outlet* „Verkaufsstelle“ ist nicht „Steckdose“. So ein Wort bekommt keine zweite Karte; die Alltagsbedeutung kommt über die Pflege (`sense`) dazu.
- Karte: erster Satz `ex` + `exDe`, die anderen beiden als `wx` (`pv: 'alltag@1'`), `syn` → `lex.gr.var` („passt auch“), `trap` → Kontrast, `alltag {r, lvl}`, `level`.

## „Kennst du es schon?“

Verstehen kann er die Wörter meist, abrufen nicht. Deshalb fragt die Vorfrage hier auf Englisch (Satz mit Lücke, deutscher Hinweis), höchstens acht am Tag. Richtig (kleiner Tippfehler zählt) und zügig (nach höchstens 6 s angefangen, nach 25 s fertig) = gekonnt: Stufe 4 „fast sicher“, eine Kontrolle nach 12–16 Tagen – bestanden = Stufe 6 „sicher“, sonst Stufe 3. Zählt nicht als neues Wort (`learnedOn`), im eingefrorenen Plan rückt das nächste nach. Sonst folgt gleich die Einführung; war die Lösung heute schon zu sehen, kommt keine zweite Vorfrage.

Gegenprobe zu den 6 s: Nach seinen ersten 40 richtigen Antworten prüfen. Fallen mehr als 25 % davon als „nicht flott“ heraus, zurück auf 8 s (`KNEW_START_MS`).

## Alltags-Check (freiwillig)

Knopf in der Karte „Alltagswörter bis B2+“ (Runde `vlearn`, Art `check`, zählt als Extra): die nächsten 20 Wörter der Liste, die er hier noch nicht kennengelernt hat – ohne pausierte, ohne die neuen des heutigen Plans und ohne schon Gefehltes. Sätze mit Lücke wie bei „Kennst du es schon?“. Nach zügig Gewusstem kommt sofort das nächste Wort, sonst kurz die Rückmeldekarte (Du → Richtig, Verwechslung), ohne Nachtippen und ohne Einführung. Am Ende steht, was er konnte und was kommt.

- Richtig und zügig = gekonnt wie oben; erst dann entsteht die Karte, mit `alltag.c = 1` (zählt nicht als Vorfrage des Tages).
- Falsch, „Weiß ich nicht“ oder richtig, aber langsam: nur der Listenplatz kommt nach `app/profile.alltag.up` (erst Falsches, dann Langsames). Diese Wörter kommen ab dem nächsten Tagesplan bzw. bei „Noch 5“ zuerst und ohne Vorfrage; die Sinngruppen-Regel gilt weiter. Eingeführtes fällt beim nächsten Check aus dem Merker.
- Wer mittendrin geht, behält alles bis dahin.

## Menge

Ab 17 Wörter-Minuten (Tagesziel 25) fünf neue am Tag, nie unter zwei: weniger bei Rückstand ab zwei, drei, vier Tagen Arbeit (`BACKLOG_STEPS`, `domain/day.ts`) oder wenn er unter 60 % der neuen Wörter am nächsten Tag noch weiß (`domain/tempo.ts`). Simulation: `SIM_DAYS=60 npx vitest run tests/unit/vocab/backlog.test.ts --silent=false`.
