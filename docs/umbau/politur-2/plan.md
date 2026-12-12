# [Entschieden 12.12.2026: F1–F4 jeweils A, siehe docs/entscheidungen.md]
# Polierrunde 2 „Qualität als System“ – Plan-Entwurf (12.12.2026)

Auftrag Emrah: „Mach dir … Gedanken für eine Polierrunde.“ Dies ist nur ein Entwurf: kein Code, keine Datenänderung, kein Veröffentlichen, kein Commit.
Baut auf Großpaket P (live 14.11.2026, `docs/umbau/politur/plan.md`) auf und wiederholt es nicht: P hat Abläufe und Lernlogik poliert. Diese Runde poliert das, was Emrah seitdem in fast jedem Live-Kommentar getroffen hat – **Inhalt und Stimmigkeit der einzelnen Karte** – und zwar als System statt Karte für Karte.

## 0. Leitidee und Grundlage

**Leitidee:** In den letzten vier Wochen kam jede Verbesserung so zustande: Emrah stolpert beim Lernen → Kommentar → Einzelreparatur (stroke, treat, strip, „to be aware of“, „cope with each other“, Stimme ×9). Die App hat kein eigenes Netz, das solche Fehler fängt, bevor Emrah sie sieht (Kap. 2 Nr. 8 „Getestet“, Kap. 15 „Karten ohne Ursprungssatz“). Die Runde baut dieses Netz: **prüfen beim Anlegen, prüfen im Bestand, prüfen jede Woche – und was die App selbst als auffällig erkennt, geht nicht mehr verloren.**

**Womit ich geprüft habe**
- Gelesen: `kompass.md`, `arbeitsweise.md`, `politur/plan.md` + `audits.md` + `grammatik-inhalt.md`, `stand.md` ab 03.11., `entscheidungen.md` ab 08.11., `kommentare-sammlung.md`, `kommentare-nov.md`, `vokabeln/pflege.md`, `card-quality.md`, CLAUDE.md A4/Teil B.
- App lokal gebaut (Stand `8fbfded3`) und mit Playwright durchgeklickt, iPhone 390 × 844 (Touch) und Laptop 1440 × 900: Heute, Wörter-Runde (Start, „Kennst du es?“, Einführung, Lücke, Karte ohne Satz, Auswahl, Rückmeldung, „Mehr zum Wort“), Grammatik (Reiter, Mini-Lektion, Lücke falsch), Anwenden („Eigener Satz“ mit Hilfe und Urteil), Wortliste, Wortseite. Bilder: `/tmp/claude-0/-home-user-lingo-engine-x/6af5333d-eebb-5460-9a49-5f84302bde29/scratchpad/politur2/shots/`.
- `npm run test:ui` (9/9 grün) auf diesem Stand; `dist/` danach zurückgesetzt, Arbeitsordner sauber.

**Was ich NICHT prüfen konnte (offen gesagt)**
- Emrahs echte Karten (Live-Datenbank nicht gelesen): wie viele Karten wirklich einen schlechten Hauptsatz haben, ist unbekannt. Paket Q1 beginnt deshalb mit einer Messung.
- Echte Wartezeiten: der Entwicklungs-Adapter antwortet sofort; Stimme, Claude und Safari liefen hier nicht echt. Die Aussagen zu Wartezeiten stützen sich auf `stand.md` und den Code, nicht auf Messung.
- Claudes Erklärtexte in den Bildern sind feste Test-Antworten und sagen nichts über die echte Qualität.

---

## 1. Befund – sieben systematische Schwachstellen

### B1 Die Sätze der Wort-Karten werden nirgends systematisch gesichert
- **Was Emrah erlebt:** Ein Wort kommt mit Bruchstück, britischer Schreibung, zu langem oder unpassendem Satz, mit halber Markierung oder ganz ohne Satz. Er meldet es, das eine Wort wird repariert, beim nächsten Wort dasselbe.
- **Beispiele:** Lehrer-Hinweise 10.12. (pass on: nur „on“ markiert · satisfied, squeeze ohne Satz · recognize: Bruchstück + britisch · gut: Bruchstück · witness, crossing, catch-up, margin: Satz unpassend/zu lang); davor strip („viel Text für ein Wort“, 23.11.), treat (Nomen-Sätze an einer Verb-Karte, 26.11.), stroke (10.12.). In der Probe hier: Karte „look into“ ohne jeden Satz – Aufgabe und Rückmeldung zeigen nur die nackte Übersetzung (`shots/iphone-42-3-rueckmeldung.png`).
- **Ursache im System:**
  1. Satzqualität wird erst **beim Anzeigen** mit Faustregeln gerettet (`tidySentence`, `oneSentence`, `usableSentences` in `src/modules/vocab/domain/card.ts:333-398`), nicht **beim Anlegen** der Karte geprüft. Jeder Eingang (Merken, Wort hinzufügen, Lesen, Lehrer-Feedback, alte App) darf eine Karte ohne brauchbaren Hauptsatz anlegen.
  2. Was die App dabei als unbrauchbar erkennt, wirft sie weg: `usableSentences` liefert `skipped` („Meldung an die Inhaltsprüfung“), aber alle fünf Aufrufer nehmen nur `ok` (`learnRun.ts:380`, `flow.ts:137,226`, `use.ts:87`, `data/bridge.ts:67`). Niemand erfährt davon.
  3. Die Wochen-Routine (`trig_01SUpMkxxp2BGnJKsXDDxSrn`) prüft nur Bedeutungen; die am 25.11. beschlossene allgemeine Pflege-Routine ist noch offen (CLAUDE.md A4 „Offen: wöchentliche Pflege-Routine“).
  4. Gegenprobe: Die mitgelieferte Business-Liste ist sauber – 1.675 von 1.675 Karten mit ganzem Satz und Übersetzung (`src/content/wt/bsl.json`, hier nachgezählt). Das Problem sitzt im gewachsenen Bestand (rund 400 Karten aus Lesen, alter App, Claude) und an den Eingängen.

