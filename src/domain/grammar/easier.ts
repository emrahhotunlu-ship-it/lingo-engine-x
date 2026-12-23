import type { GrammarTask, GrammarTaskType } from '../learn/types';
import { hash32 } from '../random';
import { patternOf } from './patterns';
import { allSeedTasks, wholeSentence, type InputProfile } from './tasks';

// Leichtere Aufgabe zum selben Muster nach „Verstehe ich nicht“ (Offensive O4): eine leichtere Form aus dem geprüften Vorrat. Rein.

/** Schwierigkeit der Form: auswählen < ergänzen < Fehler finden < umbauen. */
const RANK: Record<GrammarTaskType, number> = { mc: 0, meaning: 0, gap: 1, find: 2, kwt: 3, transform: 3, correct: 3 };
const patIdOf = (t: GrammarTask): string | null => patternOf(t)?.id ?? t.pat ?? null;

/** Eine leichtere geprüfte Aufgabe zum selben Muster (Auswahl: eine andere Auswahl). Ungesehene zuerst, fest je Aufgabe; sonst `null`. */
export function easierTask(task: GrammarTask, o: { seen?: ReadonlySet<string>; avoid?: ReadonlySet<string>; profile?: InputProfile; pool?: readonly GrammarTask[] } = {}): GrammarTask | null {
  const pat = patIdOf(task);
  if (!pat) return null;
  const cur = RANK[task.type];
  const cands = (o.pool ?? allSeedTasks()).filter(
    (t) => t.topic === task.topic && t.key !== task.key && t.prompt !== task.prompt && !o.avoid?.has(t.key) && RANK[t.type] <= Math.max(0, cur - 1) && !(o.profile === 'touch' && wholeSentence(t)) && patIdOf(t) === pat,
  );
  const want = Math.max(0, cur - 1);
  // Bedeutungspaare nur, wenn es keine Auswahl oder Lücke gibt: sie fragen nach der Regel, nicht nach dem Satz.
  const score = (t: GrammarTask): number => (o.seen?.has(t.key) ? 10 : 0) + (want - RANK[t.type]) + (t.type === 'meaning' ? 2 : 0);
  const best = [...cands].sort((a, b) => score(a) - score(b) || hash32(`${task.key}|${a.key}`) - hash32(`${task.key}|${b.key}`))[0];
  return best ? { ...best, errorT: null, soft: true as const, ...(task.fo ? { fo: task.fo } : {}), ...(task.warm ? { warm: task.warm } : {}) } : null;
}
