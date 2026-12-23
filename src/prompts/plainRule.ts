// Sprachregel aller Grammatik- und Anwenden-Vorlagen (Offensive O4, Emrah 23.12.2026): Claude erklärt ohne Fachwörter. Die App prüft die Antwort
// zusätzlich selbst: `domain/grammar/terms.ts` setzt hinter jeden trotzdem benutzten Begriff ein Mini-Beispiel.
export const PLAIN_RULE =
  '- Plain language: the learner does not know grammar terms. In every explanation show the actual English words instead of naming the form: „had signed“, not Past Perfect or Partizip; „who/what does it“, not Subjekt; „was checked“, not Passiv. If a term is truly unavoidable, put a two-word example in brackets right after it. Say what the sentence means or why the form fits the situation, in words a colleague without grammar knowledge understands at first reading.';

/** Reiner Vertipper (O4, Punkt 8). */
export const TYPO_RULE = '- A plain typing slip (Otherwhise, challanged, recieve) is not a grammar error: it never makes a verdict wrong.';
