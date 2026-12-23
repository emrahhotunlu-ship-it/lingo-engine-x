import { useMemo } from 'react';
import { useClock } from '../../app/clock';
import { useLive } from '../../data/live';
import { programChapters } from '../../domain/c1/chapters';
import { errorSentenceStats } from '../../domain/metrics/grammar';
import { useT, type MessageKey } from '../../i18n';
import { Card } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { PatternsStandCard } from '../patterns/StandCard';
import { ErrorRadar } from './ErrorsTab';
import { useChapters } from './stand/usePath';

// Segment „Grammatik“ (Gesamtkonzept 3.5, Paket O6): höchstens drei Karten – sichere Muster je Kapitel (die Summe steht oben im Baustein
// „Grammatik“), Fehlersätze (offen · sicher · wiederkehrend) und Fehler-Radar.
// Deutsch-Fallen stehen unter „Messwerte dahinter“.

type Doc = Record<string, unknown>;
const EMPTY = new Map<string, Doc>();

/** Muster sicher je Kapitel des C1-Programms: dieselbe Zahl wie im Baustein „Grammatik“ und auf der Programmkarte (`chapterState`). */
function PathCard() {
  const { t, num, lang } = useT();
  const { chapters } = useChapters();
  const names = programChapters();
  const safe = chapters.reduce((n, c) => n + c.patSafe, 0);
  const total = chapters.reduce((n, c) => n + c.patTotal, 0);
  return (
    <Card aria-labelledby="gp-title" className="flex flex-col gap-3" data-testid="grammar-path" data-safe={safe} data-total={total}>
      <h2 id="gp-title" className="lx-eyebrow m-0">
        {t('moSGramTitle')}
      </h2>
      <ul className="m-0 flex list-none flex-col p-0" aria-label={t('moSGramList')} data-testid="grammar-chapters">
        {chapters.map((c, i) => (
          <li key={c.id} className="flex items-baseline justify-between gap-4 border-t border-line py-2.5 first:border-t-0" data-testid="grammar-chapter" data-safe={c.patSafe} data-total={c.patTotal}>
            <span className="min-w-0 text-sm">{t('moSGramChapter', { n: c.n, name: names[i]?.name[lang] ?? '' })}</span>
            <span className="lx-tnum flex-none text-sm text-muted">{t('moSGramBig', { n: num(c.patSafe), total: num(c.patTotal) })}</span>
          </li>
        ))}
      </ul>
      <p className="m-0 text-sm text-muted">{t('moSGramNote')}</p>
    </Card>
  );
}

function ErrorSentencesCard() {
  const { t, num } = useT();
  const now = useClock((s) => s.now);
  const repair = useLive((s) => s.docs['app/repair']);
  const grammar = useLive((s) => s.collections.grammar) ?? EMPTY;
  const e = useMemo(() => errorSentenceStats(repair as Doc | undefined, grammar, now), [repair, grammar, now]);
  const cells: Array<[MessageKey, number, string]> = [
    ['nbProfilErrOpen', e.open, 'open'],
    ['nbProfilErrFirm', e.firm, 'firm'],
    ['nbProfilErrRecurring', e.recurring, 'recurring'],
  ];
  return (
    <Card aria-labelledby="es-title" className="flex flex-col gap-3" data-testid="error-sentences" data-open={e.open} data-firm={e.firm} data-recurring={e.recurring} data-due={e.due}>
      <h2 id="es-title" className="text-lg font-semibold">
        {t('nbProfilErrTitle')}
      </h2>
      {e.open + e.firm === 0 ? (
        <p className="text-sm text-muted">{t('nbProfilErrEmpty')}</p>
      ) : (
        <>
          <dl className="lx-tnum grid grid-cols-3 gap-3">
            {cells.map(([k, n, id]) => (
              <div key={id} className="flex flex-col-reverse gap-0.5" data-testid={`errsent-${id}`}>
                <dt className="text-xs text-muted">{t(k)}</dt>
                <dd className="text-2xl font-semibold tracking-tight">{num(n)}</dd>
              </div>
            ))}
          </dl>
          {e.due > 0 && <p className="lx-tnum text-xs text-subtle">{`${num(e.due)} ${t('nbProfilErrDue')}`}</p>}
          <p className="text-xs text-subtle">{t('nbProfilErrLead')}</p>
        </>
      )}
    </Card>
  );
}

export function GrammarSegment() {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-4" data-testid="seg-grammar">
      <PathCard />
      <ErrorSentencesCard />
      <ErrorRadar />
      <Disclosure label={t('nbProfilMeasures')} testId="measures-grammar">
        <PatternsStandCard />
      </Disclosure>
    </div>
  );
}
