import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  Button,
  ClaudeAskBox,
  dictLookup,
  Disclosure,
  EnglishText,
  ExerciseShell,
  GradeButtons,
  Icon,
  ipaOf,
  KineticGap,
  lookupOpenMs,
  maskOf,
  playGapTone,
  primeGapTone,
  planSpeech,
  planSpeechWanted,
  speak,
  stopSpeech,
  useHiddenInput,
  useHotkeys,
  useSpeakWaiting,
  useSpeech,
  usePrefetchSpeech,
  useClock,
  useT,
  type GapState,
  type MessageKey,
  type ShellFeedback,
  type ShellSecondary,
  toast,
  keepHyphens,
  TutorButton,
  SentenceDe,
  companionOpenedSince,
  inputProfile,
  tapLeadMs,
} from '../sharedUi';
import { addDays, dayKey } from '../shared';
import { type Band, type Line, type Next, partnersOf, type Why } from '../domain/band';
import { tipOf } from '../domain/card';
import { asksMeaning, audioOf, bareMeaning, baseAnswer, type CardModel, type IntroMeaning, isHear } from '../domain/flow';
import type { Reason } from '../domain/reason';
import type { Grade } from '../domain/types';
import type { FlipWhen, LearnRun, LearnView } from './learnRun';
import { HearButton, speakNewOn, useAutoSpeak, useSayAfter } from './hear';

// Wörter-Modul V3 Schritt 2b-2: eine Lernkarte und ihr Band (v3-bau.md §1–§3, Bilder s1-*). Die Karte rechnet nichts selbst: Prüfen, Wahl und
// Weiter gehen an die Steuerung (`learnRun.ts`). Feste Reihenfolge im Band: Urteil · Lösungszeile · Warum · Wortpartner · Kommt wieder · Knöpfe.

type CardView = Extract<LearnView, { k: 'card' }>;
type BandView = Extract<LearnView, { k: 'band' }>;
type T = ReturnType<typeof useT>['t'];

const TONE: Record<Band['tone'], ShellFeedback['verdict']> = { ok: 'ok', almost: 'near', no: 'wrong', info: 'dontKnow' };
const GAP: Record<Band['tone'], GapState> = { ok: 'correct', almost: 'near', no: 'wrong', info: 'wrong' };

/** Satz mit der (ersten) Lücke als Platz für das Eingabefeld; eine zweite Lücke (getrenntes Phrasal Verb) steht als Strich. */
function gapText(card: CardModel): { text: string; start: number; end: number } | null {
  const s = card.sentence;
  if (!s) return null;
  let text = '';
  let start = -1;
  let end = -1;
  for (const seg of s.gap.segs) {
    if (seg.t === 'gap' && start < 0) {
      start = text.length;
      text += seg.s;
      end = text.length;
    } else text += seg.t === 'gap' ? '_____' : seg.s;
  }
  return start < 0 ? null : { text, start, end };
}

/** Ganzer Satz mit markierter Stelle (Bedeutung abfragen, Band). */
function fullText(card: CardModel): { text: string; start: number; end: number } | null {
  const s = card.sentence;
  if (!s) return null;
  let text = '';
  let start = -1;
  let end = -1;
  for (const seg of s.gap.segs) {
    if (seg.t === 'gap' && start < 0) start = text.length;
    text += seg.s;
    if (seg.t === 'gap') end = text.length;
  }
  return start < 0 ? null : { text, start, end };
}

/**
 * Stimme 2.0: alles, was eine Karte vorlesen kann (Wort, Wort ohne „to“, ihr eigener Ton, der ganze Satz, die Satzteile vor dem Prüfen) –
 * damit es vorab gerechnet im Tonvorrat liegt, bevor Emrah tippt.
 */
export function cardSpeechTexts(card: CardModel, listenFirst: boolean): string[] {
  const all = [card.head, baseAnswer(card.head), audioOf(card), fullText(card)?.text, ...(listenFirst ? (gapParts(card) ?? []) : [])];
  return [...new Set(all.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim()))];
}

/** So viele Karten der Runde rechnet die Stimme höchstens vorab (die nächsten drei zuerst). */
const PLAN_CARDS = 40;
const PLAN_NEXT = 3;

/** „Satz vor dem Prüfen anhören“: die Teile zwischen den Lücken; jede Lücke wird beim Abspielen ein kurzer Ton. */
function gapParts(card: CardModel): string[] | null {
  const s = card.sentence;
  if (!s) return null;
  const out = [''];
  for (const seg of s.gap.segs) {
    if (seg.t === 'gap') out.push('');
    else out[out.length - 1] += seg.s;
  }
  return out.length > 1 ? out : null;
}

const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/** Satz vorlesen (S6b-3, Bild s2-13). `parts` mit mehr als einem Teil: zwischen den Teilen ein kurzer Ton statt des Lösungsworts. Ohne Stimme kein Knopf. */
/** `onSpent`: Vorlesezeit in ms; sie zählt nicht als Antwortzeit (learning-scientist S6b-3 Befund 2). */
export function ListenButton({ parts, testId, onSpent }: { parts: readonly string[]; testId: string; onSpent?: (ms: number) => void }) {
  const { t } = useT();
  const status = useSpeech((x) => x.status);
  const waiting = useSpeakWaiting(parts);
  usePrefetchSpeech(parts);
  const run = useRef(0);
  const mine = useRef(false);
  useEffect(
    () => () => {
      run.current += 1;
      if (mine.current) stopSpeech();
    },
    [],
  );
  if (status === 'unsupported' || status === 'novoice' || parts.every((p) => !p.trim())) return null;
  const play = async () => {
    primeGapTone();
    const id = ++run.current;
    mine.current = true;
    const start = performance.now();
    try {
      for (let i = 0; i < parts.length; i++) {
        if (i > 0) {
          playGapTone();
          await wait(450);
          if (run.current !== id) return;
        }
        const p = (parts[i] ?? '').trim();
        if (!p) continue;
        const r = await speak(p);
        if (r !== 'done' || run.current !== id) break;
      }
    } finally {
      onSpent?.(performance.now() - start);
      if (run.current === id) mine.current = false;
    }
  };
  return (
    <div>
      {/* ux-reviewer W7 Nr. 9: dieselbe Kapsel wie „Anhören“ beim Wort (vorher zwei Stile, am Monitor kaum sichtbar). */}
      <button type="button" className="lx-kspeak" onClick={() => void play()} data-testid={testId} data-parts={parts.length} aria-busy={waiting || undefined} data-voice-wait={waiting ? '' : undefined}>
        <Icon name="speaker" size={18} aria-hidden="true" />
        <span>{t('vmListen')}</span>
      </button>
    </div>
  );
}

