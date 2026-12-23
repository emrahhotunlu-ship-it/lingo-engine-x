import { useMemo } from 'react';
import { useClock } from '../../../app/clock';
import { useSettings } from '../../../app/settings';
import { useLive } from '../../../data/live';
import { readAssess } from '../../../domain/assessment/envelope';
import { readC1 } from '../../../domain/c1/c1doc';
import { chapterState, type ChapterStateResult } from '../../../domain/c1/state';
import { addDays } from '../../../domain/date';
import { patternById } from '../../../domain/grammar/patterns';
import { k1Measure } from '../../../domain/metrics/c1';
import { outPath } from '../../../domain/nbdrill/outDoc';
import { levelStatement, pathBlocks, WRITING_DAYS, type LevelStatement, type PathBlock } from '../../../domain/progress/stand/path';
import { ownSentences, writingStats, type OwnSentence } from '../../../domain/progress/stand/sentences';
import { safeDelta } from '../../../domain/progress/stand/words';
import { focusFor, focusOptions, readWf } from '../../../domain/progress/weekly3';
import { useChosenChapter } from '../../c1/chosen';
import { useDocsOnce } from '../useOnce';
import type { WordStand } from './useWordStand';

// Paket O6: Daten für „Weg zu C1“ und die eigenen Sätze. Die geprüften Texte (`out/<Monat>`) werden einmal gelesen, solange die Seite offen ist.

type Doc = Record<string, unknown>;
const EMPTY = new Map<string, Doc>();

/** Monatsdokumente mit geprüften Texten der letzten rund 90 Tage. */
export function useOwnSentences(): { sentences: OwnSentence[]; docs: Doc[]; ready: boolean } {
  const today = useClock((s) => s.today);
  const live = useLive((s) => s.status === 'ready');
  const paths = useMemo(() => [...new Set([0, 28, 56, 84].map((k) => outPath(addDays(today, -k))))], [today]);
  const once = useDocsOnce(paths, live);
  return useMemo(() => {
    const docs = [...once.value.values()];
    return { sentences: ownSentences(docs), docs, ready: once.status !== 'loading' };
  }, [once]);
}

export function useChapters(): ChapterStateResult {
  const today = useClock((s) => s.today);
  const nowMs = useClock((s) => s.now);
  const grammar = useLive((s) => s.collections.grammar) ?? EMPTY;
  const chosen = useChosenChapter();
  return useMemo(() => chapterState({ docs: grammar, today, nowMs, chosen }), [grammar, today, nowMs, chosen]);
}

/** Das nächste Grammatik-Muster: Emrahs gültige Wochenwahl, sonst das schwächste schon begonnene im aktuellen Kapitel. */
export function useNextPattern(): string | null {
  const today = useClock((s) => s.today);
  const grammar = useLive((s) => s.collections.grammar) ?? EMPTY;
  const wf = useLive((s) => (s.docs['app/profile'] as Doc | undefined)?.wf);
  const chosen = useChosenChapter();
  return useMemo(() => {
    const t = readWf(wf).at(-1)?.t;
    const picked = focusFor(wf, { planAt: t ? t + 1 : null, day: today });
    return picked ?? focusOptions({ grammar, today, confusion: null, chosen })[0]?.pat ?? null;
  }, [grammar, today, wf, chosen]);
}

export function usePath(stand: WordStand): { level: LevelStatement; blocks: PathBlock[]; ready: boolean } {
  const today = useClock((s) => s.today);
  const lang = useSettings((s) => s.lang);
  const assess = useLive((s) => s.docs['app/assess']);
  const c1 = useLive((s) => s.docs['app/c1']);
  const grammar = useLive((s) => s.collections.grammar) ?? EMPTY;
  const chapters = useChapters();
  const next = useNextPattern();
  const { sentences, docs, ready } = useOwnSentences();
  const { units, history } = stand;
  const level = useMemo(() => levelStatement(readAssess(assess), lang, today), [assess, lang, today]);
  const blocks = useMemo(() => {
    const k1 = k1Measure({ c1: readC1(c1), chapters, grammar, entries: null, today });
    const d = safeDelta(units.filter((u) => u.phrase), history, addDays(today, -28));
    return pathBlocks({
      grammar: { safe: k1.safe, total: k1.total, newSafe: k1.newSafe56, practiced: chapters.chapters.some((c) => c.introduced > 0), next: next ? (patternById(next)?.name[lang] ?? null) : null, topic: next ? (patternById(next)?.topic ?? null) : null, pat: next },
      units,
      phraseDelta: d?.delta ?? null,
      sentences,
      writing: writingStats(docs, addDays(today, -WRITING_DAYS + 1), today),
      writingBefore: writingStats(docs, addDays(today, -2 * WRITING_DAYS + 1), addDays(today, -WRITING_DAYS)),
    });
  }, [c1, chapters, grammar, today, units, history, next, lang, sentences, docs]);
  return { level, blocks, ready };
}
