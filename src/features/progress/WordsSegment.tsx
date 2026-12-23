import { useMemo } from 'react';
import { useClock } from '../../app/clock';
import { invalidIdsOf, useLive } from '../../data/live';
import { FEST_GOAL, festNoteActive, buildTrainCards, checkMean, expectedKnown, festCount, festForecast, festGrowth28, onTheWay, retention28, vtestView } from '../../domain/metrics';
import { useT } from '../../i18n';
import { Card } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Icon } from '../../ui/Icon';
import { activationRates, ratePct, readyCount } from '../../domain/activation/ready';
import { useActs } from '../vocab/actStore';
import { buildChunkCards } from '../../domain/srs/chunkCards';
import { WK_MIN_N, WK_TARGETS, wordKernStats, type Rate } from '../../domain/metrics/wordKern';
import type { MessageKey } from '../../i18n';
import { learningCount, vocabModuleOn } from '../../modules/vocab/api';
import { countTiers, wordUnits } from '../../domain/progress/stand/words';
import { Slot } from '../../app/slots';
import { PathTab } from './PathTab';
import { AlmostCard } from './stand/AlmostCard';
import { StatsTab } from './StatsTab';

// Segment „Wörter“ (Gesamtkonzept 3.5): höchstens drei Karten – Fest (Zuwachs und Prognose), Wortschatzziel,
// „Wie gut sitzt es?“ (Erwartet gekonnt, Behalten nach Pause). Alles andere steht unter „Messwerte dahinter“.
// Die große Fest-Zahl steht im Kopf der Seite, hier nicht noch einmal. Alle Zahlen sinken bei Pausen.

type Doc = Record<string, unknown>;
const EMPTY = new Map<string, Doc>();

/**
 * Sichere Wörter und Wörter im Lernen, dieselben Zahlen wie `useVocabMetrics`, aber ohne die Karten zu bauen: Mit der Wörter-App zählt der Lernstand
 * allein. Heute rechnete sonst vor dem Start-Knopf alle Karten (rund 0,4 s auf langsamen Geräten; O3b).
 */
export function useSafeWords(): { fest: number; onWay: number } {
  const vocab = useLive((s) => s.collections.vocab) ?? EMPTY;
  const chunk = useLive((s) => s.collections.chunk) ?? EMPTY;
  const moduleOn = useLive((s) => vocabModuleOn(s.docs['app/profile']));
  const invalid = useLive((s) => s.invalid);
  // Ohne Wörter-App hängt „fest“ an der Uhr; mit ihr nicht (kein Neurechnen je Minute).
  const now = useClock((s) => (moduleOn ? 0 : s.now));
  return useMemo(() => {
    if (moduleOn)
      return {
        fest: countTiers(wordUnits(vocab, chunk)).safe,
        onWay: learningCount([
          ['vocab', vocab],
          ['chunk', chunk],
        ]),
      };
    const cards = buildTrainCards(vocab, now, invalidIdsOf(invalid, 'vocab'));
    return { fest: festCount(cards, now), onWay: onTheWay(cards, now) };
  }, [moduleOn, vocab, chunk, invalid, now]);
}

/** Cards und Fest-Zahl: eine Quelle für Kopf und Segment. */
export function useVocabMetrics() {
  const now = useClock((s) => s.now);
  const vocab = useLive((s) => s.collections.vocab) ?? EMPTY;
  const invalid = useLive((s) => s.invalid);
  const cards = useMemo(() => buildTrainCards(vocab, now, invalidIdsOf(invalid, 'vocab')), [vocab, now, invalid]);
  // Paket O6: mit der Wörter-App zählt „sicher“ (Wörter und Wendungen, dieselbe Regel wie „Mein Stand“); ohne sie bleibt die alte Fest-Zahl.
  // „Im Lernen“ zählt dieselben Wörter wie der Reiter Wörter (ux-reviewer 05.11.2026 Nr. 14: Heute 124, Wörter 127).
  const { fest, onWay } = useSafeWords();
  return { cards, fest, onWay, now };
}

