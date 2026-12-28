import { useMemo } from 'react';
import { ALLTAG_INDEX } from '../shared';
import { useLive, useT, VButton } from '../sharedUi';
import { lexOf } from '../data/lex';
import { type AlltagIndex, levelStats } from '../domain/alltag';
import { CHECK_SIZE } from '../domain/types';

// „Alltagswörter bis B2“ im Reiter Wörter (Emrah 28.12.2026: „so dass ich bis B2 fest werde“): je Niveau ein schmaler Balken „sicher von gesamt“.
// Die Gesamtzahl kommt aus dem kleinen Verzeichnis der Portionen, „sicher“ aus den Karten (Stufe 5–7, wie überall).

const INDEX = ALLTAG_INDEX as AlltagIndex;
const NONE = new Map<string, Record<string, unknown>>();

/** `onCheck` startet den freiwilligen Alltags-Check (zählt als Extra). */
export function AlltagCard({ onCheck }: { onCheck: () => void }) {
  const { t } = useT();
  const vocab = useLive((s) => s.collections.vocab) ?? NONE;
  const chunk = useLive((s) => s.collections.chunk) ?? NONE;
  const stats = useMemo(() => {
    const cards = [...vocab.values(), ...chunk.values()].flatMap((doc) => {
      const lex = doc.alltag ? lexOf(doc) : null;
      return lex && !lex.of ? [{ doc, lex }] : [];
    });
    return levelStats(INDEX, cards);
  }, [vocab, chunk]);
  if (!stats.length) return null;
  return (
    <section className="lx-vw-al" aria-labelledby="vw-al-t" data-testid="vw-alltag">
      <h2 className="lx-vw-al-t" id="vw-al-t">
        {t('vmAlT')}
      </h2>
      <p className="lx-vw-al-s">{t('vmAlSub')}</p>
      <ul className="lx-vw-al-l">
        {stats.map((x) => (
          <li key={x.lvl} data-testid={`vw-alltag-${x.lvl}`} data-safe={x.safe} data-total={x.total}>
            <span aria-hidden="true">{x.lvl}</span>
            <span className="lx-vw-al-b" role="img" aria-label={t('vmAlAria', { lvl: x.lvl, safe: x.safe, total: x.total })}>
              <i style={{ width: `${(100 * x.safe) / x.total}%` }} />
            </span>
            <span className="lx-tnum" aria-hidden="true">
              {t('vmAlN', { safe: x.safe, total: x.total })}
            </span>
          </li>
        ))}
      </ul>
      <div className="lx-vw-al-c">
        <VButton size="sm" onClick={onCheck} data-testid="vw-alltag-check">
          {t('vmAlCheck')}
        </VButton>
        <span>{t('vmAlCheckSub', { n: CHECK_SIZE })}</span>
      </div>
    </section>
  );
}
