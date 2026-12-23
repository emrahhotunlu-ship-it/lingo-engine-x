import { samplePromptMax } from '../../platform/capabilities';
import { useEffect, useMemo, useState } from 'react';
import { useAiAvailable } from '../../ai/scope';
import { useAsk } from '../../ai/useAsk';
import { useNav } from '../../app/nav';
import { useSettings } from '../../app/settings';
import { dayKey } from '../../domain/date';
import { openSteps } from '../../domain/lesson/round';
import { ownText, parseTranscript, selfSpeaker, talkForPrompt, talkMaxBytes } from '../../domain/lesson/transcript';
import { parseFallbackLines } from '../../domain/teacher/fallback';
import { EnglishText } from '../../engine/EnglishText';
import { useT } from '../../i18n';
import { lessonSpeaking } from '../../prompts/lessonSpeaking';
import { RAW_MAX, teacherFeedback } from '../../prompts/teacherFeedback';
import { AiRunPanel, isBusy } from '../../ui/AiRunPanel';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { toast } from '../../ui/Toast';
import { LessonView } from './LessonView';
import { loadLessons, saveNotes, saveTalk, useLessons } from './store';

// „Nach der Stunde“ (O5): ein Feld für alles – Chatnotizen, Arbeitsblatt, Wortliste oder Mitschrift. Die App erkennt selbst, was es ist; nur wer in
// einer Mitschrift Emrah ist, fragt sie nach (geraten würde es zu oft falsch, Befund 08.10.2026). Verarbeitet wird nur auf Tipp (A6.2/A6.3).

/** Obergrenze im Feld: eine Stunde Mitschrift hat rund 50.000 Zeichen. */
const PASTE_MAX = 120_000;
const LIST_MAX = 5;