/**
 * Kopfzeile „Wörter fest“ ohne nackte Null (UX-Audit U1, Kap. 2.3 Urteil statt Punktestand): Solange noch kein Wort fest ist, steht ein ruhiges
 * Urteil („Auf dem Weg · 118 Wörter im Lernen“) statt „0 Wörter fest“. Die Fest-Zahl bleibt am Element (`data-fest`), nichts wird geschönt.
 */
export function FestZero({ onWay, testId }: { onWay: number; testId: string }) {
  const { tn, t } = useT();
  return (
    <div className="flex min-w-0 flex-col gap-0.5" data-testid={testId} data-fest="0">
      <span className="text-2xl font-semibold tracking-tight">{t('nbProfilFestZeroTitle')}</span>
      <span className="text-sm text-muted" data-testid="fest-zero-sub">
        {onWay > 0 ? tn('nbProfilFestZeroSub', onWay) : t('nbProfilFestZeroNone')}
      </span>
    </div>
  );
}

function FestCard({ fest }: { fest: number }) {
  const { t, num } = useT();
  const today = useClock((s) => s.today);
  const profile = useLive((s) => s.docs['app/profile']);
  const growth = useMemo(() => festGrowth28(fest, (profile as Doc | undefined)?.history, today), [fest, profile, today]);
  const forecast = useMemo(() => festForecast(fest, growth, FEST_GOAL), [fest, growth]);
  const head = growth
    ? growth.delta > 0
      ? t('nbProfilFestGrow', { n: num(growth.delta) })
      : growth.delta < 0
        ? t('nbProfilFestShrink', { n: num(growth.delta) })
        : t('nbProfilFestSame')
    : fest === 0
      ? t('nbProfilFestEmpty')
      : t('nbProfilFestNoTrend');
  return (
    <Card aria-labelledby="fest-title" className="flex flex-col gap-2" data-testid="fest-card" data-delta={growth?.delta ?? ''}>
      <p id="fest-title" className="lx-eyebrow">
        {t('nbProfilFestTitle')}
      </p>
      <p className={growth ? 'lx-tnum text-2xl font-semibold tracking-tight' : 'text-sm text-muted'} data-testid="fest-growth">
        {head}
      </p>
      {forecast && (
        <p className="text-sm text-muted" data-testid="fest-forecast">
          {t('nbProfilFestForecast', { goal: num(FEST_GOAL), lo: forecast.weeksLo, hi: forecast.weeksHi })}
        </p>
      )}
      {growth && growth.delta < 0 && <p className="text-sm text-muted">{t('nbProfilFestPause')}</p>}
      {/* UX-Prüfung WL2 S4: entweder die Erklärung oder (in der Übergangszeit) der kurze Hinweis zur strengeren Zählung, nie beides. */}
      {festNoteActive(today) ? (
        <p className="text-xs text-subtle" data-testid="fest-rule-note">
          {t('stxFestRuleNote')}
        </p>
      ) : (
        <p className="text-xs text-subtle">{t('nbProfilFestExplain')}</p>
      )}
    </Card>
  );
}

function QualityCard({ cards, now, kern }: { cards: ReturnType<typeof useVocabMetrics>['cards']; now: number; kern: WkStats }) {
  const { t, num } = useT();
  const expected = useMemo(() => expectedKnown(cards, now), [cards, now]);
  const learned = useMemo(() => cards.filter((c) => !c.hidden && !c.isNew).length, [cards]);
  const ret = useMemo(() => retention28(cards, now), [cards, now]);
  const bandKey = ret.band === 'low' ? 'nbProfilRetentionLow' : ret.band === 'high' ? 'nbProfilRetentionHigh' : 'nbProfilRetentionIn';
  return (
    <Card aria-labelledby="qual-title" className="flex flex-col gap-4" data-testid="quality-card">
      <p id="qual-title" className="lx-eyebrow">
        {t('nbProfilQualTitle')}
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-muted">{t('nbProfilExpected')}</span>
          <span className="lx-tnum text-2xl font-semibold tracking-tight" data-testid="expected-known">
            {num(expected)}
          </span>
          <span className="text-xs text-subtle">{t('nbProfilExpectedSub', { n: num(learned) })}</span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-muted">{t('nbProfilRetention')}</span>
          <span className="lx-tnum text-2xl font-semibold tracking-tight" data-testid="retention-28" data-n={ret.n}>
            {ret.enough && ret.rate !== null ? `${num(Math.round(ret.rate * 100))} %` : '–'}
          </span>
          <span className="text-xs text-subtle" data-testid="retention-note">
            {ret.enough ? t(bandKey) : t('nbProfilRetentionNone', { n: num(ret.n) })}
          </span>
          <span className="text-xs text-subtle">{t('nbProfilRetentionSub')}</span>
          {ret.recognition.rate !== null && (
            <span className="lx-tnum text-xs text-subtle" data-testid="retention-recognition">
              {t('stxRetentionRecognition', { pct: num(Math.round(ret.recognition.rate * 100)), n: num(ret.recognition.n) })}
            </span>
          )}
          <LongGapLine st={kern} />
        </div>
      </div>
    </Card>
  );
}

