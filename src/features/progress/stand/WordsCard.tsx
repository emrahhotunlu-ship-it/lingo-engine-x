import { useState } from 'react';
import { useT } from '../../../i18n';
import { Card } from '../../../ui/Card';
import { CountUp } from '../../../ui/CountUp';
import { Icon } from '../../../ui/Icon';
import { Skeleton } from '../../../ui/Skeleton';
import { MomentLine } from './MomentLine';
import type { WordStand } from './useWordStand';
import { WordCurve } from './WordCurve';
import { WordListSheet } from './WordListSheet';

// Paket O6 „Wortschatz wächst“: EINE Hauptzahl (sicher), die Veränderung zu vor 7 Tagen, „fast sicher“ und die Kurve. Die ganze Karte öffnet die Liste.

export function WordsCard({ stand }: { stand: WordStand }) {
  const { t, num } = useT();
  const [open, setOpen] = useState(false);
  const { counts, week, series, status, moment } = stand;
  const g = week?.gained.length ?? 0;
  const l = week?.lost.length ?? 0;
  const trend = !week ? (status === 'ready' ? t('moSNoTrend') : null) : g > 0 && l > 0 ? t('moSSwap', { g, l }) : g > 0 ? t('moSUp', { n: g }) : l > 0 ? t('moSDown', { n: l }) : t('moSSame');
  return (
    <>
      <Card className="flex flex-col gap-4" aria-labelledby="stand-words-title" data-testid="stand-words" data-safe={counts.safe} data-almost={counts.almost} data-delta={week ? week.delta : ''}>
        <h2 id="stand-words-title" className="lx-eyebrow m-0">
          {t('moSWords')}
        </h2>
        {counts.safe === 0 ? (
          <p className="m-0 text-base" data-testid="stand-zero">
            {t('moSZero', { n: counts.almost + counts.learning })}
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            <p className="m-0 flex flex-wrap items-baseline gap-x-3">
              <span className="lx-tnum text-4xl font-semibold tracking-tight" data-testid="stand-safe">
                <CountUp text={num(counts.safe)} />
              </span>
              <span className="text-lg text-muted">{t(`moSSafe_${counts.safe === 1 ? 'one' : 'other'}`, { n: counts.safe })}</span>
            </p>
            {trend && (
              <p className="lx-tnum m-0 text-sm font-medium" data-testid="stand-trend">
                {trend}
              </p>
            )}
          </div>
        )}
        {status === 'loading' ? <Skeleton className="h-24 w-full" /> : <WordCurve points={series} />}
        {status === 'error' && <p className="m-0 text-sm text-muted">{t('moSHistError')}</p>}
        {l > 0 && (
          <p className="m-0 text-sm text-muted" data-testid="stand-forgot">
            {t('moSForgot', { words: week!.lost.map((u) => u.head).join(', ') })}
          </p>
        )}
        {moment && (
          <div className="flex flex-col gap-0.5 border-t border-line pt-4" data-testid="stand-moment">
            <p className="m-0 text-xs text-muted">{t('moSMomentHead')}</p>
            <MomentLine moment={moment.m} />
          </div>
        )}
        <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 border-t border-line pt-3 text-left" onClick={() => setOpen(true)} aria-haspopup="dialog" data-testid="stand-open-words">
          <span className="flex min-w-0 flex-col">
            <span className="font-medium">{t('moSOpenWords')}</span>
            {counts.almost > 0 && <span className="lx-tnum text-sm text-muted">{t(counts.almost === 1 ? 'moSAlmostLine_one' : 'moSAlmostLine_other', { n: counts.almost })}</span>}
          </span>
          <Icon name="chevronRight" size={18} className="flex-none text-subtle" />
        </button>
      </Card>
      <WordListSheet open={open} onClose={() => setOpen(false)} stand={stand} />
    </>
  );
}
