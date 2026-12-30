# Entscheidungsprotokoll (ausgelagert aus CLAUDE.md A7 am 07.10.2026)

Vollständig und unverändert übernommen. Neue Entscheidungen unter „Einträge“ oben anhängen.

## Einträge
Hier werden Emrahs Antworten auf die Phase-0-Fragen und alle weiteren Produktentscheidungen mit Datum eingetragen.

**08.10.2026 – C1-Check (P40) und Check-Vorrat Formen A–C (P41)**
- **Ablauf:** Der Check-Tag (Plan `u.c1 = 'check'`, eingefroren von P23) läuft über den Tagesablauf: Statt Schritt 2 kommt die Wahl „C1-Check starten“ oder „Heute nicht“ (Schritt `c1check`, nur dieser Lerntag, nur dieses Gerät, `lx:c1check-skip`). Der gespeicherte Check hakt Schritt 2 und 3 ab; Pflicht, Minuten, Blöcke und Serie des Plans bleiben unverändert. Außerhalb des Check-Tags gibt es im Check-Fenster (letzte 7 Tage des Monats, ≥ 21 Tage Abstand, Programm gestartet, freie Form) eine Extra-Karte auf Heute, erst nach geschaffter Pflicht (wie die Kapitelprüfung), weil unter der Tageskarte während der Pflicht nichts stehen darf.
- **Abweichung Vorrat:** 82 eindeutige Aufgaben statt 90, weil die 4 Anker in jeder Form dieselben sind (3 × 26 + 4); jede Form hat 30 Aufgaben. ID-Bereich `2001–2399` (belegt `2001–2082`).
- **Abweichung Formwahl (D3):** Ein Handy-Check verbraucht keine Form. Er nimmt die zuletzt am Laptop benutzte Form, sonst die nächste freie (die kann dann vor dem Laptop-Check bekannt sein). Der Abstand von 21 Tagen zählt jeden Check, auch am Handy.
- **Wertung:** Spanne ±3 Punkte (nicht geeicht), Richtwert C1 ≈ 60 %. „Schwächste Muster“: Grammatik nach Muster, Wortbildung nach Art (`lx.wf-*`), Wortverbindungen zusammen (`lx.colloc`); gespeichert als `m = [[Muster, verlorene Punkte]]`. Fehlersätze nur aus beantworteten, nicht vollen Aufgaben (auch kwt 1 von 2), höchstens 8, Quelle `check`; „Weiß ich nicht“ erzeugt keinen Fehlersatz. Abbrechen speichert nichts. „Üben“ startet die Grammatikrunde des Musters bzw. die Format-Runde der Art.
- **Prognose beim Speichern:** `saveCheck` friert die Prognose (`withFc` aus `domain/c1/forecast.ts`) im selben `patchC1`-Schritt ein, sobald `freezeIndex` auf den neuen Check zeigt (Schalter `way`, Check-Fenster, ≥ 3 Checks, 6 Wochen Programm). Die Protokolle dafür liest `features/c1/check/forecast.ts` vorher; ein Lesefehler speichert den Check ohne `fc` (das Blatt „Weg zu C1“ friert dann beim Öffnen ein).
- **Nicht ausdrücklich gesperrt:** Begleiter und Wörterbuch sind im Check nicht abgeschaltet; die Check-Aufgaben haben aber kein Wort-Antippen, und das Blatt ist modal.

**08.10.2026 – P44/P45 Nachbesserung nach Prüfung (learning-scientist, data-guard), Branch `claude/umbau-r4-weg`**
- **Status kommt aus der Zählung (P1/P2):** `c1Status` in `prompts/assess4.ts`: „ready“ genau dann, wenn alle sieben erreicht sind (C1-Etappe), sonst höchstens „on_track“; „on_track“ wird zu „not_yet“, wenn weniger als halb so viele Kriterien auf Kurs wie offen sind. Passt ein gespeichertes Urteil nicht zur Zählung, zeigt das Blatt den festen Satz statt Claudes Urteil.
- **Nur `c1` verwerfen (P8):** Verletzt die Antwort nach dem einen Neuversuch nur den `c1`-Teil, wird die übrige Einschätzung mit `c1` leer übernommen (optionales `lenient` je Vorlage im KI-Tor, kein weiterer Aufruf, Warnung im Protokoll).
- **K6 ohne Tempo (K-a):** Antworten aus Tempo-Runden tragen im Protokoll zusätzlich `tp: true` (Feld nur hinzugefügt, tolerant gelesen) und zählen nicht für K6. Ältere Einträge sind nicht unterscheidbar; solange solche vor der Grenze im 28-Tage-Fenster liegen, zeigt das Detail „Enthält noch Tempo-Antworten“ und die Belegzeile für Claude nennt ihre Zahl. Grenze: 15.10.2026 (`TP_SINCE`) als Untergrenze, oder die früheste gekennzeichnete Tempo-Antwort, falls später (der Live-Gang kommt dann nicht zu früh).
- **Restpunkte nach Freigabe:** „noch offen“ hat einen dritten Grund (mehr als die Hälfte, aber noch keine zweite Messung für einen Trend); der Beispielsatz für „ready“ spricht von der C1-Etappe der App statt von „C1-Niveau“, und ein kopierter Platzhalter `<…>` im Urteil wird abgelehnt; fehlt die Datenbank oder scheitert das Live-Abo, zeigt das Blatt einen Hinweis statt endlos das Lade-Skelett.
- **K-b nicht umgesetzt:** Saubere Sätze („kein Fehler“) werden nie getippt; würde K6 nur getippte zählen, könnte die Quote für saubere Sätze nie erreicht werden. Saubere Sätze zählen weiter in jeder Eingabeform.
- **K-g Abweichung:** K2 zählt Rückfälle über alle bekannten Deutsch-Fallen, nicht nur die 15 häufigsten (die App kennt noch keine verlässliche Rangfolge); nur dokumentiert.
- **Einfrieren erst nach dem Laden (K-d):** Die Prognose friert erst ein, wenn Protokolle und Live-Daten (`app/c1`, `app/profile`, vocab, chunk, grammar) geladen sind (`freezePlan`). `withFc` unverändert.
- **K1-Untergrenze (K-f):** Die Prognose rechnet für K1 mindestens 1 Tag je offenes Muster und 14 Tage je offenes Kapitel; der Satz nennt, welche Kriterien eingerechnet sind und welche nicht (`fc.inc`/`fc.out`, ältere Einträge ohne Listen: allgemeiner Satz). Pause-Satz neutral mit dem Kriterium (`fc: {pause}`), ohne Lernpause zu unterstellen.
- **Doppelschutz `prod`:** Ein identischer Eintrag (Tag, Quelle, Wörter, Fehler) wird nicht zweimal gebucht; Wochensummen (`wk`) sind ausgenommen.

**08.10.2026 – R4 „Messen“: Kriterien K1–K7, Prognose, „Weg zu C1“ und assess@4 (P44/P45), Branch `claude/umbau-r4-weg`**
- **Schalter `way`** (`src/app/flags.ts`, jetzt an): Kopfzeile „Weg zu C1“ im Fortschritt (Slot `progress.head`) und die Einschätzung **assess@4** (assess@3 unverändert plus Feld `c1`). `lx:flags` `{"way":false}` schaltet beides je Gerät ab, dann läuft wieder assess@3.
- **Urteil in Worten:** Claude liefert `status`, 1–2 Sätze und ≤ 3 fehlende Kriterien; Punkt- und Prozentzahlen im Urteil werden vom Schema abgelehnt (dann der eine Neuversuch nach A6.3). „Bereit“ setzt nur der Code (alle sieben erreicht); sagt Claude es vorher, wird daraus „auf Kurs“. Fehlt `c1` oder ist die KI aus, steht der feste Satz „a von 7 Kriterien erreicht · Zählung der App“.
- **K1 „zu wenig Daten“**, solange nichts geübt ist (kein Muster sicher, keine Kapitelprüfung, keine getippte C1-Aufgabe), statt „0 von N“; so zeigt das Blatt ohne Übungsdaten den Leerzustand.
- **Prognose einfrieren:** passiert beim Öffnen des Blatts im Check-Fenster (nicht im Check selbst, den baut P40 parallel). Sobald P40 steht, kann der Check `withFc` direkt beim Speichern aufrufen.
- **„Üben“ je Kriterium:** K1 Lernen, K2 Deutsch-Fallen, K3 Wortschatztest, K4 Wörter, K5 und K6 Anwenden (der C1-Check von P40 hat noch keine eigene Route), K7 ohne Knopf bis P46/P47/P51.
- **K6** zählt alle getippten `err`-Antworten der letzten 28 Tage. *(Nachbesserung unten: Tempo-Antworten tragen seit 15.10.2026 `tp` und zählen nicht mehr.)*
- **Seed:** wie bei P42 bewusst **kein** `app/c1`; die Tests spielen das Dokument per `fake.patch` ein. Ohne `app/c1` zeigt das Blatt Kriterien aus Grammatik und Wörtern, mit leerem Bestand den Leerzustand.

**08.10.2026 – R3 „Dein Weg“ eingeschaltet; Kapitelprüfung und Meilenstein-Katalog (P42), Prüfungsvorrat Kapitel 1–3 (P43)**
- Der Schalter `program` steht jetzt standardmäßig an (`src/app/flags.ts`); `lx:flags` mit `{"program":false}` schaltet ihn je Gerät ab. Heute, Plan, Serie und Pflicht-Minuten sind unverändert (keine neuen Pflichtschritte).
- **Kapitelprüfung** (`domain/c1/gate`, `features/c1/gate`): ein Extra auf Heute (erst nach geschaffter Pflicht) und ein Abschnitt im Kapitelblatt, nie Pflicht. Auslöser (reine Funktion): alle Themen des Kapitels eingeführt, letzte Einführung ≥ 14 Tage her, jedes Thema p ≥ 0,6. Bestanden: Grammatik ≥ 85 % (Kapitel 1–2) bzw. ≥ 80 % (3–7) und Wörter ≥ 80 %. Versuche: höchstens **5** je Kapitel gespeichert (`app/c1.gates`, Abnahme von P42), die ersten drei mit Pause ≥ 7 Tage, danach 28 Tage (so bleibt kein Kapitel ohne Weg; der Plan nennt in §4.4 „höchstens 3“, in der Abnahme „≤ 5“). Abbrechen speichert nichts. Bestehen ändert weder Serie noch Pflicht und schreibt nur `app/c1` und `app/profile.ms`.
- **Nicht bestanden:** Der Plan verspricht „Themen kommen die nächsten 10 Tage öfter“. Das ist ohne den Schalter `slotPlan` (aus) nicht umsetzbar und wird deshalb **nicht versprochen**: Die Rückmeldung nennt die Themen mit Fehlern und den neuen Termin, mehr nicht.
- **Kapitelwörter:** `pack.json` trägt noch kein `ch`-Feld. Die Auswahlregel: Emrahs eigene, schon geübte Karten (Wörter und Wendungen) mit Beispielsatz, bevorzugt die seit Beginn des Kapitels dazugekommenen; gefragt wird das Wort frei getippt im Satz mit der deutschen Bedeutung. Gibt es weniger als vier passende Karten, entfällt der Wörterteil und die Grammatik entscheidet allein (`w: [0, 0]`).
- **Meilenstein-Katalog** (`domain/plan/dayStats.ts`): Wort-Marken 100 · 250 · 500 · 750 · 1.000 · 1.500 über `festUnits` (Wörter und Wendungen), `ch1`–`ch7`, `place`, `c1check1`, `c1ready`, dazu die drei alten Sätze. Budget: höchstens eine Karte je Sitzung und zwei je ISO-Woche; was am Budget scheitert, wartet; gleichzeitig Erreichtes wird still gemerkt (`app/profile.ms[id] = 'Tag~'`). Einmal über alle Geräte: Lesen, Prüfen und Schreiben in einem Schritt (`claimMilestone`), nur das anlegende Gerät zeigt die Karte. Die Umstellung auf `festUnits` merkt schon erreichte Wort-Marken still (`ms.fu`). Der Aufstieg (R6) hängt an den Karten-Meilensteinen (Kapitel, C1 bereit, Marken ab 250). „Ältere als 7 Tage werden ein Satz im Wochenrückblick“ ist offen, bis der Wochenrückblick (P50) gebaut ist.
- **Seed:** `seed/sample-data.json` bekommt bewusst **kein** `app/c1` (die Tests prüfen den Pfad „Dokument fehlt“, so wie bei Emrah); das Dokument ist im Register (`APP_DOC_PATHS`, `docs/datenmodell.md`) und im Schema.
- **Inhalte:** `src/content/c1x/src/gate/k1.json` (128 Aufgaben: 8 je Thema für 16 Themen, 48 `ocl`, 48 `kwt`, 32 `err`; Kennungen 0701–0828 quer über die Arten, damit jedes Paar eines Versuchs zwei Arten mischt), gebaut aus `scripts/c1x/gate1/*.mjs` mit `scripts/c1x/build-gate1.mjs`. Eigenes Bündel `c1x-gate`, nie in einer Übungsrunde. `program.json` trägt je Kapitel `use` (Situation und Beispielsätze für den Job).

**07.10.2026 – Mehr-Datei-Artefakt erlaubt (Emrahs Entscheidung; lockert „eine einzige HTML-Datei“ aus A1/Kap. 3.1)**
- Am iPhone belegt (privater Test-Artefakt): ES-Module-Skript, WebGL, Web Worker (Blob) und das Laden einer eigenen Zusatzdatei (3 MB) funktionieren; **externe Anfragen bleiben blockiert** (Kap. 3.1 sonst unverändert: kein Server, keine Schlüssel, `claude.use` nur in `src/platform`).
- Zwei Bauweisen: `npm run build`/`build:single` = genau eine `dist/index.html` (Standard und Rückweg); `npm run build:multi` = `dist/index.html` + **flache** Zusatzdateien (kein Unterordner), je Datei < 16 MB, gesamt ≤ 64 MB (Hinweis ab 12 MiB). Veröffentlichen mit `files` laut `docs/umbau/mehr-datei.md` (`npm run publish:manifest`). `check:platform` prüft beide Modi. Umgestellt wird der Standard erst nach Emrahs Entscheidung.

**06.10.2026 – Lernplattform 2.0: Vertrags-Commit (Plan `docs/umbau/lernplattform-2.md`)**
- **Eingabeprofil statt Handy-Modus (nie planwirksam):** Die neue Datei `src/platform/input.ts` (kommt mit P1) wählt nur die **Form** einer Aufgabe (Touch oder Tastatur), nie die Pflicht. Der alte Handy-Modus änderte die Pflicht; sein Verbot (`src/platform/device.ts`, `phoneMode`, `PhoneModeSection`, `setPhoneModeLocal`) bleibt. Abgesichert durch einen Fall in `tests/unit/removalAudit.test.ts`: `src/domain/**` und `src/features/today/store.ts` importieren nichts aus `src/platform/input`.
- **Regelversion `u.rv`, Planversion bleibt 1:** Tagesplan v2 läuft über das rein ergänzende Feld `u.rv` (`rv !== 2` = alte Regel). `u.v` und `p.v` bleiben 1, damit jeder Leser (auch die Live-Version) jeden neuen Plan liest und der Rückweg sicher ist. Schalter `PLAN_RV` stellt nur die Koordination am Ende von Welle 2 um.

**04.10.2026 – „Go Anwenden“: vierter Reiter neben Wörtern und Grammatik (Emrahs Wunsch)**
- Emrah: „lieber neben Wortschatz und Grammatik einen Kombinationsübungsbereich … Diktat und Hörübung und sowas“. Reiter: Heute · Wörter · Grammatik · **Anwenden** · Fortschritt. Freiwillig, nie Pflicht, keine eigene Fortschrittsnote.
- Diktat, Hörschleife, Hör-Modus, Lücke, Satzbau und Rollenspiel/Einwand-Training liegen dort. Der Standardwert „Diktat/Sprint/Hören entfallen“ gilt nicht mehr (Sprint entfällt weiter). Zweite Stufe (Hörübung mit Frage, Kombi-Aufgaben) wird mit Lernwissenschaft und Englischlehrer geplant; Stand in `docs/umbau/stand.md`.

**04.10.2026, nachmittags – Gesamtkonzept für den Umbau, Umsetzung in einem eigenen Fenster (Emrahs Auftrag)**
- Emrah: „du hast wieder nur halbe Sachen gemacht … der Fortschritt für Lesen, Sprechen etc. ist weiterhin drin … mache ein Gesamtkonzept, wie die komplette App überdacht werden kann in allen Facetten … Umsetzungen finden in anderen Chatfenstern statt.“ Ehrlich festgehalten: Bisher waren nur die **Einstiege** ausgeblendet, der Fortschritt zeigte weiter alle 6 Fertigkeiten (mein Satz „taucht nirgends mehr auf“ war falsch).
- **Ergebnis:** `docs/umbau/gesamtkonzept.md` (Teil A in einfachen Worten, Teil B für die Umsetzung) mit acht Berichten (`00` bis `08`, Verzeichnis dort Kap. 12), Auftrag an das Programmier-Fenster `docs/umbau/uebergabe.md`, Merkzettel `docs/umbau/stand.md`. Visuelle Fassung: Design-Fläche „Lingo-Engine X Gesamtkonzept“ (`https://claude.ai/artifact/HDdxuD2T2LRJSbHmnDsd1c`, 20 klickbare Handy-Bildschirme, nur Entwurf, Beispielwerte).
- **Kern der Entscheidungen:** Leitsatz „eine Schlange, ein Knopf, ein sichtbares Ende“; Reiter Heute · **Wörter** · Grammatik · Fortschritt; Tag in 4 Schritten (Wörter wiederholen 8 · Grammatik 7 · Satzbau 5 · Fehler korrigieren 3 Min.); Zustände Neu · Lernt · Sicher · **Fest**; Atlas mit 8.000 Einträgen und C1-Marke bei ≈ 4.500 (8.000 ist **keine** offizielle C1-Grenze); Grammatik-Pfad mit 39 Themen B2 → C1 mit Mini-Lektion; Fortschritt nur Wörter · Grammatik · Rückblick; einheitlicher Übungsrahmen (Regeln R1–R12); **eine** Quelle je Zahl (`domain/metrics`); abgeklemmte Bereiche werden gelöscht, **Daten bleiben vollständig**.
- **Standardwerte E1–E7** (gelten, bis Emrah „anders“ sagt): C1-Marke 4.500 + Atlas 8.000 · 2–5 neue Wörter am Tag (meist 3) · Kurs entfällt als eigener Bereich · Sprechen bleibt als freiwilliges Extra mit **Rollenspiel und Einwand-Training** (alles andere zum Sprechen und Schreiben entfällt) · Inhalte der Fertigbau-Linie nur als Inhalt ernten (kein Code) · Preply-Lehrer sieht einmalig 200 Karten durch (optional) · Reiter „Wortschatz“ heißt „Wörter“.
- **Geltungsbereich:** Kap. 2 Nr. 5 (kombinierte Aufgaben), Kap. 6 (Funktionsumfang) und Kap. 14 („alle Module“) des Auftrags gelten ab jetzt nur für Wörter und Grammatik (W0 passt A1/A4 an).
- **Vorgehen:** Wellen W0–W6 in einem eigenen Programmier-Fenster auf dem Branch `claude/umbau-fokus` (Basis `claude/affectionate-cerf-pe6ej2`); erster sichtbarer Test-Link nach W2 („Aufgeräumt“). **Live (`JLL8…`) nur nach Emrahs ausdrücklichem „Ja live nehmen“.** Dieses Planungs-Fenster bleibt reiner Chat.
- Hinweise: `main` steht 289 Commits hinter diesem Branch und wird für den Umbau nicht benutzt; die einzige Routine („Input des Tages (schlank)“, von der Fertigbau-Linie umgebaut und pausiert) wird nicht angefasst.

**04.10.2026 – Fokus nur noch Vokabeln und Grammatik (Emrahs Vorgabe)**
- Emrah: „insgesamt nicht zufrieden … an vielen Stellen nicht logisch. Fokus komplett auf Vokabeln und Grammatik, weg von Artikeln und Videos … Und mach die Bugs weg!!“
- Entscheidung nach Rückfrage: Tageseinheit nur noch Wortschatz · Grammatik · Anwenden (Satzbau, Korrektur eigener falscher Sätze). Reiter: Heute · Wortschatz · Grammatik · Fortschritt. Lesen, Hören/Videos, Entdecken und Schreiben werden ausgeblendet. **Sprechen bleibt als freiwilliges Extra** (kleiner Einstieg auf Heute, nicht in der Pflicht). Übersetzer und „Claude fragen“ bleiben. Alle Daten bleiben unangetastet in der Datenbank (nur ausgeblendet).
- Umsetzung: Block 2 = Grammatikrunde (`grammar`, `selectRound` duty, n 6/4/3), Block 3 = Satzbau (`task.order`), Block 5 = fällige alte Reparatur-Sätze (Sätze von heute erst morgen, Lernwissenschaft B2). `speak`/`library` sind Seiten. Geprüft: 1751 Unit, 563 von 569 E2E (5 Last-Ausreißer einzeln grün, 1 altes fixme), Plattform-Prüfung Freigabe, Lernwissenschaft (Befunde B1/B2/S1–S4 eingearbeitet).
- **Test-Link** `AXHkh6…` Version `1791120645-8c83` (Artefakt-Version 31). Dort lag vorher die Version `1791080640-caba` einer **anderen Sitzung** („Fertigbau“, Branch `claude/zen-albattani-51wnxf`, Reiter Heute · Input · Wortschatz · Fahrplan). Emrah hat entschieden: „Meine Version drauf“; der Fertigbau bleibt im Verlauf wiederherstellbar.
- Fehler aus Emrahs Protokoll: Bei den Buchstaben-/Wort-Bausteinen rutschte „Prüfen“ beim Antippen unter den Finger (Prüfung nach 1–2 Bausteinen: „whether“ → „we“, „somewhat“ → „h“, „are handled“ → „handled“) – behoben (Platzhalter im Vorrat, feste Höhe, feste Lückenbreite).

**03.10.2026, früh – Wortschatz-Paket 2+3 auf dem Test-Link (Emrahs Auftrag: „perfekter Vokabellern-Bereich für die 8000 C1-Wörter“, Vorrang vor allem anderen)**
- **Test-Link** `AXHkh6…` Version `1790983920-8a14` (Artefakt-Version 24), Code `b9b9865`. Geprüft: Typprüfung, Lint, 1734 Unit, 560 von 561 E2E (1 Last-Ausreißer in `grammar.spec` lief einzeln grün), Plattform-Prüfung Freigabe, data-guard (OK, zwei Warnungen behoben), learning-scientist (Befunde eingearbeitet). ux-reviewer für Hub/Paket-Stapel/Wortpartner läuft nach dem Test-Link.
- **Grundlage** `docs/wortschatz-plan.md` (Englischlehrer + Lernwissenschaft): 8000 Wortfamilien sind passives Verstehen, aktiv üben ~1500–2000 Einheiten; 4–5 neue Einheiten/Tag sind dauerhaft tragbar (12–15 Min. Wortschatz), 8–10 nicht.
- **Neu:** C1-Paket 250 Einträge (150 neue, vom Lehrer gegengelesen, Korrekturen eingebaut), täglich ≤ 2 als neue Karten, nur anlegen; Wortpartner von Claude beim ersten Aufdecken (`col` mit `ai:1`, „kann Fehler enthalten“, Einspruch); schwache Wörter in Block 3; Kapazitätsregel `capacityNew` (nur ohne Rückstand, 2–5 neue Wörter je nach Wiederhollast der nächsten 7 Tage, 140 s je neues Wort); Fortschritt „Aktiv fest“ (Stufe ≥ 4 und S ≥ 21 d), „Übt“, „Erwartet gekonnt“ (Summe der Abrufwahrscheinlichkeiten); „Leicht“ springt höchstens eine Stufe, ab Stufe 4 Abstieg höchstens eine Stufe; Gewichtung der Note (`weight.ts`: Auswahl 0,55, Stütze 0,8, frei 1, eigener Satz 1,1, Aufholmodus-Aufdecken 0,6; Intervall und Vorschau konsistent); Aufholmodus ab 40 überfälligen Karten (reife fällige Karten aufdecken, jede vierte tippen, nie zweimal hintereinander aufdecken, Erklärzeile im Wortschatz); billigere Wartung (Stufe 5 mit S ≥ 21 d nur jede 3. Wiederholung voll, eigener Satz ≤ 2 je Runde); zweiter getippter Termin im Modus Automatisch frei statt mit Stütze; Dauerfehler höchstens 3 je Runde; Wiedervorlage nach „Gut“ im Lernschritt erst nach 8 Karten; Wochenthema bei ≥ 15 fälligen höchstens ⅓ der Plätze.
- **Bewusst noch nicht gebaut (ehrlich gemeldet):** Kostenmodell aus gemessenen Zeiten und Aufräumen des toten `planRound`-Pfads; Wortfamilien-Zeile/Index (`pack-index`) und Ausbau auf ~600 Einträge; täglicher Claude-Job mit Lemmaliste (Routine liegt außerhalb des Repos, Änderung nur mit Emrahs „Ja, Auftrag ändern“); Stichprobe alle 4 Wochen; „ganze Wendung beim Antippen“; Zählung nur reifer getippter Treffer (Lernwissenschaft Befund 4); `NEW_SEC` 75; Dauerfehler aus Rückstandszählung herausrechnen.
- **Folge im Test:** Durch den Zulauf liegen nach dem ersten Öffnen 2 Paket-Karten mehr in der Datenbank (E2E-Zahlen 212 → 214).

**02.10.2026, nachts – Wortschatz-Logik überarbeitet (Test-Link; Emrahs Frage „Wie intelligent ist der Anki-Modus wirklich?“)**
- **Anlass:** Emrahs Screenshot des Wortschatz-Reiters (60 fällige Karten, Korb 53 „reicht für 6 Tage“) und die Fragen: Wie gut ist der Anki-Modus, woher kommen die Wörter (auch neue?), baut das einen C1-Wortschatz auf, sind genug Modi da, wie wird die Wiederholung mit verschiedenen Methoden gefördert? „Überarbeite wenn Bedarf da ist die Logik noch mal.“
- **Prüfung:** Englischlehrer (Wortschatz-Aufbau, C1-Plan, Abfragearten) und Lernwissenschaft (Wiederholungs-Logik) lasen den Code; dazu eine Langzeit-Simulation (`tests/unit/backlogSim.test.ts`, 120 Tage mit dem echten Tagesplan, FSRS, Startstand wie Emrahs Handy).
- **Befund (Zahlen aus der Simulation, kein Messwert vom Handy):** Das feste 8-Minuten-Budget trug nur etwa 13 fällige Karten und höchstens 3 neue am Tag. Der Berg fälliger Karten wuchs von 60 auf 256 bis 368 (nach einem Jahr 900 bis über 1.000), die Trefferquote reifer Karten fiel von 0,89 auf 0,79 bis 0,83. Die Einstellung „10 neue Wörter“ wirkte genauso wie „5“. Die Wortschatz-Seite zeigte zwei sich widersprechende Zeitangaben und „Korb reicht für 6 Tage“ (real etwa 18).
- **Geändert (alles auf dem Test-Link `AXHkh6…`):**
  - **Rückstand-Steuerung:** je überfälliger Karte +8 s Wiederholzeit (höchstens +50 %, am vollen Tag bis 12 statt 8 Minuten); ab 15 überfälligen Karten nur noch 2 neue Wörter (Untergrenze, Kap. 15); Anteil neuer Wörter nie steigend mit dem Rückstand. Block 1 nennt den Grund („Rückstand, der Rest morgen“), die Minuten folgen dem Plan.
  - **Ehrliche Anzeige:** eine Kostenquelle für Plan und Anzeige (`domain/srs/cost.ts`); Wortschatz zeigt „n Karten sind schon länger fällig“, bei Bremse den Grund, was der Knopf „Wiederholen“ gerade startet; „Eingangskorb … reicht für n Tage“ mit der Zahl neuer Wörter, die wirklich kommt; nach der Runde „Noch n Karten sind fällig · Noch eine Runde“; Hinweis unter „Neue Wörter pro Tag“ (höchstens, bei Rückstand weniger, mindestens 2).
  - **Kontext-Wechsel:** ab Stufe 3 wechseln sich bei den Lückenübungen der Ursprungssatz und die gespeicherten Claude-Sätze je Wiederholung ab (reine Ansicht, nichts wird geschrieben; Aufdecken, Prüfabfrage und Kontrolle bleiben im Ursprungssatz).
  - **Stufe und Note:** Bausteine höchstens „Gut“; höchstens ein Stufenaufstieg je Karte und Lerntag (Wiederholungen am selben Tag heben nicht).
  - **Zufuhr:** Wörter des Tagesauftrags stehen im Eingangskorb nach Emrahs eigenen Funden (vorher davor); die „nicht vorschlagen“-Liste für Claude nimmt die zuletzt hinzugefügten 600 Wörter und Wendungen samt Startwortschatz (vorher: die alphabetisch letzten 200 Dokument-Wörter); Vorschläge, die schon da sind, werden nicht gezeigt.
- **Geprüft:** Typprüfung, Lint, 1656 Unit-Tests, 553 von 557 E2E (2 Last-Ausreißer in `grammar.spec` liefen einzeln grün, 1 Erwartung der Minutenanzeige am Sonntag in `speak.spec` an die neue Regel angepasst und grün), Plattform-Prüfung Freigabe. Neue Tests: Langzeit-Simulation als Unit-Test, Rückstand, Kontext-Wechsel, Tagesbremse, bekannte Wörter, E2E „Rückstand“. Test-Link `AXHkh6…` Version `1790976063-5d30` (Artefakt-Version 23).
- **Emrahs Go (02.10. nachts, nach Fragen an die Fachleute: „Setzt du das bitte um?“):** alles aus den beiden Gutachten wird umgesetzt, in Paket 2 (Englischlehrer: schwache Wörter in Block 3, Wortpartner und Zusatzsätze für jede Karte, C1-Paket, Wendung beim Antippen) und Paket 3 (Lernwissenschaft: Zeiten messen, „Leicht“ nur bei freiem Tippen, Aufholmodus, Gewichtung, billigere Wartung, Dauerfehler-Automatik). Jedes Paket zuerst auf den Test-Link, live nur mit „Ja live nehmen“.
- **Vorher offen (jetzt in Paket 2/3):** kein geplanter C1-Wortvorrat (`level` wird nirgends benutzt); beim Wort-Antippen wird nur das Einzelwort gespeichert; neue Karten haben keine Kollokationen; schwache Wörter kommen in Lesen/Hören/Rollenspiel nicht vor; Kostenmodell aus gemessenen Zeiten, Aufholmodus, Gewichtung der Note nach Übungsart (Lernwissenschaft „später“).

