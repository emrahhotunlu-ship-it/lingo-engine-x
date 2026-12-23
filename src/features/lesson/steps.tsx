import { useEffect, useMemo, useState } from 'react';
import { useAsk } from '../../ai/useAsk';
import { alignWords } from '../../domain/answer/align';
import { maskOf } from '../../domain/answer/mask';
import type { ResultVerdict } from '../../domain/explain/types';
import { checkGapAnswer, type GapStep } from '../../domain/lesson/round';
import type { LessonOwn } from '../../domain/lesson/types';
import { GAP, plain } from '../../domain/lesson/verify';
import { EnglishText } from '../../engine/EnglishText';
import { useHiddenInput } from '../../engine/HiddenInput';
import { KineticGap } from '../../engine/KineticGap';
import { useT } from '../../i18n';
import { inputProfile } from '../../platform/input';
import { ANSWER_MAX, lessonAnswer, type LessonAnswerOut } from '../../prompts/lessonAnswer';
import { AiRunPanel, isBusy } from '../../ui/AiRunPanel';
import { ExerciseShell, SentenceInput, type ShellSecondary } from '../../ui/exercise';

// Zwei Aufgabenarten der Stunden-Runde (O5) im gemeinsamen Übungsgerüst: Lücke im ganzen Satz (Übung der Lehrkraft, neue Wendung) und
// eigene Antwort. Korrekturen laufen über `RepairItem`, Grammatik über `GrammarItem`.

export type StepResult = { ok: boolean; given: string; right: string; why: string };

/** Anfangsbuchstaben der Lösung als Hilfe: „come up with“ → „c… u… w…“. */
const initials = (a: string): string => a.split(/\s+/).map((w) => `${w.charAt(0)}…`).join(' ');

export function GapItem({ step, status, onResult, onNext }: { step: GapStep; status: string | null; onResult: (r: StepResult) => void; onNext: () => void }) {
  const { t, lang } = useT();
  const api = useHiddenInput();
  const [value, setValue] = useState('');
  const [tip, setTip] = useState(false);
  const [res, setRes] = useState<{ v: ResultVerdict; given: string; form: boolean } | null>(null);
  const mask = useMemo(() => maskOf(step.a), [step.a]);
  const at = step.s.indexOf(GAP);
  const full = step.s.replace(GAP, step.a);
  const exercise = step.src === 'exercise';

  // Am Laptop sofort tippbereit (die Lücke hat ihren Platz schon angemeldet); am Handy geht die Tastatur nur auf Tipp auf (Großpaket T).
  useEffect(() => {
    if (inputProfile() === 'keys') api.focusNow();
  }, [api]);

  const finish = (given: string) => {
    const r = given ? checkGapAnswer(step, given) : null;
    const v: ResultVerdict = !r ? 'dontKnow' : r === 'ok' || r === 'wrong' ? r : 'near';
    setRes({ v, given, form: r === 'form' });
    // Ein Tippfehler zählt als gekonnt, eine andere Form („come“ statt „came“) kommt noch einmal.
    onResult({ ok: r === 'ok' || r === 'typo', given, right: step.a, why: step.after });
  };
  const check = () => {
    if (!res && value.trim()) finish(value.trim());
  };
  const next = () => {
    api.blur();
    onNext();
  };
  const secondary: ShellSecondary[] = res
    ? []
    : [
        ...(!tip ? [{ id: 'hint' as const, label: t('stnTip'), onClick: () => setTip(true), testId: 'ls-tip' }] : []),
        { id: 'dontKnow', label: t('exDontKnow'), onClick: () => finish(''), testId: 'ls-dontknow' },
      ];
  const gap = (
    <KineticGap
      label={t('grGapLabel')}
      maxLength={step.a.length + 14}
      state={!res ? 'input' : res.v === 'ok' ? 'correct' : res.v === 'near' ? 'near' : 'wrong'}
      mask={res ? null : mask}
      shown={res ? res.given : null}
      reveal={res && res.v !== 'ok' ? { solution: step.a, given: res.given || null } : null}
      silent
      onChange={setValue}
      onEnter={() => (res ? next() : check())}
    />
  );

  return (
    <div data-testid="ls-gap" data-id={step.id} data-src={step.src} data-state={res ? res.v : 'open'}>
      <ExerciseShell
        meta={{ ex: 'lesson', id: step.id, kind: 'gap' }}
        status={{ area: 'words', state: null, kindLabel: t(exercise ? 'stnKindExercise' : 'stnKindWord'), badge: status, badgeTone: 'neutral' }}
        task={{ text: step.base ? t('stnGapForm', { base: step.base }) : t('stnGapTask', { de: step.de }), purpose: t(exercise ? 'stnGapPurposeEx' : 'stnGapPurposeWord') }}
        aid={
          step.bank.length && !res ? (
            // Nur Text, keine Knopfform: getippt wird die Lösung selbst (Abruf statt Antippen).
            <p className="lx-t-support text-muted" data-testid="ls-bank">
              {t('stnBank')} <span lang="en">{step.bank.join(' · ')}</span>
            </p>
          ) : null
        }
        prompt={<EnglishText text={step.s} area="teacher" source="teacher-feedback" slot={{ start: at, end: at + GAP.length, node: gap }} testId="ls-sentence" />}
        answer={null}
        hint={!res && tip ? { text: t('stnTipText', { start: initials(step.a) }), tone: 'hint' } : null}
        secondary={secondary}
        primary={res ? { label: t('exNext'), onClick: next, testId: 'ls-next' } : { label: t('exCheck'), onClick: check, testId: 'ls-check', disabled: !value.trim() }}
        feedback={
          res
            ? {
                verdict: res.v,
                sub: res.form ? t('stnForm', { a: step.a }) : null,
                explanation: {
                  lines: [
                    { k: 'why', text: exercise ? step.after || t('stnMeans', { a: step.a, de: step.de }) : t('stnMeans', { a: step.lemma, de: step.de }) },
                    ...(step.ai ? [{ k: 'note' as const, text: t('stnGapAi') }] : []),
                  ],
                  examples: exercise ? [] : [{ en: full, de: lang === 'de' ? step.after || null : null }],
                  mark: [],
                  ai: false,
                  source: 'task',
                },
                depth: 'full',
              }
            : null
        }
        sideNote={t('stnSideNote')}
        choiceCount={0}
      />
    </div>
  );
}

