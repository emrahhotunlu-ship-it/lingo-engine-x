# O5 Preply: aus der Stunde werden Aufgaben

**Ziel:** Emrah bringt Lehrer-Feedback (Text) oder die Tonaufnahme der Stunde in die App und bekommt daraus noch am selben Tag passende, interaktive Aufgaben und eine ehrliche Auswertung seines Sprechens.
Emrah: „Feedback vom Lehrer auf Preply einfügen damit interaktive Aufgaben entstehen … noch cooler wäre es wenn ich die Audiofile einfügen könnte … bisher hat das nicht so gut geklappt … dass dann das genau bewertet wird“.
**Vorhanden:** `src/features/teacher/TeacherFeedbackScreen.tsx`, `actions.ts`, `src/prompts/teacherFeedback.ts` (Text → Korrekturen, Wörter, Übungsideen).

## Teil 1 – Text (bauen)
1. Prüfen, warum es bisher „nicht so gut geklappt“ hat: alle Wege mit erfundenen, realistischen Beispielen (kurze Chatnotiz, lange Liste, deutsch/englisch gemischt, unordentlich kopiert) durchspielen, Schwächen auflisten.
2. Ergebnis wird eine kurze **Stunden-Runde**: Korrekturen → Satz selbst verbessern, Wörter → Lernkarten mit gutem Satz und Übersetzung, Themen → passende Grammatik-Aufgaben aus dem geprüften Bestand, dazu 1–2 eigene Sätze. Ideen des Lehrers sind nie nur Text, sondern antippbar. Neue Wörter laufen durch die vorhandenen Qualitätstore.
3. Wiederkehrende Fehler aus mehreren Stunden erkennen und nennen („zum dritten Mal: depend on“).

## Teil 2 – Audio (erst Machbarkeit, dann Vorschlag, dann bauen)
Vergleiche mit echter Messung statt Vermutung:
- **A im Browser:** Spracherkennung (z. B. Whisper-Familie) über den vorhandenen Rechenkern onnxruntime im Hintergrund-Rechner. Größe (ein Artefakt-Stand darf höchstens 256 MB haben, Stimme und App belegen rund 220 MB), Zeit für 50 min Ton auf Mac/iPhone-Klasse, Speicher am iPhone, Formate mp3/m4a/wav.
- **B eigene kleine Seite** nur für die Umwandlung, Ergebnis als Text in die App.
- **C über einen Claude-Chat/Tagesauftrag:** Emrah lädt die Datei im Chat hoch, die Cloud schreibt den Text und legt ihn in die App. Größengrenzen klären.
Bewerten: Treffsicherheit bei Akzent, Trennung Lehrer/Emrah, Aufwand für Emrah am Handy, Datenschutz (Stimme des Lehrers: Ton nicht dauerhaft speichern).
Ergebnis: eine Seite `docs/umbau/offensive/preply-audio.md` mit Messwerten und einer klaren Empfehlung als FRAGE an Emrah; die empfohlene Fassung als lauffähigen Prototyp mit selbst erzeugtem Testton (Stimme der App), nie mit echten Aufnahmen.
4. **Auswertung des Sprechens** aus dem Text: häufigste Fehler mit Beleg-Satz, bessere Fassung, C1-Wendungen, Redeanteil, Vergleich mit der letzten Stunde. Keine erfundenen Zahlen, jede Aussage mit Zitat.

**Fertig, wenn:** Teil 1 gebaut und geprüft (`english-teacher`, `learning-scientist`, `data-guard`), Teil 2 mit Messwerten und Prototyp vorliegt.