### B2 Aufgabe, Markierung, Erklärung und Hilfe einer Karte haben verschiedene Quellen
- **Was Emrah erlebt:** Die Karte fragt A, markiert B und erklärt C.
- **Beispiele:** stroke (gelernt Schlaganfall, gefragt streicheln, erklärt Schlaganfall – repariert in v123, noch nicht live); Karte „Regel“ zeigte die erste Falle des Themas statt des Musters der Aufgabe (08.11.); „Warum“ erklärte die Regel statt seines Fehlers (01.12.).
- **Neu gefunden, noch nicht gemeldet:** Unter „So sieht das Muster aus:“ markiert „Eigener Satz“ im Beispiel *By the time legal reviewed it, the deal had **already** closed.* das Wort „already“ – das Muster ist aber „had … closed“ (`shots/iphone-21-bruecke.png`, `shots/laptop-60-bruecke-viewport.png`; genauso in der Mini-Lektion, `shots/iphone-11-grammatik-erste.png`).
- **Ursache im System:** `exampleMark` (`src/modules/apply/domain/bridgeExample.ts:46-48`) nimmt die Musterstelle nur, wenn der Inhalt sie angibt, sonst ein Signalwort. Gezählt: 231 Muster, 693 Beispiele, **12 mit gesetzter Musterstelle** (alle im Thema Partizip), rund 560 fallen auf ein Signalwort zurück, rund 120 haben keine Markierung. Allgemein: Es gibt keinen einen „Karten-Vertrag“ (was wird gefragt → daraus folgen Markierung, Lösung, Warum, Claude-Auftrag, Hilfe) und keinen Test, der diese Stimmigkeit prüft. Jede Reparatur hat eine Stelle nachgezogen, die Nachbarstellen nicht.
- Dazu Emrahs offener Wunsch vom 09.11. („Gegenüberstellung falsch/richtig und warum fehlt“): Die Fehler-Karte „Du → richtig → warum“ gibt es für Lücken und Satz-Antworten, für Auswahl, „Fehler finden“ und Bedeutungspaar ist es nicht geprüft.

### B3 Unfaire Aufgaben kommen aus ungeprüftem Altbestand zurück
- **Was Emrah erlebt:** Eine „Fehler“-Aufgabe, bei der sein Satz gar nicht falsch war, oder die zwei richtige Lösungen hat.
- **Beispiele:** „We have to cope with each other …“ (29.11., alter Fehlersatz vom 31.10., war nur eine Umformulierung); „If the shipment arrive damaged …“ (zwei gültige Korrekturen); „make → conduct a survey“ (Wortschatz als Grammatik). In der Probe: Grammatik-Reiter „Alle Fehlersätze · 11 fällig · heute 7“ (`shots/iphone-10-grammatik-reiter.png`).
- **Ursache im System:**
  1. Gespeicherte Fehlersätze (`app/repair`, `grammar/*.errors`) stammen aus früheren KI-Korrekturen. Vor der Wiederkehr prüft nur ein mechanischer Wächter (`src/domain/repair/gate.ts`), nie eine Lehrkraft, ob es ein **echter, eindeutiger** Fehler war.
  2. Das Qualitätstor der Grammatik-Aufgaben aus Großpaket P hat 8 von 47 Themen blind gelöst (323 Aufgaben; `tasks-v2.json` hat 1.272, dazu 564 Buch-Aufgaben). Ergebnis dort: rund 7 % lehnten eine zweite gültige Antwort ab. Die unabhängige Gegenlesung durch `english-teacher` „steht noch aus“ (`docs/umbau/politur/grammatik-inhalt.md`, Abschnitt Vorgehen). 39 Themen sind ungeprüft.
  3. Eine Meldung „unfair“ repariert genau diese eine Aufgabe; sie führt nicht dazu, dass gleichartige geprüft werden.

