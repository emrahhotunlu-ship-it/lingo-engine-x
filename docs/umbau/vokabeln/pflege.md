# Wörter-Pflege und Wortfamilie (Mechanik)

Emrahs Entscheidungen vom 25.11.2026 (`docs/entscheidungen.md`): Wortfamilien üben in der normalen Wiederholung ab Stufe 3; wöchentliche Wörter-Pflege, eindeutige Korrekturen direkt, Zusammenführen nur mit seinem OK, Zusammengehöriges verknüpfen statt zusammenführen. Diese Datei beschreibt die Mechanik in der App. Die Inhalte (Korrekturen, Familien) liefert die Lehrer-Routine; echte Daten stehen nie im Repository.

## 1. Auftragsdokument `vmod/care`

Ein Dokument mit allen Aufträgen als Objekt-Map (Kennung → Auftrag). Map statt Liste, damit die Routine neue Aufträge mit `update` dazulegen kann und die App nur den Status ihres Auftrags schreibt, ohne fremde Einträge zu ersetzen.

```json
{
  "v": 1,
  "parts": ["care-2026-12"],
  "ops": {
    "fix-2026-11-25-decline-pos": {
      "k": "fix", "t": 1795600000000, "st": "open", "by": "pflege@1",
      "why": "Stichwort „to decline“ ist ein Verb.",
      "p": "vocab/decline",
      "set": { "pos": { "from": "noun", "to": "verb" }, "de": { "from": "Rückgang, Niedergang", "to": "zurückgehen, sinken; Rückgang" } }
    },
    "merge-2026-11-25-that-said": {
      "k": "merge", "t": 1795600000000, "st": "open", "by": "pflege@1", "why": "Gleiche Wendung zweimal.",
      "keep": "chunk/that-said", "drop": "chunk/c-that-said", "kw": "that said", "dw": "that said", "ok": "2026-11-25"
    },
    "link-2026-11-25-retention": {
      "k": "link", "t": 1795600000000, "st": "open", "by": "pflege@1", "why": "Eigener Fachbegriff.", "sm": false,
      "hs": { "vocab/retention": "retention", "vocab/customer-retention": "customer retention" }
    },
    "fam-2026-11-25-accurate": {
      "k": "fam", "t": 1795600000000, "st": "open", "by": "pflege@1",
      "p": "vocab/accurate", "w": "accurate", "from": null,
      "fam": [
        { "form": "accuracy", "pos": "noun", "de": "Genauigkeit", "ex": "OCR [accuracy] has improved a lot with the new engine." },
        { "form": "accurately", "pos": "adverb", "de": "genau, präzise", "ex": "The system [accurately] reads invoice numbers." }
      ]
    }
  }
}
```

Nach dem Anwenden setzt die App je Auftrag `st` (`done` · `skip` · `err`), `at` (Zeit) und `msg` (Grund oder `null`; `same` = war schon so). Alle anderen Felder bleiben, wie die Routine sie schrieb.

| Feld | Bedeutung |
|---|---|
| Kennung | `^[a-z0-9][a-z0-9_-]{0,47}$`, eindeutig über alle Teile |
| `k` | `fix`, `merge`, `link`, `fam`, `sense`, `sent` (Abschnitt 6), `rest` (Abschnitt 7) |
| `t` | Zeitpunkt des Auftrags (ms); angewendet wird nach `t`, dann Kennung |
| `st` | `open` wartet; nur `open` wird angewendet |
| `why`, `by` | Begründung des Lehrers (≤ 200 Zeichen), Absender |
| `fix.p`, `fix.set` | Karte und Felder `de`, `pos`, `ex`, `def` (englische Kurzdefinition), `word` (nur `vocab/`) bzw. `en` (nur `chunk/`), je `{from, to}`; `from: null` = Feld fehlt/leer |
| `merge.keep`, `.drop`, `.kw`, `.dw`, `.ok` | Gewinner, Verlierer, ihre erwarteten Stichwörter, Emrahs OK (Tag). Ohne `ok` ist der Auftrag ungültig |
| `link.hs` | 2–6 Karten mit erwartetem Stichwort; `sm` = Lehrer-Hinweis „eigentlich ein Doppel“ (ohne Wirkung) |
| `fam.p`, `.w`, `.from`, `.fam` | Karte, erwartetes Stichwort, erwarteter bisheriger Stand von `famx` (`null` = keiner), neue Liste (1–6 Formen) |

