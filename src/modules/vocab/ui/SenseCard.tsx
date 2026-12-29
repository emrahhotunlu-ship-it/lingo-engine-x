import { Choices, companionOpenedSince, EnglishText, ExerciseShell, SentenceDe, type ShellSecondary, useT, keepHyphens } from '../sharedUi';
import { useEffect, useRef } from 'react';
import { PICK_DUNNO, wrongOut, type LearnRun, type LearnView } from './learnRun';
import { useSayAfter } from './hear';
import { choiceTutor, ListenButton, nextText, whyText, WordSide } from './LearnCard';

// Mehrere Bedeutungen je Wort (Emrah 30.11.2026, S4): „Welche Bedeutung ist hier gemeint?“ – der Satz mit dem Wort (markiert, nicht verdeckt),
// darunter die deutschen Bedeutungen der eingeführten Geschwister. Eine Verstehen-Abfrage in der normalen Wiederholung (gelegentlich, ab Stufe 3),
// gebucht als „Bedeutung“ (höchstens „Gut“). Pflichtfragen (Kap. 2 Nr. 4): Was tun (Aufgabe), wozu (ⓘ), was hatte ich / was ist richtig
// (Auswahl + Lösungszeile), warum (englische Kurzdefinition der gemeinten Bedeutung, bei falsch auch der gewählten) – auch bei richtig.
// Gleiche Übungsfläche wie die Auswahl nach der Einführung (PickCard): Kartenrahmen, Rückmeldekarte, Hauptknopf in voller Größe. Seit 28.12.2026
// (Emrah: „Wortkarten immer gleich aufgebaut mit gleichen Funktionen“) auch dieselben Hilfen: Anhören, Tipp, „Weiß ich nicht“, Mehr zum Wort, Claude.

const LETTERS = ['A', 'B', 'C', 'D'] as const;
type View = Extract<LearnView, { k: 'card' | 'band' }>;

export function SenseCard({ view, run }: { view: View; run: LearnRun }) {
  const { t, dateShort } = useT();
  const sc = view.card.sense;
  // „Frag Claude“ vor der Wahl geöffnet = Hilfe, wie auf jeder Karte.
  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = performance.now();
  }, [view.card.path, view.n]);
  const band = view.k === 'band' ? view : null;
  useSayAfter(run, view.card.sentence?.gap.segs.map((s) => s.s).join('') || view.card.head, !!band, `sense|${view.card.path}|${view.n}`);
  if (!sc) return null;
  const chosen = band ? sc.options.indexOf(band.given) : null;
  const ok = band ? band.check.outcome === 'ok' : false;
  const head = view.card.answer || view.card.head;
  const segs = view.card.sentence?.gap.segs ?? [];
  const text = segs.map((s) => s.s).join('');
  const gapAt = segs.findIndex((s) => s.t === 'gap');
  const from = segs.slice(0, Math.max(0, gapAt)).reduce((a, s) => a + s.s.length, 0);
  const at: [number, number] | null = gapAt >= 0 ? [from, from + segs[gapAt]!.s.length] : null;
  const prompt = (
    <div className="flex flex-col gap-3">
      <EnglishText as="p" testId="vm-sense-sentence" text={text} area="trainer" source={view.card.path} title={view.card.head} highlight={at} exclude={band ? null : at} />
      <ListenButton parts={[text]} testId="vm-listen" />
      <span className="lx-t-support text-muted">{t('vmSenseAsk', { w: head })}</span>
    </div>
  );
  // Dauer misst die Runde selbst (seit die Karte erschien).
  const pick = (i: number) => run.senseChoose(i, undefined, companionOpenedSince(shownAt.current));
  const tip = view.k === 'card' && view.tip;
  // Tipp: ab drei Möglichkeiten wird eine falsche grau; bei zweien stünde sonst die Lösung da – dann hilft die englische Erklärung der gemeinten Bedeutung.
  const out = wrongOut(sc.options.length, sc.right);
  const tipDef = out === null ? (sc.defs[sc.right] ?? '') : '';
  const secondary: ShellSecondary[] = band
    ? []
    : [
        ...(!tip && (out !== null || tipDef) ? [{ id: 'hint', label: t('vmBtnTip'), onClick: () => run.tip(), testId: 'vm-tip-btn', variant: 'quiet' } as const] : []),
        { id: 'dontKnow', label: t('vmBtnDunno'), onClick: () => pick(PICK_DUNNO), testId: 'vm-dunno', variant: 'quiet' },
      ];
  const answer = <Choices options={sc.options} chosen={chosen !== null && chosen >= 0 ? chosen : null} correct={band ? sc.right : null} revealed={!!band} onPick={pick} muted={tip && out !== null ? [out] : []} lang="de" label={t('vmSenseLabel', { w: head })} testId="vm-sense-choices" />;
  const why = band ? whyText(t, band.band.why) : null;
  // Englische Kurzdefinition der gemeinten Bedeutung (eigens, `lang="en"`) und – wenn gespeichert – der Satz auf Deutsch.
  const def = sc.defs[sc.right] ?? '';
  const next = band ? `${t('vmSenseNext')} ${nextText(t, band.band.next, dateShort)}` : null;
  return (
    <div data-testid="vm-sense" data-state={band ? (ok ? 'ok' : 'wrong') : 'open'}>
      <ExerciseShell
        meta={{ ex: 'vm:sense', id: `sense:${view.card.path}`, kind: 'word' }}
        status={{ area: 'words', state: null, kindLabel: t(view.task.planned ? 'vmKindReview' : 'vmKindPractice') }}
        task={{ text: t('vmTask_sense'), purpose: t('vmWozu_sense'), open: false }}
        prompt={prompt}
        answer={
          <div className="flex flex-col gap-3">
            {answer}
            {tip ? (
              <p className="lx-t-support m-0 text-muted" data-testid="vm-tip">
                {out !== null ? (
                  t('vmTipOut')
                ) : (
                  <>
                    {t('vmTipDef')} <span lang="en">{tipDef}</span>
                  </>
                )}
              </p>
            ) : null}
          </div>
        }
        secondary={secondary}
        primary={{ label: t('vmSenseGo'), onClick: () => run.next(), testId: 'vm-next', disabled: !band, arrow: true }}
        feedback={
          band
            ? {
                verdict: ok ? 'ok' : band.check.outcome === 'dunno' ? 'dontKnow' : 'wrong',
                title: ok ? t('vmSenseOkTitle') : t('vmSenseWrongTitle'),
                nextIn: next,
                depth: 'min',
                choice: { you: chosen !== null && chosen >= 0 ? (LETTERS[chosen] ?? null) : null, right: LETTERS[sc.right] ?? 'A', text: sc.options[sc.right] ?? '' },
                why: why ? (
                  <div className="flex flex-col gap-1.5">
                    <p className="lx-t-support m-0" data-testid="vm-why">
                      {why ? keepHyphens(why) : why}
                    </p>
                    {def && (
                      <p className="lx-t-support m-0 text-muted" data-testid="vm-sense-def">
                        {t('vmSenseDef')}: <span lang="en">{def}</span>
                      </p>
                    )}
                    {text ? <SentenceDe key={text} en={text} de={view.card.sentence?.sent.de ?? null} /> : null}
                  </div>
                ) : null,
                tutor: !ok && band.given ? choiceTutor(view.card, band.given, view.n, null, why) : null,
              }
            : null
        }
        side={band ? <WordSide card={view.card} partners={band.band.partners} more={run.wordMore(view.card)} /> : null}
        sideFold
        keysHint={null}
        choiceCount={sc.options.length}
      />
    </div>
  );
}
