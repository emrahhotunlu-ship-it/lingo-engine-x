import type { Lex } from './types';

// Mehrere Bedeutungen je Wort (Emrah 30.11.2026, S2 „nacheinander“), leicht und ohne weitere Abhängigkeiten, weil der Katalog (catalog.ts) es
// in jeder Ansicht braucht: wann eine Bedeutung sitzt und ob die nächste noch wartet. Die übrigen Teile stehen in senses.ts.

type Doc = Record<string, unknown>;
/** Noch nicht eingeführt (wie `isNewLex` in catalog.ts; hier eigen, weil catalog.ts diese Datei nutzt). */
const isNewLex = (l: Pick<Lex, 'intro'>): boolean => l.intro === null;

/** „Wartet auf“ einer Karte (`sw`), tolerant: nur ein gültiger Pfad unter `vocab/`, nie die Karte selbst. */
export function waitOf(doc: Doc | null | undefined, self?: string): string | null {
  const sw = doc?.sw;
  return typeof sw === 'string' && /^vocab\/[^/]{1,80}$/.test(sw) && sw !== self ? sw : null;
}

/**
 * Wann sitzt eine Bedeutung so weit, dass die nächste eingeführt werden darf? Eingeführt und entweder Stufe ≥ 4 (an zwei Lerntagen nach der
 * Einführung frei richtig abgerufen, ladder.ts) oder die führende Spur hält ≥ 7 Tage (übernommene Wörter ohne Belege).
 * Stufe 3 allein reicht NICHT: sie wird schon am Einführungstag durch die Lernschritte erreicht.
 */
export const SITS_MIN_LV = 4;
export const SITS_MIN_DAYS = 7;
export function senseSits(l: Lex): boolean {
  if (isNewLex(l)) return false;
  return l.lv >= SITS_MIN_LV || (l.b ?? l.u).s >= SITS_MIN_DAYS;
}

/**
 * Wartet die Karte noch? Nur eine noch nicht eingeführte Karte mit `sw` wartet, und nur solange die vorige Bedeutung im Bestand ist und nicht
 * sitzt (`prev` = Lexem der vorigen Bedeutung; `null` = fehlt, pausiert oder zusammengeführt → nicht mehr warten, nie festhängen).
 */
export function waits(l: Lex, prev: Lex | null): boolean {
  return isNewLex(l) && !!prev && !senseSits(prev);
}

