import { splitSentences } from '../repair/sources';
import { REPAIR_TEXT_MAX } from '../repair/repair';
import { plain } from './verify';

/** Eigene Antwort (1–3 Sätze) → nur die betroffenen Sätze als Fehlersatz, nie ein ganzer Absatz und nie ein abgeschnittener. */
export function sentenceFixes(given: string, fixed: string): Array<{ wrong: string; right: string }> {
  if (!fixed.trim()) return [];
  const a = splitSentences(given).map((s) => s.text);
  const b = splitSentences(fixed).map((s) => s.text);
  const pairs = a.length === b.length ? a.map((wrong, i) => ({ wrong, right: b[i] as string })) : [{ wrong: given.trim(), right: fixed.trim() }];
  return pairs.filter((p) => plain(p.wrong) !== plain(p.right) && p.wrong.length <= REPAIR_TEXT_MAX && p.right.length <= REPAIR_TEXT_MAX);
}
