import { motion } from 'framer-motion';
import { CountUp } from '../../ui/CountUp';
import { useEffect, useMemo, useState } from 'react';
import { useClock } from '../../app/clock';
import { useNav } from '../../app/nav';
import { useLive } from '../../data/live';
import { assessChange } from '../../domain/assessment/change';
import { readAssess } from '../../domain/assessment/envelope';
import { dayKeyNoon } from '../../domain/date';
import { FOCUS_DIMS } from '../../domain/assessment/types';
import { buildOverview } from '../../domain/overview';
import { useT, type MessageKey } from '../../i18n';
import { useCapabilities } from '../../platform/capabilities';
import { local } from '../../platform/storage';
import { Tabs } from '../../ui/Tabs';
import { DURATION, EASE_OUT } from '../../ui/motion';
import { useCompanionSee } from '../companion/seeing';
import { LateRescueCard } from '../migration/LateRescueCard';
import { maybeAutoAssess } from './assessRun';
import { GrammarSegment } from './GrammarSegment';
import { HistoryTab } from './HistoryTab';
import { JudgeTab } from './JudgeTab';
import { PathCard } from './stand/PathCard';
import { useWordStand } from './stand/useWordStand';
import { WeekGoalCard } from './stand/WeekGoalCard';
import { WordsCard } from './stand/WordsCard';
import { FestZero, WordsSegment, useVocabMetrics } from './WordsSegment';
import { vocabModuleOn } from '../../modules/vocab/api';
import { Card } from '../../ui/Card';
import { Slot } from '../../app/slots';

// „Fortschritt" (Kap. 6.13, Neubau plan.md §1.3; Paket O6 „Mein Stand“ 23.12.2026): oben Wortschatz, Woche und Weg zu C1, darunter drei
// Segmente Wörter · Grammatik · Rückblick – kein endloses Scrollen am Handy, nichts
// doppelt. Serie und Wochenstreifen stehen im Profil-Blatt, die Tests und der Wochenbericht dort als
// Zeilen. Das Profil-Blatt öffnet die Seite direkt auf einem Reiter (`route.tab`); sonst gilt der
// zuletzt offene Reiter aus localStorage (Bequemlichkeit). Das Öffnen ist einer der beiden Auslöser
// der Einschätzung (Plan W1).

// Drei Segmente (Gesamtkonzept 3.5): Wörter · Grammatik · Rückblick. Die alten Reiter-Namen bleiben als Routen gültig
// (Rückweg, Verknüpfungen) und führen auf das Segment, in dem ihr Inhalt jetzt steht.
export type Segment = 'words' | 'grammar' | 'review';
export type ProgressTab = Segment | 'judge' | 'errors' | 'path' | 'stats' | 'history';
const LEGACY: Record<string, Segment> = { judge: 'review', history: 'review', errors: 'grammar', path: 'words', stats: 'words' };
export const segmentOf = (tab: ProgressTab): Segment => LEGACY[tab] ?? (tab as Segment);
const TAB_KEY = 'lx:progress-tab';
const TABS: ReadonlyArray<{ id: Segment; label: MessageKey }> = [
  { id: 'words', label: 'nbProfilSegWords' },
  { id: 'grammar', label: 'nbProfilSegGrammar' },
  { id: 'review', label: 'nbProfilSegReview' },
];
const isTab = (v: unknown): v is ProgressTab => typeof v === 'string' && (v in LEGACY || TABS.some((x) => x.id === v));
const EMPTY = new Map<string, Record<string, unknown>>();

const item = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: DURATION.slow, ease: EASE_OUT } },
};

function Stat({ label, value, unit, testId }: { label: string; value: string; unit: string; testId: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      {label && <span className="truncate text-xs text-muted">{label}</span>}
      {/* Nie mitten im Wort umbrechen (Befund H8): Zahl und Einheit dürfen untereinander stehen. */}
      <span className="flex flex-wrap items-baseline gap-x-1.5">
        <span className="lx-tnum text-2xl font-semibold tracking-tight" data-testid={testId}>
          <CountUp text={value} />
        </span>
        <span className="text-xs text-muted">{unit}</span>
      </span>
    </div>
  );
}

/** Entscheidung 1B (04.11.2026): Eine neue Einschätzung kommt nie kommentarlos – „Claude hat dich am … neu eingeschätzt: Wörter jetzt B2 (vorher B2+)“. */
function AssessChangeNote({ change }: { change: NonNullable<ReturnType<typeof assessChange>> }) {
  const { t, lang } = useT();
  const day = new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-US', { day: 'numeric', month: 'long' }).format(dayKeyNoon(change.d));
  return (
    <div role="status" className="lx-assess-new flex flex-col gap-0.5 rounded-[var(--radius-control)] bg-accent-soft px-3 py-2.5 text-sm" data-testid="assess-change">
      <p className="font-semibold text-fg">{t('assessNewTitle', { date: day })}</p>
      <p className="text-muted">
        {change.changes.map((c) => t('assessNewNow', { dim: t(c.id === 'vocabulary' ? 'hxStandWords' : 'hxStandGrammar'), now: c.now ?? '–', before: c.before ?? '–' })).join(' · ')}
      </p>
    </div>
  );
}

