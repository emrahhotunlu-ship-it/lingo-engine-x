import { useState, type ReactNode } from 'react';
import type { ExplainLine, ExplanationModel } from '../../domain/explain/types';
import { clearExamples, exampleSpans, techName } from '../../domain/grammar/patterns';
import type { Pattern } from '../../domain/grammar/patternTypes';
import { ruleOf } from '../../domain/grammar/rules';
import { termExplainer } from '../../domain/grammar/terms';
import type { GrammarTask } from '../../domain/learn/types';
import { EnglishText } from '../../engine/EnglishText';
import { useT } from '../../i18n';
import { Button } from '../../ui/Button';
import { ExerciseShell, type ExerciseShellProps } from '../../ui/exercise';
import { SentenceDe } from '../../ui/exercise/SentenceDe';
import { Sheet } from '../../ui/Sheet';
import { easierFor, takeEasier } from './session';
import { topicName, topicTech } from './topicUi';
import { markTaskUnclear, wasUnclear } from './unclear';
import { KeyboardRoom } from './KeyboardRoom';
import { useTouchTyping } from './useTouchTyping';

// Hülle aller Grammatik-Aufgaben um das Übungsgerüst (Offensive O4, 23.12.2026). Zwei Dinge an EINER Stelle für beide Oberflächen
// (`GrammarItem`, `C1Item`):
//  1. Kein Fachwort ohne Erklärung: Tipp, Untertitel und Erklär-Karte laufen durch den Erklärer (`domain/grammar/terms.ts`), je Karte jede Klammer einmal.
//  2. „Verstehe ich nicht“: einfache Erklärung, dazu eine leichtere Aufgabe zum selben Muster; zählt nicht als Fehler.

type Ex = (text: string) => string;

function plainLine(l: ExplainLine, ex: Ex): ExplainLine {
  switch (l.k) {
    case 'pattern':
      return { ...l, formula: l.formula ? ex(l.formula) : l.formula };
    case 'yours':
    case 'why':
    case 'note':
      return { ...l, text: ex(l.text) };
    case 'mistake':
      return { ...l, cause: l.cause ? ex(l.cause) : l.cause };
    case 'contrast':
      return { ...l, diff: ex(l.diff) };
  }
}
export const plainModel = (m: ExplanationModel, ex: Ex): ExplanationModel => ({ ...m, lines: m.lines.map((l) => plainLine(l, ex)) });

/** Worum es geht, vor dem Satz (O4: erst die Aussage, dann der Satz). */
export const LeadLine = ({ text }: { text: string }) => {
  const { lang } = useT();
  const typing = useTouchTyping();
  if (typing) return null;
  return (
    <p className="lx-t-support m-0 text-muted" lang={lang} data-testid="gr-lead">
      {text}
    </p>
  );
};

export type GrammarShellProps = ExerciseShellProps & { gtask: GrammarTask; pattern: Pattern | null; noHelp?: boolean; lead?: string };

export function GrammarShell({ gtask, pattern, noHelp = false, lead, ...shell }: GrammarShellProps) {
  const { t, lang } = useT();
  const [open, setOpen] = useState(false);
  const ex = termExplainer(lang);
  const fb = shell.feedback ?? null;
  const link = (
    <button
      type="button"
      className="lx-vu-link self-start text-muted"
      style={{ margin: 0 }}
      data-testid="gu-open"
      onClick={() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        markTaskUnclear(gtask, pattern?.id ?? gtask.pat ?? null, !!fb);
        setOpen(true);
      }}
    >
      {t('guLink')}
    </button>
  );
  const typing = useTouchTyping();
  const answer: ReactNode = noHelp || fb || typing ? shell.answer : (
    <>
      {shell.answer}
      {link}
    </>
  );
  return (
    <>
      <ExerciseShell
        {...shell}
        {...(lead ? { aid: <><LeadLine text={lead} />{shell.aid}</> } : {})}
        answer={answer}
        hint={shell.hint ? { ...shell.hint, text: ex(shell.hint.text) } : (shell.hint ?? null)}
        feedback={
          fb
            ? {
                ...fb,
                ...(fb.sub ? { sub: ex(fb.sub) } : {}),
                ...(fb.explanation ? { explanation: plainModel(fb.explanation, ex) } : {}),
                late: noHelp ? (
                  fb.late
                ) : (
                  <div className="flex flex-wrap items-center gap-x-5">
                    {fb.late}
                    {link}
                  </div>
                ),
              }
            : null
        }
      />
      {typing && <KeyboardRoom />}
      <UnclearSheet open={open} onClose={() => setOpen(false)} task={gtask} pattern={pattern} checked={!!fb} />
    </>
  );
}