/**
 * „Einsatzbereit“ (Wörter aktivieren, Stufe 2): die vierte Zahl, eingeklappt unter den Messwerten. Aus `act/…` berechnet, nie gespeichert. Dazu der Begleitwert:
 * Trefferquote mit gezeigtem Wort gegen ohne (A4) – nur mit genug geprüften Aktivierungen.
 */
function ReadyMeasure({ cards }: { cards: ReturnType<typeof useVocabMetrics>['cards'] }) {
  const { t, num } = useT();
  const today = useClock((s) => s.today);
  const entries = useActs((s) => s.entries);
  const n = useMemo(() => readyCount(cards, entries, today), [cards, entries, today]);
  const rates = useMemo(() => activationRates(entries), [entries]);
  const a = ratePct(rates.shown);
  const b = ratePct(rates.hidden);
  return (
    <div className="flex flex-col gap-1" data-testid="ready-measure" data-n={n}>
      <h3 className="text-sm font-semibold">{t('readyLabel')}</h3>
      <p className="lx-tnum text-2xl font-semibold tracking-tight" data-testid="ready-count">
        {t('readyCount', { n: num(n) })}
      </p>
      <p className="lx-tnum text-xs text-subtle" data-testid="ready-rate">
        {a === null && b === null ? t('readyRateNone') : t('readyRate', { a: a === null ? '–' : `${num(a)} %`, b: b === null ? '–' : `${num(b)} %` })}
      </p>
      <p className="text-xs text-subtle">{t('readyHelp')}</p>
    </div>
  );
}

