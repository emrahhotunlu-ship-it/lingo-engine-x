import { useEffect, useMemo, useRef, useState } from 'react';
import { useAiAvailable } from '../../../ai/scope';
import { ipaOf } from '../../../domain/lexicon/pron';
import { meaningOf } from '../../../domain/srs/cards';
import { wordStatus } from '../../../domain/tutor/learnerWords';
import { useClock } from '../../../app/clock';
import { statusDetail } from '../statusText';
import { cardExamples, wantsEnrichment } from '../../../domain/srs/examples';
import { cueMeaning } from '../../../domain/srs/exercise';
import { explainWord, registerOf } from '../../../domain/srs/explainWord';
import { posKey } from '../../../domain/srs/explain';
import { flipSuggest, formatInterval, seenOn, wordCount } from '../../../domain/srs/flip';
import type { Exercise, Grade } from '../../../domain/srs/types';
import { isPhraseCard } from '../../../domain/srs/vocabList';
import { EnglishText } from '../../../engine/EnglishText';
import { useInputProfile } from '../../../platform/input';
import { useCompanionSee } from '../../companion/seeing';
import { useHiddenInput } from '../../../engine/HiddenInput';
import { SpeakButton } from '../../../engine/SpeakButton';
import { useCardSwipe } from '../../../engine/cardSwipe';
import { useHotkeys } from '../../../engine/useHotkeys';
import { useT, type MessageKey } from '../../../i18n';
import { ExerciseShell, Explanation, Examples } from '../../../ui/exercise';
import { GradeButtons } from '../../../ui/GradeButtons';
import { StackBehind } from '../../../ui/CardStack';
import { nextT } from '../../progress/persist';
import { useDecks } from '../decksStore';
import { WordExtras } from '../WordExtras';
import { requestExamples, useExamples } from '../examples';
import { commitAnswer, flipIntervals, prepareNext, useSession, type FirstKind } from '../session';

// Anki „Aufdecken“ (anki-regeln.md, architektur.md §4.1, Optik wie Prototyp v1):
// Vorderseite Deutsch → Englisch: Bedeutung + Ursprungssatz mit Lücke (Platzhalter je Buchstabe),
// kein ▶. Englisch → Deutsch: Wort + Satz. Tippen, Leertaste oder Enter deckt auf. Rückseite immer
// voll (Lösung im Satz, Wortart, Verbindungen, Beispiele, ▶ und Lautschrift; jedes Wort antippbar).
// Darunter 4 Knöpfe (bzw. 2) mit Intervall, der Vorschlag aus der Denkzeit ist hervorgehoben.
// Wischen links = Nochmal, rechts = Vorschlag; Tasten 1–4. Der Zeitstempel `t` wird beim Aufdecken
// reserviert – Vorschau und Speichern rechnen mit demselben `t` (§4.3).

const GRADE_KEY: Record<Grade, MessageKey> = { 1: 'nbWsGrade1', 2: 'nbWsGrade2', 3: 'nbWsGrade3', 4: 'nbWsGrade4' };

// Feste leere Referenz statt `?? []` im Selektor: ein neues Array bei jedem Aufruf lässt
// `useSyncExternalStore` (in zustand) denken, der Schnappschuss habe sich geändert, und rendert
// endlos neu (React-Fehler #185, Befund beim Bauen dieser Änderung).
const NO_EXAMPLES: readonly { en: string; t: number }[] = [];

/** Denkzeit bis jetzt (außerhalb des Renderns aufgerufen). */
function thinkMs(start: number, hidden: number): number {
  const now = performance.now();
  return Math.max(0, now - (start || now) - hidden);
}

function idle(fn: () => void): void {
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(fn, { timeout: 400 });
  else window.setTimeout(fn, 60);
}

