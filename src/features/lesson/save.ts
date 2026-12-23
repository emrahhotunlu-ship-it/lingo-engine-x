import { repairsFromTeacher } from '../../domain/repair/sources';
import type { Lesson } from '../../domain/lesson/types';
import { wordGate } from '../../domain/lesson/verify';
import { knownKeys, addWord, wordKey, type AddOutcome } from '../vocab/list/actions';
import { saveRepairs } from '../repair/store';
import { markDone } from './store';

// Übernehmen aus einer Stunde (O5): Wörter über den einen Kartenweg (`addWord`, Stapel „Lehrer“), Korrekturen als Fehlersätze (`app/repair`).

/** Kennung in `done`: Wörter und Korrekturen dieser Stunde sind übernommen (ein zweites Mal würde erledigte Fehlersätze wieder öffnen). */
export const SAVED = 'saved';

/** Vorauswahl: feste Einheiten mit Satz, die es noch nicht als Karte gibt. */
export function defaultWords(l: Lesson): number[] {
  const known = knownKeys();
  return l.words.map((_, i) => i).filter((i) => wordGate(l.words[i]!) === 'ok' && !known.has(wordKey(l.words[i]!.en)));
}

export type TakeResult = { created: number; exists: number; failed: number; repairs: boolean };

export async function takeLesson(l: Lesson, words: readonly number[], corrections: readonly number[], today: string): Promise<TakeResult> {
  const out: TakeResult = { created: 0, exists: 0, failed: 0, repairs: true };
  // Nacheinander: jedes Wort einzeln über den einen Schreibpfad (Kap. 9).
  for (const i of words) {
    const w = l.words[i];
    if (!w || wordGate(w) === 'no_example') continue;
    const r: AddOutcome = await addWord({ word: w.en, de: w.de, pos: w.pos || null, ex: w.ex }, 'teacher', today);
    if (r === 'created' || r === 'extended') out.created++;
    else if (r === 'exists') out.exists++;
    else out.failed++;
  }
  if (l.done?.[SAVED] !== 1) {
    const list = repairsFromTeacher(l.corrections, corrections, l.title || 'Preply');
    if (list.length) out.repairs = await saveRepairs(list);
    if (out.repairs && !out.failed) await markDone(l, SAVED, true);
  }
  return out;
}
