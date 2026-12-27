import { explainTerms, termExplainer } from '../../domain/grammar/terms';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { exampleSpans, patternsOf } from '../../domain/grammar/patterns';
import type { Pattern, TopicPatterns } from '../../domain/grammar/patternTypes';
import { examplesFor, ruleOf } from '../../domain/grammar/rules';
import { EnglishText } from '../../engine/EnglishText';
import { useT } from '../../i18n';
import { useSplitLayout } from '../../platform/input';
import { ActionBar, PrimaryAction } from '../../ui/ActionBar';
import { scrollCardToTop } from '../../ui/exercise';
import { useSwipeLeft } from '../../engine/swipe';
import { topicName } from './topicUi';
import { filmFor } from '../../domain/c1/anim';
import { FilmLauncher } from '../c1/film/FilmLauncher';

// Einführung eines neuen Musters (Lernplattform 2.0 §5.3, Schritt 2): kurze Karten vor den Aufgaben. Handy: je Muster drei wischbare
// Karten mit höchstens 35 Wörtern – ① Alltag und Verständnisfrage (CCQ) zum Antippen, ② Formel und „So entscheidest du“, ③ typischer
// Fehler mit deutscher Ursache. Laptop: eine zweispaltige Karte je Muster. Die Schrittleiste ①–⑤ entfällt. Schreibt nichts: Eingeführt ist
// ein Muster ab der ersten Antwort (`pats[id].i`). Themen ohne Musterdatei zeigen wie bisher eine einzelne Regelkarte.
// Relaunch Teil 1c, D3 V-UEBUNG (Vorschau H5 `explain`, screens.js:375–427): Blockzeile „Grammatik · …“, Thema als große Überschrift,
// Karten mit Kleinüberschrift, typischer Fehler als Gegenüberstellung ✕/✓, Seitenpunkte (`pagedots`). Inhalte nur aus vorhandenen Feldern;
// Kontrast Deutsch→Englisch und Mustertabelle kommen mit F2 (stufe1c-plan §1.4).

type CardKind = 'context' | 'formula' | 'trap';
type Card = { pat: Pattern; kind: CardKind; first: boolean };

function cardsFor(tp: TopicPatterns, ids: readonly string[], split: boolean): Card[] {
  const pats = ids.map((id) => tp.patterns.find((p) => p.id === id)).filter((p): p is Pattern => !!p);
  const out: Card[] = [];
  pats.forEach((pat, i) => {
    if (split) out.push({ pat, kind: 'context', first: i === 0 });
    else for (const kind of ['context', 'formula', 'trap'] as const) out.push({ pat, kind, first: i === 0 });
  });
  return out;
}

export function IntroFlow({ topic, pats, fresh, onGo, kurzMiss = false }: { topic: string; pats: readonly string[]; fresh: boolean; onGo: () => void; kurzMiss?: boolean }) {
  const { t, lang } = useT();
  const split = useSplitLayout();
  const tp = patternsOf(topic);
  const [idx, setIdx] = useState(0);
  const cards = tp && pats.length ? cardsFor(tp, pats, split) : [];
  const total = cards.length;
  const last = idx >= total - 1;
  // Wischen nach links = weiter (nur Finger, Knopf und Tastatur bleiben der Hauptweg).
  useSwipeLeft(() => (last ? undefined : setIdx((i) => i + 1)), !split && !last && total > 0);
  // UX-Nachprüfung Politur W2: beim Weiterblättern beginnt die nächste Karte oben (wie der Kartenwechsel im Übungsgerüst) – vorher blieb der
  // Bildlauf stehen, und die neue Karte startete mitten im Inhalt.
  const box = useRef<HTMLElement | null>(null);
  const shownIdx = useRef(idx);
  useLayoutEffect(() => {
    if (shownIdx.current === idx) return;
    shownIdx.current = idx;
    scrollCardToTop(box.current);
  }, [idx]);
  if (!tp || !cards.length) return <LegacyCard topic={topic} onGo={onGo} />;
  const card = cards[Math.min(idx, total - 1)] as Card;
  const go = () => {
    if (!last) return setIdx((i) => i + 1);
    // O3b: die erste Frage beginnt oben, auch wenn die lange Regelkarte gescrollt war.
    scrollCardToTop(box.current);
    onGo();
  };
  // O4: jede Karte erklärt ihre Fachwörter selbst (Klammer beim ersten Vorkommen).
  const ex = termExplainer(lang);
  const pick = (b: { de: string; en: string }): string => ex(lang === 'de' ? b.de : b.en);
  // UX-Prüfung W4: EIN sichtbarer Zähler – der Kopf zählt die Runde; die Kartenpunkte stehen ohne Text (Zahl nur für Vorleseprogramme).
  const eyebrow = t(fresh ? 'gxIntroEyebrowNew' : 'gxIntroEyebrowNext');

  return (
    <article ref={box} className="lx-glass lx-exercise flex flex-col gap-6" data-kern="" data-testid="intro-flow" data-topic={topic} data-card={idx}>
      <header className="flex flex-col gap-2">
        <IntroLine label={eyebrow} />
        <h2 className="lx-vu-h5-q" data-testid="task">
          {topicName(topic, lang)}
        </h2>
        <p className="lx-t-support m-0 text-muted">{t('gxIntroTask')}</p>
        {kurzMiss && (
          <p className="lx-t-support" data-testid="intro-kurz-miss">
            {t('pxPlSkipMiss')}
          </p>
        )}
      </header>
      {split ? <SplitCard pat={card.pat} tp={tp} first={card.first} pick={pick} /> : <OneCard card={card} tp={tp} pick={pick} />}
      <div className="lx-vu-pagedots" role="img" aria-label={t('gxIntroCardOf', { n: idx + 1, total })} data-testid="intro-dots">
        {cards.map((_, i) => (
          <i key={i} data-on={i === idx || undefined} />
        ))}
      </div>
      <ActionBar stateKey={`intro-${idx}`} placement={split ? 'column' : 'fixed'}>
        <PrimaryAction iconAfter="arrowRight" onClick={go} testId={last ? 'mini-go' : 'intro-next'}>
          {t(last ? 'gxIntroGo' : 'gxIntroNext')}
        </PrimaryAction>
      </ActionBar>
    </article>
  );
}