**02.10.2026, nachts – Satzbau mit neuen Sätzen von Claude, live (Emrahs „Ja“ auf „nicht immer dieselben Sätze“, dann „Ja live nehmen“)**
- **Live:** `dist/index.html` (Commit „dist: Satzbau mit neuen, geprüften Sätzen von Claude“) auf `JLL8…`, Version `1790969044-1fb7` (Artefakt-Version 65). **Rückweg:** Version `1790965299-5b89`. platform-guard Freigabe, Live-Version vorher erneut gelesen (unverändert).
- Anlass: Emrah („Ist das so intelligent, immer mit den gleichen Sätzen zu arbeiten?“). Neben den 57 festen Sätzen kommen **neue, von Claude erzeugte Sätze** (Vorlage `order-gen@1`, `src/prompts/orderGen.ts`).
- **Prüfung vor der Anzeige** (`acceptGenerated`, `src/domain/drills/orderPool.ts`): Bausteine gehen genau auf, jede zweite Reihenfolge belegt, Sprache/US-Schreibweise/Tonklammer, keine Dubletten, **keine frei beweglichen Zusätze als eigener Baustein**, Fehlfassung nie eine mögliche Umstellung. Nur formal; inhaltlich kann ein Satz Fehler haben, deshalb Kennzeichnung „Neuer Satz von Claude. Nur formal geprüft, kann Fehler enthalten.“ (auch in der Rückmeldung). Fehler bei Claude-Sätzen machen ein Thema nicht zum Fehlerthema.
- **Vorrat im Hintergrund** (`src/features/drills/orderGen.ts`, nur `localStorage`, keine Datenbank): eine Anfrage je Handlung (Runde starten/beenden), danach 20 Minuten Ruhe auch nach Fehler, kein Timer, kein Neuversuch (A6.2/A6.3), Hintergrund-Priorität. Runde: höchstens die Hälfte aus dem Vorrat, gesehene Sätze (Ringpuffer 40) gemieden, Themen mit zuletzt falschen Sätzen bevorzugt (mit anderen Sätzen). Ohne Vorrat oder bei Fehler gilt der feste Pool wie bisher.
- Prüfer: Englischlehrer (Prompt und Prüfregeln), Lernwissenschaftler (Kennzeichnung, Note, Kontingent); Korrekturen eingebaut. Test-Link `AXHkh6…` Version `1790968541-f995` (Artefakt-Version 22). Geprüft: 1621 Unit, 551 von 553 E2E, die 2 Ausreißer (Last) liefen einzeln grün.
- **Verschoben:** Stichprobe des Englischlehrers über 20 echte Claude-Sätze (Ausschussquote), Meldefunktion „Satz fehlerhaft“, Vorrat mit Verfallsdatum, Wiederholung des genau falschen Satzes (Reparatur-Sätze), Abbruch bei Bildschirmwechsel.

**02.10.2026, spätabends – Satzbau neu gebaut, live (Emrahs „Ja in Abstimmung mit Englischlehrer und Lernwissenschaftler“, dann „Ja live nehmen“)**
- **Live:** `dist/index.html` (Commit „dist: Satzbau mit Zeichen-Markierung …“) auf `JLL8…`, Version `1790965299-5b89` (Artefakt-Version 64). **Rückweg:** Version `1790952158-defe`. Live-Version vorher erneut gelesen (unverändert).
- Anlass: Emrahs Screenshot „erneut eine naja Aufgabenstellung“ (keine klare Aufgabe, keine Hilfe, irrelevante Regel). **Ersetzt** die Satzbau-Zeilen im Hilfen-Paket (Tipp mit Wortzahl/Regel, Knopf „Deutsch“, Ablenker, Claude-Satz je Runde).
- Neu: fester Pool `src/content/c1/order.json` (57 C1-Sätze, 7 Themen, von Hand geschrieben und vom Englischlehrer gegengelesen, **kein Claude-Aufruf**). Die **deutsche Bedeutung steht vorab** („Du willst sagen:“, bleibt auch in der englischen Oberfläche deutsch, `lang="de"`), alle Bausteine gehören dazu (keine Ablenker), feste Wendungen sind ein Baustein, zweite gültige Reihenfolgen (`alt`) zählen als richtig und erscheinen unter „Auch richtig“. Danach „Warum so?“ je Satz plus „Typischer Fehler“; **kein automatisches Weiter**.
- Tipp-Leiter: 1 = guter Anfang (Hilfe 1), 2 = die ersten zwei Bausteine nach vorn (Hilfe 2). Markierung mit Zeichen ✓ / ↔ / ✕ plus Screenreader-Text, gesperrte Bausteine lassen Wischen zu, Bausteine ≥ 44 px, Satzende in Klartext. Jede Runde mischt anders (Startzeit im Seed).
- Prüfer: Englischlehrer (Pool, 2 Runden inkl. Korrekturen), Lernwissenschaftler (4 Pflichtfragen), ux-reviewer (Handy + Desktop, drei Modi), platform-guard (Freigabe). Test-Link `AXHkh6…` Version `1790964697-5c36` (Artefakt-Version 21). Geprüft: 1598 Unit, 549 von 551 E2E, die 2 Ausreißer (Last) liefen einzeln grün.
- **Bewusst verschoben:** falsch gelöste Sätze später wiederholen (Reparatur-Sätze), Warum-Zeilen bei ~20 Sätzen noch näher an die Aufgabe, 10–15 Alltagssätze, „Prüfen/Weiter“ als feste Leiste unten am Handy, „fast richtig“ nicht als richtig zählen, Tipp-Nutzung im Protokoll, Fehler-Radar für Satzbau.

**02.10.2026, abends – Hilfen-Paket live (Emrahs Freigabe „Live nehmen“)**
- `dist/index.html` (Commit „dist: Endstand nach voller Prüfung (Hilfen-Paket)“) liegt auf `JLL8…`, Version `1790952158-defe` (Artefakt-Version 63). Rückweg: Version `1790937770-1325`. Test-Link `AXHkh6…` Version `1790951496-dc3a`.
- Anlass: Emrahs App-Kommentare („keine Erläuterung, keine Übersetzung, kein Mehr-Infos-Knopf, Tipp nicht konsistent“, „Bausteine nur mit Maus“, „Satzbau ohne Aufgabenstellung“, „Nochmal, aber besser unklar“, „erste Option immer richtig“).
- **Tipp** in jeder Übungsart außer Tempo: Stufe 1 Wortart + Bedeutung bzw. englische Erklärung (nie die Lösung), Stufe 2 erster Buchstabe bzw. eine falsche Option weniger; zählt als Hilfe (`hintLevel`), im Wochen-Check aus (`noHelp`). **Nach der Antwort** immer die deutsche Bedeutung (außer wo die Frage sie noch zeigt, H3), dazu „Mehr Infos“ (`MoreInfo`) und je Beispielsatz „Deutsch“ (`ExampleTranslation`, einmal Claude, gespeichert als **neues, nur ergänzendes Kartenfeld `exDe`**, höchstens 8 je Karte).
- **Satzbau:** klare Aufgabe, Tipp (Wortzahl/Anfang/Regel, dann erster Baustein), „Deutsch“; **Tastatur-Bausteine** am Rechner (`TilesKeyboard`, nur feiner Zeiger) in Satzbau und Vokabel-Bausteinen.
- **Fehler behoben:** Input-Block (Block 2) mischte die Antwortoptionen nicht (richtige Antwort immer vorn) → `sourceFromRef` mischt fest. „Nochmal, aber besser“: Text von vorhin im Feld, klare Aufgabe. Reparatur-Sätze ab 9 Wörtern vorbefüllt.
- Geprüft: 1585 Unit, 545 E2E (3 Last-Ausreißer liefen einzeln grün), Plattform-Prüfung Freigabe. Live-Version vor dem Veröffentlichen erneut gelesen (unverändert).

**02.10.2026 – „Stunde auswerten“ (Preply-Audio/Transkript) verworfen (Emrahs Entscheidung)**
- Idee: Preply-Stunden als Transkript einlesen und Schwächen auswerten. Preply liefert nur Audio; in der App geht keine Audio-Umwandlung (kein Audio in `sample`, kein eigenes Modell unter 16 MB, keine externen Dienste, Kap. 3.1). Der Weg über ein Transkript von außen (z. B. am MacBook) war Emrah zu umständlich.
- Entscheidung: nicht bauen. Bestehen bleibt „Lehrer-Feedback einfügen“ (kurze Korrekturen und Wörter als Text). Nur auf Emrahs Wunsch neu aufgreifen.

**02.10.2026 – Handy-Tagesplan und Reparatur-Sätze live (Emrahs Freigabe „Ja live nehmen“)**
- `dist/index.html` (Commit „dist: Reparatur-Sätze nur an der falschen Stelle korrigieren“) liegt auf `JLL8…`, Version `1790937770-1325` (Artefakt-Version 62). Rückweg: Version `1790880701-ce75`. Test-Link `AXHkh6…` Version `1790935452-334d`.
- Anlass: Emrah merkte, dass Fokus und „Nochmal, aber besser“ am Handy ohne Aufgabe des Tages sinnlos sind, und wollte ein überdachtes C1-Tageskonzept je Gerät (Englischlehrer-Beratung, Emrahs „Ja, so bauen“).
- **Handy-Plan** (löst das reine Ausblenden vom 01.10. ab): Block 3 wird am Handy durch eine kurze Übung ersetzt (Mo–Mi `focus.colloc`, Do–Sa `task.objection` mit 3 Antworten, max. 6 Min.), derselbe Pflichtpunkt `ch:u-task`, gespeicherter Plan unberührt (`domain/plan/phone`, `unitPlanOf`). Am Laptop volle Aufgabe.
- **Block 5** ohne Aufgabe von heute: die ältesten fälligen Reparatur-Sätze (≤ 3), Box wird per `recordRepair` weitergezählt. Fokus-/Nochmal-Texte sprechen nicht mehr von „der Aufgabe“.
- **Wochenbilanz** „Aufgabe des Tages am Laptop diese Woche: x von 2“: neues, rein ergänzendes Profilfeld `app/profile.lap[tag] = 1` (nur Laptop-Erledigungen; nichts gelöscht oder umgeschrieben), dazu am Laptop das freiwillige Extra „Sag es“.
- **Reparatur-Sätze** (Emrahs App-Kommentar „halber Roman“): ab 9 Wörtern steht der alte Satz im Feld, nur die falsche Stelle wird geändert.
- Geprüft: 1574 Unit, 542 E2E (volle Suite vor der Reparatur-Änderung), danach 82 betroffene E2E grün. Live-Version vor dem Veröffentlichen erneut gelesen (unverändert).

**01.10.2026 – Handy-Modus, Reiter „Fortschritt“, Stimmenliste live (Emrahs Freigabe „Ja live nehmen“)**
- `dist/index.html` (Code `22584e6`, dist `b7af3ec`) liegt auf `JLL8…`, Version `1790880701-ce75` (Artefakt-Version 61). Rückweg: Version `1790671851-fc37`.
- **Handy-Modus** (automatisch: Touch + kurze Bildschirmseite < 500 px; Schalter „Am Handy“ in den Einstellungen, je Gerät): Die Aufgabe des Tages (Block 3, außer Wochen-Check) und das Nachsprechen sind am Handy nicht Pflicht. Nur eine Ansicht (`domain/plan/phone`): der gespeicherte Plan bleibt, Zähler, Zeilen und `pflichtFor` lesen dieselbe Liste, die Serie reißt nicht. Am Laptop volle Liste.
- **Fortschritt** als eigener sechster Reiter unten. **Stimmenliste:** Spaß-Stimmen (auch deutsch benannte) ausgeblendet, einfache lokale en-US-Stimmen zuerst, Wecker nicht auf iOS.
- Datenbank: keine Schemaänderung, nichts migriert; `phoneMode` liegt nur in `localStorage`. Live-Version vor dem Veröffentlichen erneut gelesen (unverändert).
- Offen: iPhone-Audio weiter robotisch (Plattformgrenze, A7 29.09.), „Gut · 1 Tag“-Wiederkehr, „Anzeige Fehler“.

