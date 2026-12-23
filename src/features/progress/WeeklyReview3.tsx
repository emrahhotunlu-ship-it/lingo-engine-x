import { useMemo } from 'react';
import { useClock } from '../../app/clock';
import { useNav } from '../../app/nav';
import { useLive } from '../../data/live';
import { useDocWatch } from '../../data/watch';
import { addDays } from '../../domain/date';
import { patternById } from '../../domain/grammar/patterns';
import { reviewLines, toughest, type ReviewLine } from '../../domain/progress/stand/review';
import { learnWeek, reviewDay } from '../../domain/progress/stand/learnWeek';
import { safeDelta, type WordUnit } from '../../domain/progress/stand/words';
import { topicName } from '../../domain/progress/weekly';
import { weekly3 } from '../../domain/progress/weekly3';
import { radarOpenTopics, weekEndMs } from '../../domain/radar/open';
import { useT } from '../../i18n';
import { Card } from '../../ui/Card';
import { Chip } from '../../ui/Chips';
import { Disclosure } from '../../ui/Disclosure';
import { Eyebrow } from '../../ui/Eyebrow';
import { Skeleton } from '../../ui/Skeleton';
import { useConfusion } from '../tutor/diagnoseStore';
import { useChosenChapter } from '../c1/chosen';
import { FocusPick } from './FocusPick';
import { LearnDots } from './stand/LearnDots';
import { useNextPattern, useOwnSentences } from './stand/usePath';
import { useWordStand } from './stand/useWordStand';
import { TeacherCard } from './TeacherCard';

// Wochenrückblick (Paket O6, 23.12.2026; davor Lernplattform 3.0 P50). Am Sonntag gilt er der laufenden Woche, sonst der letzten abgeschlossenen.
// Oben höchstens fünf Sätze, fest gerechnet und ohne KI (geschafft, neu sicher, bester eigener Satz, hartnäckigster Fehler, nächste Woche);
// darunter alle Wörter dazu, der Text für die Lehrkraft, die Fokus-Wahl und der Einsatz-Satz. Claudes Zusammenfassung entfiel: Sie wiederholte
// dieselben Tatsachen, kam verspätet und kostete einen Aufruf (die gespeicherten Texte in `app/weekly` bleiben).

type Doc = Record<string, unknown>;
const EMPTY = new Map<string, Doc>();
const obj = (v: unknown): Doc => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Doc) : {});
const dayMs = (d: string) => Date.parse(`${d}T12:00:00`);
/** So viele Namen stehen im Satz; die vollständige Liste folgt direkt darunter. */
const IN_SENTENCE = 3;