### B4 Wartezeiten haben keine Regel und werden nicht gemessen
- **Was Emrah erlebt:** „Warum soll ich 1–2 Minuten warten … was ist das für eine UX?“; Lautsprecher pulsiert lange oder bleibt still; nach neuer Version lädt die App lange.
- **Wo gewartet wird (aus Code und `stand.md`):** Stimme (Paket rund 210 MB beim ersten Mal, Rechenkern 2,1 MB, neun Live-Versionen nur zur Stimme seit 09.11.); erster Start nach neuer Version (Build 12 MB in 122 Dateien, Einstieg rund 480 KB gepackt plus nachgeladene Inhalte); Tagesplan der Wörter beim ersten Öffnen (rund 4 s, siehe B5); Claude prüft den eigenen Satz (Vorlage `apply-bridge@1` auf Stufe `default`) und automatisch die falsche Satz-Antwort in der Grammatik; die Wörter-Runde wartet auf das Nachholen alter Antworten.
- **Ursache im System:** Jede Stelle hat ihre eigene Lösung. Es gibt keine gemeinsame Regel („was darf blockieren, ab wann sage ich was, wie geht es ohne weiter“) und keine Messwerte von Emrahs Geräten – die Diagnose liegt nur im jeweiligen Browser, „Messung am echten iPhone/Mac“ steht seit 26.11. offen. Deshalb wurde die Stimme achtmal nach Meldung nachgebessert statt einmal nach Messung. Offen aus der Plattform-Prüfung: Stimmen-Rückfall ins Netz (`src/platform/voice/engine.ts:148`, seit 13.11.).

### B5 Heute zeigt im ersten Moment eine falsche Zahl
- **Was Emrah erlebt:** Beim Öffnen steht unter Wörter „0 von 73 erledigt“, nach rund vier Sekunden springt es auf „0 von 18 erledigt“. Heute sagt „ca. 18 Min.“, die Runde danach „Wörter · ca. 16 Min.“.
- **Beleg:** hier nachgestellt (Textprotokoll des Laufs; `shots/iphone-01-heute.png` „0 von 73“, `shots/iphone-03-woerter-start.png` „16 fällig · 2 neue · ca. 16 Min.“, `shots/iphone-05-0-abfrage.png` „0 von 18“).
- **Ursache im System:** Solange der eingefrorene Wörter-Plan noch nicht gelesen ist, fällt die Anzeige auf die Zahl des alten Tagesplans zurück (`src/domain/plan/buildPlan.ts:252-257`, `goal.review`), obwohl der Kommentar in `src/features/today/wordsDay.ts:7-10` genau das ausschließt („nie eine andere Zahl als die Runde“). Seit 09.11. als „prüfen“ im Rest-Stapel. Verstoß gegen Kap. 2 Nr. 2 – und es ist das Erste, was Emrah jeden Tag sieht.

### B6 „Eigener Satz“ und die Laptop-Ansicht sind gewachsen, nicht gestaltet
- **Was Emrah erlebt:** Bei „Eigener Satz“ muss er am iPhone erst an elf Textblöcken vorbei (Zweck, Aufgabe, Situation, „Benutze“, Wort, Herkunft, Muster, Formel, Erklärung, Beispiel mit Übersetzung, Hilfe, Satzanfang), das Eingabefeld beginnt bei rund 890 px auf einem 844 px hohen Bildschirm – also unter dem Bildrand (`shots/iphone-21-bruecke.png`, `shots/iphone-60-bruecke-viewport.png`). Am Laptop laufen dieselben Zeilen über rund 1.040 px Breite in kleiner grauer Schrift (`shots/laptop-60-bruecke-viewport.png`); in der Wort-Rückmeldung ist die rechte Hälfte fast leer und „Weiter“ schwebt rechts unten, weit weg vom Inhalt (`shots/laptop-42-0-rueckmeldung.png`).
- **Ursache im System:** Jede Hilfe kam nach einem Kommentar dazu (zuletzt v131), verdichtet wurde nie. Der Laptop zeigt das gestreckte Handy-Layout; K1/K6 (Knopf zu weit unten, schwebender Weiter-Knopf) und K14 (leere Fläche) sind seit 03.11. offen. Premium-Anmutung (Kap. 2 Nr. 7) wird hier nicht erreicht.

### B7 Meldungen und Aufgeschobenes versickern
- **Was Emrah erlebt:** Er ist der Tester. Was er nicht meldet, bleibt.
- **Belege:** Meldungen landen an fünf Orten (Stift `pen/*`, „Aufgabe war unfair?“/`unclear`, „Melden“ an Sätzen `bad`, Tagesprotokoll `flags`, `app/c1.bad`) und werden nur gelesen, wenn eine Sitzung daran denkt. Die Lehrer-Routine E8, die das wöchentlich auswerten sollte, ist seit 20.10. „offen, erst Probe“. Kleinreste liegen seit Wochen: zwei rote Tests (`wortKern.spec:60` seit 06.11., `b10:81` seit 13.11.), 122 Dateien (Ziel unter 100), Texte zu Abgeschaltetem (Wortseite: „… 2 eigene Sätze …, einer gern gesprochen“, `src/i18n/parts/vm.de.ts:406`, obwohl Sprechen seit Fokus 2.0 raus ist), Tempo-Reste vom 24.11. (`useTargets`/`useComboPairs`, `live.ts`, `planCtxOf`).
- **Ursache im System:** Es gibt keinen geschlossenen Kreis „auffällig → geprüft → korrigiert → Emrah erfährt es“.

---

## 2. Pakete

Reihenfolge nach Nutzen für Emrahs Lerntag (70 % Wörter, 20 % Grammatik, 10 % Anwenden). Eine Runde, **ein Test-Link am Ende**. Voraussetzung: Der Stand von Test-Link v123 („Mehrere Bedeutungen alle gleich lernen“) ist entweder vorher live oder fährt in diesem Test-Link mit.