Wortarten in `fam[].pos`: `noun`, `verb`, `adjective`/`adj`, `adverb`/`adv`, `phrasal verb`, `phrase`, `preposition`, `conjunction`. Abgefragt werden nur Nomen, Verb, Adjektiv und Adverb; die anderen stehen nur auf der Wortseite. `ex`: 8–200 Zeichen, genau eine `[Form]` (gebeugt erlaubt, z. B. `[implemented]`).

**Größe (A6 Nr. 6):** ein Dokument höchstens 256 KiB. Der erste Durchgang (86 Korrekturen, 9 Zusammenführungen, 43 Verknüpfungen, 130 Familien) braucht etwa 90 KB. Wird `vmod/care` zu groß (Richtwert 150 KB), legt die Routine ein Teil-Dokument `vmod/care-<name>` (`^care-[a-z0-9-]{1,24}$`, höchstens 12) mit demselben Aufbau `{v: 1, ops}` an und trägt seinen Namen in `vmod/care.parts` ein. Erledigte Aufträge bleiben stehen (sie sind das vollständige Protokoll).

Schemas: `src/modules/vocab/data/schemas.ts` (`careOpSchema`, `careDocSchema`, `famEntrySchema`).

## 2. Ablauf in der App

1. Beim App-Start mit eingeschalteter Wörter-App liest `features/vocab/autoSwitch.ts` einmal alles (dasselbe Lesen wie das Nachholen alter Antworten), holt alte Antworten nach und ruft dann `startCare` (`modules/vocab/ui/switch.ts`). Wächter wie beim Nachholen: Wörter-App an, Umrechnung fertig, Profil gültig, nichts gekappt.
2. `applyCare` (`modules/vocab/data/care.ts`) nimmt jeden offenen, gültigen Auftrag; ungültige werden `err`/`shape`.
3. Jede Karte wird mit `writer.transform` auf dem **frischen** Stand gerechnet (`modules/vocab/domain/care.ts`): passt der erwartete alte Wert nicht mehr → `skip` (`stale:<feld>`), Karte fehlt → `skip`/`missing`, schon neu → `done`/`same`. Nie wird Neueres überschrieben.
4. **In Portionen** (`CARE_CHUNK` = 16 Aufträge, Test-Link v114: 236 Aufträge, 38 Karten bearbeitet, aber `vmod/care` blieb ganz `open`, weil der Status erst am Ende geschrieben wurde): Nach JEDER Portion schreibt EIN `transform` je Auftragsdokument den Status dieser Aufträge, nur für Aufträge, die dort noch `open` sind. Wird die App zwischendurch geschlossen oder neu geladen, bleibt das Erledigte `done`; der nächste Start (neues Lesen) nimmt nur die offenen.
5. Zwischen zwei Portionen eine kurze Pause (`CARE_PAUSE_MS` = 600 ms), danach bis zur Eingabe-Ruhe (dieselbe Regel wie das Vorab-Rechnen der Stimme: 1,2 s nach dem letzten Antippen, Tastendruck oder einer Tastatur-Bewegung, `platform/inputQuiet.ts`) und zum Leerlauf des Browsers (Safari ohne `requestIdleCallback`: kurzer Wecker). So bleibt Tippen flüssig.
6. **Budget-Fehler** (`resource_exhausted`, `rate_limited`): die Portion endet; der betroffene Auftrag und der Rest bleiben `open` (nicht `err`), das schon Erledigte bekommt seinen Status. In dieser Sitzung wird es nicht weiter versucht (kein Wiederholen in einer Schleife); der nächste App-Start setzt fort. Scheitert das Status-Schreiben selbst am Budget, bleibt die Portion `open` und wird beim nächsten Start idempotent als `done`/`same` gebucht. Andere Fehler: `err` wie bisher.
7. **Höchstens eine Ausführung zugleich:** Sperre im Browser-Speicher `lx:care-run` (`platform/tabLock.ts`, `{h: Halter, u: gültig bis}`, 60 s, vor jeder Portion verlängert, am Ende freigegeben; abgelaufen = frei). Ein zweiter Tab startet keine Pflege; verliert ein Tab die Sperre, hört er vor der nächsten Portion auf (Rest `open`). Zwei Geräte teilen keinen Browser-Speicher; dafür ist jeder Schritt idempotent.
8. Kein Wiederholen in einer Schleife: `err` bleibt, bis die Routine den Auftrag wieder auf `open` setzt. Weil jeder Schritt idempotent ist, schadet ein zweiter Lauf (zweites Gerät, Abbruch zwischen Karte und Status) nie. Das Diagnose-Protokoll (`vocab:care`) nennt angewendet/übersprungen/Fehler und, wenn die Pflege vor dem Ende aufhörte, wie viele Aufträge für den nächsten Start offen sind.

