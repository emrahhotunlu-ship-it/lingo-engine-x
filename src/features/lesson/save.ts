import { useLive } from '../../data/live';
import { dayKey } from '../../domain/date';
import { readRepairs, repairId } from '../../domain/repair/repair';
import { repairsFromTeacher } from '../../domain/repair/sources';
import type { Lesson } from '../../domain/lesson/types';
import { wordGate } from '../../domain/lesson/verify';
import { knownKeys, addWord, wordKey, type AddOutcome } from '../vocab/list/actions';
import { saveRepairs } from '../repair/store';
import { markDone } from './store';

// Übernehmen aus einer Stunde (O5): Wörter über den einen Kartenweg (`addWord`, Stapel „Lehrer“), Korrekturen als Fehlersätze (`app/repair`).

/** Kennungen in `done`: Wörter bzw. Korrekturen dieser Stunde sind übernommen. Getrennt, damit ein fehlgeschlagenes Wort wiederholbar bleibt. */
export const SAVED = { words: 'sw', repairs: 'sr' } as const;
export const isSaved = (l: Lesson): boolean => l.done?.[SAVED.words] === 1 && l.done[SAVED.repairs] === 1;
export const startedLesson = (l: Lesson): boolean => Object.keys(l.done ?? {}).some((k) => k !== SAVED.words && k !== SAVED.repairs);

/**
 * Korrekturen, die als Fehlersatz gespeichert werden: nie bloßer Stil. Bei einer früheren Stunde (auch alte Einträge bis v133 ohne Merker) nur
 * Sätze, die es noch nicht gibt – sonst öffnete `addRepairs` längst erledigte wieder (Lernstand darf nicht sinken).
 */
export function repairPicks(l: Lesson, sel: readonly number[], have: ReadonlySet<string>, today: string): number[] {
  const fresh = dayKey(l.t) === today;
  return sel.filter((i) => {
    const c = l.corrections[i];
    return !!c && !c.style && (fresh || !have.has(repairId(c.wrong.trim())));
  });
}

/** Vorauswahl: feste Einheiten mit Satz, die es noch nicht als Karte gibt. */
export function defaultWords(l: Lesson): number[] {
  const known = knownKeys();
  return l.words.map((_, i) => i).filter((i) => wordGate(l.words[i]!) === 'ok' && !known.has(wordKey(l.words[i]!.en)));
}

export type TakeResult = { created: number; exists: number; failed: number; repairs: boolean };

export async function takeLesson(l: Lesson, words: readonly number[], corrections: readonly number[], today: string): Promise<TakeResult> {
  const out: TakeResult = { created: 0, exists: 0, failed: 0, repairs: true };
  // Nacheinander: jedes Wort einzeln über den einen Schreibpfad (Kap. 9).
  if (l.done?.[SAVED.words] !== 1) {
    for (const i of words) {
      const w = l.words[i];
      if (!w || wordGate(w) === 'no_example') continue;
      const r: AddOutcome = await addWord({ word: w.en, de: w.de, pos: w.pos || null, ex: w.ex }, 'teacher', today);
      if (r === 'created' || r === 'extended') out.created++;
      else if (r === 'exists') out.exists++;
      else out.failed++;
    }
    if (!out.failed) await markDone(l, SAVED.words, true);
  }
  if (l.done?.[SAVED.repairs] !== 1) {
    const have = new Set(readRepairs(useLive.getState().docs['app/repair'] ?? undefined).map((e) => e.id));
    const list = repairsFromTeacher(l.corrections, repairPicks(l, corrections, have, today), l.title || 'Preply');
    // Korrekturen aus einer Mitschrift stammen von Claude, nicht von der Lehrkraft: sie laufen durch den Eintritts-Wächter (`repair/gate.ts`).
    if (list.length) out.repairs = await saveRepairs(l.talk ? list.map((r) => ({ ...r, src: 'talk' as const })) : list);
    if (out.repairs) await markDone(l, SAVED.repairs, true);
  }
  return out;
}
