# Schreibregeln Alltagswortschatz (`src/content/wt/alltag*.json`)

Für wen: ein deutscher Lerner, der B2 versteht, beim Sprechen aber stockt. Jede Karte soll ihm das Wort **aktiv** geben. Er sieht die deutsche Bedeutung („Gesucht: …“), einen englischen Satz mit Lücke und tippt das Wort. Danach kommen die anderen Sätze an die Reihe.

## Form eines Eintrags
```json
{"w": "borrow", "p": "verb", "d": "sich (etwas) leihen, ausleihen", "g": "to take something for a short time and give it back", "s": [{"x": "Can I [borrow] your charger for a minute?", "xd": "Kann ich mir kurz dein Ladekabel leihen?"}, {"x": "She [borrowed] my car last weekend.", "xd": "Sie hat sich letztes Wochenende mein Auto geliehen."}, {"x": "I never [borrow] money from friends.", "xd": "Ich leihe mir nie Geld von Freunden."}], "syn": [], "trap": [{"w": "lend", "de": "lend = verleihen (du gibst). Sich leihen (du bekommst) = borrow."}], "lvl": "A2"}
```
- `w` genau wie in der Auftragsliste. `p` und `lvl` aus der Liste übernehmen.
- `d` **deutsche Bedeutung**, höchstens 60 Zeichen, 1–3 Angaben mit Komma. Nur Bedeutungen, die in **allen drei** Sätzen passen. Erklärungen in Klammern. Darf das englische Wort nicht enthalten. Bei Wörtern mit mehreren Bedeutungen: die nützlichste im Alltag (Spalte `hinweis` geht vor), nur diese.
- `g` **englische Erklärung**, einfache Wörter (A2–B1), höchstens 90 Zeichen, ohne das Stichwort und seine Formen.
- `s` **genau drei Sätze**:
  - 5–12 Wörter, genau ein Satz, endet mit `.`, `?` oder `!`, beginnt groß, gerade Zeichen (`'`), kein Strichpunkt.
  - Genau eine Lücke `[…]`, darin eine Form des Stichworts und **nichts sonst**. Bei Wendungen steht die ganze Wendung in einer Klammer: `[give me a ride]`, `[let you down]`. Bei trennbaren Verben den Satz so wählen, dass nichts dazwischensteht, außer die Wendung hat selbst `someone`/`it`.
  - `someone` → *me/you/him/her/us/them* oder *the …*; `your` → jedes Besitzwort; `yourself` → *myself, himself …*; `be` und Verben dürfen gebeugt sein.
  - Echtes gesprochenes **Amerikanisch**, natürlich, wie unter Freunden, Familie, Kollegen. Satz 1 der häufigste Gebrauch, einer der drei gern aus der Arbeit. Verschiedene Formen, Personen und Satzarten (Frage, Vergangenheit, Verneinung).
  - Der Satz muss das Wort **verlangen**. Nicht „X is really [adj].“ – der Inhalt muss zeigen, warum genau dieses Wort.
  - Keine Namen von Marken, Politik, Gewalt, Sex. Kein Britisch (*flat, queue, lift, favourite, realise*).
- `xd` natürliches Deutsch, **du**-Form, kein „Sie“, keine Wort-für-Wort-Übersetzung, neutral („bei der Arbeit“, nicht „in der Arbeit“).
- `syn` **gleichwertige Antworten**, die in **alle drei** Sätze passen (Form ergibt sich von selbst, Grundform angeben). Wichtig für Fairness: Alles, was ein guter Sprecher bei dieser deutschen Bedeutung genauso richtig einsetzen würde, muss hier stehen, höchstens 6. Passt ein Wort nur in einen Satz, den Satz ändern, bis es entweder überall oder nirgends passt. Steht `a`/`an` vor der Lücke, muss es auch zum `syn` passen. Keine gibt es: `[]`.
- `trap` **Verwechslungen, die Deutsche wirklich machen** (0–2): falscher Freund, ähnliches Wort, falsche Präposition, falscher Bau. `w` = das falsche oder verwechselte Wort, `de` höchstens 130 Zeichen, Muster: „lend = verleihen. Sich leihen = borrow.“ Nur schreiben, wenn es wirklich eine typische Verwechslung gibt, sonst `[]`. Stimmen muss es ohne Ausnahme. Nie dasselbe Wort in `syn` und `trap`.

- `m2` **nur wenn nötig**: Hat das Wort zwei Bedeutungen, die man im Alltag beide braucht (in der Auftragsliste stehen sie im `hinweis` mit Strichpunkt getrennt: „Strom; Macht, Kraft“), kommt die erste in `d` und `s`, die zweite in `m2`: `"m2": [{"p": "noun", "d": "Macht, Kraft", "g": "control over people or things", "s": [{"x": "…", "xd": "…"}, {"x": "…", "xd": "…"}], "syn": []}]`. Genau zwei Sätze, sonst dieselben Regeln. Ohne Strichpunkt im `hinweis` nur dann, wenn die zweite Bedeutung wirklich gleich wichtig ist (höchstens bei jedem zehnten Wort). Sonst das Feld weglassen. `m2` steht hinter `lvl`.
- `also` (beim Zusammenbau, selten): weitere deutsche Wörter für dieselbe Bedeutung (*run out of*: `d` „(etwas) geht einem aus“, `also` „keine mehr haben“). Wird nie gezeigt; damit erkennt die App eine schon vorhandene Karte als dasselbe Wort.

## Fehler der ersten Portion (vermeiden)
1. **Unfair** (häufigster Fehler): Ein gängiges anderes Wort passt genauso gut zu Satz und deutscher Bedeutung, steht aber nicht in `syn`. Prüfe jeden Satz einzeln: „Was würde ein Amerikaner hier noch sagen?“
2. **Bedeutung zu weit:** `d` nennt etwas, das in den Sätzen nicht gemeint ist (*stay up* ≠ „wach bleiben“ = *stay awake*).
3. **Regeln zu hart:** „danach kommt immer ein Nomen“ stimmt oft nicht.
4. **Steifes Deutsch** und Sätze, die nur für die Übung existieren.
5. Zu viele Sätze mit *really/so/pretty* direkt vor der Lücke.

## Prüfen
Beides muss ohne Fehler laufen (im Ordner des Repositorys):
1. `node scripts/wt/check-alltag.mjs --teil <Datei> --liste <Auftragsliste.tsv>` (Form, Länge, Schreibweise, Vollständigkeit)
2. `ALLTAG_TEIL=<Datei> npx vitest run tests/unit/vocab/alltagForms.test.ts` (die App findet die Lücke, nimmt die Lösung und jedes `syn` in der richtigen Form an)