### Q1 Jede Wort-Karte stimmt (Aufwand L · Risiko mittel)
**Ziel aus Emrahs Sicht:** Jedes Wort kommt mit einem kurzen, ganzen, nützlichen Business-Satz in amerikanischer Schreibung, in dem das ganze Wort markiert ist und der zur gefragten Bedeutung passt – auch die Wörter, die er selbst speichert. Karten ohne Satz gibt es nicht mehr.

**Änderungen**
1. **Karten-Prüfung als eine Funktion** (rein, im Wörter-Modul): je Karte eine Liste von Gründen – kein Hauptsatz · Satz ist Bruchstück/Ausschnitt · länger als 22 Wörter · Stichwort steht nicht im Satz · Lücke/Markierung deckt nicht das ganze Stichwort (Phrasal Verb: beide Teile) · britische Schreibung (Liste aus dem Validator G0) · keine Übersetzung · Wortart fehlt · Bedeutung ohne eigenen Satz. Dieselbe Funktion für Bestand, Eingang und Routine.
2. **Bestand einmal messen und reparieren:** Hauptchat liest die Karten (nur lesen, echte Daten nur im Scratchpad), Liste nach Gründen. `english-teacher` schreibt für jede auffällige Karte einen neuen Hauptsatz (US-Business, höchstens 16 Wörter, mit Übersetzung, je Bedeutung einer), eine unabhängige zweite Lehrer-Lesung prüft gegen. Einspielen als Pflege-Aufträge (`vmod/care`, Arten `fix`/`sent`, vorhanden) nach Emrahs OK; Lernstand, Verlauf und alte Sätze bleiben (alter Lesesatz wandert auf die Wortseite unter „Gefunden in“). Die neun Wörter vom 10.12. sind die ersten Einträge.
3. **Tor am Eingang:** Jede neue Karte läuft durch die Prüfung. Fehlt ein brauchbarer Hauptsatz, holt die App sofort einen (vorhandene Vorlage `word-know@1`, schon geprüft und begrenzt) und fragt das Wort bis dahin nicht als nackte Übersetzung ab, sondern stellt es hinten an.
4. **Keine Karte ohne Satz in der Rückmeldung:** Nach dem Prüfen steht immer ein Beispielsatz zur gefragten Bedeutung (Kap. 15 „Karten ohne Ursprungssatz“).
5. **Nichts mehr wegwerfen:** Was die App beim Aufbau einer Karte als unbrauchbar erkennt (`skipped`, Prüfgründe), sammelt sie in EINEM zusammengefassten, gedeckelten Dokument (Vorschlag `vmod/health`; A6 Nr. 6) – Futter für Q5.
6. Mitnehmen: „shore/shores“ (Einzahl/Mehrzahl bei gleicher deutscher Form zählt, Kommentar 09.11. – erst prüfen, ob schon behoben); Anteil Wörter zu Wendungen bei neuen Karten messen (Emrahs Wunsch 80/20 vom 10.11.), noch nicht ändern.

**Prüfer:** `english-teacher` (Pflicht, 100 % der neuen Sätze, plus unabhängige Gegenlesung) · `data-guard` (Pflege-Aufträge, neues Dokument, nur ergänzend) · `learning-scientist` (Tor-Regel: wann ein Wort ohne Satz warten darf).
**Erfolg:** Prüfliste über den Bestand zeigt 0 Karten mit „kein Satz“, „Bruchstück“, „Markierung unvollständig“, „britisch“; neue Karte ohne Satz bekommt in einem Testlauf innerhalb derselben Sitzung einen; `skipped` erscheint im Sammel-Dokument.
**Emrah testet am Handy:** (1) Wörter › „pass on“ suchen › antippen: der Satz ist ganz, „pass … on“ ganz markiert. (2) Wörter › Wort hinzufügen › ein beliebiges Wort ohne Satz speichern › nach kurzer Zeit auf der Wortseite: ein Beispielsatz mit Übersetzung ist da. (3) Eine Wörter-Runde üben: keine Karte zeigt nur das deutsche Wort ohne Satz in der Rückmeldung. Wenn doch: Stift antippen, Karte markieren.

### Q2 Was gefragt wird, wird markiert und erklärt (Aufwand M · Risiko mittel)
**Ziel aus Emrahs Sicht:** Auf jeder Karte passen Aufgabe, hervorgehobene Stelle, Lösung und Erklärung zusammen. Bei jeder falschen Antwort sieht er „Du → richtig“ und einen Satz warum – egal welche Übungsart.

