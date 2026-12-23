# O4 Grammatik und Anwenden verständlich

**Gestartet 23.12.2026** (O1, O2, O5 sind in `claude/umbau-fokus`).
**Ziel:** Emrah versteht jede Aufgabe beim ersten Lesen und lernt daran etwas, das er im Job sagt oder schreibt.
Emrah: „manchmal stehen Sachen, die ich auf Deutsch nicht verstehe, so was wie Passiv Partizip als Anwende-Übung … keine Ahnung was das ist … aber die App checkt das alles nicht“. Schon am 07.12.: „3. Form, passiver Sinn … viel zu komplex und ohne Hilfe“.

## Aufgaben
1. **Fachwort-Inventar:** alle Grammatikbegriffe, die Emrah sehen kann (Mustername, Aufgabentext, Regel, Erklärung, Claude-Antworten). Je Begriff ein Alltagsname plus Mini-Beispiel; der Fachbegriff höchstens klein dahinter. Regel als Test festhalten: kein Begriff aus der Liste ohne Erklärung im selben Bild. Auch für Claude-Texte (Vorgabe in den Vorlagen, Prüfung der Antwort).
2. **Aufgabe vom Sinn her:** erst Situation und Aussage („Sag, dass der Vertrag schon geprüft war, bevor …“), dann Satz, dann das Muster. Nicht: „Schreib einen Satz mit Muster X“.
3. **Stufen statt Sprung:** Muster ansehen → Satz ergänzen → Satz umbauen → eigener Satz. Die App steigt erst weiter, wenn die Stufe sitzt, und geht bei zwei Fehlern eine zurück. Vorhandenes nutzen (`grosspaket-g.md`, P3/P4 aus `politur/plan.md`), nichts doppelt bauen.
4. **„Verstehe ich nicht“** an jeder Aufgabe: einfachere Erklärung und leichtere Aufgabe zum selben Muster; zählt nicht als Fehler. Die App merkt sich, welche Muster unverständlich waren, und meldet sie der Inhaltspflege.
5. **Aufgaben-Audit** durch `english-teacher`: alle Anwenden-Muster und eine Stichprobe von mindestens 100 Grammatik-Aufgaben: verständlich, eindeutig, nützlich im Business, fair? Schwache ruhen lassen oder neu schreiben (nichts löschen).
6. **Auswahl nach Bedarf:** die nächsten Aufgaben kommen aus den eigenen Fehlern und Unsicherheiten, mit einem Satz „Warum diese Aufgabe“.

7. **Nicht auf Claude warten** (Wünsche aus `status/o2.md`): Urteil zuerst zeigen (`useAsk` liefert `partial`, `readPartial` aus `src/ai/partial.ts`), Erklärung folgt; Brücken-Satz über `submitCheck` (`src/ai/checks.ts`) abgeben und weiterlernen. Teil-Antworten nur anzeigen, nie damit buchen.
8. **Aus der Bedienprüfung vom 23.12.** (an der echten App nachprüfen, beheben, was zutrifft): Am kleinen Handy darf die Tastatur die Grammatik-Lücke nicht verdecken (Situation einklappen, Lücke nach oben). Mit Hilfe gelöst zählt nie als „ohne Hilfe“ oder „sitzt“. Tippfehler sind kein Grammatikfehler. Tippfeld und Auswahlknöpfe nie gleichzeitig. Wer nach dem Ergebnis herausgeht, macht mit der nächsten Aufgabe weiter.

**Aussehen:** Farben und Material kommen aus dem laufenden Design-Paket (`claude/offensive-look`), hier nichts an `src/styles`, `src/ui` oder `src/features/today` ändern. `geschmack.md` lesen: keine flachen Kästen, kein loser Text, nichts doppelt.

**Fertig, wenn:** Audit-Liste abgearbeitet, `english-teacher` und `learning-scientist` ohne Blocker, `verify:fast` grün.