/** `behind` = noch kommende Karten (P54: höchstens zwei Kanten hinter der Vorderseite). */
export function FlipCard({ exercise, again = false, onDone, behind = 0 }: { exercise: Exercise; again?: boolean; onDone: (kind: FirstKind) => void; behind?: number }) {
  const { t, lang, dateShort } = useT();
  const api = useHiddenInput();
  const profile = useInputProfile();
  const ai = useAiAvailable();
  const day = useSession((s) => s.day);
  const strict = useSession((s) => s.strict);
  const twoButtons = useDecks((s) => s.decks.prefs.grades === 2);
  const e = exercise;
  const card = e.card;
  const dir = e.dir ?? 'de-en';
  const meaning = meaningOf(card, lang);
  const [shown, setShown] = useState<{ t: number; ms: number; suggest: 2 | 3 | 4; iv: Record<Grade, number> } | null>(null);
  const shownAt = useRef(0);
  const hiddenMs = useRef(0);
  const hiddenAt = useRef<number | null>(null);
  const wasHidden = useRef(false);
  const done = useRef(false);
  const [stat0] = useState(() => wordStatus(card, useClock.getState().now));
  const state0 = stat0.tier;

  // Denkzeit ab dem ersten Bild der Vorderseite; Zeit im Hintergrund zählt nicht (§2).
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      shownAt.current = performance.now();
    });
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        wasHidden.current = true;
        hiddenAt.current = performance.now();
      } else if (hiddenAt.current !== null) {
        hiddenMs.current += performance.now() - hiddenAt.current;
        hiddenAt.current = null;
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Der Start aus „Heute“ fokussiert am Laptop vorab das Lückenfeld; die Aufdeck-Karte hat keine Lücke, dort liefen Leertaste und Enter ins Leere.
  useEffect(() => api.blur(), [api]);

  const front = e.sentence?.sentence ?? null;
  const reveal = () => {
    if (shown) return;
    const ms = thinkMs(shownAt.current, hiddenMs.current);
    const suggest = flipSuggest({ revealMs: ms, phrase: isPhraseCard(card), frontWords: wordCount(front), seenToday: again || seenOn(card.doc, day), hidden: wasHidden.current, strict });
    const tt = nextT();
    setShown({ t: tt, ms: Math.round(ms), suggest, iv: flipIntervals(card, tt) });
    // Fehlt der Rückseite ein Beispielsatz (Befund 29.09.: Karte ohne Ursprungssatz, Kap. 15),
    // ergänzt Claude ihn einmal je Karte – genau wie beim Tippen (ExerciseView.tsx).
    if (ai && wantsEnrichment(card, e.sentence?.sentence ?? null, Date.now())) requestExamples(card);
    idle(prepareNext);
  };

  const grade = (g: Grade) => {
    if (!shown || done.current) return;
    done.current = true;
    const kind = commitAnswer({ grade: g, given: '', ms: shown.ms, ok: g > 1, t: shown.t });
    if (kind === 'typed') api.focusNow();
    else api.blur();
    onDone(kind);
  };

  const grades: Grade[] = twoButtons ? [1, shown?.suggest ?? 3] : [1, 2, 3, 4];
  useHotkeys(
    {
      enter: () => (shown ? grade(shown.suggest) : reveal()),
      digit: (n) => {
        if (!shown) return;
        if (twoButtons) {
          if (n === 1) grade(1);
          else if (n === 2) grade(shown.suggest);
        } else if (n >= 1 && n <= 4) grade(n as Grade);
      },
    },
    api.isInput,
  );
  // Leertaste deckt auf (Anki); nicht in Eingabefeldern und nicht, wenn ein Knopf den Fokus hat. Ein Hörer über alle Zeichnungen hinweg: ein mitten
  // im Tastendruck neu angehängter Hörer bekäme die Taste nicht mehr.
  const revealRef = useRef(reveal);
  useEffect(() => {
    revealRef.current = reveal;
  });
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== ' ' || ev.defaultPrevented || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const el = ev.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'BUTTON' || el.isContentEditable)) return;
      ev.preventDefault();
      revealRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // Wischen (nur Finger, nach dem Aufdecken): links = Nochmal, rechts = Vorschlag.
  const gradeRef = useRef(grade);
  const suggestRef = useRef<Grade | null>(null);
  useEffect(() => {
    gradeRef.current = grade;
    suggestRef.current = shown?.suggest ?? null;
  });
  // P54: auf der Karte folgt sie dem Finger (Achse rastet nach 10 px ein); die Entscheidung bleibt `classifySwipe` (`engine/cardSwipe.ts`).
  const rootRef = useRef<HTMLDivElement>(null);
  useCardSwipe(rootRef, {
    enabled: shown !== null,
    onLeft: () => gradeRef.current(1),
    onRight: () => {
      if (suggestRef.current !== null) gradeRef.current(suggestRef.current);
    },
  });

  // „Sieht gerade“: die Karte beim Namen nennen. Vor dem Aufdecken nur die Vorderseite (bei Deutsch → Englisch ist das Wort die Lösung und bleibt verdeckt).
  const frontText = (dir === 'de-en' ? cueMeaning(card, meaning) : card.word) ?? card.word;
  useCompanionSee({
    area: 'trainer',
    label: `${t('cmpSeeTrainer')} · ${shown ? card.word : frontText}`.slice(0, 60),
    phase: shown ? 'feedback' : 'question',
    detail: frontText,
    ...(shown ? { reveal: `Solution: ${card.word}` } : dir === 'de-en' ? { mask: [card.word, card.lemma] } : {}),
  });

  const src = { area: 'trainer' as const, source: card.path, title: card.word };
  const ctx = e.sentence ?? card.context;
  const pk = posKey(card.pos);
  const ipa = shown ? ipaOf(card.word) : null;
  const freshEntry = useExamples((s) => s.byCard[card.id]);
  const extras = freshEntry?.items ?? NO_EXAMPLES;
  const model = useMemo(
    () =>
      shown
        ? explainWord({ card, ex: 'flip', verdict: 'ok', given: '', check: { verdict: 'correct' }, lang, meaningShown: true, examples: cardExamples(card, null, extras).map((x) => ({ en: x.en, de: null, ctx: null })) })
        : null,
    [shown, card, lang, extras],
  );
  const reg = registerOf(card);
  // Eine Kartenfläche (`lx-flipface`, siehe `wrapCard`): Vorderseite = Frage groß in der Mitte, dezenter Hinweis unten;
  // nach dem Aufdecken schrumpft die Frage zur Zeile über der Trennlinie, die Rückseite steht in DERSELBEN Fläche.
  const tap = !shown ? (
    <p className="dz-flip-tap lx-t-meta m-0" aria-hidden="true">
      {t(profile === 'touch' ? 'nbWsFlipTap' : 'nbWsFlipClick')}
    </p>
  ) : null;
  const prompt =
    dir === 'de-en' ? (
      <div className="dz-flip">
        <div className="dz-flip-main">
          <p className="lx-t-title" lang={lang} data-testid="flip-front">
            {cueMeaning(card, meaning)}
          </p>
        </div>
        {tap}
        {!shown && <StackBehind n={behind} />}
      </div>
    ) : (
      <div className="dz-flip">
        <div className="dz-flip-main">
          <p className="lx-t-title" lang="en" data-testid="flip-front">
            {card.word}
          </p>
          {ctx && !shown && <EnglishText as="p" className="max-w-[34ch] text-muted" text={ctx.sentence} {...src} highlight={[ctx.start, ctx.end]} testId="flip-sentence" />}
        </div>
        {tap}
        {!shown && <StackBehind n={behind} />}
      </div>
    );
  const back = shown ? (
    <section className="lx-flipback flex flex-col gap-3 text-left" data-testid="flip-back" aria-live="polite">
      {/* Kopf (Design-Lead): Wort groß, Vorlesen und Lautschrift genau einmal; Wortart und Register stehen als Chips in der Erklärung darunter. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="lx-t-title" lang="en" data-testid="flip-answer">
          {card.word}
        </p>
        <SpeakButton text={card.word} testId="flip-listen" />
        {ipa && (
          <span className="lx-t-meta basis-full text-muted" lang="en" data-testid="flip-ipa">
            {ipa}
          </span>
        )}
      </div>
      {/* UX-Prüfung W5 (Kap. 15 „Karten ohne Ursprungssatz“): der Ursprungssatz mit gefüllter Lücke steht unter dem Wort. */}
      {ctx && (
        <EnglishText as="p" className="lx-t-support m-0 text-muted" text={ctx.sentence} {...src} highlight={[ctx.start, ctx.end]} testId="flip-origin" />
      )}
      {/* WL: Zeigt die Karte einen anderen Satz als den Ursprungssatz, steht der Ursprungssatz mit seiner Herkunft zusätzlich auf der Rückseite. */}
      {card.context && ctx && card.context.sentence !== ctx.sentence && (
        <p className="lx-t-meta m-0 text-subtle" data-testid="flip-origin-anchor">
          <span lang={lang}>{t('flipOriginLabel')}</span>{' '}
          <EnglishText as="span" text={card.context.sentence} {...src} highlight={[card.context.start, card.context.end]} />
        </p>
      )}
      {/* Die deutsche Bedeutung steht genau einmal: bei Deutsch → Englisch zeigt sie schon die Vorderseite. */}
      {dir === 'en-de' && meaning && (
        <p className="lx-t-body m-0" lang={lang}>
          {meaning}
        </p>
      )}
      {!model && (pk || reg) && (
        <p className="lx-t-meta m-0 text-muted">
          {pk && t(pk as MessageKey)}
          {pk && reg && ' · '}
          {reg && t(`wxReg_${reg}` as MessageKey)}
        </p>
      )}
      {model && <Explanation model={model} depth="min" learning={false} hideWord />}
      {model && model.examples.length > 0 && <Examples items={model.examples} open={0} />}
      <WordExtras card={card} open={false} lang={lang} extras={extras} part="more" />
    </section>
  ) : null;

  return (
    <div
      data-testid="flip"
      data-card={card.id}
      data-kind={card.kind}
      data-dir={dir}
      data-shown={shown ? '' : undefined}
      data-suggest={shown?.suggest}
      onClick={(ev) => {
        if (!shown && !(ev.target as HTMLElement).closest('button')) reveal();
      }}
    >
      <ExerciseShell
        meta={{ ex: 'flip', id: card.id, stage: card.stage, kind: card.kind }}
        // UX-Prüfung W5: keine Seitenkarte rechts bei Anki; Tastaturhinweis passend zur Seite (Rückseite: Enter = Vorschlag, 1–4 = selbst).
        // eslint-disable-next-line no-restricted-syntax -- Gerüst-Eigenschaft „gestapelt“ (keine Layout-Animation)
        layout="stack"
        // UX-Prüfung W6: nur die Karte (Vorder- und Rückseite) folgt dem Finger, Kopf, Aufgabe und Bewertungsleiste bleiben stehen.
        wrapCard={(c) => (
          <div
            ref={rootRef}
            className="lx-swipe-card flex flex-col gap-4"
            // Beschriftung der Färbung beim Wischen (CSS `attr()`, kein zweiter Text im Baum).
            data-swipe-left={shown ? t('nbWsGrade1') : undefined}
            data-swipe-right={shown ? t(GRADE_KEY[shown.suggest]) : undefined}
          >
            <div className="lx-flipface">{c}</div>
          </div>
        )}
        keysHint={shown ? t('trEnterHint') : null}
        status={{ area: 'words', state: state0, detail: statusDetail(stat0, t, dateShort), kindLabel: t('nbWsFlipKind'), badge: again ? t('trAgainBadge') : null }}
        task={{ text: t(dir === 'de-en' ? 'nbWsFlipTaskDeEn' : 'nbWsFlipTaskEnDe'), purpose: `${t('nbWsFlipInfo')} ${t('nbWsGradeInfo')}` }}
        prompt={prompt}
        answer={back}
        primary={{ label: t('nbWsFlipShow'), onClick: reveal, testId: 'flip-show' }}
        barOverride={
          shown ? (
            <GradeButtons
              options={grades.map((g, i) => ({ grade: g, label: twoButtons ? t(i === 0 ? 'nbWsGradeNo' : 'nbWsGradeYes') : t(GRADE_KEY[g]), interval: formatInterval(shown.iv[g], lang) }))}
              suggest={shown.suggest}
              onGrade={grade}
              label={t('nbWsGradesLabel')}
              note={`${t('nbWsSuggest', { grade: t(GRADE_KEY[shown.suggest]) })} · ${t('nbWsSwipeHint', { again: t('nbWsGrade1'), grade: t(GRADE_KEY[shown.suggest]) })}`}
            />
          ) : undefined
        }
      />
    </div>
  );
}
