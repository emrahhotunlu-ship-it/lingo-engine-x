import { useMemo, useState } from 'react';
import { useAiAvailable } from '../../ai/scope';
import { useClock } from '../../app/clock';
import { useNav } from '../../app/nav';
import { topicById } from '../../domain/content';
import { recurring } from '../../domain/lesson/recurring';
import { buildRound, LIMITS, openSteps, roundMinutes } from '../../domain/lesson/round';
import { compareTalk, shareOf } from '../../domain/lesson/transcript';
import type { Lesson } from '../../domain/lesson/types';
import { wordGate } from '../../domain/lesson/verify';
import { EnglishText } from '../../engine/EnglishText';
import { useT, type MessageKey } from '../../i18n';
import { Button } from '../../ui/Button';
import { VRow } from '../../ui/v';
import { Card } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { toast } from '../../ui/Toast';
import { knownKeys, wordKey } from '../vocab/list/actions';
import { defaultWords, isSaved, startedLesson, takeLesson, type TakeResult } from './save';
import { lessonGrammar, useLessons } from './store';

// Eine Stunde (O5): oben EIN Knopf „Runde starten“, darunter wiederkehrende Fehler, die Auswertung des Sprechens und – eingeklappt – die Listen
// mit der Auswahl, was in Wörter und Fehlersätze übernommen wird.

const dateOf = (t: number, lang: string): string => new Date(t).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-US', { day: 'numeric', month: 'long', timeZone: 'Europe/Berlin' });
const toggled = (s: ReadonlySet<number>, i: number): ReadonlySet<number> => {
  const n = new Set(s);
  if (!n.delete(i)) n.add(i);
  return n;
};

