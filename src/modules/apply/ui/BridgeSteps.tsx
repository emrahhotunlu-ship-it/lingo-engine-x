import { useMemo, useRef, useState } from 'react';
import { ExerciseShell, useLive, useT } from '../sharedUi';
import { GrammarItem, learnRecorder, saveLadder, saveUnclear, wasUnclear } from '../sharedStep';
import { answerRight, clearExamples, exampleSpans, helpedAnswer, ladderTask, techName, termExplainer } from '../shared';
import type { BridgeTarget, GrammarAnswer, LadderEvent, LadderState, patternById } from '../shared';
import { Marked } from './Marked';

type Pattern = NonNullable<ReturnType<typeof patternById>>;

// Stufen 1 bis 3 vor dem eigenen Satz (Offensive O4, `domain/apply/ladder.ts`): Muster ansehen → Satz ergänzen → Satz umbauen. Die Aufgaben kommen aus dem
// geprüften Grammatik-Vorrat und laufen durch dieselbe Aufgaben-Karte wie im Grammatik-Reiter (gleiche Prüfung, gleiche Buchung, gleiche Fehler-Karte).

export function LookCard({ pat, onDone }: { pat: Pattern; onDone: () => void }) {
  const { t, lang } = useT();
  const ex = termExplainer(lang);
  return (
    <div data-testid="bx-look" data-pat={pat.id}>
      <ExerciseShell
        meta={{ ex: 'bridge-look', id: pat.id, kind: 'look' }}
        status={{ area: 'words', state: null, kindLabel: t('axLkKind'), badge: t('axLkStage', { n: 1 }), badgeTone: 'neutral' }}
        task={{ text: t('axLkTask'), purpose: t('axLkPurpose') }}
        prompt={
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <strong className="lx-t-task" lang={lang} data-testid="bx-look-name">
                {pat.name[lang]}
              </strong>
              {pat.say && (
                <span className="lx-t-body" lang={lang}>
                  {pat.say[lang]}
                </span>
              )}
            </div>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {clearExamples(pat).slice(0, 2).map((e) => (
                <li key={e.en} className="flex flex-col gap-0.5">
                  <Marked text={e.en} marks={exampleSpans(e.en, e.mark)} testId="bx-look-en" />
                  {e.de && (
                    <span lang="de" className="lx-t-support text-muted">
                      {e.de}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <div className="lx-t-support flex flex-col gap-0.5">
              <span className="text-muted">{t('axBForm')}</span>
              <span lang={lang} data-testid="bx-look-form">
                {ex(pat.form[lang])}
              </span>
            </div>
            <span className="lx-t-meta text-subtle">{t('axLkTech', { name: techName(pat, lang) })}</span>
          </div>
        }
        answer={null}
        primary={{ label: t('axLkGo'), onClick: onDone, testId: 'bx-look-go' }}
      />
    </div>
  );
}

/** `ok: null` = nicht gewertet (gemeldet oder „Verstehe ich nicht“ und falsch). */
export type StepResult = { key: string; ok: boolean | null };

type StepProps = {
  target: BridgeTarget;
  pat: Pattern;
  lad: LadderState;
  /** Karten dieser Runde zu diesem Muster (für die Wahl und den Schlüssel). */
  n: number;
  avoid: readonly string[];
  day: string;
  onStep: (ev: LadderEvent, task: StepResult | null) => void;
  /** Geprüft, aber ohne „Weiter“ verlassen: gebucht wird trotzdem, beim nächsten Öffnen kommt die nächste Karte. */
  onLeave: (ev: LadderEvent, task: StepResult) => void;
};

/** Stufe 2 oder 3 als Grammatik-Aufgabe. */
export function StepCard({ target, pat, lad, n, avoid, day, onStep, onLeave }: StepProps) {
  const { t, lang } = useT();
  const grammar = useLive((s) => s.collections.grammar?.get(target.topic));
  // Einmal je Karte gewählt: die Aufgabe wechselt nicht, wenn die Antwort gespeichert wird.
  const [seen] = useState(() => new Set(Array.isArray(grammar?.seen) ? (grammar.seen as unknown[]).map(String) : []));
  const saved = useRef<number | null>(null);
  const stage = lad.s === 3 ? 3 : 2;
  const task = useMemo(
    () => ladderTask(pat.id, stage, { day, seen, avoid: new Set(avoid), first: n === 0 && lad.k === 0 && stage === 3 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pat.id, stage, n, day],
  );
  if (!task) return null;
  /** Rechnet Ergebnis und Stufen-Schritt aus; gespeichert wird je Antwort genau einmal (Verbergen, Verlassen und „Weiter“ tragen denselben Zeitstempel). */
  const settle = (a: GrammarAnswer, then: (ev: LadderEvent, task: StepResult) => void): void => {
    const right = answerRight(a) && a.firstWrong === undefined;
    const ev: LadderEvent = a.void ? 'helped' : wasUnclear(a.task) ? 'unclear' : right ? (!helpedAnswer(a) && !a.alt ? 'clean' : 'helped') : 'wrong';
    if (saved.current !== a.t) {
      saved.current = a.t;
      if (!a.void) void learnRecorder.grammar(a);
      bookLadder(target, ev, day);
    }
    then(ev, { key: task.key, ok: a.lost || a.void ? null : right });
  };
  return (
    <div data-testid="bx-step" data-stage={stage} data-pat={pat.id}>
      <GrammarItem
        key={`${task.key}|${n}`}
        task={task}
        ctx="xtra"
        day={day}
        mod
        badge={t('axLkStage', { n: stage })}
        badgeTone="hint"
        noMask={n > 0}
        lead={pat.say?.[lang] ?? pat.name[lang]}
        onLeave={(a) => settle(a, onLeave)}
        onDone={(a) => settle(a, onStep)}
      />
    </div>
  );
}

/** Stufe speichern (im Hintergrund, nur ergänzend). */
export function bookLadder(target: BridgeTarget, ev: LadderEvent, day: string): void {
  if (ev === 'unclear') void saveUnclear(target.topic, target.pat, day);
  void saveLadder(target.topic, target.pat, ev, day);
}
