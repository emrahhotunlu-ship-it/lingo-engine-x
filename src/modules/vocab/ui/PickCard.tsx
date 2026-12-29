import { Choices, EnglishText, ExerciseShell, SentenceDe, type ShellSecondary, useT } from '../sharedUi';
import { partnersOf } from '../domain/band';
import { useSayAfter } from './hear';
import { choiceTutor, ListenButton, SpeakWord, WordSide } from './LearnCard';
import { PICK_DUNNO, type LearnRun, type LearnView } from './learnRun';

// Großpaket WT (Emrah 10.11.2026): Wiedererkennen – die richtige Bedeutung aus vier wählen, zwei Karten nach der Einführung (echter Abruf,
// nicht Kurzzeitgedächtnis; learning-scientist WT1). Zählt nicht für den Plan (Form `choice`); danach folgen die getippten Abrufe (Schritt A, B).
// Pflichtfragen (Kap. 2 Nr. 4): Was tun (Aufgabe), wozu (ⓘ), was hatte ich / was ist richtig (Auswahl + Urteil), warum (Satz, „… heißt …“).
// Gleiche Übungsfläche wie alle Karten (ExerciseShell, UX-Prüfung WT1: Kartenrahmen, Rückmeldekarte, Hauptknopf in voller Größe).
// Politur P2 (Prüfbericht S6): Ablenker aus eingeführten, ähnlichen Wörtern (domain/pick.ts), auch für Wendungen; falsch gewählt → „Weiter“
// zeigt die Einführung kurz noch einmal (learnRun.ts `pickNext`).
// Emrah 28.12.2026 („Wortkarten immer gleich aufgebaut mit gleichen Funktionen“): Anhören, Tipp, „Weiß ich nicht“, danach Warum mit Satz auf
// Deutsch, „Mehr zum Wort“, „Frag Claude“ und bei falscher Wahl Claudes Erklärung – wie auf jeder anderen Wortkarte.

const LETTERS = ['A', 'B', 'C', 'D'] as const;

/** Stelle der Wortform im Satz (Fundstelle wie auf der Einführungskarte, z. B. „achieved“ für „to achieve“). */
function spanOf(text: string, mark: string | null): [number, number] | null {
  const i = mark ? text.toLowerCase().indexOf(mark.toLowerCase()) : -1;
  return mark && i >= 0 ? [i, i + mark.length] : null;
}

export function PickCard({ view, run }: { view: Extract<LearnView, { k: 'pick' }>; run: LearnRun }) {
  const { t } = useT();
  const done = view.chosen !== null;
  useSayAfter(run, view.sentence ?? view.head, done, `pick|${view.path}|${view.n}`);
  const ok = done && view.chosen === view.right;
  const right = view.options[view.right] ?? '';
  const chose = view.chosen !== null && view.chosen !== PICK_DUNNO ? (view.options[view.chosen] ?? null) : null;
  const other = done && !ok && chose !== null && view.chosen !== null ? (view.from[view.chosen] ?? null) : null;
  // Aufbau wie auf der Lernkarte (Wort, Anhören) und der Bedeutungskarte (Satz mit markiertem Wort, Satz anhören).
  const at = view.sentence ? spanOf(view.sentence, view.mark) : null;
  const prompt = (
    <div className="flex flex-col gap-3">
      <div className="lx-kintro-head">
        <p className="lx-kword m-0" lang="en" data-testid="vm-pick-word">
          {view.head}
        </p>
        <SpeakWord text={view.head} testId="vm-pick-speak" />
      </div>
      {view.sentence && <EnglishText as="p" testId="vm-pick-sentence" text={view.sentence} area="trainer" source={view.path} title={view.head} highlight={at} exclude={done ? null : at} />}
      {view.sentence && <ListenButton parts={[view.sentence]} testId="vm-listen" />}
    </div>
  );
  const answer = <Choices options={view.options} chosen={view.chosen} correct={done ? view.right : null} revealed={done} onPick={(i) => run.pickChoose(i)} muted={view.out !== null ? [view.out] : []} lang="de" label={t('vmPickLabel', { w: view.head })} testId="vm-pick-choices" />;
  // Warum an derselben Stelle wie auf jeder Karte: was das Wort heißt, bei falscher Wahl auch, was die gewählte Bedeutung wäre; dann der Satz auf Deutsch.
  const why = done ? [t('vmPickMeans', { w: view.head, de: right }), other && chose ? t('vmPickOther', { de: chose, w: other }) : null].filter((x): x is string => !!x).join(' ') : null;
  const secondary: ShellSecondary[] = done
    ? []
    : [
        ...(view.out === null && view.options.length > 2 ? [{ id: 'hint', label: t('vmBtnTip'), onClick: () => run.pickTip(), testId: 'vm-tip-btn', variant: 'quiet' } as const] : []),
        { id: 'dontKnow', label: t('vmBtnDunno'), onClick: () => run.pickChoose(PICK_DUNNO), testId: 'vm-dunno', variant: 'quiet' },
      ];
  return (
    <div data-testid="vm-pick" data-state={done ? (ok ? 'ok' : 'wrong') : 'open'}>
      <ExerciseShell
        meta={{ ex: 'vm:pick', id: `pick:${view.path}`, kind: 'word' }}
        status={{ area: 'words', state: null, kindLabel: t('vmPickKind') }}
        task={{ text: t('vmPickTask'), purpose: t('vmPickWhy'), open: false }}
        prompt={prompt}
        answer={
          <div className="flex flex-col gap-3">
            {answer}
            {view.out !== null && !done ? (
              <p className="lx-t-support m-0 text-muted" data-testid="vm-tip">
                {t('vmTipOut')}
              </p>
            ) : null}
          </div>
        }
        secondary={secondary}
        primary={{ label: t('vmPickNext'), onClick: () => run.pickNext(), testId: 'vm-pick-next', disabled: !done, arrow: true }}
        feedback={
          done
            ? {
                verdict: ok ? 'ok' : chose === null ? 'dontKnow' : 'wrong',
                title: ok ? t('vmPickOkTitle') : t('vmPickWrongTitle'),
                nextIn: t(ok ? 'vmPickThen' : 'vmPickAgain'),
                depth: 'min',
                choice: { you: chose !== null && view.chosen !== null ? (LETTERS[view.chosen] ?? null) : null, right: LETTERS[view.right] ?? 'A', text: right },
                why: (
                  <div className="flex flex-col gap-2">
                    <p className="lx-t-support m-0" data-testid="vm-why">
                      {why}
                    </p>
                    {view.sentence ? <SentenceDe key={view.sentence} en={view.sentence} de={view.card.sentence?.sent.de ?? null} /> : null}
                  </div>
                ),
                tutor: !ok && chose !== null ? choiceTutor(view.card, chose, view.n, other, why) : null,
              }
            : null
        }
        side={done ? <WordSide card={view.card} partners={partnersOf(view.card.col, 3)} more={run.wordMore(view.card)} /> : null}
        sideFold
        keysHint={null}
        choiceCount={view.options.length}
      />
    </div>
  );
}