export function LessonView({ lesson, onNew }: { lesson: Lesson; onNew: () => void }) {
  const { t, lang } = useT();
  const go = useNav((s) => s.go);
  const today = useClock((s) => s.today);
  const ai = useAiAvailable();
  const all = useLessons((s) => s.all);
  const saved = isSaved(lesson);
  const [known] = useState(knownKeys);
  const [words, setWords] = useState<ReadonlySet<number>>(() => new Set(defaultWords(lesson)));
  const [corr, setCorr] = useState<ReadonlySet<number>>(() => new Set(lesson.corrections.map((_, i) => i).filter((i) => !lesson.corrections[i]!.style)));
  const [taking, setTaking] = useState(false);
  const again = useMemo(() => recurring(lesson, all), [lesson, all]);
  const cmp = useMemo(() => compareTalk(lesson, all), [lesson, all]);
  const steps = useMemo(() => buildRound(lesson, { gram: lessonGrammar(lesson, LIMITS.gram), ai }), [lesson, ai]);
  const open = openSteps(lesson).length;
  const started = startedLesson(lesson);
  const topics = (lesson.topics ?? []).map(topicById).filter((x) => !!x);

  const count = (kind: string, n: number): string | null => (n ? t(`stnCount_${kind}${n === 1 ? 'One' : ''}` as MessageKey, { n }) : null);
  const parts = [
    count('fix', steps.filter((s) => s.kind === 'fix').length),
    count('gap', steps.filter((s) => s.kind === 'gap').length),
    count('gram', steps.filter((s) => s.kind === 'gram').length),
    count('own', steps.filter((s) => s.kind === 'own').length),
  ].filter(Boolean);

  const take = async (): Promise<TakeResult | null> => {
    if (saved || taking) return null;
    setTaking(true);
    try {
      const r = await takeLesson(lesson, [...words], [...corr], today);
      if (r.failed || !r.repairs) toast(t('lkSaveFailed'), 'error');
      return r;
    } finally {
      setTaking(false);
    }
  };
  const start = () => {
    // Übernehmen läuft im Hintergrund weiter, die Runde beginnt sofort.
    void take();
    go({ name: 'lessonRound', id: lesson.id });
  };
  const keep = async () => {
    const r = await take();
    if (r && !r.failed && r.repairs) toast(t('stnKept'));
  };

  return (
    <>
      <Card className="flex flex-col gap-4" data-testid="ls-card" data-open={open} data-saved={saved ? '1' : '0'}>
        <div className="flex flex-col gap-1">
          <p className="lx-t-support text-muted">{dateOf(lesson.t, lang)}</p>
          <h2 className="text-xl font-semibold tracking-tight">{lesson.title}</h2>
          {lesson.summary && <p className="text-sm text-muted">{lesson.summary}</p>}
        </div>
        {steps.length > 0 ? (
          <>
            <p className="text-sm" data-testid="ls-parts">
              {parts.join(' · ')}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" iconAfter="arrowRight" onClick={start} data-testid="ls-start">
                {t(started ? 'stnContinue' : 'stnStart', { min: roundMinutes(steps) })}
              </Button>
              {!saved && (lesson.words.length > 0 || lesson.corrections.length > 0) && (
                <Button variant="ghost" onClick={() => void keep()} disabled={taking} data-testid="ls-keep">
                  {t('stnKeepOnly')}
                </Button>
              )}
            </div>
            {!saved && (words.size > 0 || corr.size > 0) && (
              <p className="text-xs text-subtle">{t('stnKeepNote', { what: [count('words', words.size), count('mist', corr.size)].filter(Boolean).join(t('stnAnd')) })}</p>
            )}
          </>
        ) : (
          <p className="text-sm text-muted" data-testid={started ? 'ls-all-done' : 'tf-empty'}>
            {t(open ? 'stnNeedsAi' : started ? 'stnAllDone' : 'tfEmpty')}
          </p>
        )}
      </Card>

      {again.length > 0 && (
        <Card className="flex flex-col gap-3" data-testid="ls-recurring">
          <h3 className="font-semibold">{t('stnRecurring')}</h3>
          <ul className="flex flex-col gap-3">
            {again.slice(0, 4).map((r) => {
              const c = lesson.corrections[r.idx]!;
              return (
                <li key={r.idx} className="flex flex-col gap-0.5 text-sm">
                  <p>
                    {t('stnNth', { n: r.n })} <span lang="en" className="font-semibold">{r.label}</span>
                  </p>
                  <EnglishText as="p" text={c.wrong} area="teacher" className="text-wrong-text line-through" />
                  <EnglishText as="p" text={c.right} area="teacher" source="teacher-feedback" className="text-ok-text" />
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {lesson.talk && <TalkCard lesson={lesson} cmp={cmp} />}

      {topics.length > 0 && (
        <div className="flex flex-col gap-2" data-testid="ls-topics">
          <span className="text-sm text-muted">{t('stnTopics')}</span>
          <div className="lx-gruppe">
            {topics.map((x) => (
              <VRow key={x.id} icon="layers" title={lang === 'en' ? (x.name_en ?? x.name) : x.name} onClick={() => go({ name: 'grammarSession', mode: 'topic', topic: x.id })} />
            ))}
          </div>
        </div>
      )}

      {lesson.corrections.length > 0 && (
        <Disclosure label={t('stnListCorrections', { n: lesson.corrections.length })} testId="ls-open-corrections">
          <ul className="lx-gruppe flex flex-col gap-3" style={{ paddingBlock: 12 }} data-testid="tf-corrections">
            {lesson.corrections.map((c, i) => (
              <li key={i}>
                <label className="flex min-h-11 items-start gap-3 text-sm">
                  <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[var(--lx-accent)]" checked={!c.style && (saved || corr.has(i))} disabled={saved || !!c.style} onChange={() => setCorr((s) => toggled(s, i))} aria-label={`${c.wrong} → ${c.right}`} data-testid="tf-corr-check" />
                  <span className="flex flex-col gap-0.5">
                    <span lang="en" className={c.style ? 'text-muted' : 'text-wrong-text line-through'}>
                      {c.wrong}
                    </span>
                    <span lang="en" className={c.style ? undefined : 'text-ok-text'}>{c.right}</span>
                    <span className="text-xs text-muted">{c.why}</span>
                    {c.style && <span className="text-xs text-subtle">{t('stnStyle')}</span>}
                    {c.said === false && !c.style && <span className="text-xs text-subtle">{t('stnFixNoteLong')}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}

      {lesson.words.length > 0 && (
        <Disclosure label={t('stnListWords', { n: lesson.words.length })} testId="ls-open-words">
          <ul className="lx-gruppe flex flex-col gap-3" style={{ paddingBlock: 12 }} data-testid="tf-words">
            {lesson.words.map((w, i) => {
              const gate = wordGate(w);
              const have = known.has(wordKey(w.en));
              const note = have ? t('tfWordAlready') : gate === 'loose' ? t('stnLoose') : gate === 'no_example' ? t('stnNoExample') : null;
              return (
                <li key={`${w.en}-${i}`} data-testid="tf-word" data-gate={gate}>
                  <div className="flex items-start gap-3 text-sm">
                    <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[var(--lx-accent)]" checked={have || (gate !== 'no_example' && words.has(i))} disabled={saved || have || gate === 'no_example'} onChange={() => setWords((s) => toggled(s, i))} aria-label={w.en} data-testid="tf-word-check" />
                    <div className="flex flex-col gap-0.5">
                      <p className="font-medium">
                        <EnglishText as="span" text={w.en} area="teacher" source="teacher-feedback" /> — {w.de}
                      </p>
                      <EnglishText as="p" className="text-muted" text={w.ex} area="teacher" />
                      {w.exDe && lang === 'de' && <p className="text-xs text-muted">{w.exDe}</p>}
                      {note && <p className="text-xs text-subtle">{note}</p>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Disclosure>
      )}

      <div className="lx-gruppe">
        <VRow icon="plus" title={t('stnNew')} onClick={onNew} data-testid="ls-new" />
      </div>
    </>
  );
}

function TalkCard({ lesson, cmp }: { lesson: Lesson; cmp: ReturnType<typeof compareTalk> }) {
  const { t, lang } = useT();
  const talk = lesson.talk!;
  const share = shareOf(talk);
  const types = Object.entries(talk.types).filter(([, n]) => (n ?? 0) > 0).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
  const num = (n: number) => n.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US');
  return (
    <Card className="flex flex-col gap-5" data-testid="ls-talk">
      <h3 className="text-lg font-semibold">{t('stnTalkTitle')}</h3>
      <div className="flex flex-col gap-1.5" data-testid="ls-share">
        <p className="text-sm">{t('stnShare', { share, own: num(talk.own) })}</p>
        <div className="h-2 overflow-hidden rounded-full bg-track" aria-hidden="true">
          <div className="h-full rounded-full bg-accent" style={{ width: `${share}%` }} />
        </div>
        {cmp && (
          <p className="text-sm text-muted" data-testid="ls-compare">
            {t('stnShareBefore', { date: dateOf(cmp.t, lang), before: cmp.before })}
            {cmp.rate && ` ${t('stnRate', { now: num(cmp.rate.now), before: num(cmp.rate.before) })}`}
          </p>
        )}
        {!!cmp?.gone.length && <p className="text-sm text-muted">{t('stnGone', { list: cmp.gone.join(', ') })}</p>}
      </div>

      {types.length > 0 && (
        <div className="flex flex-col gap-3">
          <h4 className="font-medium">{t('stnOften')}</h4>
          <ul className="flex flex-col gap-3">
            {types.slice(0, 3).map(([k, n]) => {
              const c = lesson.corrections.find((x) => (x.type ?? 'other') === k);
              return (
                <li key={k} className="flex flex-col gap-0.5 text-sm">
                  <p className="font-medium">{t(n === 1 ? 'stnTypeOne' : 'stnTypeN', { name: t(`stnErr${k}` as MessageKey), n: n ?? 0 })}</p>
                  {c && (
                    <>
                      <EnglishText as="p" text={`“${c.wrong}”`} area="teacher" className="text-muted" />
                      <EnglishText as="p" text={c.right} area="teacher" source="teacher-feedback" />
                      <p className="text-xs text-muted">{c.why}</p>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {talk.up.length > 0 && (
        <div className="flex flex-col gap-3" data-testid="ls-up">
          <h4 className="font-medium">{t('stnUp')}</h4>
          <ul className="flex flex-col gap-3">
            {talk.up.map((u, i) => (
              <li key={i} className="flex flex-col gap-0.5 text-sm">
                <EnglishText as="p" text={`“${u.quote}”`} area="teacher" className="text-muted" />
                <EnglishText as="p" text={u.say} area="teacher" source="teacher-feedback" className="font-medium" />
                <p className="text-xs text-muted">{u.why}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {talk.good.length > 0 && (
        <div className="flex flex-col gap-3">
          <h4 className="font-medium">{t('stnGood')}</h4>
          <ul className="flex flex-col gap-3">
            {talk.good.map((g, i) => (
              <li key={i} className="flex flex-col gap-0.5 text-sm">
                <EnglishText as="p" text={`“${g.quote}”`} area="teacher" />
                <p className="text-xs text-muted">{g.why}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-subtle">
        {t('stnTalkNote')}
        {talk.cut ? ` ${t('stnTalkCut')}` : ''}
      </p>
    </Card>
  );
}
