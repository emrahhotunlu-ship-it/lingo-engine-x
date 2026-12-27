import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import type { VocabLate } from '../aiPort';
import { Button, Icon, useT, type MessageKey } from '../sharedUi';
import { ownMeta, ownResult } from './ownLate';
import { TONE, whyOf } from './tone';

export { defineOwn } from './ownLate';

// Ergebnisse der eigenen Sätze, die Emrah nicht abgewartet hat (Offensive O8): am Ende der Runde und auf der Startseite Wörter, nie über einer
// laufenden Aufgabe. Je Satz: Satz, Urteil, warum, korrigierte und natürlichere Fassung. Gebucht ist schon (ui/ownLate.ts).

/** Nach einem Fehler erst auf Tipp (selbst überlegen, dann vergleichen), wie auf der Karte; sonst gleich offen. */
function Better({ open, label, children }: { open: boolean; label: string; children: ReactNode }) {
  if (open) return <div data-testid="vm-late-better">{children}</div>;
  return (
    <details data-testid="vm-late-better">
      <summary className="lx-t-support cursor-pointer text-muted">{label}</summary>
      {children}
    </details>
  );
}

/** `seen`: beim Verlassen gelten fertige als gesehen (Ende der Runde); sonst mit „Gesehen“ je Satz. */
export function LateOwn({ late, seen = false }: { late: VocabLate; seen?: boolean }) {
  const { t, lang } = useT();
  const all = useSyncExternalStore(late.subscribe, late.items);
  const items = all.filter((x) => !x.gone && ownMeta(x));
  useEffect(() => {
    if (!seen) return;
    return () => {
      for (const x of late.items()) if (ownMeta(x) && x.state === 'done') late.dismiss(x.id);
    };
  }, [late, seen]);
  if (!items.length) return null;
  return (
    <section className="lx-card flex flex-col gap-4 p-5" aria-label={t('axLateTitle')} data-testid="vm-late">
      <h2 className="lx-t-label m-0 text-muted">{t('axLateTitle')}</h2>
      <ul className="m-0 flex list-none flex-col gap-5 p-0">
        {items.map((it) => {
          const m = ownMeta(it)!;
          const o = ownResult(it);
          return (
            <li key={it.id} className="flex flex-col gap-1.5" data-testid="vm-late-item" data-state={it.state} data-v={o?.v}>
              <p className="lx-t-body m-0" lang="en">
                {m.sentence}
              </p>
              {it.state === 'open' ? (
                <p className="lx-t-support m-0 text-muted" role="status">
                  {t('vmUseChecking')}
                </p>
              ) : null}
              {it.state === 'failed' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="lx-t-support text-muted">{t((it.error ?? 'aiFailed') as MessageKey)}</span>
                  <Button variant="quiet" onClick={() => late.retry(it.id)} data-testid="vm-late-retry">
                    {t('aiRetry')}
                  </Button>
                </div>
              ) : null}
              {o ? (
                <>
                  <p className="lx-t-support m-0 flex items-center gap-2">
                    <span className={`lx-zk flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${TONE[o.v].dot} ${TONE[o.v].text}`} data-z={TONE[o.v].z} aria-hidden="true">
                      <Icon name={TONE[o.v].icon} size={14} />
                    </span>
                    <span>
                      <strong lang="en">{m.word}</strong>
                      {m.de ? (
                        <span className="text-muted" lang="de">
                          {' '}
                          · {m.de}
                        </span>
                      ) : null}{' '}
                      <span className={`lx-t-meta ${TONE[o.v].text}`}>· {t(`vmUseV_${o.v}` as MessageKey)}</span>
                    </span>
                  </p>
                  <p className="lx-t-support m-0" lang={lang}>
                    {whyOf(t, o, m.word)}
                  </p>
                  {o.extra ? (
                    <p className="lx-t-support m-0">
                      <span className="text-subtle">{t('vmUseExtra')}: </span>
                      <span lang="en">
                        {o.extra.from} → <strong>{o.extra.to}</strong>
                      </span>
                      . {o.extra.why}
                    </p>
                  ) : null}
                  {o.fixed || o.better ? (
                    <Better open={o.v === 'ok'} label={t('vmUseShowBetter')}>
                      {o.fixed ? (
                        <p className="lx-t-body m-0">
                          <span className="lx-t-meta text-muted">{t(o.fixedUnsure ? 'vmUseFixedUnsure' : 'vmUseFixed')}: </span>
                          <span lang="en">{o.fixed}</span>
                        </p>
                      ) : null}
                      {o.better ? (
                        <p className="lx-t-body m-0">
                          <span className="lx-t-meta text-muted">{t('vmUseBetter')}: </span>
                          <span lang="en">{o.better}</span>
                        </p>
                      ) : null}
                    </Better>
                  ) : null}
                </>
              ) : null}
              {!seen && it.state !== 'open' ? (
                <Button variant="quiet" className="self-start" onClick={() => late.dismiss(it.id)} aria-label={`${t('axLateSeen')}: ${m.word}`} data-testid="vm-late-seen">
                  {t('axLateSeen')}
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