**Änderungen**
1. **Bestandsliste aller Kartenarten** (Wort-Lücke, Bedeutung, Auswahl, Wortfamilie, Hören, Karte ohne Satz · Grammatik-Lücke, Auswahl, Satzkorrektur, Umformung, Fehler finden, Bedeutungspaar, Buch A/B/C · Eigener Satz): je Art, woher Aufgabe, Markierung, Lösung, Warum, Claude-Auftrag und Hilfe kommen. Wo zwei Quellen möglich sind, wird auf EINE umgestellt (die gefragte Bedeutung bzw. das Muster der Aufgabe).
2. **Musterstelle statt Signalwort:** Unter „So sieht das Muster aus“ und in der Mini-Lektion wird die Musterform markiert („had … closed“), das Signalwort höchstens zweitrangig. `english-teacher` setzt die Musterstelle in den Beispielen (693 Beispiele in 47 Dateien, Chargen zu höchstens 40; zuerst die Muster auf Emrahs Weg). Bis ein Beispiel eine gesetzte Stelle hat: lieber keine Markierung als die falsche.
3. **Stimmigkeits-Test** (automatisch, läuft in `verify:fast`): Für jede Kartenart mit festen Testdaten gilt – gefragte Bedeutung/Muster = die in der Rückmeldung = die im Claude-Auftrag; die markierte Stelle enthält die Lösung; die Erklärung nennt die eigene Antwort. Ein Fall je Emrah-Kommentar (stroke, treat, Regel-Karte, „already“) als Dauer-Test.
4. **Fehler-Karte überall:** Die flache Karte „Du → richtig → ein Satz warum“ auch für Auswahl, Fehler finden und Bedeutungspaar (Emrahs Kommentar 09.11.); Bedeutungs-Warum ohne „a/b“ (N3).

**Prüfer:** `learning-scientist` (vier Pflichtfragen je Kartenart, Kap. 2 Nr. 4) · `english-teacher` (Musterstellen, Warum-Texte) · `ux-reviewer` (eine Rückmeldekarte, nichts doppelt).
**Erfolg:** Stimmigkeits-Test grün für alle Kartenarten; 0 Beispiele, bei denen unter „So sieht das Muster aus“ nur ein Signalwort markiert ist.
**Emrah testet am Handy:** Heute › Schritt 3 „Anwenden“ › erster Satz: Im Beispiel ist die Verbform markiert (z. B. „had … closed“), nicht „already“. Dann eine Grammatik-Runde: bei einer falschen Auswahl-Antwort steht „Du: … → richtig: …“ und ein Satz warum.

### Q3 Faire Grammatik (Aufwand M, Inhalt L · Risiko gering–mittel)
**Ziel aus Emrahs Sicht:** Keine Aufgabe mehr, bei der seine Antwort eigentlich richtig war. Alte „Fehlersätze“ kommen nur zurück, wenn es wirklich ein Fehler war.

**Änderungen**
1. **Altbestand Fehlersätze einmal prüfen:** alle offenen Einträge aus `app/repair` und `grammar/*.errors` (nur lesen) durch `english-teacher`: echter eindeutiger Fehler · nur anders formuliert · mehrdeutig · Wortschatz statt Grammatik. Alles außer „echt und eindeutig“ ruht (`held`, vorhanden), nichts wird gelöscht; Einspielen nach Emrahs OK (Frage F3).
2. **Neue Fehlersätze nur mit Urteil:** Ein eigener Satz wird nur dann als Fehlersatz gemerkt, wenn Claudes Prüfung (in den vorhandenen Vorlagen, kein zusätzlicher Aufruf) ausdrücklich „echter Fehler“ sagt – „geht auch, klingt nur anders“ wird Stil-Hinweis, kein Fehlersatz.
3. **Blind-Lösen fertig machen:** Werkzeug G1 (vorhanden) über die übrigen 39 Themen und Buch-Übung C, in der Reihenfolge von Emrahs Weg; diesmal mit unabhängigem `english-teacher` (holt auch die ausstehende Gegenlesung der Liste vom 13.11. nach). Zweite gültige Antworten ergänzen, Unfaires stilllegen (`retired.json`), offene Einzelfälle err-0502, 0046, 0082, 0608.
4. **„Unfair“ wirkt weiter:** Eine als unfair gemeldete Aufgabe kommt bis zur Prüfung nicht wieder und landet im Wochen-Durchgang (Q5); dort werden auch die Schwester-Aufgaben desselben Musters gelesen.

**Prüfer:** `english-teacher` (Pflicht) · `learning-scientist` (Regel 2) · `data-guard` (Ruhe-Merker, nur ergänzend).
**Erfolg:** Blind-Lauf über alle Themen: 0 Aufgaben, die die erste natürliche Antwort ablehnen; abgelehnte zweite gültige Antworten unter 1 %. Liste der Fehlersätze enthält nur noch geprüfte Einträge.
**Emrah testet am Handy:** Grammatik › „Alle Fehlersätze“: die Zahl ist kleiner, jeder Satz dort ist ein klarer Fehler. Stößt er doch auf einen unfairen: „Aufgabe war unfair?“ antippen – die Aufgabe kommt nicht wieder.

### Q4 Nie warten, nie raten – Tempo, ehrliche Zahlen, ruhige Karten (Aufwand M · Risiko mittel)
**Ziel aus Emrahs Sicht:** Die App reagiert sofort oder sagt in einem Satz, was sie gerade tut und wie es ohne Warten weitergeht. Zahlen stimmen vom ersten Moment an. „Eigener Satz“ zeigt Aufgabe und Eingabefeld auf einen Blick.

