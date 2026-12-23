import { useEffect, useMemo, useState } from 'react';
import { useAiAvailable } from '../../ai/scope';
import { useClock } from '../../app/clock';
import { useNav } from '../../app/nav';
import { StepBoundary } from '../../app/shell/Boundary';
import { recurring } from '../../domain/lesson/recurring';
import { buildRound, LIMITS, openSteps, type LessonStep } from '../../domain/lesson/round';
import type { Lesson } from '../../domain/lesson/types';
import { sentenceFixes } from '../../domain/lesson/fixes';
import { useLive } from '../../data/live';
import { dueRepairs, readRepairs, repairId } from '../../domain/repair/repair';
import { useHiddenInput } from '../../engine/HiddenInput';
import { useT } from '../../i18n';
import { Button } from '../../ui/Button';
import { SessionEnd } from '../../ui/SessionEnd';
import { Skeleton } from '../../ui/Skeleton';
import { GrammarItem } from '../grammar/GrammarItem';
import { ExerciseTop } from '../learn/ui';
import { flush, learnRecorder } from '../progress/persist';
import { RepairItem } from '../repair/RepairItem';
import { recordRepair, saveRepairs } from '../repair/store';
import { GapItem, OwnItem, type StepResult } from './steps';
import { lessonGrammar, loadLessons, markDone, useLessons } from './store';

// Stunden-Runde (O5): die Aufgaben einer Stunde nacheinander. Freiwillig (Extra), jede Antwort wird sofort gemerkt: wer rausgeht, macht mit den
// offenen Aufgaben weiter. Falsche kommen am Ende der Runde einmal wieder.

export function LessonRoundScreen({ id }: { id: string }) {
  const { t } = useT();
  const back = useNav((s) => s.back);
  const lesson = useLessons((s) => s.all.find((x) => x.id === id) ?? null);
  const status = useLessons((s) => s.status);
  useEffect(() => {
    // Direkt geöffnet (neu geladen): die Stunde erst holen.
    if (!useLessons.getState().all.some((x) => x.id === id)) void loadLessons();
  }, [id]);
  if (lesson) return <Round lesson={lesson} />;
  if (status === 'idle' || status === 'loading') return <Skeleton className="mx-auto mt-6 h-64 w-full max-w-3xl" />;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-start gap-3 py-8" data-testid="ls-missing">
      <p className="text-muted">{t(status === 'error' ? 'stnLoadError' : 'stnMissing')}</p>
      <Button onClick={back}>{t('close')}</Button>
    </div>
  );
}

/** Fehlersatz-Boxen: nur wenn der Satz heute ohnehin fällig ist, und dann in beide Richtungen. Sonst bleibt die Box, wie sie ist (die Runde ist freiwillig). */
function bookRepair(wrong: string, ok: boolean, near: boolean): void {
  const id = repairId(wrong);
  if (dueRepairs(readRepairs(useLive.getState().docs['app/repair'] ?? undefined), Date.now()).some((e) => e.id === id)) void recordRepair(id, ok, near);
}

type Row = StepResult & { id: string };

