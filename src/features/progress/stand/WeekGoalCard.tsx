import { useMemo, useState } from 'react';
import { useClock } from '../../../app/clock';
import { useNav } from '../../../app/nav';
import { useLive } from '../../../data/live';
import { learnWeek, weekTarget, weekTargetPatch, WEEK_TARGETS } from '../../../domain/progress/stand/learnWeek';
import { useT } from '../../../i18n';
import { logWarn } from '../../../platform/diagnostics';
import { Card } from '../../../ui/Card';
import { Disclosure } from '../../../ui/Disclosure';
import { Icon } from '../../../ui/Icon';
import { Segmented } from '../../../ui/Segmented';
import { recordProfileFields } from '../persist';
import { LearnDots } from './LearnDots';

// Paket O6: Wochenziel in Lerntagen (`app/profile.wz`, Standard 5) mit Weg zum Wochenrückblick. Ein verpasster Tag wird nie benannt.

export function WeekGoalCard() {
  const { t } = useT();
  const today = useClock((s) => s.today);
  const profile = useLive((s) => s.docs['app/profile']);
  const go = useNav((s) => s.go);
  const [failed, setFailed] = useState(false);
  const w = useMemo(() => learnWeek(profile, today, today), [profile, today]);
  // „Noch n Tage“ stünde doppelt neben „n von m“: eine Zeile gibt es nur, wenn sie etwas Neues sagt, sonst die Regel, was als Lerntag zählt.
  const line = w.goal === 0 ? t('moSWeekPause') : w.reached ? t('moSWeekReached') : w.possible ? t('moSWeekRule') : t('moSWeekNext');
  const save = async (n: number): Promise<void> => {
    try {
      const ok = await recordProfileFields('progress:week-goal', (cur) => weekTargetPatch(cur, n));
      setFailed(!ok);
    } catch (err) {
      logWarn('progress:week-goal', err);
      setFailed(true);
    }
  };
  return (
    <Card className="flex flex-col gap-4" aria-labelledby="stand-week-title" data-testid="stand-week" data-done={w.done} data-goal={w.goal}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="stand-week-title" className="lx-eyebrow m-0">
          {t('moSWeek')}
        </h2>
        {w.goal > 0 && (
          <p className="lx-tnum m-0 text-base font-semibold" data-testid="stand-week-count">
            {t(w.done > w.goal ? 'moSWeekMore' : 'moSWeekCount', { n: w.done, goal: w.goal })}
          </p>
        )}
      </div>
      <LearnDots days={w.days} />
      <p className="m-0 text-sm text-muted" data-testid="stand-week-line">
        {line}
      </p>
      <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 border-t border-line pt-3 text-left font-medium" onClick={() => go({ name: 'weekly' })} data-testid="wk-entry">
        {t('moSReview')}
        <Icon name="chevronRight" size={18} className="flex-none text-subtle" />
      </button>
      <Disclosure label={t('moSWeekSet')} testId="stand-week-set">
        <div className="flex flex-col gap-2">
          <Segmented label={t('moSWeekSetLabel')} value={String(weekTarget(profile))} columns={5} testId="stand-week-target" options={WEEK_TARGETS.map((n) => ({ value: String(n), label: String(n), testId: `stand-week-${n}` }))} onChange={(v) => void save(Number(v))} />
          {failed && (
            <p role="status" className="m-0 text-sm text-danger-text">
              {t('moSWeekSetFail')}
            </p>
          )}
        </div>
      </Disclosure>
    </Card>
  );
}
