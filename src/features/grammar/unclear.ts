import { create } from 'zustand';
import { useClock } from '../../app/clock';
import { getWriter } from '../../data';
import { useLive } from '../../data/live';
import { validateDoc } from '../../data/validate';
import { afterEasier, afterUnclear, unclearPatch } from '../../domain/grammar/unclear';
import type { GrammarAnswer, GrammarTask } from '../../domain/learn/types';
import { logError } from '../../platform/diagnostics';
import { KEY_PREFIX, local } from '../../platform/storage';
import { recordFlag } from '../tutor/flagLog';

// „Verstehe ich nicht“ (Offensive O4): merkt sich, bei welchen Aufgaben dieses Lerntags der Knopf VOR der Antwort gedrückt wurde (`rateUnclear`, die eine
// Stelle der Wertung für jede Oberfläche), schreibt das Muster ergänzend ins Thema (`grammar/<thema>.nu`) und meldet die Aufgabe der Inhaltspflege
// (`log/<tag>.flags`, Grund `unclear`, wöchentliche Prüfung wie bei „Aufgabe war unfair“). Nach der Antwort gedrückt: Merker und Meldung, die
// Wertung bleibt (sonst ginge der Fehlersatz verloren, Prüfbefund data-guard 23.12.2026).

const keyOf = (t: Pick<GrammarTask, 'topic' | 'key'>): string => `${useClock.getState().today}|${t.topic}|${t.key}`;
/** `true` = vor der Antwort gedrückt (wertet die Antwort um), `false` = erst danach. */
/** Merker im Browser: nach dem Neuladen steht dieselbe Aufgabe wieder da, und die Zusage „zählt nicht als Fehler“ gilt weiter. */
const STORE = `${KEY_PREFIX}gu`;
const stored = (): Map<string, boolean> => {
  const v = local.getJson<unknown>(STORE);
  const today = `${useClock.getState().today}|`;
  return new Map(Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string' && k.startsWith(today)).map((k) => [k, true]) : []);
};
export const useUnclear = create<{ keys: ReadonlyMap<string, boolean> }>(() => ({ keys: stored() }));
export const wasUnclear = (t: Pick<GrammarTask, 'topic' | 'key'>): boolean => useUnclear.getState().keys.get(keyOf(t)) === true;

/** Wertung einer Antwort nach „Verstehe ich nicht“ bzw. einer leichteren Aufgabe danach. */
export const rateUnclear = (a: GrammarAnswer): GrammarAnswer => (wasUnclear(a.task) ? afterUnclear(a) : a.task.soft ? afterEasier(a) : a);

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

/** Neues Thema ohne Dokument: der Vermerk wartet auf die erste gebuchte Antwort (sie legt das Dokument an). */
const open = new Map<string, { topic: string; pat: string; day: string }>();
let watching = false;
function later(topic: string, pat: string, day: string): void {
  open.set(`${topic}|${pat}`, { topic, pat, day });
  if (watching) return;
  watching = true;
  useLive.subscribe((s) => {
    if (!open.size) return;
    for (const [k, x] of [...open]) {
      if (!s.collections.grammar?.has(x.topic)) continue;
      open.delete(k);
      void saveUnclear(x.topic, x.pat, x.day);
    }
  });
}

export function markTaskUnclear(task: GrammarTask, pat: string | null, checked: boolean): void {
  const key = keyOf(task);
  if (useUnclear.getState().keys.has(key)) return;
  useUnclear.setState((s) => ({ keys: new Map([...s.keys, [key, !checked]]) }));
  local.set(STORE, JSON.stringify([...useUnclear.getState().keys].filter(([, before]) => before).map(([k]) => k)));
  const day = useClock.getState().today;
  if (pat) {
    if (useLive.getState().collections.grammar?.has(task.topic)) void saveUnclear(task.topic, pat, day);
    else later(task.topic, pat, day);
  }
  void recordFlag(day, { t: Date.now(), id: `nu:${task.key}`, topic: task.topic, q: task.prompt, given: '', ans: task.answer, r: 'unclear' });
}
