import { useMemo } from 'react';
import { useClock } from '../../app/clock';
import { useDocWatch } from '../../data/watch';
import { topicName } from '../../domain/progress/weekly';
import { radarView, type RadarRow } from '../../domain/progress/radar';
import { EnglishText } from '../../engine/EnglishText';
import { useHiddenInput } from '../../engine/HiddenInput';
import { useT, type MessageKey } from '../../i18n';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Skeleton } from '../../ui/Skeleton';
import { actionRoute, startAction } from './actionRoute';

// Reiter „Fehler" (Plan §7.1): Fehler-Radar der letzten 30 Tage je Kategorie mit Veränderung zu
// den 30 Tagen davor, Quellen und zwei Beispielen. `app/radar` wird nur abonniert, solange der
// Reiter offen ist (Plan E19). Neubau: Reparatur-Sätze (Zeile) und Deutsch-Fallen (Karte) stehen
// oben in diesem Reiter statt über allen Reitern von „Dein Stand“.

/** Ältere Einträge tragen ohne eigene Antwort den Platzhalter „none“: der ist nie Emrahs Fehler. */
const given = (e: RadarRow['examples'][number]): string | null => (e.g && !/^(none|n\/a|[-–—?])$/i.test(e.g.trim()) ? e.g : null);

/** Ein Wortpaar ohne Satz („for → on“) sagt nichts: gezeigt wird ein Beispiel nur mit Satz oder als ganze Wortgruppe. */
const tells = (e: RadarRow['examples'][number]): boolean => !!e.q || (e.a ?? '').trim().split(/\s+/).length >= 3;

export function radarName(r: Pick<RadarRow, 'c' | 'kind'>, t: (k: MessageKey) => string, lang: 'de' | 'en'): string {
  if (r.kind === 'cat') return t(`moSRad_${r.c}` as MessageKey);
  if (r.kind === 'rule') return t('awAuxName');
  if (r.kind === 'topic') return topicName(r.c, lang);
  return r.c;
}

/** Quellen mit Beschriftung: g/w/r/v/s aus der alten App (s = Sprint), k = Rollenspiel, b = Business. */
/** Quellen, die es noch gibt; Fehler aus entfallenen Bereichen (Schreiben, Lesen, Sprint, Business …) erscheinen als „Frühere Übung“. */
const SOURCES: ReadonlySet<string> = new Set(['g', 'w', 'r', 'v', 's', 'k', 'b']);
const LIVE_SOURCES: ReadonlySet<string> = new Set(['g', 'v', 'k']);

/** Fehler-Radar als eine Karte (Gesamtkonzept 3.5: höchstens drei Karten je Segment). */
export function ErrorRadar() {
  const { t, lang, num } = useT();
  const api = useHiddenInput();
  const now = useClock((s) => s.now);
  const radar = useDocWatch('app/radar');
  const all = useMemo(() => radarView(radar.data?.events, now), [radar.data, now]);
  // Paket O6: Eine große Null ist keine Aussage. Was 30 Tage fehlerfrei blieb, steht als eine Zeile darunter.
  const rows = all.filter((r) => r.n30 > 0);
  const clean = all.filter((r) => r.n30 === 0);

  if (radar.status === 'loading') {
    return (
      <div role="status" aria-label={t('radarLoading')} className="flex flex-col gap-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  return (
    <Card aria-labelledby="radar-title" className="flex flex-col gap-4" data-testid="radar">
      <h2 id="radar-title" className="text-lg font-semibold">
        {t('radarTitle')}
      </h2>
      {all.length === 0 ? (
        <p className="text-sm text-muted">{t('radarEmpty')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {rows.map((r) => (
            <li key={r.c} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0" data-testid="radar-row" data-c={r.c} data-trend={r.trend}>
              <div className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 flex-col gap-1">
                    <h3 className="text-base font-semibold">{radarName(r, t, lang)}</h3>
                    {/* Vergleich nur mit echtem Vorzeitraum (Befund H8): ohne Fehler davor keine „(0)". */}
                    {r.kind === 'rule' && (
                      <p className="text-sm text-muted" data-testid="radar-rule-lead">
                        {t('awAuxLead')}
                      </p>
                    )}
                    <p className="lx-tnum m-0 text-sm text-muted">
                      {t(r.n30 === 1 ? 'moSRadNow_one' : 'moSRadNow_other', { n: num(r.n30) })}
                      {r.nPrev30 > 0 && `, ${t('moSRadPrev', { n: num(r.nPrev30) })}`}
                    </p>
                    {r.sources.some((s) => SOURCES.has(s)) && (
                      <p className="text-xs text-subtle" data-label="">
                        {t('radarSources')}: {[...new Set(r.sources.filter((s) => SOURCES.has(s)).map((s) => (LIVE_SOURCES.has(s) ? s : 'earlier')))].map((s) => t(`src_${s}` as MessageKey)).join(' · ')}
                      </p>
                    )}
                  </div>
                </div>
                {r.examples.some(tells) && (
                  <ul className="flex flex-col gap-2 border-t border-line pt-3" aria-label={t('radarExamples')}>
                    {r.examples.filter(tells).map((e, i) => (
                      <li key={i} className="flex flex-col gap-0.5 text-sm">
                        {e.q && (
                          <span className="text-muted" lang="en">
                            {e.q}
                          </span>
                        )}
                        {given(e) && (
                          <span className="text-danger-text line-through decoration-1" lang="en">
                            {given(e)}
                          </span>
                        )}
                        {e.a && <EnglishText text={e.a} area="lookup" source="radar" as="span" className="text-accent-text" />}
                      </li>
                    ))}
                  </ul>
                )}
                {actionRoute(r.action) && r.action && (
                  <div>
                    <Button icon="arrowRight" onClick={() => startAction(r.action ?? '', api)} data-testid="radar-practice">
                      {t('practice')}
                    </Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {clean.length > 0 && (
        <p className="m-0 border-t border-line pt-4 text-sm text-muted" data-testid="radar-clean">
          {t('moSRadClean', { names: clean.map((r) => radarName(r, t, lang)).join(', ') })}
        </p>
      )}
    </Card>
  );
}