**29.09.2026, mittags – bei der iPhone-Sprachausgabe bleiben, kein eigener Server (Emrahs Entscheidung)**
- Emrah hat vorgeschlagen, für bessere Sprachqualität einen externen Sprachdienst/eine Schnittstelle anzubinden. Das geht innerhalb eines Claude-Artefakts technisch nicht: die Sicherheitsregel (CSP, Kap. 3.1) blockiert jede externe Anfrage außer zu den paar erlaubten CDN-Adressen, egal mit welcher Freigabe; ein API-Schlüssel im Code wäre für jeden Besucher offen einsehbar. Ein echter externer Dienst bräuchte einen eigenen Server dazwischen – neue Architektur, eigenes Hosting, laufende Kosten, mehr Wartung.
- Emrahs Entscheidung nach Rückfrage: **bei der eingebauten iPhone-Sprachausgabe bleiben**, kein eigener Server, keine Zusatzkosten außerhalb des Claude-Abos (Kap. 14). Kap. 3.1 („nicht verhandelbar") bleibt damit unangetastet.
- Die verbleibende „abgehackt/maschinell"-Rückmeldung wird innerhalb dieser Grenze weiter untersucht: zwei Behebungsversuche sind bereits gemacht (Wecker-Fix, Stimmen-Vorrang weg von Premium/Enhanced); Emrahs Antworten auf die drei Diagnose-Fragen (mitten im Wort/Satz vs. nur zwischen Sätzen; andere Stimme probiert; Hörbeispiel) stehen noch aus.

**29.09.2026, vormittags – Sprachausgabe am iPhone nicht mehr abgehackt live (Emrahs Freigabe „Bitte veröffentlichen")**
- `dist/index.html` (Code `9ea0996`) liegt auf `JLL8…`, Version `1790671851-fc37` (Artefakt-Version 60).
- Ursache: Der 5-Sekunden-Wecker gegen Chromes stilles Pausieren rief `resume()` auch dann auf, wenn auf dem iPhone in Wirklichkeit gar nicht pausiert war – genau das ist auf iOS/Safari selbst die Ursache für ein Stottern mitten im Satz (Kap. 15 „Sprachausgabe am Handy abgehackt"), besonders bei längeren Sätzen (z. B. langsameres Tempo bei der Tempo-Leiter). Am Laptop (Chrome) tritt das Problem nicht auf, deshalb war es Emrah dort nie aufgefallen.
- Jetzt: Der Wecker läuft nur noch auf Geräten, die ihn wirklich brauchen (nicht iPhone/iPad, auch nicht iPadOS im „MacIntel"-Gewand).
- Rückweg: Version `1790667533-ce08`.
- Vorher auf dem Test-Link `AXHkh6…` geprüft (Version `1790668580-16be`).
- Offen: eine zweite Rückmeldung („Gut · 1 Tag", Wort kam trotzdem noch in derselben Pflicht-Runde wieder) ist noch nicht geklärt – die „Nochmal"-Logik innerhalb der Runde greift laut Code nur bei Karten, die noch in der kurzen Lernphase sind, nicht bei einem „1 Tag"-Intervall. Ohne das genaue Wort und ohne zu wissen, ob die zweite Abfrage dieselbe Übungsart war, würde eine Behebung nur geraten sein; Emrah wurde im Kommentar-Thread danach gefragt.

**26.09.2026 – Antworten auf die Phase-0-Fragen**
1. **Datenquelle:** Nur die per Link geteilte „Sprachwerkstatt" (Vertrag 0.2.49) enthält echte Lernstände. Der private Neubau-Versuch vom 26.09. mit eigener Datenbank bleibt unberührt, es wird nichts daraus übernommen.
2. **Serie für neue Tage:** Ein Tag zählt, wenn die **Pflicht erledigt** ist. **Ein Ruhetag pro Kalenderwoche** (Mo–So) bricht die Serie nicht. Er wird nicht angespart. Die Regel gilt ab dem ersten Tag, an dem die App die Pflicht erfasst (`pflichtSince`, Phase 1). Davor gilt die alte Regel (A6.13).
3. **Englisch-Variante:** **Amerikanisch** ist Standard für Schreibweise, Lautschrift, Beispielsätze, KI-Texte und die Standardstimme (en-US). Britische Schreibweisen und Wörter gelten bei Antworten **immer auch als richtig**. Die Rückmeldung nennt dann die US-Form als Hinweis, nie als Fehler.
4. **Hauptgerät:** **iPhone mit Safari** (claude.ai im Browser). Daraus folgt:
   - Safari-Eigenheiten zuerst: `-webkit-backdrop-filter`, `visualViewport` für die Bildschirmtastatur, `env(safe-area-inset-*)`.
   - Sprachausgabe: Stimmen kommen verzögert (`voiceschanged`), Stücke ≤ 150 Zeichen, 60 ms Pause nach `cancel()`, Wecker gegen Pausieren.
   - `navigator.vibrate` gibt es auf dem iPhone nicht. Die Rückmeldung ist dort rein visuell, per Merkmalserkennung und nie als kaputter Aufruf.
   - Spracheingabe nur, wenn sie im eingebetteten Artefakt wirklich startet, sonst wird der Knopf ausgeblendet.
   - **Grenze der Cloud-Umgebung:** Hier gibt es nur Chromium, keine Safari-Engine (WebKit). Automatische Tests laufen mit Chromium in iPhone-Größe mit Touch. Safari-spezifisches Verhalten prüft Emrah am Gerät.

**26.09.2026 – Arbeitsweise (Emrahs Wahl)**
- **So gründlich wie bisher:** Jede Phase wird von mehreren unabhängigen Fachentwürfen geplant (Architektur, Lernwissenschaft, Interaktion, Daten, Tests) und vor der Auslieferung unabhängig geprüft. Das gilt ausdrücklich auch dann, wenn eine Phase dadurch länger dauert. Angeboten waren auch „schneller, Daten streng" und „maximal schnell".
- **Bestätigt nach der Zeitschätzung** (Phase 1 heute Nacht/morgen früh, ganze App in 2–3 Tagen): Phase für Phase in voller Qualität. Abgelehnt wurden „Tageskern in 3–4 Std." und „alle Module einfach in 6–8 Std.". Parallel wird so weit gebaut, wie es die Umgebung erlaubt: 4–6 Helfer gleichzeitig, auch außerhalb der Workflow-Grenze.

**26.09.2026, 17 Uhr – MVP zuerst (Emrahs Vorgabe)**
- **Innerhalb von 2–3 Stunden kommt ein testbares MVP** auf den bestehenden Test-Link: Heute-Bildschirm mit einem Knopf, Vokabel- und Wendungstrainer mit FSRS und kinetischer Lücke. Es arbeitet auf der Datenkopie im Test-Artefakt.
- **MVP-Grenzen:**
  - `pflichtSince` wird noch nicht gesetzt, die Serie läuft nach der alten Regel weiter.
  - Die Schreibwege folgen der Daten-Spezifikation (fsrs zusätzlich, alte Felder gespiegelt, nichts gelöscht).
  - data-guard prüft das vor der Veröffentlichung einmal.
- **Danach im Hintergrund:** Der Rest von Phase 1 (Wort-Antippen mit Lautschrift und KI, alle Abfragearten, Bausteine, Pflicht/`pflichtSince`) und die Phasen 2–7 folgen in voller Qualität. Jeder fertige Stand geht auf denselben Link.

**26.09.2026, ca. 17:15 Uhr – vorgezogener Umzug (Emrahs ausdrückliches OK)**
- **Entscheidung:** Emrah will ab heute produktiv mit dem MVP üben. Er hat ausdrücklich „B: Alte App jetzt ersetzen" gewählt. Das MVP wird auf die Adresse der alten App veröffentlicht (`JLL8…`, dieselbe Datenbank).
  - Er weiß: Grammatik, Lesen, Hören, Schreiben, Chat und Preply fehlen, bis die jeweiligen Phasen fertig sind. Die Daten dazu bleiben erhalten.
  - Die Alternative „neuer Link nur für Vokabeln" hat er abgelehnt.
- **Rückweg:** Die alte App liegt als Artefakt-Version `1790259934-2c07` vor (46 Dateien, Hauptseite zusätzlich im Scratchpad gesichert). Die übrigen Dateien der alten Version bleiben beim Veröffentlichen stehen.
- **Bedingungen vor dem Umzug:**
  - MVP-Tests grün.
  - data-guard und platform-guard je eine Runde ohne Befund.
  - Rauchtest des Builds mit einer lokalen Kopie der echten Datenformen.
  - Fähigkeiten `db`, `sample`, `downloads`, Vertragsversion bleibt.
- **Beim ersten Öffnen** zeigt die App den Trockenlauf der Umstellung. Emrah speichert zuerst die Sicherung und bestätigt dann.
- **Ab jetzt gilt für jede weitere Phase:** Erst Test-Artefakt (Kopie), dann nach grünen Tests und Prüfungen auf die Produktivadresse. Das wird Emrah jeweils gemeldet.

**26.09.2026, ca. 18:10 Uhr – MVP produktiv**
- **Veröffentlicht:** `dist/index.html` aus `aa8003f` auf `JLL8…`, Version `1790438409-b53c` (Artefakt-Version 46).
  - Fähigkeiten: `db`, `sample`, `downloads`; Vertrag bleibt 0.2.49.
  - Zum Zeitpunkt der Veröffentlichung existierte `app/schema` noch nicht. Die Umstellung bestätigt Emrah selbst.
- **Rückweg:** Die alte Version `1790259934-2c07` wiederherstellen.
  - Achtung (data-guard R1): Die alte App schreibt beim Laden vorgemerkte `sw2:`-Kopien per `set` zurück.
  - Vorher also die Datenbank sichern.
- **Bedingung B1:** Offene Tabs der alten App auf allen Geräten schließen bzw. neu laden, bevor geübt wird. Die alte Seite schreibt ganze Dokumente aus ihrer lokalen Kopie.
- **Offene Hinweise für den Ausbau:**
  - platform-guard: H3 (Fehlerzustand `log/<heute>`), H5 (`visualViewport`), H6 (Validierungs-Cache), Testuhr in `fixtures.ts` nur für `Date`, Datum zwischen 0 und 4 Uhr.
  - data-guard W1 (Folgenummer beim Wiederholen), W2 (zwei Tabs), W3 (Puffer beim Schließen), W5 (Nachtragen-Hinweis auch auf Heute), W6 (Emrah erklären: nachts zählt der Vortag), W7, W8 (alle angesammelten `daily/*` verarbeiten), W9 (`pflichtSince` nie rückwirkend).

**26.09.2026, ca. 18:15 Uhr – Emrahs Rückmeldung zum Trainer (geht Kap. 4.1 und Kap. 5 vor)**
- **Keine Selbstbewertung:** Die Note (Nochmal/Schwer/Gut/Leicht) bestimmt die App allein aus Richtigkeit, Antwortzeit und genutzter Hilfe. Es gibt keine Bewertungsknöpfe mehr, nur „Weiter".
- **Status statt Erklärtexten:** Oben stehen je Karte die Sicherheit (aus FSRS/Stufe, z. B. 5 Punkte + Wort) und die Abfrageart. Kein „Wozu"-Absatz, keine Quelle, kein Tastatur-Hinweis, keine Sekunden.
  - Die vier Pflichtfragen bleiben erfüllt: Aufgabe in einer kurzen Zeile, Zweck nur hinter einem Info-Symbol.
- **Nach dem Prüfen echte Hilfe statt „Warum":**
  - Bedeutung und Wortart kompakt, Hinweis auf die Form.
  - 2–3 Beispielsätze (Ursprungssatz, Kollokationen, sonst KI-erzeugt und gespeichert).
  - Jedes englische Wort antippbar (Bedeutung im Kontext, US-Lautschrift, Aussprache, als Karte speichern, „Claude fragen").
- **Lücke zeigt Buchstaben-Platzhalter** (einer je Buchstabe) in den Stufen mit Hilfe. In freien Stufen deckt der Knopf „Tipp" sie auf und zählt als Hilfe. Damit ist Kap. 4.1 „Anfangsbreite verrät die Länge nicht" für diese Fälle aufgehoben.

**26.09.2026, abends – Vollausbau statt MVP (Emrahs Vorgabe)**
- Emrah will die komplette App laut Auftrag, keine abgespeckten Zwischenstände.
- Emrahs Trainer-Rückmeldung gilt für **alle** Übungen und Module: automatische Einstufung, Status statt Erklärtexten, Beispiele statt „Warum", Wort-Antippen mit „Claude fragen", Buchstaben-Platzhalter.
- Die Planung aller verbleibenden Phasen läuft parallel. Gebaut wird Phase für Phase ohne Pause.
- Live geht nur, was vollständig fertig und geprüft ist. Ausnahme: der Trainer-Umbau, weil er Emrahs Kritik am laufenden Trainer behebt.

**26.09.2026, abends – Funktionsgleichheit und Tempo (Emrahs Vorgabe)**
- **Nicht schlechter als die alte App:** Alle guten und wichtigen Funktionen der alten App kommen mit hinein. Grundlage ist der Abgleich in `docs/altapp-funktionsabgleich.md`.
- **Mehr Tempo bei gleicher Qualität:**
  - Die Phasen 2–5 werden gleichzeitig in getrennten Worktrees gebaut.
  - Gemeinsame Dateien werden nur additiv geändert, Texte stehen in `src/i18n/parts/*`.
  - Die Helfer lassen nur Unit-Tests und die eigenen E2E-Specs laufen. Die volle Suite und die Prüfer laufen gebündelt beim Zusammenführen.

**26.09.2026, nachts – Phase 1 produktiv (Emrahs Freigabe „Ja, veröffentlichen")**
- `dist/index.html` aus `c29b3dd` liegt auf `JLL8…` (Version `1790444355-d812`) und auf dem Test-Link (`1790443340-1144`).
- Enthalten sind: automatische Einstufung, Status, Platzhalter, Beispiele, Wort-Antippen mit Lautschrift und Aussprache, „Claude fragen".
- Geprüft von data-guard, platform-guard und ux-reviewer (je eine Runde plus Nachprüfung).
- Der Sicherheitsfilter der Sitzung verlangt vor jeder Veröffentlichung auf `JLL8…` Emrahs ausdrückliche Freigabe.

**27.09.2026 – Preply und Serie:** Eine gehaltene Preply-Stunde zählt nur als Extra, nicht als Pflicht für die Serie (Emrahs Wahl).

**27.09.2026 – Kontingent sparen (Emrahs Vorgabe)**
- Keine zusätzlichen Planungs- oder Parallelrunden.
- Zusammenführen und Prüfen in einem Durchgang, mit einem kombinierten Prüfer (Daten + Plattform + UX).
- Die Phasen 6+7 baut ein Helfer.
- Berichte an Emrah nur an Meilensteinen, kurz.

**26.09.2026, ca. 23 Uhr – neue Zusammenarbeit (Emrahs Vorgabe, gilt ab sofort)**
- **Immer nur ein kleines Problem zur Zeit.** Funktionierender Code wird nicht nebenbei mit angefasst.
- **Vor jeder neuen Funktion oder größeren Änderung** wird der Ansatz in ein bis zwei Sätzen skizziert. Umgesetzt wird erst nach Emrahs „Go".
- **Stand der Arbeitszweige** (lokal, noch nicht zusammengeführt):
  - Phase 2 Domäne `worktree-agent-a1fcb727b01f42d07` (fertig)
  - Phase 2 Bildschirme `worktree-agent-aaed2392f8db972dd` (Zwischenstand `07be1e7`, ungetestet)
  - Phase 3 `worktree-agent-aca0f22367f924b04` (fertig)
  - Phase 4 `worktree-agent-ac729d3fd574a67cf` (Zwischenstand `74a13e6`, ungetestet)
  - Phase 5 `worktree-agent-ae7b0211db2f2df80` (fertig)
- Zusammengeführt wird einzeln nacheinander, jeweils mit vollem Testlauf.

**26.09.2026, ca. 22:30 Uhr – ohne „Go" durchbauen (Emrahs Vorgabe, ersetzt das Vorab-Abstimmen)**
- Kein „Go" mehr vor jedem Schritt. Die restlichen Schritte laufen ohne Rückfrage nacheinander:
  1. Phase 2 grün,
  2. Phase 3 + 5 zusammenführen (Streaming vereinheitlichen),
  3. Phase 4 fertig,
  4. ein kombinierter Prüfer,
  5. Test-Link,
  6. Phasen 6+7.
- Effizient, keine Schleifen, kein endloses Nachbessern (A2 gilt streng).
- Ziel: Ergebnis in etwa 12 Stunden.
- Bis zum Go-Live keine Rückfragen. Nach einer Limit-Pause automatisch weitermachen (stündlicher Check-in per `send_later`).
- Veröffentlichen auf `JLL8…` (Go-Live) weiterhin nur mit Emrahs ausdrücklicher Freigabe.

**27.09.2026 – Go-Live der kompletten App (Emrahs Freigabe „Ja, veröffentlichen“)**
- `dist/index.html` aus `86893f7` liegt auf `JLL8…`, Version `1790493495-85c8` (Artefakt-Version 48).
  - Fähigkeiten `db`, `sample`, `downloads`; Vertrag bleibt 0.2.49.
- Rückweg: Phase-1-Version `1790444355-d812` wiederherstellen.
- Offen für Emrahs Rückmeldung am iPhone:
  - Ladezeit (~3 s unter Drossel),
  - automatische Einschätzung beim Öffnen von „Dein Stand“,
  - lange Can-Do-Liste,
  - „Wiederholen“ dreimal auf Heute.
- `writer.compact` bleibt aus.
- Tagesauftrag (Routine „Englisch – Tagesaufgaben & Entdecken-Beiträge“) zeigte auf ein anderes Artefakt (`CzgW…`). Mit Emrahs „Ja“ zurück auf `JLL8…` gestellt:
  - Datenmodell der alten App,
  - schreibt nur `daily/<morgen>` und `feed/<morgen>` und nur, wenn noch nicht vorhanden,
  - nur die 16 Grammatik-IDs,
  - US-Englisch.

**27.09.2026 – Fehlerbehebungs-Paket produktiv (Emrahs Freigabe „Ja, veröffentlichen“)**
- `dist/index.html` aus `bc6750d` liegt auf `JLL8…`, Version `1790506302-f210` (Artefakt-Version 49).
- Grundlage war eine Prüfrunde mit realistischen Claude-Antworten, echten Datenformen und Logik-Grenzfällen:
  - KI-Vorlagen lesen tolerant.
  - Nach Fehlantworten wird der Zwischenspeicher umgangen.
  - Pflicht über 04:00, zwei Tabs, Vorrang der Wiederholungen.
  - Übersetzer automatisch oder mit fester Richtung.
- Rückweg: Version `1790493495-85c8`.
- Offene Lücken laut Abgleich (Scratchpad `abgleich.md`) werden als Nächstes gebaut:
  - Wendungs-Wiederholung,
  - Abfragearten,
  - alte Daten,
  - Kontext-Feld,
  - Wochen-Check, Wochenstreifen,
  - „Als Preply-Stunde“,
  - Kleinigkeiten.

**27.09.2026, nachmittags – Komplettpaket produktiv (Emrahs Freigabe „Ja veröffentlichen“)**
- `dist/index.html` (Code `835f7f0`, Commit `581740e`) liegt auf `JLL8…`, Version `1790518396-3735` (Artefakt-Version 50).
- Enthalten: alle Lücken aus dem Abgleich:
  - Wendungs-Wiederholung und 8 neue Abfragearten,
  - Wochen-Check, Wochenstreifen, alte Daten, Farbthemen, Kontext, Als Preply-Stunde,
  - feste Szenen, Kurs ab l25, Wischgesten, Vibration, Übergänge, Validierungs-Cache, App-Version in der Diagnose.
- Rückweg: Version `1790506302-f210`.
- Offen:
  - Start ~2,7 s unter Drossel.
  - iPhone-Prüfpunkte (Tastatur, Hören, Wischen, Übersetzer).
- Emrah testet jetzt komplett und schickt gesammeltes Feedback.

**27.09.2026, abends – KI-Antworten lesbar (Emrahs Freigabe „Ja“)**
- `dist/index.html` (Code `e65f839`) auf `JLL8…`, Version `1790521986-3347` (Artefakt-Version 51).
- Ursache „unvollständig“ laut Emrahs Diagnose: Claude schrieb in deutschen Texten „…" mit geradem Schlusszeichen, `sample.json` verwarf die Antwort.
- Jetzt:
  - alle Vorlagen über `sample()` mit reparierendem Lesen (`repairJson` in `src/ai/gate.ts`),
  - Anführungszeichen-Regel `QUOTE_RULE` an jedem Prompt,
  - die Lücke bricht lange Antworten zwischen Wörtern um.
- Rückweg: Version `1790518396-3735`.

**27.09.2026, abends – Lernberatung, neue Struktur, Paket 1 produktiv (Emrahs Freigabe „Ja veröffentlichen“)**
- Emrahs Kritik: „schöner, aber keine neuen Ansätze“, „zu verschachtelt“. Neuer Agent `english-teacher` angelegt; Englischlehrer + Lernwissenschaft (`docs/lernberatung.md`) und UX-Beratung (`docs/ux-beratung.md`) als Berater **vor** dem Bauen.
- Emrah: „Ich will alles fertig haben“, dann feste Grenze in zwei Paketen (Emrahs „Ja“): was nicht grün ist, wandert ins nächste Paket statt die Zeit zu verlängern.
- **Paket 1** (`dist/index.html` aus `aac7728`) auf `JLL8…`, Version `1790536760-1f37` (Artefakt-Version 52):
  - „Sag es“ (Pflicht an 4–5 Tagen, `say/<Monat>`), Reparatur-Sätze (`app/repair`, Boxen 1/3/9, „Nochmal, aber besser“), erst Hinweis dann Lösung, Satzbau/Sprint nur Angebot, Lektion an Sag-es-Tagen Angebot, Wendungen ab Stufe 3.
  - Neue Struktur: 4 Reiter (Heute · Üben · Sprechen · Stand), Rückweg zur Herkunft, gemeinsame Übungsleiste, Stand/Wortschatz/Einstellungen entschlackt.
  - Fixes: Begleiter antwortet auf die aktuelle Frage, Übersetzer → Vokabeltrainer, Merkhilfe robuster.
- Rückweg: Version `1790521986-3347`.
- **Paket 2 produktiv** (Emrahs Freigabe „Ja veröffentlichen“): `dist/index.html` aus `57b3c90` auf `JLL8…`, Version `1790541376-265e` (Artefakt-Version 53).
  - Deutsch-Fallen (`app/patterns`) + Preply-Wochenziele, C1-Werkzeugkasten (7 Themen `c1-*`, die 16 alten IDs unberührt) + drei Tonlagen (`tones/<Monat>`), Flüssigkeit 90/60/45 (`fluency/<Monat>`) + „Mein nächster Termin“ (`meeting/<Monat>`); Einstiege unter Sprechen → Training.
  - Emrahs App-Kommentare: neue Wörter klar gegliedert, Trainer-Zähler zählt Nochmal/Reparatur mit, Übersetzer/Claude/Einstellungen auf jeder Seite und in jeder Übung.
  - Rückweg: Version `1790536760-1f37`.
- **Kommentare in der App** sind Emrahs bevorzugter Testweg: an Claude gesendet, mit Ort; nach dem Beheben im Thread antworten und auflösen.

**27.09.2026, spätabends – Neuansatz, dann direkter Neubau (Emrahs Vorgabe)**
- Kritik: buggy, laggy, „stürzt ab“ (Neustart mitten in der Übung), überladen, keine klare User Journey, kein Anki-Modus, Übersetzer → Wortschatz umständlich, Vokabeltrainer nicht auffindbar.
- Konzept `docs/produktkonzept.md` + Prototyp v1 (separates Artefakt `GgEpb8…`, Kopie `docs/prototyp/v1.html`). Emrahs Urteil: „Anki-Modus gar nicht schlecht, Optik auch gut, aber viel zu dünn von den Features insgesamt.“ → **Keine Funktion fällt weg**, dazu das Beste der Marktführer; aufgeräumt, aber featurestark.
- Emrah: „Kannst du nicht gleich die App programmieren? Ich will die App in 12 Stunden fertig haben!“ → Prototyp v2 gestoppt, direkter Neubau der Oberfläche (Daten-/Domänenschicht bleibt). Plan in `docs/neubau/`. Feste Grenze: Was nach 12 Stunden nicht grün ist, kommt ins nächste Paket. Erst Test-Link `AXHkh6…`, `JLL8…` nur mit „Ja, veröffentlichen“.
- **Anki-Modus (Emrahs Wunsch, im Prototyp v1 gutgeheißen):** Im Wortschatz gibt es Aufdecken + 4 Knöpfe (Nochmal/Schwer/Gut/Leicht) mit angezeigten Intervallen und hervorgehobenem App-Vorschlag. Das ist die einzige Ausnahme von „keine Selbstbewertung“ (18:15). Im Tippen-Modus und in allen Übungen bewertet weiter die App.

**29.09.2026, morgens – zwei weitere Fehlerbehebungen live (Emrahs Freigabe „Ja veröffentlichen")**
- `dist/index.html` (Code `550fd09`) liegt auf `JLL8…`, Version `1790667533-ce08` (Artefakt-Version 59).
- Behoben:
  - Der Zähler „n / total" verschwand während „Rückgängig" mit (UndoBar zeigt ihn jetzt selbst an derselben Stelle).
  - Karten ohne Beispielsatz (z. B. aus der Umstellung der alten App) bekamen beim Aufdecken keinen ergänzt – Claude tut das jetzt auch dort einmalig, wie schon beim Tippen.
  - Dabei einen eigenen Fehler beim Bauen gefunden und behoben: ein instabiler `useExamples`-Selektor (neues leeres Array je Aufruf) ließ die Karte endlos neu zeichnen (React-Fehler #185).
- Rückweg: Version `1790618058-dad7`.
- Beide Fixes waren auf dem Test-Link `AXHkh6…` geprüft (Version `1790666982-b9d9`), bevor sie live gingen.
- Zusätzlich per Kommentar geklärt (keine Code-Änderung nötig): die 4 Anki-Bewertungsknöpfe und die feste Deutsch→Englisch-Richtung in der Pflicht sind bewusst so gebaut (Lernwissenschaft + Englischlehrer bestätigt, siehe Sitzungsverlauf); die wachsende Aufgabenzahl bei „Nochmal" ist ebenfalls bekanntes Verhalten, im Backlog als offener Wunsch vermerkt.

**28.09.2026, abends – drei Fehlerbehebungen live (Emrahs Freigabe „Gut klappt kann live gehen")**
- `dist/index.html` (Code `ee760c4`) liegt auf `JLL8…`, Version `1790618058-dad7` (Artefakt-Version 58).
- Behoben seit dem Go-Live:
  - Der Rückgängig-Streifen (Anki „Nochmal") verdeckte kurz Übersetzer, Claude und Einstellungen (`ExerciseBar.middleOverlay` statt eigener absoluter Ebene).
  - „Lehrer-Feedback einfügen“: Kartenvorschlag ohne Beispielsatz scheiterte ohne erkennbaren Grund (Schema verlangt jetzt einen Beispielsatz), dazu „Alle übernehmen“ und die Anzeige „Schon im Wortschatz“.
  - Unregelmäßige Verben im Beispielsatz (z. B. „catch“ → „caught“) wurden nicht erkannt, Kartenanlegen scheiterte deshalb auch außerhalb von Lehrer-Feedback (Chat, „Aus Text“, Wort-Antippen).
- Rückweg: Version `1790611182-9431`.
- Test-Link `AXHkh6…` zeigt denselben Stand (Version `1790617899-8ef7`).

**28.09.2026 – Neubau live: Go-Live der kompletten neuen App (Emrahs Freigabe „Ja veröffentlichen")**
- `dist/index.html` (Code `b130915`) liegt auf `JLL8…`, Version `1790611182-9431` (Artefakt-Version 57).
  - Fähigkeiten `db`, `sample`, `downloads`; Vertrag bleibt 0.2.49.
- Enthalten: der komplette Neubau (5 Reiter, Tageseinheit als Pflicht, Anki-Modus, Lesen/Hören/Schreiben, Sprechen, Claude/Übersetzer/Einstellungen überall, Paket B, Preply-Bereich entfernt, „Lehrer-Feedback einfügen" ersetzt die Preply-Brücke).
- Geprüft: komplette Testsuite (1537/1537 Unit, 528/534 E2E; die 5 restlichen Ausreißer liefen einzeln alle grün, kein echter Fehler).
- Rückweg: die vorherige Live-Version `1790544781-73d9` wiederherstellen.
- Test-Link `AXHkh6…` zeigt denselben Stand (Version `1790608126-4108`).

**28.09.2026 – Preply-Bereich entfällt (Emrahs Vorgabe)**
- Der Preply-Bereich wird komplett aus der Oberfläche entfernt (Seiten, Einstiege, „Nächste Stunde“, Wochenziele, „Als Preply-Stunde“, „Mit Lehrer besprechen“, Preply-Rollen im Wochenplan). Die Daten (`preply/*`, `app/week.preplyNext`, `app/decks.flagged`) bleiben unangetastet in der Datenbank.
- Übrig bleibt nur **„Lehrer-Feedback einfügen“**: Emrah fügt Wörter, Wendungen, Korrekturen oder Übungen aus der Stunde ein. Die App macht daraus Karteikarten (mit Ursprungssatz), Reparatur-Sätze und eine Übungsrunde in der App.
- Emrah hat den Test-Link des Neubaus als „ganz in Ordnung“ bewertet und will die App wie geplant fertig (Paket B). Das Wochenlimit ist knapp, deshalb: keine zusätzlichen Prüfrunden, eine volle Testsuite vor dem Test-Link.

**26.09.2026 – eigene Festlegungen**
- **Tageswechsel um 04:00 Uhr Ortszeit** des Geräts. Eine Einheit nach Mitternacht zählt noch zum Vortag. Der Datumsschlüssel `JJJJ-MM-TT` wird überall mit derselben Funktion berechnet.
- **E2E-Tests laufen gegen den echten Produktions-Build** `dist/index.html`. Der Entwicklungs-Adapter wird dabei **von außen** als nachgebildete `window.claude`-Laufzeit eingespielt (Playwright `addInitScript`). So wird der Produktionspfad mitgetestet, und der Adapter ist nie Teil des Builds.


## 08.10.2026 – Preply-Mitschrift (Vibe-Transkript) vorerst verworfen
Emrah: „ne wir verwerfen mal die idee vorerst“. Geprüft am Beispiel-Transkript: eigene Fehler bleiben erhalten (nützlich), aber Sprecherzuordnung unzuverlässig und Wiederholungsschleifen der Erkennung. Kein Import-Knopf, keine Planänderung. Wieder aufnehmen nur auf Emrahs Zuruf (dann als Ausbau des Lehrer-Feedbacks in R5).

## 08.10.2026 – R5 Spur A: Satz-Klinik (P46) und Schreibwerkstatt (P47), Abweichungen vom Plan
Branch `claude/umbau-r5-a`. Die Pläne (`lernplattform-3.md` §5, §10.4, `ki-tutor.md` T4/T6) bleiben maßgeblich; folgende Stellen sind bewusst anders oder präzisiert:
- **Stufe von `sentence-clinic@1` ist `default`** (Plan §5.2 gewinnt gegen KT T4 `quick`), 24 h Zwischenspeicher, nur Nutzeraufruf.
- **„Claude zählt zweimal“ (K7, §4.5) ohne zweite Anfrage** (ÜBERHOLT durch Korrekturrunde 1 unten: die Nachzählung ist nicht unabhängig und zieht nur nach oben): `c1-mail@1` liefert in EINER Antwort die belegte Fehlerliste und eine Nachzählung (`errorCount`). Grund: das Kontingent (eine `default`-Anfrage je Prüfung statt zwei). Bei der Satz-Klinik zählen nur die belegten Fehlerstellen (mindestens 1, wenn Claude den Satz nicht für richtig hält).
- **Ein Text zählt einmal:** Fehlersätze und K7-Eintrag der Schreibwerkstatt entstehen nur bei der ERSTEN Prüfung eines Textes; Überarbeitungen (bis zu 3 Prüfungen) ersetzen nur den Eintrag in `out/<Monat>` (gleiche `id`). Sonst würde Überarbeiten die Genauigkeitszahl schönen.
- **Deckel 5 Fehlersätze je Mail** gilt immer (Plan: „bei mehr als 8 Fehlern je 100 Wörter nur die ersten 5“ ist damit mit abgedeckt); die Satz-Klinik legt höchstens 2 an. Nur `sev: 'error'`; Ton/Register ist nie ein Fehler (wird beim Lesen auf `upgrade` gesetzt).
- **Einfügen:** jedes Einfügen oder Ablegen (Ereignis `paste`/`drop`) in das Eingabefeld markiert den Text als eingefügt (bis das Feld ganz geleert wird): Ergebnis und Fehlersätze ja, K7-Eintrag nein. Der Übersetzer-Einstieg „Meinen eigenen Satz prüfen“ (KT T4) ist NICHT gebaut (die Übersetzer-Oberfläche gehört nicht zu diesem Paket); `useClinicSheet.show({ translated: true })` ist vorbereitet, `prodEntry` lehnt solche Sätze ab.
- **Melden:** setzt `app/c1.bad` (Ring) und die daraus entstandenen Fehlersätze auf `done` (nie gelöscht, `retireRepairs`). Der K7-Eintrag bleibt in `prod[]` stehen, zählt aber nicht mehr (Kennung in `bad` bzw. `u`; siehe Korrekturrunde 1, S1). In der Schreibwerkstatt gibt es zusätzlich „Stelle melden“ je Stelle.
- **Berufsprofil:** `app/profile.ctx2` (Schema tolerant, Innenfelder `loose`, damit ein fremder Aufbau nie das Profil sperrt); `ctx` bleibt unverändert und füllt nur vor. Der Seed bekommt KEIN `ctx2` (sonst erschiene die Einrichtungskarte in keinem Test). Karte „Damit Claude Sätze aus deinem Alltag baut“ einmal nach der Pflicht (Merker `lx:ctx2-card`), danach einmal je ISO-Woche am Handy EIN Klinik-Satz (`lx:clinic-week`) bzw. am Laptop EINE Wochen-Mail (`lx:mail-week`), nie beide Karten zugleich.
- **Shell:** eine Zeile `<ClinicHost />` (wie `CheckHost`), weil Anwenden-Kachel, Wochenkarte und Einstellungen dasselbe Blatt öffnen.
- **Inhalt `content/c1/mail-situations.json`:** 12 Situationen (je Kapitel mindestens eine), je 3 Kapitelmuster mit lokalem Erkennungsmuster (`re`, mit Beispiel `ex` und Gegenbeispiel `no`, getestet) und 4 Wendungen. Die Erkennung beim Tippen ist nur Anzeige („vermutlich benutzt“); ob ein Muster richtig sitzt, urteilt Claude (`used`). Gegenlesung `english-teacher` steht aus.
- **Schalter:** `flags.tutor.clinic` und `flags.tutor.write` stehen auf `true`; je Gerät abschaltbar mit `lx:flags` `{"tutor":{"clinic":false,"write":false}}`.

## 08.10.2026 – R5 Spur A, Korrekturrunde 1 (learning-scientist, english-teacher)
- **M1 ehrlich:** Die „zweite Zählung“ von `c1-mail@1` steht in DERSELBEN Antwort und ist NICHT unabhängig. Sie ist deshalb nur eine Plausibilitätsprüfung nach oben: die belegte Liste ist die Untergrenze, die Nachzählung zieht höchstens um 2 hoch (Mittelwert, halbe Werte). Ist sie > 2 × Liste + 3, trägt der K7-Eintrag `u: true` (additives Feld in `app/c1.prod[]`); `u`-Einträge zählen in der Menge, aber K7 gilt mit ihnen nie als „erfüllt“ (`ProdRate.unsure`, `criteria.ts`).
- **S1:** `prod[].id` (additiv) = Kennung des Textes. Steht sie in `app/c1.bad`, lässt `prodRate` den Eintrag weg (Melden des ganzen Ergebnisses); „Stelle melden“ in der Mail setzt `u: true` (`markProdUnsure`, nur das additive Feld, nichts gelöscht).
- **M2:** Satz-Klinik: „nicht richtig“ verlangt mindestens eine belegte `error`-Stelle (Stil allein macht einen Satz nie „fast richtig“, Neuversuch sonst); „richtig“ erlaubt `upgrade`-Stellen, keine `error`-Stelle; „fixed muss abweichen“ nur bei einer Fehlerstelle.
- **M3:** Satz-Klinik: Überarbeitung (≥ 70 % gleiche Wörter wie ein Satz, dessen korrigierte oder C1-Fassung aus dieser Sitzung) liefert Ergebnis und Fehlersätze, aber keinen K7-Eintrag (Hinweis „Überarbeitungen zählen nicht noch einmal“). Der Speicher gilt bis zum Neuladen.
- **K3 umgesetzt:** K7 zählt Satz-Klinik-Einträge höchstens einmal je Woche (der erste der Woche, `prodRate`); Wochensummen bleiben unberührt.
- **S2:** Neues Pflichtfeld `good` (≤ 140 Zeichen, Oberflächensprache) nur bei `sentence-clinic@1`, immer angezeigt („Das war gut“), auch bei „richtig“. Bei `c1-mail@1` blieb `summary` (der Plan nannte `good` nur für die Klinik).
- **S4:** Englischprüfung (`isWrongLang(…, 'en')`) für `fixed`, `better`, `edits[].to` (Klinik) bzw. `upgraded`, `edits[].to` (Mail): Verstoß = Schemaverletzung, genau ein Neuversuch.
- **K1:** Mehr als 12 belegte Stellen werden abgeschnitten (Fehler vor Verbesserungen, danach Textreihenfolge), vermerkt an `MAIL_MAX_EDITS`. **K2:** `fb.score` → `fb.err` (`clipFb` behält `err` auch im Kurzformat). **K4:** Bei „versucht, noch nicht ganz richtig“ zeigt `MailResult` den Grund der Fehlerstelle, die im Zitat steht.
- **english-teacher:** Prompts (Verdict-Regel, britische Grammatik gilt, Fehler vor Verbesserungen, `summary` prüft die Aufgabe, `upgraded` etwa gleich lang, höchstens 3 Fehler nennen, keine erfundenen Fakten) und `mail-situations.json` (ms01–ms12 wie gemeldet; Endungslisten der Muster um rd|ld|nd|lt|ut|ade|aid erweitert) eingearbeitet; Unit-Fälle „had heard“, „Having heard“, „will have to“ (kein Treffer), „If you would like …“ (kein Treffer), „once the access list is ready“, „He said it would be ready“.

**08.10.2026 · R5 gekürzt (Emrah: „Alles klar“ auf den Vorschlag „Ja, kürzen“).** P48 (`c1-gen` Nachschub, „Mehr davon“) wird zurückgestellt: großer geprüfter Vorrat vorhanden, KI-Aufgaben brauchen viele Sicherungen, Einsatz im Tagesplan erst mit `slotPlan`. P52 nur Wörter-Tutor (`word-ctx@1`, neue Sätze für schwache Wörter), ohne „Deine Wortgruppen“. P46, P47, P49, P50, P51, P53 bleiben. Der Fokus „Wortgruppe“ (P50) bleibt damit offen. Begonnener Zweig `claude/umbau-r5-c` ruht.
## 08.10.2026 – R5-b: Wochen-Diagnose (P49) und Wochenrückblick 3.0 (P50), Zweig `claude/umbau-r5-b`
Abweichungen vom Plan und Festlegungen (kein neuer Plan, nur Auslegung):
- **P49 Auslöser.** `diagnose@1` läuft nur (a) am Rundenende als Hintergrundaufruf (Slot `session.end`, K-9: nie Render, Timer oder Snapshot; erst nach `sampleConfirmed`, Tagesdeckel 1) und (b) auf den Knopf „Diagnose von Claude holen“ (Nutzer). Beides setzt voraus: ≥ 12 neue zugeordnete Fehler seit der letzten Diagnose (falsche Grammatikantworten mit `pat` und Fehlersätze aus eigenen Texten im 28-Tage-Fenster) und kein Ergebnis in dieser ISO-Woche. Der Knopf „höchstens einmal am Tag neu einschätzen“ (KT T5) entfällt zugunsten von „einmal je ISO-Woche, geräteübergreifend“ (K-10); nach einem Fehler gibt es „Erneut versuchen“.
- **P49 Beanspruchung (K-10).** `app/patterns.diag[]` frisch lesen, dann kooperative Sperre (`acquire`, 15 s, wie `contract/db.d.ts` für „Slot beanspruchen“ empfiehlt: ein blankes get-then-set lässt beide Seiten gewinnen) und `writer.transform` mit `claimOp` auf dem frischen Stand; nur der Schreiber des `pending`-Eintrags ruft auf (Verfall 10 Minuten). Fehler und Abbruch geben die Beanspruchung frei. Test: zwei Schreiber gleichzeitig auf derselben Datenbank → genau einer.
- **P49 Paare.** „Bestätigt“ = `cf` am Fehlersatz (setzt nur `explain-answer@2`, Schalter `tutor.explain` ist noch aus); „vom Kurs vorgegeben“ = das Kontrastpaar des Musters (`pattern.contrast.with`), wenn das Muster im Fenster mindestens 3 falsch beantwortet wurde (`n` zählt dann die falschen Antworten im ersten Muster, die Karte beschriftet das ehrlich). Wort-Verwechslungen (`[w:…]`) entfallen: es gibt keine Datenquelle.
- **P49 Kontrast-Runde.** 8 Aufgaben im Wechsel aus festen Inhalten (c1x, dann Lehrplan-Aufgaben mit `pat`, ungesehene zuerst). Der geplante Rückgriff auf `grammar-items@3` im Kontrast-Modus entfällt (die Vorlage gibt es nicht; Claude-Aufgaben kommen mit P48): hat eine Seite weniger als 3 Aufgaben, wird keine Runde angeboten und das gesagt. Dafür bekam `startGrammar` die kleine Option `tasks` (fertig gebaute Aufgaben, Kontext `xtra`, nie Pflicht).
- **P49 `[dx:<a>|<b>]`.** Die Befunde der jüngsten Diagnose (≤ 35 Tage, nicht gemeldet) gehen als Zeilen in die allgemeinen Belege von `assess@4` (nicht in die C1-Belege, die nur aus `c1:`/`chk:`/`gate:`/`place` urteilen).
- **P49 `patterns@1`.** Die automatische Woche entfällt (`maybeAutoPatterns` gelöscht, nur noch der Knopf); `patternsDue` bleibt als reine Funktion mit Test.
- **P50 Fokus.** Beide Vorschläge sind Muster (A: häufigstes Verwechslungspaar, sonst schwächstes Muster des Kapitels; B: schwächstes noch nicht sicheres Muster des Kapitels). Der Vorschlag „Wortgruppe mit den meisten Lernt“ (MO §4.9) entfällt, solange es keinen Fokus-Weg für Wortgruppen gibt (P52). Wirkung: `focusFor` liefert das Muster nur für Pläne mit `StoredPlan.at` NACH der Wahl, in der Woche der Wahl (Sonntag zählt für die kommende Woche); `slotPlan` Platz 3 und, weil `flags.slotPlan` noch aus ist, zusätzlich `focusTopic` auf dem LP2-Weg. Schalter `slotPlan` bleibt Sache der Koordination.
- **P50 Zahl und Namen.** Große Zahl aus `history[].vu` (Wochenende gegen den letzten Wert vor der Woche); ohne Vergleichswert die Zahl der neu Festen (`ff`), sonst keine Zahl. „Wort sitzt“ (S ≥ 3) ist aus `weekFacts` entfernt. Nicht gebaut aus MO §4.9: Wochenstreifen, Behaltensquote, „n Extra-Runden“ (kein Punkt der P50-Schritte).
- **P50 Lehrer-Text.** Feste Vorlage in `domain/progress/weekly3.ts` (Inhalt, kein Oberflächentext; reines Englisch), Musternamen nur die Form vor „ · “, Beispiele aus eigenen Antworten nur, wenn sie als Englisch durchgehen.

## 08.10.2026 – R5-b Korrekturrunde (data-guard, learning-scientist)
- **Roh-Durchreichen.** `diag[]` und `wf` werden aus den Roh-Einträgen geschrieben (Spread nur am eigenen Eintrag); unbekannte Felder und unlesbare Einträge bleiben. Ausnahmen (dokumentiert): abgelaufene oder fremde `pending`-Zeilen fallen weg; ältere Ergebnisse jenseits der jüngsten 12 verlieren nur ihr `out`; `wf` hat keine Obergrenze mehr.
- **Diagnose.** Leere Befundliste erlaubt (Schwelle wird nie gesenkt). Schwelle nur mit falschen Antworten; `p:`/`cf:`/`pc:`-Zeilen tragen den Wochenverlauf; die `pc`-Zeile sagt, dass keine Verwechslung belegt ist, und der Prompt verbietet die Behauptung. Aktion muss zur zitierten Evidenz passen; Aktionen mit gekürzter Belegzeile entfallen; `[dx:…]` sagt „verwechselt“ nur bei zitierter `cf:`-Zeile. Prompt bleibt unter 8 KB (Belege jetzt ≤ 4,9 KB).
- **Fokus.** Wirkt auch bei eingefrorenem Plan (`u.gt`): ein schon begonnenes Fokus-Thema rückt in der Pflichtrunde nach vorn, das Einführungsthema des Tages bleibt. Unbestätigte Paare heißen „Häufig falsch · Kontrastpaar mit …“; der Lehrer-Text behauptet dann keine Verwechslung. Vergleichswert der großen Zahl höchstens 3 Tage vor der Woche (sonst Zahl der neu Festen). Sonntags „Fokus für nächste Woche“.
- **Kontrast-Runde.** Seiten gemischt aus dem Startwert (höchstens zwei gleiche in Folge, ausgewogen), Auswahlaufgaben zuerst; unter 3 Aufgaben je Seite steht statt des Knopfs der Hinweis.


## 08.10.2026 – R5 Spur E (P52 Wörter-Tutor, P53 Lernzeit), Korrekturrunde 1
- **Kontrast zusätzlich (Stand Korrekturrunde 2):** „Welches Wort passt?“ ersetzt nie die fällige Abfrage. Er kommt als eigener Schritt direkt nach der regulären Abfrage derselben Karte, nur wenn diese richtig war, höchstens 1 je Runde. Er ändert die Planung nie: richtig gewählt → nur Protokoll; Kartenwort gewählt → Protokoll plus ein reiner Verlaufseintrag `{x: 'contrast', g: 1}` (`contrastMissOp`, zählt für „schwach“ im 14-Tage-Fenster). Kein `cardPatch`, `fsrs`/`S`/`D`/`due`/`lapses`/`stage` bleiben, die Karte wird nicht als „Nochmal“ eingereiht, keine „Wieder in …“-Zeile. Der Schritt zählt nicht zum Rundenzähler („n von gesamt“ und „+n“ bleiben).
- **Bewusst verschoben:** Falsche Freunde aus dem Fallen-Index zählen (noch) nicht als Verwechslung für den Kontrast. Verwechslung = getippte Antwort ist (beugungstolerant) das Wort einer anderen eigenen Karte. Grund: der Fallen-Index ist kein Wortpaar eigener Karten; ein Kontrast braucht zwei Karten ab Stufe 2.
- **Nicht gebaut (K3):** „Kontrast nach 2 richtigen in Folge aussetzen“. Ein richtiger Kontrast schreibt bewusst nichts in die Karte (FSRS bleibt); ohne neues Datenfeld lässt sich die Folge nicht zählen.
- **Lernzeit:** Wenn-Dann-Vorschau je Moment mit eigenen Texten; ohne Moment nur ein ruhiger Hinweis, keine Pflicht. iPhone-Anleitung in 8 Schritten (zuerst den Link in Safari kopieren).

## 11.10.2026 – Kapitel-Arbeiten (Rückmeldung 5), Emrahs Antwort „Beides wie empfohlen“
- Im Tag kommen Wiederholungen aus anderen, schon begonnenen Kapiteln vor: etwa 1 von 3 Grammatik-Aufgaben.
- Themen-Test nicht bestanden: Übung zu den schwachen Stellen, Test am nächsten Tag erneut, Link „Nächstes Thema trotzdem beginnen“; nie gesperrt.
- Plan: `docs/umbau/kapitel-plan.md`, Zweig `claude/umbau-kapitel`.
- **K0 Felder (nur ergänzend):** `app/c1.ch {n, d}` und `app/c1.chh [[n, d]]` (≤ 20), `grammar/<thema>.tt {d, c, n, ok, k, s?}`, `app/profile.plan.u.gt.ch` (1–7). `u.v`/`p.v` = 1, `u.rv` = 2. Schemas tolerant (`looseObject(...).nullish()`). Die erste Kapitelwahl löst keinen C1-Check-Tag aus (`programStartedOf`).
- **Eine Quelle:** `effectiveChapter` (`domain/c1/effective.ts`): Wahl, sonst abgeleitetes Kapitel. „Du bist hier“, „Als Nächstes“, Heute-Titel, Tagesplan, Wochenrückblick, Weg zu C1, Rollenspiel-Kapitel und Schreibwerkstatt lesen sie. Schalter `chapterRun` (Standard an; nur zusammen mit `program`).
- **Abweichungen bei der Umsetzung (K1–K5):** Zusatzfeld `tt.s` (Tag von „trotzdem weiter“, sonst wüsste der Cursor nicht, dass er weiter darf). Der Themen-Test läuft als Extra-Runde (Kontext `xtra`) ohne „Nochmal“-Teil, das Ergebnis kommt sofort; die schwachen Stellen übt die nächste Runde. Weniger als 4 passende Aufgaben: Test „in Vorbereitung“, stattdessen Übung. Im Kapitel-Modus entfällt der Wochenfokus in der Pflichtrunde (das Kapitel hat Vorrang). Die Sortierung „Kapitel-Fehlersätze zuerst“ in `selectRound` wirkt unter Regelversion 2 nicht (dort keine Fehlersätze in Schritt 2). Ein fertiges Kapitel bietet „Nächstes Kapitel“. `slotPlan` (Schalter aus) folgt der Wahl noch nicht.

## 11.10.2026 – Vokabelübungen enthalten nie Grammatik (Emrah, Sammelrunde)
- Emrahs Vorgabe (wörtlich: „Grammatik Übungen hat in Vokabel Übungen nichts zu suchen!!!! Das Ziel ist effektiv Vokabeln zu üben“): Jede Wortschatz-Runde (Wörter → „Alle fälligen“/Extra/Stapel/Anki „Aufdecken“, Heute-Schritt „Wörter wiederholen“, Pflichtrunde Wörter) enthält ausschließlich Vokabel- und Wendungskarten. Keine Fehlersätze („Fehler korrigieren“, Deutsch-Fallen-Sätze), keine Grammatikaufgaben, keine gemischten Reparatur-Runden. Fehlersätze und Grammatik laufen nur im Bereich Grammatik und in dessen eigenen Pflichtschritten.
- Anlass: Foto 18:05, „Alle fälligen: 80“ begann mit der Fehlersatz-Aufgabe „Could you give me some advice?“ (Ursache `pickDailyRepairs` in `src/features/vocab/session.ts:381-383`).
- Folge für den Bau: alle Einstiege in Vokabelrunden prüfen und `repairs` dort nie mischen; Test, der das für jeden Einstieg absichert.

## 11.10.2026 – Vokabelbereich hat Vorrang; mehr als 8.000 Wörter (Emrah)
- Emrah: „Der Vokabel-Bereich ist das Wichtigste überhaupt – ich will 8.000 Wörter lernen, mit den besten Methoden überhaupt.“ Auf die Speicherfrage (Bestand 4.500 echte Karten + Atlas vs. alle 8.000 als Karten): „Das musst du wissen. Es müssen ja sogar mehr als 8.000 Wörter sein? Jeden Tag neue Vokabeln reinladen, auch bei Bedarf. Methodik und UX müssen wirklich outstanding sein.“
- Folge: Das Ziel ist nicht mehr durch `CARD_CAP = 4500` (5.000-Dokumente-Grenze, A6 Nr. 6) begrenzt. Der Speicher wird so geplant, dass deutlich mehr als 8.000 aktive Karten möglich sind (Sammeldokumente statt ein Dokument je Wort, alte Einzeldokumente bleiben lesbar und werden ergänzend mitgenommen, Kap. 9: nichts löschen, Umstellung mit Trockenlauf), dazu laufend neue Wörter nachladen (täglich und bei Bedarf). Methodik und Bedienung gegen die besten Lernmethoden geprüft (Lernwissenschaft, Englischlehrer). Konzept und Reihenfolge nach dem Prüfbericht (Planung einmal, `docs/umbau/vokabel-plattform.md`), Umsetzung als eigenes Release mit Test-Link vor Live.

## 12.10.2026 – Aufgabenqualität generell absichern (Emrah: „das ist sehr oft so, mach dir Gedanken, wie du solche Probleme generell fixen willst“)
Verbindlich ab sofort, in `docs/umbau/arbeitsweise.md` als Prüftor übernehmen:
1. **Wächter im Programm (Q1):** Jede Vokabel-Aufgabe wird vor dem Zeigen gegen feste Regeln geprüft (Kästchen/Lücke passen zur Karte und Lösung, Lösung ist aus dem Sichtbaren ableitbar, Hinweis meint dasselbe Wort wie die Lücke, kein Verraten der Antwort, Auswahlwörter eindeutig falsch, Wortart passt, Satz sauber, keine Funktionswort-Lücke). Fällt sie durch, wird sie nicht gezeigt, sondern eine andere Aufgabenart gewählt (Rückfall bis zur Aufdeck-Karte). Eine schlechte Karte kann so keine schlechte Aufgabe mehr erzeugen.
2. **Prüfung mit echten Karten (Q2):** Vor jedem Test-Link läuft der Nutzerblick-Audit über Emrahs echte Karten (Lesezugriff, Kopie nur im Arbeitsordner, nie im Repository) über alle Aufgabentypen; Ergebnis steht im Merkzettel. Zusätzlich Bilder je Aufgabentyp mit auffälligen Karten.
3. **Strengere Annahme von KI-Inhalten (Q3):** Wortverbindungen, Beispielsätze und Auswahlwörter von Claude werden mit denselben Regeln wie in Q1 geprüft, bevor sie gespeichert werden (`accept*`-Funktionen).
4. **„Aufgabe melden“ in der App (Q4):** Ein Tipp meldet die Aufgabe (Karte, Aufgabenart, Satz, Zeit), sperrt diese Kombination sofort und legt sie gebündelt in `app/reports` ab (begrenzt); Claude liest die Meldungen beim nächsten Durchgang und behebt die Klasse an der Wurzel. Emrah braucht dann keine Bildschirmfotos mehr.
5. **Jede gemeldete Fehlerklasse bekommt einen Regel-Test** (kleine erfundene Fixtures), nie nur den Einzelfall.

## 12.10.2026 – Täglicher Aufbau: eigener Schritt für neue Wörter, Vielfalt (Emrah)
- Emrah: „Bei den täglichen Aufgaben gibt es keine dedizierte Vokabellern-Aufgabe, nur Wiederholen, Grammatik usw., und sehr ähnliche Aufgabenstellungen. Ich will täglich neue Wörter lernen oder festigen, Grammatik üben nach Lernpfad und Fehler wiederholen und/oder andere Übungsarten wie Phrasal Verbs, Idioms oder anderes.“
- Befund: `src/domain/unit/planFor.ts` hat vier Schritte (Wörter wiederholen 8 · Grammatik 7 · Satzbau 5 · Fehler korrigieren 3 Min.); neue Wörter laufen im Schritt „Wörter wiederholen“ mit. Konzept: `docs/umbau/vokabel-plattform.md` Abschnitt T.
- **Entscheidung Emrah (12.10.2026): Tagesaufbau mit 5 Schritten:** 1 Neue Wörter lernen · 2 Wörter wiederholen · 3 Grammatik nach Lernpfad · 4 Fehler wiederholen · 5 Spezial des Tages (wechselt täglich: Phrasal Verbs, Idioms, Wortfamilien, Verwechslungspaare, Hören; zählt als **Extra**, nicht als Pflicht). Etwa 30 Minuten. Schritte 1–4 sind Pflicht. Eigener Name, eigene Aufgabenstellungen und eigenes Aufgabenbild je Schritt.
- **Standard zu den drei offenen Fragen des Tagesplans (`docs/umbau/tagesaufbau.md`, 12.10.2026; gelten, bis Emrah „anders“ sagt):** (1) Satzbau und die Prüfungsübungen (Kleines Wort, Umformen, Passendes Wort, Tempo-Runde) wechseln aus der Pflicht ins Spezial des Tages (Satzbau = sechste Spezial-Art, samstags Tempo-Runde); die Grammatik-Aufgaben mischen die Prüfungsarten weiter mit. (2) Das Spezial startet erst nach Schritt 4, davor nur eine Hinweiszeile (ein großer Knopf). (3) Täglich neue Wörter auch sonntags und an kurzen Tagen (2–3 Wörter); sonntags bleibt der Wochen-Check wie heute, kein Spezial.

## 13.10.2026 – Neuer Bereich „Lesen“ (Emrah)
- Wunsch (wörtlich): „Könnte man in die App einen neuen Bereich reinbauen, ohne dass ständig Unit-Tests etc. für alles gemacht werden müssen … Ich will einen Kurs für Business Development, SaaS-Produkte, KI, Economy, Software-Architektur, Management etc. – alles, was für mich interessant ist. Evtl. noch Claude-Code-Use-Cases und ein Kurs für Claude Code … Englisch lesen, aber gegenübergestellt oder nebenbei Deutsch, falls ich etwas nicht verstehe. Einzelne Wörter, aber auch ganze Sätze. Jeden Tag mehrere Artikel lesen.“
- Entscheidungen Emrah (13.10.2026): Inhalte = **tägliche Artikel von Claude** („täglich neue Artikel, vor allem neue Themen und immer aktuell, wenn es geht; nicht tagesaktuell, aber generell die aktuelle Lage“); **eigener Reiter „Lesen“** (sechster Reiter). Nicht gewählt (später erneut fragen): fertige Kurse in der App, eigene Artikel einfügen.
- Grenzen: Die App lädt nichts aus dem Internet (A6 Nr. 8); Artikel entstehen durch Claude (`sample`, Wissensstand statt Live-Nachrichten) bzw. später per geplanter Claude-Routine mit Recherche (Machbarkeit zu prüfen). Texte von Claude werden als solche gekennzeichnet.
- Arbeitsweise (Emrahs Wunsch nach weniger Testaufwand): neuer Bereich als abgeschlossenes Modul mit eigener Ordnerstruktur, eigenem Datenpfad und eigenen Tests; Architektur-Wächter verbietet Zugriffe auf fremde Teile; beim Bauen nur Modultests + Schnellprüfung (Typprüfung, Lint, check:platform), der volle E2E-Lauf nur vor der Live-Schaltung, der Rauchtest vor jedem Test-Link. Qualitätstor Q (Aufgaben/Inhalte) und Gegenlesung `english-teacher` bleiben.
- Das Fokus-Umbau-Ergebnis „Lesen ist nicht mehr Teil der App“ (04.10.2026) wird für diesen Bereich ausdrücklich aufgehoben; Wörter und Grammatik bleiben der Kern (Vorrang Vokabelbereich bleibt).
- **Standard zu den offenen Fragen des Lesen-Plans (`docs/umbau/lesen-plan.md`, 13.10.2026; gelten, bis Emrah „anders“ sagt):** (1) Artikel entstehen auf Knopfdruck („Artikel für heute holen“, 3 Artikel, Obergrenze einstellbar), nicht automatisch beim Öffnen (spart Kontingent). (2) Standardansicht B: Englisch allein, Deutsch pro Satz auf Tipp, umschaltbar auf A (Deutsch darunter) und C (Deutsch zuerst); Lesen zählt nur als Extra, nie als Pflicht für die Serie. (3) Recherche-Routine (L7) wird erst nach dem ersten Test-Link als Machbarkeitsversuch geprüft.
- **Abweichung von Teil B 3.4 (Ordnerstruktur), bewusst:** Der Bereich „Lesen“ liegt als abgeschlossenes Modul unter `src/modules/read/` (eine Datei `shared.ts` mit den einzigen Importen von außen; Türen `index.ts` und `registry.ts`), weil `eslint.config.js` (`GONE_AREAS`) `features/read` und `domain/read` seit dem Fokus-Umbau sperrt und das Modul so ohne Eingriffe in fremde Teile testbar ist (`npm run check:read`). Architektur-Test `tests/unit/read/isolation.test.ts`.
- **Ergänzung Emrah (13.10.2026): Kurse zusätzlich + tägliche aktuelle Infos per Aufgabe.** (1) Die Kurse (Business Development, SaaS-Produkte, KI, Economy, Software-Architektur, Management, Claude Code Anwendungsfälle und Kurs) kommen zusätzlich (Paket L8 im Lesen-Plan ist Pflichtumfang, nicht optional); jede Lektion englisch mit deutscher Gegenüberstellung, Satz- und Wortebene, Schlüsselwörter und Verständnisfragen, Gegenlesung `english-teacher` und Fachprüfung. (2) „Per Aufgabe täglich aktuelle Infos reinlaufen, auch sehr interessante und begehrte Informationen“: Es gibt bereits einen **Claude-Tagesauftrag**, der abends `feed/<Datum>` (und `daily/<Datum>`) in die Datenbank schreibt (Format fest, `docs/altapp-analyse.md` §5, Auftrag Kap. 6.9). Befund 13.10.2026 (Lesezugriff auf `feed/`): 9 Dokumente vom 23.09. bis 03.10.2026, je etwa 4 Beiträge (`cat`, `title`, `source`, `url`, `gist`, `excerpt`, `chunks`, `questions`, `topic_de/en`, `why_de/en`, `task_de/en`), danach keine neuen: Der Auftrag liefert seit dem 03.10. nicht mehr. Folge: Der Bereich „Lesen“ liest `feed/` als Quelle „Meldungen des Tages“ (Format unverändert, tolerant); L7 (Recherche-Routine) ist Pflichtumfang; zu klären, warum der Auftrag stoppte und ob er wieder läuft oder von hier neu eingerichtet wird (Zustimmung Emrah nötig, ausgehende Aktion, laufende Kosten im Claude-Abo).


- **14.10.2026, Begründungen im Leser bleiben Deutsch, offen.** Die Begründung (`why`) der Prüffragen im Lesen-Leser steht in jedem Artikel auf Deutsch, auch bei englischer Oberfläche (Mischsprache im Block „Why:“). Das Schema kennt nur `why` (Lesen-Plan §2 Nr. 7). UX-Befund 6: Optional `why_en` erzeugen lassen und passend zur Oberfläche anzeigen, oder Deutsch bewusst belassen. **Offen, Emrah entscheidet**; bis dahin wird nichts geändert.

## 14.10.2026 – Wörter aktivieren, Stufe 1: Abweichung `modelTier` und Prüfergebnisse
- **`produce-check@2` bleibt auf `quick`, bewusst abweichend von Kap. 10 („Korrekturen: default“).** Grund: Wartezeit am Handy; der Satz ist kurz, die Aufgabe eng umrissen (ein Fehler, drei Schichten, festes JSON). Absicherung: Stichproben der Rückmeldungen durch den `english-teacher` vor dem Live-Gang; zeigen sie falsche Urteile oder unnatürliche C1-Fassungen, wird auf `default` umgestellt. Die Antwort bleibt durch das Schema (Zielwort in der C1-Fassung, höchstens 25 Wörter) abgesichert.
- Umgesetzt aus Gegenlesung und Lernprüfung: nur eindeutige Deutsch-Fehler-Muster sperren lokal (`BLOCKING_HINTS`), die übrigen gehen als Hinweis an Claude; Marken werden gestaffelt (1. Mal Lage + Form, ab 2. Mal Zeit, ab 3. Mal Ton) und der Ton kommt nur aus den Tönen, die in der Lage glaubwürdig sind; Tagesdeckel 4 eigene Sätze (ab 40 Überfälligen 1, ab 80 keiner); ohne Claude höchstens „Schwer“ und „ungeprüft“; ein Hinweis der Vorprüfung zählt als Hilfe.

## 14.10.2026 – Wörter aktivieren, Stufe 2: Festlegungen beim Bau
- **`activate-check@1` bleibt auf `quick`** (wie `produce-check@2`, gleiche Begründung: Wartezeit am Handy, enger Auftrag, festes JSON) und prüft **alle** neuen Aufgaben A2–A5 (auch die mit einem Zielwort); `produce-check@2` bleibt für A1 „Eigener Satz“.
- **Fehlerklasse `word_choice`** ist mit Stufe 2 dazugekommen (gemeinsamer Typ `ProduceErrType`, Anzeige „Wortwahl“); `produce-check@2` nennt sie im Prompt nicht, liest sie aber.
- **Kernwörter (A5):** Karten mit `src` lesson, seed oder pack oder mit dem Feld `core: true` (`fahrplan.ts`, `CORE_SRC`). Kein neues Pflichtfeld; wer andere Wörter als Kern führen will, setzt `core: true`.
- **Note bei Kombi-Aufgaben:** Nur die Karte der Aufgabe bekommt die Note; das Hauptzielwort entscheidet. Ist nur ein Partnerwort falsch, gilt die Aufgabe als „wrong“ im Eintrag, die Karte bekommt höchstens „Schwer“. Partnerwörter bekommen keinen Kartenzähler und keinen FSRS-Beleg, nur das Urteil im Eintrag (`ts`), das die Messung „einsatzbereit“ mitzählt.
- **`na` zählt geschaffte Aktivierungen (Note ≥ 2)**; ein Misserfolg (Note 1) wiederholt denselben Schritt frühestens nach 3 Tagen. Der Zähler ist abgeleitet: `max(na, geschaffte Aktivierungen im Verlauf)`, aus `act/…` neu berechenbar.
- **Tagesgrenze 5** ersetzt den alten Deckel (4 Tag / 2 Runde) für „Eigener Satz“: eine Zählung über `hist[].x` aller Aktivierungsarten. Ohne erreichbares Claude gibt es keine geplante Aktivierung (der Plan verlangt KI), damit nie ungeprüfte Sätze den Fahrplan voranbringen.


## 14.10.2026 – Prüfrunde zu Stufe 2 und Kursen: Festlegungen (Englischlehrer, Lernwissenschaft, Datenwächter, UX)
- **`na` steigt nur bei geprüfter Leistung ohne Hilfe (Lernwissenschaft H1).** Nicht bei abgeschriebenem Text, nicht ohne erreichbares Claude, nicht bei „falsch“, nicht nach einem Hinweis der Vorprüfung. Solche Aktivierungen bekommen im Verlauf `u: 1` (nur für den Mindestabstand, nie für den Fahrplan); `naOf` zählt sie nicht. Eine Stütze („Tipp“ bei A4) hebt `na` dagegen an (der Abruf fand statt), deckelt die Note aber auf „Schwer“.
- **Note nur nach dem Hauptwort (H2).** `activate-check` liefert zusätzlich `mainVerdict` (Urteil ohne Partnerwörter); ein Fehler nur am Partnerwort einer Kombi-Aufgabe oder Kundenmail senkt die Karte der Aufgabe nicht. Das Gesamturteil `verdict` bleibt „wrong“ und steht so im Eintrag; `ts[0]` und `v` des Eintrags folgen dem Hauptwort.
- **Tagesbudget in Satz-Einheiten (M3):** `ACT_DAY_UNITS` = 4; Kundenmail 2, Kombi-Satz 1,5, alles andere 1; bei der Planung zählt A5 mit dem Höchstwert 2. Aufholmodus (ab 40 Überfälligen): höchstens 2 Einheiten und nur A4, ab 80 keine. Ersetzt die frühere Grenze „5 Aktivierungen“.
- **Bewertungsstufe je Aufgabe (M4):** Kundenmail und Kombi-Satz (`activateCheckDeep`, gleiche Kennung `activate-check@1`, nicht eigens im Register) laufen auf `default`, weil sie bis zu 70 Wörter C1-Fassung, drei Schichten und mehrere Zielwörter beurteilen; die kurzen Aufgaben (Mini-Szene, Umformen, A4) bleiben aus Gründen der Wartezeit auf `quick` (Begründung wie bei `produce-check@2`, siehe oben).
- **Messung „einsatzbereit“ (M5):** Altersgrenze `max(60, Intervall der Karte + 7)` Tage statt fest 60; ein kleiner Fehler (Zeitform, Präposition …) bei richtig benutztem Hauptwort zählt, ein Fehler in Wortwahl, Kollokation oder falschem Freund nicht. Wörter, die im Deutschen gleich lauten (Compliance), lassen sich bei A4 nicht verdecken (M1): Eine Mini-Szene mit gezeigtem Wort ersetzt den Schritt, und die Bedingung „einmal ohne gezeigtes Wort“ entfällt für diese Karten.
- **A4: Teilerfolg und Familie (Englischlehrer A4).** Ein richtiges Ersatzwort (Synonym, Feld `alt`) statt des verdeckten Zielworts ist „Schwer“ (Wortwahl, `na` steigt nicht); ein Wort derselben Familie (postponement für postpone) zählt in der Vorprüfung und im Prompt als das Zielwort. Nach dem zweiten Fehlversuch nennt die Rückmeldung das Wort.
- **„Deutscher Impuls“ (Englischlehrer A5) – bewusst offen, Zwischenlösung:** Statt eines echten deutschen Impulssatzes je Karte (bräuchte eine eigene Erzeugung und Speicherung an der Karte) zeigt die Aufgabe jetzt „Bedeutung“ mit der Bedeutung, ohne deutsche Anführungszeichen und ohne den Wort-für-Wort-Hinweis. Die Erzeugung eines Impulssatzes bleibt ein eigenes Paket.
- **Pools (Englischlehrer A2, A7–A9, A14):** je Kundenmail die passenden Antwortziele (`goals`), 20 Mails mit deutscher Übersetzung; Textsorten bringen ihre erlaubten Rollen mit (LinkedIn nie an den Chef), Berufswörter (Kernwörter) bekommen Lagen aus dem Beruf, Rollen im Beruf sitzen beim Kunden; bei Kundenmail und Kombi-Satz wird keine Zeitform vorgegeben.
- **Sprachtreue der Kurse (Lernwissenschaft H3):** Kurslektionen tragen optional `lessonGoal_en`, `tip.why_en`, `apply.situation_en` und je Prüffrage `why_en`; die App zeigt die Sprache der Oberfläche und fällt auf Deutsch zurück. Ein `_en`-Feld in falscher Sprache wird still verworfen (nie ein Prüfungsfehler). `read-apply` bekommt `uiLang` und schreibt `why` in der Oberflächensprache; die C1-Fassung muss alle Zielwendungen behalten (M8). **Bewusste Ausnahme:** Tagesartikel (`read/d-…`, `read/r-…`) behalten ihr deutsches `why` je Prüffrage (Emrah liest Deutsch, die Artikel sind ohnehin zweisprachig 1:1); ein `why_en` an Artikeln ist möglich, wird aber nicht verlangt.
- **Kernwörter aus Kursen (N4):** Wendungen, die Emrah aus einer Kurslektion mitnimmt, bekommen auf der Karte `core: true` (Quelle bleibt `read`, damit sie nicht in das Lektionswort-Kontingent D17 fallen); der Fahrplan führt sie dadurch bis A5.
- **Tempo der Kurse (N3):** Wurde heute eine Lektion fertig, steht auf der Abschlusskarte „Für heute geschafft“ mit „Fertig für heute“ als Hauptknopf; „Lektion n schon jetzt“ ist nur ein leiser Knopf. Die Lektion ist ein Angebot in der eigenen Zeile „Kurs“, nicht mehr der zweite Hauptknopf neben dem Artikel.
- **Datenwächter:** `read/c-*` und `read/r-*` sind für die App schreibgeschützt (`isReadOnlyPath`); die Dokumentzählung von `read` zählt `read/cp` und die Lektionsdokumente im Fortschritt (die Routine-Dokumente `r-*`, höchstens etwa 45, sind nicht ableitbar und stehen im Spielraum der Grenzen 3.500/4.300); die Sicherung rechnet mit dem Lerntag (04:00) statt UTC; `applyColCharge` prüft Schema und 64 KiB vor dem Schreiben.
- **Restrisiko, nur dokumentiert (Datenwächter 1, 4, 6):** (1) Legen zwei Tabs oder Geräte im selben Moment das erste Dokument eines Monats (`act/…`) bzw. `read/cp` an, kann ein Eintrag verloren gehen; `writer.acquire` wäre die Lösung, das Zeitfenster ist sehr klein und `na` bleibt in der Karte unversehrt. (4) `deriveNa` aus `act/…` kann niedriger ausfallen als der gespeicherte Zähler (alte Einträge, verlorene Einträge): bei einer Neuberechnung nie einfach überschreiben. (6) `read/cp`-`items`, `pos` und `mine` werden ersetzt statt verschmolzen; über zwei Geräte hinweg kann ein gleichzeitiger Fortschritt im Millisekundenfenster verloren gehen.


## 15.10.2026 – Auswertung der echten Lerndaten (15.09.–15.10.): sechs Befunde (Zweig `claude/umbau-auswertung`)
Auslöser: Englischlehrer und Lernwissenschaftler haben Emrahs Daten ausgewertet. Geändert wurden nur Code, Prompts und Tests; die echte Datenbank und gespeicherte Werte bleiben unberührt (nichts gelöscht, nichts umgeschrieben, Neues nur ergänzend, `writer.transform`).
- **1. Falsche „richtige“ Fassungen.** (a) Lokale Selbstprüfung der korrigierten Fassung `fixedProblems` (`src/domain/text/correctness.ts`): Deutsch-Fehler aus `produce.ts` (nur die eindeutigen, `if_will`/`want_that`/`since_duration` sperren nicht), Subjekt-Verb (`the list … are`), a/an, falsche Freunde (Daten `src/content/falseFriends.ts`, 19 Einträge, nur eindeutige Muster sperren), Verbform nach Hilfsverb, bekannte Fehler (`look forward for`, `gut feeling` ohne Artikel, `used to driving` …). (b) Prompt-Regeln in `produce-check@2`, `activate-check@1`, `combo-check@1`, `pattern-check@1`, `sentence-clinic@1`, `roleplay-report`: alles beheben, minimal ändern, keinen falschen Freund übernehmen, US-Schreibweise, bei Zweifel `fixed` leer. (d) `withFixedGate` (`src/prompts/fixedGate.ts`): Besteht `fixed` die Prüfung nicht, ist das eine Schemaverletzung (der EINE Neuversuch, A6 Nr. 3, mit Fehlerbeschreibung); besteht auch der Neuversuch nicht (`lenient`), oder bleibt `fixed` leer, wird `fixed` geleert und `fixedUnsure: true` gesetzt; die Oberfläche sagt „noch nicht sicher geprüft“ (`awFixUnsure`) statt eine falsche Fassung zu zeigen. `saveRepairs` speichert KI-Fassungen mit eindeutigem Fehler nicht (Lehrer-Texte `teacher`/`preply`/`lesson` ungeprüft). Grenze: Die Prüfung findet nur eindeutige Muster (hohe Treffsicherheit statt Vollständigkeit); ein subtil falsches „richtig“ kann sie nicht erkennen. Der Prompt-Wechsel erhöht keine Versionsnummer (Wortlaut ergänzt, Schema abwärtskompatibel).
- **2. Bewertung.** Gleichwertige Wortpartner als Daten (`src/content/collocEquiv.ts`, `domain/srs/collocEquiv.ts`): `hold/have/run/arrange/schedule/organize/call/chair a meeting`, `meet/hit/make/beat a deadline`, `meet/hit/reach/achieve a target/goal`, `make/take/reach a decision`, `give/deliver/make/do a presentation`, `make/schedule/book/arrange an appointment` gelten in `colloc`, `colloc_gap` (nie als falscher Ablenker), in der Lückenjagd (`checkCloze`) und bei Claudes Wortpartnern (`acceptCollocations` verwirft einen gleichwertigen Ablenker) als richtig, in der Form der Lücke (held/had …). Normalisierung: Anführungszeichen/Klammern drumherum und Bindestrich-gegen-Leerzeichen ändern nichts an der Richtigkeit. Zeit und Hilfe wirken nur auf die Note (`gradeAnswer`: falsch nur durch Urteil oder Hilfe 3 = Lösung gezeigt). Britisch: gemeinsame Funktion `src/domain/text/british.ts` (`britishSpelling`, neu `toUSText`; Liste um jeopardise u. a. ergänzt); das Lesen-Modul bekommt sie über `modules/read/shared.ts` (Erlaubnisliste im Isolationstest um `text/british` erweitert). KI-Korrekturen (`fixed`, `better`) werden still nach US gewandelt (vor den anderen Prüfungen, damit „jeopardise“ das Zielwort „jeopardize“ nicht verfehlt).
- **3. Zähler.** `lapsesOf(doc)` (`domain/srs/lapses.ts`) ist die einzige Lesefunktion (Maximum aus `lapses` und `fsrs.lapses`), alle Leser nutzen sie; gespeicherte Felder werden nicht umgeschrieben. Ein Fehler am Partnerwort einer Kollokation (`colloc`/`colloc_gap` mit `colIndex ≥ 0`) zählt nur für künftige Antworten nicht als Rückfall der Hauptkarte: `lapses` und `fsrs.lapses` steigen nicht, Stabilität/Schwierigkeit/Fälligkeit der Hauptkarte bleiben, der Fehler steht weiter in `modes`/`xs`/`hist` (die schwache Abfrageart wird weiter geübt). Ausnahme: `colloc` mit Index −1 (die Wendung ist die Karte selbst) zählt wie bisher. Beim Schreiben wächst `lapses` aus dem größeren der beiden Werte.
- **4. Abfrageart und Aufstieg.** `chooseExercise` (`modes.ts`): ab Stufe 3 bekommen Auswahl-Arten `CHOICE_PENALTY` 0,3 auf die Rangzahl (kommen nur noch, wenn nichts Freieres da ist oder die Karte dort schwach ist); eine Karte ab Stufe 2, die oft erkannt, aber kaum produziert wird (`productionWeak`), bekommt zusätzlich Produktions-Arten der nächsthöheren Stufe als Kandidaten (`PRODUCTION_BOOST` 0,15). Aufstieg auf Stufe 4 und 5 nur mit mindestens zwei richtigen FREIEN Antworten (`FREE_ANSWER`: cloze, type, situation, wordfam, dictation, colloc, complete, speed, produce, act_*; nicht cloze_hint, tiles, colloc_gap, Auswahl, Aufdecken) an verschiedenen Lerntagen in den letzten 12 Verlaufseinträgen (`freeCorrectDays`, ungeprüfte Aktivierungen `u: 1` zählen nicht). Nur der Aufstieg ist strenger; nichts wird zurückgestuft. Q1-Wächter (`guard.ts`) unberührt (Wächter-Tests grün). Auswirkung: In der 60-Tage-Simulation erreichen etwas weniger Karten Stufe 4/„Fest“ (Schwellen in `varietySim.test.ts` von >5/>10 auf ≥4/≥7 gesenkt, mit Kommentar). Der Aufdecken-Modus (Emrahs gewählter Stapelmodus) wird nicht verändert.
- **5. Fehlermuster über Themen.** `auxFormErrors`/`auxFormEvent` (`domain/text/auxForm.ts`) erkennen „Verbform nach Hilfsverb“ (will worked, wouldn't missed, had sign, has been felt, have been worked, Having wrote, had choosen, catched) mit der richtigen Lösung als Gegenprobe. Das Radar zeigt sie als virtuelle Zeile `auxform` (Art `rule`, nicht im Dokument gespeichert, in Summen nicht doppelt gezählt) ganz oben mit dem Knopf „Üben“: die Übung „Verbform nach Hilfsverb“ (`content/auxForm.ts`, 5 Muster × 2 Sätze, je Runde ein Satz je Muster) läuft als Lückenjagd im strengen Modus (`ClozeItem.strict`: andere Form desselben Verbs = falsch), freiwillig, schreibt keine Karte. Die Aktion `auxform` ist bekannt (`isKnownAction`), steht aber nicht in der Liste für die KI-Einschätzung. Reparatur-Sätze auf Box 0: Ursache war Verdrängung, nicht ein Schreibfehler – die rund 24 `write`/`talk`-Sätze ohne `last` waren größtenteils seit bis zu 5 Tagen fällig, aber `dueFehlersaetze` ordnete rein nach Fälligkeit über beide Speicher, sodass die vielen älteren Einträge jeden Platz der Grenze belegten. Mit `limit` wechseln sich jetzt eigene Sätze und Grammatik-Fehlersätze ab (je Speicher nach Fälligkeit); ohne Grenze (Zählungen) bleibt „älteste zuerst“. Nicht aus den Daten prüfbar: wie viele Plätze der Plan im Schritt „Fehler korrigieren“ tatsächlich hatte (`unitStepArgs`, Standard 3). Wochenbericht: `patternsNewSafe`/`weekly3` nennen ein Muster nicht „sicher“, solange das Radar in den letzten 7 Tagen Fehler zum Thema zeigt (`radarOpenTopics`, Thema über Kennung oder Aufgaben-Schlüssel); der Bericht nennt das offene Thema stattdessen. Antwortzeiten über 60 s (`INTERRUPT_MS`) gelten als Unterbrechung: richtige Antwort = „Gut“, die Zeit geht nicht in die Note ein (Hilfe deckelt weiter).
- **6. Kleinigkeiten.** Standard für „neue Wörter pro Tag“ war bereits 5 (`normalizeNewPerDay`, `normNewPerDay`, Seed); Emrahs gespeicherte 10 bleibt unberührt, nichts zu ändern. Lapse-Quote: Sind in den letzten 7 Tagen mindestens 50 % der geübten Karten (mindestens 8) mindestens einmal durchgefallen (ohne Partnerwort-Fehler, Aufdecken, „Kenne ich“), zeigt die Einstellung „Neue Wörter pro Tag“ den Vorschlag mit Knopf (nächstkleinerer Wert, nie 0); kein stilles Überschreiben. Wörter mit `src: 'read'` ohne `core: true` bekommen in der Karten-Ansicht den Hinweis „Passt vermutlich nicht zu deinem Beruf“ (`isReadOffTopic`); Karte und Planung bleiben unverändert.
- **Offen / bewusst nicht gemacht.** (1) Die Selbstprüfung der Fassung ist nur lokal und musterbasiert; eine inhaltlich falsche, aber musterfreie Fassung der KI erkennt sie nicht. (2) Zähler `lapses` und `fsrs.lapses` stehen in alten Karten weiter auseinander; wer sie lesen will, nimmt `lapsesOf`. (3) Der Lapse-Hinweis steht nur in den Einstellungen, nicht auf „Heute“ (eine rote Linie). (4) Die Dämpfung der Grammatikwerte (Sprünge 0,16 → 0,96 an einem Tag, Befund des Lernwissenschaftlers Prüfliste 10) wurde NICHT untersucht und bleibt für den Datenwächter offen. (5) Hören und Sprechen (44 bzw. etwa 5 Abfragen) mit Shadowing an Wortschatz-Themen koppeln und die Mischung Beruf/Alltag Richtung zwei Drittel Beruf ziehen: nicht Teil dieses Auftrags. (6) `radarOpenTopics` erkennt nur Ereignisse, deren Aufgabe in den Startaufgaben steht oder deren Kategorie eine Themenkennung ist; Ereignisse mit allgemeiner Kategorie (`tense`) ohne bekannte Aufgabe zählen nicht.


## 15.10.2026 – Auswertung, zweite Runde: Befunde der drei Prüfungen (Zweig `claude/umbau-auswertung2`)
Auslöser: Englischlehrer, Lernwissenschaftler und Datenwächter haben die Auswertungs-Korrektur geprüft. Geändert wurden nur Code, Texte, Prompts und Tests; die echte Datenbank bleibt unberührt (nichts gelöscht, nichts umgeschrieben, kein neuer Pfad, keine Schema-Änderung).
- **Stau auf Stufe 3 (H1).** Solange der Aufstieg noch freie Beweise braucht (`freeCorrectDays` unter der Schwelle), stehen ab Stufe 3 immer freie Arten der Stufe 4 zur Wahl (Treffer am Partnerwort zählen als Beweis nicht, M3); gut gekonnte Stütz- und Auswahl-Arten (geglättete Trefferquote ≥ 0,6) entfallen dann, schwache bleiben (schwächste zuerst), nie so, dass nur die letzte Art übrig bleibt. Die Regel „dieselbe Art nie zweimal in Folge“ (V1) bleibt unangetastet: Mit nur einer zählenden freien Art (nur Satz) kommt sie an jedem zweiten Lerntag, also Stufe 4 am dritten Lerntag statt nie; ein Abschlag auf freie Arten wurde getestet und verworfen (der Satz wechselt dann nicht mehr, V1). `productionWeak` zählt die freien Arten aus `xs` (Karten ohne `xs` fallen auf die alten Modi zurück).
- **Partnerwort-Fehler (H2).** Es werden NUR `hist`, `modes`, `xs` und `co` geschrieben (eigenes strenges Schema `partnerMissPatchSchema`); `stage`, `fsrs`, `due`, `reps`, `last`, `lapses`, `S`, `D` bleiben stehen, damit bleibt `fsrs.last === last` erhalten. Die Hauptkarte kommt in derselben Runde nicht wieder; „Wieder in …“ zeigt die unveränderte Fälligkeit. Schutz gegen doppeltes Schreiben über den Zeitstempel im Verlauf.
- **`lapses` (Datenwächter 1):** Das gespeicherte Altfeld wird nur noch um +1 bei einem echten Rückfall erhöht (nie auf das Maximum angehoben); das Maximum aus `lapses` und `fsrs.lapses` bildet allein der Leser `lapsesOf`. **Datenwächter 2 (dokumentiert):** Mit H2 ändert ein Partnerwort-Fehler die Planung der Hauptkarte nicht mehr (kein `fsrs.last`, kein `reps`); die Karte bleibt fällig. Das ist eine bewusste Abweichung von der FSRS-Planung. Die alte Version v79 liest Karten fehlerfrei weiter.
- **Aufstieg (M1–M3, N1, N6).** Unter dem Ergebnis steht, wie viele freie Antworten an anderen Tagen noch fehlen (`awStageHold`); Stufe 5 braucht drei freie Tage (Stufe 4 zwei); ein Treffer am Partnerwort (`colloc` mit `ci` im Verlauf) ist kein freier Beleg; eine richtige Antwort nach einer Unterbrechung (> 60 s) ist Note 3, hebt die Stufe aber nicht; ein ungeprüfter eigener Satz (ohne Claude) trägt `u: 1` und zählt nicht als freier Tag. `colloc_gap` ist in der Notentabelle eine Auswahl-Art (nie „Leicht“, 9 s).
- **Lapse-Hinweis (M4).** Als Rückfall zählt nur ein Fehler bei einer Wiederholung (Karte war an einem früheren Tag schon richtig); `flip` „Nochmal“ zählt mit, Partnerwort-Fehler (`ci`) nicht. Schwelle: mindestens 25 % der Wiederholungen der letzten 7 Tage (mindestens 8 Karten und 12 Wiederholungen).
- **Reparatur (M5, M6).** `dueFehlersaetze` hat die Option `mix` getrennt von `limit` (ohne Angabe: gemischt, sobald eine Grenze gesetzt ist); der Reparatur-Durchgang mischt, entfernt Erledigtes und nimmt dann 5. Falsche Antworten der Übung „Verbform nach Hilfsverb“ werden als Fehlersatz (Quelle `pattern`) nach `app/repair` geschrieben. Die Radar-Zeile steht nach ihrer Häufigkeit (`n30`), nicht immer oben.
- **Prüfung der Fassungen (H3, A2–A4, B1–B4, C1–C3).** Fehlalarme beseitigt (Fragen mit vorangestelltem Modalverb nur in der strengen Prüfung, -ing-Nomen, `has write access`, `majority`/`rest`/`group`, Relativsätze ohne „that“, `one-off`, `Option A`, Kürzel mit Ziffern und `&`, `go-live`, `Phase I`); echte Lücken geschlossen (`a API`, `a ERP`, `an university`, `since 3 years`, `how it looks like`, `according to me`, `make a photo`). Mindestens 30 richtige Geschäftssätze sind als Test festgeschrieben und dürfen nie blockieren. Die C1-Aufwertung (`better`) läuft durch dieselbe Prüfung und wird bei Durchfall geleert (ohne Neuversuch); jeder Treffer steht im Diagnose-Protokoll (`fixedGate:selfcheck`). Prompt-Regel: „Only if no fully correct version is possible …“. Die Prompt-Liste der falschen Freunde ist nach Berufsrelevanz sortiert (die ersten 17 gehen in den Prompt, Grenze 8 KB je Vorlage), nicht absolut formuliert und um Provision/Branche/Billion/Konzern/seriös/mittlerweile/Konzept/also/selbstbewusst ergänzt. „dialogue“ bleibt in der US-Ausgabe, Namen auf -ise bleiben.
- **Gleichwertige Wortpartner (A1, A6, B6).** Die Form kommt aus dem Satz (nach to/will/Modalverb Grundform, nach have/has/had/be Partizip; sonst Grundform, wenn die Wendung so steht; sonst nur Alternativen mit gleicher Form an allen möglichen Stellen). „meeting“ ist in drei Gruppen geteilt (ansetzen, stattfinden lassen, leiten); neu: quota, set an appointment, deal, objection, agreement, costs, order.
- **Übung „Verbform nach Hilfsverb“ (B5).** 6–8 Sätze je Muster (unregelmäßige Verben, Berufsalltag); Muster „modal“ zeigt die falsche Form zum Verbessern; „been“ als Paar (Dauer und Passiv, Ausnahme im Regeltext); zum Schluss ein eigener Satz, lokal mit `auxFormErrors` (streng) geprüft, ohne Claude-Aufruf und ohne Karten-Schreiben.
- **Wochenbericht (N4).** Das Radar wird ab dem Ende der Berichtswoche gerechnet, nicht ab „jetzt“; im Grammatik-Lernweg steht bei „sicheren“ Themen mit frischen Radar-Fehlern das Zeichen „Radar zeigt noch Fehler“.
- **Bewusst offen.** (1) N2 (mittlere Zeit je Karte im Tagesplan nach einer Woche neu messen) ist eine Messaufgabe nach Einsatz, kein Code. (2) Die Selbstprüfung bleibt lokal und musterbasiert. (3) Alte Verlaufseinträge vor dieser Änderung tragen kein `ci`: ein Partnerwort-Fehler aus der Woche davor zählt im Lapse-Hinweis noch mit und ein alter Treffer am Partnerwort noch als freier Beleg.

## 19.10.2026 – Wörter und Wendungen leichter lernen, Paket WL (Zweig `claude/umbau-wl`, Plan `docs/umbau/wort-lernen-plan.md`)
Auslöser: Emrahs Rückmeldung vom 19.10.2026 und die Echtdaten-Analyse (Wendungen zäh, Satz immer gleich). Geändert wurden nur Code, Texte und Tests; gespeicherte Felder (`stage`, `S`, `D`, `due`, `hist`, `xs`, `modes`) und die Planversion (`u.v`/`p.v`, `u.rv`) bleiben unberührt, es gibt kein neues Feld und keinen neuen Pfad.
- **Mix 1:1 statt 2:1 (ändert Gesamtkonzept 3.3).** `MIX_PHRASES` ist 1: Auf eine neue Wendung folgt ein neues Wort. Der Rückstands-Sonderfall (eine Wendung je Wort bei zwei neuen am Tag) entfällt, weil 1:1 jetzt der Normalfall ist. Das Kontingent 0/2/5/10 bleibt. Höchstens zwei **lange Wendungen** (drei oder mehr Wörter, Platzhalter zählen nicht) werden je Tag neu eingeführt (`LONG_CHUNKS_PER_DAY`, die heute schon eingeführten zählen mit). Wendungen, deren Kernwort schon ein gelerntes Wort ist, kommen vor ganz neuen Wendungen derselben Korb-Stufe. Neue Wendungen **ohne Ursprungssatz werden zurückgestellt** (Kap. 15), bis ein Satz da ist; bereits begonnene Wendungen ohne Satz laufen weiter. Einen Satz aus Claude zu beschaffen ist Teil des Pakets SB.
- **Wendungen zerlegt, `chunkStage` gestrichen.** Alle fünf Stufen gelten für Wendungen; Stufe 1 ist Erkennen (Bedeutung wählen), Stufe 2 ein einzelnes Wort der Wendung als Lücke im Satz (mit Anfangsbuchstabe oder Buchstaben-Bausteinen, das Wort wechselt reihum, Kern vor Präposition), Stufe 3 die ganze Wendung mit Stütze (Anfangsbuchstabe **je Wort**, Wort-Bausteine) und `cloze` weiter als freies EINZELnes Wort (damit der Aufstieg auf Stufe 4 freie Belege hat), **ab Stufe 4 die ganze Wendung frei**. `tiles` ist für Wendungen wieder zugelassen (für Wörter bleibt es entfernt). Die Einführungskarte zeigt Kern (fett) und Rahmen (gedämpft) getrennt und die Warum-Zeile.
- **Satzrotation ab Stufe 1.** Ab der ersten Wiederholung an einem anderen Tag wechselt der Satz bei jeder Satzübung (auch Bedeutung wählen, Wort zuordnen, Hören, Aufdecken); Tag 1 bleibt der Ursprungssatz der Anker. Der Satz der letzten Antwort kommt nie noch einmal, solange es einen anderen gibt. Verlaufseinträge ohne `s` aus der Zeit davor gelten als Ursprungssatz. Abgeschnittene Ursprungssätze („…“) wechseln mit, sobald ein anderer Satz da ist. `hist` bleibt bei 12 Einträgen (die Regel braucht nur den letzten).
- **Tor.** „Schwer“ (Note 2) ist kein freier Beleg mehr (`FREE_MIN_GRADE` = 3). Jede Stufe hat am Handy mindestens zwei echte Abfrage-Familien (Test): neu ist die Art `fits` („Passt das markierte Wort in diesen Satz?“ Ja/Nein mit Begründung, Stufe 1, nur Wörter) und der Wortanfang (`cloze_hint`) schon auf Stufe 2; fehlt eine Familie, ergänzt `availableExercises` aus den Nachbarstufen. Der Gegen-Satz („Nein“) stammt aus dem Satz einer anderen Karte mit gleicher Wortart und passender Beugung; er wird nur gewählt, wenn das Kartenwort mit den Nachbarwörtern kein belegtes Paar bildet (sonst nur „passt“).

### 19.10.2026 – WL, Korrekturrunde nach Prüfung (Englischlehrer, Lernwissenschaft)
- **`fits` („Passt das Wort in diesen Satz?“) ist abgeschaltet** (`RETIRED` in `modes.ts`; Code und Texte bleiben). Grund: Die Lehrer-Probe fand etwa 54 % unbrauchbare automatische Gegen-Sätze (richtige Sätze als „Nein“, falsche Wortformen wie „informations“, „undertaked“). Die zweite Abfrage-Familie auf Stufe 1 kommt jetzt aus der Nachbarstufe (`availableExercises` ergänzt „Wort wählen“, `mc_de`). **Rückkehr später**, nur mit Gegen-Sätzen aus geprüftem Material (`gap.wrong` des Pakets, `find_trap`/`trapTask`, `cfx`-Kontraste) oder mit einer Claude-Prüfung (`quick`, `{fits, certain, why}`); nie ein falsches „Ja“ als Rückfall; nach „Nein“ immer den richtigen Satz zeigen.
- **Tor bei Wendungen (Mangel C).** Das freie Einzelwort einer Wendung hat eine eigene Art `cloze_part` (Stufe 3, eigener Verlaufsschlüssel `x`). In `freeCorrectDays(doc, extra, next)` zählt es nur für den Aufstieg auf Stufe 4 und dort für höchstens EINEN Tag; den zweiten Tag muss eine ganze Wendung liefern (`cloze` ganz, `situation` …). Für das Stufe-5-Tor zählt es nie. `chooseExercise` bietet bei Wendungen auf Stufe 3 mit offenem Tor zuerst `cloze_part` an; erst wenn ein `cloze_part`-Tag vorliegt, steht die ganze freie Lücke (`cloze`) zur Wahl und `cloze_part` entfällt. `cloze` ist bei Wendungen immer die ganze Wendung. Findet sich kein einzelnes Wort, wird `cloze_part` zu `cloze_hint` (ganze Wendung mit Stütze), nie eine Wendung ohne Satz (Kap. 15).
- **Lückenwort wechselt weiter (Mangel D).** Der Zähler ist `reps` (wächst weiter, auch wenn `hist` bei 12 Einträgen gedeckelt ist). Bekannte Wörter (gelernte Wortkarten) werden nur abgefragt, wenn es kein anderes Wort der Wendung gibt.
- **Zerlegung nach Paketangaben.** `gap.at` ist die erste Lücke; `phrasal`: Verb und Partikel sind Kern, nur eine abhängige Präposition am Ende ist fester Rahmen (erste Lücke: push back **on**, look **into**); `frame` (feste Formeln) wird nicht zerlegt („Feste Formel – genau so, Wort für Wort“), Lücken nur an Schlüsselwörtern bzw. an `gap.at`. Platzhalter einzeln erklärt (sb = jemand, sth = etwas, one’s = sein/ihr).
- **Aufdecken.** Die Kontrolle nach „Leicht“ steht nicht mehr im Ursprungssatz, sondern im Satz der Vorderseite (Tag 1) bzw. in einem dritten Satz; die Rückseite zeigt zusätzlich den Ursprungssatz (`flip-origin-anchor`). Die Prüfabfrage nach „Gut“ bleibt im Ursprungssatz.
- **Körbe.** Ist heute schon eine Wendung neu und noch kein Wort, kommt als Nächstes ein Wort, wenn eines vorrätig ist (auch wenn die Körbe vor dem C1-Paket nur Wendungen enthalten). Diagnose-Protokoll: einmal je Tag „Tor-Stau“ (Karten auf Stufe 3 mit mindestens 4 freien Versuchen, kein „Gut“) und „Satzwechsel ab Tag 2“.

## 19.10.2026 – Tutor-Engine (Konzept v3, `docs/umbau/tutor-engine-v3.md`)
- Emrah (19.10.): Claude als Zweitmeinung nur bei Unklarem (automatisch nur mit `sampleConfirmed`, sonst Knopf; Deckel `TUTOR_PER_DAY` 20); nach 3 falschen getippten Antworten leichtere Aufgaben („Kurz etwas Bekanntes, dann weiter“, Pflicht wird nie kürzer); „richtig, aber andere Form“ = geschafft ohne Strafe, Zielform schreiben zählt mit halbem Gewicht, nur anders benutzt = sofort voll; „Ich lag richtig“ zählt allein auf seinen Tipp (Liste für den Englischlehrer).
- Festgelegt: Claude stuft nie herab und bewegt nie Lernwerte; „Auch richtig“ wird vor jeder Diagnose geprüft; `wrong` aus der Diagnose nur bei `form|auxform|order|span`; kein Rückrollen von Buchungen (Buchung bei „Weiter“, späte Korrektur nur als Ausgleich ab S5); `unsure` wird weiter als `near` gebucht; gelernte Alternativen als `grammar/<topic>.fitAlt` (Objekt-Map, je Aufgabe, `by:'ai'` ohne Buchung); Opus mit hohem Aufwand für Konzept und Kern der Engine (Emrah, 19.10.).
- Scheiben: S0 „Kein falsches Falsch“ (baut auf MD auf) → S1b → S2 (Status aus einem Modell, Fortschrittsbelege) → S3 verkleinert → S4 → S5.

## 20.10.2026 – Auslieferung der Tutor-Engine: ein Link am Ende (Emrah)
- Emrah (20.10.): „Ich will keine zwei Links, ich will einen Link, wenn alles fertig ist.“ Auf Nachfrage: **die ganze Engine** (S0 bis S4 aus `docs/umbau/tutor-engine-v3.md`: Urteil/Diagnose/Rückmeldung, Lernermodell/Status, Aufgabenwahl und Mini-Lektion, Satzbank/Claude-Nachschub/Fortschrittsbelege). Erwartete Dauer 4 bis 7 Tage. Bis dahin kein weiterer Test-Link (Test-Link 9 `1792429165-59be` bleibt zum Ansehen); Zwischenstände nur als Screenshots/Berichte. Live nur nach „Ja live nehmen“.
- Reihenfolge: md-ux-Korrekturen → Engine-Kern (Opus) → Integration Urteil/Rückmeldung (S0/S1b) → Lernermodell überall (S2) → Aufgabenwahl (S3) → Satzbank/Nachschub (S4); jede Scheibe mit Prüftoren (Englischlehrer, Lernwissenschaft, Datenwächter, Gutachter Aussehen, Plattform), am Ende ein Gesamttest und ein Link.

## 20.10.2026 – KI-Lehrer im Hintergrund (E8, `docs/umbau/tutor-e8-lehrer-routine.md`)
- Emrah (20.10.): „Eine künstliche Intelligenz, die meinen Fortschritt, meine Antworten, meine Interaktionen immer prüft und die App auf mich zuschneidet.“ → E8: Claude-Routine liest einen von der App geschriebenen Auszug (`tutor/in`) und schreibt Lehrplan-Vorschläge (`tutor/p-<Tag>`, nur Routine); die App nutzt sie nur als Gewichtung innerhalb der festen Regeln (kein Lernwert, ohne Plan alles wie heute). Quarantäne für Aufgabenvorschläge 4 Wochen, Vergleichswochen, Notbremse.
- Emrah entschied: **nur zweimal pro Woche** (Kontingent schonen). Sparregel der Routine bleibt. Lockerung von v3 §1 (E8 ändert nur gedeckelte Eingaben beim Einfrieren des Tagesplans) gilt damit als von Emrah gewollt; Einrichtung der Routine erst mit dem Engine-Link, vorher Probelauf der Routine-Fähigkeiten (ArtifactData lesen/Skripte).

## 21.10.2026 – Wort-Lernen 2 („bombenfest“)
- Anlass: Emrah (21.10.): neue Wörter und Wiederholungen bleiben nicht hängen. Zwei unabhängige Opus-Gutachten (Lernforscher, Spracherwerbsforscher) → Synthese `docs/umbau/wort-fest-plan.md`.
- Entscheidung Emrah: **voller Umbau**; **Mindestzahl neuer Wörter (2/Tag) bleibt**, kein Sicherungstag mit weniger.
- Kern (Zweig `claude/umbau-wort-kern`, zusammengeführt): Pflichtrunde ohne Aufdeck-Selbsturteil (Aufdecken nur Anki-Modus/eigene Stapel); Tag 0 = Abruf 1 (Anfangsbuchstabe) + Abruf 2 (frei), „Leicht“ am Tag 0 = „Gut“; Gestern-Check; Abstands-Deckel 1/3/7/21 Tage nach freien Tagen (fällt mit „Fest“); „Fest“ braucht zusätzlich freien richtigen Abruf nach ≥21 Tagen Pause (`KERN_FROM = FEST_RULE_FROM = 2026-10-22`; alte Karten ehrlich neu eingeordnet); „Kenne ich“ zählt erst am Folgetag; Ähnlichkeits-Sperre am Einführungstag; Kennzahlen im Diagnose-Protokoll und „Messwerte dahinter“. Simulation: Fest am Tag 32 bei nur getippten Abrufen; Aufdecken/Auswahl allein erreicht nie Fest.
- Teil 2 (Zweig `claude/umbau-wort-werkstatt`): Wort-Werkstatt, Klang/„Sag es“, Berufsprofil, Fahrplan A1/A2 für Wendungen, „Sag es selbst“, Abend-Check.
- Weitere Entscheidungen 20./21.10.: Tutor-Engine live v82; Mehrwort-Markierung gebaut; Hintergrund als CSS-Radialverläufe statt 1/6-Canvas; Bausteine zeigen Plätze vorab, richtige/falsche Bausteine einzeln markiert, `chunkAlt.ts` (Gegenlesung durch english-teacher steht aus).

## 21.10.2026 – Wort-Lernen 2, Teil 2: Wort-Werkstatt (Zweig `claude/umbau-wort-werkstatt`, Plan `docs/umbau/wort-fest-plan.md`)
- **Werkstatt statt Dauerfehler-Regel.** Der Auslöser (3 freie Fehlversuche seit der letzten Werkstatt oder Fehler an 2 Lerntagen in 14 Tagen, Einführungstag zählt nie) ersetzt „Dauerfehler ab 5 Vergessen“ (`LEECH_AT`) und „Merkhilfe ab 4 Vergessen“ (`LEECH_LAPSES`). `capLeeches` begrenzt weiter auf 3 hakende Karten je Runde, jetzt nach diesem Auslöser; gekappte bleiben fällig, ihr Platz wird mit vorgezogenen Karten (`ahead`) gefüllt (Invariante in `metricsInvariants.test.ts` angepasst). Die Werkstatt ersetzt die Wiederholung (ein Eintrag, Nenner fest), höchstens 2 je Lerntag, danach 2–3 Tage Ruhe (Fälligkeit begrenzt, Stabilität/Schwierigkeit unverändert).
- **Pausieren** (ab 6 Vergessen) = Ausblenden (`hidden: true`), nichts gelöscht; eine fällige Ersatzkarte rückt nach. Gibt es keine, endet die Runde wie bei „erschöpft“ (Nenner bleibt, ehrlicher Hinweis).
- **Merkhilfe:** eigene zuerst (`mnemo.own = 1`, nie von Claude überschrieben); zwei Vorschläge über `mnemonic-options@1` (gebündelt ≤ 2 Wörter, `quick`, automatisch nur mit `sampleConfirmed` und Tutor-Bremse).
- **Hören am Handy:** Höraufgaben, sobald die Sprachausgabe bereitsteht (ändert Kap. 6 Geräte-Matrix „Hören nur mit Tastatur“). Ohne Sprachausgabe keine Höraufgabe.
- **„Sag es“** über die Diktiertaste der Tastatur, kein Mikrofon-Zugriff der App; lokale Prüfung nur auf das Zielwort, sonst ungeprüft (`u: 1`), kein Rückfall. Ab 2 freien Tagen (Barcroft-Grenze).
- **Angebote:** „Abend-Check“ (Extra-Runde, nur freier Abruf, schreibt Antworten wie jede Extra-Runde) und „Sag es selbst“ (prüft mit `activate-check@1`, speichert nichts) im Reiter Wörter, nicht im Heute-Extra-Blatt (dort höchstens 3 Zeilen).
- Berufsprofil: 5 Situationen in jeder Satzanfrage (`card-examples@4`), Satzbank-Vorprüfung `sense`/`gap` vor der Quarantäne. „Ich kenne es schon“ in der Liste wirkt wie „Kenne ich“ im Trainer (Prüffrage am nächsten Lerntag).
- Unverändert: Pflicht, Serie, Tagesziel, Planversion, FSRS-Kern, Tagesbremse, Barcroft-Grenze, mindestens 2 neue Wörter je Tag. Texte zur Gegenlesung: `docs/umbau/wort-werkstatt-pruefung.md`.

### Wort-Lernen 2: Korrekturrunde nach Lernwissenschaft, Lehrer und Datenprüfer (21.10.2026)
- **Tipp ist kein freier Beleg:** `hist[].h` speichert Tipps; Antworten mit Tipp oder ungeprüft zählen nirgends als freier Abruf (Abstands-Deckel, Status, Stufe-4-Tor, Kennzahlen).
- **„Fest“ nur mit gemessenem langen Abstand:** eigenes Feld `lg` (erster gelungener freier Abruf nach ≥ 21 Lerntagen Pause), statt Bindung an `ff`/Stichtag. Karten, die nach der alten Regel fest wurden, werden ehrlich neu eingeordnet (Statuszeile `stxFestRuleNote`).
- **Tag 2–21 frei:** ab einem freien Tag (weniger als 3) und ohne Fehler zuletzt wird frei abgefragt; Stütze/Auswahl nur nach einem Fehler. Fehler am Einführungstag sind kein Rückfall (`lapses`).
- **Werkstatt:** Abruf drei Karten nach der Infokarte (nicht sofort), bei „Nochmal“ einmal erneut drei Karten später; 2–3 Tage Ruhe nur nach gelungenem verzögertem Abruf. Schwelle: je Lerntag höchstens 2 Fehlversuche, einzelner Ein-Buchstaben-Tippfehler zählt nicht. Eigene Merkhilfe zuerst, Claudes Vorschläge zugeklappt.
- **„Sag es“:** Zielwort fehlt → nur Verlaufseintrag, keine Planänderung; gleichwertige Fassungen der Wendung zählen; deutscher Satz zählt nicht. Bei „Gut“ sagt die App ehrlich, dass nur das Zielwort geprüft ist.
- **Merkhilfen-Prompt:** echte Wortteile oder echte Klangähnlichkeit, nie erfundene Gleichklänge oder Herkunft; Werkstatt-Gegenüberstellung zeigt eine geprüfte Wortpartner-Verbindung oder die Definition, nie ein einzelnes deutsches Grundwort („nutzen → leverage“).
- **Nicht umgesetzt (KANN):** sanfte Bremse über aktive Pflicht-Minuten – sie würde die Zahl neuer Wörter im Tagesplan ändern (Tagesplan/Tagesbremse bleiben in dieser Runde unverändert); eigener Schritt bei Bedarf.

## 26.10.2026 – Masterplan 9,5
Emrah: „Beides ja“ → (1) Pflicht ~28 statt ~23 Min (Sprechen/Flüssigkeit + Input mit Lernwörtern), ändert die Entscheidung vom 04.10.; (2) Artefakt bleibt, kein Cloudflare. Ziel 9,5/10 (UI/UX, Bedienung, Intelligenz, Vielfalt, roter Faden C1). Plan: `docs/umbau/masterplan-9-5.md`. Live weiter nur nach „Ja live“.

## 27.10.2026 – Relaunch: Emrahs Entscheidungen zu Konzept 2.1 (Abschnitt 19)
Emrah: „Alles wie empfohlen“. Damit gilt:
1. Mehr-Datei-Build wird Standard (schnellerer Start).
2. Reitername „Praxis“ (Sprechen, Hören, Lesen, Kurse).
3. Handlungsfarbe A „Iris“ (in der Vorschau noch umschaltbar zum Vergleich).
4. Mission einmal pro Woche als Pflicht (~9 Min. statt Block 5 + 6), ab Stufe 5.
5. Pflicht 28 Minuten je Lerntag, nach einer Pause anteilig höchstens 20.
6. Ehrlicher Neustart der Wortzahl: „Bildest du selbst“ = nur S5, darunter „auf dem Weg: x“; Polster kommen in derselben Stufe (Kai-N N5). Lenas Veto 1 bleibt damit aufgehoben.
7. „Mein nächster Termin“: einmal pro Woche vor der ersten Sprechaufgabe, überspringbar, ohne Namen.
8. Wochenfrage zur Selbstsicherheit (1–5) am Ende des Wochenabschlusses.
9. Grenze „sicher“ für gesprochene Wendungen 15 s; nach 4 Wochen 20 s, wenn > 30 % der richtigen gesprochenen Wendungen zwischen 15 und 20 s liegen.
Zur Kenntnis genommen: Hören/Sprechen bis ~8 (kein Mikrofon), Grammatik 18–22 Wochen, Mission erst ab Stufe 5 Pflicht. Nächster Schritt: Noras Vorschau (Stufe 0) als separates Test-Artefakt ohne Fähigkeiten, Blindtest-Tor 4 von 5.

## 27.10.2026 – Relaunch: Vorschau v2 abgenommen, Fragen 15–19, Start Stufe 1
Emrah zur Vorschau v2 (`WBft3EEx7jYYv4QHdepuNm` Version 2 `1793137833-35a1`): „Ja tut es alles wie vorgeschlagen genau so bitte. Go!“ Damit gilt:
- **Blindtest bestanden** (Tor vor Stufe 1, Konzept 12.2): Die Vorschau wirkt so hochwertig wie Speak/Linear. Stufe 1 startet.
- **15.** Neue Wörter auf Abruf im Trainer nach der Pflicht, zusammen mit der Pflicht höchstens 5 je Tag; weitere Funde als „erkennst du“.
- **16.** Anki: Englisch → Deutsch mit 4 Knöpfen und echten Abständen; Deutsch → Englisch nur „Wusste ich / Wusste ich nicht“ ohne Wirkung auf den Plan.
- **17.** Abend-Check fällt weg.
- **18.** „Wörter üben“ auf Heute erst nach der Pflicht; im Reiter Wörter immer.
- **19.** Eigene Funde höchstens 1 je Tag in der Pflicht, weitere über den Trainer.
- **Offene Punkte aus Vorschau v1, wie vorgeschlagen:** Eingabetaste am iPhone darf „go/Los“ heißen (der Browser erlaubt kein „Prüfen“; „Prüfen“ steht als Knopf über der Tastatur); „Pause, später weiter“ im Menü „…“; Dunkel ist Standard; „Höhe messen“ und Startzeit misst Emrah nach Stufe 1 am iPhone (Foto der Diagnose).

## 28.10.2026 – Relaunch Stufe 1, P1 S1-TOK: Design-Entscheidungen Nora
- **Nora, 28.10.2026: Iris 0,56/0,18 statt 0,62/0,16.** Grund: weiße Knopfschrift wie in der freigegebenen Vorschau (Weiß auf Iris 0,56: 4,76:1). In Gedämpft dunkle Schrift (Kontrast): dort bleibt Iris 0,62/0,16 mit dunkler Knopfschrift (5,15:1), weil Iris 0,56 auf dem gedämpften Grund nur 2,93:1 erreicht.
- Bernstein liegt im Farbton ≥ 25° von „fast richtig“ entfernt (Bernstein 55°/52°, fast richtig 92°); Lichtfeld auf Heute aus; Überschriften ohne Großbuchstaben.

## 28.10.2026 – Relaunch: Aussehen zuerst (Teil 1c vor 1b)
Emrah nach Test-Link 1a: „Das Design und die UI/UX, die ich abgenommen habe, war eine ganz andere wie die jetzige App. Die App sieht größtenteils gleich aus.“ Befund: Stufe 1 übernahm laut Plan (§6.5) nur Tokens, Rahmen und Band; die Bildschirme der Vorschau waren erst für Stufe 2–6 mit ihrer Funktion vorgesehen. Dass „App sieht neu aus“ nur für Rahmen und Farben galt, wurde Emrah nicht klar gesagt.
Emrah wählt „Aussehen zuerst (Empfohlen)“: **Teil 1c** baut jetzt die Hauptbildschirme so, wie sie in der Vorschau `WBft3EEx7jYYv4QHdepuNm` v2 aussehen (Heute H1/L1, Übung H2/H4/H5 und L2/L3, Wörter H12/L5, Grammatik H6/L4, Praxis H13, Fortschritt H14/L8, Fragen H15, Zustände H16), mit den heutigen Funktionen und Daten. Keine erfundenen Zahlen; was es noch nicht gibt, kommt mit seiner Stufe. Danach 1b (schneller Start). P9a ist angehalten, die Arbeit liegt im Worktree `claude/umbau-s1-inhalt-a`.

## 28.10.2026 – Relaunch: Vorschau 1:1 (ersetzt „was es noch nicht gibt, kommt mit seiner Stufe“)
Emrah: „Halte dich 1:1 am Plan! Das angenommene UI/UX-Design war integraler Bestandteil!“ Damit gilt: Die abgenommene Vorschau `WBft3EEx7jYYv4QHdepuNm` v2 wird **1:1** umgesetzt, alle Bildschirme und Varianten (H1–H37, L1–L17, T, W), nicht nur die Hauptbildschirme. Kein Weglassen bis zu einer späteren Stufe: fehlende Funktionen werden als eigene Pakete mitgebaut. Erfundene Zahlen bleiben verboten; wo die Vorschau eine Beispielzahl zeigt, steht an derselben Stelle in derselben Gestaltung der echte Wert, ohne Belege die Vorschau-Variante „noch zu wenig Belege“. Jede Abweichung vom Vorschaubild ist ein Befund. Bauplan: `docs/relaunch/stufe1c-plan.md` (Pakete D1–D6b, E1–E7, F1–F5; ersetzt §6.5/§6.7 von `stufe1-plan.md`).

## 29.10.2026 – Aufgaben-Qualität zuerst nach dem Limit-Reset (Paket Q0 vor D1)
Anlass: Emrahs Fotos zu `pc-rc-k1` (LATELY: Begründung widerspricht der akzeptierten Antwort, Aufgabe nur abgeschrieben) und `art-snd-k2` (MBA: Kleinschreibung kommentarlos richtig, widersprüchliche Wortzähler, Teil A/B für zwei Wörter). Emrah: „Das sollte als allererstes nach dem Reset behoben werden.“
**Kern des Problems:** Jeder Teil wird für sich geprüft, das Zusammenspiel aus Sicht des Lernenden prüft niemand. (1) Schreib-Agenten verfassen Musterlösung, Alternativen und Begründung getrennt; die Begründung geht stillschweigend davon aus, dass die Musterlösung getippt wurde. (2) Der english-teacher liest die Aufgaben als Daten (JSON) und urteilt jedes Feld für sich: alle Felder sind richtig, der Widerspruch entsteht erst, wenn die App eine Alternative mit der Musterlösungs-Begründung zeigt. (3) Der Prüfer `scripts/grammar/validate.mjs` prüft nur die Form (Wortzahl, Schlüsselwort, Lösung ≠ Ausgangssatz wortgleich), nicht Widersprüche, Abschreiben oder Schreibung. (4) Bildschirm-Prüfer sehen feste Testaufgaben mit der Musterlösung, nie echte Aufgaben mit anderen richtigen oder falschen Antworten.
**Festlegung Q0 (vor D1):** (a) Ein „Aufgaben-Spieler“ als fester Test: jede Aufgabe wird mit Musterlösung, jeder Alternative und typischen Fehlern durch die echte Prüf- und Anzeige-Logik geschickt; geprüft werden Widerspruch Begründung↔Antwort, Abschreiben aus dem Ausgangssatz, Schreibung des Schlüsselworts, eindeutige Wortzahl; rot = kein Test-Link. (b) Code: Alternative → „Auch richtig“ mit Musterlösung, Schreibung von Abkürzungen, nur ein Wortzähler, kein Teil A/B bei kurzen Lösungen. (c) english-teacher prüft künftig die **Lernenden-Ansicht** (Musterlösung, eine Alternative, ein typischer Fehler, jeweils mit dem, was die App zeigt), nicht nur die Daten. (d) Audit aller Aufgaben mit dem Spieler, Korrekturen chargenweise mit english-teacher.

## 30.10.2026 – Überchat und Unterchats
Emrah: „Du bist ab jetzt der Überchat. Orchestriere die Aufgaben wie angewiesen in Unterchats.“ Ersetzt die Regel vom 07.10.2026 („keine neuen Kontextfenster/Cloud-Sitzungen“). Jedes Paket läuft in einem eigenen Unterchat (Cloud-Sitzung, für Emrah sichtbar) auf eigenem Zweig; nur der Überchat führt zusammen, veröffentlicht und berichtet. Ein Unterchat gleichzeitig (Kontingent), Pause bis Limit-Reset gilt weiter. Regeln: `docs/umbau/unterchats.md`; erster Auftrag nach dem Reset: `docs/umbau/auftraege/q0.md`.

## 30.10.2026 – Vokabeln zuerst, Bereiche als eigene Module
Emrah schickt einen ausführlichen Vokabel-Auftrag (`docs/umbau/auftraege/vokabel-umbau-emrah.md`): „Das Allerwichtigste ist der Vokabelbereich … Wörter werden nicht wirklich gut gelernt.“ Beobachtung: Wiederholungen willkürlich (mehrmals am Tag, dann wochenlang nicht), fast nur passives Üben mit Auswahl, kein Weg zum aktiven Benutzen. Dazu sein Vorschlag: „alle Disziplinen wie Vokabeln, Grammatik, Practice … als einzelne Apps betrachten, die in der Plattform zusammengeführt werden“; Inhalte abgestimmt und aufeinander aufbauend, aber entkoppelt.
Festlegung (Überchat):
- **Vokabeln werden ein eigenes Modul** mit eigenem Planer, eigenen Daten, Tests und eigener Simulation. Andere Bereiche lesen nur Lexem-IDs und melden Belege über eine Schnittstelle; sie planen nie selbst. Für Grammatik, Praxis und Lesen gilt dasselbe Prinzip, sobald sie umgebaut werden.
- **Emrahs Vokabel-Auftrag ist Maßstab.** Wo ältere Pläne widersprechen (Wort-Lernen 2, Konzept §3, Vokabeltrainer-Nachtrag, F1), gilt der neue Auftrag; V0 listet jeden Widerspruch.
- **Reihenfolge:** Q0 (Aufgaben-Qualität) → **V0** (Diagnose, 60-Tage-Ausgangsmessung, Marktvergleich, Plan) → Emrah bestätigt den Plan → V1–V5 haben Vorrang vor den restlichen Optik-Paketen. Während Emrah den Plan liest, läuft D1. D4 (Wörter-Bildschirm) und F1 gehen in V1–V5 auf.
- **Übertragung auf die Plattform:** KI über `claude.use("sample")` statt Cloudflare Worker, keine PWA, Verlauf in `docs/umbau/stand.md` statt `docs/verlauf.md`. Bildschirmfotos fremder Apps kommen nicht ins öffentliche Repository; Emrah sieht den Vergleich als private Seite.
- **Ergänzung 30.10.2026 (Emrah):** „Ja, kannst du [meinen Lernverlauf lesen] … aber du sollst bitte andere Anbieter richtig tiefgründig screenen und eine Synthese der besten Methoden verwirklichen und umsetzen.“ Deshalb vor V0 ein eigenes Paket **V0a Tiefen-Screening** (`docs/umbau/auftraege/v0a.md`): mindestens 14 Anbieter, je ein belegter Steckbrief (Planung, Abfrage-Leiter, Bewertung, Rückmeldung, Kontext, aktive Nutzung, Transparenz, Bildschirmablauf, Nutzerstimmen, Wirkungsbelege), Methoden-Tabelle mit Urteil, Umsetzungsliste mit Prüfung je Methode. Emrahs echter Lernverlauf wird nur lesend ausgewertet; ins Repository kommen nur Kennzahlen. Reihenfolge: Q0 → V0a → V0 → Emrahs OK → V1–V5.

## 30.10.2026 – Vokabeln: Emrahs Antworten auf die 5 Fragen aus V0a
Emrah: „alle 5 fragen ja wie empfehlung“ (Fragen und Empfehlungen in `docs/umbau/vokabeln/synthese.md` und auf seiner privaten Vergleichsseite). Festgelegt:
1. **W1 „benutzt“:** Das Wort selbst in die Lücke tippen zählt ab dem ersten Tag als aktives Benutzen. Die 3-Tage-Schwelle aus Emrahs Auftrag gilt erst für die schweren Formen ab Stufe 4.
2. **W4 „Das wusste ich eigentlich“:** Der Knopf ändert die Wertung nicht. Das Wort kommt kurz darauf in einem neuen Satz noch einmal; nur diese Antwort zählt. Damit bleibt es bei „keine Selbstbewertung außer Anki-Modus“.
3. **W2 Stufenanzeige:** 7 Stufen intern, sichtbar sind 3 Gruppen („erkennst du“, „auf dem Weg“, „bildest du selbst“) und ein Balken mit 7 Teilen.
4. **Stufe 7 „gefestigt“:** 2 eigene, geprüfte Sätze; bei Kernwörtern muss einer davon gesprochen sein (Diktat).
5. **Neue Wörter:** mindestens 2 an jedem Lerntag, auch bei viel Fälligem; darüber hinaus nach Lernzeit bis zur Einstellung (0, 2, 5, 10; Standard 5). Nur bei Einstellung 0 keine neuen Wörter.
V0 übernimmt diese Antworten in den Plan; keine erneute Frage dazu.

## 30.10.2026 – Reihenfolge: Vokabel-App zuerst, Q0 danach (ersetzt Q0 → V0)
Emrah: „Was heißt hier, dass du erst einmal die Fehler korrigierst … das ist nicht mein Hauptziel, sondern eine komplette neue Logik / Bereich / App in der Webapp für Vokabeln.“ Festlegung: Nach dem Limit-Reset startet **V0** sofort, danach ohne Umweg **V1–V5** (neues Vokabel-Modul). D1 läuft nicht parallel zum Plan-Lesen. **Q0** (Aufgaben-Qualität) und die Optik-Pakete D1 ff. folgen erst danach. Hinweis: Die Q0-Fehler (`pc-rc-k1`, `art-snd-k2`) liegen in Grammatik-/C1-Aufgaben, nicht im Wörter-Bereich; sie bleiben deshalb als Paket erhalten, aber hinter der Vokabel-App.

## 30.10.2026 – Vorschau als Untergrenze, alle Funktionen bleiben und wachsen
Emrah: „Halte dich auch 1:1 [an das neue Design] … oder mach es sogar noch deutlich besser … nicht nur Design, sondern auch die UI und die UX und die Features! Es sollen alle Features übernommen werden und sogar ausgebaut werden und neue sinnvolle Features mit eingebaut werden, ab dem Limit-Reset.“ Festlegung (ergänzt „Vorschau 1:1“ vom 28.10.2026):
- Die Vorschau `WBft3EEx7jYYv4QHdepuNm` v2 ist die **Untergrenze**. Verbesserungen an Aussehen, Bedienung und Abläufen sind erwünscht, bleiben im Stil der Vorschau und werden Emrah vor dem Bau als Bild gezeigt (Zwischenbilder).
- **Keine Funktion fällt weg.** Jedes Paket führt eine Bestandsliste der Funktionen seines Bereichs (Datei:Zeile) und sagt je Funktion: übernehmen, ausbauen oder in eine neue überführen. Neue sinnvolle Funktionen kommen dazu, belegt (Synthese, Lehrer, Lernforschung).
- Gilt ab dem Limit-Reset für jedes Paket, zuerst für die Vokabel-App (V0–V5), danach für alle anderen Bereiche. Reihenfolge bleibt: Vokabel-App zuerst.

## 31.10.2026 – Ganze Roadmap jetzt, bis zu drei Unterchats parallel
Emrah: „Starte die Arbeit jetzt schon mit dem ganzen Plan.“ / „Hast du nur einen Unterchat gestartet?! Und denkst du an die ganze Roadmap, inkl. Design, UI, UX und allem, was noch geplant war?“ Festlegung: Arbeit startet vor dem Limit-Reset. Bis zu drei Unterchats gleichzeitig, mit getrennten Dateien (ersetzt „ein Unterchat gleichzeitig“). Erste Welle: **V0** (Plan Wörter-App), **Q0** (Aufgaben-Qualität), **D1** (Design-Bausteine und Vergleichsgerüst; die neue Wörter-App baut darauf). Danach: V1–V5 (nach Emrahs OK zum Plan) parallel zu D2/D3/D5/D6a/D6b → Test-Link 7 → 1b (P9a neu, P9b, P10) → E1–E7 → F2–F5 (D4 und F1 gehen in V1–V5 auf). Gesamtübersicht: `docs/umbau/roadmap.md`.

## 31.10.2026 – Wörter-Plan: Emrahs Antworten F1–F5 (V0, `vokabeln/plan.md` §13)
Per Frage-Dialog, alle wie empfohlen: **F1** neuer Lernstand im bestehenden Wortdokument · **F2** Abend-Check, Wochen-Check, „Dieses Wort üben“ bleiben; ein heute schon geübtes Wort zählt dort nur als Übung (keine Planwirkung) · **F3** Anki-Modus wirkt nur auf die Spur „Verstehen“ · **F4** überfällige Wörter (≈ 112) beim Umstieg über 7 Lerntage verteilt · **F5** Standard-Zielzeit Wörter-Block 15 Minuten. Dazu: **V1 startet sofort** (unsichtbar: Modul, Daten, Planer, Umrechnung, Simulation); Bilder der Wörter-Bildschirme vor V3/V4 zum Absegnen.

## 31.10.2026 – Fragen an Emrah immer im Frage-Dialog
Emrah: „Bitte Fragen hier immer im Kontextfenster stellen.“ Entscheidungsfragen stellt der Überchat mit dem Frage-Dialog (antippbare Antworten, Empfehlung zuerst), nicht als Text im Bericht. Unterchats sammeln Fragen im Bericht; der Überchat stellt sie dann im Dialog.

## 31.10.2026 – Knopf-Schrift „Gedämpft“ und Erledigt-Farbe (Emrah, Frage-Dialog)
- Hauptknopf im Modus „Gedämpft“: **weiße Schrift**, Knopf dafür etwas dunkler (D1-Frage 1; Iris ca. 0,52–0,54). Umsetzung im nächsten Design-Paket (D5), Kontrast ≥ 4,5:1 prüfen.
- Erledigt (Ring, Häkchen der Woche) bleibt **Indigo wie die Vorschau**; Smaragd bleibt „richtig beantwortet“ in den Übungen.

## 31.10.2026 – Fragen nur im Hauptchat (Emrah)
Unterchats stellen Emrah keine Fragen, auch nicht in der Schlussnachricht und nie per Frage-Dialog. Offene Entscheidungen gehen mit Empfehlung in den Bericht (`offene_fragen`); der Überchat stellt sie im Hauptchat im Frage-Dialog (Pop-up). Regel 4 in `docs/umbau/unterchats.md`, außerdem in jedem Startauftrag eines Unterchats.

## 31.10.2026 – Übungsseite (D3): Regel-Karte und „Warum“ (Emrah, Frage-Dialog)
- Regel-Karte am Laptop (rechte Spalte): erscheint **erst nach dem Prüfen**, nicht schon vor der Antwort (so wie gebaut).
- Im Leitband der Übung bleibt das Wort **„Warum“** sichtbar (vierte Pflichtfrage aus Kap. 2, so wie gebaut).

## 01.11.2026 – Wörter-Planer V1: Lesart der Zielwerte (Emrah, Frage-Dialog, alle wie empfohlen)
- **Lernzeit:** Ziel „Ertrag/Haltbarkeit je Lernstunde ≥ heute“ wird ersetzt durch **„haltbare Wörter bei gleicher Lernzeit ≥ heute“**. Gemessen in V2 (mit Zeitbewertung, Lauf bei gleicher Pflichtzeit).
- **Gleichmäßigkeit:** VK der Pflichtminuten wird **ab Tag 15 bzw. beim Start mit Bestand** abgenommen (Emrah startet nie bei null).
- **14-Tage-Vorschau:** Ziel ≤ 1,5 gilt für den **Start mit Bestand**; neue Messung mit geplanten neuen Wörtern in V4 (Dashboard).

## 01.11.2026 – Keine Unterchats mehr; Paket für Paket mit Plan-OK und Test-Link (Emrah)
Emrah: „Bitte wenn die Unterchats … fertig [sind], ab jetzt nur noch von hier aus weitermachen, ich mag es nicht mit den Unterchats. Aber so, dass es trotzdem effizient ist. Evtl. öfter mal komprimieren … damit nichts an Ziel, Roadmap, was mir wichtig ist etc. [verloren geht]. Außerdem ist mir wichtig, dass wir künftig Paket für Paket arbeiten und ein Paket erst genau refinen und planen, du dann umsetzt und ich reviewe!“ Dazu im Frage-Dialog: **kurzer Plan zum OK vor dem Bau** und **Test-Link je Paket**. Festlegung:
- Die laufenden Unterchats V2, D5, VB laufen zu Ende; danach keine neuen. Der Hauptchat baut selbst und setzt nur gezielt Helfer/Prüfer ein (ersetzt die Unterchat-Regeln vom 30./31.10.).
- Ablauf je Paket: verfeinern/planen → Kurzplan an Emrah (Bild, Fragen im Pop-up) → nach OK bauen → Prüftore → Test-Link mit Klick-Anleitung → Emrahs Review → nächstes Paket. „Test-Link 7“ als Sammel-Link entfällt zugunsten von Test-Links je Paket.
- Ziel, Roadmap und Emrahs Vorgaben stehen dauerhaft in `docs/umbau/kompass.md` (nach jeder Komprimierung zuerst lesen).

## 01.11.2026 – Offene Fragen V2 und D5 (Emrah, Frage-Dialog)
- **V2 (alle wie empfohlen):** (1) wechselnde Beispielsätze bleiben, die Trefferquote wird erst nach 4 Wochen echter Antworten geprüft (getrennt nach neuem und gewohntem Satz) und dann nachgesteuert; (2) „haltbare Wörter bei gleicher Lernzeit ≥ heute“ wird **im neuen Satz** gemessen und gilt damit als erreicht; (3) die 14-Tage-Vorschau mit Bestand wird in V4 neu gemessen und ist bis dahin kein Hindernis; (4) „ohne Satz“ 27–29 % beim Start mit Bestand wird hingenommen.
- **D5:** (1) das Schloss bei späteren Kapiteln sperrt nicht („noch nicht dran“, „Kapitel vorziehen“ bleibt, wie empfohlen); (2) **Gedämpft-Hauptknopf: Fläche kräftiger, dafür dunkle Schrift** (ersetzt die Wahl „Weiß“ vom 31.10.); (3) **überall „Lehrkraft“** statt „Lehrer“/„Lehrerin“ (deutsche Oberfläche).

## 01.11.2026 – V3 freigegeben, VB-Fragen 1–3 (Emrah, Frage-Dialog, alle wie empfohlen)
- **Plan V3** (Lernkarte, Band, Sitzung, Start/Abschluss; Helfer learning-scientist, english-teacher, data-guard, ux-reviewer, platform-guard, debugger nur bei Rot; `code-review` einmal vor dem Test-Link) **so bauen**. Reihenfolge: Daten absichern → Karte/Band → Sitzung → Start/Abschluss → Prüfen → Lerntag → Test-Link.
- **Neues Wort:** erst kurz selbst versuchen, dann aufdecken; „Kenne ich schon“ mit kurzer Probe.
- **Band:** mit Buchstaben-Vergleich, Warum, 2 Wortpartnern und „Kommt wieder: …“ (etwa zwei Zeilen höher als die Vorschau).
- **Wörter-Zeit auf Heute:** Schätzung („ca. 14 Min.“), keine feste Zeit.
- VB-Fragen 4–6 (Spur „Selbst schreiben“, „Später prüfen lassen“, früher planen bei niedriger Behaltensrate) kommen mit dem Kurzplan V4.
- Emrah 01.11.: **vor jedem Paket ein Refinement** (wie, mit welchen Agenten und Skills, was es bringt, wie es aussieht) **vor** Bildern und Fragen.

## 01.11.2026 – Großpakete statt kleiner Pakete
Emrah (Wortlaut): „wo in der roadmap stehen wir .. du veröffenlichst nach jedem kleinen pups ein test link .. ich will größere pakete die geplant werden gemeinsam .. und dann der ganze rest wie wir es geplant haben schritt für schritt .. aber nicht so kleine pakete“
Frage-Dialog, beide wie empfohlen:
- **Drei Großpakete:** A Wörter-App komplett (V3+V4+V5), B Design komplett (D6a, D6b, E1–E7, F2–F5), C schneller Start (1b). Je einmal gemeinsam planen, je ein Test-Link am Ende. Ersetzt „Test-Link je Paket“ vom 01.11.
- **Zwischendurch nur bei Fragen:** Rückmeldung nur bei echten Entscheidungen (Pop-up mit Bildern), sonst durcharbeiten bis zum Test-Link.
- Kleinkorrekturen werden gesammelt und mit dem nächsten Großpaket ausgeliefert, kein eigener Test-Link.

## 01.11.2026 – Großpaket A freigegeben, VB-Fragen 4–6 (Emrah, Frage-Dialog, alle wie empfohlen)
- **Plan Großpaket A** (`docs/umbau/vokabeln/grosspaket-a.md`: V3 + V4 + V5 + Kleinkorrekturen, ein Test-Link am Ende) **so bauen**, Teil 3 (Wortauswahl, Einstufung) gehört dazu.
- **Spur heißt „Selbst schreiben“** (nicht „Benutzen“/„Aktiv“).
- **Anwenden ohne Claude:** „Später prüfen lassen“ – Text wird gespeichert, Prüfung sobald Claude verfügbar ist, bis dahin keine Planwirkung.
- **Behaltensrate deutlich unter Ziel:** junge Wörter früher planen, mit Hinweis auf die zusätzlichen Minuten je Tag.

## 01.11.2026 – Einstufung und Wörter-Mischung (Emrah, Frage-Dialog, wie empfohlen)
- **Einstufung und Mischung so bauen** wie auf den Bildern `docs/umbau/vokabeln/bilder/s3-*` (Bauplan `vokabeln/s7-bau.md`): einmaliger, freiwilliger Test (≈ 4 Min.) über Fortschritt › Wörter und Einstellungen; neue Wörter zu 30 % Wortpartner, 30 % Beruf und Business-Wendungen, 25 % eigene Funde, 15 % Häufigkeitsliste ab der Grenze. Damit ist die V5-Abnahme „Einstufung als Bild abgenickt“ erfüllt.
- **Technische Abweichung (Hauptchat):** keine `vlex`-Bündel vorerst (`plan.md` §3.6); neue Lexeme bleiben einzelne Dokumente. Grund: 196 Dokumente auf der Test-Kopie, bei 5 neuen am Tag ≈ 2,5 Jahre bis 5.000; Warnschwellen 4.000/4.500 bleiben, wird es eng, entscheidet Emrah.

## 01.11.2026 – Dateiendungen beim Speichern (Hauptchat, Befund platform-guard vor Test-Link Großpaket A)
- `downloads.save` speichert nur auf Nutzeraktion und nur zwei Formen: die **Sicherung als `.json`** und den **Anki-Export als `.csv`** (`src/features/settings/exportData.ts`, so seit Phase 0 und live). Beide Endungen erlaubt `contract/downloads.d.ts` ausdrücklich („a plain table is a `csv`“); `.csv` kann die Plattform je Ansicht abschalten (`extension_not_enabled`), das fängt `src/platform/downloads.ts` mit Protokoll und Hinweis ab. Die Prüfliste von `platform-guard` nannte bisher nur `.json` und ist entsprechend ergänzt; weitere Endungen nur mit neuer Entscheidung.

## 02.11.2026 – Frage 6b: Hinweis ab Stufe 5 und „Wort zeigen“ (Emrah, Pop-up)
Frage: Ab Stufe 5 zeigt die Lernkarte statt der englischen Grundform nur einen deutschen Hinweis; „Wort zeigen“ zählt dann höchstens als „schwer“ (Hard), damit das Wort bald wiederkommt.
Antwort Emrah: **„Ja, so machen (Empfehlung)“.** Umsetzung ohne eigenen Test-Link, Auslieferung mit dem nächsten Großpaket.

## 02.11.2026 – Test-Link v79 sofort live
Frage: „Soll ich so vorgehen … (Wörter-App von selbst an, 6b, Korrekturen, dann Test-Link und live)?“ Emrahs Wahl: **„Test-Link 79 sofort live“** (vorher: „ich will endlich eine fertige App haben .. dann kann ich dir feedback geben und dann überlegen wir was wir wie neu entwickeln“). Umgesetzt: Live `JLL8…` v87 `1793608303-a6a8`, Rückweg v86 `1793087421-695a`.

## 02.11.2026 – Wörter-App von selbst an, ohne Datei-Sicherung
Emrah: **„warum machst du es so komplex? schalte doch die neue wörter app einfach live warum muss ich da noch manuell was machen in der app???“** und **„tust du over managen / testen???“**. Umsetzung: Profil ohne `vcfg` → beim Start einmal `autoEnable` (dieselben Wächter wie von Hand: Profil gültig, nichts gekappt, Sperre); ohne Datei-Sicherung, weil die Umrechnung nur ergänzt (`lex`, Verlauf, Marke) und alte Felder stehen bleiben; keine Doppel-Zusammenlegung. Vorhandenes `vcfg` (auch Rückweg `mod 0`) bleibt unangetastet. Reiter Wörter zeigt bei eingeschalteter Wörter-App die neue Startseite (ein Knopf). Prüfung bewusst schlank: Typprüfung, Lint, Unit-Tests, Bau, Plattform/Budget, betroffene E2E statt Gesamtlauf.

## 02.11.2026 – Nach der Wörter-App: Grammatik + Wiederholen neu, gleich im neuen Design
Korrektur 02.11.2026: Eine Frage „Was soll als Nächstes neu gebaut werden?“ wurde Emrah **nie gestellt**; die frühere Angabe „Beides zusammen“ war nicht belegt und ist gestrichen. Belegt sind nur Emrahs Worte: „grammer übungen oder wiederholen übungen hatten sehr oft fehlher auch das sollte überarbeitet werden“ und „die ganze Logik von der app und aufbau und ui und ux etc alles sollte überarbeitet werden“. Wie und in welcher Reihenfolge, entscheidet Emrah nach dem UX-Neuanfang-Vorschlag.

## 02.11.2026 – UX-Neuanfang: vier Entscheidungen (Emrah, Pop-up nach dem Vorschlag `UqL1HPFnwWmyFoJgfyT6mH`)
Grundlage: `docs/relaunch/ux-neuanfang.md` (sechs Spezialisten, Synthese A–D).
1. **Bedienung sofort reparieren**, ohne auf die Vorschau zu warten (Cursor frei, sofort tippbereit, Claude-Knopf immer sichtbar): **„Ja, sofort (Empfehlung)“**.
2. **Tagesplan:** **„3 Schritte, ca. 22 Min. (Empfehlung)“** – Wörter → Grammatik → Anwenden; Satzbau und Sprechen freiwillig.
3. **Wörter-Runde:** Emrah wörtlich: **„kommt drauf an was ich einstelle als lernziel in der app?? aber mindestens 10 Minuten und immer 40 % vom tagesziel!“** → Länge der Wörter-Runde = max(10 Min., 40 % des eingestellten Tagesziels); Rest kommt am nächsten Tag, freiwillig „Noch 5“.
4. **Laptop:** **„Vollbild, rechts Claude (Empfehlung)“** – Übung groß in der Mitte, Seitenleiste ausgeblendet, rechts nur Erklärung und Claude.
Weiter: klickbare Vorschau (eigenes Artefakt, erfundene Daten) → Emrahs OK → B+C+D einbauen, ein Test-Link.

## 02.11.2026 – Vorschau UX-Neuanfang freigegeben (Emrah, Pop-up)
Vorschau `5Zwv5noCiNwzrzzfQsfzXy` v1 `1793616118-d40f`. Frage „Du hast die Vorschau ausprobiert. Wie geht es weiter?“ → **„Passt, so einbauen (Empfehlung)“**. Umsetzung B (Design-System), C (Tagesweg 3 Schritte), D (Rückmeldung/Aufgabenqualität) in die echte App; ein Test-Link am Ende; live erst nach „Ja live nehmen“.

## 02.11.2026 – Erklärung ohne Tippen (Emrah, Nachricht)
Wortlaut: „achtung .. ich will nicht immer auf claude hilfe tippen der hilfe button muss auch so sichtbar sein?“ Umsetzung: Nach jedem Prüfen erscheinen Warum und Merke von selbst (auch bei richtig); bei falscher Antwort lädt Claudes Erklärung zur eigenen Antwort automatisch (wenn Claude verfügbar). Der Knopf „Claude erklärt“ ist in jeder Übung vor und nach dem Prüfen sichtbar beschriftet (Handy oben rechts, Laptop rechte Spalte offen), nie im Menü.

## 02.11.2026 – Vier Reiter, Praxis unter Heute (Emrah, Pop-up)
Frage „In der Vorschau hat die untere Leiste 4 Reiter … In der App gibt es heute noch einen 5. Reiter „Praxis“ … Wie soll ich das einbauen?“ → **„4 Reiter, Praxis unter Heute (Empfehlung)“**. Umsetzung (UX-Neuanfang B): Reiter Heute · Wörter · Grammatik · Fortschritt; „Praxis“ (Lesen, Sprechen, Satzbau, Schreiben, Kurse) ist eine Seite auf dem Stapel von Heute, erreichbar über Heute › Freiwillig › „Praxis: alles zum Üben“ (am Laptop ab 1280 px in der Kontextspalte). Die aufklappbaren Unterpunkte Sprechen/Hören/Lesen in der Seitenleiste entfallen; Lesen und Sprechen stehen auf der Praxis-Seite auf allen Breiten. Nichts geht verloren.

### 02.11.2026 – Schnell-Modus beim Prüfen (Emrah, Pop-up)
Emrah: „nach meinem gefühl tust du extrem viel zeit in testen verbrauchen statt am ende einmal zu testen?“ → Wahl „Schnell-Modus (Empfehlung)“:
- Während des Bauens nur schnelle Prüfungen (Typprüfung, Lint, betroffene Unit-Tests, `verify:fast`).
- Der volle Klicktest (E2E) bzw. `npm run verify` läuft **genau einmal am Ende**, direkt vor dem Test-Link (Live bleibt hinter grünem verify).
- Prüfer (ux-reviewer, learning-scientist, data-guard, platform-guard, english-teacher) **einmal** je Großpaket, nur bei großen Änderungen; Nachprüfung nur bei echten Blockern.
- Tests, die noch das alte Design erwarten, werden gebündelt aufgeräumt statt einzeln.
Zum laufenden Stand: Test-Link nach dem bereits laufenden Endtest.

## 02.11.2026 – Großpaket G: vier Entscheidungen (Emrah, Pop-up nach dem Refinement `docs/umbau/grammatik/grosspaket-g.md`)
1. „Viele Grammatik-Aufgaben sind noch nicht geprüft. Was soll die App am Anfang zeigen?“ → **„Alle wie bisher“** (nicht die Empfehlung). Umsetzung: Alle Aufgaben bleiben im Angebot; die Prüfung G1 repariert oder entfernt kaputte Aufgaben fortlaufend. Ungeprüfte ruhen **nicht**.
2. „Wie sollen deine eigenen Fehler (aus Grammatik und Anwenden) zurückkommen?“ → **„Fest im Grammatik-Schritt (Empfehlung)“**: bis zu 3 fällige Fehlersätze (auch `app/repair`) am Anfang der Grammatik-Runde, der Schritt wird nicht länger.
3. „Wie soll die neue Grammatik eingeschaltet werden?“ → **„Wie bei Wörtern (Empfehlung)“**: auf dem Test-Link gleich an, alter Weg bleibt als Rückweg im Hintergrund, live nach Emrahs OK.
4. „Wie soll der Grammatik-Reiter aufgebaut sein?“ → **„Ein Weg durch die Themen (Empfehlung)“**: Themen in fester Reihenfolge (Kapitel-Weg), Stand sichtbar (sitzt / jetzt dran / als Nächstes), darunter die Fehlersätze an einem Ort.

## 03.11.2026 – Großpaket B: vier Entscheidungen (Emrah, Pop-up nach dem Refinement `docs/umbau/design/grosspaket-b.md`)
1. „Sollen dabei auch kleine neue Funktionen dazukommen?“ → **„Dazu kleine Neue“** (nicht die Empfehlung): Urlaub ankündigen, Ruhetag selbst wählen, „kurzer Tag“, Seite „So funktioniert’s“ (Schritt B10). Große Neufunktionen (Missionen, Termin, Hör-Kurs, Schreibtag) nicht.
2. „Was soll oben rechts auf jedem der 4 Reiter stehen?“ → **„Übersetzer · Claude · Zahnrad“ (Empfehlung)**.
3. „Was soll mit den alten Abläufen passieren?“ → **„Notbremse behalten“ (Empfehlung)**: kein Knopf führt mehr hin, Rückweg über Schalter in den Einstellungen.
4. „Reihenfolge B und C?“ → **„Erst B, dann C“ (Empfehlung)**.

## 03.11.2026 – Kern zuerst (Emrah: „extrem unzufrieden … die app ist nicht gebrauchbar“)
Pop-up 1: Vorgehen **„Kern zuerst“ (Empfehlung)**: Großpaket B ruht. Nur Übungskarte (Wörter, Grammatik) und Heute werden neu: große Eingabe, klare Erklärung (was falsch, was richtig, warum), neue Wörter immer mit Einführungskarte und Beispielsätzen, ehrlicher Fortschritt, gutes Layout auf großem Bildschirm. Erst Bilder, dann bauen, dann ein Test-Link. Alte App war besser bei: Wort-Erklärungen, Übersichtlichkeit, angenehmeren Übungen, Aussehen. Handy und großer Bildschirm gleich wichtig.
Pop-up 2 (nach Vorschau-Artefakt `9pdpfT8Es8nrdE3vnVeqqx`, 11 Bilder):
1. Vorschau → **„Ja, so bauen“ (Empfehlung)**.
2. Farbe → **„beides soll möglich sein“** (eigene Antwort): hell-warm (wie alte App: Creme, weiße Karten, Grün) und dunkel, beide gestaltet und in den Einstellungen wählbar.
3. Nach Fehler → **„Ja, einmal nachtippen“ (Empfehlung)**: „Weiter“ erst nach einmal richtig getipptem Wort.
4. Alte Wörter → **„Ja, einmal kurz Einführungskarte“ (Empfehlung)**: jedes übernommene Wort zeigt beim ersten Mal in der neuen App einmal die Einführungskarte, danach nie wieder.

## 03.11.2026 – Glas-Aufbau (Emrah)
Kommentar auf dem Test-Link: „dieses Grün gefällt mir nicht … schau dir das Projekt Küchenstudio SaaS Produkt an … glassy und dunkel glassy“, danach: „es ging nicht nur um Design, sondern UI/UX-Design“. Vorlage: Küchenstudio-Projekt (Repo `Saas-Product-Kitchen-Stores-on-GitHub`), Farbwelten „Glas“ (hell) und „Carbon“ (dunkel), Skizze `docs/review/glas-2026-11-02/skizze.html`, Regeln `pakete/design-handschrift/SKILL.md`.
Antworten im Frage-Dialog:
1. **Erst klickbarer Entwurf** (Heute und Übungskarte im Glas-Aufbau, hell und dunkel, Handy und Monitor), dann OK, dann Bau.
2. **Umfang zuerst: Rahmen + Heute + Übung** (Wörter und Grammatik inkl. Fehler-Erklärung); Wörter-Reiter, Grammatik-Reiter, Fortschritt folgen im selben Stil.
3. **Schrift wie Küchenstudio: Plus Jakarta Sans** für alles (Fraunces entfällt).
Farben Glas/Carbon sind schon in den Tokens (`eeb4e3c`).
**Nachtrag 03.11.2026 (Emrah zur Glas-Vorschau `LmMc6qKNttaAyKRWhuFAC5`):** „wir können es abkürzen. genau so will ich es! den white sowie dark mode wie in der datei beschrieben“ → Vorschau freigegeben (Monitor Heute + Übung), weitere Vorschau-Bilder entfallen; direkt in die App bauen: schwebende Glas-Leiste, Glas-Kopfzeile mit Kapseln, Glas-Blätter, Steingrund #C9D0D6 mit Flecken (Glas) bzw. Graphit (Carbon), Plus Jakarta Sans.
**Glas wie Küchenstudio + Weiterarbeit über Nacht (03.11.2026 abends):** Emrah: „Das sieht lange nicht so glassy aus wie meine andere App!!“ → Werte 1 : 1 aus `apps/web/src/v8/tokens/tokens.css` 3c übernommen (Blätter 52 % weiß bzw. Graphit 55 %, Angaben 84 %, helle Innenkarten, Kapseln), Ursache für unsichtbare Flecken: altes Lichtfeld `.lx-ambient` lag deckend darüber (im Glas jetzt durchsichtig). Danach Emrah: „Ne brauche keinen Test Link! Arbeite nun weiter am restlichen gesamt Plan bis morgen früh“ → kein Test-Link; Reihenfolge über Nacht: schmale Glas-Schiene wie Küchenstudio, Glas auf allen Reitern und Blättern, Kern-Restpunkte, dann Großpaket B (B2, B4–B7, B10) – kleine Commits auf `claude/umbau-fokus`, Prüfer einmal am Ende.

## 04.11.2026 – Fragen im Chat statt im Frage-Dialog
Emrah: „frag die frage hier im chat .. aber deine fragen sind meistens nicht aussagekräftig genug also ich versteh meistens nicht was genau du fragst“. Ab jetzt Fragen als Text im Chat, jede mit Beispiel aus der App, Problem, Möglichkeiten (was man danach sieht), Empfehlung mit Grund und einfacher Antwortform (A/B). Ersetzt die Regel vom 31.10.2026 (Frage-Dialog).

## 04.11.2026 – Neue Einschätzung sofort mit Hinweis (1B) und „kurzer Tag“ (2A)
- **1B:** Eine neue KI-Einschätzung erscheint sofort; auf „Fortschritt“ steht dazu ein deutlicher Hinweis „Claude hat dich am … neu eingeschätzt: Wörter jetzt B2 (vorher B2+)“. Grundlage ist der Verlauf `app/assess.hist` (vorheriger Tag), keine neue Datenstruktur. Hinweis bis 3 Tage nach der Einschätzung.
- **2A:** „Kurzer Tag“ (ca. 10 Minuten) auf Heute: nur solange an dem Tag noch nichts erledigt ist, danach steht der Tagesweg fest; höchstens zweimal je Kalenderwoche. Die Serie hält, wenn der kurze Tagesweg erledigt ist.

## 04.11.2026 – Live nehmen und Roadmap fertig programmieren
Emrah: „Ja live nehmen. Und die gesamte roadmap im Hintergrund abschließen also fertig programmieren“. Live: Stand Test-Link v86 (JLL8 Version 93). Danach Großpaket B fertig (Rest auf Test-Link), dann Großpaket C (schneller Start) und die übrigen Roadmap-Punkte ohne weiteres gemeinsames Planen; Live-Gang weiter nur nach „Ja live nehmen“.

## 04.11.2026 abends – Großpaket C live, „Plan fertigstellen“
Emrah: „Ja live nehmen und Plan fertigstellen“. Live: Stand Test-Link v88 (JLL8 Version 95 `1793821540-69ed`, Rückweg v94). „Plan fertigstellen“ heißt nach der Entscheidung vom 04.11. („die gesamte roadmap im Hintergrund abschließen also fertig programmieren“, „ohne weiteres gemeinsames Planen“): die restliche Roadmap fertig bauen – Praxis und Lesen als eigene Module (Prinzip 30.10.2026), dazu Abgleich der Live-Kommentare K1–K14. Intern ein Plan (`docs/umbau/module/plan.md`) mit Bestandsliste und architect-Prüfung, dann Bau, Prüfer einmal, ein Test-Link am Ende; live weiter nur nach „Ja live nehmen“. Emrah wird nur bei echten Fragen gefragt.

## 04.11.2026 spät – Fokus 2.0: nur Wörter, Grammatik, Anwenden, Fehler korrigieren (Emrah)
Emrah: „Bitte konzentriere dich auf Wörter und grammer sowie anwenden. Anwenden ist die aktive Nutzung von Vokabel, grammer sowie verschiedene Disziplinen wie auf Email antworten bzw. eine schreiben, Artikel zusammenfassen etc. Mehr will ich nicht mehr .. und natürlich Fehler korrigieren im tsgesplsn. Rest kann raus! Lieber weniger dafür deutlich qualitativer ab jetzt … Sprechen hören tue ich auf Preply das reicht!“
Festlegung (ersetzt den Plan „Module P/L“ vom 04.11. abends):
- **Bleibt und wird verbessert:** Wörter-App, Grammatik (inkl. Fehlersätze „Fehler korrigieren“ im Tagesplan), **Anwenden** als eigenes Modul mit Disziplinen: eigener Satz mit Wort + Regel, auf eine E-Mail antworten, eine E-Mail schreiben, einen Artikel zusammenfassen (weitere Schreib-Disziplinen nur im selben Sinn). Heute, Fortschritt (Stand von Wörtern/Grammatik/Anwenden), Einstellungen sowie die Hilfen Wort antippen und „Frag Claude“ bleiben als Werkzeuge.
- **Raus aus der Oberfläche** (nur ausblenden, Daten werden nie gelöscht, Rückweg per Schalter): Sprechen/Rollenspiel, Einwand-Training, Hören (Hörschleife, Hörübung, Diktat), Lesen-Reiter mit Kursen, Sprint, Satzbau/Lückenjagd als eigene Übungen, nbdrill-Sets, Tempo, C1-Filme und weitere Praxis-Kacheln. Der Tagesartikel dient nur noch als Material für „Artikel zusammenfassen“.
- Weniger, dafür qualitativ besser: jede verbleibende Übung wird geprüft (english-teacher, learning-scientist) und an Emrahs Kommentaren K1–K14 gemessen.
- Kurs-Routine: wird beim Live-Gang des Fokus 2.0 angehalten (nicht gelöscht).

## 04.11.2026 spät – Wörter-Tagesplan passt in die Wörter-Zeit (Emrah: „A“)
Anlass: Runde zeigte „42 von 88“ (Zählfehler: Wiederholungen derselben Karte mitgezählt – behoben mit einer Zählquelle, einzelne Wörter) und der Plan hatte 43 Wörter. Frage: Plan bis zur doppelten Wörter-Zeit (Rückstand schneller weg) oder immer in der eingestellten Zeit? Emrah: **A** – der Tagesplan passt in die eingestellte Wörter-Zeit (`BACKLOG_BUDGETS = 1`, vorher 2); Rückstand: Randwörter über die nächsten 7 Tage verteilt, Kernwörter nie verschoben (bleiben fällig, morgen zuerst). Gilt ab dem nächsten neu eingefrorenen Tagesplan.

## 05.11.2026 – Schritt 3 „Anwenden“: Zeit bleibt, Aufgabe wird kürzer (Emrah: „B“)
Frage: Die Planminuten von Schritt 3 (`dayMinutes`, bei 25 Min. Tagesziel 5 Min.) sind kürzer als eine Mail oder Zusammenfassung (`APPLY_MINUTES` 8–10). Emrah wählt **B**: Die Zeit im Tagesplan bleibt, die Aufgabe wird passend kürzer. Umsetzung `fitGoal` (`src/modules/apply/domain/kinds.ts`): Wortziel und Mindestlänge im Verhältnis Planminuten/Disziplin-Minuten, höchstens auf die Hälfte, Untergrenze 25 Wörter (Zusammenfassung 20), Zusammenfassung mindestens 3 Sätze; freies Üben behält die volle Länge. Golden-Kennzahlen (Teil A) unverändert.

## 05.11.2026 – Enter schließt die Tastatur am Touch-Gerät
Emrah: „Wenn ich auf der Tastatur auf Enter drücke an Touch-Geräten, soll sie einklappen, weil ich sonst nicht auf die Knöpfe komme.“ Umsetzung in `src/engine/HiddenInput.tsx`: am Touch-Gerät schließt Enter nach seiner Wirkung die Tastatur – in der Lücke, sobald sie gesperrt ist (Ergebnis da; beim Hinweis „noch einmal“ bleibt sie offen), in jedem einzeiligen Feld immer, in mehrzeiligen Feldern nur, wenn Enter dort Absenden ist (sonst bleibt es Zeilenumbruch). Laptop unverändert.

## 05.11.2026 – Großpaket W „Wörter-Wissen“ freigegeben; Claude-Sätze sofort zum Lesen (Emrah: „A“)
Plan `docs/umbau/wissen/plan.md` freigegeben. Von Claude ergänzte Wortpartner und Beispielsätze (automatisch geprüft) erscheinen sofort zum **Lesen** (Einführung, Ergebnis, Wortseite) mit Melde-Möglichkeit; als **Abfragesatz** erst nach der bestehenden Satzbank-Regel (`sbGate`, 4 Wochen). Reihenfolge der Großpakete: zuerst Wörter (W), danach großer Bildschirm (K14) und Ladezeiten.

## 05.11.2026 – Fragen immer im Auswahlfenster
Emrah: „Bitte Fragen immer hier als Kontextfenster stellen!“ Ab jetzt jede Frage über das Auswahlfenster (`AskUserQuestion`), nicht als Text im Chat; Aufbau wie bisher (Beispiel, Problem, Möglichkeiten, Empfehlung). Ersetzt „Fragen im Chat“ vom 04.11.2026.

## 05.11.2026 – Claude-Sätze sofort in den Abfragen („1A“), „Dein Können“ als nächstes Großpaket („2A“)
1A: Emrah: „das Wort broadly wird immer mit demselben Satz gelernt … ich lerne eigentlich den Satz“. Sätze aus `word-know@1` (vor dem Speichern geprüft, `pv` beginnt mit `word-know@`) dürfen sofort Abfragesatz sein (`sentencesOf` in `src/modules/vocab/domain/card.ts`); gemeldete (`bad`) nie; andere Claude-Sätze weiter erst nach Freigabe und 4 Wochen. Die Satzwahl (`pickSentence`) wechselt ab Tag 2 auf den am längsten nicht gezeigten Satz.
2A: Eine eigene Seite „Dein Können“ (was ich wie gut beherrsche, wie und warum das System mich einstuft) wird das nächste Großpaket, vorher gemeinsam planen.

## 05.11.2026 – Keine Einführungskarte mehr für übernommene Wörter (ersetzt K10 vom 03.11.)
Emrah: „bei den Vokabelübungen kommt so oft das Wort erst als Erklärkarte und dann eine Übung dazu … macht nur bei brandneuen Wörtern Sinn, kommt aber bei mehr als 50 % der Bestandswörter.“ Übernommene Wörter (aus der alten App) gehen beim ersten Auftauchen direkt in die Abfrage (`TEACH_MIGRATED = false` in `src/modules/vocab/ui/learnRun.ts`). Die Einführungskarte gibt es nur noch für wirklich neue Wörter.

## 05.11.2026 – Grammatik-Rückmeldung entschlackt
Emrah: „kurze Erläuterung ok, aber nicht lange – evtl. zum Aufklappen“, „die Karte erschlägt mich“. Offen steht nur die Regel; „Falle und Beispiel“ klappt auf. Bei Auswahl-Aufgaben steht die Erklärung zur eigenen Wahl nur unter der Option (kein Schritt „Was war falsch“, keine Zeile „Du: B · Richtig: D“), Claude startet dort nicht von selbst. Nach einer Wahl kein „Weiß ich nicht“ mehr. Claude erklärt auch nach „Weiß ich nicht“ (sonst ohne Erklärung). Claude-Texte werden nur noch an Satzenden gekürzt.

## 07.11.2026 – Großpaket T „Touch-Bedienung nach Richtlinien“ (Emrah: 3× „A“)
Emrah (iPad/„iPhone Duo“ hochkant, Fotos): „jedes Mal geht die Tastatur auf und man sieht nicht mehr alles … Objekte ragen aus Objekten raus … da gibt es doch bestimmt Richtlinien“. Entscheidungen:
- **Tastatur A:** Am Touch-Gerät öffnet eine Karte OHNE Tastatur; erst ein Tipp auf die Lücke öffnet sie. Dann rückt die Karte zusammen und der Hauptknopf sitzt direkt über der Tastatur (inkl. iOS-Leiste). Laptop/Tastatur-Geräte bleiben sofort tippbereit.
- **Rückmeldung A:** Nach der Antwort sofort nur Urteil, Lösung im Satz, ein Satz „Warum“, Hauptknopf. Wortkarte, weitere Beispiele und Claude-Erklärung zum Aufklappen; Claude startet erst beim Aufklappen.
- **Reihenfolge A:** Paket T vor „Dein Können“. Alle Übungskarten (Wörter, Grammatik, Anwenden) nach einer Prüfliste aus Apple HIG, Material 3 und Nielsen Norman umbauen; ein Test-Link am Ende.
- Mit drin: Übungssätze mit Lücke/Hinweis („He ? (feel) tired lately.“) werden nie Abfragesatz; beim Speichern aus einer Übung wird der vollständige Satz genommen.
Plan: `docs/umbau/touch/plan.md`.

## 07.11.2026 – Tageszeit einhalten: echte Zeit + Zeitdeckel; Schreibaufgabe nach Anwenden (Emrah: „A“, „A“)
Emrah: „Ich habe als Tageszeit 25 min, aber nur der erste Teil dauert schon 30 min – 35 Wörter plus ein Text schreiben.“ Ursache: Der Wörter-Plan rechnet mit den Startwerten `DEFAULT_FORM_MS` (Lücke 14 s), echte Zeiten wurden nie gemessen (kein `vmod/stats`). Mit Rückmeldung, Nachtippen und Wiederholung braucht Emrah eher 40–50 s je Wort. Heute: 37 Wörter in einem 10-Minuten-Plan.
- **Zeit A:**
  - Die App misst die echte Zeit je Karte (Anzeige bis „Weiter“, mit Rückmeldung und Wiederholung) und plant damit.
  - Bis genug Messwerte da sind, gelten realistische Startwerte.
  - Zusätzlich endet die Wörter-Pflichtrunde spätestens nach ihren Minuten mit „Fertig für heute“. Was offen bleibt, kommt morgen (die gefährdetsten zuerst).
- **Text A:** Die Schreibaufgabe mit mehreren Wörtern (`transfer`, 3–5 Wörter, „Text“) gehört nicht mehr in den Wörter-Teil, sondern zu Schritt 3 „Anwenden“ (Anwenden › Frei üben › „Text mit deinen Wörtern“, Runde `use`). Der eigene Satz zu EINEM Wort (`own`, Stufe 5/6) bleibt eine normale Wort-Abfrage.
- **Prüfweise (Emrah 07.11.):** Bei UI/UX-Änderungen keine komplette Testsuite je Schritt. Die Übungsseite ist ein gemeinsamer Rahmen (`ExerciseShell`); Änderungen dort wirken überall. Geprüft wird mit einer schnellen Stichprobe (`npm run test:ui`: wenige typische Karten, iPad und iPhone, automatische Regeln aus der Prüfliste). Die volle Suite läuft nur vor dem Live-Gang.

## 08.11.2026 – Neustart Lernkern (Emrah)
- Emrah: „Ich will dedizierte Grammatik Übungen wie aus einem Buch und einen dedizierten Vokabel Trainer wie es andere Apps machen mit verschiedenen Stufen“ und „Ich bin ein Mensch der anwenden muss um zu lernen nicht nur lesen“. Leitvorgabe für alle weiteren Pakete.
- Keine Einzelfixes mehr ohne Bezug zum Neustart. Bestandsaufnahme und Planvorschlag liegen als private Seite vor (Artefakt `LGZ4jU3z3tWpKUhCbzQ8BV`, enthält echte Lerndaten und kommt deshalb nicht ins Repository). Der Plan wartet auf Emrahs OK.
- 08.11.2026 (Emrah zur Musterseite): „Nein, ich will nicht bei jedem Wort einen Satz schreiben müssen, dann ist mein Tempo zu langsam.“ → Vokabeltrainer: pro Wort nur das Wort in die Lücke (Auswahl → mit Hilfe → frei → fest). Eigene Sätze nur im Block Anwenden.
- 08.11.2026 (Emrah: „Die App ist zu dünn in Funktionen und Features und Lernmethodik“) – Auswahl im Fenster:
  - Vorbilder Vokabeltrainer: **Anki, Babbel, Quizlet**.
  - Übungsarten Wörter: **Hören + Schreiben (Diktat), Spiele (Zuordnen, Schnellrunde, Karteikarten), Wortwissen (Wortfamilie, Wortpartner, Synonyme/Gegenteile, beide Richtungen)**. Sprechen nicht gewählt.
  - Funktionen: **Wortliste (Suche, Filter, eigene Wörter, Wortseite), Themen-Stapel mit Fortschritt, Statistik + Prognose, Runde selbst wählen (neu, Wiederholung, schwierig, 5 Minuten, Thema)**.
  - Grammatik: **Buch-Kapitel (wie English Grammar in Use), viele Übungsarten, Fehlerheft**. Einstufung/Tests nicht gewählt.

## 08.11.2026 abends – Jetzige App verbessern statt Neubau; Erklärungen, Wörter-Tempo, Grammatik-Buch (Emrah)
- Emrah zur Neubau-Vorschau: „Die jetzige App ist besser … Vergiss es“. Die bestehende App bleibt die Grundlage; `docs/umbau/neustart/plan.md` ist nur noch Ideensammlung.
- **Erklärungen A:** Bei falscher Antwort steht „Du: X → richtig: Y“, EIN Satz, warum genau diese Antwort nicht passt, und „Gleich nochmal“ mit einem neuen Satz. Die allgemeine Regel kommt nur auf Tipp. Zuerst Grammatik (E1, Claude-Vorlage `mistake-why@1`), danach Wörter.
- Emrah: „Bitte alles verbessern? Auch Pace Vokabel learning. Gezielte Grammatik Übungen wie im Buch wo man dann auch ne Klausur schreibt.“ Auswahl im Fenster:
  - **Wörter-Tempo A:** 10 neue Wörter pro Tag, auch an Tagen mit vielen Wiederholungen. Wörter bekommen dafür mehr Tageszeit (etwa 15–20 statt 10 Minuten).
  - **Buch A:** Grammatik-Buch mit Kapitel → Lektion → Regel-Seite, Übung A (Form bilden), B (Unterscheiden), C (Umformen/Fehler), Lektionstest. Am Kapitelende eine Klausur. Du wählst selbst; der Tagesplan schlägt die nächste Seite vor, Fehler-Wiederholung läuft nebenbei weiter.
  - **Klausur A:** etwa 20 Aufgaben, ohne Hilfe und ohne Claude, Bewertung als Schulnote 1–6 plus Prozent. Bestanden ab Note 3 (70 %). Schwache Lektionen werden zum Nachüben markiert; danach jeder Fehler mit Erklärung.
  - **Testen A:** Die Fehler-Karte (E1) kommt sofort auf einen eigenen Test-Link. Das große Paket folgt mit eigenem Test-Link.
- 08.11.2026 (Emrah, Auswahlfenster): **Tageszeit A:** Tagesziel 35 Minuten (Wörter 21, Grammatik 9, Anwenden 5), damit 10 neue Wörter am Tag tragbar sind. Simulation: mit nur 15 Wörter-Minuten fiele das Behalten auf etwa 67 %, mit 21 bleibt es bei etwa 79 %. Wörter bekommen 60 % der Tageszeit. Das Tagesziel stellt Emrah selbst ein (35 ist neu wählbar).
- 08.11.2026 Prüfer-Nachgang (learning-scientist, data-guard, english-teacher) zum Großpaket Buch + Tempo:
  - **Wörter-Bremse:** Unter 20 Wörter-Minuten kommen höchstens 5 neue Wörter. Laut Simulation fiele das Behalten sonst auf etwa 66 %. Die 10 neuen gelten mit Tagesziel 35 (21 Minuten). Standard `newPerDay` 10 ist eine bewusste Abweichung von Kap. 5 (Standard 5), weil Emrah es gewählt hat.
  - **Buch als Grammatik-Schritt:** Fällige Fehlersätze stehen hinter der Übungsseite als Wiederholung und zählen nicht ins Seitenergebnis. Im Lektionstest und in der Klausur gibt es keine.
  - **Lektionstest und Klausur:** zuerst Aufgaben, die in den Übungen nicht vorkamen. Der Lektionstest wird erst am nächsten Lerntag nach der Übung vorgeschlagen. Nach einer nicht bestandenen Klausur kommen zuerst die schwachen Lektionen neu getestet, dann die Klausur.
  - **Klausur-Fehlerliste:** Sie erklärt die eigene falsche Antwort (`why.wrong`), sonst die Lösung.
  - **Speichern im Buch:** Nur die eine Seite wird geschrieben, damit zwei Geräte sich nicht überschreiben. Ein fehlgeschlagenes Speichern wird einmal wiederholt.
- 09.11.2026 (Emrah, nach Live v104): „Was sind denn die nächsten Schritte, dass die App endlich super intelligent wird mit Pace Vokabel lernen und Grammar lernen und anwenden?“ Auswahl im Fenster (Großpaket **I „Intelligente App“**, Plan `docs/umbau/intelligenz/plan.md`):
  - **Wörter-Tempo A:** Die Zahl neuer Wörter stellt sich nach dem Behalten selbst ein (gut behalten → mehr, bis 15; schlecht → weniger, mindestens 5), mit einem Satz Begründung. Die Bremse unter 20 Wörter-Minuten bleibt.
  - **Fehler-Gedächtnis A:** Jeder Grammatik-Fehler kommt nach 1, 3 und 7 Tagen mit einem NEUEN Satz zur gleichen Regel zurück. Behoben erst nach dreimal richtig ohne Hilfe. Buch-Lektionstests kommen nach einigen Wochen von selbst wieder.
  - **Anwenden A:** Die Wörter von heute tauchen in den Grammatik-Sätzen auf. Täglich 2 kurze eigene Sätze mit einem neuen Wort + dem Grammatik-Thema des Tages, passend zum Beruf. Claude prüft nur Zielwort und Muster (ca. 3 Minuten).
  - **Ablauf A:** zwei Teile. I1 = Messen + Wörter-Tempo + Fehler-Gedächtnis → Test-Link. I2 = Anwenden + Wochenbild in Worten → Test-Link. Davor die Reste aus Buch + Tempo (Fehlerkarte K4/K5, „Weiter“ mit Ziel, Warum ohne „a/b“, Heute-Sprung prüfen).
- 09.11.2026 (Emrah, nach dem Plan zu Großpaket I): „Ne wir machen erst einmal gar nichts mehr .. ich werde dir einfach immer wieder Kommentare hinterlassen .. dann machen wir uns insgesamt Gedanken in 1–2 Wochen und überlegen uns einen Plan .. bis dahin sollte der Stand jetzt bleiben.“ → **Pause:** kein Bau, kein Test-Link, keine Live-Schaltung. Live bleibt `JLL8…` v104 `1794207575-38a1`. Kommentare werden nur gesammelt (`docs/umbau/kommentare-sammlung.md`), nicht umgesetzt. In 1–2 Wochen gemeinsam einen Gesamtplan machen; Großpaket I (Plan `docs/umbau/intelligenz/plan.md`) ist bis dahin nur ein Vorschlag. I0-Korrekturen (`763e47df`) liegen im Zweig, nicht live.
- 09.11.2026 (Emrah, Ausnahme von der Pause): „Ich will, dass die Mac- oder iPhone-Stimme ersetzt wird durch den neuen Service … jetzt sofort … Punkt.“ → **Neue Stimme** (Kokoro-82M, Apache-2.0, Mischfassung fp16-Gewichte/fp32-Rechnen) ersetzt die Gerätestimme beim Vorlesen, ohne Vorbereiten von Sätzen: antippen → die neue Stimme spricht. Gerätestimme nur noch als Notlösung (Gerät ohne Unterstützung, Ladefehler). Technik `docs/umbau/stimme.md`.
  - **Ausnahme K-21/A6 Nr. 8 (bewusst):** Nur das nachgeladene Stimmen-Stück (`src/platform/voice/engine.ts`, Kennung `lx:voice-engine`) und `voice-ort.js` dürfen WebAssembly, `fetch()` und Worker enthalten. Es wird weiterhin nichts von außen geladen: Modell, Stimmen und Rechenkern liegen als Stimmen-Paket im eigenen Artefakt (`voice-manifest.json`, `voice-pNN.txt`), die Anfragen der Bibliothek an Hugging Face beantwortet eine Weiche aus dem Paket.
  - Erstes Laden ca. 210 MB (einmal je Gerät/Browser, danach aus dem Browser-Speicher, ~1 s). Ablauf: Test-Link `AXHkh6…`, live erst nach „Ja live nehmen“.
- 09.11.2026 (Emrah, Ausnahme von der Pause, Auswahl „A: jetzt bauen“): Die Kommentarfunktion von claude.ai ist „nicht gut“ → **Stift-Werkzeug** wie in seiner Küchenstudio-App ersetzt den Kommentar-Knopf. Stift am rechten Rand auf jedem Bildschirm → Stelle antippen oder Rahmen ziehen → Bild der Stelle (im Browser gezeichnet, html-to-image, MIT) + Art (Funktion/Design/Fehler) + Text → Dokument `pen/<id>` (träge Sammlung, Bild als JPEG < 180 KB). Claude Code liest `pen/*` (ArtifactData) und setzt `done`. Ausnahme in `check:platform`: nur das Bild-Stück (Kennung `lx:pen-shot`) darf `fetch()` enthalten (liest nur eigene Dateien).

## 10.11.2026 – Großpaket WT „Wörter-Trainer C1“ (Emrah: „ja“)
Plan `docs/umbau/vokabeln/grosspaket-wt.md` freigegeben mit Emrahs Idee „im Netz gibt es genug Wortlisten“: Auswahl aus freien Listen (NGSL, Business Service List, NAWL) plus Atlas; deutsche Bedeutungen automatisch mit freiem Wörterbuch (Ding/Wiktionary) gegengeprüft, nur Abweichungen an den Englisch-Lehrer; neue kurze Business-Beispielsätze von Claude mit automatischer Prüfung und Lehrer-Stichprobe statt Tatoeba. Keine geschützten Bücher. Empfehlungen angenommen: 50 Wörter/Tag (Einstellung 30/40/50/60), Bekanntes aussortieren (Kontrolle nach 21 Tagen), zwei Schritte: Schritt 1 = Atlas geprüft im Plan, Tagesziel in Wörtern, Knöpfe 10/20/30, Auswählen als Stufe → Test-Link; Schritt 2 = restliche Stufen, Aussortieren, Abdeckungs-Anzeige → Test-Link.

## 13.11.2026 – Großpaket P „Politur“ (Emrah: 4× „A“)
Auftrag: „einmal komplett polieren … UI/UX, Design für Laptop und iPhone Duo, Wörter lernen sehr effektiv, Grammatik (immer noch nicht richtig gut gelöst), Anwenden“. Plan `docs/umbau/politur/plan.md`, Prüfberichte `docs/umbau/politur/audits.md`. Entscheidungen im Auswahlfenster:
- **E1 Grammatik: A** – eine Runde = ein Thema über mehrere Tage (kurze Regel mit Job-Beispiel am ersten Tag, dann leicht → schwer, vorne 1–2 kurze Wiederholungen alter Themen; Thema bleibt, bis es sitzt).
- **E2 Anwenden: A** – täglich 2 Brücken-Sätze als Pflicht (≈ 3 Min., Vorgabe Wort + Grammatik-Thema, Urteil je Element); Mails/Zusammenfassung freiwillig unter „Frei üben“.
- **E3 Wörter: A** – Wiederholungen zuerst, neue Wörter nach Behalten (3–10), Hör-Übungen (Einführung liest vor, Abfragen mit Lautsprecher).
- **E4 Stift: A** – in Übungen im Menü „…“, sonst schmale Lasche am Rand.

## 25.11.2026 – Wortformen üben und Wörter-Pflege (Emrah, Auswahlfenster)
- **Wortformen (A):** Wortfamilien (Verb/Nomen/Adjektiv/Adverb) kommen in der normalen Wörter-Wiederholung ab Stufe 3 als Abfrageart „Wortfamilie“ (Lücke mit Stammwort in Klammern), ohne Extra-Zeit. Familien werden von Claude erstellt und vom english-teacher gegengelesen.
- **Pflege (A):** wöchentlicher Lehrer-Durchgang über neue/geänderte Wörter; eindeutige Übersetzungsfehler direkt korrigieren, Zusammenführen von Doppelten nur nach Emrahs „OK“; Lernstand bleibt immer erhalten. Zusammengehörige Wörter (decide/decision) werden verknüpft, nicht zusammengeführt.
- **Erster Pflege-Durchgang (25.11.2026, Emrahs Antworten):** 9 sichere Doppelte zusammenführen (A; Verlierer stilllegen, nicht löschen, Antworten bleiben), 19 ähnliche Paare verknüpfen statt zusammenführen (A; reine Erweiterungen ohne Lernwert nur nach Vorzeigen), 26 Übersetzungsfehler + 4 Schreibfehler + 11 Grundformen + 8 kaputte Beispielsätze korrigieren nach Gegenlesung (A). Bericht (echte Daten, nicht im Repo): Scratchpad `live-audit/bericht.md`.

## 30.11.2026 – Mehrere Bedeutungen je Wort (Auslöser „appeal“)
- Neue Wörter mit mehreren wichtigen Bedeutungen: **automatisch alle** (höchstens 3) als eigene, verknüpfte Karten anlegen, ohne Nachfrage (B).
- Lernen **nacheinander**: die nächste Bedeutung erst, wenn die vorige sitzt; danach Übung „Welche Bedeutung ist hier gemeint?“ (A).
- Bestand **komplett prüfen** (fehlende wichtige Bedeutungen, unpassende Sätze), Lehrer-Gegenlesung, Liste an Emrah, Schreiben nach seinem OK; danach wöchentliche Pflege (A). Plan: `docs/umbau/vokabeln/bedeutungen.md`.

## 30.11.2026 (später) – Mehrere Bedeutungen: eine Karte je Wort (Emrah, Auswahlfenster; ersetzt „eigene Karten“ und „nacheinander“)
- **Eine Karte je Wort** mit bis zu 3 Bedeutungen (die vorhandene + höchstens 2 weitere, Feld `mns`). Wortliste, Wortseite und alle Zähler zählen Wörter, nicht Bedeutungen.
- **Ein gemeinsamer Lernstand** fürs Wort (das vorhandene `lex`), kein Stand je Bedeutung.
- **Alle Bedeutungen sofort üben**, kein Nacheinander. Je Abfrage wählt die App eine Bedeutung und nimmt einen Satz, der genau zu ihr passt.
- **Nachtrag (Gewichtung):** die wichtigste/häufigste Bedeutung kommt am öftesten dran – nach Rang zufällig, bei 2 Bedeutungen etwa 70/30, bei 3 etwa 60/30/10; dieselbe Nebenbedeutung nie zweimal hintereinander (die Hauptbedeutung darf sich wiederholen). Rang je Karte in `mrk` (fehlt = Karte zuerst, dann `mns`).
- **Wöchentliche automatische Prüfung** (Routine) mit Lehrer-Gegenlesung und kurzer Notiz an Emrah, was neu ist; nur gängige, häufig benutzte Bedeutungen. Im Wörter-Reiter steht eine ruhige Zeile „Neu ergänzt diese Woche: …“.

## 01.12.2026 – Grammatik: falsche Satz-Antwort genau erklären (Emrah, Auswahlfenster, Option A)
Anlass: Live-Kommentar zu `c1-participle` („Having sign the contract …“): „signed“ richtig verbessert, wegen einer anderen Abweichung als falsch gewertet; das Warum erklärte nur die Regel der Aufgabe.
- **Sofort, ohne KI:** „Du / Richtig“ mit markierter Abweichung (Wortvergleich, Groß-/Kleinschreibung, Satzzeichen und Leerzeichen tolerant). Ist der Zielfehler richtig verbessert und liegt die Abweichung woanders, sagt eine Zeile das („Den Fehler (sign → signed) hast du richtig verbessert. Abweichung woanders: „client“ statt „customer“.“), dann keine Leitfrage für einen zweiten Versuch. Das Regel-Warum bleibt darunter (`src/domain/grammar/sentenceFix.ts`).
- **Claude prüft von selbst** mit `mistake-why@2` (Satzform): Urteil `ok` (richtig und gleichwertig) + 1–3 Sätze genau zur Abweichung; während des Wartens „Claude prüft deine Antwort …“. Nur mit schon erteilter KI-Zustimmung in dieser Ansicht (`sampleConfirmed`), sonst über „Claude fragen, warum“ in der Fehler-Karte; ohne `sample` nur Schritt 1. Ein Aufruf je falscher Antwort im Topf `explain` der Tutor-Tagesbremse; kein Aufruf bei genau der Lösung und bei unverändertem Aufgabensatz. Kein Timer, kein Neuversuch aus dem Code (nur der eine zod-Neuversuch des KI-Tors).
- **Ja von Claude** (Prüfer-Nachtrag 01.12.2026): mit getroffenem Ziel (`fitsGoal` und, bei der Satzkorrektur, Zielfehler verbessert) voll richtig gebucht (Art `alt`: BKT-Schritt, Musterbeleg), Anzeige „Auch richtig“ mit Claudes Begründung, kein Extra-Knopf; ohne Ziel wie bisher „Auch richtig“ ohne Beleg (Art `other`, Zielform-Angebot). Gemerkt in `fitAlt` (by ai, `pv` `mistake-why@2`). Claudes Nein bei „unsicher“ stellt vor dem Buchen auf „falsch“ um.
- **Zielfehler verbessert, Abweichung woanders, kein Ja von Claude** (auch ohne Claude): gebucht ohne BKT-Schritt, ohne Musterbeleg (`pats`, `recent`) und ohne Fehlersatz (`GrammarAnswer.aside`); die Abweichung wird nur angezeigt. Ohne Claudes Prüfung folgt der Satz „Die Musterlösung sagt hier …; frag Claude, ob deine Form auch geht.“ Dazu der freiwillige Knopf „Satz nochmal tippen“ (zählt nicht).
- **Buchung** passiert erst mit „Weiter“ bzw. beim Verlassen; läuft Claudes Prüfung dann noch, wird sie abgebrochen und das Urteil der App gebucht – eine gebuchte Antwort lässt sich nicht nachträglich ändern (einfachste saubere Lösung).
- **Umfang:** Satzkorrektur (`correct`) und Umformung als ganzer Satz, nur mit der neuen Grammatik (`gcfg.mod`), nie im Test ohne Hilfe und in der Klausur. Lücken bleiben wie bisher (die Lücke zeigt „Du → richtig“ schon; Claude auf Tipp). c1x-Aufgaben und „Fehler finden“ am Handy unverändert.

## 10.12.2026 – Mehrere Bedeutungen: alle gleich lernen, Rückmeldung zur gefragten Bedeutung (Emrah, Auswahlfenster nach Live-Kommentar zu stroke)
Anlass: Live-Kommentar 10.12.2026 – „stroke ist als Wort neu heute. Ich hab es als Schlaganfall gelernt. Aber jetzt kommt bei der ersten freien Abrufübung stroke als streicheln? … bitte nicht nur das eine Wort korrigieren, sondern Gedanken machen.“ Danach: in der Abfrage im „streicheln“-Satz zeigte die Rückmeldung wieder Schlaganfall. Ein zuerst geplantes „Nacheinander freischalten“ wurde nach Emrahs Wahl im Auswahlfenster nicht gebaut.
- **Einführung: B – alle gleich lernen.** Die Einführungskarte eines Worts mit mehreren Bedeutungen zeigt ALLE Bedeutungen (höchstens 3, in Rangfolge `mrk`) gleich groß, je Block: Wortart, deutsche Bedeutung, englische Kurzdefinition, Beispielsatz mit markierter Fundstelle und Übersetzung, typisches Muster. Keine kleine Liste unter der Hauptbedeutung mehr. Ab der Einführung darf jede Übung jede Bedeutung abfragen (Gewichtung 70/30 bzw. 60/30/10 bleibt). „Gesucht: …“ nennt bei Satz-Abfragen die gefragte Bedeutung.
- **Rückmeldung: A – gefragte groß, andere klein.** Nach dem Prüfen zeigen Wortkarte („Mehr zum Wort“), Wortpartner, weitere Beispielsätze, Satz auf Deutsch, Lehrer-Zeile und Claudes Erklärung die GEFRAGTE Bedeutung; darunter nur eine kleine Zeile „Weitere Bedeutungen: …“.
- **„Welche Bedeutung ist hier gemeint?“** bleibt wie gehabt.
- Ergänzt den Eintrag „30.11.2026 (später)“ (eine Karte je Wort, alle Bedeutungen üben); dessen Einführung „groß die wichtigste, darunter die übrigen klein“ ist damit abgelöst.

## 12.12.2026 – Polierrunde 2 „Qualität als System“ (Emrah, Auswahlfenster; Plan `docs/umbau/politur-2/plan.md`)
- F1 Beispielsätze im Bestand: **A** – nur auffällige Wörter bekommen einen neuen, kurzen Business-Satz (Lehrer-geprüft); der alte Satz bleibt klein als „Gefunden in“.
- F2 „Eigener Satz“: **A** – drei Zeilen (Wort, Muster, einfache Erklärung) + Schreibfeld direkt darunter, Rest hinter „Hilfe“; bei neuem Muster ist das Beispiel offen.
- F3 Alte Fehlersätze: **A** – Lehrer prüft alle einmal, nur echte Fehler bleiben, der Rest ruht (nichts gelöscht); kurze Liste an Emrah zum Abnicken.
- F4 Wochenlauf: **A** – Lehrer prüft sonntags neue Karten und Meldungen und spielt Verbesserungen selbst ein, Notiz „Diese Woche verbessert: …“ im Reiter Wörter; vorher Probe gegen die Test-App.

## 23.12.2026 – Offensive „Richtig gut“: alles verbessern, über mehrere Chats (Emrah)
Wortlaut (gekürzt): „willst du eine extra richtig gute Politur durchführen? für alles? also UI UX Design Usability iPhone Duo Anpassung 40 Zoll Anpassung, Intelligenz … vor allem Tempo … Übersetzungen oder Claude Satzüberprüfungen [dauern] relativ lange … Stimme … noch robuster und noch schneller … Schutzmechanismen, ich schreib dann guardrails rein und es wird als Fehler gewertet … Feedback vom Lehrer auf Preply … Audiofile … Level … Progress … Passiv Partizip … keine Ahnung was das ist … bitte über verschiedene Chats alles verbessern … mir in diesem Chat, was als Orchestrator dient, Fragen als Pop-up … die Pace, wie schnell ich Wörter lerne, ist nicht so gut … ich verliere langsam die Motivation … Es muss extrem motivierend sein. Brauchst jetzt nicht komplett gamifizieren … leg einmal komplett los.“
- **Mehrere Chats, dieser Chat ist Orchestrator** (ersetzt „Keine Unterchats mehr“ vom 01.11.2026 für diese Offensive). Fragen weiter nur als Pop-up im Hauptchat.
- Live geht weiter nur nach ausdrücklichem „Live“.
- Plan, Pakete, Regeln: `docs/umbau/offensive/plan.md`.
- **Pop-up 23.12.2026:** Lernzeit **A: 25 Minuten** am Tag (Tagesziel `goalMin` 15 → 25, wird mit dem Live-Gang gesetzt) · Design **A: drei Richtungen zeigen**, eine wählen, dann ganze App umbauen · Motivation: **sichtbar wachsender Wortschatz, klarer Weg zu C1, Wochenziel mit Rückblick** („Nutzen im echten Job“ nicht gewählt) · Preply-Ton liegt **am Mac**.
- **23.12.2026, drei Musterrichtungen O3 abgelehnt:** „was ich gesehen hab sieht ja mal richtig billig aus?“ Ursache: Der Auftrag O3 nannte Emrahs belegten Geschmack nicht und verlangte sogar eine Richtung ohne Glas. Neu: ein Entwurf im Material seines gelobten Looks „Kontakte“ (22.12.), Regeln in `docs/umbau/offensive/geschmack.md` (Pflichtlektüre für jeden Design-Auftrag).
- **23.12.2026, Design-Weg (Emrah):** kein kompletter Umbau, sondern die jetzige App stark polieren und das Material aus dem Designsystem des Küchen-Projekts übernehmen, **neutral statt fliederfarben**, sofern es nicht mehrere Tage dauert. Erst Heute und Wort-Karte in der echten App zeigen, dann den Rest.
- **23.12.2026:** Die Live-App soll nur für Emrah zugänglich sein („Nein, nur für mich“); umstellen kann das nur er selbst unter „Teilen“.

### 23.12.2026 – Aussehen der Offensive
Emrah hat im Auswahlfenster zu den Bildern „Jetzt/Neu“ gewählt: „B: Ja, mit etwas Farbe“. Neutraler Look bleibt, eine zurückhaltende Farbe für Hauptknopf und Fortschritt kommt dazu; vorher zwei Vorschläge als Bild (`claude/offensive-farbe`). Der Feinschliff aller übrigen Seiten läuft parallel (`auftrag-o3b.md`).
**Farbe (18:10 UTC):** statt Kupfer oder Kastanie „So ein Flieder aber nur schwach transparent mit farbverlauf“. Zwei Stärken folgen als Bild.
**Farbe entschieden (18:50 UTC):** „2: Auch Knopf“ – Flieder-Verlauf im Hintergrund, an Hauptknopf und Fortschritt; Standard der App, „Graphit“ wählbar.

### 24.12.2026 – Preply-Ton
Emrah zur eigenen Mac-Seite „Aufnahme zu Text“: **„Jetzt nicht“.** Prototyp und Messwerte bleiben liegen (`docs/umbau/offensive/preply-audio.md`), erst auf Zuruf weiter. Text aus der Stunde einfügen geht in der App.

## 27.12.2026 – Farbe mit Bedeutung und Bereichsfarben (Emrah, Auswahlfenster nach Bildern)
Emrah zum Aussehen seit v134: „Außerdem ist es generell immer noch extrem trist und farblos .. kein Grün kein rot nix ..“ Ursache: `--ok`, `--mark` und die Bereichsfarben waren am 23.12. bewusst auf Graphit gestellt. Gezeigt: „Jetzt“, A „Klare Rückmeldung“, B „Lebendig“ (hell und dunkel). **Gewählt: B.** Richtig grün, falsch rot, fast richtig bernstein; Wörter Indigo, Grammatik Blau, Anwenden Türkis, Lesen Beere an Balken, Symbolen und Schrittnummern. Weiter gilt: Grund leiser Flieder, Hauptknopf unverändert, keine großen Farbflächen.

## 27.12.2026 – Ähnliche neue Wörter mit Abstand (aus Emrahs Frage „hat das einen Grund“)
Offensive O8 führte 15 Wendungen einer Stunde am Stück ein, viele fast gleichbedeutend. Neu: je Sinngruppe höchstens ein neues Wort am Tag, das nächste nach 7 Lerntagen oder wenn die vorigen sitzen; Unterrichts-Wörter höchstens die Hälfte der neuen; gleichwertige Wendung zählt als „passt hier auch“ (im Satz nur aus der vom english-teacher durchgesehenen Liste). Beschrieben in `docs/umbau/vokabeln/bedeutungen.md`.

## 28.12.2026 – Alltag zuerst, fest bis B2 (Emrah, Test im Chat und Auswahlfenster)
Emrah: „die meist gebrauchten Wörter … kenn ich entweder nicht oder bin mir nicht sicher oder kann die nicht aktiv verwenden … deswegen komm ich oft ins stottern“. Ursache in der App: Grundwortschatz bis B1 wurde an zwei Stellen aussortiert (Atlas ab Rang 2.500, `wtPool` ohne B1).
- **Neue Wörter:** „Alltag zuerst“ (A2–B2 und Unterrichtswörter), Business-, Listen- und Wortpartner-Neuzugänge pausieren.
- **Tempo:** Tagesziel bleibt 25 Minuten, etwa 5 neue Wörter am Tag.
- **Seltene Wörter pausieren** (nichts löschen, einzeln zurückholbar). Zur ersten Liste (106) sagte Emrah „Ne mach bitte so dass ich bis B2 fest werde“: maßgeblich ist das Niveau. Gebräuchliche Wörter bis B2 bleiben, Pause nur für darüber, selten oder doppelt (87).
- **Ziel:** etwa 2.000 Wörter und 300 Verbindungen bis B2 in Portionen zu 400, Fortschritt nach A2/B1/B2, freiwilliger Alltags-Check zum schnellen Aussortieren.

## 28.12.2026, abends – 80 % der Wörter-Zeit für die Alltagswörter (Emrah: „Fokus 80 % auf die Basis Alltagswörter wie besprochen“)
- **Regel:** Im Minuten-Modus mit „Alltag zuerst“ gehören mindestens 80 % der Wörter-Zeit den Alltagswörtern (neue und ihre Wiederholungen). Ältere Wörter und höchstens ein neues Wort aus Stunden oder eigenen Funden teilen sich den Rest. Ersetzt für diesen Modus „25 Min., etwa 5 Wörter“ (bis zu 10 neue am Tag, gebremst nur vom eigenen Rückstand der Alltagswörter) und „jedes fünfte neue Wort ein eigener Fund“.
- **Preis, Emrah gesagt:** Der ältere Bestand wartet länger, ein Teil davon wird verblassen und muss später aufgefrischt werden. Er bremst die Alltagswörter nicht und erscheint nicht mehr als „verteilt bis …“.
- **Ausnahmen:** kurzer Tag, Tagesziel in Wörtern, „Alles gemischt“ (alte Regeln).
- **Zahlen (Simulation, 25 Minuten, 60 Lerntage):** 79–84 % der Zeit für Alltagswörter, am ersten Tag 8–9 neue, später 4–6; dazu gut eins am Tag, das er sofort kann.
- **„Sag den Satz“** (Sprechübung): Emrah „Ne“, jetzt nicht.

## 28.12.2026 (Nacht) – Pflicht nur noch Wörter 80 % und Grammatik 20 %, „Anwenden“ freiwillig
- **Emrah wörtlich:** „Dann mach anwenden lieber optional. Pflicht ist Wörter jeden Tag 80% und 20% grammer.“ (Antwort auf die Frage, ob das Tagesziel auf 40 Minuten soll.)
- **Regel:** Der Tagesweg hat jeden Tag, auch samstags und sonntags, genau zwei Pflicht-Schritte: Wörter (80 % des Tagesziels, mindestens 10 Minuten) und Grammatik (der Rest, mindestens 3 Minuten). 30 Minuten = 24 + 6. Ersetzt 70/20/10 (12.11.2026) und „drei Schritte“ (02.11.2026).
- **Freiwillig, zählt nie zu Pflicht oder Serie:** „Anwenden“ (zwei eigene Sätze) als Kachel auf Heute; der Wochen-Check sonntags (montags zum Nachholen), bisher sonntags Pflicht.
- **Kurzer Tag:** 7 Minuten Wörter + 3 Minuten Grammatik (vorher 5 + 3 + 3).
- **Sofort gültig:** Trägt der Plan von heute noch den alten Schritt 3, wird er nicht mehr gezeigt und nicht mehr verlangt (`domain/plan/retire`); der gespeicherte Plan bleibt unverändert.
- **Tagesziel** bleibt bei den 30 Minuten, die Emrah selbst eingestellt hat.

## 29.12.2026 – Alle nötigen Alltagswörter bis B2+ auf einmal (Emrah: „Ja eigentlich will ich alle nötigen Wörter für bis b2+ in der App haben??“)
- Statt weiterer Einzel-Portionen à 400 kommt die ganze Liste: 2.709 Einträge (400 vorhandene + 2.309 neue). Die Lehrer-Auswahl hat rund 650 seltene oder doppelte gestrichen und 80 fehlende ergänzt.
- Die Menge am Tag bleibt (höchstens zehn neue, 80 % der Wörter-Zeit für Alltagswörter). Schneller geht es nur über Gekonntes: „Kennst du es schon?“ und der freiwillige Alltags-Check sortieren es aus.
- Fairness vor Strenge: Eine gleichwertige Antwort zählt in jeder richtigen Form, britische Formen auch; ein echter Bedeutungsunterschied (*few* / *a few*) bleibt falsch mit Hinweis.

## 29.12.2026 – Nach jeder Antwort von selbst vorlesen; die Zeit steht in der Frage (Emrah)
- **Vorlesen:** „ich will nicht immer tippen müssen“ → auf jeder Wortkarte liest die App nach der Antwort den ganzen Satz (ohne Satz: das Wort) einmal vor, egal ob gewählt, getippt oder aufgedeckt. Standard an; aus über „…“ › „Nach der Antwort vorlesen“ oder Einstellungen › Stimme. Gilt je Gerät (`lx:speak-after`).
- **Zeit der Lücke:** „diese aufgabe fand ich komisch und nicht gut lösbar“ (ohne Bild; nach den Antworten des Tages *___ forever to find a parking spot*). Passen Gegenwart und Vergangenheit in einen Satz, darf die App nicht raten lassen: Verlangt die Lücke die Vergangenheit, steht „Vergangenheit“ in der Frage. Das richtige Wort in der anderen Zeit gilt als gewusst („Wort richtig, andere Form“), kein Rückfall. *Did you left* bleibt ein Formfehler, der Grund nennt das Hilfsverb.

## 29.12.2026 – Wörter aus Emrahs Listen und genau ein Fehler je Fehlersatz
- **Wortlisten** (Emrah: „Kannst du übernehmen diese Wörter auch“): Aus Oxford 3000 und 4000 Essential English Words 1 kommen 390 Wörter dazu. Weggelassen: Anfängerwörter, Wörter fast wie im Deutschen, Ableitungen (*loudly*) und was schon in einer Wendung der Liste steckt (*suffer from*, *be aware of*). Karten sind selbst geschrieben, nichts aus den Büchern übernommen.
- **Fehlersätze** (Emrah: „komisch und nicht gut lösbar“ zu „Is our figures in the balance sheed recovered?“): „Im Satz steckt ein Fehler“ muss stimmen. Weicht ein eigener Satz an mehreren Stellen vom richtigen ab, zeigt die App den richtigen Satz mit genau einem Formfehler (`domain/repair/single.ts`). Schreibfehler, Einzahl/Mehrzahl und Wortwechsel sind nie die eine Stelle; findet sich keine, ruht der Satz.

## 30.12.2026 – Claude-Stimme: Pause nur so lange, wie Claude sie verlangt (Emrah: „Warum wird in Claude oder chrome nicht mehr die Claude Stimme verwendet ??“)
- Claude begrenzt, wie oft und wie viel eine Seite je Stunde vorliest (`tts`: `rate_limited`). Unsere App pausierte danach immer mindestens 10 Minuten; seit dem Vorlesen nach jeder Antwort (29.12.) kam die Claude-Stimme dadurch kaum noch dran. Auf Emrahs Gerät nicht gemessen, aus dem Code und dem Zeitpunkt geschlossen.
- Jetzt gilt genau die Wartezeit, die Claude nennt; ohne Angabe 15 Sekunden, je Mal doppelt, höchstens 10 Minuten, nach dem ersten Ton wieder von vorn. „Gerade nicht verfügbar“ gilt nicht mehr bis zum Neuladen. Bis dahin spricht wie bisher die eigene Stimme (nie Stille).
- Einstellungen › Stimme zeigt unter „Claude-Stimme zuerst“, ob sie bereit ist oder bis wann die eigene Stimme spricht.