function WordChips({ title, words, testId }: { title: string; words: readonly WordUnit[]; testId: string }) {
  const go = useNav((s) => s.go);
  if (!words.length) return null;
  return (
    <div className="flex flex-col gap-2" data-testid={testId} data-n={words.length}>
      <p className="lx-eyebrow m-0 text-subtle">{title}</p>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {words.map((u) => (
          <li key={u.path}>
            <button type="button" className="lx-chip min-h-11" lang="en" onClick={() => go({ name: 'vword', path: u.path })} data-testid="wk-name" data-path={u.path}>
              {u.head}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function WeeklyReview3() {
  const { t, lang, date } = useT();
  const today = useClock((s) => s.today);
  const now = useClock((s) => s.now);
  const profile = useLive((s) => s.docs['app/profile']);
  const vocab = useLive((s) => s.collections.vocab) ?? EMPTY;
  const chunk = useLive((s) => s.collections.chunk) ?? EMPTY;
  const grammar = useLive((s) => s.collections.grammar) ?? EMPTY;
  const liveStatus = useLive((s) => s.status);
  const conf = useConfusion(true);
  const chosen = useChosenChapter();
  const stand = useWordStand();
  const { sentences, ready: sentencesReady } = useOwnSentences();
  const next = useNextPattern();
  // Auswertung 15.10.2026: Ein Muster gilt nicht als „sicher“, solange das Radar in den letzten 7 Tagen der Berichtswoche Fehler zum Thema zeigt.
  const radar = useDocWatch('app/radar');

  const week = useMemo(() => learnWeek(profile, reviewDay(today), today), [profile, today]);
  const first = week.days[0]?.day ?? today;
  const last = week.days[6]?.day ?? today;
  // `weekly3` rechnet mit der letzten abgeschlossenen Woche vor dem Bezugstag: der Tag nach der Berichtswoche.
  const ref = addDays(last, 1);
  const radarOpen = useMemo(() => radarOpenTopics(radar.data?.events, weekEndMs(last)), [radar.data, last]);
  const delta = useMemo(() => safeDelta(stand.units, stand.history, addDays(first, -1), last === today ? undefined : last), [stand.units, stand.history, first, last, today]);
  const w = useMemo(
    () => weekly3({ today: ref, nowMs: now, vocab, chunk, grammar, profile: obj(profile), confusion: conf.confusion, chosen, radarOpen, newWords: delta?.gained.map((u) => u.head) ?? [] }),
    [ref, now, vocab, chunk, grammar, profile, conf.confusion, chosen, radarOpen, delta],
  );
  const nameOf = (id: string): string => patternById(id)?.name[lang] ?? id;
  // Im Satz: „used to · früher, jetzt nicht mehr“ → „used to (früher, jetzt nicht mehr)“.
  const inSentence = (id: string): string => nameOf(id).replace(/ · ([^·]+)$/, ' ($1)');
  const lines = useMemo(
    () =>
      reviewLines({
        week,
        delta,
        sentences,
        tough: toughest({ events: stand.events, units: stand.units, grammar, days: week.days.map((d) => d.day) }),
        units: stand.units,
        pattern: next,
      }),
    [week, delta, sentences, stand.events, stand.units, grammar, next],
  );

  const quote = (xs: readonly WordUnit[]): string => {
    const shown = xs.slice(0, IN_SENTENCE).map((u) => t('moSQuote', { w: u.head }));
    if (xs.length > shown.length) return `${shown.join(', ')} ${t('moSR_more', { n: xs.length - shown.length })}`;
    return new Intl.ListFormat(lang === 'de' ? 'de-DE' : 'en-US', { type: 'conjunction' }).format(shown);
  };
  const say = (l: ReviewLine): string => {
    switch (l.id) {
      case 'days':
        if (l.done === 0) return t(l.paused ? 'moSR_daysPause' : 'moSR_days0');
        return l.reached ? t('moSR_daysReached', { n: l.done }) : t(l.done === 1 ? 'moSR_days_one' : 'moSR_days_other', { n: l.done });
      case 'words': {
        const g = l.gained.length;
        const x = l.lost.length;
        // Mehr als drei Namen stehen direkt darunter vollständig; der Satz nennt dann nur die Zahl.
        if (g && x && (g > IN_SENTENCE || x > IN_SENTENCE)) return t('moSR_bothMany', { g, l: x });
        if (g > IN_SENTENCE) return t('moSR_gainedMany', { n: g });
        if (!g && x > IN_SENTENCE) return t('moSR_lostMany', { n: x });
        if (g && x) return t('moSR_both', { words: quote(l.gained), fresh: quote(l.lost) });
        if (g) return t(g === 1 ? 'moSR_gained_one' : 'moSR_gained_other', { n: g, words: quote(l.gained) });
        return t(x === 1 ? 'moSR_lost_one' : 'moSR_lost_other', { n: x, words: quote(l.lost) });
      }
      case 'sentence':
        return t(l.s.quality === 'clean' ? 'moSR_best' : 'moSR_bestFixed', { s: l.s.text });
      case 'tough':
        return l.t.kind === 'word' ? t('moSR_toughWord', { w: l.t.word, n: l.t.n }) : t('moSR_toughTopic', { name: topicName(l.t.topic, lang), n: l.t.n });
      case 'plan': {
        const words = quote(l.almost);
        if (words && l.pattern) return t('moSR_plan', { words, name: inSentence(l.pattern) });
        return words ? t('moSR_planWords', { words }) : t('moSR_planGrammar', { name: inSentence(l.pattern ?? '') });
      }
    }
  };
  const many = (delta?.gained.length ?? 0) > IN_SENTENCE || (delta?.lost.length ?? 0) > IN_SENTENCE;
  const loading = liveStatus !== 'ready' || stand.status === 'loading' || !sentencesReady;

  return (
    <div className="flex flex-col gap-4" data-testid="wk3" data-week={w.w} data-state={loading ? 'loading' : 'ready'}>
      <Eyebrow testId="wk-range">{t('moWkRange', { w: Number(w.w.slice(6)), from: date(dayMs(first)), to: date(dayMs(last)) })}</Eyebrow>
      {loading ? (
        <div className="flex flex-col gap-2" role="status" aria-label={t('moSR_loading')} data-testid="wk-loading">
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-6 w-4/5" />
          <Skeleton className="h-6 w-full" />
        </div>
      ) : (
        <>
          <Card className="flex flex-col gap-5" aria-label={t('moSR_title')} data-testid="wk-review">
            <LearnDots days={week.days} />
            <div className="flex flex-col gap-3">
              {lines.map((l) => (
                <p key={l.id} className="m-0 text-base" data-testid="wk-line" data-id={l.id}>
                  {say(l)}
                </p>
              ))}
            </div>
            <WordChips title={t('moSR_allWords')} words={many ? (delta?.gained ?? []) : []} testId="wk-names" />
            <WordChips title={t('moSR_allLost')} words={many ? (delta?.lost ?? []) : []} testId="wk-lost" />
            {w.patternsSafe.length > 0 && (
              <div className="flex flex-col gap-2" data-testid="wk-patterns">
                <p className="lx-eyebrow m-0 text-subtle">{t('moWkPatternsTitle')}</p>
                <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                  {w.patternsSafe.map((p) => (
                    <li key={p} data-testid="wk-pattern" data-pat={p}>
                      <Chip>{nameOf(p)}</Chip>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {w.radarOpen.length > 0 && (
              <p className="m-0 text-sm text-muted" data-testid="wk-radar-open">
                {t('awWeeklyOpen', { topics: w.radarOpen.map((id) => topicName(id, lang)).join(', ') })}
              </p>
            )}
          </Card>
          <FocusPick options={w.options} today={today} profileWf={obj(profile).wf} />
          <Disclosure label={t('moSR_teacher')} testId="wk-teacher-open">
            <TeacherCard text={w.teacher} />
          </Disclosure>
          {w.use && (
            <Card className="flex flex-col gap-2" aria-labelledby="wk-use-title" data-testid="wk-use">
              <h2 id="wk-use-title" className="m-0 text-lg font-semibold">
                {t('moWkUseTitle')}
              </h2>
              <p className="m-0 text-sm text-muted">{t('moWkUseWhere', { situation: w.use.situation[lang] })}</p>
              <p className="m-0 text-base" lang="en" data-testid="wk-use-sentence">
                {w.use.sentence}
              </p>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
