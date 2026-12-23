import type { ReactNode } from 'react';
import { useChecks } from '../../ai/checks';
import { useClock } from '../../app/clock';
import { useNav } from '../../app/nav';
import { useLive } from '../../data/live';
import { addDays, dayKey } from '../../domain/date';
import { openSteps } from '../../domain/lesson/round';
import type { Lesson } from '../../domain/lesson/types';
import { sentenceOfDay } from '../../domain/progress/stand/sentences';
import { teacherPath } from '../../domain/teacher/store';
import { useT } from '../../i18n';
import { Eyebrow } from '../../ui/Eyebrow';
import { VRow } from '../../ui/v';
import { OwnSentenceView } from '../progress/stand/OwnSentenceView';
import { useOwnSentences } from '../progress/stand/usePath';
import { useDocsOnce } from '../progress/useOnce';

// Der EINE Zusatz auf Heute (O3b, 23.12.2026): Heute bleibt eine rote Linie mit einem Hauptknopf, deshalb steht höchstens einer davon da, in dieser
// Reihenfolge: ein spät fertig geprüfter eigener Satz · „Nach der Stunde“ am Tag einer Stunde · der Wochenrückblick (`weekly`, vom Aufrufer) · ein
// eigener, geprüfter Satz von früher. Nur Anzeige und Wege, es wird nichts geschrieben.

type Doc = Readonly<Record<string, unknown>>;
export type LessonHint = { kind: 'open' } | { kind: 'ask' } | null;

/**
 * Stundentag: heute oder gestern eingefügt und noch Aufgaben offen → `open` (der Tag danach ist der beste erste Abruf); sonst derselbe Wochentag wie eine Stunde der letzten 21 Tage → `ask`. Einen Stundenplan
 * kennt die App nicht; ohne passende Stunde steht nichts da.
 */
export function lessonHint(docs: Iterable<Doc>, today: string): LessonHint {
  const items = [...docs].flatMap((d) => (Array.isArray(d.items) ? (d.items as Lesson[]) : [])).filter((x) => !!x && typeof x.t === 'number');
  const fresh = new Set([today, addDays(today, -1)]);
  if (items.some((x) => fresh.has(dayKey(x.t)) && openSteps({ ...x, corrections: x.corrections ?? [], words: x.words ?? [] }).length > 0)) return { kind: 'open' };
  if (items.some((x) => dayKey(x.t) === today)) return null;
  const same = new Set([7, 14, 21].map((n) => addDays(today, -n)));
  return items.some((x) => same.has(dayKey(x.t))) ? { kind: 'ask' } : null;
}

/** So lange steht ein spätes Ergebnis vorn; danach bleibt es in Wörter bzw. Anwenden und verdeckt die Stunde nicht. */
const LATE_MS = 36 * 3_600_000;
const LATE: Readonly<Record<string, 'vocab' | 'apply'>> = { own: 'vocab', bridge: 'apply' };

export function DayNote({ weekly }: { weekly: ReactNode }) {
  const { t } = useT();
  const today = useClock((s) => s.today);
  const since = useClock((s) => s.now) - LATE_MS;
  const live = useLive((s) => s.status === 'ready');
  const go = useNav((s) => s.go);
  const late = useChecks((s) => s.items.find((x) => x.state === 'done' && !x.gone && x.kind in LATE && x.t >= since));
  const months = useDocsOnce([...new Set([teacherPath(today), teacherPath(addDays(today, -21))])], live && !late);
  const { sentences, ready } = useOwnSentences();
  if (late) {
    const to = LATE[late.kind] ?? 'apply';
    const text = typeof late.meta.sentence === 'string' ? late.meta.sentence : undefined;
    return (
      <div className="lx-gruppe" data-testid="day-note" data-note="late">
        <VRow icon="check" title={t('dnLate')} sub={text && <span lang="en">{text}</span>} onClick={() => go({ name: to })} data-testid="day-note-late" />
      </div>
    );
  }
  if (months.status === 'loading') return null;
  const lesson = lessonHint(months.value.values(), today);
  if (lesson) {
    return (
      <div className="lx-gruppe" data-testid="day-note" data-note="lesson">
        <VRow icon="chat" title={t(lesson.kind === 'open' ? 'dnLessonOpen' : 'dnLessonAsk')} sub={t('tfEntrySub')} onClick={() => go({ name: 'teacherFeedback' })} data-testid="day-note-lesson" />
      </div>
    );
  }
  if (weekly) return <>{weekly}</>;
  const own = ready ? sentenceOfDay(sentences, today) : null;
  if (!own) return null;
  return (
    <section className="lx-gruppe flex flex-col gap-1.5" style={{ paddingBlock: 14 }} data-testid="day-note" data-note="sentence">
      <Eyebrow>{t('dnOwn')}</Eyebrow>
      <OwnSentenceView s={own} testId="day-note-sentence" />
    </section>
  );
}