function Round({ lesson }: { lesson: Lesson }) {
  const { t } = useT();
  const api = useHiddenInput();
  const back = useNav((s) => s.back);
  const ai = useAiAvailable();
  const today = useClock((s) => s.today);
  // Einmal beim Öffnen festlegen; die Liste ändert sich in der Runde nur um die Wiederholung am Ende.
  const [steps, setSteps] = useState<LessonStep[]>(() => buildRound(lesson, { first: recurring(lesson, useLessons.getState().all).map((r) => r.idx), gram: lessonGrammar(lesson, LIMITS.gram), ai }));
  const [first] = useState(steps.length);
  const [pos, setPos] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [startedAt] = useState(() => performance.now());
  const [endedAt, setEndedAt] = useState(0);
  const again = pos >= first;
  const cur = steps[pos];
  const left = useMemo(() => openSteps(lesson).length, [lesson]);

  const leave = () => {
    api.blur();
    void flush();
    back();
  };
  const next = () => {
    setPos((p) => p + 1);
    setEndedAt(performance.now());
  };
  /** Ergebnis merken. Wiederholung am Rundenende: die Lösung stand gerade da, das zählt nicht als gekonnt. */
  const book = (step: LessonStep, r: StepResult) => {
    if (again) return;
    setRows((l) => [...l, { ...r, id: step.id }]);
    if (step.kind === 'gram') return;
    void markDone(lesson, step.id, r.ok);
    if (!r.ok && step.kind !== 'own') setSteps((l) => [...l, step]);
  };
  const badge = again ? t('stnAgain') : null;
  const wrong = rows.filter((r) => !r.ok && r.right);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 py-4 sm:py-8" data-testid="lesson-round" data-state={cur ? 'open' : 'done'} data-kind={cur?.kind ?? ''}>
      <ExerciseTop onClose={leave} closeTestId="ls-close" progress={cur ? { n: pos + 1, total: steps.length } : null} ctx="xtra" title={t('stnRoundTitle')} />
      {cur ? (
        <StepBoundary resetKey={`ls-${pos}`} scope="lessonRound" onSkip={next}>
          {cur.kind === 'fix' ? (
            <RepairItem
              key={pos}
              item={{ id: repairId(cur.c.wrong), wrong: cur.c.wrong, right: cur.c.right, why: cur.c.why, src: lesson.talk ? 'talk' : 'teacher' }}
              {...(cur.c.said === false ? { purpose: t('stnFixPurposeNote') } : {})}
              mode="step"
              area="teacher"
              source="teacher-feedback"
              status={badge ?? t(cur.c.said === false ? 'stnFixNote' : 'stnFixSaid')}
              onResult={({ ok, near, given }) => {
                book(cur, { ok, given, right: cur.c.right, why: cur.c.why });
                if (!again) bookRepair(cur.c.wrong, ok, near);
              }}
              onNext={next}
              onSkip={next}
            />
          ) : cur.kind === 'gap' ? (
            <GapItem key={pos} step={cur} status={badge} onResult={(r) => book(cur, r)} onNext={next} />
          ) : cur.kind === 'gram' ? (
            <GrammarItem
              key={pos}
              task={cur.task}
              ctx="xtra"
              day={today}
              badge={t('stnGram')}
              badgeTone="hint"
              mod
              onDone={(a) => {
                if (!a.void) {
                  void learnRecorder.grammar(a);
                  const ok = a.verdict !== 'wrong' && !a.dontKnow;
                  book(cur, { ok, given: a.given, right: a.task.answer, why: '' });
                }
                next();
                return null;
              }}
            />
          ) : (
            <OwnItem
              key={pos}
              o={cur.o}
              status={null}
              onResult={(r) => {
                book(cur, { ok: r.ok, given: r.given, right: r.right, why: r.why });
                const fixes = sentenceFixes(r.given, r.fixed);
                if (fixes.length) void saveRepairs(fixes.map((f) => ({ ...f, why: fixes.length === 1 ? r.why : null, src: 'write' as const, ctx: lesson.title })));
              }}
              onNext={next}
            />
          )}
        </StepBoundary>
      ) : !rows.length ? (
        <section className="lx-card flex flex-col items-start gap-3 p-[1.125rem]" data-testid="ls-none">
          <p className="lx-t-support text-muted">{t('stnNone')}</p>
          <Button variant="primary" onClick={leave}>
            {t('stnBack')}
          </Button>
        </section>
      ) : (
        <div data-testid="ls-end">
          <SessionEnd
            mode="growth"
            title={t('stnEndTitle')}
            right={rows.filter((r) => r.ok).length}
            total={rows.length}
            ms={Math.max(1, endedAt - startedAt)}
            items={[]}
            mistakes={wrong.slice(0, 5).map((r) => ({ wrong: r.given || '–', right: r.right, rule: r.why, when: '' }))}
            {...(wrong.some((r) => !r.id.startsWith('t:')) ? { mistakesNote: t('stnMistakesNote') } : {})}
            next={{ label: t('stnBack'), run: leave, step: false }}
            facts={left ? [t(left === 1 ? 'stnLeftOne' : 'stnLeft', { n: left })] : [t('stnAllDone')]}
          />
        </div>
      )}
    </div>
  );
}