/** Wochen-Check (erst ab 3 Checks) und Wortschatztest (nur mit belastbarer Messung), eingeklappt unter den Messwerten. */
function TestsMeasures() {
  const { t, num, date } = useT();
  const now = useClock((s) => s.now);
  const profile = useLive((s) => s.docs['app/profile']);
  const checks = useMemo(() => checkMean(profile), [profile]);
  const vt = useMemo(() => vtestView(profile as Doc | undefined, now), [profile, now]);
  return (
    <div className="flex flex-col gap-4" data-testid="tests-measures">
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold">{t('nbProfilCheckTitle')}</h3>
        {checks.enough && checks.vocab !== null && checks.gram !== null ? (
          <>
            <p className="lx-tnum text-sm text-muted" data-testid="check-mean">
              {t('nbProfilCheckMean', { k: checks.k, v: num(checks.vocab), g: num(checks.gram) })}
            </p>
            <p className="text-xs text-subtle">{t('nbProfilCheckNote')}</p>
          </>
        ) : (
          <p className="text-sm text-muted" data-testid="check-mean">
            {t('nbProfilCheckNeed', { n: checks.n })}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold">{t('nbProfilVtestTitle')}</h3>
        <p className="lx-tnum text-sm text-muted" data-testid="vtest-measure">
          {vt.state === 'none'
            ? t('nbProfilVtestNone')
            : vt.state === 'old'
              ? t('nbProfilVtestOld')
              : vt.lo !== null && vt.hi !== null
                ? t('nbProfilVtestRange', { lo: num(vt.lo), hi: num(vt.hi), date: date(vt.t) })
                : t('nbProfilVtestPoint', { n: num(vt.passive), date: date(vt.t) })}
        </p>
      </div>
    </div>
  );
}

type WkRow = { id: string; label: MessageKey; value: string | null; target: MessageKey; ok: boolean | null };
type WkStats = ReturnType<typeof wordKernStats>;

/** Wort-Lernen 2: Kennzahlen aus Vokabeln und Wendungen, einmal je Segment berechnet (Liste und „Wie gut sitzt es?“). */
function useWordKern(cards: ReturnType<typeof useVocabMetrics>['cards'], now: number): WkStats {
  const today = useClock((s) => s.today);
  const chunkDocs = useLive((s) => s.collections.chunk) ?? EMPTY;
  const invalid = useLive((s) => s.invalid);
  const chunks = useMemo(() => buildChunkCards(chunkDocs, now, invalidIdsOf(invalid, 'chunk')), [chunkDocs, now, invalid]);
  return useMemo(() => wordKernStats([...cards, ...chunks], today), [cards, chunks, today]);
}

const enoughRate = (r: Rate): boolean => r.share !== null && r.n >= WK_MIN_N;

/** Zielerreichung mit Zeichen und Farbe (UX-Prüfung WL2 S5), nie nur als Text. */
function GoalMark({ ok }: { ok: boolean }) {
  const { t } = useT();
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${ok ? 'text-ok-text' : 'text-near-text'}`} data-testid="wk-goal">
      <Icon name={ok ? 'check' : 'alert'} size={14} />
      {t(ok ? 'pxWkOnTarget' : 'pxWkOffTarget')}
    </span>
  );
}

/** Behalten nach 3 Wochen Pause: steht bei „Frei abgerufen nach Pause“ (eine Stelle für beide Pausen-Werte, UX-Prüfung WL2 S5). */
function LongGapLine({ st }: { st: WkStats }) {
  const { t, num } = useT();
  const r = st.longGap;
  const ok = enoughRate(r) && r.share !== null ? r.share >= WK_TARGETS.longGap : null;
  return (
    <span className="flex flex-col gap-0.5 border-t border-line pt-2 text-xs text-subtle" data-testid="wk-long-gap" data-ok={ok === null ? '' : ok ? '1' : '0'}>
      <span className="lx-tnum text-muted">
        {t('pxWkLongGapLine', { value: enoughRate(r) && r.share !== null ? t('pxWkPct', { pct: num(Math.round(r.share * 100)), n: num(r.n) }) : t('pxWkNoData') })}
      </span>
      <span>{t('pxWkTargetLongGap')}</span>
      {ok !== null && <GoalMark ok={ok} />}
    </span>
  );
}

/**
 * Wort-Lernen 2 (Paket „Kern“): Kennzahlen in Worten – gemessen am freien Abruf, nicht am Erkennen (`metrics/wordKern.ts`).
 * Vokabeln und Wendungen. Unter 5 Messpunkten steht „noch zu wenige Messwerte“ statt einer Zahl. „Nach 3 Wochen Pause“ steht
 * bei der Behaltensquote oben (keine zwei Pausen-Werte untereinander).
 */
function WordKernMeasure({ st }: { st: WkStats }) {
  const { t, num } = useT();
  const pctOf = (r: Rate): string | null => (r.share === null || r.n < WK_MIN_N ? null : t('pxWkPct', { pct: num(Math.round(r.share * 100)), n: num(r.n) }));
  const atLeast = (r: Rate, goal: number): boolean | null => (r.share === null || r.n < WK_MIN_N ? null : r.share >= goal);
  const rows: WkRow[] = [
    { id: 'next-day', label: 'pxWkNextDayLabel', value: pctOf(st.nextDay), target: 'pxWkTargetNextDay', ok: atLeast(st.nextDay, WK_TARGETS.nextDay) },
    { id: 'chunk-first', label: 'pxWkChunkFirstLabel', value: pctOf(st.chunkFirst), target: 'pxWkTargetChunkFirst', ok: atLeast(st.chunkFirst, WK_TARGETS.chunkFirst) },
    {
      id: 'median-safe',
      label: 'pxWkMedianSafeLabel',
      value: st.medianSafe.days === null || st.medianSafe.n < WK_MIN_N ? null : t(Math.round(st.medianSafe.days) === 1 ? 'pxWkDays_one' : 'pxWkDays_other', { n: num(Math.round(st.medianSafe.days)), k: num(st.medianSafe.n) }),
      target: 'pxWkTargetMedianSafe',
      ok: st.medianSafe.days === null || st.medianSafe.n < WK_MIN_N ? null : st.medianSafe.days <= WK_TARGETS.medianSafeDays,
    },
    {
      id: 'problem',
      label: 'pxWkProblemLabel',
      value: st.problem.share === null || st.problem.of < WK_MIN_N ? null : t('pxWkProblemValue', { pct: num(Math.round(st.problem.share * 100)), n: num(st.problem.n), of: num(st.problem.of) }),
      target: 'pxWkTargetProblem',
      ok: st.problem.share === null || st.problem.of < WK_MIN_N ? null : st.problem.share < WK_TARGETS.problemShare,
    },
    {
      id: 'ratio',
      label: 'pxWkRatioLabel',
      value: st.ratio.free + st.ratio.recog < WK_MIN_N ? null : t('pxWkRatioValue', { free: num(st.ratio.free), recog: num(st.ratio.recog) }),
      target: 'pxWkTargetRatio',
      ok: st.ratio.free + st.ratio.recog < WK_MIN_N ? null : st.ratio.free >= WK_TARGETS.freeToRecog * st.ratio.recog,
    },
  ];
  return (
    <div className="flex flex-col gap-2" data-testid="word-kern-measure">
      <h3 className="text-sm font-semibold">{t('pxWkTitle')}</h3>
      <p className="text-xs text-subtle">{t('pxWkLead')}</p>
      <ul className="flex flex-col divide-y divide-line">
        {rows.map((r) => (
          <li key={r.id} className="flex items-start justify-between gap-3 py-2.5" data-testid={`wk-${r.id}`} data-ok={r.ok === null ? '' : r.ok ? '1' : '0'}>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm">{t(r.label)}</span>
              <span className="text-xs text-subtle">{t(r.target)}</span>
            </span>
            <span className="flex max-w-[45%] flex-none flex-col items-end gap-0.5 text-right">
              <span className={r.value === null ? 'text-xs text-subtle' : 'lx-tnum text-sm font-semibold'}>{r.value ?? t('pxWkNoData')}</span>
              {r.ok !== null && <GoalMark ok={r.ok} />}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function WordsSegment() {
  const { t } = useT();
  const { cards, fest, now } = useVocabMetrics();
  const kern = useWordKern(cards, now);
  const vmod = useLive((s) => vocabModuleOn(s.docs['app/profile']));
  // Paket O6: Hauptzahl, Veränderung und Kurve stehen oben in „Mein Stand“. Hier folgt nur noch, was dahinter liegt; „Einsatzbereit“ entfällt mit der
  // Wörter-App, weil niemand mehr in seine Quelle (`act/…`) schreibt.
  return (
    <div className="flex flex-col gap-4" data-testid="seg-words">
      {!vmod && <FestCard fest={fest} />}
      {vmod ? <AlmostCard /> : <PathTab part="goal" />}
      {!vmod && <QualityCard cards={cards} now={now} kern={kern} />}
      {vmod && (
        <Disclosure label={t('moSMoreWords')} testId="words-planning">
          <Slot name="progress.words" />
        </Disclosure>
      )}
      <Disclosure label={t('nbProfilMeasures')} testId="measures-words">
        {/* UX-Prüfung WL2 S5: Abschnitte mit Trennlinie, damit die Liste nicht als ein Block liest. */}
        <div className="flex flex-col gap-5 [&>*+*]:border-t [&>*+*]:border-line [&>*+*]:pt-5">
          <WordKernMeasure st={kern} />
          {!vmod && <ReadyMeasure cards={cards} />}
          {vmod && <PathTab part="goal" />}
          <TestsMeasures />
          <StatsTab />
          <PathTab part="cando" />
        </div>
      </Disclosure>
    </div>
  );
}
