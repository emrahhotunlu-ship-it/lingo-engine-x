import { alignWords } from '../answer/align';
import type { LessonCorrection } from './types';
import { plain } from './verify';

// Wiederkehrende Fehler über mehrere Stunden (O5): „zum dritten Mal: depend on“. Gezählt werden Stunden, nicht Fundstellen.

const SMALL = new Set(['a', 'an', 'the', 'of', 'on', 'in', 'at', 'to', 'for', 'with', 'by', 'from', 'about', 'since', 'is', 'are', 'was', 'were', 'has', 'have', 'had', 'be', 'been', 'do', 'does', 'did', 'will', 'would', 'and', 'i', 'it', 'that']);

/** Schlüssel in Vergleichsform: „depends on“ und „depend on“ sind derselbe Fehler. */
export const keyForm = (k: string): string =>
  plain(k)
    .replace(/^to /, '')
    .split(' ')
    .map((w) => (w.length > 4 ? w.replace(/(?:ies)$/, 'y').replace(/(?:[^s])s$/, (m) => m.slice(0, -1)) : w))
    .join(' ');

/** Schlüssel aus den Sätzen selbst, falls Claude keinen nennt: das geänderte Wort, bei kleinen Wörtern mit dem Wort davor („depends on“). */
export function keyFromDiff(wrong: string, right: string): string {
  let prev = '';
  for (const o of alignWords(wrong, right)) {
    const e = plain(o.expected ?? '');
    if (o.op === 'eq') {
      prev = e;
      continue;
    }
    if (!e) continue;
    return keyForm(SMALL.has(e) && prev ? `${prev} ${e}` : e);
  }
  return '';
}

export const keysOfCorrection = (c: LessonCorrection): string[] => [...new Set([keyForm(c.key ?? ''), keyFromDiff(c.wrong, c.right)])].filter((k) => k && !k.split(' ').every((w) => SMALL.has(w)));

export type Recurring = { label: string; n: number; idx: number };
type Past = { id: string; t: number; corrections?: unknown };

const asCorr = (v: unknown): LessonCorrection[] =>
  Array.isArray(v) ? v.filter((c): c is LessonCorrection => !!c && typeof c === 'object' && typeof (c as LessonCorrection).wrong === 'string' && typeof (c as LessonCorrection).right === 'string' && !(c as LessonCorrection).style) : [];

/** Fehler dieser Stunde, die schon in früheren Stunden vorkamen; `n` = in wie vielen Stunden insgesamt. Häufigste zuerst. */
export function recurring(cur: Past, all: readonly Past[]): Recurring[] {
  const earlier = all.filter((x) => x.id !== cur.id && x.t <= cur.t).map((x) => new Set(asCorr(x.corrections).flatMap(keysOfCorrection)));
  const out: Recurring[] = [];
  const seen = new Set<string>();
  (Array.isArray(cur.corrections) ? (cur.corrections as unknown[]) : []).forEach((raw, idx) => {
    const c = asCorr([raw])[0];
    if (!c) return;
    const keys = keysOfCorrection(c);
    const n = earlier.filter((s) => keys.some((k) => s.has(k))).length;
    const label = c.key?.trim() || keys[0] || '';
    if (!n || !label || seen.has(keyForm(label))) return;
    seen.add(keyForm(label));
    out.push({ label, n: n + 1, idx });
  });
  return out.sort((a, b) => b.n - a.n);
}
