import { create } from 'zustand';
import { useClock } from '../../app/clock';
import { getWriter } from '../../data';
import { validateDoc } from '../../data/validate';
import { unclearPatch } from '../../domain/grammar/unclear';
import type { GrammarTask } from '../../domain/learn/types';
import { logError } from '../../platform/diagnostics';
import { recordFlag } from '../tutor/flagLog';

// „Verstehe ich nicht“ (Offensive O4): merkt sich, bei welchen Aufgaben dieser Ansicht der Knopf gedrückt wurde (Wertung in `session.ts`), schreibt
// das Muster ergänzend ins Thema (`grammar/<thema>.nu`) und meldet die Aufgabe der Inhaltspflege (`log/<tag>.flags`, Grund `unclear`, wöchentliche
// Prüfung wie bei „Aufgabe war unfair“). Nur auf Tipp, je Aufgabe einmal.

const keyOf = (t: Pick<GrammarTask, 'topic' | 'key'>): string => `${t.topic}|${t.key}`;
export const useUnclear = create<{ keys: ReadonlySet<string> }>(() => ({ keys: new Set() }));
export const wasUnclear = (t: Pick<GrammarTask, 'topic' | 'key'>): boolean => useUnclear.getState().keys.has(keyOf(t));

/** Muster als „nicht verstanden“ vermerken; `true` = geschrieben. Legt kein Thema-Dokument an. */
export async function saveUnclear(topic: string, pat: string, day: string): Promise<boolean> {
  const writer = getWriter();
  if (!writer) return false;
  const path = `grammar/${topic}`;
  let done = false;
  try {
    await writer.transform(path, (cur) => {
      if (!cur || !validateDoc(path, cur).ok) return null;
      const patch = unclearPatch(cur, pat, day);
      if (!patch) return null;
      done = true;
      return { update: patch };
    });
  } catch (err) {
    logError('grammar:unclear', err, path);
    return false;
  }
  return done;
}

export function markTaskUnclear(task: GrammarTask, pat: string | null): void {
  if (wasUnclear(task)) return;
  useUnclear.setState((s) => ({ keys: new Set([...s.keys, keyOf(task)]) }));
  const day = useClock.getState().today;
  if (pat) void saveUnclear(task.topic, pat, day);
  void recordFlag(day, { t: Date.now(), id: `nu:${task.key}`, topic: task.topic, q: task.prompt, given: '', ans: task.answer, r: 'unclear' });
}
