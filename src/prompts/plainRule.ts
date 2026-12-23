// Sprachregel aller Grammatik- und Anwenden-Vorlagen (Offensive O4, Emrah 23.12.2026): Claude erklärt ohne Fachwörter. Die App prüft die Antwort
// zusätzlich selbst: `domain/grammar/terms.ts` setzt hinter jeden trotzdem benutzten Begriff ein Mini-Beispiel.
export const PLAIN_RULE =
  '- Plain language: the learner knows no grammar terms. In explanations show the English words instead of naming the form (had signed, not Past Perfect; was checked, not Passiv). If a term is unavoidable, add a two-word example in brackets. Say why the form fits the meaning, in words anyone understands at first reading.';

/** Reiner Vertipper (O4, Punkt 8). */
export const TYPO_RULE =
  '- A plain typing slip (Otherwhise, challanged, recieve) is not a grammar error: it never makes a verdict wrong. It is only a slip if the letters give no other English word or word form. A missing or wrong ending (-s, -ed, -ing), a wrong verb form or a wrong small word is never a slip.';
