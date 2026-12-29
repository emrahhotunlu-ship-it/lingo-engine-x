import { useEffect, useMemo, useState } from 'react';
import { ALLTAG_INDEX, loadAlltagHeads, logWarn } from '../shared';
import { useLive, useT, VButton } from '../sharedUi';
import { lexOf } from '../data/lex';
import { type AlltagIndex, levelStats, type Tag, tagOf } from '../domain/alltag';
import { CHECK_SIZE } from '../domain/types';

// „Alltagswörter bis B2“ im Reiter Wörter (Emrah 28.12.2026: „so dass ich bis B2 fest werde“): je Niveau ein schmaler Balken, satt = sicher, hell = fast sicher.
// Ein eigenes Wort, das weiter hinten in der Liste steht, zählt schon jetzt (alltag-koepfe.json, nur Anzeige). Bis die geladen ist, fehlen die Zahlen.
// Die Gesamtzahl kommt aus dem kleinen Verzeichnis der Portionen, der Stand aus den Karten (Stufe 5–7 und 4, wie überall).

const INDEX = ALLTAG_INDEX as AlltagIndex;
type Doc = Record<string, unknown>;
type TagFor = (doc: Doc, head: unknown) => Tag | null;
/** Einmal je App-Lauf geladen. */
let heads: Promise<TagFor> | null = null;
const loadHeads = (): Promise<TagFor> =>
  (heads ??= Promise.all([import('../data/alltag'), loadAlltagHeads()])
    .then(([m, raw]) => m.headTags(raw))
    .catch((err: unknown) => {
      // Ohne die Liste zählen nur die gekennzeichneten Karten; beim nächsten Öffnen neu.
      logWarn('vocab:alltag-heads', err);
      heads = null;
      return tagOf;
    }));
const NONE = new Map<string, Record<string, unknown>>();

/** `onCheck` startet den freiwilligen Alltags-Check (zählt als Extra). */
export function AlltagCard({ onCheck }: { onCheck: () => void }) {
  const { t } = useT();
  const vocab = useLive((s) => s.collections.vocab) ?? NONE;
  const chunk = useLive((s) => s.collections.chunk) ?? NONE;
  const [tagFor, setTagFor] = useState<TagFor | null>(null);
  useEffect(() => {
    let on = true;
    void loadHeads().then((f) => on && setTagFor(() => f));
    return () => {
      on = false;
    };
  }, []);
  const stats = useMemo(() => {
    const one = (doc: Doc, head: unknown) => {
      const alltag = (tagFor ?? tagOf)(doc, head);
      const lex = alltag ? lexOf(doc) : null;
      return lex && !lex.of ? [{ doc: { ...doc, alltag }, lex }] : [];
    };
    return levelStats(INDEX, [...[...vocab.values()].flatMap((d) => one(d, d.word)), ...[...chunk.values()].flatMap((d) => one(d, d.en))]);
  }, [vocab, chunk, tagFor]);
  if (!stats.length) return null;
  return (
    <section className="lx-vw-al" aria-labelledby="vw-al-t" data-testid="vw-alltag">
      <h2 className="lx-vw-al-t" id="vw-al-t">
        {t('vmAlT')}
      </h2>
      <p className="lx-vw-al-s">{t('vmAlSub')}</p>
      <ul className="lx-vw-al-l" data-wait={tagFor ? undefined : ''}>
        {stats.map((x) => (
          <li key={x.lvl} data-testid={`vw-alltag-${x.lvl}`} data-safe={x.safe} data-almost={x.almost} data-total={x.total}>
            <span className="lx-vw-al-r lx-tnum" aria-hidden="true">
              <b>{x.lvl}</b>
              <span>{t('vmAlN', { safe: x.safe, almost: x.almost })}</span>
              <span>{t('vmAlOf', { total: x.total })}</span>
            </span>
            {/* Satt = sicher, hell = fast sicher (dieselben Gruppen wie die Filter darunter). */}
            <span className="lx-vw-al-b" role="img" aria-label={t('vmAlAria', { lvl: x.lvl, safe: x.safe, almost: x.almost, total: x.total })}>
              <i style={{ width: `${(100 * x.safe) / x.total}%` }} />
              <i data-almost="" style={{ width: `${(100 * x.almost) / x.total}%` }} />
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
