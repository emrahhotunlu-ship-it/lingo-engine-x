import { useEffect } from 'react';
import { Button, Icon, useT, type IconName } from '../sharedUi';
import { dismissCheck, retryCheck, useChecks } from '../sharedStep';
import { patternById, termExplainer } from '../shared';
import { bridgeVerdict, evaded, hasFix } from '../domain/bridgeResult';
import { BRIDGE_CHECK, metaOf, outOf } from './bridgeCheck';

// Ergebnisse der Sätze, die Emrah abgegeben und nicht abgewartet hat (Offensive O4 Punkt 7): am Ende der Runde und auf der Seite „Anwenden“, nie über
// einer laufenden Aufgabe. Je Satz eine Karte: Satz, Urteil, was falsch war, bessere Fassung, „Merk dir“.

const ICON: Record<'ok' | 'near' | 'wrong', IconName> = { ok: 'check', near: 'minus', wrong: 'close' };
const TONE = { ok: 'bg-ok-soft text-ok-text', near: 'bg-surface-strong text-muted', wrong: 'bg-wrong-soft text-wrong-text' } as const;

/** `ids`: nur diese Abgaben (Rundenende, ohne „Gesehen“; beim Verlassen gelten sie als gesehen). Ohne: alle offenen und ungesehenen. */
export function LateResults({ ids }: { ids?: readonly string[] }) {
  const { t, lang } = useT();
  const all = useChecks((s) => s.items);
  const items = all.filter((x) => x.kind === BRIDGE_CHECK && !x.gone && metaOf(x) && (!ids || ids.includes(x.id)));
  const key = ids?.join('|') ?? null;
  useEffect(() => {
    if (key === null) return;
    return () => {
      for (const id of key.split('|')) if (useChecks.getState().items.find((x) => x.id === id)?.state === 'done') dismissCheck(id);
    };
  }, [key]);
  if (!items.length) return null;
  return (
    <section className="lx-glass flex flex-col gap-4 rounded-[var(--radius-card)] p-5" aria-label={t('axLateTitle')} data-testid="late-results">
      <h2 className="lx-t-label m-0 text-muted">{t('axLateTitle')}</h2>
      <ul className="m-0 flex list-none flex-col gap-5 p-0">
        {items.map((it) => {
          const m = metaOf(it);
          if (!m) return null;
          const o = outOf(it);
          const v = o ? bridgeVerdict(o) : null;
          const ex = termExplainer(lang);
          const pat = patternById(m.target.pat);
          const why = o ? (evaded(o) ? `${t('vmUseWhy_evade', { at: o.word.at, w: m.target.word.word })} ${o.word.why}`.trim() : o.word.v !== 'ok' ? o.word.why : '') || (o.pat.v !== 'ok' ? o.pat.why : '') || o.extra?.why || o.pat.why : '';
          return (
            <li key={it.id} className="flex flex-col gap-1.5" data-testid="late-item" data-state={it.state} data-verdict={v ?? undefined}>
              <p className="lx-t-body m-0" lang="en">
                {m.sentence}
              </p>
              {it.state === 'open' && (
                <p className="lx-t-support m-0 text-muted" role="status">
                  {t('axBChecking')}
                </p>
              )}
              {it.state === 'failed' && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="lx-t-support text-muted">{t(it.error ?? 'aiFailed')}</span>
                  <Button variant="quiet" onClick={() => retryCheck(it.id)} data-testid="late-retry">
                    {t('aiRetry')}
                  </Button>
                </div>
              )}
              {o && v && (
                <>
                  <p className="lx-t-support m-0 flex items-center gap-2 font-semibold">
                    <span className={`flex size-6 flex-none items-center justify-center rounded-full ${TONE[v]}`} aria-hidden="true">
                      <Icon name={ICON[v]} size={14} />
                    </span>
                    {t(v === 'ok' ? 'axLateOk' : v === 'near' ? 'axLateNear' : 'axLateWrong')}
                  </p>
                  {why && (
                    <p className="lx-t-support m-0" lang={lang}>
                      {ex(why)}
                    </p>
                  )}
                  {hasFix(o, m.sentence) && (
                    <p className="lx-t-body m-0" data-testid="late-fixed">
                      <span className="lx-t-meta text-muted">{t('axLateFixed')} </span>
                      <span lang="en" className="font-semibold">
                        {o.fixed.trim()}
                      </span>
                    </p>
                  )}
                  {o.keep && (
                    <p className="lx-t-support m-0 text-muted" lang={lang}>
                      {t('axBKeep')} {ex(o.keep)}
                    </p>
                  )}
                </>
              )}
              {!ids && it.state !== 'open' && (
                <Button variant="quiet" className="self-start" onClick={() => dismissCheck(it.id)} aria-label={`${t('axLateSeen')}: ${pat?.name[lang] ?? m.sentence}`} data-testid="late-seen">
                  {t('axLateSeen')}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