**Änderungen**
1. **Warte-Regel für die ganze App** (ein Baustein, überall gleich): Lernen wird nie blockiert (Stimme, Pflege, Nachholen laufen daneben) · ab 1 s steht, was passiert · ab 5 s gibt es einen Weg ohne Warten (Gerätestimme, „Später prüfen“, „Weiter ohne Erklärung“) · kein eigener Abbruch-Timer (A6 Nr. 2 bleibt).
2. **Messen statt vermuten:** Die App fasst je Tag wenige Zeiten zusammen (Start bis Heute bedienbar, Wörter-Plan bereit, Stimme bereit, erster Ton nach Tipp, Antwortzeit je Claude-Vorlage) in EINEM gedeckelten Dokument. So liegen erstmals echte iPhone- und Mac-Werte vor; Schwellen danach setzen, nicht vorher.
3. **Heute ehrlich:** Wortzahl und Minuten erst zeigen, wenn der Wörter-Plan da ist (bis dahin ruhiges Skelett), beide aus derselben Quelle wie die Runde (B5).
4. **„Eigener Satz“ verdichten** (Frage F2): oben drei Zeilen – Situation · Wort (Bedeutung) · Muster als Formel – direkt darunter das Eingabefeld; Erklärung, Beispiel, Satzanfang und „Beispiel mit meinem Wort“ hinter EINEM Knopf „Hilfe“. Bei einem Muster, das er zum ersten Mal anwendet, ist das Beispiel von selbst offen.
5. **Claude-Urteil ohne Stillstand:** Nach „Prüfen“ sofort eine Zeile ohne KI (Wort benutzt ✓ / fehlt), Claudes Urteil läuft sichtbar ein; „Weiter“ wartet nicht länger als nötig (Regel 1). Ob das Urteil nachgereicht werden darf, entscheidet `learning-scientist`.
6. **Laptop:** Lesebreite der Übungskarte begrenzen (rund 70 Zeichen), rechte Spalte sinnvoll füllen (Wortkarte bzw. Regel), „Weiter“ am Inhalt statt schwebend (K1/K6/K14).
7. **Stimme:** Netz-Rückfall schließen (`engine.ts:148`), Zustand in einem Satz am Lautsprecher, weitere Eingriffe erst nach den Messwerten aus 2.
8. **Aufräumen:** Texte zu Abgeschaltetem („gern gesprochen“ u. Ä.), zwei rote Tests (je höchstens zwei Versuche, sonst Befund an Emrah), Dateizahl, Tempo-Reste vom 24.11.

**Prüfer:** `ux-reviewer` (Pflicht; iPhone 390, Außendisplay 375, Laptop 1440, drei Modi) · `learning-scientist` (Punkt 4 und 5) · `data-guard` (Mess-Dokument) · `platform-guard` · `qa-runner` (ein voller Lauf am Ende).
**Erfolg:** Heute zeigt nie eine Zahl, die später springt (Test mit verzögertem Plan); bei „Eigener Satz“ liegt das Eingabefeld auf 390 × 844 im ersten Bild; keine Wartestelle ohne Text; Mess-Dokument füllt sich.
**Emrah testet am Handy:** (1) App morgens öffnen: unter „Wörter“ steht sofort die Zahl, die auch die Runde nennt, nichts springt. (2) Schritt 3 öffnen: Aufgabe und Eingabefeld sind ohne Scrollen zu sehen; „Hilfe“ antippen zeigt Beispiel und Satzanfang. (3) Lautsprecher direkt nach dem Öffnen antippen: es spricht sofort (notfalls Gerätestimme) und eine Zeile sagt, warum.

### Q5 Die App passt auf sich selbst auf (Aufwand S–M · Risiko mittel, wegen Routine)
**Ziel aus Emrahs Sicht:** Einmal pro Woche liest eine Lehrkraft alles Auffällige gegen und verbessert es. Er sieht eine kurze Notiz „Diese Woche verbessert: …“ und muss nicht mehr selbst Tester sein.

**Änderungen**
1. Die vorhandene Sonntags-Routine wird vom Bedeutungs- zum **Qualitäts-Durchgang** erweitert (keine zweite Routine): liest neue und geänderte Karten, das Sammel-Dokument aus Q1, Emrahs Meldungen der Woche (Stift, „unfair“, gemeldete Sätze) und die Zeiten aus Q4; `english-teacher` schreibt Korrekturen, eine zweite Lesung prüft; Ergebnis als Pflege-Aufträge. Ersetzt die offenen Punkte „wöchentliche Pflege-Routine“ und „E8 Lehrer-Routine“.
2. Zeile im Wörter-Reiter (vorhanden: „Neu ergänzt diese Woche“) wird zu „Diese Woche verbessert: 6 Sätze, 2 Bedeutungen“ mit Liste zum Aufklappen.
3. Erst eine Probe gegen die Test-Datenbank, alter Routine-Auftrag als Rückweg gesichert (wie bei den Lese-Routinen).

**Prüfer:** `english-teacher` (Routine-Auftrag und Probe-Ergebnis) · `data-guard` (nur Aufträge, nie direkte Kartenänderung) · `learning-scientist` (was automatisch darf).
**Erfolg:** Probe-Durchgang erzeugt gültige Aufträge, die App wendet sie an, Notiz erscheint; kein Auftrag ändert einen Lernstand.
**Emrah testet am Handy:** Wörter-Reiter öffnen: Zeile „Diese Woche verbessert“ antippen und zwei Einträge stichprobenhaft ansehen.