const src = (topic: string) => ({ area: 'trainer' as const, source: `grammar/${topic}` });

/** Blockzeile der Einführung (Vorschau `blockline`: „● Grammatik · Erklärung“). */
function IntroLine({ label }: { label: string }) {
  const { t } = useT();
  return (
    <p className="lx-vu-blockline" data-testid="intro-line">
      <span>{t('vuAreaGrammar')}</span>
      <span className="lx-vu-sep">{label}</span>
    </p>
  );
}

/** Verständnisfrage (CCQ): die Antwort bleibt verdeckt, bis Emrah „Ja“ oder „Nein“ antippt. */
function Ccq({ q, s, a, topic }: { q: { de: string; en: string }; s: string; a: boolean; topic: string }) {
  const { t, lang } = useT();
  const [pick, setPick] = useState<boolean | null>(null);
  return (
    <div className="lx-inset flex flex-col gap-2" data-testid="intro-ccq">
      <EnglishText as="p" className="lx-t-support" text={s} {...src(topic)} />
      <p className="lx-t-support font-semibold" lang={lang}>
        {explainTerms(lang === 'de' ? q.de : q.en, lang)}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {([true, false] as const).map((v) => (
          <button
            key={String(v)}
            type="button"
            className="lx-choice min-h-11 min-w-20 justify-center"
            data-state={pick === null ? 'idle' : v === a ? (pick === a ? 'correct' : 'answer') : v === pick ? 'wrong' : 'dim'}
            disabled={pick !== null}
            onClick={() => setPick(v)}
            data-testid="intro-ccq-answer"
          >
            {t(v ? 'gxIntroYes' : 'gxIntroNo')}
          </button>
        ))}
        {pick !== null && (
          <span className="lx-t-support" role="status" data-testid="intro-ccq-result">
            {pick === a ? t('gxIntroRight') : t('gxIntroWrong')}
          </span>
        )}
      </div>
    </div>
  );
}

function ContextBlock({ pat, tp, pick }: { pat: Pattern; tp: TopicPatterns; pick: (b: { de: string; en: string }) => string }) {
  const { t, lang } = useT();
  const ex = pat.ex.find((e) => e.ctx === 'mail' || e.ctx === 'meeting') ?? pat.ex[0];
  return (
    <div className="flex flex-col gap-3" data-testid="intro-context">
      <p className="lx-vu-lbl">{t('gxIntroContext')}</p>
      {/* Heißt das Muster wie das Thema, steht der Name schon als Überschrift da. */}
      {pat.name[lang] !== topicName(tp.topic, lang) && (
        <p className="lx-t-prompt">
          <span className="font-semibold">{pick(pat.name)}</span>
        </p>
      )}
      {pat.say && (
        <p className="lx-t-support m-0" lang={lang} data-testid="intro-say">
          {pat.say[lang]}
        </p>
      )}
      {ex && (
        <div className="flex flex-col gap-0.5">
          <EnglishText as="p" className="lx-t-prompt" text={ex.en} {...src(tp.topic)} highlights={exampleSpans(ex.en, ex.mark)} />
          {ex.de && (
            <span className="lx-t-meta text-muted" lang="de">
              {ex.de}
            </span>
          )}
        </div>
      )}
      {pat.ccq.slice(0, 2).map((c) => (
        <Ccq key={c.s + c.q.de} q={c.q} s={c.s} a={c.a} topic={tp.topic} />
      ))}
      <FilmLauncher film={filmFor(tp.topic, pat.id)} />
    </div>
  );
}

