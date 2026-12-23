import { useMemo, useState } from 'react';
import { useNav } from '../../../app/nav';
import { nextSafe } from '../../../domain/progress/stand/words';
import { useT } from '../../../i18n';
import { Card } from '../../../ui/Card';
import { Icon } from '../../../ui/Icon';
import { useWordStand } from './useWordStand';
import { WordListSheet } from './WordListSheet';

// Paket O6, Reiter Wörter: die fast sicheren Wörter, die als Nächstes dran sind (nach Termin). Der Knopf öffnet die vollständige Liste.

const SHOWN = 6;

export function AlmostCard() {
  const { t, num } = useT();
  const go = useNav((s) => s.go);
  const stand = useWordStand();
  const [open, setOpen] = useState(false);
  const next = useMemo(() => nextSafe(stand.units).slice(0, SHOWN), [stand.units]);
  if (!next.length) return null;
  return (
    <>
      <Card className="flex flex-col gap-3" aria-labelledby="almost-title" data-testid="almost-card">
        <h2 id="almost-title" className="lx-eyebrow m-0">
          {t('moSAlmostTitle')}
        </h2>
        <ul className="m-0 grid list-none gap-x-6 p-0 sm:grid-cols-2">
          {next.map((u) => (
            <li key={u.path} className="border-t border-line">
              <button type="button" className="flex min-h-14 w-full flex-col justify-center py-2 text-left" onClick={() => go({ name: 'vword', path: u.path })} data-testid="almost-word">
                <span className="font-medium" lang="en">
                  {u.head}
                </span>
                <span className="text-sm text-muted">{u.de}</span>
              </button>
            </li>
          ))}
        </ul>
        {stand.counts.almost > next.length && (
          <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 border-t border-line pt-3 text-left font-medium" onClick={() => setOpen(true)} aria-haspopup="dialog" data-testid="almost-all">
            {t('moSAlmostAll', { n: num(stand.counts.almost) })}
            <Icon name="chevronRight" size={18} className="flex-none text-subtle" />
          </button>
        )}
      </Card>
      <WordListSheet open={open} onClose={() => setOpen(false)} stand={stand} start="almost" />
    </>
  );
}