### Vorgehen
- Reihenfolge im Bau: Q4 Punkt 3 (Heute-Zahl) und Q2 Punkt 2 (Rückfall „keine Markierung“) sofort, weil klein und täglich sichtbar; dann Q1 → Q2 → Q3 → Q4 → Q5. Inhalte (Lehrer-Chargen Q1/Q2/Q3) laufen parallel zum Code, höchstens 2–3 Helfer gleichzeitig.
- Prüfer je einmal plus eine gezielte Nachprüfung; `verify:fast` beim Bauen, `test:ui` bei Bildschirmen, ein voller `verify` vor dem Test-Link; Safari bleibt offen und wird von Emrah geprüft.
- Daten: nur ergänzend, alles über Pflege-Aufträge mit Emrahs OK; zwei neue zusammengefasste Dokumente (Karten-Gesundheit, Wartezeiten), keine neue wachsende Sammlung.
- Was sich nicht ändert: Lernstände, Serie, 70/20/10, Tageswechsel 04:00, Wörter-Planer, Grammatik-Stufen, Stift, Stimme als solche.

---

## 3. Bewusst nicht in dieser Runde

| Thema | Grund |
|---|---|
| „Dein Können“ (Großpaket K, Emrahs „2A“ vom 05.11.) | Neue Seite, kein Polieren; braucht eigenes gemeinsames Planen. Sinnvoll erst, wenn die Karten stimmen, auf denen das Urteil beruht. |
| Fehler-Gedächtnis +1/+3/+7 mit neuem Satz, Wörter in Grammatik-Sätzen, Wochenbild in Worten (Rest aus Großpaket I) | Neue Lernlogik; ändert den Tagesplan. Nächstes Großpaket nach dieser Runde. |
| WT Schritt 2 (weitere Abfragearten, Aussortieren, Abdeckungs-Anzeige) | Neue Funktionen; Emrahs Kommentare betreffen derzeit Qualität, nicht Menge. |
| Wörter/Wendungen fest auf 80/20 stellen | Erst messen (Q1 Punkt 6), dann mit Zahl entscheiden. |
| Großer Monitor 2.560 px, neues Raster | Emrah lernt an iPhone, iPad, MacBook; Q4 behebt nur das, was am Laptop stört. |
| Stimme grundsätzlich umbauen (anderes Modell, kleineres Paket) | Ohne Messwerte von seinen Geräten wäre es die zehnte Reparatur nach Gefühl; Q4 schafft erst die Messung. |
| ~4.400 unmarkierte Wortart-Stellen, 57 Bedeutungs-Zwillinge im Wörterbuch | Betrifft das Antipp-Wörterbuch, nicht die Lernkarten; großer Inhaltsposten ohne aktuellen Kommentar. |
| Satzbank-Freigabe, R4 Messen komplett, R6 Premium, R7 Fülle, Kurs-/Lese-Routinen | Ruhen seit Fokus 2.0 bzw. nur auf Zuruf. |
| Einzeldatei-Rückfall, alte Trainer-Wege | Nur anfassen, wenn ein Test dort rot bleibt (Q4 Punkt 8). |

---

## 4. Entscheidungsfragen an Emrah (im Auswahlfenster, höchstens vier)

**F1 – Beispielsätze der Wörter, die du schon hast**
- *Was du heute siehst:* Manche Wörter haben einen Satz aus einem Artikel, den du einmal gelesen hast. Beispiel „recognize“: nur ein Satzstück, dazu britisch geschrieben. „squeeze“ und „satisfied“ haben gar keinen Satz.
- *Problem:* Mit so einem Satz lernst du das Wort schlechter, und du ärgerst dich über die Karte.
- *A (Empfohlen):* Eine Lehrkraft schreibt für jedes auffällige Wort einen neuen kurzen Satz aus dem Berufsalltag, mit deutscher Übersetzung. Dein alter Satz bleibt auf der Wortseite unter „Gefunden in“ stehen. Du siehst danach: kurze, klare Sätze beim Üben.
- *B:* Nur wirklich kaputte Sätze (Satzstück, kein Satz) werden ersetzt. Unpassende oder lange, aber vollständige Sätze bleiben. Weniger Änderung, aber Karten wie „witness“ oder „margin“ bleiben, wie sie sind.
- *C:* Alle deine rund 400 Wörter bekommen einen neuen Satz aus einem Guss, auch die guten. Einheitlich, aber du verlierst überall den Satz, mit dem du das Wort kennengelernt hast.
- *Grund für A:* Du behältst den Bezug zu deinem Fundsatz und übst trotzdem mit guten Sätzen; dein Lernstand bleibt bei allen drei Wegen unberührt.

**F2 – Die Karte „Eigener Satz“ (Schritt 3 Anwenden)**
- *Was du heute siehst:* Viel Text: Situation, Wort, Muster, Erklärung, Beispiel mit Übersetzung, Hilfe-Knopf, Satzanfang. Am iPhone ist das Feld zum Schreiben erst nach dem Scrollen zu sehen.
- *Problem:* Die Aufgabe wirkt größer, als sie ist. Die Hilfen hast du dir am 07.12. aber selbst gewünscht.
- *A (Empfohlen):* Oben nur drei Zeilen – Situation, Wort mit Bedeutung, Muster als kurze Formel – und direkt das Schreibfeld. Ein Knopf „Hilfe“ zeigt Erklärung, Beispiel und Satzanfang. Bei einem Muster, das du zum ersten Mal benutzt, ist das Beispiel von selbst offen.
- *B:* Alles bleibt sichtbar wie heute, nur enger gesetzt.
- *C:* Kurz wie A, aber das Beispiel ist immer sichtbar, nur Erklärung und Satzanfang liegen hinter „Hilfe“.
- *Grund für A:* Du siehst sofort, was zu tun ist, und die Hilfe ist einen Tipp entfernt. Wer ohne Hilfe schreibt, lernt mehr – und es zählt als „frei verwendet“.