### Was jede Art an der Karte schreibt

- **fix:** nur die geänderten Felder; alle oder keins. Alter Wert in den Pflege-Verlauf `care` (`[{id, t, k, old}]`, höchstens 50, neueste zuletzt).
- **merge:** am Verlierer `hidden: true`, `merged: {into, t, id, h}` (`h` = war schon pausiert) und – mit Lernstand – `lex.of = keep` (das Doppel-Zeichen der Wörter-App). Nichts wird gelöscht: Lernstand, alte Felder und Antworten (Dokument und Verlauf `vlog`) des Verlierers bleiben, der Gewinner wird nicht verändert. `lex.of`/`hidden` halten den Verlierer aus Plan, Abfragen und allen Zählern (Katalog, „Wörter im Lernen“, Tageszähler, alter Bereich). Übersprungen bei falschem Stichwort, wenn der Gewinner selbst ein Doppel ist (keine Ketten) oder der Verlierer schon in ein anderes Wort zusammengeführt ist.
- **link:** `rel` an jeder Karte der Gruppe um die anderen ergänzt (nie entfernt, höchstens 12). Erst werden alle Karten frisch geprüft, dann geschrieben.
- **fam:** `famx` gesetzt, alter Stand in `care`. Das alte Feld `fam` (`{noun, verb, adj, adv}` aus dem C1-Paket, `src/domain/c1pack/packFields.ts`) bleibt unberührt und wird weiter gelesen; die Wortseite zeigt es, solange es kein `famx` gibt.

Neue Kartenfelder (`famx`, `rel`, `merged`, `care`) sind in `src/data/schemas.ts` tolerant (`loose`) eingetragen.

## 3. Abfrage „Wortfamilie“

- Form `family` (Benutzen-Spur, bis „Leicht“, freier Abruf; `grade.ts`) auf den Stufen 3–7 der Leiter (`forms.ts`), nur mit geprüfter Familie (`famx`, abfragbare Wortart) und höchstens jede 3. Benutzen-Abfrage des Worts (`familySlot`, gezählt über `fq.h`), nie zweimal in Folge. Keine Extra-Zeit: sie ersetzt eine fällige Abfrage.
- Karte (`domain/card.ts` `familyCard`, `domain/flow.ts`): Satz der Form, Lücke an der markierten Stelle, Stammwort in Klammern dahinter („The new billing system was a real ___ (achieve) for the team.“). Formen reihum. Gesucht ist genau die Form: keine Synonyme des Stichworts; eine andere Form der Familie (auch das Stichwort selbst) gilt als „richtige Familie, falsche Wortart“.
- Gebucht wird an der Karte selbst (kein eigener Lernstand); der Satz zählt weder als „zuletzt gezeigter Satz“ noch für „satzgebunden“.
- Vier Fragen: Aufgabe „Bilde aus dem Wort in Klammern die passende Form.“, Wozu, Lösungszeile (deine Eingabe / Lösung), Warum mit Form, Wortart und Bedeutung („achievement (n) – Leistung, Erfolg. Hier braucht der Satz ein Nomen, gebildet aus „achieve“.“). Texte `vmTask_family`, `vmWozu_family`, `vmWhyFam*` in `src/i18n/parts/vm.*.ts`.

## 4. Wortseite

Abschnitte „Wortfamilie“ (Form, Wortart, Bedeutung) und „Gehört zusammen mit“ (verknüpfte Karten, antippbar zur Wortseite). Der Gewinner nennt die zusammengeführten Doppel; die Seite eines Verlierers zeigt „… zusammengeführt und ruht“ mit Verweis auf den Gewinner und keine Aktionen.

## 5. Wie die Routine Aufträge anlegt

1. Lehrer-Durchgang über neue/geänderte Wörter (english-teacher gegengelesen). Eindeutige Korrekturen und Familien gehen direkt als `fix`/`fam`; Zusammenführen erst nach Emrahs „OK“ (Tag in `ok`); Zusammengehöriges als `link`.
2. Für jeden Auftrag den **aktuellen** Wert aus der Live-Datenbank lesen und als `from` bzw. `kw`/`dw`/`w`/`hs` eintragen (sonst überspringt die App ihn).
3. Mit ArtifactData `update` auf `vmod/care` nur neue Kennungen unter `ops` einmischen (fehlt das Dokument: `set` mit `{v: 1, ops: {...}}`). Nie bestehende Aufträge ersetzen; einen Auftrag erneut versuchen = nur `st: "open"` setzen.
4. Größe prüfen (Abschnitt 1); bei Bedarf neues Teil-Dokument und `parts` ergänzen.
5. Beim nächsten App-Start wendet die App an; das Ergebnis steht in `st`/`msg` und im Diagnose-Protokoll (`vocab:care`).

