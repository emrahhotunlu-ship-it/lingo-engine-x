import { useState } from 'react';
import { useClock } from '../../../app/clock';
import { useNav } from '../../../app/nav';
import { flags } from '../../../app/flags';
import { dayKeyNoon } from '../../../domain/date';
import type { PathBlock } from '../../../domain/progress/stand/path';
import { useT } from '../../../i18n';
import { Card } from '../../../ui/Card';
import { Icon } from '../../../ui/Icon';
import { useHiddenInput } from '../../../engine/HiddenInput';
import { startAction } from '../actionRoute';
import { WayToC1 } from '../../c1/WayToC1';
import { OwnSentenceView } from './OwnSentenceView';
import { usePath } from './usePath';
import type { WordStand } from './useWordStand';

// Paket O6 „Weg zu C1“: eine Niveau-Aussage mit Sicherheit und Datum, dazu drei Bausteine (Stand, nächster Schritt, eigener Satz als Beleg). Keine
// Prozentzahl. Das ausführliche Blatt mit allen Kriterien bleibt einen Tipp entfernt.

// „Als Nächstes: X“ öffnet genau X: die Übung nur zu diesem Muster, die Wortseite der Wendung, Anwenden.

function Block({ b }: { b: PathBlock }) {
  const { t } = useT();
  const go = useNav((s) => s.go);
  const api = useHiddenInput();
  const start = () => {
    if (b.id === 'writing') go({ name: 'apply' });
    else if (b.id === 'phrases') go(b.path ? { name: 'vword', path: b.path } : { name: 'vocab' });
    else if (b.topic) startAction(`grammar:${b.topic}`, api, b.pat ?? undefined);
    else go({ name: 'learn' });
  };
  const value = b.id === 'writing' ? (b.n === 0 ? t('moSVal_writingNone') : t('moSVal_writing', { a: b.clean, b: b.n })) : t(`moSVal_${b.id}`, { a: b.safe, b: b.total });
  const next = b.id === 'writing' ? t('moSNext_writing') : b.next ? t(`moSNext_${b.id}`, { name: b.next }) : null;
  return (
    <li className="flex flex-col gap-2 border-t border-line pt-4" data-testid="path-block" data-id={b.id} data-state={b.state}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="m-0 text-base font-semibold">{t(`moSBlock_${b.id}`)}</h3>
        <span className="text-sm text-muted">{t(`moSState_${b.state}`)}</span>
      </div>
      <p className="lx-tnum m-0 text-sm" data-testid="path-value">
        {value}
      </p>
      {b.proof && <OwnSentenceView s={b.proof} testId="path-proof" />}
      {next && (
        <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm font-medium" onClick={start} data-testid="path-next">
          <span className="min-w-0">{next}</span>
          <Icon name="chevronRight" size={18} className="flex-none text-subtle" />
        </button>
      )}
    </li>
  );
}

export function PathCard({ stand }: { stand: WordStand }) {
  const { t, dateShort } = useT();
  const today = useClock((s) => s.today);
  const [open, setOpen] = useState(false);
  const { level: l, blocks } = usePath(stand);
  return (
    <>
      <Card className="flex flex-col gap-4" aria-labelledby="stand-path-title" data-testid="stand-path" data-level={l.level ?? ''} data-stable={l.stable ? '1' : '0'}>
        <h2 id="stand-path-title" className="lx-eyebrow m-0">
          {t('moSPath')}
        </h2>
        <div className="flex flex-col gap-1.5">
          <p className="m-0 text-xl font-semibold tracking-tight" data-testid="stand-level">
            {!l.level ? t('moSLevelNone') : l.stable && l.since ? t('moSLevelStable', { level: l.level, date: dateShort(dayKeyNoon(l.since)) }) : t(l.first ? 'moSLevelOnce' : 'moSLevelOpen', { level: l.level })}
          </p>
          {l.day && l.level && (
            <p className="m-0 text-sm text-muted" data-testid="stand-stamp">
              {t(`moSConf_${l.confidence}`)} · {t('moSStamp', { day: dateShort(dayKeyNoon(l.day)) })}
            </p>
          )}
          {l.pending && <p className="m-0 text-sm text-muted">{t('moSPending', { level: l.pending })}</p>}
          {l.gaps.length > 0 && (
            <div className="mt-2 flex flex-col gap-1 text-sm" data-testid="stand-gaps">
              <p className="m-0 text-muted">{t('moSGaps')}</p>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {l.gaps.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </div>
          )}
          {l.day && l.level && <p className="m-0 mt-2 text-sm text-muted">{l.next === today ? t('moSNextToday') : t('moSNextOn', { day: dateShort(dayKeyNoon(l.next)) })}</p>}
        </div>
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {blocks.map((b) => (
            <Block key={b.id} b={b} />
          ))}
        </ul>
        {flags.way && (
          <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 border-t border-line pt-3 text-left font-medium" onClick={() => setOpen(true)} aria-haspopup="dialog" data-testid="way-head">
            {t('moSCriteria')}
            <Icon name="chevronRight" size={18} className="flex-none text-subtle" />
          </button>
        )}
      </Card>
      {flags.way && <WayToC1 open={open} onClose={() => setOpen(false)} />}
    </>
  );
}
