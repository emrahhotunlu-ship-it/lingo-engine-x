import { dayKey } from '../../date';
import { liveErrorsOf } from '../../grammar/errors';
import type { LearnWeek } from './learnWeek';
import { bestSentence, type OwnSentence } from './sentences';
import { nextSafe, type SafeDelta, type WordEvent, type WordUnit } from './words';

// Paket O6 „Wochenrückblick“: höchstens fünf Sätze, fest gerechnet, ohne KI. Fehlt für einen Satz der Beleg, entfällt er.

type Doc = Readonly<Record<string, unknown>>;

export type Tough = { kind: 'word'; word: string; path: string; n: number } | { kind: 'topic'; topic: string; n: number };

/** Hartnäckigster Fehler der Woche: das Wort mit den meisten falschen Tagen oder das Grammatikthema mit den meisten neuen Fehlern, je mindestens 2. */
export function toughest(i: { events: readonly WordEvent[]; units: readonly WordUnit[]; grammar: ReadonlyMap<string, Doc>; days: readonly string[] }): Tough | null {
  const week = new Set(i.days);
  const byPath = new Map<string, Set<string>>();
  for (const e of i.events) {
    if (e.note !== 1) continue;
    const d = dayKey(e.t);
    if (!week.has(d)) continue;
    const s = byPath.get(e.path) ?? new Set<string>();
    s.add(d);
    byPath.set(e.path, s);
  }
  const heads = new Map(i.units.map((u) => [u.path, u.head]));
  const word = [...byPath]
    .filter(([p, s]) => s.size >= 2 && heads.has(p))
    .sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))[0];
  const topic = [...i.grammar]
    .map(([id, doc]) => [id, liveErrorsOf(doc, id).filter((e) => typeof e.t === 'number' && week.has(dayKey(e.t))).length] as const)
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (word && (!topic || word[1].size >= topic[1])) return { kind: 'word', word: heads.get(word[0])!, path: word[0], n: word[1].size };
  return topic ? { kind: 'topic', topic: topic[0], n: topic[1] } : null;
}

export type ReviewLine =
  | { id: 'days'; done: number; goal: number; reached: boolean; paused: boolean }
  | { id: 'words'; gained: WordUnit[]; lost: WordUnit[] }
  | { id: 'sentence'; s: OwnSentence }
  | { id: 'tough'; t: Tough }
  | { id: 'plan'; almost: WordUnit[]; pattern: string | null };

export const REVIEW_MAX = 5;

export function reviewLines(i: { week: LearnWeek; delta: SafeDelta | null; sentences: readonly OwnSentence[]; tough: Tough | null; units: readonly WordUnit[]; pattern: string | null }): ReviewLine[] {
  const out: ReviewLine[] = [{ id: 'days', done: i.week.done, goal: i.week.goal, reached: i.week.reached, paused: i.week.days.some((d) => d.state === 'pause') }];
  if (i.delta && (i.delta.gained.length || i.delta.lost.length)) out.push({ id: 'words', gained: i.delta.gained, lost: i.delta.lost });
  const days = new Set(i.week.days.map((d) => d.day));
  const best = bestSentence(i.sentences.filter((s) => days.has(s.d)));
  if (best) out.push({ id: 'sentence', s: best });
  if (i.tough) out.push({ id: 'tough', t: i.tough });
  const almost = nextSafe(i.units);
  if (almost.length || i.pattern) out.push({ id: 'plan', almost: almost.slice(0, 3), pattern: i.pattern });
  return out.slice(0, REVIEW_MAX);
}