export function ProgressScreen() {
  const { t, num, date, lang } = useT();
  const route = useNav((s) => s.route);
  const now = useClock((s) => s.now);
  const docs = useLive((s) => s.docs);
  const vocab = useLive((s) => s.collections.vocab) ?? EMPTY;
  const status = useLive((s) => s.status);
  const { fest, onWay } = useVocabMetrics();
  const vmod = useLive((s) => vocabModuleOn(s.docs['app/profile']));
  const stand = useWordStand();
  const grammar = useLive((s) => s.collections.grammar) ?? EMPTY;
  const archive = useLive((s) => s.collections.archive) ?? EMPTY;
  const [tab, setTab] = useState<Segment>(() => {
    const fromRoute = route.name === 'overview' ? route.tab : undefined;
    if (fromRoute) return segmentOf(fromRoute);
    const saved = local.get(TAB_KEY);
    return isTab(saved) ? segmentOf(saved) : 'words';
  });
  const choose = (id: Segment) => {
    setTab(id);
    local.set(TAB_KEY, id);
  };
  // Aus dem Profil-Blatt direkt auf einen Reiter, auch wenn die Seite schon offen ist.
  const routeTab = route.name === 'overview' ? route.tab : undefined;
  const [seenRouteTab, setSeenRouteTab] = useState(routeTab);
  if (routeTab !== seenRouteTab) {
    setSeenRouteTab(routeTab);
    if (routeTab) setTab(segmentOf(routeTab));
  }

  // Auslöser der Einschätzung (Plan W1): Reiter geöffnet, höchstens einmal je Tag und nur zum Termin (`assessDue`). Erneut geprüft, wenn Daten, KI
  // oder Sprache erst nach dem Öffnen bereit sind (sonst blieb die Einschätzung in der alten Sprache stehen).
  const sample = useCapabilities((s) => s.sample);
  useEffect(() => {
    if (status === 'ready') void maybeAutoAssess(Date.now());
  }, [status, sample, lang]);

  const ov = useMemo(
    () => buildOverview({ nowMs: now, profile: docs['app/profile'], course: docs['app/course'], assess: docs['app/assess'], schema: docs['app/schema'], vocab, grammar, archives: archive.values() }),
    [now, docs, vocab, grammar, archive],
  );
  const assess = useMemo(() => readAssess(docs['app/assess']), [docs]);
  const today = useClock((s) => s.today);
  const change = useMemo(() => assessChange(assess, today), [assess, today]);
  const tabLabel = t(TABS.find((x) => x.id === tab)?.label ?? 'nbProfilSegReview');
  useCompanionSee({
    area: 'overview',
    label: `${t('ovTitle')} · ${tabLabel}`.slice(0, 60),
    phase: 'idle',
    detail: assess
      ? `Level ${assess.data.cefr ?? '?'}; skills ${assess.data.dims.filter((d) => (FOCUS_DIMS as readonly string[]).includes(d.id)).map((d) => `${d.id}=${d.level ?? 'thin'}`).join(', ')}${assess.data.focus ? `; focus: ${assess.data.focus.action ?? assess.data.focus.title}` : ''}`
      : undefined,
  });

  return (
    <motion.div className="mx-auto flex w-full max-w-[47.5rem] flex-col lg:max-w-6xl gap-6 py-6 sm:py-10" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.04 } } }}>
      {/* Paket O6 „Mein Stand“: Wortschatz · diese Woche · Weg zu C1. Jede Zahl steht auf der Seite einmal. */}
      {change && <AssessChangeNote change={change} />}
      <motion.div variants={item} className="grid items-start gap-6 lg:grid-cols-2" aria-busy={status === 'waiting'} data-testid="stand-head">
        <div className="flex min-w-0 flex-col gap-6">
          {vmod ? (
            <WordsCard stand={stand} />
          ) : (
            <Card>{fest === 0 ? <FestZero onWay={onWay} testId="stand-fest" /> : <Stat label="" value={num(fest)} unit={t(fest === 1 ? 'nbProfilFestUnit_one' : 'nbProfilFestUnit_other')} testId="stand-fest" />}</Card>
          )}
          <WeekGoalCard />
        </div>
        {/* Trägt den Weg zum Blatt „Weg zu C1“ selbst; der Slot `progress.head` (nur `WayHead`) wird deshalb nicht mehr gezeichnet. */}
        <PathCard stand={stand} />
      </motion.div>

      <LateRescueCard />

      {status === 'error' && (
        <p role="status" className="text-sm text-muted" data-testid="stand-error">
          {t('nbProfilLoadError')}
        </p>
      )}

      <motion.div variants={item}>
        <Tabs label={t('progTabs')} items={TABS.map((x) => ({ id: x.id, label: t(x.label), testId: `tab-${x.id}` }))} value={tab} onChange={choose} testId="progress-tabs">
          {tab === 'words' && (
            <WordsSegment />
          )}
          {tab === 'grammar' && (
            <>
              <GrammarSegment />
              <Slot name="progress.grammar" />
            </>
          )}
          {tab === 'review' && (
            <div className="flex flex-col gap-6">
              <JudgeTab />
              <HistoryTab />
              <Slot name="progress.review" />
            </div>
          )}
        </Tabs>
      </motion.div>

      {ov.schema && ov.schema.migratedAt > 0 && (
        <motion.p variants={item} className="text-xs text-subtle">
          {t('migratedOn', { date: date(ov.schema.migratedAt) })}
        </motion.p>
      )}
    </motion.div>
  );
}
