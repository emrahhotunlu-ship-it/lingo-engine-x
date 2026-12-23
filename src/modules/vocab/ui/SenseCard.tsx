import { Choices, ExerciseShell, SpeakButton, useT, keepHyphens } from '../sharedUi';
import type { LearnRun, LearnView } from './learnRun';
import { nextText, whyText } from './LearnCard';

// Mehrere Bedeutungen je Wort (Emrah 30.11.2026, S4): „Welche Bedeutung ist hier gemeint?“ – der Satz mit dem Wort (markiert, nicht verdeckt),
// darunter die deutschen Bedeutungen der eingeführten Geschwister. Eine Verstehen-Abfrage in der normalen Wiederholung (gelegentlich, ab Stufe 3),
// gebucht als „Bedeutung“ (höchstens „Gut“). Pflichtfragen (Kap. 2 Nr. 4): Was tun (Aufgabe), wozu (ⓘ), was hatte ich / was ist richtig
// (Auswahl + Lösungszeile), warum (englische Kurzdefinition der gemeinten Bedeutung, bei falsch auch der gewählten) – auch bei richtig.
// Gleiche Übungsfläche wie die Auswahl nach der Einführung (PickCard): Kartenrahmen, Rückmeldekarte, Hauptknopf in voller Größe.

const LETTERS = ['A', 'B', 'C', 'D'] as const;
type View = Extract<LearnView, { k: 'card' | 'band' }>;

export function SenseCard({ view, run }: { view: View; run: LearnRun }) {
  const { t, dateShort } = useT();
  const sc = view.card.sense;
  if (!sc) return null;
  const band = view.k === 'band' ? view : null;
  const chosen = band ? sc.options.indexOf(band.given) : null;
  const ok = band ? band.check.outcome === 'ok' : false;
  const head = view.card.answer || view.card.head;
  const segs = view.card.sentence?.gap.segs ?? [];
  const prompt = (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-lg leading-relaxed" lang="en" data-testid="vm-sense-sentence">
        {segs.map((s, i) => (s.t === 'gap' ? <b key={i}>{s.s}</b> : <span key={i}>{s.s}</span>))}
      </p>
      <div className="flex items-center gap-2">
        <span className="lx-t-support text-muted">{t('vmSenseAsk', { w: head })}</span>
        <SpeakButton text={segs.map((s) => s.s).join('')} testId="vm-sense-speak" />
      </div>
    </div>
  );
  // Dauer misst die Runde selbst (seit die Karte erschien).
  const pick = (i: number) => run.senseChoose(i);
  const answer = <Choices options={sc.options} chosen={chosen !== null && chosen >= 0 ? chosen : null} correct={band ? sc.right : null} revealed={!!band} onPick={pick} lang="de" label={t('vmSenseLabel', { w: head })} testId="vm-sense-choices" />;
  const why = band ? whyText(t, band.band.why) : null;
  // Englische Kurzdefinition der gemeinten Bedeutung (eigens, `lang="en"`) und – wenn gespeichert – der Satz auf Deutsch.
  const def = sc.defs[sc.right] ?? '';
  const sentDe = view.card.sentence?.sent.de ?? null;
  const sub = band ? `${t('vmSenseNext')} ${nextText(t, band.band.next, dateShort)}` : null;
  return (
    <div data-testid="vm-sense" data-state={band ? (ok ? 'ok' : 'wrong') : 'open'}>
      <ExerciseShell
        meta={{ ex: 'vm:sense', id: `sense:${view.card.path}`, kind: 'word' }}
        status={{ area: 'words', state: null, kindLabel: t(view.task.planned ? 'vmKindReview' : 'vmKindPractice') }}
        task={{ text: t('vmTask_sense'), purpose: t('vmWozu_sense'), open: false }}
        prompt={prompt}
        answer={answer}
        primary={{ label: t('vmSenseGo'), onClick: () => run.next(), testId: 'vm-next', disabled: !band, arrow: true }}
        feedback={
          band
            ? {
                verdict: ok ? 'ok' : 'wrong',
                title: ok ? t('vmSenseOkTitle') : t('vmSenseWrongTitle'),
                sub,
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
                    {sentDe && (
                      <p className="lx-t-support m-0 text-muted" lang="de" data-testid="vm-sense-de">
                        {sentDe}
                      </p>
                    )}
                  </div>
                ) : null,
              }
            : null
        }
        keysHint={null}
        choiceCount={sc.options.length}
      />
    </div>
  );
}
