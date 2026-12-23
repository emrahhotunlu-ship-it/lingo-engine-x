# O8 Anschlüsse: Fertiges sichtbar machen

**Gestartet 23.12.2026** auf `claude/umbau-fokus` (O1, O2, O4, O5, O6 sind darin).
**Ziel:** In den Paketen sind Bausteine fertig und getestet, die Emrah noch nicht sieht, weil der Bildschirm einem anderen Paket gehörte. Dieses Paket schließt sie an. Nichts Neues erfinden, keine Umbauten.
Emrah dazu: „übersetzungen oder claude satz überprüfungen relativ lange“, „welches Level ich habe … und der Progress“, „feedback vom lehrer auf preply“.

## Aufgaben (in dieser Reihenfolge, nach Wirkung)
1. **Eigener Satz in der Wörter-App blockiert nicht mehr.** Heute wartet Emrah auf Claude, bevor es weitergeht. Mit `submitCheck('own', vars, meta)` aus `src/ai/checks.ts` abgeben, Buchung wiederholbar in `defineCheck({ done })`, dem Modul über `VocabAi` hereinreichen. Vorbild: `src/modules/apply/ui/bridgeCheck.ts` und `LateResults.tsx` (O4). Das Ergebnis erscheint, wenn er wartet, sofort (Urteil zuerst über `readPartial`, Erklärung danach), sonst am Ende der Runde. Nie doppelt buchen, nie verloren gehen (App zu, kein Netz).
2. **Doppelte Wartezeit:** `judge.ts` fragt ein zweites Mal, wenn ein anderes Wort statt des Zielworts dasteht. Vorschlag aus O2: gleich als „ausgewichen“ werten, wenn `at` im Text steht. Vorher `learning-scientist` fragen; sagt er nein, bleibt es.
3. **Satz am Rundenende:** `useRoundMoment(seit, fertig)` und `MomentLine` aus `src/features/progress/stand/index.ts` in `src/modules/vocab/ui/LearnScreen.tsx` bzw. `src/areas`/`wortschatz.tsx` einbauen. Die Modulgrenze der Wörter-App bleibt (Test `isolation`), also hereinreichen statt importieren.
4. **Vorab-Übersetzung ohne Tipp zeigen:** `src/ui/exercise/SentenceDe.tsx`: `de?.trim() || fresh || knownDe(en)`. Achtung: Vor der Antwort darf Deutsch nie die Lösung verraten.
5. **Lehrer-Wörter zuerst:** Karten mit `src: 'teacher'`, die noch nie eingeführt wurden, bei der Einführung vorziehen (15 warten seit 06.11.). Menge neuer Wörter je Tag bleibt.
6. **Ein Wort für eine Sache:** „bildest du selbst“ als große Zahl aus der Wörter-Übersicht nehmen (steht still); „Fest/Wackelt“-Texte angleichen: `src/features/vocab/atlas/WordSky.tsx:331,339`, `src/features/vocab/hub/Sections.tsx:92-94`, `hx.de.ts:29-30`, `stx.de.ts:29,41` (und Englisch). Regel: sicher / fast sicher / lernst du.
7. **Fortschritt:** Themennamen der Grammatik über `topicName` aus `src/features/grammar/topicUi` (Alltagsnamen).
8. **Schalter „Claude-Stimme“** in Einstellungen › Stimme (`claudeVoiceOffered`, `setClaudeVoice`, `useClaudeVoice`), nur sichtbar, wo es sie gibt; bei `denied` der Satz „Im Menü der Seite ausgeschaltet“.
9. **`src/ui/Sheet.tsx`:** Escape schließt das Blatt, beendet aber nicht zugleich das Vorlesen (`preventDefault()`).
10. **Lange Mitschriften:** `TALK_MAX_BYTES` in `src/domain/lesson/transcript.ts` an den Vertrag 0.2.111 anpassen (`contract/`, Grenze dort nachlesen, Reserve lassen; auf altem Vertrag bleibt die alte Grenze).

## Grenzen
- Nicht anfassen: `src/styles`, `src/features/today`, `src/modules/vocab/ui/LearnCard.tsx`, `src/modules/vocab/ui/ExerciseShell.tsx` – dort arbeitet das Design-Paket (`claude/offensive-look`). Brauchst du dort etwas: kleinste mögliche Stelle, im Status nennen.
- Aussehen nur aus vorhandenen Bausteinen und Farb-Variablen, `geschmack.md` lesen (neutral, keine doppelten Angaben, keine neuen Kästen).
- Größengrenzen: nichts selbst freigeben. Reicht eine nicht, gemessenen Wert und Vorschlag in den Status.
- Bekannt rot, wird woanders behoben: `c1pack.spec.ts:72`, `phase5-a11y`, Wackler `judgeUi.spec.ts`, `c1xErr` „Taste N“, `weighting`.

**Fertig, wenn:** Punkte 1 bis 10 erledigt oder mit Grund abgelehnt sind, `data-guard` (Punkt 1, 5) und `learning-scientist` (1, 2, 4, 5) ohne Blocker, `verify:fast` grün bis auf die bekannten Fälle, Status in `status/o8.md` mit genauen Klicks zum Testen.
