// Tagesweg: genau EINE Quelle für die Minuten der Pflicht-Schritte.
// Seit 28.12.2026 (Emrah: „Dann mach anwenden lieber optional. Pflicht ist Wörter jeden Tag 80% und 20% grammer.“) sind das jeden Tag zwei:
// Wörter 80 %, Grammatik der Rest (= 20 %). „Anwenden“ und der Wochen-Check sind freiwillig und haben kein Budget mehr.
// Vorher: 02.11. 40 % Wörter, 08.11. 60 %, 12.11.2026 70/20/10. Geblieben ist „mindestens 10 Minuten“ für die Wörter (Emrah 02.11.2026).
// Rein. Heute, die Kopfzeile der Übung, der Start der Wörter-Runde und die Einstellungen lesen alle diese Funktion.

/** Untergrenze der Wörter-Minuten (Emrah: „mindestens 10 Minuten“). */
export const WORDS_MIN = 10;
/** Anteil der Wörter am Tagesziel (bei 30 Minuten also 24). */
export const WORDS_SHARE = 0.8;
/** Untergrenze der Grammatik, damit auch ein kleines Tagesziel eine echte Runde hat (der Tag wird dann etwas länger als das Ziel). */
export const GRAMMAR_FLOOR = 3;

export type DayMinutes = { words: number; grammar: number; total: number };

/** Minuten der beiden Pflicht-Schritte für ein Tagesziel in Minuten. */
export function dayMinutes(goalMin: number): DayMinutes {
  const goal = Number.isFinite(goalMin) && goalMin > 0 ? Math.round(goalMin) : 25;
  const words = Math.max(WORDS_MIN, Math.round(goal * WORDS_SHARE));
  const grammar = Math.max(GRAMMAR_FLOOR, goal - words);
  return { words, grammar, total: words + grammar };
}

/** Grammatikaufgaben je Runde aus den Minuten (rund 0,8 Aufgaben je Minute, 3 bis 12). */
export const grammarTasksFor = (min: number): number => Math.min(12, Math.max(3, Math.round(min * 0.8)));

/** Fehlersätze, die in die Grammatikrunde eingemischt werden (höchstens 3; nichts fällig → keine). */
export const mixedErrorsFor = (fixDue: number | undefined): number => Math.min(3, Math.max(0, Math.floor(fixDue ?? 0)));