function whenText(t: T, w: FlipWhen, today: string): string | undefined {
  if (w.k === 'soon') return t('vmIvlSoon');
  if (w.k === 'none') return undefined;
  if (w.day <= today) return t('vmIvlToday');
  if (w.day === addDays(today, 1)) return t('vmIvlTomorrow');
  const n = Math.round((Date.parse(`${w.day}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  return t('vmIvlDays', { n: String(n) });
}

function partnersNode(t: T, partners: Band['partners']): ReactNode {
  if (!partners.length) return null;
  return (
    <p className="lx-t-support text-muted" data-testid="vm-partners">
      <span className="text-subtle">{t('vmPartners')}: </span>
      {partners.map((p, i) => (
        <span key={p.p}>
          {i > 0 ? ' · ' : ''}
          <span lang="en">{p.p}</span>
          {p.de ? (
            <span className="text-subtle" lang="de">
              {' '}
              ({p.de})
            </span>
          ) : null}
        </span>
      ))}
    </p>
  );
}

/** Wort vorlesen (ein Knopf mit Lautsprecher, ohne Stimme unsichtbar). */
export function SpeakWord({ text, testId }: { text: string; testId: string }) {
  const { t } = useT();
  const status = useSpeech((x) => x.status);
  const waiting = useSpeakWaiting(text);
  usePrefetchSpeech(text);
  if (status === 'unsupported' || status === 'novoice' || !text) return null;
  return (
    <button
      type="button"
      className="lx-kspeak"
      onClick={() => void speak(text)}
      aria-label={t('kernListenWord', { word: text })}
      data-testid={testId}
      aria-busy={waiting || undefined}
      data-voice-wait={waiting ? '' : undefined}
    >
      <Icon name="speaker" size={18} aria-hidden="true" />
      <span>{t('kernListen')}</span>
    </button>
  );
}

/** Lautschrift · Wortart (Wendungen ohne Lautschrift). */
function ipaLine(t: T, card: CardModel): string | null {
  const ipa = card.path.startsWith('chunk/') ? null : ipaOf(card.head);
  const pos = card.path.startsWith('chunk/') ? t('pos_phrase') : card.pos ? t(`pos_${card.pos}` as MessageKey) : null;
  const parts = [ipa ? `/${ipa.replace(/^\/|\/$/g, '')}/` : null, pos].filter((x): x is string => !!x);
  return parts.length ? parts.join(' · ') : null;
}

/**
 * Einführungskarte (Kern, Emrah 03.11.2026 „neue Wörter immer mit Einführungskarte und Beispielsätzen“, Vorschau „Handy-Einfuehrung“):
 * eine reine Lernkarte ohne Eingabe – Wort groß mit Anhören, Lautschrift · Wortart, Bedeutung groß, englische Erklärung, Beispielsatz mit
 * markiertem Wort und Übersetzung, häufige Wortpartner. Abgefragt wird das Wort erst danach (Schritt A).
 */
function IntroTeach({ card, more }: { card: CardModel; more: WordMore }) {
  const { t } = useT();
  const senses = card.meanings && (card.meanings.length >= 2 || card.newSense) ? card.meanings : null;
  return (
    <div className="flex flex-col gap-4">
      {senses ? <IntroSenses card={card} meanings={senses} /> : <IntroOne card={card} />}
      {more.examples.length > 0 || more.alike.length > 0 ? (
        <Disclosure label={t('exMoreWord')} testId="vm-intro-more">
          <div className="lx-kintro" data-testid="vm-intro-more-body">
            <MoreToWord card={card} more={more} />
          </div>
        </Disclosure>
      ) : null}
      <AskWord card={card} examples={more.examples.length > 0} testId="vm-intro-ask" />
    </div>
  );
}

/** Schnellfragen an Claude zu diesem Wort – auf jeder Wortkarte dieselben (Emrah 28.12.2026). */
function AskWord({ card, examples, testId }: { card: CardModel; examples: boolean; testId: string }) {
  const { t } = useT();
  return <ClaudeAskBox key={card.path} task={card.head} after input={false} quick={[t('vmAskSimple'), t('vmAskWhen'), examples ? t('vmAskMemo') : t('vmAskExamples')]} testId={testId} />;
}

/** Gleichwertige Wendungen („Geht auch“) und weitere Beispielsätze. */
function MoreToWord({ card, more }: { card: CardModel; more: WordMore }) {
  const { t } = useT();
  return (
    <>
      {more.alike.length > 0 && (
        <div className="lx-kintro-sec" data-testid="vm-alike">
          <p className="lx-kintro-k">{t('vmIntroAlike')}</p>
          <p className="m-0" lang="en">
            {more.alike.join(' · ')}
          </p>
        </div>
      )}
      {more.examples.length > 0 && <MoreExamples examples={more.examples} card={card} />}
    </>
  );
}

/** Weitere Beispielsätze und gleichwertige Wendungen aus dem Wort-Dokument (`run.wordMore`). */
export type WordMore = { examples: readonly Example[]; alike: readonly string[] };
type Example = { en: string; de: string | null; mark: readonly [number, number] | null };

/** Weitere echte Beispielsätze mit markiertem Wort und Übersetzung (Lernkarte und Wortkarte). */
function MoreExamples({ examples, card }: { examples: readonly Example[]; card: CardModel }) {
  const { t } = useT();
  return (
    <div className="lx-kintro-sec" data-testid="vm-more-examples">
      <p className="lx-kintro-k">{t('kernMoreExamples')}</p>
      {examples.map((x) => (
        <div key={x.en} className="flex flex-col gap-0.5">
          <EnglishText as="p" className="m-0" text={x.en} area="trainer" source={card.path} title={card.head} highlight={x.mark} />
          {x.de ? (
            <p className="lx-kintro-tr" lang="de">
              {x.de}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/**
 * Einführung eines Worts mit mehreren Bedeutungen (Emrah 10.12.2026, Auswahlfenster nach dem Live-Kommentar zu „stroke“: „alle gleich lernen“):
 * oben das Wort mit Anhören und Lautschrift, darunter JEDE Bedeutung als eigener, gleich großer Block in Rangfolge – Nummer · Wortart, deutsche
 * Bedeutung groß, englische Kurzdefinition, Beispielsatz mit markierter Fundstelle und Übersetzung, typisches Muster, Wortpartner.
 */
function IntroSenses({ card, meanings }: { card: CardModel; meanings: readonly IntroMeaning[] }) {
  const { t } = useT();
  const ipa = card.path.startsWith('chunk/') ? null : ipaOf(card.head);
  return (
    <div className="lx-kintro" data-testid="vm-intro">
      <div className="lx-kintro-head" data-sheet-anchor="">
        <h2 className="lx-kword" lang="en" data-testid="vm-intro-word">
          {card.head}
        </h2>
        <SpeakWord text={card.head} testId="vm-intro-listen" />
      </div>
      {ipa && (
        <p className="lx-kintro-ipa" data-testid="vm-intro-ipa">
          /{ipa.replace(/^\/|\/$/g, '')}/
        </p>
      )}
      {card.newSense ? (
        // Lesekarte „Weitere Bedeutung“ (learning-scientist 10.12.2026, S1): eine Bedeutung, die Emrah hier noch nie gesehen hat, vor ihrer ersten Abfrage.
        <p className="lx-kintro-label m-0" data-testid="vm-intro-newsense">
          {t(meanings.length > 1 ? 'vmNewSenseHeadPl' : 'vmNewSenseHead')}
        </p>
      ) : null}
      <ol className="m-0 flex list-none flex-col gap-4 p-0" data-testid="vm-intro-senses" aria-label={t('vmIntroSensesLabel', { n: meanings.length })}>
        {meanings.map((m, k) => {
          const partners = partnersOf(m.col, 2);
          return (
            <li key={`${m.i}|${m.de}`} className="lx-kintro-sec flex flex-col gap-1.5" data-testid="vm-intro-sense" data-i={m.i}>
              <p className="lx-kintro-k m-0">
                {card.newSense ? '' : `${k + 1}`}
                {m.pos ? `${card.newSense ? '' : ' · '}${t(`pos_${m.pos}` as MessageKey)}` : ''}
              </p>
              <p className="lx-kintro-de m-0" lang="de" data-testid="vm-intro-sense-de">
                {m.de}
              </p>
              {m.def && (
                <p className="m-0" lang="en" data-testid="vm-intro-sense-def">
                  {m.def}
                </p>
              )}
              {m.ex && (
                <>
                  <EnglishText as="p" testId="vm-intro-sense-ex" text={m.ex} area="intro" source={card.path} title={card.head} highlight={m.mark} />
                  {m.exDe ? (
                    <p className="lx-kintro-tr" lang="de" data-testid="vm-intro-sense-tr">
                      {m.exDe}
                    </p>
                  ) : null}
                  <ListenButton parts={[m.ex]} testId={`vm-intro-sense-listen-${k}`} />
                </>
              )}
              {m.pat && (
                <p className="lx-t-support m-0 text-muted" data-testid="vm-intro-sense-pat">
                  {t('vmIntroSensePat')} <span lang="en">{m.pat}</span>
                </p>
              )}
              {partners.length > 0 && (
                <p className="lx-t-support m-0 text-muted" lang="en">
                  {partners.map((p) => p.p).join(' · ')}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Einführung eines Worts mit einer Bedeutung (Kern, 03.11.2026). */
function IntroOne({ card }: { card: CardModel }) {
  const { t, lang } = useT();
  const whole = fullText(card);
  const line = ipaLine(t, card);
  const partners = partnersOf(card.col, 3);
  return (
    <div className="lx-kintro" data-testid="vm-intro">
      <div className="lx-kintro-head">
        <h2 className="lx-kword" lang="en" data-testid="vm-intro-word">
          {card.head}
        </h2>
        <SpeakWord text={card.head} testId="vm-intro-listen" />
      </div>
      {line && (
        <p className="lx-kintro-ipa" data-testid="vm-intro-ipa">
          {line}
        </p>
      )}
      {card.de && (
        <p className="lx-kintro-de" lang="de" data-testid="vm-intro-de" data-sheet-anchor="">
          {card.de}
        </p>
      )}
      {card.def && (
        <div className="lx-kintro-sec" data-testid="vm-intro-def">
          <p className="lx-kintro-k">{t('kernInEnglish')}</p>
          <p className="m-0" lang="en">
            {card.def}
          </p>
        </div>
      )}
      {whole && (
        <div className="lx-kintro-sec" data-testid="vm-intro-example">
          <p className="lx-kintro-k">{t('kernInSentence')}</p>
          <EnglishText as="p" testId="vm-sentence" text={whole.text} area="intro" source={card.path} title={card.head} highlight={[whole.start, whole.end]} />
          {card.sentence?.sent.de ? (
            <p className="lx-kintro-tr" lang="de" data-testid="vm-intro-tr">
              {card.sentence.sent.de}
            </p>
          ) : null}
          <ListenButton parts={[whole.text]} testId="vm-listen" />
        </div>
      )}
      {card.traps?.length ? (
        <div className="lx-t-support text-muted" data-testid="vm-intro-trap">
          <span>{t('vmIntroTrap')}</span>
          {/* Die Hinweise sind fertige deutsche Sätze; auf Englisch steht nur das Wort (Kap. 10, Sprachtreue). */}
          {card.traps.map((x) => (
            <p key={x.w} className="m-0" lang={lang}>
              {lang === 'de' ? x.de : x.w}
            </p>
          ))}
        </div>
      ) : null}
      {partners.length > 0 && (
        <div className="lx-kintro-sec" data-testid="vm-intro-partners">
          <p className="lx-kintro-k">{t('kernOftenWith')}</p>
          <ul className="lx-kpairs">
            {partners.map((p) => (
              <li key={p.p}>
                <span lang="en">{p.p}</span>
                {p.de ? <span lang="de">{p.de}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Wortkarte neben dem Ergebnis (Kern, Vorschau: Monitor rechts, Handy darunter): Wort mit Anhören, Lautschrift · Wortart, Bedeutung,
 * englische Erklärung und Wortpartner – damit nach jeder Abfrage das ganze Wort im Blick ist, nicht nur die Lösung.
 * `bare` (Emrah 27.12.2026): das Wort steht schon groß als Lösung da – Anhören und Lautschrift sitzen dann dort, hier keine zweite große Zeile.
 */
export function WordSide({ card, bare = false, partners: fromCol, more }: { card: CardModel; bare?: boolean; partners: Band['partners']; more: WordMore }) {
  const { t } = useT();
  const line = ipaLine(t, card);
  // K5 / Großpaket W1 (05.11.2026): nur echte Wortpartner aus dem Wort-Dokument (`col`). `teach.colloc` ist die FALSCH-Liste einer Falle
  // (z. B. „hold a presentation“, `content/index.ts` aus `trap.wrong`) und darf nie als „Oft zusammen mit“ erscheinen.
  const partners = fromCol;
  return (
    <div className="lx-kwordcard" data-testid="vm-wordcard">
      <p className="lx-kintro-label">{t('kernTheWord')}</p>
      {!bare && (
        <div className="lx-kintro-head">
          <p className="lx-kword lx-kword-sm m-0" lang="en">
            {card.head}
          </p>
          <SpeakWord text={card.head} testId="vm-word-listen" />
        </div>
      )}
      {!bare && line && <p className="lx-kintro-ipa">{line}</p>}
      {card.de && (
        <p className="lx-kintro-de lx-kintro-de-sm" lang="de">
          {card.de}
        </p>
      )}
      {card.def && (
        <p className="lx-t-support m-0 text-muted" lang="en">
          {card.def}
        </p>
      )}
      <OtherSenses card={card} />
      {partners.length > 0 && (
        <div className="lx-kintro-sec" data-testid="vm-partners">
          <p className="lx-kintro-k">{t('kernOftenWith')}</p>
          <ul className="lx-kpairs">
            {partners.map((p) => (
              <li key={p.p}>
                <span lang="en">{p.p}</span>
                {p.de ? <span lang="de">{p.de}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* K5: ein bis zwei weitere echte Beispielsätze aus dem Wort-Dokument (ohne den Satz der Karte); ohne weitere Sätze entfällt der Teil.
          Emrah 28.12.2026 („immer gleich aufgebaut mit gleichen Funktionen“): auch, wenn das Wort heute noch einmal kommt, und immer mit „Frag Claude“. */}
      <MoreToWord card={card} more={more} />
      <div className="lx-kintro-sec">
        <AskWord card={card} examples={more.examples.length > 0} testId="vm-ask" />
      </div>
    </div>
  );
}

/**
 * Emrah 10.12.2026 („Gefragte groß + andere klein“): unter der GEFRAGTEN Bedeutung eine kleine Zeile mit den übrigen Bedeutungen des Worts. Nicht,
 * wenn die Lösung ohne Satz ohnehin alle nennt (Hören → Bedeutung, Probe).
 */
function OtherSenses({ card }: { card: CardModel }) {
  const { t } = useT();
  if (!card.otherSenses?.length || bareMeaning(card)) return null;
  return (
    <p className="lx-t-meta m-0 text-muted" data-testid="vm-other-senses">
      {t('vmOtherSenses')} <span lang="de">{card.otherSenses.join(' · ')}</span>
    </p>
  );
}

/** Nach einem Fehler einmal richtig nachtippen (Emrah 03.11.2026): „Weiter“ erst danach. Groß-/Kleinschreibung und Leerzeichen zählen nicht. */
const sameWord = (a: string, b: string): boolean => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

function Retype({ answer, field: ref, onDone, onEnter }: { answer: string; field: RefObject<HTMLInputElement | null>; onDone: (ok: boolean) => void; onEnter: () => void }) {
  const { t } = useT();
  const [v, setV] = useState('');
  const ok = sameWord(v, answer);
  useEffect(() => {
    // Großpaket T (Emrah 07.11.2026, Wahl „A“): am Touch-Gerät öffnet sich die Tastatur erst, wenn Emrah ins Feld tippt.
    if (inputProfile() === 'touch') return;
    ref.current?.focus({ preventScroll: true });
  }, [ref]);
  useEffect(() => {
    onDone(ok);
  }, [ok, onDone]);
  // Kern-Rest (03.11.2026, „Lösung beim Nachtippen verdecken“): sobald der erste Buchstabe steht, werden Lösung und Wortkarte unscharf –
  // aus dem Gedächtnis schreiben statt abschreiben (Abruf). Ist das Wort richtig oder das Feld wieder leer, wird alles wieder klar.
  const covering = v.length > 0 && !ok;
  useEffect(() => {
    const root = document.documentElement;
    if (covering) root.setAttribute('data-lx-retyping', '');
    else root.removeAttribute('data-lx-retyping');
    return () => root.removeAttribute('data-lx-retyping');
  }, [covering]);
  return (
    <label className="lx-kretype" data-testid="vm-retype" data-ok={ok ? '' : undefined}>
      <span className="lx-kintro-k">{t('kernRetype')}</span>
      <span className="lx-kretype-row">
        <input
          ref={ref}
          type="text"
          lang="en"
          value={v}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (ok) onEnter();
            }
          }}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="next"
          // Kein Kontakt-/Namensvorschlag von iOS (Emrah 04.11.2026), wie im Antwortfeld der Lücke.
          name="lx-retype"
          aria-autocomplete="none"
                placeholder={answer.replace(/\S/g, '·')}
          aria-label={t('kernRetypeLabel', { answer })}
          data-testid="vm-retype-input"
        />
        {ok ? (
          <span className="lx-kretype-ok" aria-hidden="true">
            ✓
          </span>
        ) : null}
      </span>
    </label>
  );
}

function taskKey(v: CardView | BandView): MessageKey {
  if (v.card.mode === 'flip') return 'vmTask_flip';
  if (v.kind === 'intro') return 'vmTask_intro';
  // „Kennst du es schon?“ fragt jedes neue Wort auf Englisch (28.12.2026).
  if (v.kind === 'probe') return v.task.why === 'check' ? 'vmTask_check' : 'vmTask_probe_say';
  if (v.card.form === 'contrast') return 'vmTask_contrast';
  if (v.card.form === 'family' && v.card.fam) return 'vmTask_family';
  if (v.card.mode === 'tone_mean') return 'vmTask_tone_mean';
  if (v.card.mode === 'listen') return 'vmTask_listen';
  // „Bedeutung“ ohne Satz (Textform von „Hören → Bedeutung“): nichts ist markiert, gefragt ist das Wort selbst.
  if (v.card.mode === 'meaning' && !v.card.sentence) return 'vmTask_meaning_bare';
  return v.card.mode === 'meaning' ? 'vmTask_meaning' : v.card.mode === 'nosent' ? 'vmTask_nosent' : v.card.firstLetters ? 'vmTask_gap_hint' : 'vmTask_gap';
}
const wozuKey = (k: MessageKey): MessageKey => k.replace('vmTask_', 'vmWozu_') as MessageKey;

/**
 * Art der Karte in der Statuszeile (K4, Emrah 04.11.2026): ein heute eingeführtes Wort heißt nie „Wiederholung“ – seine ersten Abfragen sind
 * „Erster Abruf“ / „Zweiter Abruf“, nach einem Fehler „Noch einmal“. „Wiederholung“ nur für ein geplantes Wort von früheren Tagen.
 */
function kindLabel(t: T, v: CardView | BandView, introToday: boolean, refreshed = false): string {
  if (v.k === 'card' && v.again) return t('vmKindIntroAgain');
  if (v.kind === 'intro') return t('vmKindNew');
  if (v.kind === 'probe') return t(v.task.why === 'check' ? 'vmAlCheck' : 'vmKindSay');
  if (v.card.form === 'contrast') return t(v.card.contrast?.ff ? 'vmKindContrastFf' : 'vmKindContrast');
  if (v.task.step === 1) return t('vmKindRecall1');
  if (v.task.step === 2) return t('vmKindRecall2');
  if (v.task.step === 3) return t('vmKindAgain');
  // Übernommenes Wort, eben mit der Karte „Dieses Wort kennst du schon“ aufgefrischt: die Abfrage danach heißt so, nie „Wiederholung“.
  if (refreshed) return t('vmKindAfterRefresh');
  if (introToday) return t(v.task.planned ? 'vmKindRecall1' : 'vmKindPractice');
  return t(v.task.planned ? 'vmKindReview' : 'vmKindPractice');
}

export function LearnCard({ view, run }: { view: CardView | BandView; run: LearnRun }) {
  // Je Karte frisch (Lücke, Messung); das Band behält die Eingabe der Karte.
  const key = `${view.task.path}|${view.kind}|${view.n}|${view.k === 'card' && view.teach ? 't' : ''}|${view.k === 'card' && view.again ? 'a' : ''}|${view.card.mode}`;
  return <CardInner key={key} view={view} run={run} />;
}

function CardInner({ view, run }: { view: CardView | BandView; run: LearnRun }) {
  const { t, lang, dateShort } = useT();
  const api = useHiddenInput();
  const today = useClock((s) => s.today);
  const card = view.card;
  const band = view.k === 'band' ? view : null;
  const typed = useRef('');
  const shownAt = useRef(0);
  const lookupAtStart = useRef(0);
  const firstKeyAt = useRef<number | null>(null);
  const firstKeyLookup = useRef(0);
  const listenMs = useRef(0);
  const firstKeyListen = useRef(0);
  const [hasInput, setHasInput] = useState(false);
  useEffect(() => {
    shownAt.current = performance.now();
    lookupAtStart.current = lookupOpenMs();
  }, []);
  // Politur P2 (E3 „Hören“): Bedeutung als Antwort (gelesen, gehört, Probe) und Hör-Karten.
  const meaningLike = asksMeaning(card.mode);
  const hear = isHear(card.mode);
  // Von selbst vorlesen: Einführung (Wort, dann Satz; Einstellung „Neue Wörter vorlesen“) und Hör-Karten (ihre Frage), je Karte einmal.
  const autoText = audioOf(card);
  const autoOn = view.k === 'card' && !!autoText && run.autoAudio() && (hear || speakNewOn());
  const autoKey = hear ? `hear|${card.path}|${view.n}|${card.mode}` : `intro|${card.path}|${run.dayOf()}`;
  useAutoSpeak(autoText, autoOn, autoKey, hear ? (ms) => (listenMs.current += ms) : undefined);
  // Nach der Antwort (auch nach dem Aufdecken im Anki-Modus) der ganze Satz mit der Lösung, ohne Satz das Wort.
  useSayAfter(run, fullText(card)?.text ?? card.head, !!band || (view.k === 'card' && !!view.flip), `${card.path}|${view.n}|${card.mode}`);
  // Ton der nächsten Karte vorab rechnen (einmal je Karte), damit er beim Erscheinen sofort spielt.
  const [upcoming] = useState(() => run.upcomingAudio());
  usePrefetchSpeech(upcoming ?? '');
  // Stimme 2.0: die nächsten Karten und der Rest der Runde (= heutiger Wörter-Plan) kommen in den Vorab-Plan; gerechnet wird nur im Leerlauf.
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (!planSpeechWanted('next')) return;
      const lf = run.listenFirst();
      const ahead = run.aheadCards(planSpeechWanted('later') ? PLAN_CARDS : PLAN_NEXT);
      planSpeech(ahead.slice(0, PLAN_NEXT).flatMap((c) => cardSpeechTexts(c, lf)), { prio: 'next' });
      planSpeech(ahead.slice(PLAN_NEXT).flatMap((c) => cardSpeechTexts(c, lf)), { prio: 'later' });
    }, 600);
    return () => window.clearTimeout(id);
  }, [run, card.path, view.n]);
  // Jede neue Karte ist sofort tippbereit (UX-Neuanfang 02.11.2026): der Cursor steht in der Lücke, auf jedem Gerät. Am Handy hält „Weiter“
  // die Tastatur offen (das Feld bleibt dasselbe und wird im Tipp selbst fokussiert); ohne Lücke (Anki-Karte) ruht das Feld. Einmal je Karte.
  const focused = useRef(false);
  const flipCard = card.mode === 'flip';
  // Einführungskarte (Kern): reine Lernkarte ohne Eingabe – die Tastatur bleibt zu, bis die Abfrage kommt.
  // Übernommenes Wort zum ersten Mal hier (K10): dieselbe Einführungskarte, nur zum Lesen, danach die eigentliche Abfrage.
  const teachCard = view.k === 'card' ? (view.teach ?? null) : null;
  const teaching = (view.kind === 'intro' || !!teachCard) && view.k === 'card';
  useEffect(() => {
    if (focused.current) return;
    focused.current = true;
    if (flipCard || teaching) api.blur();
    else api.focusNow();
  }, [api, flipCard, teaching]);

  const measure = () => {
    const now = performance.now();
    const ms = Math.max(0, Math.round(now - shownAt.current - (lookupOpenMs() - lookupAtStart.current) - listenMs.current));
    // Großpaket T: am Touch-Gerät zählt das Antippen der Lücke (bis 1,5 s) nicht als Zögern.
    const fk = Math.max(0, (firstKeyAt.current === null ? ms : Math.round(firstKeyAt.current - shownAt.current - firstKeyLookup.current - firstKeyListen.current)) - tapLeadMs(shownAt.current));
    return { ms, fk };
  };
  const check = (dunno = false) => {
    if (view.k !== 'card') return;
    run.check(dunno ? '' : typed.current, measure(), dunno, companionOpenedSince(shownAt.current));
  };
  const next = () => {
    run.next();
    api.focusNow();
  };
  // Anki-Modus (S6b-3): Aufdecken, dann Selbsturteil 1–4; gebucht wird sofort, ohne Band.
  const isFlip = card.mode === 'flip';
  const flip = view.k === 'card' ? (view.flip ?? null) : null;
  // Abstands-Deckel: Schwer/Gut/Leicht können denselben Termin ergeben; dann ehrlich sagen, warum (ux-reviewer S6c).
  const sameDay = flip
    ? new Set(flip.opts.filter((o) => o.g >= 2).map((o) => (o.when.k === 'day' ? o.when.day : o.when.k))).size === 1 && flip.opts.some((o) => o.g >= 2 && o.when.k === 'day')
    : false;
  const flipMeaningRule = !!flip?.why && flip.why.kind === 'rule' && (flip.why.key === 'vmWhyMeaning' || flip.why.key === 'vmWhyMeaningNoPos');
  const flipPos = flip?.why && flip.why.kind === 'rule' ? (flip.why.vars.pos ?? null) : null;
  const flipOpen = () => {
    if (view.k === 'card' && isFlip && !view.flip) run.flipOpen(measure());
  };
  const flipGrade = (g: Grade) => {
    if (!flip) return;
    run.flipGrade(g);
    api.focusNow();
  };
  const again = view.k === 'card' && !!view.again;
  // learning-scientist 10.12.2026 (K3): Wozu-Zeile bei mehreren Bedeutungen.
  const manySenses = (card.meanings?.length ?? 0) >= 2;
  const introGo = () => {
    if (!teaching) return;
    if (teachCard) run.teachSeen();
    else if (again) run.againSeen();
    else run.introSeen(measure());
    api.focusNow();
  };
  // Nach einem Fehler einmal richtig nachtippen (Emrah 03.11.2026): „Weiter“ erst danach. Nicht bei „Bedeutung“ (Antwort Deutsch), nicht
  // nach „Das wusste ich“/„Später prüfen“, nicht in Einführung und Probe (dort gibt es keinen Fehler).
  const [retyped, setRetyped] = useState(false);
  const retypeField = useRef<HTMLInputElement>(null);
  const needRetype = !!band && band.kind === 'answer' && band.band.tone !== 'ok' && !band.choice && !meaningLike && !isFlip;
  const blocked = needRetype && !retyped;
  const onEnter = () => (teaching ? introGo() : isFlip ? flipOpen() : band ? (blocked ? undefined : next()) : check());
  useHotkeys(
    {
      enter: onEnter,
      ...(flip
        ? {
            digit: (n: number) => {
              if (n >= 1 && n <= 4) flipGrade(n as Grade);
            },
          }
        : {}),
    },
    api.isInput,
  );

  const tip = view.k === 'card' && (view.tip || card.firstLetters);
  const typedGap = !meaningLike && !isFlip;
  const mask = typedGap && tip ? maskOf(card.answer, { firstLetter: true, perWord: true }) : null;
  const gapState: GapState = band ? GAP[band.band.tone] : 'input';
  const intro = view.kind === 'intro';
  const shown = band ? (band.given.trim() ? band.given : null) : null;
  // Karte ohne Satz: die Lösung steht allein und groß da. Ist sie das Stichwort selbst, wiederholt die Wortkarte es nicht (Emrah 27.12.2026).
  const headShown = !!band && band.kind !== 'intro' && card.mode === 'nosent' && sameWord(band.band.tone === 'ok' ? band.given : card.answer, card.head);
  // Bedeutung abfragen: die Lösung in der Lücke ist die deutsche Bedeutung.
  const reveal = band && band.band.tone !== 'ok' ? { solution: meaningLike ? card.de : card.answer, given: shown } : null;

  const gapLabel = (() => {
    const g = gapText(card);
    // Hören → Bedeutung: das Wort steht nirgends, auch nicht im Feld-Namen (Vorleseprogramme lesen ihn vor).
    if (card.mode === 'tone_mean') return t('vmGapToneLabel');
    if (card.mode === 'meaning') return t('vmGapMeaningLabel', { word: card.answer });
    return g ? t('vmGapLabel', { sentence: `${g.text.slice(0, g.start)}…${card.fam ? ` (${card.fam.stem})` : ''}${g.text.slice(g.end)}` }) : t('vmTypeLabel', { de: card.de });
  })();
  const tk = taskKey(view);
  // Was Claude sieht („Claude erklärt“, Begleiter): Aufgabe und Satz mit Lücke; vor dem Prüfen nie die Lösung.
  const seeGap = gapText(card);
  const seeSentence = seeGap ? `${seeGap.text.slice(0, seeGap.start)}___${card.fam ? ` (${card.fam.stem})` : ''}${seeGap.text.slice(seeGap.end)}` : '';
  const seeSolution = meaningLike ? card.de : card.answer;
  // Hör-Karten: vor dem Prüfen sieht Claude nur die Aufgabe (und beim Satz hören den Satz mit Lücke) – das Wort ist die Frage.
  const seeDetail =
    card.mode === 'tone_mean' && !band
      ? t(tk)
      : meaningLike
        ? `${t(tk)}\n${card.answer}${seeSentence ? `\n${seeSentence}` : ''}`
        : `${t(tk)}\n${seeSentence || card.de}${seeSentence && card.de && card.mode !== 'listen' ? `\n(${card.de})` : ''}`;
  const see = {
    area: 'trainer',
    label: `${t('cmpSeeTrainer')} · ${t(tk)}`.slice(0, 60),
    phase: band ? 'feedback' : 'question',
    detail: seeDetail,
    ...(band ? { reveal: `Solution: ${seeSolution}. Learner: ${band.given || '(empty)'}` } : { mask: card.mode === 'tone_mean' ? [card.de, card.answer, card.head] : meaningLike ? [card.de] : card.fam ? [card.answer, card.fam.form, ...(card.fam.de ? [card.fam.de] : [])] : [card.answer, card.head] }),
  } as const;
  const gap = (
    <KineticGap
      label={gapLabel}
      maxLength={Math.max(40, card.answer.length + 10)}
      state={gapState}
      mask={mask}
      shown={shown}
      reveal={reveal}
      silent
      fill={meaningLike}
      placeholder={meaningLike ? t('vmMeaningPh') : undefined}
      onChange={(v, info) => {
        typed.current = v;
        if (info.firstKey && firstKeyAt.current === null) {
          firstKeyAt.current = performance.now();
          firstKeyLookup.current = lookupOpenMs() - lookupAtStart.current;
          firstKeyListen.current = listenMs.current;
        }
        // Einführung: „Aufdecken“ ohne Eingabe, „Prüfen“ mit Eingabe.
        setHasInput(v.trim().length > 0);
      }}
      onEnter={onEnter}
    />
  );

  // Nach dem Prüfen entfällt „Gesucht: …“ (ux-reviewer 05.11.2026 Nr. 12): die Bedeutung steht dann in der Wortkarte, nicht dreimal.
  const cue =
    card.cue && !meaningLike && !band ? (
      <p className="lx-t-support text-muted" data-testid="vm-cue" lang={lang}>
        {t(card.cue.ff ? 'vmCueFf' : 'vmCue', { de: card.cue.de })}
        {card.cue.past && ' '}
        {card.cue.past && <strong className="bg-accent-soft text-accent-text ml-0.5 inline-block rounded-full px-2 font-semibold">{t('vmCuePast')}</strong>}
      </p>
    ) : null;
  // Tipp: gesucht ist das englische Wort → sein Anfang; gesucht ist die Bedeutung → die englische Erklärung, sonst der Anfang des deutschen Worts.
  const tipLine =
    view.k === 'card' && view.tip && !(typedGap && card.firstLetters) ? (
      <p className="lx-t-support text-muted" data-testid="vm-tip">
        {(() => {
          if (meaningLike)
            return card.def ? (
              <>
                {t('vmTipDef')} <span lang="en">{card.def}</span>
              </>
            ) : (
              t('vmTipDe', { first: tipOf(card.de).first.split(' ')[0] ?? '' })
            );
          const x = tipOf(card.answer);
          return x.words > 1 ? t('vmTip', { first: x.first, words: x.words }) : t('vmTipOne', { first: x.first });
        })()}
      </p>
    ) : null;

  let prompt: ReactNode;
  let answer: ReactNode = null;
  const g = gapText(card);
  const whole = fullText(card);
  // Vorlesen: nach dem Prüfen und bei sichtbarem Wort der ganze Satz; vor dem Prüfen einer Lücke nur mit der Einstellung (Lücke als Ton).
  // Hör-Karten vor dem Prüfen: der Ton IST die Frage (großer Knopf unten), kein zweiter Vorlese-Knopf.
  const parts = hear && !band ? null : band || (card.mode !== 'gap' && card.mode !== 'intro') ? (whole ? [whole.text] : null) : run.listenFirst() ? gapParts(card) : null;
  const hearNode =
    hear && autoText ? (
      <HearButton
        big
        text={autoText}
        testId="vm-hear"
        label={t(card.mode === 'listen' ? 'vmHearSentenceLabel' : 'vmHearWordLabel')}
        heard={autoOn}
        onSpent={band ? undefined : (ms) => (listenMs.current += ms)}
      />
    ) : null;
  const listen = parts ? <ListenButton key={band ? 'full' : 'pre'} parts={parts} testId="vm-listen" onSpent={band ? undefined : (ms) => (listenMs.current += ms)} /> : null;
  if (teachCard) {
    prompt = <IntroTeach card={teachCard} more={run.wordMore(teachCard)} />;
  } else if (isFlip) {
    prompt = (
      <div className="flex flex-col gap-3">
        <p className="lx-t-display min-w-0 break-words" lang="en" data-testid="vm-flip-head">
          {card.head}
        </p>
        {whole ? (
          <EnglishText
            as="p"
            testId="vm-sentence"
            text={whole.text}
            area="trainer"
            source={card.path}
            title={card.head}
            highlight={[whole.start, whole.end]}
            exclude={flip ? null : [whole.start, whole.end]}
          />
        ) : null}
        {listen}
      </div>
    );
    answer = flip ? (
      <div className="lx-reveal-in flex flex-col gap-2" data-testid="vm-flip-back">
        <p className="lx-t-meta m-0 text-subtle">
          {t('vmFlipMeaning')}
          {flipPos ? ` · ${flipPos}` : ''}
        </p>
        <p className="lx-t-title m-0" lang="de" data-testid="vm-flip-de">
          {card.de}
        </p>
        <OtherSenses card={card} />
        {/* Die reine Bedeutungs-Zeile stünde doppelt unter „Bedeutung“ (learning-scientist S6b-3 Sollte 2, Nachprüfung): nur Lehrer-Zeile oder
            andere Regel zeigen; die Wortart steht dafür am Label. */}
        {flip.why && !flipMeaningRule ? (
          <p className="lx-t-support" data-testid="vm-why">
            {keepHyphens(whyText(t, flip.why))}
          </p>
        ) : null}
        {partnersNode(t, flip.partners)}
        <Disclosure label={t('exMoreWord')} testId="vm-flip-more">
          <WordSide card={card} partners={[]} more={run.wordMore(card)} />
        </Disclosure>
        {/* Abstands-Deckel: eigene Zeile im Inhalt, nicht unter der festen Notenleiste (ux-reviewer S6c Nachprüfung Punkt 4). */}
        {sameDay ? (
          <p className="lx-t-support m-0 text-muted" data-testid="vm-grades-same">
            {t('vmGradesSame')}
          </p>
        ) : null}
      </div>
    ) : null;
  } else if (card.mode === 'tone_mean') {
    // Hören → Bedeutung (Politur P2): nur der Klang des Worts; das Wort erscheint erst nach dem Prüfen („Gehört: …“).
    prompt = (
      <div className="flex flex-col items-start gap-3">
        {hearNode}
        {band ? (
          <p className="lx-t-title m-0" data-testid="vm-heard">
            <span className="text-subtle">{t('vmHeardWord')} </span>
            <span lang="en">{card.answer}</span>
          </p>
        ) : null}
      </div>
    );
    answer = (
      <div className="flex w-full flex-col gap-3">
        <div className="lx-t-prompt w-full" data-testid="vm-meaning-field">
          {gap}
        </div>
        {tipLine}
      </div>
    );
  } else if (card.mode === 'meaning') {
    const f = whole;
    prompt = f ? (
      <div className="flex flex-col gap-3">
        <EnglishText as="p" testId="vm-sentence" text={f.text} area="trainer" source={card.path} title={card.head} highlight={[f.start, f.end]} exclude={band ? null : [f.start, f.end]} />
        {listen}
      </div>
    ) : (
      // Ohne Satz (Hören → Bedeutung als Text, „Kann gerade nicht hören“): das Wort selbst ist die Frage.
      <p className="lx-t-display m-0 min-w-0 break-words" lang="en" data-testid="vm-meaning-word">
        {card.answer}
      </p>
    );
    // Emrah 05.11.2026: „das Eingabefeld ist das kleinste auf der Karte“ – volle Breite, in der Schriftgröße des Satzes.
    answer = (
      <div className="flex w-full flex-col gap-3">
        <div className="lx-t-prompt w-full" data-testid="vm-meaning-field">
          {gap}
        </div>
        {tipLine}
      </div>
    );
  } else if (teaching) {
    prompt = <IntroTeach card={card} more={run.wordMore(card)} />;
  } else if (g && (card.mode === 'gap' || card.mode === 'intro' || card.mode === 'listen')) {
    prompt = (
      <div className="flex flex-col gap-3">
        {/* Satz hören → Wort tippen (Politur P2): erst der Ton (der ganze Satz), im Text ist das Wort die Lücke. */}
        {card.mode === 'listen' && !band ? <div className="flex">{hearNode}</div> : null}
        {cue}
        <EnglishText
          as="p"
          testId="vm-sentence"
          text={g.text}
          area={intro ? 'intro' : 'trainer'}
          source={card.path}
          title={card.head}
          slot={{
            start: g.start,
            end: g.end,
            // Wortfamilie (Emrah 25.11.2026): das Stammwort steht in Klammern direkt hinter der Lücke („The ___ (implement) took …“).
            node: card.fam ? (
              <>
                {gap}
                <span className="text-muted" lang="en" data-testid="vm-fam-stem">
                  {' '}
                  ({card.fam.stem})
                </span>
              </>
            ) : (
              gap
            ),
          }}
        />
        {tipLine}
        {listen}
      </div>
    );
  } else {
    // Ohne Satz (nosent, Probe, Einführung ohne nutzbaren Satz): die deutsche Bedeutung ist die Frage.
    prompt = (
      <div className="flex flex-col gap-3">
        {/* Design-Befund 2 (23.12.2026): nach dem Prüfen ist die englische Lösung das Größte, die deutsche Vorgabe steht klein darüber. */}
        <p className={band ? 'lx-t-support m-0 text-muted' : 'lx-t-title'} data-testid="vm-de" lang="de">
          {card.de}
        </p>
        {tipLine}
      </div>
    );
    // Ohne Satz steht die Lücke allein: so breit wie die Lücke im Satz, damit sie als Eingabeort erkennbar ist (UX-Prüfung V3 Nr. 10).
    answer = (
      <>
        <div className="[&_.lx-gap]:min-w-32">{gap}</div>
        {headShown && (
          <div className="lx-kwordcard lx-klaut">
            <SpeakWord text={card.head} testId="vm-word-listen" />
            {ipaLine(t, card) && <p className="lx-kintro-ipa m-0">{ipaLine(t, card)}</p>}
          </div>
        )}
      </>
    );
  }

  const card0 = view.k === 'card' ? view : null;
  const secondary: ShellSecondary[] = [
    // Jede Abfrage hat den Tipp (Emrah 28.12.2026: „Wortkarten immer gleich aufgebaut mit gleichen Funktionen“); mit Tipp gilt ein neues Wort nicht
    // als sofort gewusst. Nur nicht, wenn die Anfangsbuchstaben schon dastehen, und nicht auf der Anki-Karte (dort benotet Emrah sich selbst).
    ...(card0 && !teaching && !isFlip && !card0.tip && !(typedGap && card.firstLetters)
      ? [{ id: 'hint', label: t('vmBtnTip'), onClick: () => run.tip(), testId: 'vm-tip-btn', variant: 'quiet' } as const]
      : []),
    ...(card0 && card0.kind !== 'intro' && !teachCard && !isFlip ? [{ id: 'dontKnow', label: t('vmBtnDunno'), onClick: () => check(true), testId: 'vm-dunno', variant: 'quiet' } as const] : []),
    // Politur P2: Hör-Karte ohne Ton (Bahn, Büro): dieselbe Abfrage als Text, ohne Note für den Wechsel, bis zum Ende der Runde.
    // („Kenne ich schon“ steht nicht mehr hier, sondern als eigene Vorkarte vor der Einführung, KnowCard.tsx.)
    ...(card0 && hear
      ? [
          {
            id: 'noSound',
            label: t('vmHearNoSound'),
            onClick: () => {
              run.cantHear();
              toast(t('vmHearNoSoundDone'));
            },
            testId: 'vm-no-sound',
            variant: 'quiet',
          } as const,
        ]
      : []),
  ];
  const introEmpty = intro && view.k === 'card' && !hasInput;
  const primary = teaching
    ? { label: t(teachCard ? (teachCard.newSense ? 'vmNewSenseGo' : 'kernTeachGo') : 'kernIntroGo'), onClick: introGo, testId: 'vm-intro-go', arrow: true }
    : isFlip
      ? { label: t('vmBtnReveal'), onClick: flipOpen, testId: 'vm-flip-reveal' }
      : band
        ? { label: t('vmBtnNext'), onClick: next, testId: 'vm-next', arrow: true, disabled: blocked, ...(blocked ? { onLocked: () => retypeField.current?.focus() } : {}) }
        : { label: t(introEmpty ? 'vmBtnReveal' : view.task.why === 'check' ? 'vmBtnNext' : 'vmBtnCheck'), onClick: () => check(introEmpty), testId: 'vm-check' };
  const grades = flip ? (
    <GradeButtons
      options={flip.opts.map((o) => {
        const iv = whenText(t, o.when, today);
        return { grade: o.g, label: t(`vmGrade${o.g}` as MessageKey), ...(iv ? { interval: iv } : {}) };
      })}
      onGrade={flipGrade}
      label={t('vmGradesLabel')}
      note={t('vmGradesNote')}
      testId="vm-grades"
    />
  ) : undefined;

  return (
    <ExerciseShell
      meta={{ ex: `vm:${card.form}`, id: `${card.path}:${view.n}`, kind: card.path.startsWith('chunk/') ? 'chunk' : 'word' }}
      status={{ area: 'words', state: null, kindLabel: teachCard ? t(teachCard.newSense ? 'vmNewSenseKind' : 'kernKindKnown') : kindLabel(t, view, run.introducedToday(view.task.path), run.refreshedNow(view.task.path)) }}
      see={see}
      task={{
        text: teachCard ? t(teachCard.newSense ? 'vmNewSenseTask' : 'kernTeachTask') : again ? t('vmIntroAgainTask') : teaching ? t('kernIntroTask') : t(tk),
        purpose: teachCard
          ? t(teachCard.newSense ? 'vmNewSenseWozu' : 'kernTeachWozu')
          : teaching && !again && manySenses
            ? t('vmIntroWozuSenses', { n: card.meanings?.length ?? 2 })
            : again
              ? t('vmIntroAgainWozu')
              : teaching
                ? t('kernIntroWozu')
                : t(view.card.form === 'contrast' && view.card.contrast?.ff ? 'vmWozu_contrastFf' : wozuKey(tk)),
        open: !teaching,
        reason: () => reasonLine(t, run.reason(), dateShort),
      }}
      prompt={prompt}
      answer={answer}
      secondary={secondary}
      primary={primary}
      barOverride={grades}
      keysHint={null}
      feedback={band ? feedbackOf(band, t, dateShort, run, needRetype ? <Retype answer={card.answer} field={retypeField} onDone={setRetyped} onEnter={next} /> : null) : null}
      side={band && band.kind !== 'intro' ? <WordSide card={card} bare={headShown} partners={band.band.partners} more={run.wordMore(card)} /> : null}
      sideFold
    />
  );
}

/** Dieselbe Erklärung nach einer falsch GEWÄHLTEN Bedeutung (Auswahl-Karten); nichts gespeichert. */
export function choiceTutor(card: CardModel, chosen: string, n: number, other: string | null, why: string | null): ReactNode {
  const g = fullText(card);
  return (
    <TutorButton
      taskKey={`vm:choice:${card.path}:${card.meaning ?? 0}:${n}:${chosen}`}
      vars={{ topic: card.answer, prompt: `What does “${card.answer}” mean${g ? ' in this sentence' : ''}? Answer in German.${g ? ` Sentence: ${g.text}` : ''}`, answer: card.de, given: chosen, pattern: null }}
      kind="word"
      word={{ en: card.answer, de: card.de, pos: card.pos ?? '', other: other ? { en: other, de: chosen } : null, falseFriend: card.contrast?.ff ?? null }}
      auto
      shownWhy={why}
    />
  );
}

/**
 * Claude erklärt bei falscher getippter Antwort von selbst, was an DIESER Antwort schiefging (learning-scientist 02.11.2026, Befund 8:
 * wie im alten Trainer). Nicht in der Einführung (dort ist ein Fehlversuch kein Fehler), nicht ohne Eingabe, nicht nach „Wusste ich“/„Später“.
 */
function tutorOf(v: BandView, t: T, run: LearnRun): ReactNode {
  // Auf jeder Abfrage, auch „Kennst du es schon?“ und Alltags-Check (Emrah 28.12.2026). Eigener Tagestopf (30, `ai/tutorBudget.ts`).
  if (v.kind === 'intro' || v.band.tone !== 'no' || !v.given.trim() || v.choice) return null;
  const g = gapText(v.card);
  // Bedeutungskarte (ux-reviewer W7 Nr. 2): Claude bekommt den ganzen Satz und die Frage nach der Bedeutung, nicht einen Lückensatz.
  const meaning = asksMeaning(v.card.mode);
  const prompt = meaning
    ? g
      ? `What does “${v.card.answer}” mean in this sentence? Answer in German. Sentence: ${g.text}`
      : `What does “${v.card.answer}” mean? Answer in German.`
    : g
      ? `${g.text.slice(0, g.start)}___${g.text.slice(g.end)}`
      : // Emrah 07.11.2026 („robuster“ → „more robust“: „Ist doch eigentlich auch richtig?!“): ohne Satz ist es eine Übersetzung, gleichwertige Wörter passen.
        `Translate into English (no sentence given): ${v.card.de || v.card.answer}`;
  const why = v.band.why.kind === 'teach' ? v.band.why.text : whyText(t, v.band.why);
  return (
    <TutorButton
      taskKey={`vm:${v.card.path}:${v.card.meaning ?? 0}:${v.n}:${v.given}`}
      vars={{ topic: v.card.answer, prompt, answer: meaning ? v.card.de : v.card.answer, given: v.given, pattern: null }}
      kind="word"
      // K2 (learning-scientist 10.12.2026): eine andere Bedeutung desselben Worts getippt → Claude erfährt, welche.
      word={{ en: v.card.answer, de: v.card.de, pos: v.card.pos ?? '', other: v.check.note === 'sense' && v.check.hit ? { en: `${v.card.answer} (another meaning of the same word)`, de: v.check.hit } : null, falseFriend: v.card.contrast?.ff ?? null }}
      // Gespeichert (und wiederverwendet, je getippter Antwort) wird eine Erklärung nur für die Hauptbedeutung: eine Erklärung derselben Antwort
      // in einer anderen Bedeutung des Worts darf nie erscheinen (Emrah 10.12.2026, „stroke“).
      {...(v.card.side ? {} : { store: { kind: 'vocab' as const, path: v.card.path } })}
      auto
      shownWhy={why || null}
      // Sagt Claude „passt auch“, wird daraus derselbe Einspruch wie „Meine Antwort passt auch“ (kein Fehler, das Wort kommt gleich in einem neuen Satz).
      {...(v.band.alsoRight ? { onRight: () => run.choose('later') } : {})}
    />
  );
}

/** „Warum heute?“ (Menü „…“ → „Warum diese Aufgabe?“): Teile aus reason.ts als ein Satz, Tag und Spur in Oberflächensprache. */
function reasonLine(t: T, r: Reason | null, dateShort: (ms: number) => string): { text: string; code: string } | null {
  if (!r) return null;
  const text = r.parts
    .map((p) => {
      const vars: Record<string, string> = { ...p.vars };
      if (vars.date) vars.date = dateShort(new Date(`${vars.date}T12:00:00`).getTime());
      if (vars.track) vars.track = t(`vmRsTrack_${vars.track}` as MessageKey);
      return t(p.key as MessageKey, vars);
    })
    .join(' ');
  return { text, code: r.code };
}

function lineNode(t: T, line: Line): ReactNode {
  const you = <span className="text-subtle">{t('vmLineYou')} </span>;
  const right = (a: string) => (
    <>
      <span className="text-subtle">{t('vmLineRight')} </span>
      <strong lang="en" className="text-ok-text">
        {a}
      </strong>
    </>
  );
  switch (line.kind) {
    case 'ok':
      return (
        <span data-testid="vm-line">
          {you}
          <strong lang="en" className="text-ok-text">
            {line.given} ✓
          </strong>
        </span>
      );
    case 'syn':
      return (
        <span data-testid="vm-line">
          {you}
          <strong lang="en" className="text-ok-text">
            {line.given} ✓
          </strong>{' '}
          · <span className="text-subtle">{t('vmLinePracticed')}</span> <strong lang="en">{line.answer}</strong>
        </span>
      );
    case 'diff':
      return (
        <span data-testid="vm-line">
          {you}
          <span lang="en">
            {line.parts.map((p, i) =>
              p.k === 'eq' ? (
                <span key={i}>{p.s}</span>
              ) : p.k === 'ins' ? (
                <span key={i} className="text-near-text underline decoration-near-text decoration-2" data-diff="ins">
                  {p.s}
                </span>
              ) : (
                <span key={i} className="text-wrong-text line-through decoration-wrong" data-diff="del">
                  {p.s}
                </span>
              ),
            )}
          </span>
        </span>
      );
    case 'swap':
      return (
        <span data-testid="vm-line">
          {you}
          <span lang="en" className="text-wrong-text line-through decoration-wrong">
            {line.given}
          </span>{' '}
          → {right(line.answer)}
        </span>
      );
    case 'answer':
      return <span data-testid="vm-line">{right(line.answer)}</span>;
  }
}

export function whyText(t: T, why: Why): string {
  if (why.kind === 'teach') return why.text;
  const vars: Record<string, string> = { ...why.vars };
  if (vars.pos) vars.pos = t(`vmPos_${vars.pos}` as MessageKey);
  if (vars.ps) vars.ps = t(`vmPosS_${vars.ps}` as MessageKey);
  return t(why.key as MessageKey, vars);
}

export function nextText(t: T, next: Next, dateShort: (ms: number) => string): string {
  const today = dayKey(Date.now());
  const label = (day: string) => (day === today ? t('vmToday') : day === addDays(today, 1) ? t('vmTomorrow') : dateShort(new Date(`${day}T12:00:00`).getTime()));
  switch (next.kind) {
    case 'step':
      return `${t(`vmNextStep_${next.mode}` as MessageKey)}${next.thenTomorrow ? ` ${t('vmNextThenTomorrow')}` : ''}`;
    case 'date':
      return `${label(next.day)}${next.extra === 'tight' ? ` · ${t('vmNextTight')}` : next.extra === 'newSent' ? ` · ${t('vmNextNewSent')}` : ''}`;
    case 'practice':
      return next.day ? t('vmNextPracticeDate', { date: label(next.day) }) : t('vmNextPractice');
    case 'known':
      return t('vmNextKnown', { date: label(next.day) });
    case 'relearn':
      return t(next.slow ? 'vmNextSlow' : next.help ? 'vmNextHelp' : 'vmNextRelearn');
    case 'queued':
      return t(next.slow ? 'vmNextQueuedSlow' : 'vmNextQueued');
  }
}

/**
 * „Kommt … weil …“ (Kern, Vorschau): EIN Satz, wann das Wort wiederkommt und warum – aus derselben Buchung wie der Plan (Kap. 2 Nr. 2).
 * Der Grund folgt dem Urteil: nicht gewusst, knapp, neues Wort am ersten Tag oder sicher gewusst (Abstand wächst).
 */
function comeBack(t: T, b: Band, dateShort: (ms: number) => string): string {
  const next = b.next;
  if (next.kind === 'practice') return `${t('vmNextTitle')}: ${nextText(t, next, dateShort)}`;
  // Probe nicht bestanden: ein eigener Satz statt „Kommt gleich noch einmal …“ – die Einführung kommt sofort.
  if (next.kind === 'relearn' || next.kind === 'known' || next.kind === 'queued') return nextText(t, next, dateShort);
  const today = dayKey(Date.now());
  let when: string;
  if (next.kind === 'step') {
    when = t(next.mode === 'later' ? 'kernComeLater' : next.mode === 'sentence' ? 'kernComeSoonSent' : next.mode === 'nosent' ? 'kernComeSoonNoSent' : 'kernComeSoon');
    if (next.thenTomorrow) when += t('kernAndTomorrow');
  } else if (next.day <= today) when = t('kernComeToday');
  else if (next.day === addDays(today, 1)) when = t('kernComeTomorrow');
  else when = t('kernComeDate', { date: dateShort(new Date(`${next.day}T12:00:00`).getTime()) });
  const because =
    b.tone === 'no' || b.tone === 'info'
      ? t('kernBecauseNo')
      : b.tone === 'almost' || (next.kind === 'date' && next.extra === 'tight')
        ? t('kernBecauseAlmost')
        : next.kind === 'step'
          ? t('kernBecauseNew')
          : t('kernBecauseOk');
  // Fällig noch heute, obwohl sicher gewusst (z. B. Lernschritt): kein Grund „Abstand wird größer“, der widerspräche (Lehrer-Prüfung 03.11.).
  if (next.kind === 'date' && next.day <= today && because === t('kernBecauseOk')) return `${when}.`;
  return t('kernComeBecause', { when, because });
}

/** Warum-Sätze, die nur Lösung und Bedeutung wiederholen (kein Lehrersatz, keine Falle, keine Form-Regel). */
const ECHO_WHY = /^vmWhy(Meaning|Wrong|Dunno|MeanOk|BareOk)(NoPos)?$/;

function feedbackOf(v: BandView, t: T, dateShort: (ms: number) => string, run: LearnRun, retype: ReactNode): ShellFeedback {
  const b = v.band;
  // Einführung: ein misslungener Versuch ist kein Fehler, das Band zeigt die Lösung.
  const soft = v.kind === 'intro' && b.tone !== 'ok';
  const verdict = soft ? 'dontKnow' : TONE[b.tone];
  const title = soft ? t('vmVerdict_dunno') : t(`vmVerdict_${b.verdict}` as MessageKey, { answer: v.card.answer });
  // Wortpartner stehen in der Wortkarte daneben (`WordSide`); ohne Wortkarte (Einführung mit Versuch) hier.
  const partners = v.kind === 'intro' ? partnersNode(t, b.partners) : null;
  // Kontrastkarte: die Falle ausdrücklich benennen (deutsche Falle, Paar, zuletzt verwechselt), englische Wörter mit `lang="en"`.
  const ct = v.card.contrast;
  const mixed = ct?.w && ct.w.toLowerCase() !== (ct.pair ?? '').toLowerCase() ? ct.w : null;
  // Das Unterscheidungsmerkmal auch ohne Lehrersatz: was das verwechselte Wort heißt (learning-scientist V3 S3, Sollte 3).
  const other = mixed ?? ct?.pair ?? null;
  const otherDe = other && other.toLowerCase() !== v.card.answer.toLowerCase() ? (dictLookup(other)?.senses[0]?.de ?? null) : null;
  const contrast = ct ? (
    <div className="flex flex-col gap-0.5" data-testid="vm-contrast">
      {ct.ff ? (
        <p className="lx-t-support">
          {t('vmCtFf1')} <span lang="de">„{ct.ff}“</span> {t('vmCtFf2')} <strong lang="en">{v.card.answer}</strong>.
        </p>
      ) : null}
      {ct.pair ? (
        <p className="lx-t-support">
          {t('vmCtPair')} <strong lang="en">{ct.pair}</strong>.
        </p>
      ) : null}
      {mixed ? (
        <p className="lx-t-support text-muted">
          {t('vmCtMixed')} <span lang="en">{mixed}</span>.
        </p>
      ) : null}
      {other && otherDe ? (
        <p className="lx-t-support text-muted" data-testid="vm-contrast-means">
          <span lang="en">„{other}“</span> {t('vmCtMeans')} <span lang="de">{otherDe}</span>.
        </p>
      ) : null}
    </div>
  ) : null;
  const done = v.choice ? (
    <div className="flex flex-col items-start gap-2" data-testid="vm-choice-done">
      <p className="lx-t-support text-muted">{t(v.choice === 'knewIt' ? 'vmKnewItDone' : 'vmLaterDone')}</p>
      <Button variant="ghost" onClick={() => run.choose(null)} data-testid="vm-undo">
        {t('vmBtnUndo')}
      </Button>
    </div>
  ) : null;
  const act =
    done ??
    (b.knewIt || b.alsoRight ? (
      // Emrah 07.11.2026 („Ist doch eigentlich auch richtig?!“): beide Einsprüche stehen nebeneinander – „Das wusste ich eigentlich“ (vertippt,
      // gewusst) und „Meine Antwort passt auch“ (anderes richtiges Wort). Vorher verdeckte der erste den zweiten. Polierrunde 2 (ux-reviewer): leise
      // Kapsel wie die übrigen Nebenhandlungen der Karte (im Hellmodus sonst fast nur Text).
      <div className="flex flex-wrap gap-2">
        {b.knewIt ? (
          <Button variant="quiet" onClick={() => run.choose('knewIt')} data-testid="vm-knewit">
            {t('vmBtnKnewIt')}
          </Button>
        ) : null}
        {b.alsoRight ? (
          // K7 (Emrah 03.11.2026 „was später prüfen lassen? … nicht gut erklärt“): hier prüft niemand später nach – der Knopf sagt, was er tut:
          // „Meine Antwort passt auch“ → kein Fehler, das Wort kommt gleich in einem neuen Satz, erst diese Antwort zählt (`vmLaterDone`).
          <Button variant="quiet" onClick={() => run.choose('later')} data-testid="vm-later">
            {t('vmBtnMineToo')}
          </Button>
        ) : null}
      </div>
    ) : null);
  // Die Lösung steht nur einmal: zeigt die Lücke sie schon (Lösung, anderes Wort), entfällt die Zeile „Richtig: …“ (Kap. 15, UX-Prüfung V3 Nr. 5).
  // Beim Buchstabenvergleich (Fast richtig) steht nur der Vergleich, ohne „→ Richtig: …“: die Lücke zeigt die Lösung schon (UX-Nachprüfung V3).
  // ux-reviewer W7 Nr. 7: bei richtig zeigt die grüne Lücke die Antwort schon – „Du: … ✓“ wäre die zweite Aussage derselben Sache.
  // Sagt das Warum nur die Bedeutung (die groß in der Wortkarte daneben steht), entfällt es am Laptop – dort steht nur der Satz auf Deutsch.
  // Karte ohne Satz: die deutsche Bedeutung steht direkt über der Lösung – dann wiederholt es auf jedem Gerät nur dasselbe (Design-Prüfung 23.12.2026).
  const echo = b.why.kind === 'rule' && ECHO_WHY.test(b.why.key);
  const said = echo && v.card.mode === 'nosent';
  const inGap = b.line.kind === 'answer' || b.line.kind === 'swap' || b.line.kind === 'ok';
  // Nur wenn der Satz auf der Karte stand (nicht bei Hören → Bedeutung, Probe, Karte ohne Satz).
  const shownSentence = v.card.sentence && !bareMeaning(v.card) ? fullText(v.card) : null;
  const sentDe = shownSentence ? <SentenceDe key={shownSentence.text} en={shownSentence.text} de={v.card.sentence?.sent.de ?? null} /> : null;
  return {
    verdict,
    title,
    right: inGap ? null : lineNode(t, b.line),
    // M43 „Aufgabe melden“ = war unfair: die Antwort zählt nicht und geht zur Inhaltsprüfung (nur solange nichts gebucht ist).
    menu: run.canUnfair()
      ? {
          report: () => {
            const r = run.unfair();
            if (r) toast(t(r === 'again' ? 'vmUnfairAgain' : r === 'counts' ? 'vmUnfairCounts' : 'vmUnfairDone'));
          },
        }
      : undefined,
    // Live-Kommentar 24.11.2026 („Warum wird an dieser Stelle nicht die deutsche Übersetzung angezeigt oder mindestens angeboten?“): unter dem
    // Warum der gezeigte Satz auf Deutsch – gespeichert sofort, sonst „Auf Deutsch“ auf Tipp (Sätze aus `xEx`/Satzbank und gekürzte Sätze
    // haben meist keine Übersetzung). Die Bedeutung des Wortes bleibt, wo sie ist (Warum, Wortkarte).
    why: said ? null : (
      <div className="flex flex-col gap-2">
        <p className="lx-t-support" data-testid="vm-why">
          {keepHyphens(whyText(t, b.why))}
        </p>
        {sentDe}
      </div>
    ),
    ...(echo ? { whySide: sentDe } : {}),
    mustDo: !!retype,
    // Feste Reihenfolge: Urteil · Lösung · Warum · Wortpartner · Kommt wieder (volle Breite, nie abgeschnitten).
    tail: (
      <>
        {retype}
        {contrast}
        {partners}
      </>
    ),
    // „Kommt … weil …“ (Vorschau): wann das Wort wiederkommt und warum, als ein Satz unter der Karte.
    // K7: nach „Das wusste ich eigentlich“ / „Meine Antwort passt auch“ sagt der Hinweis darüber, wie es weitergeht – kein zweiter, widersprechender Satz („weil es noch nicht saß“).
    nextIn: v.choice ? null : comeBack(t, b, dateShort),
    act,
    tutor: tutorOf(v, t, run),
    depth: 'min',
    explanation: null,
  };
}