export function OwnItem({ o, status, onResult, onNext }: { o: LessonOwn; status: string | null; onResult: (r: StepResult & { fixed: string }) => void; onNext: () => void }) {
  const { t, lang } = useT();
  const ask = useAsk(lessonAnswer);
  const [text, setText] = useState('');
  const [res, setRes] = useState<{ out: LessonAnswerOut; given: string } | null>(null);
  const [same, setSame] = useState(false);
  const busy = isBusy(ask.phase);

  const check = async () => {
    const given = text.trim();
    if (!given || res || busy) return;
    const unchanged = !!o.model && plain(given) === plain(o.model.from);
    setSame(unchanged);
    if (unchanged) return;
    const out = await ask.run({ question: o.q, target: o.target, answer: given, uiLang: lang });
    // Claude nicht erreichbar: nie als falsch werten; „Prüfen“ fragt erneut, „Weiter ohne Prüfung“ geht immer.
    if (!out) return;
    setRes({ out, given });
    // Ein kleiner Fehler hält die Frage nicht offen: Der Inhalt stimmt, der Fehler selbst wird als Fehlersatz geübt.
    onResult({ ok: out.verdict !== 'wrong', given, right: out.fixed, why: out.why, fixed: out.verdict === 'correct' ? '' : out.fixed.trim() });
  };
  const out = res?.out;
  const verdict: ResultVerdict = out?.verdict === 'correct' ? 'ok' : out?.verdict === 'minor' ? 'near' : 'wrong';

  return (
    <div data-testid="ls-own" data-state={res ? verdict : 'open'}>
      <ExerciseShell
        meta={{ ex: 'lesson', id: `own|${o.q}`, kind: 'produce' }}
        status={{ area: 'words', state: null, kindLabel: t('stnKindOwn'), badge: status, badgeTone: 'neutral' }}
        task={{ text: o.de || t('stnStyleTask'), purpose: t('stnOwnPurpose') }}
        prompt={
          <div className="flex flex-col gap-2">
            <EnglishText text={o.q} area="teacher" source="teacher-feedback" testId="ls-question" />
            {o.target && (
              <p className="lx-t-support text-muted">
                {t('stnUse')}{' '}
                <span lang="en" className="font-semibold text-fg">
                  {o.target}
                </span>
              </p>
            )}
          </div>
        }
        answer={
          <div className="flex flex-col gap-3">
            <SentenceInput mode="free" tall value={text} onChange={(v) => setText(v.slice(0, ANSWER_MAX))} onSubmit={() => (res ? onNext() : void check())} disabled={!!res || busy} testId="ls-own-input" />
            {busy && <AiRunPanel phase={ask.phase} error={null} onStop={ask.stop} skeleton={false} label={t('exChecking')} />}
            {!busy && !res && ask.error && <AiRunPanel phase="error" error={ask.error} onRetry={() => void check()} skeleton={false} />}
          </div>
        }
        hint={!res && same ? { text: t('stnSame'), tone: 'near' } : null}
        secondary={res ? [] : [{ id: 'skip', label: t(text.trim() ? 'stnSkipUnchecked' : 'rxSkip'), onClick: onNext, testId: 'ls-own-skip' }]}
        primary={res ? { label: t('exNext'), onClick: onNext, testId: 'ls-next' } : { label: t('exCheck'), onClick: () => void check(), testId: 'ls-check', disabled: !text.trim() || busy, busy, busyLabel: t('exChecking') }}
        feedback={
          res && out
            ? {
                verdict,
                sub: out.fixedUnsure ? t('awFixUnsure') : o.target && !out.usesTarget ? t('stnNoTarget', { a: o.target }) : null,
                comparison: out.fixed.trim() ? { given: res.given, ops: alignWords(res.given, out.fixed.trim()) } : null,
                explanation: {
                  lines: [
                    { k: 'why', text: out.why, ai: true },
                    ...(o.model ? [{ k: 'note' as const, text: `${t('stnModel')} “${o.model.text}” ${o.model.why}` }] : []),
                    ...(out.better.trim() ? [{ k: 'note' as const, text: `${t('stnC1')} “${out.better.trim()}” ${out.whyBetter}` }] : [])],
                  examples: [],
                  mark: [],
                  ai: true,
                  source: 'fallback',
                },
                depth: 'full',
              }
            : null
        }
        sideNote={t('stnSideNote')}
      />
    </div>
  );
}