Testdaten: `src/platform/dev/careSample.ts` (erfunden; Dev-Server `?fake=care`), Tests `tests/unit/vocab/care.test.ts` (auch Portionen, Abbruch, Budget-Fehler, Fortsetzen), `tests/unit/vocab/careStart.test.ts` (Start im Hintergrund, Sperre, Pause), `tests/e2e/vcare.spec.ts`.

## 6. Mehrere Bedeutungen (Emrah 30.11.2026, `docs/umbau/vokabeln/bedeutungen.md` S5)

Zwei weitere Arten für die Bestandsprüfung (S6).

**Erst schreiben, wenn die neue App live ist:** Eine ältere Fassung der App kennt `sense`, `sent` und `fix.def` nicht und markiert solche Aufträge beim Start als `err`/`shape`. Sind sie dort so gelandet, setzt die Routine sie nach dem Live-Gang wieder auf `st: "open"`. Die Hauptkarte selbst (falsche oder gemischte Bedeutung, fehlende Wortart/Erklärung) passt ein `fix` an (`de`, `pos`, `def`).

### `sense`: neue Bedeutungen an derselben Karte (`mns`)

Seit Emrahs Umentscheidung (30.11.2026, eine Karte je Wort) gibt es keine Geschwister-Karten mehr: die Bedeutungen kommen als `mns` an die Karte `p` (Bedeutung 0 ist die Karte selbst).

```json
"sense-2026-12-01-treat": {
  "k": "sense", "t": 1796100000000, "st": "open", "by": "pflege@1", "why": "Nomen-Bedeutung fehlt.",
  "p": "vocab/treat", "w": "to treat",
  "senses": [
    { "pos": "noun", "de": "Vergnügen, Genuss", "def": "something special that gives pleasure",
      "sents": [
        { "en": "The free coffee on Fridays is a small treat for the whole office.", "de": "Der kostenlose Kaffee freitags ist ein kleiner Genuss fürs ganze Büro." },
        { "en": "As a treat, the manager booked a boat trip for the team.", "de": "Als besonderes Vergnügen buchte die Managerin eine Bootsfahrt fürs Team." }
      ],
      "col": [ { "p": "a real treat", "de": "ein echter Genuss" },
               { "p": "a special treat", "de": "ein besonderes Vergnügen", "ex": "The bonus was [a special treat] for the team." } ] }
  ],
  "rank": [0, 1]
}
```

| Feld | Bedeutung |
|---|---|
| `p` | die Karte (`vocab/<kennung>`, ohne `~`) |
| `w` | erwartetes Stichwort der Karte (sonst `skip`/`stale:head`; „to“ am Anfang zählt nicht) |
| `senses` | 1–2 neue Bedeutungen; sie werden hinten an `mns` angehängt (eine schon vorhandene `de` an der Karte oder in `mns` wird übersprungen), höchstens 3 Bedeutungen insgesamt |
| `rank` | optional: Reihenfolge nach Wichtigkeit danach, wird `mrk` (0 = Karte, 1–2 = `mns`), z. B. bei „appeal“ `[1, 0]` (Reiz/ansprechen vor Berufung). Gilt nur, wenn er genau alle Bedeutungen ordnet; die Übung zieht danach gewichtet 70/30 bzw. 60/30/10 |
| `pos` | `noun`, `verb`, `adj`/`adjective`, `adv`/`adverb`, `phrasal verb`, `phrase`, `preposition`, `conjunction` |
| `de`, `def` | deutsche Bedeutung (1–60 Zeichen), englische Kurzdefinition (optional, 3–160) |
| `pat` | optional: typisches Muster (2–60 Zeichen, z. B. `a charge for sth`) |
| `sents` | 1–3 Sätze `{en, de, cue?}` mit genau dieser Bedeutung (`cue` optional: das Wort im Satz, das die Bedeutung verrät; die Übung nennt es im Warum); im ERSTEN muss das Stichwort (auch gebeugt) stehen, er wird `mns[i].ex` (Klammern setzt die App, Übersetzung `exDe`, Hinweiswort `cue`), die übrigen gehen nach `mns[i].wx` |
| `col` | 0–4 Wortpartner `{p, de, ex?}`; `ex` mit genau einer `[Wendung]`. Ohne `ex` nur gespeichert und auf der Wortseite gezeigt, nie geübt |