const GAP = /_{3,}(\s*\([^)]*\))?/;
/** Der ganze englische Satz der Aufgabe – nur nach dem Prüfen (vorher verriete er die Lösung). */
const fullSentence = (t: GrammarTask): string => {
  if (t.x?.kind === 'find') return t.x.fixed ?? t.prompt;
  if (t.type === 'correct') return t.answer;
  const target = (t.prompt.split('→').pop() ?? '').trim();
  return GAP.test(target) ? target.replace(GAP, t.answer) : t.type === 'transform' ? t.answer : target;
};

/** Einfache Erklärung: Alltagsname, was man damit sagt, zwei Beispiele auf Englisch und Deutsch, Bauweise, typischer Fehler. */
function UnclearSheet({ open, onClose, task, pattern, checked }: { open: boolean; onClose: () => void; task: GrammarTask; pattern: Pattern | null; checked: boolean }) {
  const { t } = useT();
  if (!open) return null;
  return (
    <Sheet open onClose={onClose} title={t('guTitle')} closeLabel={t('guBack')}>
      <UnclearBody onClose={onClose} task={task} pattern={pattern} checked={checked} />
    </Sheet>
  );
}

function UnclearBody({ onClose, task, pattern, checked }: { onClose: () => void; task: GrammarTask; pattern: Pattern | null; checked: boolean }) {
  const { t, lang } = useT();
  // Einmal beim Öffnen gewählt: die Aufgabe wechselt nicht, während das Blatt offen ist.
  const [easier] = useState(() => easierFor(task));
  const ex = termExplainer(lang);
  const rule = pattern ? null : ruleOf(task.topic, lang);
  const src = { area: 'trainer' as const, source: `grammar/${task.topic}` };
  return (
    <div className="flex flex-col gap-5 pb-4" data-testid="gu-sheet" data-pat={pattern?.id ?? ''}>
      <div className="flex flex-col gap-1">
        <h3 className="lx-t-task m-0" lang={lang}>
          {pattern ? pattern.name[lang] : topicName(task.topic, lang)}
        </h3>
        {pattern?.say && (
          <p className="lx-t-body m-0" lang={lang} data-testid="gu-say">
            {pattern.say[lang]}
          </p>
        )}
        {rule?.core && (
          <p className="lx-t-body m-0" lang={lang}>
            {ex(rule.core)}
          </p>
        )}
      </div>
      {pattern && (
        <>
          <section className="flex flex-col gap-2">
            <h4 className="lx-eyebrow m-0">{t('guExamples')}</h4>
            {clearExamples(pattern).slice(0, 2).map((e) => (
              <div key={e.en} className="flex flex-col gap-0.5" data-testid="gu-example">
                <EnglishText as="p" className="lx-t-body m-0" text={e.en} {...src} highlights={exampleSpans(e.en, e.mark)} />
                {e.de && (
                  <p className="lx-t-support m-0 text-muted" lang="de">
                    {e.de}
                  </p>
                )}
              </div>
            ))}
          </section>
          <section className="flex flex-col gap-1">
            <h4 className="lx-eyebrow m-0">{t('guBuild')}</h4>
            <p className="lx-t-body m-0" lang={lang} data-testid="gu-form">
              {ex(pattern.form[lang])}
            </p>
            <p className="lx-t-support m-0 text-muted" lang={lang}>
              {ex(pattern.use[lang])}
            </p>
          </section>
          <section className="flex flex-col gap-1">
            <h4 className="lx-eyebrow m-0">{t('guTrap')}</h4>
            <p className="lx-t-support m-0" lang="en">
              <span className="lx-diff-off">{pattern.trap.bad}</span>
              <br />
              <strong className="font-semibold">{pattern.trap.good}</strong>
            </p>
            <p className="lx-t-support m-0 text-muted" lang={lang}>
              {ex(pattern.trap.cause[lang])}
            </p>
          </section>
        </>
      )}
      {checked && task.type !== 'meaning' && <SentenceDe en={fullSentence(task)} de={null} />}
      <p className="lx-t-support m-0 text-muted" data-testid="gu-note">
        {t(wasUnclear(task) ? 'guNote' : 'guNoteAfter')}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {easier && (
          <Button
            variant="primary"
            onClick={() => {
              takeEasier(task, easier, checked);
              onClose();
            }}
            data-testid="gu-easier"
          >
            {t(checked ? 'guEasierNext' : 'guEasier')}
          </Button>
        )}
        <Button variant={easier ? 'quiet' : 'primary'} onClick={onClose} data-testid="gu-back">
          {t('guBack')}
        </Button>
      </div>
      <p className="lx-t-meta m-0 text-subtle" data-testid="gu-tech">
        {t('guTech', { name: pattern ? techName(pattern, lang) : topicTech(task.topic, lang) })}
      </p>
    </div>
  );
}