export function LessonPage() {
  const { t, lang } = useT();
  const back = useNav((s) => s.back);
  const uiLang = useSettings((s) => s.lang);
  const ai = useAiAvailable();
  const { all, cur, status } = useLessons();
  const notes = useAsk(teacherFeedback);
  const talk = useAsk(lessonSpeaking);
  const [raw, setRaw] = useState('');
  const [me, setMe] = useState<string | null>(null);
  const lesson = cur ? (all.find((x) => x.id === cur) ?? null) : null;

  useEffect(() => {
    void loadLessons();
    // Beim Verlassen der Seite zurück zur Übersicht; aus der Runde (Übungsebene) kommt man zur selben Stunde zurück.
    return () => {
      if (useNav.getState().route.name !== 'lessonRound') useLessons.setState({ cur: null });
    };
  }, []);

  const tr = useMemo(() => parseTranscript(raw), [raw]);
  const who = tr ? (me && tr.speakers.includes(me) ? me : selfSpeaker(tr)) : null;
  const ask = tr ? talk : notes;
  const busy = isBusy(notes.phase) || isBusy(talk.phase);
  const tooLong = !tr && raw.length > RAW_MAX;
  const ready = raw.trim().length >= 20 && !busy && (!tr || !!who) && !tooLong;

  const run = async () => {
    if (!ready) return;
    const today = dayKey(Date.now());
    let ok: boolean;
    if (tr && who) {
      const promptMax = samplePromptMax();
      const max = talkMaxBytes(promptMax);
      const o = await talk.run({ uiLang, today, talk: talkForPrompt(tr, who, max).text, own: ownText(tr, who), promptMax });
      if (!o) return;
      ok = await saveTalk(tr, who, o, uiLang, max);
    } else {
      const o = await notes.run({ uiLang, raw, today });
      if (!o) return;
      ok = await saveNotes(raw, o, uiLang);
    }
    setRaw('');
    if (!ok) toast(t('lkSaveFailed'), 'error');
  };
  const fallback = !ai ? parseFallbackLines(raw) : [];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-6 sm:py-10" data-testid="teacher-feedback">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{t('tfTitle')}</h1>
        {!lesson && <p className="text-sm text-muted">{t('tfIntro')}</p>}
      </header>

      {lesson ? (
        <LessonView key={lesson.id} lesson={lesson} onNew={() => useLessons.setState({ cur: null })} />
      ) : (
        <>
          <Card className="flex flex-col gap-3">
            <textarea className="lx-field max-h-[50vh] min-h-36" value={raw} maxLength={PASTE_MAX} placeholder={t('tfPlaceholder')} aria-label={t('tfPlaceholder')} onChange={(e) => setRaw(e.target.value)} disabled={busy} data-testid="tf-input" />
            {tr && ai && (
              <fieldset className="flex flex-col gap-2" data-testid="tf-talk">
                <legend className="text-sm font-medium">{t('stnIsTalk')}</legend>
                {tr.speakers.map((s) => {
                  const line = tr.turns.filter((x) => x.who === s).sort((a, b) => b.text.length - a.text.length)[0]?.text ?? '';
                  return (
                    <button key={s} type="button" aria-pressed={who === s} onClick={() => setMe(s)} className={`flex min-h-11 flex-col items-start gap-0.5 rounded-[var(--radius-control)] border px-3 py-2 text-left text-sm ${who === s ? 'border-accent bg-surface-strong' : 'border-line'}`} data-testid="tf-speaker">
                      <span className="font-medium">{t('stnThatsMe', { name: s })}</span>
                      <span lang="en" className="text-muted">
                        “{line.slice(0, 90)}
                        {line.length > 90 ? ' …' : ''}”
                      </span>
                    </button>
                  );
                })}
              </fieldset>
            )}
            {ai ? (
              !busy && (
                <div>
                  <Button variant="primary" icon="sparkle" disabled={!ready} onClick={() => void run()} data-testid="tf-go" data-ai="">
                    {t(tr ? 'stnGoTalk' : 'tfProcess')}
                  </Button>
                </div>
              )
            ) : (
              <p className="text-sm text-muted" data-testid="tf-no-ai">
                {t('tfNoAi')}
              </p>
            )}
            {tooLong && <p className="text-sm text-muted">{t('stnTooLong')}</p>}
            {(busy || ask.error) && (
              <div data-testid={ask.error ? 'tf-error' : undefined}>
                <AiRunPanel phase={busy ? ask.phase : 'error'} error={ask.error} onStop={ask.stop} onRetry={() => void run()} label={t(tr ? 'stnReadingTalk' : 'stnReading')} />
              </div>
            )}
          </Card>

          {fallback.length > 0 && (
            <Card className="flex flex-col gap-2" data-testid="tf-fallback">
              <p className="font-medium">{t('tfFallbackTitle')}</p>
              <ul className="flex flex-col gap-1.5">
                {fallback.map((w) => (
                  <li key={w.en} className="text-sm">
                    <EnglishText as="span" text={w.en} area="lookup" source={null} /> – {w.de}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-subtle">{t('tfFallbackHint')}</p>
            </Card>
          )}

          {all.length > 0 && (
            <section className="flex flex-col gap-2" data-testid="ls-history">
              <h2 className="font-semibold">{t('stnHistory')}</h2>
              <ul className="flex flex-col gap-2">
                {all.slice(0, LIST_MAX).map((l) => {
                  const n = openSteps(l).length;
                  return (
                    <li key={l.id}>
                      <button type="button" onClick={() => useLessons.setState({ cur: l.id })} className="lx-glass flex min-h-14 w-full items-center justify-between gap-3 rounded-[var(--radius-card)] px-4 py-3 text-left" data-testid="ls-item" data-open={n}>
                        <span className="flex flex-col">
                          <span className="font-medium">{l.title}</span>
                          <span className="text-sm text-muted">{new Date(l.t).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-US', { day: 'numeric', month: 'long', timeZone: 'Europe/Berlin' })}</span>
                        </span>
                        <span className="shrink-0 text-sm text-muted">{n ? t(n === 1 ? 'stnOpenOne' : 'stnOpen', { n }) : t('stnDone')}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {status === 'error' && <p className="text-sm text-muted">{t('stnLoadError')}</p>}
        </>
      )}

      <div>
        <Button variant="ghost" onClick={back} data-testid="tf-back">
          {t('close')}
        </Button>
      </div>
    </div>
  );
}
