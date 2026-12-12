// Polierrunde 2 Q3 Punkt 2 (docs/umbau/politur-2/plan.md): Regel „neuer Fehlersatz nur mit Urteil echter Fehler“ für die Satz-Prüfungen
// `produce-check@2` und `activate-check` (Felder `verdict`, `errType`, `usesTarget` bzw. `targets`). Rein. Die Brücke „Eigener Satz“ hat ihre
// eigene Regel (`realError` in modules/apply/domain/bridgeResult.ts), weil ihr Urteil anders aufgebaut ist.

/** Fehlerarten, die eine Lehrkraft klar anstreicht. `register`, `word_choice` („klingt anders“) und `other` (auch Rückfall ohne Angabe) nicht. */
const REAL_TYPES: ReadonlySet<string> = new Set(['prep', 'false_friend', 'word_order', 'tense', 'article', 'collocation']);

/**
 * Wird ein eigener Satz zum Fehlersatz (Emrah F3 = A)? Nur bei einem echten Fehler laut Claudes Urteil (dieselbe Antwort, kein weiterer Aufruf):
 * - „falsch“ heißt in beiden Vorlagen „Zielwort fehlt, falsch benutzt oder falsche Bedeutung“. Ein Fehlersatz nur, wenn das Wort benutzt, aber
 *   falsch eingesetzt wurde (learning-scientist 12.12.2026): Ein richtiger Satz ohne das Zielwort ist kein Grammatikfehler; das verpasste Wort
 *   bucht der Wortplan schon.
 * - „fast richtig“ nur mit einer klaren Fehlerart (`REAL_TYPES`).
 */
export function realSentenceError(out: { verdict: string; errType?: string | null; usesTarget?: boolean; targets?: readonly { used: boolean; correct: boolean }[] }): boolean {
  if (out.verdict === 'wrong') {
    if (out.usesTarget === false) return false;
    if (out.targets && !out.targets.some((t) => t.used && !t.correct)) return false;
    return true;
  }
  return out.verdict === 'minor' && REAL_TYPES.has(out.errType ?? '');
}