function FormulaBlock({ pat, tp, first, pick }: { pat: Pattern; tp: TopicPatterns; first: boolean; pick: (b: { de: string; en: string }) => string }) {
  const { t, lang } = useT();
  const decide = lang === 'de' ? tp.decide.de : tp.decide.en;
  return (
    <div className="flex flex-col gap-3" data-testid="intro-formula">
      <p className="lx-vu-lbl">{t('gxIntroFormula')}</p>
      <span className="lx-vu-formula lx-t-prompt" lang="en" data-testid="pattern-formula">
        {pick(pat.form)}
      </span>
      <p className="lx-t-support" lang={lang}>
        {pick(pat.use)}
      </p>
      {first && decide.length > 0 && (
        <div className="flex flex-col gap-1" data-testid="intro-decide">
          <p className="lx-vu-lbl">{t('gxIntroDecide')}</p>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 lx-t-support" lang={lang}>
            {decide.slice(0, 2).map((d) => pick({ de: d, en: d })).map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function TrapBlock({ pat, tp, pick }: { pat: Pattern; tp: TopicPatterns; pick: (b: { de: string; en: string }) => string }) {
  const { t, lang } = useT();
  return (
    <div className="flex flex-col gap-3" data-testid="intro-trap">
      <p className="lx-vu-lbl">{t('gxIntroTrap')}</p>
      <div className="lx-vu-contrast" lang="en">
        <span className="lx-vu-contrast-k" data-k="bad" aria-hidden="true">
          ✕
        </span>
        <span className="lx-vu-contrast-no lx-diff-off">
          <span className="sr-only">{t('exVerdictWrong')}: </span>
          {pat.trap.bad}
        </span>
        <span className="lx-vu-contrast-k" data-k="ok" aria-hidden="true">
          ✓
        </span>
        <span className="font-semibold">
          <span className="sr-only">{t('exCmpExpected')}: </span>
          <EnglishText as="span" text={pat.trap.good} {...src(tp.topic)} />
        </span>
      </div>
      <p className="lx-t-support text-muted" lang={lang}>
        {pick(pat.trap.cause)}
      </p>
    </div>
  );
}

function OneCard({ card, tp, pick }: { card: Card; tp: TopicPatterns; pick: (b: { de: string; en: string }) => string }) {
  const body: ReactNode = card.kind === 'context' ? <ContextBlock pat={card.pat} tp={tp} pick={pick} /> : card.kind === 'formula' ? <FormulaBlock pat={card.pat} tp={tp} first={card.first} pick={pick} /> : <TrapBlock pat={card.pat} tp={tp} pick={pick} />;
  return (
    <section className="lx-vu-card" data-testid="intro-card" data-kind={card.kind}>
      {body}
    </section>
  );
}

function SplitCard({ pat, tp, first, pick }: { pat: Pattern; tp: TopicPatterns; first: boolean; pick: (b: { de: string; en: string }) => string }) {
  return (
    <section className="lx-vu-card grid grid-cols-2 gap-6" data-testid="intro-card" data-kind="split">
      <ContextBlock pat={pat} tp={tp} pick={pick} />
      <div className="flex flex-col gap-6">
        <FormulaBlock pat={pat} tp={tp} first={first} pick={pick} />
        <TrapBlock pat={pat} tp={tp} pick={pick} />
      </div>
    </section>
  );
}

/** Thema ohne Musterdatei: eine Regelkarte wie bisher (Regel, Kontrast, Beispiele, Falle). */
function LegacyCard({ topic, onGo }: { topic: string; onGo: () => void }) {
  const { t, lang } = useT();
  const rule = ruleOf(topic, lang);
  const trap = rule?.traps[0] ?? null;
  const examples = examplesFor(topic, { max: 3 });
  const why = trap?.why || rule?.why || '';
  return (
    <article className="lx-glass lx-exercise flex flex-col gap-6" data-kern="" data-testid="intro-flow" data-topic={topic} data-legacy="">
      <header className="flex flex-col gap-2">
        <IntroLine label={t('nbLernenMiniEyebrow')} />
        <h2 className="lx-vu-h5-q" data-testid="task">
          {topicName(topic, lang)}
        </h2>
        <p className="lx-t-support text-muted">{t('gxIntroTask')}</p>
      </header>
      <section className="lx-vu-card" data-testid="intro-card">
        {rule?.core && (
          <p className="lx-t-prompt" lang={lang}>
            {explainTerms(rule.core, lang)}
          </p>
        )}
        {rule?.contrast && (
          <p className="lx-t-support text-muted" lang={lang}>
            {explainTerms(rule.contrast, lang)}
          </p>
        )}
        {examples.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {examples.map((ex) => (
              <li key={ex}>
                <EnglishText as="span" className="lx-t-support" text={ex} {...src(topic)} />
              </li>
            ))}
          </ul>
        )}
        {trap && (
          <p className="lx-t-support flex flex-col gap-0.5" data-testid="mini-trap">
            <span className="lx-diff-off" lang="en">
              ✕ {trap.bad}
            </span>
            <EnglishText as="span" className="font-semibold text-ok-text" text={`✓ ${trap.good}`} {...src(topic)} />
            {why && (
              <span className="text-muted" lang={lang} data-testid="mini-why">
                {explainTerms(why, lang)}
              </span>
            )}
          </p>
        )}
      </section>
      <ActionBar stateKey="intro-legacy">
        <PrimaryAction iconAfter="arrowRight" onClick={onGo} testId="mini-go">
          {t('gxIntroGo')}
        </PrimaryAction>
      </ActionBar>
    </article>
  );
}