Anwenden (`modules/vocab/data/care.ts` `applySense`, `domain/care.ts` `senseStep`): EIN Schreibschritt auf dem frischen Stand der Karte. Neue Einträge `{pos, de, def?, pat?, ex, exDe, cue?, wx, col, t, by: "care:<kennung>"}`; `rank` → `mrk`; ein Eintrag im Pflege-Verlauf (`k: 'sense'`, alter Stand von `mns`/`mrk`). Kein neues Dokument.

Status: `done` · `done`/`same` (alle Bedeutungen schon da) · `skip` mit `missing`, `stale:head`, `merged`, `future` · `err` mit `ex:<n>` (Stichwort im ersten Satz des n-ten Eintrags nicht gefunden) bzw. `too_many` (mehr als 3 Bedeutungen; nichts geschrieben).

### `sent`: einen Satz stilllegen (optional zu einer weiteren Bedeutung mitnehmen)

```json
"sent-2026-12-01-treat-1": {
  "k": "sent", "t": 1796100000000, "st": "open", "by": "pflege@1", "why": "Nomen-Bedeutung, gehört zu „Vergnügen“.",
  "p": "vocab/treat", "src": "wx", "en": "The team lunch was a real treat after the long launch week.",
  "to": "vocab/treat~2"
}
```

| Feld | Bedeutung |
|---|---|
| `p` | Karte mit dem Satz |
| `src` | `wx` (Claude-Sätze), `xEx` (gespeicherte Beispiele), `sb` (Satzbank), `col` (Wortpartner) |
| `en` | genauer Satztext; bei `col` der `ex`-Text samt Klammern (ohne `ex`: die Wendung `p`). Verglichen ohne Groß/klein, Klammern und Satzzeichen |
| `to` | optional: `<p>~2` bzw. `<p>~3` = die weitere Bedeutung `mns[0]` bzw. `mns[1]` DERSELBEN Karte; dorthin wandert der Satz (`wx` mit seiner Übersetzung, bei `col` als Wortpartner) |

Wirkung: am passenden Eintrag `bad: 1`, `why`, `care: <kennung>` (nie gelöscht; die vorhandene Melde-Mechanik: stillgelegte Sätze und Wortpartner erscheinen in keiner Abfrage und auf keiner Seite mehr). Mit `to` geschieht beides in EINEM Schreibschritt an der Karte (Satz in `mns[i]`, Quelle stillgelegt). Der Ankersatz `ex` wird so nicht stillgelegt, dafür `fix` mit `ex`. Status: `done`, `done`/`same` (schon stillgelegt bzw. schon am Ziel), `skip` mit `missing`, `missing:sent`, `missing:to` (`mns[i]` fehlt), `err` mit `not_sibling` (`to` ist nicht `<p>~2`/`~3`), `to_full` (die Bedeutung hat schon 8 Sätze in `wx`).

Tests: `tests/unit/vocab/careSense.test.ts`.

## 7. Neuer Hauptsatz und Kartenprüfung (Polierrunde 2 Q1, Emrah F1 = A, 12.12.2026)

**Eine Kartenprüfung** (`src/modules/vocab/domain/cardCheck.ts`) gilt überall gleich: in der Runde (Beobachtungen nach `vmod/health`), beim Ergänzen durch `word-know@1` (`sentFault`, `needsKnow`), im Bestandsbericht und für die Routine. Gründe am Satz (`sentenceIssues`): `fragment` (Ausschnitt mit „…“, klein begonnen, ohne Satzzeichen), `multi` (mehr als ein Satz), `too_long` (> 22 Wörter), `head_missing` (Stichwort nicht auffindbar), `mark_partial` (die `[Klammer]` deckt nicht das ganze Stichwort; Artikel und „be“ bei „to be …“ zählen nicht), `british`, `off_work` (erkennbar berufsfremd, außer das Stichwort ist selbst ein Alltagswort). An der Karte zusätzlich: `no_sentence`, `no_usable` (hart) und weich `no_de`, `no_pos`, `sense_no_sentence`, `skipped`. **Hart** = neuer Hauptsatz nötig.