**F3 – Alte „Fehlersätze“ in der Grammatik**
- *Was du heute siehst:* Unter Grammatik › „Alle Fehlersätze“ stehen Sätze, die die App früher als Fehler von dir gespeichert hat. Beispiel vom 29.11.: „We have to cope with each other …“ – das war gar kein Fehler.
- *Problem:* Diese Sätze hat nie eine Lehrkraft geprüft. Einige sind unfair, und du merkst es erst beim Üben.
- *A (Empfohlen):* Eine Lehrkraft prüft alle einmal. Nur klare, echte Fehler bleiben; der Rest ruht (wird nicht gelöscht). Du bekommst vorher eine kurze Liste „bleibt / ruht“ zum Bestätigen.
- *B:* Alle Fehlersätze von vor dem 1. Dezember ruhen pauschal; nur neue zählen. Schnell, aber auch gute alte Übungssätze sind weg.
- *C:* Es bleibt, wie es ist; du meldest unfaire Sätze einzeln.
- *Grund für A:* Du behältst die Sätze, an denen du wirklich etwas lernst, und stolperst nicht mehr über die falschen.

**F4 – Wöchentliche Verbesserungen von selbst**
- *Was du heute siehst:* Im Wörter-Reiter steht manchmal „Neu ergänzt diese Woche“ – das sind neue Bedeutungen, die sonntags automatisch geprüft werden. Sätze, Markierungen und gemeldete Aufgaben prüft bisher niemand von selbst.
- *Problem:* Fehler findest meist du. Das soll die App übernehmen.
- *A (Empfohlen):* Jeden Sonntag prüft eine Lehrkraft alles Auffällige der Woche (neue Wörter, deine Meldungen, Sätze, die die App selbst als schwach erkennt) und spielt Verbesserungen von selbst ein. Du siehst eine Zeile „Diese Woche verbessert: …“ mit Liste. Dein Lernstand wird nie verändert.
- *B:* Die Prüfung läuft, aber eingespielt wird erst, wenn du die Liste bestätigt hast.
- *C:* Keine wöchentliche Prüfung; Verbesserungen nur, wenn du etwas meldest oder wir eine Runde wie diese machen.
- *Grund für A:* Jede Korrektur ist doppelt gegengelesen und rückholbar; mit B liegt wieder Arbeit bei dir. Die Prüfung verbraucht einmal pro Woche etwas von deinem Claude-Kontingent.

---

## Anhang – gesammelte offene Punkte (aus CLAUDE.md A4, `stand.md`, `kompass.md`) und wo sie landen

| Offener Punkt | Quelle | In dieser Runde |
|---|---|---|
| Test-Link v123 „Bedeutungen alle gleich lernen“ wartet auf „live“ | stand 10.12. | Voraussetzung / fährt mit |
| Lehrer-Hinweise zu Hauptsätzen (pass on, satisfied, squeeze, recognize, gut, witness, crossing, catch-up, margin) | stand 10.12. | Q1 |
| Wöchentliche Pflege-Routine, `xEx`/`col` gegen Wortart und Bedeutung prüfen | A4, stand 26.11. | Q5 |
| Wortpartner mit Deutsch, `squeeze into`, stillzulegende Sätze (`bad-later`) | stand 30.11. | Q1 (Liste) |
| Lehrer-Routine E8, Meldungen `flags` auswerten | A4, stand 03.11. | Q5 |
| „shore/shores“, Fehler-Karte für jede Übungsart, Wörter/Wendungen 80/20 | kommentare-sammlung | Q1 / Q2 / messen |
| Heute springt nach dem Öffnen, „Weiter“ nennt Ziel (K7), Warum ohne „a/b“ (N3), schwebender Weiter-Knopf Laptop (K6), K4 Prüfen auf 375 unter dem Rand, K5 Extra-Knopf Grammatik | stand 09.11., 13.11. | Q4 / Q2 |
| Gegenlesung Grammatik-Inhalte, err-0502/0046/0082/0608, mc.kwt6 | politur/grammatik-inhalt, stand | Q3 |
| Stimmen-Rückfall ins Netz, Messung echtes iPhone/Mac | stand 13.11., 26.11. | Q4 |
| Rote Tests `wortKern.spec:60`, `b10:81`; Dateizahl 122; Tempo-Reste 24.11. | stand | Q4 Punkt 8 |
| Lehrer-SOLL: „unfair“ → höchstens „Schwer“ auch am Folgetag; Einführung „Gefunden in“ bei langem Ursprungssatz | kompass R | Q1 (Gefunden in) / Q3 Punkt 4 |
| WT Schritt 2, Dein Können, Großpaket I Rest, großer Monitor, Wortarten/Zwillinge, Satzbank-Freigabe, R4/R6/R7 | A4, kompass | bewusst nicht (Abschnitt 3) |
