import { useMemo, useState } from 'react';
import { useClock } from '../../../app/clock';
import { useNav } from '../../../app/nav';
import { unchecked, type WordTier, type WordUnit } from '../../../domain/progress/stand/words';
import { useT } from '../../../i18n';
import { Segmented } from '../../../ui/Segmented';
import { Sheet } from '../../../ui/Sheet';
import type { WordStand } from './useWordStand';

// Paket O6: die Wörter hinter der Zahl, immer vollständig (nie „und 9 weitere“). Oben steht die Regel in einem Satz, dann was neu dazukam und was
// vergessen wurde, dann der Rest nach Alphabet. Antippen öffnet die Wortseite.

type Shown = Exclude<WordTier, 'new'>;

function Group({ title, words, today, onOpen, testId }: { title: string | null; words: readonly WordUnit[]; today: string; onOpen: (path: string) => void; testId: string }) {
  const { t, num } = useT();
  if (!words.length) return null;
  return (
    <section className="flex flex-col gap-1" data-testid={testId} data-n={words.length}>
      {title && (
        <h3 className="lx-tnum m-0 text-sm font-semibold text-muted">
          {title} · {num(words.length)}
        </h3>
      )}
      <ul className="m-0 grid list-none gap-x-6 p-0 sm:grid-cols-2">
        {words.map((u) => (
          <li key={u.path} className="border-t border-line [content-visibility:auto] [contain-intrinsic-size:auto_3.25rem]">
            <button type="button" className="flex min-h-13 w-full flex-col justify-center py-2 text-left" onClick={() => onOpen(u.path)} data-testid="stand-word" data-path={u.path}>
              <span className="font-medium" lang="en">
                {u.head}
              </span>
              <span className="text-sm text-muted">
                {u.de}
                {unchecked(u, today) && ` · ${t('moSUnchecked')}`}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function WordListSheet({ open, onClose, stand, start = 'safe' }: { open: boolean; onClose: () => void; stand: WordStand; start?: Shown }) {
  const { t } = useT();
  const today = useClock((s) => s.today);
  const go = useNav((s) => s.go);
  const [tier, setTier] = useState<Shown>(start);
  const { units, counts, week } = stand;
  const view = useMemo(() => {
    const all = units.filter((u) => u.tier === tier).sort((a, b) => a.head.replace(/^to /, '').localeCompare(b.head.replace(/^to /, ''), 'en'));
    const fresh = tier === 'safe' ? (week?.gained ?? []) : [];
    const set = new Set(fresh.map((u) => u.path));
    return { fresh: all.filter((u) => set.has(u.path)), rest: all.filter((u) => !set.has(u.path)), old: all.filter((u) => unchecked(u, today)).length };
  }, [units, tier, week, today]);
  const lost = tier === 'safe' ? (week?.lost ?? []) : [];
  const openWord = (path: string) => {
    onClose();
    go({ name: 'vword', path });
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('moSListTitle')} closeLabel={t('moSClose')} wide>
      <div className="flex flex-col gap-5 pb-6" data-testid="stand-words-sheet">
        <Segmented<Shown>
          label={t('moSListPick')}
          value={tier}
          onChange={setTier}
          testId="stand-tier"
          options={[
            { value: 'safe', label: t('moSTierSafe'), testId: 'stand-tier-safe' },
            { value: 'almost', label: t('moSTierAlmost'), testId: 'stand-tier-almost' },
            { value: 'learning', label: t('moSTierLearning'), testId: 'stand-tier-learning' },
          ]}
        />
        <div className="flex flex-col gap-1 text-sm text-muted">
          <p className="lx-tnum m-0 text-base font-semibold text-fg" data-testid="stand-list-count">
            {t(`moSListCount_${counts[tier] === 1 ? 'one' : 'other'}`, { n: counts[tier] })}
          </p>
          <p className="m-0">{t(tier === 'safe' ? 'moSExplainSafe' : tier === 'almost' ? 'moSExplainAlmost' : 'moSExplainLearning')}</p>
          {view.old > 0 && <p className="m-0">{t(`moSUncheckedLine_${view.old === 1 ? 'one' : 'other'}`, { n: view.old })}</p>}
        </div>
        <Group title={t('moSNew7')} words={view.fresh} today={today} onOpen={openWord} testId="stand-list-new" />
        <Group title={t('moSLost7')} words={lost} today={today} onOpen={openWord} testId="stand-list-lost" />
        <Group title={view.fresh.length || lost.length ? t('moSRest') : null} words={view.rest} today={today} onOpen={openWord} testId="stand-list-rest" />
        {!view.fresh.length && !view.rest.length && !lost.length && <p className="m-0 text-sm text-muted">{t('moSListEmpty')}</p>}
      </div>
    </Sheet>
  );
}