**Regel für neue Hauptsätze** (`mainSentenceIssues` muss leer sein): ein Satz, 8–18 Wörter, US-Schreibung, Stichwort genau in der Bedeutung der Karte, ganze Stelle in genau einer `[Klammer]` (Phrasal Verb ungetrennt; Platzhalter samt Objekt: `[keep the rollout on track]`; „to be …“ ab der gebeugten be-Form: `[are aware of]`), Emrahs Beruf (DMS-Software, Vertrieb, Partner, Verhandlungen, Präsentationen); deutsche Übersetzung. `english-teacher` schreibt, eine zweite unabhängige Lehrer-Lesung prüft.

**Auftrag:** `fix` mit `set.ex {from, to}` und dem neuen Feld `exDe` (Übersetzung, 4–300 Zeichen, nur zusammen mit `set.ex`):

```json
"q1-recognize": { "k": "fix", "t": 1797120000000, "st": "open", "by": "politur2-q1@1", "why": "Neuer Hauptsatz: Satzstück, britische Schreibung.",
  "p": "vocab/recognize", "set": { "ex": { "from": "…market has not yet [recognised]. They buy…", "to": "Our CFO quickly [recognized] the savings potential of the new archive." } },
  "exDe": "Unser Finanzchef erkannte schnell das Sparpotenzial des neuen Archivs." }
```

Wirkung in EINEM Schreibschritt (`fixStep`): `ex` neu; `exDe[Schlüssel des neuen Satzes]` = Übersetzung; der frühere Hauptsatz bleibt als `found` `{en, de?, t, by: "care:<Kennung>"}` (nur der erste, nie überschrieben; nicht, wenn nur die Klammer wechselt) und wie immer im Pflege-Verlauf `care`. Die Wortseite zeigt den neuen Satz als „Beispielsatz“ und darunter klein „Gefunden in · Quelle, Datum“ mit dem alten Satz; abgefragt wird `found` nie. **Erst schreiben, wenn die App-Fassung mit `exDe` live ist** (ältere Fassungen: `err`/`shape`, danach `st` wieder `open`).

## 8. Sammel-Dokument `vmod/health` (Polierrunde 2 Q1 Punkt 5)

`{v: 1, t, items: [{p, r: [Gründe], f: erster Lerntag, d: letzter Lerntag, n: Zahl der Lerntage, ok?: wieder sauber seit}]}`, höchstens 300 Karten (zuerst fallen wieder saubere, dann die am längsten nicht gesehenen). Die Wörter-Runde prüft jede gezeigte Karte einmal (`checkCard`) und schreibt beim Rundenende und beim Verlassen EIN `transform`, nur bei Änderung; `no_de` zählt hier nicht. Futter für den Wochen-Durchgang (Q5). Code: `domain/health.ts`, `data/health.ts`, Schema `vmodHealthWriteSchema`.

## 7. Pausieren (`rest`, Emrah 28.12.2026)

Seltene Wörter machen Pause, ohne dass etwas gelöscht wird. **Erst schreiben, wenn die neue App live ist** (eine ältere Fassung kennt `rest` nicht und markiert den Auftrag als `err`/`shape`; dann nach dem Live-Gang wieder auf `open` setzen).

```json
"rest-2026-12-28-strait": {
  "k": "rest", "t": 1798480000000, "st": "open", "by": "alltag@1", "why": "Selten im Alltag.",
  "p": "vocab/strait", "on": true, "w": "strait"
}
```

| Feld | Bedeutung |
|---|---|
| `p` | die Karte (`vocab/…` oder `chunk/…`) |
| `on` | `true` = pausieren, `false` = wieder üben |
| `w` | optional: erwartetes Stichwort (sonst `skip`/`stale:head`; „to“ am Anfang zählt nicht) |
| `why` | steht auf der Wortseite als Grund |

Geschrieben wird `hidden` (dasselbe Zeichen wie der Knopf „Pausieren“: nie im Plan, nie fällig, kein Rückstand), `rest {on, t, by, why}` (wer es zuletzt war) und der alte Stand im Pflege-Verlauf (`k: 'rest'`, `old: {hidden, rest}`). `lex` und alle alten Lernwerte bleiben unberührt. Schon so → `done`/`same`. Hat Emrah die Karte **nach** `t` selbst zurückgeholt oder pausiert (`rest.by = 'user'`), gewinnt seine Wahl (`skip`/`stale:user`); zusammengeführte Karten bleiben, wie sie sind (`skip`/`merged`). In der App: Reiter Wörter › Filter „Pausiert“, Wortseite „Wieder üben“ / „Pausieren“.
