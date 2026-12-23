import { useAiAvailable } from '../../ai/scope';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useClock } from '../../app/clock';
import { companionOpenedSince } from '../companion/store';
import { useSharedTarget } from '../../engine/shared';
import { useLive } from '../../data/live';
import { alignWords, splitWords } from '../../domain/answer/align';
import { maskOf } from '../../domain/answer/mask';
import { topicById } from '../../domain/content';
import type { ExplainDepth, ExplainLine, ExplanationModel, ResultVerdict } from '../../domain/explain/types';
import { topicP } from '../../domain/grammar/bkt';
import { asAlsoRight, checkFind, checkGrammar, checkMeaning, fixSpan } from '../../domain/grammar/check';
import { shortWhy } from '../../domain/grammar/alsoRight';
import { caseFix, isVariant } from '../../domain/grammar/learnerView';
import { grammarExplanation } from '../../domain/grammar/explain';
import { patternOf, promptPattern, techName } from '../../domain/grammar/patterns';
import { mistakeSpot } from '../../domain/grammar/mistakeSpot';
import { againFromPool } from '../../domain/grammar/again';
import { MistakeCard, type MistakeCheckView } from './MistakeCard';
import { sameSentence, sentenceFix, type Deviation } from '../../domain/grammar/sentenceFix';
import { mistakeAskable, mistakeAutoOk, useMistakeCheck } from './mistakeCheck';
import { MISTAKE_WHY_PV, type MistakeWhyOut, type MistakeWhyVars } from '../../prompts/mistakeWhy';
import { topicState } from '../../domain/grammar/path';
import { formHint } from '../../domain/grammar/rules';
import { RuleSide, RuleSteps, hasRule } from './RuleSide';
import { GrammarShell, LeadLine } from './GrammarShell';
import { topicName } from './topicUi';
import { rateUnclear } from './unclear';
import { grammarRetryHint, type GrammarRetryHint } from '../../domain/grammar/retryHint';
import { scaffolded, splitTransform, wholeSentence, type InputProfile } from '../../domain/grammar/tasks';
import { learnGrade } from '../../domain/learn/grade';
import type { Ctx, GrammarAnswer, GrammarCheck, GrammarTask, Help, Verdict } from '../../domain/learn/types';
import { patsOf, patternState } from '../../domain/metrics/pattern';
import type { AttemptTiming } from '../../domain/progress/logPatch';
import type { AttemptInput, AttemptMeta, Grade } from '../../domain/srs/types';
import { Choices } from '../../engine/Choices';
import { EnglishText } from '../../engine/EnglishText';
import { useHiddenInput } from '../../engine/HiddenInput';
import { bindInputKind, createAttemptTracker, pickAttempt, promptChars } from '../../engine/inputKind';
import { KineticGap, hintOffset, type GapState } from '../../engine/KineticGap';
import { SpotSentence } from '../../engine/SpotSentence';
import { useHotkeys } from '../../engine/useHotkeys';
import { lookupOpenMs, useLookup, type WordTapArea } from '../../engine/wordTap';
import { tapLeadMs } from '../../engine/HiddenInput';
import { useT, type MessageKey } from '../../i18n';
import { inputProfile, useSplitLayout } from '../../platform/input';
import { TutorButton } from '../../ui/exercise/TutorButton';
import { registerLeaveBook } from '../../ui/exercise/leaveBook';
import { SentenceInput, explainDepth, findHead, markSpans, type ShellFeedback, type ShellMenuId, type ShellSecondary } from '../../ui/exercise';
import { useCompanionSee } from '../companion/seeing';
import { nextT } from '../progress/persist';
import { abandonFit, fitAiState, runFit, useFitJudge, type FitResult } from './fit';
import { FitSlow } from './FitSlow';
import { JudgeFoot, type AiMsg, type TargetState } from './JudgeFoot';
import { judge, readFitAlt, type Judgement } from '../../domain/tutor/judge';
import { composeFeedback, contrastProof, type FeedbackAction } from '../../domain/tutor/feedback';
import { factOf, maxHint, miniLesson } from '../../domain/tutor/policy';
import { plantedOf, tutorPreview } from '../tutor/sessionStore';
import type { Diagnosis } from '../../domain/tutor/diagnose';
import type { Verdict as TutorVerdict } from '../../domain/tutor/tutorTypes';
import { legacyNorm } from '../../domain/grammar/key';
import { ReportSheet } from '../../ui/ReportSheet';
import { reportTask } from '../tutor/reportTask';
import { recordFlag } from '../tutor/flagLog';
import { markUnclear } from '../repair/store';
import { GRAMMAR_FIT_PV, type GrammarFitOut, type GrammarFitVars } from '../../prompts/grammarFit';
import { learnerNow, lintOnce, scheduleLearner } from '../tutor/learnerLive';
import { logError, logWarn } from '../../platform/diagnostics';
import { isC1Task } from '../../domain/c1x/runtime';
import { C1Item } from '../c1x/C1Item';
import { TopicSheet } from './GrammarScreen';
import { filmFor } from '../../domain/c1/anim';
import { FilmSheet, filmEnabled } from '../c1/film/FilmLauncher';

// Eine Grammatikaufgabe im Übungsgerüst (Lernplattform 2.0 §5.2). Das Gerüst (`ExerciseShell`) zeichnet Status, Aufgabenzeile, Satz,
// Eingabe, Urteil, Vergleich und die Erklär-Karte; diese Datei sammelt nur Eingabe und Prüfung je Aufgabenart:
//   mc · meaning → `Choices` A–D (Auswahl, dann „Prüfen“)     gap · transform mit Lücke → `KineticGap` in der Lücke
//   kwt          → breite Lücke, Schlüsselwort als Chip        find → Wort antippen (`SpotSentence`), dann nur die Stelle ersetzen
//   correct · ganze Umformung → `SentenceInput` (nur Tastatur; am Handy wird `correct` zu `find`)
// Keine Selbstbewertung: die Note folgt aus Richtigkeit, Zeit und Hilfe. Die Erklärung kommt aus dem Muster der Aufgabe
// (`grammarExplanation`); ohne Musterdatei steht nur die aufgabeneigene Erklärung da, nie ein Zufallsbeispiel.

type Next = 'typed' | 'choice' | null | void;

export type GrammarItemProps = {
  task: GrammarTask;
  ctx: Ctx;
  day: string;
  onDone: (a: GrammarAnswer) => Next;
  area?: WordTapArea;
  /** Zusatz in der Statuszeile (z. B. „Deine Fehler“, „Kurztest 1/2“). */
  badge?: string | null;
  /** Farbe des Zusatzes (`hint` = neutral-cyan, z. B. „Themen-Test“); Standard Bernstein. */
  badgeTone?: 'near' | 'hint';
  /** Kennung der Plakette (Tausch gegen etwas Bekanntes: `tutor-win`). */
  badgeTestId?: string;
  /** Wochen-Check und Vortest (M10): ohne Tipp, ohne Platzhalter und ohne Zweitversuch – es wird gemessen, nicht geholfen. */
  noHelp?: boolean;
  /** G8 (LS-B2): Themen-Test, in dem eine gemeldete Aufgabe noch aus dem Ergebnis genommen werden kann (Mindestzahl bleibt). */
  testVoid?: boolean;
  /**
   * Klausur des Grammatik-Buchs (Emrah 08.11.2026): ohne Rückmeldung je Aufgabe – nach dem Prüfen geht es sofort weiter, Urteil und Lösung
   * stehen erst in der Auswertung am Ende. Nie Claude (auch nicht „Auch richtig?“), nie ein zweiter Versuch (zusammen mit `noHelp`).
   */
  blind?: boolean;
  /** Eingabeprofil der Runde (einmal eingefroren). Ohne Angabe das des Geräts. */
  profile?: InputProfile;
  /** Themenrunde oder Einführung: die Musterkarte steht offen. */
  topicRound?: boolean;
  /** Fokus-Thema, Stufe „Verstehen“ (Politur P3): die Lücke zeigt von Anfang an ihre Platzhalter (Stütze), unabhängig von der Beherrschung. */
  support?: boolean;
  /** Anwenden ab der zweiten Karte (O4): Lücke ohne Platzhalter, sonst zählte dort nie eine Antwort als „ohne Hilfe“. */
  noMask?: boolean;
  /** Aussage vom Sinn her über der Aufgabe (Offensive O4: Stufen in Anwenden, Stufe „Verstehen“ der Fokus-Runde). */
  lead?: string | null;
  /** Schlüssel der Aufgaben dieser Runde: „Gleich nochmal“ nimmt keinen Satz, der in der Runde noch kommt. */
  roundKeys?: ReadonlySet<string>;
  /** Grammatikrunde mit Tutor-Engine (S3): nach 2 Fehlern gleicher Ursache kommt statt der Rückmeldung die Mini-Lektion. */
  tutor?: boolean;
  /** Großpaket G (Schalter `gcfg.mod`): neue Grammatik – ruhige Claude-Karte bei falsch (G3). */
  mod?: boolean;
  /** „Warum diese Aufgabe?“ (Tutor-Engine): Grund für das ⓘ, erst beim Öffnen gerechnet. */
  reason?: ((checked: boolean) => { text: string; code: string }) | null;
  /**
   * Korrekturrunde P3 (Punkt 4, LS3): Buchung beim Verlassen (nur Runden, die es anbieten). `stay` = Seite verborgen: speichern, die Aufgabe
   * bleibt stehen; `go` = Runde, Reiter oder Bildschirm verlassen: buchen und weiterrechnen. Ohne Angabe bucht nur „Weiter“.
   */
  onLeave?: ((a: GrammarAnswer, mode: 'stay' | 'go') => void) | null;
};

type Fb = {
  /** Aufgabe gemeldet, bevor die Antwort gebucht war: zählt nicht (UX-Neuanfang D). */
  void?: boolean;
  /** Im Themen-Test gemeldet: zählt nicht fürs Testergebnis (G8). */
  xt?: boolean;
  verdict: Verdict;
  check: GrammarCheck | null;
  given: string;
  /** Auswahl: der gewählte Text bzw. a/b/both; „Fehler finden“: das angetippte Wort oder `none`. */
  picked?: string;
  tapped?: string;
  /** „Fehler finden“, „Weiß ich nicht“ nach gefundener Stelle: das getippte Wort (nur für den Kopf der Rückmeldung, nicht gebucht). */
  spot?: string;
  dontKnow: boolean;
  grade: Grade;
  ms: number;
  /** S1-ZEIT (P4): ms bis zum ersten Kontakt und Eingabeart; fehlen ohne Kontakt. Nur gespeichert, nie für die Note. */
  fk?: number;
  in?: AttemptInput;
  /** S1-ZEIT (P4-Nacharbeit): gemischt, Senden vor Claude, Prompt-Länge, zweiter Versuch, verborgene Seite (siehe `AttemptMeta`). */
  mx?: AttemptMeta['mx'];
  sm?: number;
  pl?: number;
  n?: AttemptMeta['n'];
  bg?: AttemptMeta['bg'];
  help: Help;
  judged: GrammarAnswer['judged'];
  unsure: boolean;
  override: boolean;
  /** Begründung von Claude bei „Auch richtig“ (nur Anzeige). */
  aiWhy?: string;
  /** Tutor-Engine v3: Urteil (c/a/n/w/u im Protokoll), wer es gefällt hat, ob das Zielmuster getroffen ist, Diagnose. */
  tv: TutorVerdict;
  by: 'local' | 'ai' | 'me';
  fitsGoal: boolean | null;
  dx: Diagnosis | null;
  /** Begründung einer anderen gültigen Korrektur (`errAlt`, Sprache gewählt). */
  altWhy?: string;
  /** „Claude fragen“ wird angeboten (lokal abgelehnt oder unsicher, Claude nutzbar, nicht automatisch gefragt). */
  ask: boolean;
  /** Ruhige Zeile zum Urteil von Claude bzw. zu seinem Fehler (§6.4). */
  aiMsg?: AiMsg | null;
  aiNoWhy?: string | null;
  /** Gelernte Antwort für `fitAlt` (Claudes Ja `ai`, Emrahs Einspruch oder „Zählt“ `me`). */
  fit?: { by: 'ai' | 'me'; pv: string; a: string };
  /** Zweitversuch „Zielform“ (nach „Auch richtig“ mit anderem Muster). */
  target?: TargetState;
  /** Wie Emrahs Entscheidung zustande kam: Einspruch („Ich lag richtig“) oder „Als richtig werten“ nach Claudes Ja zum Ziel. */
  how?: 'me' | 'counts';
  /** Einspruch bei eindeutigem Formfehler: erst „Sicher?“ (und, mit Zustimmung, Claude prüfen lassen), dann speichern. */
  sure?: boolean;
  /**
   * Satz-Antwort (Satzkorrektur, Umformung als ganzer Satz; Emrah 01.12.2026, Option A): Claude prüft bzw. prüfte diese Antwort mit
   * `mistake-why@2` (von selbst oder über „Claude fragen, warum“). Die Fehler-Karte zeigt dann Claudes Erklärung; ein Ja bucht „Auch richtig“.
   */
  sc?: boolean;
  /**
   * Satzkorrektur: Zielfehler richtig verbessert, Abweichung nur woanders (Option A). Ohne Ja von Claude gebucht ohne BKT-Schritt, ohne Musterbeleg
   * und ohne Fehlersatz (`GrammarAnswer.aside`).
   */
  aside?: boolean;
  /** Satz-Antwort: Noten für „richtig“ und „falsch“ zum Zeitpunkt des Prüfens (Claudes Urteil stellt später um, die Zeit bleibt die des Prüfens). */
  gr?: { ok: Grade; wrong: Grade };
  /** Claudes Ja mit getroffenem Ziel (Zielfehler verbessert): voll richtig (Art `alt`, BKT, Musterbeleg), „Auch richtig“ ohne Extra-Knopf. */
  aiFull?: boolean;
};

/** Eindeutiger Formfehler (Diagnose): vor einem Einspruch fragt die App „Sicher?“. */
const formMistake = (f: Fb): boolean => !f.override && f.verdict !== 'correct' && (f.dx?.cause === 'form' || f.dx?.cause === 'auxform');

/** Urteil der Tutor-Engine → Protokollfeld `v`. */
const TJ_V: Record<TutorVerdict, 'c' | 'a' | 'n' | 'w' | 'u'> = { correct: 'c', alt_ok: 'a', near: 'n', wrong: 'w', unsure: 'u' };

/** Uhr (eigene Funktion, damit die Zeitnahme nie als Teil des Zeichnens gilt). */
const tick = (): number => performance.now();
const GAP = /_{3,}/;
const MEANING_KEYS = ['a', 'b', 'both'] as const;
/** „Ohne Hilfe“ im Vortest: jede Antwort in höchstens 20 s (§5.3). */
const nonEmpty = (s: string | null | undefined): s is string => !!s && s.trim().length > 0;

/**
 * Eine Grammatikaufgabe. Aufgaben des Aufgabensystems c1x (`task.c1`, Lernplattform 3.0) zeichnet `C1Item` im selben Gerüst;
 * alle anderen die bisherige Oberfläche (`LegacyGrammarItem`).
 */

/**
 * Früher gespeicherte Erklärungen endeten teils mitten im Satz mit „…“ (zu lange Claude-Texte wurden so gekürzt). Angezeigt wird dann nur bis zum
 * letzten vollständigen Satz (Emrah 05.11.2026: „Erklärung abgeschnitten mit …“); ohne vollständigen Satz bleibt der Text, wie er ist.
 */
export function wholeSentences(text: string): string {
  const t = text.trimEnd();
  if (!/(…|\.\.\.)$/.test(t)) return text;
  let at = -1;
  for (const m of t.matchAll(/[.!?]["“”’)]?(?=\s)/g)) at = m.index + m[0].length;
  return at > 0 ? t.slice(0, at) : text;
}

export function GrammarItem(given: GrammarItemProps) {
  const { task, onDone, onLeave } = given;
  // „Verstehe ich nicht“ (O4): die Wertung gilt überall gleich, wo eine Grammatik-Aufgabe steht (Runde, Lektion, Fehlersätze, Anwenden).
  const props: GrammarItemProps = { ...given, onDone: (a) => onDone(rateUnclear(a)), ...(onLeave ? { onLeave: (a: GrammarAnswer, mode: 'stay' | 'go') => onLeave(rateUnclear(a), mode) } : {}) };
  // Fokus-Thema, Stufe „Umformen“: die erste Umformung kommt mit Bausteinen (`ease`), auf jedem Gerät.
  return isC1Task(task) ? <C1Item {...props} task={task} tiles={task.ease === 'tiles'} /> : <LegacyGrammarItem {...props} />;
}

function LegacyGrammarItem({
  task,
  ctx,
  day,
  onDone,
  area = 'trainer',
  badge = null,
  badgeTone,
  badgeTestId,
  noHelp = false,
  testVoid = false,
  blind = false,
  profile: profileProp,
  topicRound = false,
  support = false,
  noMask = false,
  roundKeys,
  tutor: tutorOn = false,
  reason = null,
  onLeave = null,
  mod = false,
  lead = null,
}: GrammarItemProps) {
  // Kern (learning-scientist 03.11.2026): „1 · Was war falsch“ kommt von Claude (`ExplainMine`); ohne KI beginnt die Erklärung bei 1.
  const aiOn = useAiAvailable();
  const { t, lang } = useT();
  const api = useHiddenInput();
  const now = useClock((s) => s.now);
  const [profile] = useState<InputProfile>(() => profileProp ?? inputProfile());
  // Großpaket T: Seitenspalte (Laptop) – sonst liegt Claudes Erklärung unter „Mehr“ (ExerciseShell `tutorInMore`).
  const splitNow = useSplitLayout();
  const doc = useLive((s) => s.collections.grammar?.get(task.topic));
  const [pStart] = useState(() => topicP(task.topic, doc, now));
  const p = topicP(task.topic, doc, now);
  const pattern = useMemo(() => patternOf(task), [task]);
  // Bei Claude-Aufgaben entscheidet der Anzeige-Wächter (`patternOf`), nicht das gespeicherte `pat`.
  const patId = task.src === 'ai' ? (pattern?.id ?? null) : (task.pat ?? pattern?.id ?? null);
  const patEntry = patId ? patsOf(doc)[patId] : undefined;
  // Lernphase: die ersten 3 Antworten auf ein Muster und jede Themenrunde (§5.1). Dann steht die Musterkarte offen.
  const learning = !!pattern && (topicRound || (patEntry?.n ?? 0) < 3);
  const state0 = patId && pattern ? patternState(patEntry, day) : topicState(task.topic, doc, now);
  // Ein wiederkehrender eigener Fehlersatz ist nie „Neu“ (UX-Prüfung 19.10.2026): er trägt das Wiederholungs-Abzeichen („dein Fehler“).
  const state = task.errorT !== null && state0 === 'new' ? 'learning' : state0;
  const tp = topicById(task.topic);
  const topicLabel = task.rep && !tp ? t('gmRepTopic') : topicName(task.topic, lang);

  const type = task.type;
  const choiceType = type === 'mc' || type === 'meaning';
  const findTask = type === 'find';
  const err = task.x?.kind === 'find' ? task.x.err : null;
  const whole = wholeSentence(task);
  // Freie Satz-Antwort mit Claude-Prüfung (Option A): Satzkorrektur und Umformung als ganzer Satz, nur neue Grammatik, nie im Test ohne Hilfe
  // oder in der Klausur. Lücken nicht: dort zeigt die Lücke selbst „Du → richtig“, und „Claude fragen, warum“ bleibt der Weg auf Tipp.
  const sentTask = mod && whole && !noHelp && !blind;
  const wordsOfPrompt = useMemo(() => (findTask ? splitWords(task.prompt) : []), [findTask, task.prompt]);

  const [fb, setFb] = useState<Fb | null>(null);
  const [tip, setTip] = useState<0 | 1 | 2 | 3>(0);
  const [retry, setRetry] = useState<GrammarRetryHint | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [text, setText] = useState(type === 'correct' ? task.prompt : '');
  // „Fehler finden“: Schritt 1 (Stelle antippen) → Schritt 2 (nur die Stelle ersetzen).
  const [stage, setStage] = useState<'locate' | 'replace'>('locate');
  const [tapped, setTapped] = useState<[number, number] | null>(null);
  // Die Stelle, die ersetzt wird: die Fehlerstelle oder eine andere gültige (`errAlt`, z. B. der Hauptsatz bei „Walking …“).
  const [activeErr, setActiveErr] = useState<[number, number] | null>(null);
  const [locateMisses, setLocateMisses] = useState(0);
  const [copyOpen, setCopyOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  // Menü ⋯ „Zeig es mir“ (P61): der Struktur-Film zum Muster der Aufgabe, falls es einen gibt.
  const [filmOpen, setFilmOpen] = useState(false);
  const film = filmEnabled() ? filmFor(task.topic, patId) : null;
  const firstWrong = useRef<string | null>(null);
  const fit = useFitJudge();
  // Satz-Antwort (Option A, 01.12.2026): Claude prüft eine falsche Antwort von selbst und erklärt genau die Abweichung (nur neue Grammatik).
  const mc = useMistakeCheck();
  const typed = useRef('');
  const shownAt = useRef(0);
  const firstKeyAt = useRef<number | null>(null);
  const lookupAt = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  // S1-ZEIT (P4): erster Kontakt und Eingabeart, getrennt von `firstKeyAt` (das bleibt allein für die Note). Pause wie `elapsed()`.
  const [attempt] = useState(createAttemptTracker);
  // Kap. 4.4: Die Heldenkarte von Heute gleitet in die erste Aufgabe (nur direkt nach dem Start).
  const { ref: sharedRef, shared } = useSharedTarget<HTMLDivElement>('lx-hero');

  useEffect(() => {
    shownAt.current = performance.now();
    lookupAt.current = lookupOpenMs();
    const a = document.activeElement;
    if (!a || a === document.body) root.current?.focus({ preventScroll: true });
  }, []);
  // S1-ZEIT (P4): Tasten und Einfügungen in der versteckten Eingabe (außerhalb der Übung) oder in einem Feld der Übung.
  useEffect(
    () =>
      bindInputKind(document, {
        accept: (el) => api.isInput(el) || (el instanceof Node && !!root.current?.contains(el)),
        tracker: attempt,
        now: tick,
        paused: () => lookupOpenMs() - lookupAt.current,
      }),
    [api, attempt],
  );
  // Tutor-Engine v3: Aufgaben-Prüfung als Warnzähler (§4.2) und Lernermodell zum Rundenstart (§3.1, verzögert).
  useEffect(() => {
    lintOnce(task);
    if (!learnerNow()) scheduleLearner();
  }, [task]);
  const hasFb = fb !== null;
  useEffect(() => {
    if (hasFb) scheduleLearner();
  }, [hasFb]);

  const solution = task.answer;
  // „Gleich nochmal“ der Fehler-Karte: ein anderer Lückensatz zum selben Muster aus dem Vorrat (einmal je Aufgabe gewählt).
  const again = useMemo(
    () => againFromPool(task, { seen: new Set(Array.isArray(doc?.seen) ? (doc.seen as unknown[]).map(String) : []), ...(roundKeys ? { avoid: roundKeys } : {}) }),
    // Der Satz bleibt für die Aufgabe fest (er soll nicht wechseln, wenn die Antwort gespeichert ist und `seen` sich ändert).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [task],
  );
  // Fehler finden an einer anderen gültigen Stelle: deren Lösung (für Anzeige und Claude).
  const errSpan: [number, number] | null = activeErr ?? err;
  const errAltHere =
    findTask && activeErr && err && (activeErr[0] !== err[0] || activeErr[1] !== err[1])
      ? ((task.x?.kind === 'find' ? task.x.errAlt : undefined)?.find((a) => a.err[0] === activeErr[0] && a.err[1] === activeErr[1]) ?? null)
      : null;
  const spotAnswer = errAltHere ? errAltHere.answer : solution;
  // Q0: richtig mit einer weiteren gültigen Fassung (`accepted`), nicht der Musterlösung → „Auch richtig“ + „Musterlösung: …“, ohne den
  // Vorspann „Richtig: <Musterlösung>.“ der Begründung (pc-rc-k1). Nicht bei Auswahl, Familien (`alt`), `other`, Einspruch und `errAlt`.
  const kwtKey = type === 'kwt' && task.x?.kind === 'kwt' ? task.x.key : null;
  const variantModel =
    fb &&
    !fb.dontKnow &&
    !fb.override &&
    fb.verdict === 'correct' &&
    !choiceType &&
    !errAltHere &&
    (!findTask || stage === 'replace') &&
    (fb.check?.kind === undefined || fb.check.kind === 'contraction' || fb.check.kind === 'uk') &&
    isVariant(fb.given, spotAnswer, kwtKey ? { kwtKey } : {})
      ? spotAnswer
      : null;
  // Q0: Abkürzung als Schlüsselwort klein getippt (mba): angenommen, die Lücke zeigt die richtige Schreibung, die Rückmeldung sagt es.
  const fixedCase = fb && kwtKey && !fb.dontKnow && fb.verdict === 'correct' ? caseFix(fb.given, kwtKey, solution) : null;
  const typedKind = !choiceType && !findTask;
  const gapKind = typedKind && !whole && (type === 'gap' || type === 'transform' || type === 'kwt');
  const scaff = type === 'gap' && (support || scaffolded(pStart)) && !noHelp && !noMask;
  const maskShown = gapKind && type !== 'kwt' && (scaff || tip >= 3);
  const mask = maskShown ? maskOf(solution, { firstLetter: tip >= 3 }) : null;
  // Jede Stufe der Tipp-Leiter zählt als Hilfe: H1 (Leitfrage) bis „Gut“, H2 (Formel) und H3 (erster Buchstabe) bis „Schwer“; der Zweitversuch wie H2/H3.
  const help: Help = { level: tip >= 2 || retry ? 2 : tip >= 1 ? 1 : 0 };
  // „Claude erklärt“ vor dem Prüfen (oder Claude sonst geöffnet) ist Hilfe-Stufe 1 (learning-scientist 02.11.2026, wie im Wörter-Trainer E5-05).
  const helpAt = (): Help => (help.level < 1 && companionOpenedSince(shownAt.current) ? { level: 1 } : help);

  useCompanionSee({
    area: 'grammar',
    label: `${t('grTitle')} · ${topicLabel}`,
    phase: fb ? 'feedback' : 'question',
    detail: task.options?.length ? `${task.prompt}\n${task.options.join(' / ')}` : task.prompt,
    ...(fb ? { reveal: `Solution: ${solution}. Learner: ${fb.given || '(empty)'}` } : { mask: [solution, ...task.accepted] }),
  });

  const elapsed = () => Math.max(0, Math.round(performance.now() - shownAt.current - (lookupOpenMs() - lookupAt.current)));
  /** S1-ZEIT (P4): Messwerte zum Zeitpunkt der Wertung (wie `ms`); Auswahl und das Antippen der Stelle sind `c`. Ohne Kontakt fehlen `fk`/`in`/`mx`. */
  const timing = (given: string): AttemptMeta =>
    attempt.meta({ start: shownAt.current, answer: given, base: choiceType || (findTask && stage === 'locate') ? 'c' : 't', second: !!retry, pl: promptChars(root.current) });
  const hintVisible = !!task.hint && (task.prompt.includes(task.hint) || type === 'gap' || type === 'transform');

  // ------------------------------------------------------------------ Prüfen

  /** `true`: die Rückmeldung steht (sonst kam erst die Leitfrage für den zweiten Versuch). */
  const finishCheck = (verdict: Verdict, check: GrammarCheck | null, given: string, extra: Partial<Fb> = {}, opts: { noRetry?: boolean } = {}): boolean => {
    // Erster Versuch falsch → Leitfrage statt Lösung; die Eingabe bleibt stehen. Nicht bei Auswahl, nicht im Wochen-Check, nicht bei „nicht sicher prüfbar“.
    // Satzkorrektur mit richtig verbessertem Zielfehler (Option A): keine Leitfrage – sie fragte nur nach der Regel, die er richtig angewandt hat.
    if (verdict === 'wrong' && !retry && !noHelp && !choiceType && !extra.unsure && !opts.noRetry) {
      firstWrong.current = given;
      setRetry(grammarRetryHint(task, tp ? topicLabel : null, hintVisible, { task, given, lang, ...(extra.tapped ? { tapped: extra.tapped } : {}) }));
      // Großpaket T: am Touch-Gerät kein automatisches Öffnen der Tastatur (`focusNow` tut dort ebenfalls nichts).
      if ((whole || type === 'correct') && profile === 'keys') root.current?.querySelector<HTMLTextAreaElement>('textarea')?.focus({ preventScroll: true });
      else api.focusNow();
      return false;
    }
    // Zeit: Gesamtzeit ab dem Einblenden über beide Versuche; bei „Fehler finden“ ab dem Fund der Stelle (§4.10).
    const ms = elapsed();
    // Großpaket T: am Touch-Gerät zählt das Antippen der Lücke (bis 1,5 s) nicht als Zögern.
    const firstKeyMs = Math.max(0, (firstKeyAt.current === null ? ms : Math.round(firstKeyAt.current - shownAt.current)) - tapLeadMs(shownAt.current));
    const helpNow = helpAt();
    const grade = learnGrade(type, verdict, { submitMs: ms, firstKeyMs }, helpNow, profile);
    // Satz-Antwort: Claudes Urteil kann später auf „richtig“ bzw. „falsch“ umstellen – mit der Note dieses Prüfzeitpunkts.
    const gr = sentTask ? { ok: learnGrade(type, 'correct', { submitMs: ms, firstKeyMs }, helpNow, profile), wrong: learnGrade(type, 'wrong', { submitMs: ms, firstKeyMs }, helpNow, profile) } : null;
    const tv: TutorVerdict = verdict === 'correct' ? (check?.kind === 'other' ? 'alt_ok' : 'correct') : verdict;
    setFb({
      verdict,
      check,
      given,
      dontKnow: false,
      grade,
      ms,
      help: helpNow,
      judged: 'local',
      unsure: false,
      override: false,
      tv,
      by: 'local',
      fitsGoal: null,
      dx: null,
      ask: false,
      ...(gr ? { gr } : {}),
      ...timing(given),
      ...extra,
    });
    if ((gapKind || findTask) && profile === 'touch') api.blur();
    return true;
  };

  /** Felder der Rückmeldung aus dem Urteil der Tutor-Engine. */
  const fromJudge = (j: Judgement): Partial<Fb> => ({
    tv: j.v,
    by: j.by,
    fitsGoal: j.fitsGoal,
    dx: j.dx,
    ask: j.askAi === 'button',
    ...(j.altWhy ? { altWhy: lang === 'de' ? j.altWhy.de : j.altWhy.en } : {}),
  });

  /** Claudes Ja: „Auch richtig“ (Art `other`), gebucht ohne Beleg; gemerkt in `fitAlt` beim Buchen. */
  const aiYes = (out: GrammarFitOut, given: string): Partial<Fb> => ({
    judged: 'ai',
    aiWhy: lang === 'de' ? out.why.de : out.why.en,
    tv: 'alt_ok',
    by: 'ai',
    fitsGoal: out.fitsGoal,
    unsure: false,
    ask: false,
    aiMsg: null,
    fit: { by: 'ai', pv: GRAMMAR_FIT_PV, a: given.trim() },
  });

  /** Claudes Ja zur Satz-Antwort (`mistake-why@2`, `ok`): derselbe Weg „Auch richtig“ wie `aiYes`, gemerkt in `fitAlt` beim Buchen. */
  const mwYes = (out: MistakeWhyOut, given: string): Partial<Fb> => ({
    judged: 'ai',
    aiWhy: lang === 'de' ? out.warum.de : out.warum.en,
    tv: 'alt_ok',
    by: 'ai',
    fitsGoal: out.fitsGoal,
    unsure: false,
    ask: false,
    aiMsg: null,
    fit: { by: 'ai', pv: MISTAKE_WHY_PV, a: given.trim() },
  });

  /** Eingaben für `mistake-why@2` (Satzform) zu einer Satz-Antwort: Zielfehler und Abweichungen rechnet die App selbst. */
  const checkVars = (given: string): MistakeWhyVars => {
    const f = type === 'correct' ? sentenceFix(task.prompt, solution, given) : null;
    const spot = mistakeSpot(given, solution);
    const known = (task.why ? task.why.ok.de : task.expl.de) || null;
    return {
      task: task.prompt,
      given: given.trim(),
      answer: solution,
      accepted: task.accepted,
      du: spot?.du ?? '',
      richtig: spot?.richtig ?? solution,
      known,
      pattern: promptPattern(task),
      sentence: {
        target: f?.target && f.fixed !== null ? { ...f.target, fixed: f.fixed } : null,
        // Umformung ohne Fehlersatz: jede Abweichung von der Lösung (Lösung gegen sich selbst = kein Zielfehler).
        devs: (f ?? sentenceFix(solution, solution, given)).elsewhere,
      },
      uiLang: lang,
    };
  };

  /**
   * Claude prüft die Satz-Antwort (ein Aufruf). Ein Ja macht aus „falsch“/„unsicher“ „Auch richtig“ – solange die Antwort noch nicht gebucht
   * ist; „Weiter“ während der Prüfung bricht sie ab und bucht das Urteil der App (eine gebuchte Antwort lässt sich nicht nachträglich ändern).
   */
  const startCheck = (given: string): void => {
    void mc.run(checkVars(given)).then((r) => {
      const out = r.out;
      // Nach „Weiter“ oder Verlassen kommt kein Ergebnis mehr an (`mc.cancel` verwirft es): gebucht wird erst danach.
      if (!out) return;
      // Ziel getroffen: bei der Satzkorrektur muss der Zielfehler verbessert sein (Claudes `fitsGoal` allein reicht nicht).
      const goal = out.fitsGoal && (type !== 'correct' || sentenceFix(task.prompt, solution, given).fixed === true);
      setFb((cur) => {
        if (!cur || !cur.sc || cur.override || cur.dontKnow || cur.verdict === 'correct' || legacyNorm(cur.given) !== legacyNorm(given)) return cur;
        const base: GrammarCheck = cur.check ?? { verdict: 'wrong', ops: [], needsJudge: false };
        // Ja + Ziel: voll richtig (Art `alt`: BKT-Schritt, Musterbeleg); Ja ohne Ziel: „Auch richtig“ ohne Beleg (Art `other`, Zielform-Angebot).
        if (out.ok && goal) return { ...cur, verdict: 'correct', check: { ...base, verdict: 'correct', kind: 'alt', needsJudge: false }, grade: cur.gr?.ok ?? cur.grade, ...mwYes(out, given), aiFull: true };
        if (out.ok) return { ...cur, verdict: 'correct', check: asAlsoRight(base), ...mwYes(out, given) };
        // Nein bei „unsicher“: jetzt „falsch“ (Untertitel, Zähler und Buchung folgen dem Urteil); Zielfehler verbessert → weiter `aside`.
        if (cur.unsure && cur.verdict === 'near') return { ...cur, verdict: 'wrong', unsure: false, tv: 'wrong', check: { ...base, verdict: 'wrong' }, grade: cur.gr?.wrong ?? cur.grade };
        return cur;
      });
    });
  };

  /** „Claude fragen, warum“ an einer Satz-Antwort (ohne Zustimmung kein Selbststart; nach einem Fehler der Neuversuch des Nutzers). */
  const askCheck = (): void => {
    if (!fb || mc.busy || fb.dontKnow) return;
    setFb({ ...fb, sc: true });
    startCheck(fb.given);
  };

  /** Kein Ja von Claude: Meldung je Fehlerart (§6.4). `null` = übersprungen oder abgebrochen (das lokale Urteil bleibt, der Knopf auch). */
  const aiNotYes = (r: FitResult | null, wasAsk: boolean): Partial<Fb> => {
    if (!r) return { ask: wasAsk };
    if (r.out) return { ask: false, aiMsg: r.out.fits ? 'unsure' : 'no', aiNoWhy: r.out.fits ? null : lang === 'de' ? r.out.why.de : r.out.why.en };
    switch (r.err) {
      case 'busy':
      case 'signin':
      case 'retry':
        return { ask: true, aiMsg: r.err };
      case 'off':
        logWarn('grammar:fit', { message: 'Claude nicht verfügbar' }, task.key);
        return { ask: false, aiMsg: null };
      case 'final':
      case 'bug':
      case 'limit':
        return { ask: false, aiMsg: r.err };
      default:
        return { ask: wasAsk };
    }
  };

  /** Eingaben für `grammar-fit@2` zu einer Antwort (Lücke, Umformung, Schlüsselwort, ganzer Satz oder Ersatz der Stelle). */
  const fitVars = (given: string): GrammarFitVars => {
    const common = {
      topic: topicLabel,
      pattern: pattern ? techName(pattern, 'en') : null,
      rule: pattern ? pattern.form.en : null,
      goal: task.goal ? task.goal.en : null,
      accepted: [...task.accepted, ...(task.alt ?? [])].slice(0, 6),
      given: given.trim(),
      uiLang: lang,
    };
    if (findTask && errSpan) {
      const whole2 = (fill: string): string => [...wordsOfPrompt.slice(0, errSpan[0]), fill.trim(), ...wordsOfPrompt.slice(errSpan[1] + 1)].filter(Boolean).join(' ');
      return { ...common, accepted: errAltHere ? [...errAltHere.accepted].slice(0, 6) : common.accepted, mode: 'replace', task: task.prompt, sentence: whole2(given), expected: whole2(spotAnswer) };
    }
    if (whole || type === 'correct') return { ...common, mode: 'transform', task: task.prompt, sentence: given.trim(), expected: solution };
    const base = type === 'transform' ? (task.prompt.split('→').pop() ?? '').trim() : task.prompt;
    const full = (fill: string): string => base.replace(GAP, fill.trim());
    return { ...common, mode: type === 'kwt' ? 'kwt' : type === 'transform' ? 'transform' : 'gap', task: base, sentence: full(given), expected: full(solution) };
  };

  /**
   * Urteil der Tutor-Engine für eine getippte Antwort (§2.1): „Auch richtig“ zuerst (Lösung, Familien, `alt`, `fitAlt`, `errAlt`), dann die
   * Diagnose. Unsicher → automatisch Claude nur mit `sampleConfirmed` und Tagesbremse, sonst `near` mit Knopf „Claude fragen“ (ohne KI ohne Knopf).
   */
  const settleTyped = (given: string, word?: string): void => {
    const j = judge(task, given, { fitAlt: readFitAlt(doc), aiState: fitAiState(), model: learnerNow(), ...(findTask && errSpan ? { tapped: errSpan } : {}) });
    const res = j.check;
    const at = word !== undefined ? { tapped: word } : {};
    const jx = fromJudge(j);
    if (j.v === 'correct') {
      // Gültige andere Korrektur (`errAlt`) oder Emrahs früherer Einspruch (`fitAlt` by me): richtig, voll gebucht.
      const check: GrammarCheck = res.verdict === 'correct' ? res : { ...res, verdict: 'correct', ...(j.altWhy ? { kind: 'alt' as const } : {}) };
      finishCheck('correct', check, given, { ...jx, ...at });
      return;
    }
    if (j.v === 'alt_ok') {
      // Lokal (`alt`, Familie) oder Claudes früheres Ja (`fitAlt` by ai, ohne neuen Aufruf).
      finishCheck('correct', j.by === 'ai' ? asAlsoRight(res) : res, given, { ...jx, ...at, ...(j.by === 'ai' ? { judged: 'ai' as const } : {}) });
      return;
    }
    if (j.v === 'near') {
      finishCheck('near', res, given, { ...jx, ...at });
      return;
    }
    // Satz-Antwort (Option A): die Rückmeldung steht sofort, Claude prüft danach von selbst (nur mit Zustimmung, nicht bei unverändertem Satz).
    const autoCheck = sentTask && mistakeAutoOk() && !sameSentence(given, task.prompt);
    // Zielfehler richtig verbessert, Abweichung woanders: keine Leitfrage, gebucht ohne BKT-Schritt und ohne Fehlersatz (solange Claude nicht Ja sagt).
    const fixedHere = sentTask && type === 'correct' && sentenceFix(task.prompt, solution, given).fixed === true;
    const asideX = fixedHere ? { aside: true } : {};
    if (j.v === 'unsure') {
      const local = (r: FitResult | null): void => {
        finishCheck('near', res, given, { ...jx, ...at, judged: 'noai', unsure: true, ...asideX, ...aiNotYes(r, j.askAi !== 'no') });
      };
      if (autoCheck) {
        attempt.send(elapsed(), promptChars(root.current));
        if (finishCheck('near', res, given, { ...jx, ...at, judged: 'noai', unsure: true, ask: false, sc: true, ...asideX })) startCheck(given);
        return;
      }
      // Satz-Antwort ohne Zustimmung: dieselbe Fehler-Karte; „Claude fragen, warum“ dort ersetzt den Knopf „Claude fragen“ (prüft und erklärt).
      if (sentTask && j.askAi !== 'auto') {
        finishCheck('near', res, given, { ...jx, ...at, judged: 'noai', unsure: true, ask: false, ...asideX });
        return;
      }
      if (j.askAi === 'auto' && !blind) {
        // S1-ZEIT (P4-Nacharbeit): Antwortzeit beim Tippen auf „Prüfen“, ohne das Warten auf Claude.
        attempt.send(elapsed(), promptChars(root.current));
        runFit(fit.ctl, fit.judge(`${task.topic}|${task.key}`, fitVars(given)), (out) => finishCheck('correct', asAlsoRight(res), given, { ...jx, ...at, ...aiYes(out, given) }), local);
        return;
      }
      finishCheck('near', res, given, { ...jx, ...at, judged: 'noai', unsure: true });
      return;
    }
    if (autoCheck) {
      attempt.send(elapsed(), promptChars(root.current));
      if (finishCheck('wrong', res, given, { ...jx, ...at, ask: false, sc: true, ...asideX }, { noRetry: fixedHere })) startCheck(given);
      return;
    }
    finishCheck('wrong', res, given, { ...jx, ...at, ...asideX }, { noRetry: fixedHere });
  };

  /** „Claude fragen“ nach der Rückmeldung (Knopf, auch „Erneut versuchen“): stuft nur hoch, nie herunter. */
  const askNow = (): void => {
    if (!fb || fit.busy || fit.ctl.current) return;
    const given = fb.given;
    const refresh = fb.aiMsg === 'retry';
    const wasCheck = fb.check;
    runFit(
      fit.ctl,
      fit.judge(`${task.topic}|${task.key}`, fitVars(given), { refresh }),
      (out) => setFb((cur) => (cur ? { ...cur, verdict: 'correct', check: asAlsoRight(wasCheck ?? { verdict: 'wrong', ops: [], needsJudge: false }), ...aiYes(out, given) } : cur)),
      (r) => setFb((cur) => (cur ? { ...cur, ...aiNotYes(r, true) } : cur)),
    );
  };

  const submit = () => {
    if (fb || fit.ctl.current) return;
    // S1-ZEIT: ein früheres Senden (erster Versuch vor dem Hinweis) gilt nicht für diesen Versuch.
    attempt.unsend();
    if (choiceType) {
      if (chosen === null) return;
      if (type === 'mc') {
        const opt = (task.options ?? [])[chosen] ?? '';
        finishCheck(checkGrammar(task, opt).verdict, checkGrammar(task, opt), opt, { picked: opt });
      } else {
        const pick = MEANING_KEYS[chosen] ?? 'a';
        const res = checkMeaning(task, pick);
        finishCheck(res.verdict, res, pick, { picked: pick });
      }
      return;
    }
    if (findTask) {
      if (stage === 'locate') {
        if (!tapped) return;
        const res = checkFind(task, { tapped });
        if (res.found && err) {
          // Stelle gefunden (auch eine andere gültige Stelle, `errAlt`): weiter mit dem Ersatz. Die Zeit zählt ab hier.
          setActiveErr(res.altErr ?? err);
          setStage('replace');
          shownAt.current = tick();
          firstKeyAt.current = null;
          lookupAt.current = lookupOpenMs();
          attempt.reset();
          typed.current = '';
          api.focusNow();
          return;
        }
        if (res.found) {
          // (err === null kann hier nicht gefunden werden – nur „Kein Fehler“.)
          return;
        }
        missLocate(wordsOfPrompt.slice(tapped[0], tapped[1] + 1).join(' '), res);
        return;
      }
      const given = typed.current;
      // Ein Wort zu viel (Ersatz leer, `checkFind` wertet leer dann als richtig): leer prüfen ist hier die Lösung. Vorher blieb „Prüfen“ wirkungslos (Altbefund grammarPatterns, Profil touch).
      if (!given.trim() && spotAnswer.trim()) return;
      settleTyped(given, tappedWord());
      return;
    }
    let given: string;
    if (whole || type === 'correct') given = text;
    else {
      given = typed.current;
      if (tip >= 3 && mask) {
        const first = mask[0];
        if (first?.kind === 'slot' && first.hint && hintOffset(mask, given) === 1) given = first.hint + given;
      }
    }
    if (!given.trim()) return;
    settleTyped(given);
  };

  /** Auswahl: erster Kontakt (S1-ZEIT) und Wahl. */
  const pick = (i: number) => {
    if (fb) return;
    attempt.contact(tick(), lookupOpenMs() - lookupAt.current);
    setChosen(i);
  };

  const tappedWord = (): string | undefined => (tapped ? wordsOfPrompt.slice(tapped[0], tapped[1] + 1).join(' ') : undefined);

  /** Stelle verfehlt (oder „Kein Fehler“ bei einem Satz mit Fehler): erst Leitfrage und ein zweiter Versuch, dann die Auflösung. */
  const missLocate = (word: string, res: GrammarCheck) => {
    if (locateMisses < 1 && !noHelp) {
      setLocateMisses(1);
      setRetry(grammarRetryHint(task, tp ? topicLabel : null, false, { task, tapped: word, lang }));
      setTapped(null);
      return;
    }
    const ms = elapsed();
    finishCheck('wrong', res, word, { tapped: word, grade: 1, ms, help: helpAt() });
  };

  const noError = () => {
    if (fb || !findTask) return;
    attempt.contact(tick(), lookupOpenMs() - lookupAt.current);
    const res = checkFind(task, { tapped: 'none' });
    if (res.verdict === 'correct') finishCheck('correct', res, '', { tapped: 'none', picked: 'none' });
    else missLocate('none', res);
  };

  const dontKnow = () => {
    if (fb) return;
    if (fit.ctl.current) {
      abandonFit(fit.ctl);
      fit.cancel();
    }
    const spot = findTask && stage === 'replace' ? tappedWord() : undefined;
    setFb({
      verdict: 'wrong',
      check: null,
      given: '',
      dontKnow: true,
      grade: 1,
      ms: elapsed(),
      help,
      judged: 'local',
      unsure: false,
      override: false,
      tv: 'wrong',
      by: 'local',
      fitsGoal: null,
      dx: null,
      ask: false,
      ...timing(typed.current || text),
      ...(spot ? { spot } : {}),
    });
    api.blur();
  };

  /**
   * „Ich lag richtig“: zählt allein auf Emrahs Tipp (§1 Frage 4) und wird für diese Aufgabe gemerkt (`fitAlt` by me, Liste für den Lehrer).
   * Bei eindeutigem Formfehler (Diagnose `form`/`auxform`) erst „Sicher?“; mit Zustimmung zur KI prüft Claude gleichzeitig (stuft nur hoch).
   */
  const override = () => {
    if (!fb) return;
    if (formMistake(fb) && !fb.sure) {
      setFb({ ...fb, sure: true });
      const ai = fitAiState();
      if (fb.ask && ai.available && ai.confirmed && ai.budgetLeft > 0 && fb.aiMsg !== 'no' && fb.aiMsg !== 'unsure') askNow();
      return;
    }
    overrideNow();
  };
  const overrideNow = () => {
    if (!fb) return;
    if (fit.ctl.current) {
      abandonFit(fit.ctl);
      fit.cancel();
    }
    mc.cancel();
    setFb({
      ...fb,
      verdict: 'correct',
      grade: Math.min(3, Math.max(2, fb.grade)) as Grade,
      override: true,
      tv: 'correct',
      by: 'me',
      ask: false,
      aiMsg: null,
      how: 'me',
      sure: false,
      ...(fb.given.trim() && !fb.dontKnow ? { fit: { by: 'me' as const, pv: GRAMMAR_FIT_PV, a: fb.given.trim() } } : {}),
    });
  };
  const cancelSure = () => {
    if (fb) setFb({ ...fb, sure: false });
  };

  /** „Als richtig werten“ (Claude: das Zielmuster in anderer Form): wie „Ich lag richtig“, dann voll gebucht. */
  const counts = () => {
    if (!fb) return;
    mc.cancel();
    setFb({
      ...fb,
      verdict: 'correct',
      grade: Math.min(3, Math.max(2, fb.grade)) as Grade,
      override: true,
      tv: 'correct',
      by: 'me',
      ask: false,
      aiMsg: null,
      how: 'counts',
      fit: { by: 'me', pv: GRAMMAR_FIT_PV, a: fb.given.trim() },
    });
  };

  /** Zielform-Zweitversuch nach „Auch richtig“ mit anderem Muster: die App bewertet selbst (ohne Claude), halbes Gewicht beim Buchen. */
  const tryTarget = (value: string) => {
    if (!fb || fb.target) return;
    const j = judge(task, value, { fitAlt: {}, aiState: { available: false, confirmed: false, budgetLeft: 0 }, targetRetry: true, ...(findTask && errSpan ? { tapped: errSpan } : {}) });
    const ok = j.v === 'correct' || j.v === 'near' || (j.v === 'alt_ok' && j.kind === 'alt');
    setFb({ ...fb, target: { given: value.trim(), ok } });
  };

  /** Die bewertete Antwort, wie „Weiter“ sie bucht (auch beim Verlassen, Punkt 4). */
  const answerOf = (fb: Fb): GrammarAnswer & AttemptTiming => {
    const tj: GrammarAnswer['tj'] = {
      v: TJ_V[fb.tv],
      ...(fb.dx && fb.dx.cause !== 'unknown' ? { h: fb.dx.cause } : {}),
      ...(fb.dx?.known && fb.dx.vs && fb.tv === 'wrong' ? { vs: fb.dx.vs } : {}),
    };
    const alt = fb.check?.kind === 'other' && !fb.override;
    const sameAsFirst = firstWrong.current !== null && legacyNorm(firstWrong.current) === legacyNorm(fb.given);
    const a: GrammarAnswer & AttemptTiming = fb.target?.ok
      ? {
          // Zielform im Zweitversuch richtig: halbes Gewicht (Hilfe-Stufe 1), ohne `firstWrong`, nicht mehr „Auch richtig“.
          kind: 'g',
          t: nextT(),
          day,
          lang,
          ctx,
          task,
          given: fb.target.given,
          dontKnow: false,
          verdict: 'correct',
          grade: 2,
          ms: fb.ms,
          help: { level: 1 },
          judged: 'local',
          dev: profile === 'touch' ? 't' : 'k',
          tj: { v: 'c' },
          ...(fb.fit ? { fit: fb.fit } : {}),
          // S1-ZEIT: die Zielform ist ein zweiter Versuch.
          ...pickAttempt(fb),
          n: 2,
        }
      : {
          kind: 'g',
          t: nextT(),
          day,
          lang,
          ctx,
          task,
          given: fb.given,
          dontKnow: fb.dontKnow,
          verdict: fb.verdict,
          grade: fb.override ? 3 : fb.grade,
          ms: fb.ms,
          help: fb.help,
          judged: fb.judged,
          ...(alt ? { alt: true } : {}),
          dev: profile === 'touch' ? 't' : 'k',
          ...(fb.override ? { override: true } : {}),
          ...(fb.aside && fb.verdict !== 'correct' && !fb.override && !fb.dontKnow ? { aside: true as const } : {}),
          ...(retry && firstWrong.current !== null && !(alt && sameAsFirst) ? { firstWrong: firstWrong.current } : {}),
          tj,
          ...(maskShown ? { sup: true as const } : {}),
          ...(fb.fit ? { fit: fb.fit } : {}),
          ...pickAttempt(fb),
        };
    return fb.void ? { ...a, void: true } : fb.xt ? { ...a, xt: true } : a;
  };

  // Punkt 4 (LS3): geprüft, aber nicht mit „Weiter“ bestätigt → beim Verlassen buchen. `booked`: die beim Verbergen gebuchte Antwort
  // (derselbe Zeitstempel geht später mit „Weiter“ weiter, ohne zweites Speichern); `done`: endgültig weitergegeben. Nie während Claude prüft.
  const booked = useRef<(GrammarAnswer & AttemptTiming) | null>(null);
  const done = useRef(false);
  // Beim Verbergen schon gebucht: was die Wertung ändern würde („Ich lag richtig“, „Claude fragen“, „Als richtig werten“, Zielform) bliebe
  // wirkungslos (das spätere „Weiter“ führt nur die gebuchte Antwort weiter) – nicht anbieten.
  const [held, setHeld] = useState(false);
  const leaveNow = (mode: 'stay' | 'go'): void => {
    // Ein Fehler beim Buchen darf das Verlassen nie aufhalten (Aushängen, ✕, Seite weg): protokollieren, nicht werfen.
    try {
      if (!onLeave || !fb || done.current) return;
      // Claude prüft die Antwort gerade nach („Claude fragen“): offen lassen, nichts buchen.
      const aiOpen = fit.busy && fb.verdict !== 'correct' && !fb.override && !fb.dontKnow;
      // Satz-Antwort: prüft Claude noch, wird die Prüfung abgebrochen und das Urteil der App gebucht – wie bei „Weiter“.
      if (fb.sc && mc.busy) mc.cancel();
      if (mode === 'stay') {
        if (booked.current || aiOpen) return;
        booked.current = answerOf(fb);
        onLeave(booked.current, 'stay');
        setHeld(true);
        return;
      }
      if (!booked.current && aiOpen) return;
      done.current = true;
      onLeave(booked.current ?? { ...answerOf(fb), left: true }, 'go');
    } catch (err) {
      logError('leave:book', err, task.key);
    }
  };
  const leaveRef = useRef(leaveNow);
  useEffect(() => {
    leaveRef.current = leaveNow;
  });
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') leaveRef.current('stay');
    };
    const onHide = () => leaveRef.current('stay');
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
      leaveRef.current('go');
    };
  }, []);
  useEffect(() => {
    if (!hasFb || !onLeave) return;
    return registerLeaveBook(() => leaveRef.current('go'));
  }, [hasFb, onLeave]);

  const next = () => {
    if (!fb || done.current) return;
    if (fit.ctl.current) {
      abandonFit(fit.ctl);
      fit.cancel();
    }
    // Satz-Antwort: Claude prüft noch → abbrechen, gebucht wird das Urteil der App (Option A, die einfache Lösung).
    if (mc.busy) mc.cancel();
    done.current = true;
    // Beim Verbergen schon gespeichert: dieselbe Antwort (Zeitstempel) geht weiter, gespeichert wird nicht noch einmal.
    const a = booked.current ?? answerOf(fb);
    const kind = onDone(a);
    if (kind === 'typed') api.focusNow();
    else api.blur();
  };

  // Klausur: das Ergebnis steht fest → sofort weiter, bevor die Rückmeldung gezeichnet wird (kein Aufblitzen der Lösung).
  useLayoutEffect(() => {
    if (blind && fb) next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blind, fb]);

  const primaryGo = () => {
    if (fb) next();
    else submit();
  };

  useHotkeys(
    {
      enter: () => {
        if (useLookup.getState().req) return;
        if (fb) next();
        else if (!choiceType || chosen !== null) submit();
      },
    },
    api.isInput,
  );

  // ------------------------------------------------------------------ Erklärung

  const picked = fb?.picked;
  // Rückmeldung der Tutor-Engine (§5, `composeFeedback`): Ziel → Urteil (Kopf) → seine Form → Grund → höchstens ein Extra → Handlung.
  const composed: { model: ExplanationModel; action: FeedbackAction; lesson: boolean } | null = useMemo(() => {
    if (!fb) return null;
    const verdict: ResultVerdict = fb.dontKnow ? 'dontKnow' : fb.override ? 'ok' : fb.verdict === 'correct' ? 'ok' : fb.verdict === 'near' ? 'near' : 'wrong';
    const m0 = tighten(
      grammarExplanation({
        task,
        verdict,
        given: fb.given,
        variant: variantModel !== null,
        ...(picked !== undefined ? { picked } : {}),
        ...(fb.tapped !== undefined && !(findTask && stage === 'replace') ? { tapped: fb.tapped } : {}),
        lang,
        learning,
      }),
    );
    // „Auch richtig“ zählt nur bei Art `other` als solches; eine lokale Familie (`alt`) und `errAlt` sind richtig (voll gebucht).
    // Claudes Ja mit Ziel (Satz-Antwort): „Auch richtig“ mit Claudes Begründung, aber voll gebucht – ohne „Als richtig werten“.
    const v: TutorVerdict = fb.override ? 'correct' : fb.tv === 'alt_ok' && fb.check?.kind !== 'other' && !fb.aiFull ? 'correct' : fb.tv;
    const out = composeFeedback({
      base: m0,
      v,
      by: fb.by,
      fitsGoal: fb.fitsGoal,
      dontKnow: fb.dontKnow,
      override: fb.override,
      dx: fb.dx,
      pat: patId,
      hyps: learnerNow()?.hyps ?? [],
      aiWhy: fb.aiWhy ?? null,
      altWhy: fb.altWhy ?? null,
      askAi: fb.ask ? 'button' : 'no',
      targetTried: !!fb.target || noHelp,
      texts: {
        altNoCount: t('grAltNoCount'),
        byMe:
          fb.by === 'me'
            ? fb.how === 'counts'
              ? { head: t('ttJgCountedHead'), text: t('ttJgCountedWhy') }
              : { head: t('ttJgByMeHead'), text: t(fb.override ? 'ttJgByMeWhy' : 'ttJgByMeEarlier') }
            : null,
        unsure: { head: t('ttJgUnsureHead'), text: t('ttJgUnsureWhy', { want: findTask ? spotAnswer : solution }) },
        claudeHead: t('ttJgClaudeHead'),
      },
    });
    const m = out.model;
    // Tutor-Engine (S3, Rang 3): zweiter Fehler mit derselben Ursache am selben Muster → Mini-Lektion statt Abfrage (Vorschau; gebucht wird mit „Weiter“).
    if (tutorOn && pattern && fb.verdict === 'wrong' && !fb.override) {
      // Wie die Buchung mit „Weiter“: Hilfe und Zweitversuch (`retry` steht genau dann, wenn es einen ersten Fehlversuch gab) gehen mit ein.
      const fact = factOf(
        {
          task,
          verdict: fb.verdict,
          dontKnow: fb.dontKnow,
          help: fb.help,
          ...(retry ? { firstWrong: '' } : {}),
          ...(fb.dx && fb.dx.cause !== 'unknown' ? { tj: { v: 'w' as const, h: fb.dx.cause } } : {}),
        },
        task.errorT === null && !task.c1 && !plantedOf(task),
      );
      const model0 = learnerNow();
      if (tutorPreview(fact, model0).move === 'explain') {
        // Ziel → deine Antwort mit Grund (Pflichtfrage 3) → Regel → Kontrast oder Beispiel; höchstens 3 Zeilen ohne die Zielzeile.
        const own = m.lines.find((l) => l.k === 'yours') ?? m.lines.find((l) => l.k === 'mistake') ?? null;
        const mini = miniLesson(pattern, contrastProof(fb.dx, patId, model0?.hyps ?? []), lang, own);
        const goal = m.lines.filter((l) => l.k === 'pattern').slice(0, 1);
        return { model: { ...m, lines: [...goal, ...mini.lines], examples: mini.examples, ai: false }, action: 'next' as const, lesson: true };
      }
    }
    // „Kein Fehler“ gewählt (intern 'none'): in „Deine Antwort“ steht der Name des Knopfs, nicht das Rohwort.
    const model = fb.picked === 'none' || fb.tapped === 'none' ? { ...m, lines: m.lines.map((l) => (l.k === 'yours' && l.given === 'none' ? { ...l, given: t('exNoError') } : l)) } : m;
    return { model, action: fb.aiFull ? 'next' : out.action, lesson: false };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fb, lang, learning, task, findTask, stage, patId, noHelp, tutorOn, retry]);
  const lesson = composed?.lesson ?? false;
  const model = composed?.model ?? null;

  // UX-Audit U1: Während Claude eine schon bewertete Antwort nachprüft („Claude fragen“), steht das Urteil neutral auf „Wird geprüft …“ –
  // nie erst rot und dann grün. Die Lücke zeigt dabei nur die eigene Antwort, ohne Strich und ohne Lösung.
  const checking = !!fb && (fit.busy || (!!fb.sc && mc.busy)) && fb.verdict !== 'correct' && !fb.override && !fb.dontKnow;
  const judged: ResultVerdict = !fb ? 'ok' : fb.dontKnow ? 'dontKnow' : fb.override ? 'ok' : fb.verdict === 'correct' ? 'ok' : fb.verdict === 'near' ? 'near' : 'wrong';
  const rv: ResultVerdict = checking ? 'unchecked' : judged;
  const depth: ExplainDepth = explainDepth({ verdict: judged, p, learning });

  // ------------------------------------------------------------------ Hinweise (Tipp-Leiter und Zweitversuch)

  const tipText = (): string => {
    if (tip === 1) return pattern ? `${t('gxHintPattern')}: ${lang === 'de' ? pattern.nudge.de : pattern.nudge.en}` : formHint(task, lang);
    if (tip >= 2) return pattern ? `${t('gxHintFormula')}: ${lang === 'de' ? pattern.form.de : pattern.form.en}` : (task.hint ?? formHint(task, lang));
    return '';
  };
  const retryText = (r: GrammarRetryHint): string =>
    r.kind === 'nudge' ? r.text : r.kind === 'hint' ? t('rhGrammarHint', { hint: r.text }) : r.kind === 'topic' ? t('rhGrammarTopic', { topic: r.name }) : t('rhGrammarVerb');
  const hint = fb ? null : retry ? { text: retryText(retry), tone: 'near' as const } : tip > 0 && tipText() ? { text: tipText(), tone: 'hint' as const } : null;

  // Hinweisleiter (Tutor-Engine, Rang 1): Leitfrage → Formel → erster Buchstabe (nur bei Lücken).
  const maxTip = maxHint(task);
  const canTip = !noHelp && !retry && !fb && tip < maxTip && !(findTask && stage === 'locate');
  const secondary: ShellSecondary[] = [
    ...(findTask && stage === 'locate' ? [{ id: 'noError' as const, label: t('exNoError'), onClick: () => noError(), testId: 'no-error' }] : []),
    ...(canTip ? [{ id: 'hint' as const, label: t('exHint'), onClick: () => moreTip(), testId: 'hint' }] : []),
    // Emrah 05.11.2026 („Aufgabe richtig – warum ‚Lösung gezeigt‘?“): Ist eine Option gewählt, gibt es kein „Weiß ich nicht“ mehr direkt über
    // „Prüfen“ (am Handy liegt es genau dort, ein Fehltipp machte die richtige Wahl zu „Lösung gezeigt“). Wählt man nichts, bleibt es.
    ...(choiceType && chosen !== null ? [] : [{ id: 'dontKnow' as const, label: t('exDontKnow'), onClick: () => dontKnow(), testId: 'dont-know' }]),
  ];
  function moreTip(): void {
    setTip((v) => Math.min(3, v + 1) as 1 | 2 | 3);
    if (!choiceType && !findTask) api.focusNow();
  }

  // ------------------------------------------------------------------ Satz und Eingabe

  const src = { area, source: `grammar/${task.topic}` };
  const gapState: GapState = !fb || checking ? 'input' : fb.verdict;
  const gapReveal = fb && !checking && fb.verdict === 'wrong' && gapKind ? { solution, given: fb.given.trim() ? fb.given : null } : null;
  // Ganzer Satz (Satzkorrektur, Umformung ohne Lücke): nach falsch oder „Weiß nicht“ steht die Lösung im Feld, die eigene Antwort durchgestrichen darüber.
  const sentReveal = fb && !checking && !fb.override && fb.verdict === 'wrong' && !gapKind ? { solution, given: fb.given.trim() ? fb.given : null } : null;
  const gapNode = (
    <KineticGap
      label={t('grGapLabel')}
      maxLength={Math.max(40, solution.length + 16)}
      state={gapState}
      mask={mask}
      shown={fb ? (fixedCase ?? fb.given) : null}
      reveal={gapReveal}
      silent
      busy={fit.busy}
      onChange={(v, info) => {
        typed.current = v;
        if (info.firstKey && firstKeyAt.current === null) firstKeyAt.current = performance.now();
      }}
      onEnter={() => primaryGo()}
    />
  );
  // Signalwort des Musters leuchtet bei Tipp 1 im Satz auf.
  const lit = (sentence: string): [number, number] | null => {
    const sp = tip >= 1 && pattern && !fb ? markSpans(sentence, pattern.signals)[0] : undefined;
    return sp ? [sp[0], sp[1]] : null;
  };
  const sentenceWithSlot = (sentence: string, slot: ReactNode) => {
    const m = GAP.exec(sentence);
    if (!m) return <EnglishText as="p" text={sentence} {...src} />;
    const hl = lit(sentence);
    return (
      <EnglishText
        as="p"
        testId="sentence"
        text={sentence}
        {...src}
        {...(hl && (hl[1] <= m.index || hl[0] >= m.index + m[0].length) ? { highlight: hl } : {})}
        slot={{ start: m.index, end: m.index + m[0].length, node: slot }}
      />
    );
  };

  let prompt: ReactNode;
  let answer: ReactNode = null;
  const solved = task.prompt.includes('___') ? task.prompt.replace(GAP, solution) : null;

  if (type === 'mc') {
    const shown = fb ? (fb.verdict === 'correct' ? (fb.picked ?? '') : solution) : chosen !== null ? ((task.options ?? [])[chosen] ?? '') : '';
    prompt = sentenceWithSlot(
      task.prompt,
      <span className="lx-gap" data-testid="gap" data-state={!fb ? 'input' : fb.verdict === 'correct' ? 'correct' : 'reveal'} style={{ width: 'auto' }}>
        {shown || '   '}
      </span>,
    );
    const opts = task.options ?? [];
    const why: Partial<Record<number, string>> = {};
    // Politur P3: mit der Fehler-Karte (neue Grammatik) steht der Warum-Satz genau einmal – in der Karte, nicht zusätzlich unter der Option.
    if (model && fb && fb.verdict === 'wrong' && chosen !== null && !mod) {
      const yours = model.lines.find((l) => l.k === 'yours');
      if (yours && yours.k === 'yours') why[chosen] = yours.text;
    }
    answer = (
      <Choices
        options={opts}
        chosen={chosen}
        correct={opts.indexOf(solution) >= 0 ? opts.indexOf(solution) : null}
        revealed={!!fb}
        onPick={pick}
        lang="en"
        collapse={profile === 'touch'}
        why={why}
        label={t('trChoicesLabel')}
        testId="choices"
      />
    );
  } else if (type === 'meaning' && task.x?.kind === 'meaning') {
    const x = task.x;
    prompt = (
      <p lang={lang} data-testid="meaning-q">
        {lang === 'de' ? x.q.de : x.q.en}
      </p>
    );
    const correctIdx = MEANING_KEYS.indexOf(task.answer as 'a' | 'b' | 'both');
    const why: Partial<Record<number, string>> = {};
    if (model && fb && fb.verdict === 'wrong' && chosen !== null && !mod) {
      const yours = model.lines.find((l) => l.k === 'yours');
      if (yours && yours.k === 'yours') why[chosen] = yours.text;
    }
    answer = (
      <Choices
        options={[x.a, x.b, t('gxMeaningBoth')]}
        langs={['en', 'en', lang]}
        chosen={chosen}
        correct={correctIdx >= 0 ? correctIdx : null}
        revealed={!!fb}
        onPick={pick}
        lang="en"
        collapse={profile === 'touch'}
        why={why}
        label={t('trChoicesLabel')}
        testId="choices"
      />
    );
  } else if (type === 'gap') {
    prompt = (
      <>
        {sentenceWithSlot(task.prompt, gapNode)}
        {task.hint && !task.prompt.includes(task.hint) && <Cue hint={task.hint} />}
      </>
    );
  } else if (type === 'kwt' && task.x?.kind === 'kwt') {
    const x = task.x;
    prompt = (
      <div className="flex flex-col gap-2">
        <EnglishText as="p" className="text-muted" text={x.from} {...src} testId="transform-from" />
        <p className="flex flex-wrap items-center gap-2">
          <span className="lx-t-meta text-muted">{t('gxKeyWord')}</span>
          <span className="rounded-[var(--radius-inline)] bg-surface px-2 py-0.5 font-semibold tracking-wide" lang="en" data-testid="kwt-key">
            {x.key}
          </span>
          <span className="lx-t-meta text-muted">{t('gxKwtWords', { min: x.words[0], max: x.words[1] })}</span>
        </p>
        {sentenceWithSlot(task.prompt, gapNode)}
      </div>
    );
  } else if (type === 'transform' && !whole) {
    const { from, target } = splitTransform(task.prompt);
    prompt = (
      <div className="flex flex-col gap-2">
        {from && <EnglishText as="p" className="text-muted" text={from} {...src} testId="transform-from" />}
        {sentenceWithSlot(target, gapNode)}
        {task.hint && !task.prompt.includes(task.hint) && <Cue hint={task.hint} />}
      </div>
    );
  } else if (findTask) {
    const words = wordsOfPrompt;
    if (fb) {
      // Wie c1x `Err`: das falsche Original-Wort ist nie grün. Es steht durchgestrichen mit der Korrektur daneben („~~hear~~ → hearing“);
      // grün nur bei richtiger Antwort und nur zusammen mit der Korrektur (ohne Korrektur, z. B. „streichen“, bleibt es rot).
      // Eigene Fassung zeigen bei „Auch richtig“, nach Einspruch und bei einer anderen gültigen Stelle (`errAlt`), sonst die Lösung der Stelle.
      const own = (fb.check?.kind === 'other' && !fb.override) || (fb.verdict === 'correct' && (errAltHere || fb.by === 'me')) ? fb.given.trim() : '';
      const fixText = own || spotAnswer.trim() || null;
      // Eigene Fassung mit Nachbarwörtern („is a lawyer“ für „lawyer“): die durchgestrichene Stelle wächst mit (G2), sonst stünde „is“ doppelt.
      const markSpan = errSpan ? (own ? fixSpan(words, errSpan, own) : ([errSpan[0], errSpan[1]] as [number, number])) : null;
      const marks = markSpan ? [{ span: markSpan, tone: fb.verdict === 'correct' && fixText ? ('ok' as const) : ('wrong' as const), ...(fixText ? { fix: fixText } : {}) }] : [];
      prompt = <SpotSentence words={words} pick="one" selected={null} onSelect={() => undefined} locked marks={marks} area={area} source={src.source} testId="spot-sentence" />;
    } else if (stage === 'locate') {
      prompt = (
        <SpotSentence
          words={words}
          pick="one"
          selected={tapped}
          onSelect={(w) => {
            attempt.contact(tick(), lookupOpenMs() - lookupAt.current);
            setTapped(w);
          }}
          area={area}
          source={src.source}
          testId="spot-sentence"
        />
      );
    } else if (errSpan) {
      const before = words.slice(0, errSpan[0]).join(' ');
      const after = words.slice(errSpan[1] + 1).join(' ');
      prompt = (
        <p lang="en" data-testid="spot-replace">
          {before && <span>{before} </span>}
          <span className="lx-diff-off mr-1" data-testid="spot-original">
            {words.slice(errSpan[0], errSpan[1] + 1).join(' ')}
          </span>
          {gapNode}
          {after && <span> {after}</span>}
        </p>
      );
    } else prompt = null;
  } else if (type === 'correct') {
    prompt = (
      <SentenceInput
        mode="free"
        value={text}
        onChange={(v) => {
          if (firstKeyAt.current === null) firstKeyAt.current = performance.now();
          setText(v);
        }}
        onSubmit={primaryGo}
        disabled={!!fb || fit.busy}
        reveal={sentReveal}
        testId="correct-input"
      />
    );
  } else {
    // Umformung ohne Lücke (ganzer Satz): Auftragssatz oben, leeres Feld darunter.
    prompt = (
      <div className="flex flex-col gap-3">
        <EnglishText as="p" text={task.prompt} {...src} testId="transform-from" />
        {task.hint && !task.prompt.includes(task.hint) && <Cue hint={task.hint} />}
        <SentenceInput
          mode="free"
          value={text}
          onChange={(v) => {
            if (firstKeyAt.current === null) firstKeyAt.current = performance.now();
            setText(v);
          }}
          onSubmit={primaryGo}
          disabled={!!fb || fit.busy}
          reveal={sentReveal}
          testId="correct-input"
        />
      </div>
    );
  }
  if (fit.phase === 'slow' && !fb) {
    answer = (
      <>
        {answer}
        <FitSlow phase={fit.phase} onSkip={fit.skip} />
      </>
    );
  }
  if (copyOpen && fb) {
    answer = (
      <>
        {answer}
        <CopyOnceField solution={type === 'correct' ? task.answer : (solved ?? solution)} />
      </>
    );
  }

  // ------------------------------------------------------------------ Satz-Antwort (Option A, 01.12.2026)

  const devText = (d: Deviation): string => (d.du && d.richtig ? t('dxDevSub', { du: d.du, richtig: d.richtig }) : d.du ? t('dxDevExtra', { du: d.du }) : t('dxDevMissing', { richtig: d.richtig }));
  /** „Den Fehler (sign → signed) hast du richtig verbessert. Abweichung woanders: …“ – nur Satzkorrektur, Zielfehler verbessert, Abweichung woanders. */
  /** `ask`: ohne Claudes Prüfung (keine Zustimmung, Tagesbremse leer) folgt der feste Satz „Die Musterlösung sagt hier …; frag Claude, …“. */
  const targetLine = (given: string, ask: boolean): string | null => {
    if (type !== 'correct') return null;
    const f = sentenceFix(task.prompt, solution, given);
    if (!f.fixed || !f.target || !f.elsewhere.length) return null;
    const devs = f.elsewhere.slice(0, 4);
    const line = t('dxTargetFixed', { from: f.target.du || '–', to: f.target.richtig || '–', devs: devs.map(devText).join(', ') });
    const model = devs.filter((d) => d.richtig).map((d) => t('dxQuote', { w: d.richtig }));
    return ask && model.length ? `${line} ${t('dxTargetAsk', { x: model.join(', ') })}` : line;
  };

  // ------------------------------------------------------------------ Rückmeldung

  let feedback: ShellFeedback | null = null;
  // Kern (Vorschau 9pdpfT8E): bei Fehler die Erklärung nummeriert – links „1 · Was war falsch“, rechts bzw. darunter Regel · Falle · Beispiel.
  let stepsSide: ReactNode = null;
  // Neustart E1: mit der Fehler-Karte keine offene Regel-Spalte – die Regel steht dort hinter „Regel ansehen“.
  let dxOn = false;
  if (fb && model) {
    const c = fb.check;
    const why = shortWhy(task.why ? (lang === 'de' ? task.why.ok.de : task.why.ok.en) : lang === 'de' ? task.expl.de : task.expl.en);
    // Mit Muster steht die Formel schon in der Karte (Muster-Zeile): der Untertitel nennt nur die Lösung (Formel höchstens einmal, Kap. 15).
    const altLine = why && !pattern ? t('grAltWanted', { want: solution, why }) : t('grAltWantedBare', { want: solution });
    // Punkt 9: mit Hilfe (Tipp, Hinweisrunde) geschafft – der Untertitel sagt, was das zählt; die Combo wächst nicht.
    const helped = !fb.override && !fb.dontKnow && fb.help.level > 0;
    const helpedRight = helped && fb.verdict === 'correct' && fb.check?.kind !== 'other' && fb.grade === 2;
    const sub: string | null = lesson
      ? t('ttLessonWhy')
      : fb.dontKnow
        ? null
        : fb.override
          ? t('lrOverridden')
          : helpedRight
            ? t('bandRightHelped')
            : fb.check?.kind === 'other'
              ? altLine
              : variantModel
                ? [t('grVariantSub', { model: variantModel }), fixedCase && kwtKey ? t('grCaseHint', { key: kwtKey }) : null].filter(Boolean).join(' · ')
                : fixedCase && kwtKey
                  ? t('grCaseHint', { key: kwtKey })
                  : fb.unsure
                    ? t('ttJgUnsureSub')
                    : fb.altWhy
                      ? t('ttJgAltErr')
                      : c?.kind === 'uk' && c.us
                        ? t('trUsHint', { us: c.us })
                        : c?.kind === 'contraction'
                          ? t('grVerdictContraction')
                          : c?.kind === 'alt'
                            ? t('grVerdictAlt')
                            : c?.kind === 'typo'
                              ? t('trVerdictTypo')
                              : c?.kind === 'form'
                                ? t('grVerdictForm')
                                : c?.kind === 'key'
                                  ? t('gxKwtKeyMissing')
                                  : c?.kind === 'words'
                                    ? t('gxKwtWordCount')
                                    : null;
    // Großpaket G3 (neue Grammatik): bei falsch oder „Weiß ich nicht“ sagt eine Zeile, dass der Satz morgen wiederkommt (Fehlersatz, Box 0).
    // Kern: die Zeile steht wie in der Vorschau unter der Karte (`nextIn`), nicht mehr im Untertitel.
    // Zielfehler verbessert, Abweichung woanders (`aside`): kein Fehlersatz – also auch kein „Kommt morgen wieder“.
    const comeBack = mod && !noHelp && !fb.override && !lesson && !(fb.aside && !fb.dontKnow) && (fb.verdict === 'wrong' || fb.dontKnow) ? t('gmComesBack') : null;
    // Während Claude eine Satz-Antwort prüft, steht nur „Wird geprüft …“ (kein „Zählt nicht gegen dich“ vor dem Urteil).
    const subLine = checking && fb.sc ? null : sub;
    const hasYours = model.lines.some((l) => l.k === 'yours' && !!l.given.trim());
    // Neustart E1 (Emrah 08.11.2026): bei klar falscher, eigener Antwort steht oben „Du → richtig“, EIN Satz warum und „Gleich nochmal“;
    // Muster, Regel, Falle und Beispiele stehen unter „Mehr“ bzw. hinter „Regel ansehen“. Nie bei „Fast“, „Weiß ich nicht“, „Auch richtig“,
    // Fehler finden, Bedeutungspaar, Lektion oder bei „Sicher?“.
    // Im Test ohne Hilfe (Vortest, Themen-Test) ohne Claude: nur die hinterlegte Erklärung bzw. die kurze Satzvorlage, kein „Gleich nochmal“.
    // Politur P3 (13.11.2026): EINE Fehler-Karte für jede Aufgabenart – auch Auswahl, Bedeutungspaar, Fehler finden und „Weiß ich nicht“.
    const cardOn =
      mod &&
      !lesson &&
      !held &&
      !fb.override &&
      !fb.sure &&
      // Satz-Antwort (Option A): auch bei „unsicher“ die Fehler-Karte – dort stehen Zielfehler-Zeile, Claudes Prüfung und Erklärung.
      (fb.verdict === 'wrong' || fb.dontKnow || (sentTask && fb.unsure && fb.verdict === 'near')) &&
      variantModel === null &&
      c?.kind !== 'other' &&
      // „Claude fragen, ob deine Antwort auch richtig ist“ (askAi) bleibt als Einspruch darunter stehen; gerade dann fehlte bisher jede Erklärung.
      (composed?.action ?? 'next') !== 'targetForm' &&
      (composed?.action ?? 'next') !== 'counts';
    // Abweichende Stelle der eigenen Antwort (nur getippte Formen): für die Satzvorlage ohne hinterlegten Text und für Claude.
    const dxSpot = cardOn && !fb.dontKnow && !findTask && type !== 'meaning' ? mistakeSpot(choiceType ? (fb.picked ?? '') : fb.given, solution) : null;
    const stepsMode =
      !cardOn &&
      mod && !findTask && !lesson && !fb.override && variantModel === null && c?.kind !== 'other' && (fb.verdict === 'wrong' || fb.dontKnow) && (!!pattern || hasRule(task.topic, lang));
    const stepWrong = t('kernStep', { n: 1, label: t('kernStepWrong') });
    // Vergleich nur, wo Lücke und Optionen die Lösung nicht schon zeigen (§5.2).
    let comparison: ShellFeedback['comparison'] = null;
    // Mit der Fehler-Karte steht die Lösung genau einmal: im Satz (Lücke, Auswahl, korrigierter Satz). Nur ganze Sätze brauchen den Vergleich.
    // Satz-Antwort (Option A): „Du / Richtig“ mit markierter Abweichung sofort, auch bei „unsicher“ und während Claude prüft.
    if (cardOn && (fb.verdict === 'wrong' || fb.unsure) && !fb.dontKnow && (type === 'correct' || whole)) comparison = { given: fb.given, ops: c?.ops ?? alignWords(fb.given, task.answer) };
    if (!cardOn && fb.verdict === 'wrong' && !fb.dontKnow && !fb.override) {
      if (type === 'correct' || (type === 'transform' && whole)) comparison = { given: fb.given, ops: c?.ops ?? alignWords(fb.given, task.answer) };
      else if (type === 'kwt' && (c?.ops ?? []).filter((o) => o.op !== 'eq').length > 1) comparison = { given: fb.given, ops: c?.ops ?? [] };
      // Lücke: die Lösung steht seit UX-Neuanfang D in der Lücke selbst (deine Antwort durchgestrichen darüber) – keine zweite Lösungszeile
      // „Richtig: …“ (UX M9: die Lösung stand bis zu viermal da). Umformen: der ganze Zielsatz als eine Zeile.
      else if (type === 'transform' && !choiceType && nonEmpty(fb.given)) {
        // Die Lücke zeigt nur ein Wort: Der Vergleich nennt den ganzen Satz („Du: … → Richtig: …“) mit der markierten Stelle.
        const base = type === 'transform' ? (task.prompt.split('→').pop() ?? '').trim() : task.prompt;
        if (GAP.test(base)) {
          // Der Wort-Hinweis hinter der Lücke („___ (have)“) gehört nicht in den ausgeschriebenen Satz.
          const full = (fill: string): string => base.replace(/_{3,}(\s*\([^)]*\))?/, fill.trim());
          comparison = { given: full(fb.given), ops: alignWords(full(fb.given), full(task.answer)), compact: true };
        }
      }
    }
    // Emrah 05.11.2026 („die Karte erschlägt mich“): die Optionen zeigen Wahl (rot) und Lösung (grün) schon – keine zweite Zeile „Du: B · Richtig: D“
    // (früher LS6 „Du: B · Richtig: C …“).
    const choiceLine: ShellFeedback['choice'] | null = null;
    const wrongTyped = fb.verdict === 'wrong' && !choiceType && !fb.dontKnow && !fb.override;
    // Einspruch auch bei „unsicher“ (gebucht wie „Fast“): die Antwort war vielleicht richtig, die App konnte es nur nicht belegen.
    const disputable = wrongTyped || (fb.verdict === 'near' && fb.tv === 'unsure' && !choiceType && !fb.dontKnow && !fb.override);
    const menu: Partial<Record<ShellMenuId, () => void>> = {};
    if (disputable && !findTask && !held) menu.override = override;
    if (wrongTyped) menu.copyOnce = () => setCopyOpen(true);
    menu.wholeTopic = () => setSheet(true);
    if (film) menu.showMe = () => setFilmOpen(true);
    menu.report = () => setReportOpen(true);
    // KI-Tutor: Aufgabe, Antwort und Lösung wie bisher in „Erklär mir meine Antwort“ (Bedeutungsaufgabe: Sätze als Text).
    const mx = task.x?.kind === 'meaning' ? task.x : null;
    const meaningText = (k: string | null): string => (mx ? (k === 'a' ? mx.a : k === 'b' ? mx.b : k === 'both' ? 'Both sentences mean the same' : (k ?? '')) : (k ?? ''));
    const pickedKey = mx && chosen !== null ? (MEANING_KEYS[chosen] ?? null) : null;
    // Fehler finden: Claude bekommt Ganzsätze (Aufgabe, eigene Fassung, Lösung), nicht das Rohwort „none“ gegen eine Teillösung – sonst fehlte
    // der Bezug und die Abweichung (`ops`) war sinnlos (vermutete Ursache der Meldung „Antwort war unvollständig“).
    const fixedFull = task.x?.kind === 'find' ? task.x.fixed : null;
    const findGiven = (): string => {
      if (fb.picked === 'none' || fb.tapped === 'none' || !tapped) return task.prompt;
      return [...wordsOfPrompt.slice(0, tapped[0]), fb.given.trim(), ...wordsOfPrompt.slice(tapped[1] + 1)].filter(Boolean).join(' ');
    };
    // Handlung aus `composeFeedback`: „Claude fragen“, „Als richtig werten“ oder Zielform schreiben; dazu die Zeile zum Urteil von Claude (§6.4).
    const rawAction: FeedbackAction = composed?.action ?? 'next';
    const action: FeedbackAction = held ? 'next' : rawAction;
    // Nur EIN KI-Einstieg je Karte (Kap. 15): steht „Claude fragen“ da (oder läuft „Sicher?“), gibt es „Erklär mir meine Antwort“ erst danach.
    const tutor =
      // Emrah 05.11.2026 („Lösung gezeigt … Claude-Erklärung nicht vorhanden“): auch nach „Weiß ich nicht“ erklärt Claude die Lösung (ohne eigene Antwort).
      // Neustart E1: mit der Fehler-Karte erklärt Claude dort schon – kein zweiter Weg „Erklär mir meine Antwort“ (Rückfragen: „Frag Claude“ oben).
      cardOn || fb.verdict === 'correct' || fb.override || action === 'askAi' || fb.sure ? null : (
        <TutorButton
          taskKey={`gr:${task.key}:${fb.picked ?? fb.given}`}
          vars={{
            topic: task.topic,
            prompt: mx ? `${mx.q.en}\nA: ${mx.a}\nB: ${mx.b}` : findTask && fixedFull ? `Find the mistake in this sentence: ${task.prompt}` : task.prompt,
            answer: mx ? meaningText(solution) : findTask && fixedFull ? fixedFull : solution,
            given: fb.dontKnow ? '' : mx ? meaningText(pickedKey) : findTask && fixedFull ? findGiven() : (fb.picked ?? fb.given),
            pattern: pattern ? { name: lang === 'de' ? pattern.name.de : pattern.name.en, form: lang === 'de' ? pattern.form.de : pattern.form.en } : null,
          }}
          pattern={pattern}
          store={{ kind: 'grammar', topic: task.topic, q: task.prompt }}
          onRight={menu.override}
          onRewrite={menu.copyOnce}
          // Von selbst nur bei klar falscher, getippter oder gewählter Antwort; nie bei „Fast“/Tippfehler und nie in Tests ohne Hilfe (Prüfung 02.11.).
          // Steht die Erklärung zur eigenen Wahl schon da (Auswahl), startet Claude nicht von selbst – „Claude fragen“ bleibt (keine dritte gleiche Aussage).
          auto={!noHelp && (fb.verdict === 'wrong' || !!fb.dontKnow) && !(choiceType && hasYours)}
          shownWhy={model?.lines.find((l) => l.k === 'why')?.text ?? null}
          compact={mod}
          label={stepsMode && !hasYours && splitNow ? stepWrong : null}
        />
      );
    // Rückmeldung 7 (Fehler finden): Kopf „Richtig erkannt“ / „Nicht ganz“ mit dem getippten Wort, darunter der korrigierte Satz mit sichtbarer
    // Änderung (auch bei richtiger Antwort und „Weiß ich nicht“); die Muster-Fachsprache unter „Mehr“, das Kontrastbeispiel offen.
    let find: Partial<ShellFeedback> = {};
    if (findTask) {
      const tappedNow = fb.spot ?? fb.tapped ?? null;
      const found = stage === 'replace' && !!tappedNow && tappedNow !== 'none';
      const errWord = errSpan ? wordsOfPrompt.slice(errSpan[0], errSpan[1] + 1).join(' ') : null;
      const fix = found && !fb.dontKnow ? fb.given.trim() : '';
      const h = findHead({ verdict: judged, errWord, tapped: tappedNow, found, ...(fix ? { fix } : {}), answer: spotAnswer }, lang);
      find = {
        ...(h.title ? { title: h.title } : {}),
        // Andere gültige Stelle (`errAlt`): „Du hast … getippt“ entfällt, die Zeile sagt schon, was passiert ist.
        sub: [sub, fb.altWhy ? null : h.sub].filter((x): x is string => !!x).join(' · ') || null,
        // Mit der Fehler-Karte steht alles Allgemeine unter „Mehr“ (s. u.).
        ...(cardOn ? {} : { fold: ['pattern' as const], unfold: ['contrast' as const] }),
      };
    }
    // „Auch richtig“ (Art `other`): eigener Kopf, nie rot; bleibt stehen (kein Weiter von allein), damit „Gesucht war …“ gelesen wird.
    const alsoRight = (c?.kind === 'other' && !fb.override) || variantModel !== null || (!!fb.aiFull && fb.verdict === 'correct');
    // Zielform ohne Formel im Text (die steht schon an der Muster-Zeile); nach einem falschen Zweitversuch eine konkrete Form (die Lösung).
    const want = pattern ? null : solution;
    const foot = (
      <JudgeFoot
        action={action}
        aiMsg={fb.aiMsg ?? null}
        aiNoWhy={fb.aiNoWhy ?? null}
        busy={fit.busy}
        phase={fit.phase}
        onAsk={askNow}
        onSkip={fit.skip}
        onCounts={counts}
        want={want}
        gap={type === 'gap' || type === 'kwt'}
        form={findTask ? spotAnswer : solution}
        target={fb.target ?? null}
        onTarget={tryTarget}
        sure={!held && fb.sure && formMistake(fb) ? { onYes: overrideNow, onNo: cancelSure, onAsk: fb.ask && fb.aiMsg !== 'no' && fb.aiMsg !== 'unsure' ? askNow : null } : null}
      />
    );
    // Höchstens drei Erklärblöcke bei „Noch nicht“ (Deine Antwort · Muster · Beispiel): „Deine Antwort“ sagt schon, warum – die allgemeine
    // Begründung steht dann unter „Mehr“. Sonst steht die Formel höchstens einmal: steckt sie schon in der Begründung, entfällt das Etikett.
    const foldWhy = !stepsMode && fb.verdict === 'wrong' && !fb.override && !fb.dontKnow && hasYours && !lesson && !findTask;
    const formula = pattern ? (lang === 'de' ? pattern.form.de : pattern.form.en).toLowerCase() : '';
    const whyHasFormula = !!formula && model.lines.some((l) => l.k === 'why' && l.text.toLowerCase().includes(formula));
    const shown: ExplanationModel = {
      ...model,
      lines: model.lines.map((l) =>
        // „Richtig, weil“ + „Richtig: …“ wäre doppelt: der Vorspann der Aufgabenbegründung fällt weg.
        l.k === 'why'
          ? { ...l, text: wholeSentences(l.text.replace(/^(?:richtig|right|correct)\s*:\s*/i, '').replace(/^./, (x) => x.toUpperCase())) }
          : l.k === 'pattern' && whyHasFormula && !foldWhy
            ? { ...l, formula: null }
            : l,
      ),
    };
    let explanation: ExplanationModel = shown;
    let whyTitle: string | null = null;
    if (stepsMode) {
      const patLine = shown.lines.find((l): l is Extract<ExplainLine, { k: 'pattern' }> => l.k === 'pattern');
      const whyLine = shown.lines.find((l): l is Extract<ExplainLine, { k: 'why' }> => l.k === 'why');
      const mistakeLine = shown.lines.find((l): l is Extract<ExplainLine, { k: 'mistake' }> => l.k === 'mistake');
      // Links bleibt nur „Was war falsch“ (deine Antwort) – Regel, Falle und Beispiel stehen nummeriert in der Spalte, nie doppelt.
      explanation = {
        ...shown,
        // Auswahl: „Was war falsch“ steht schon unter der gewählten Option – nicht ein zweites Mal als Schritt 1 (Emrah 05.11.2026).
        lines: shown.lines
          .filter((l) => (l.k === 'yours' && !choiceType) || l.k === 'contrast' || l.k === 'note')
          .map((l) => (l.k === 'yours' ? { k: 'yours' as const, given: l.given, text: l.text } : l)),
        examples: [],
      };
      whyTitle = hasYours && !choiceType ? stepWrong : null;
      stepsSide = (
        <RuleSteps
          topic={task.topic}
          // Großpaket T (learning-scientist 07.11.2026): ohne Seitenspalte steht Claude unter „Mehr“ – die offenen Schritte beginnen dann bei 1.
          start={(hasYours && !choiceType) || (tutor && aiOn && !(choiceType && hasYours) && splitNow) ? 2 : 1}
          pattern={patLine ? { name: patLine.name, formula: patLine.formula } : null}
          why={whyLine?.text ?? null}
          mistake={
            mistakeLine
              ? { bad: mistakeLine.bad, good: mistakeLine.good, cause: mistakeLine.cause }
              : pattern
                ? { bad: pattern.trap.bad, good: pattern.trap.good, cause: lang === 'de' ? pattern.trap.cause.de : pattern.trap.cause.en }
                : null
          }
          example={model.examples[0] ?? (pattern?.ex[0] ? { en: pattern.ex[0].en, de: pattern.ex[0].de ?? null } : null)}
          signals={pattern?.signals ?? null}
          onWhole={() => setSheet(true)}
        />
      );
    }
    const unsureHead = fb.unsure && !fb.override && fb.verdict === 'near' && !lesson;
    let dxNode: ReactNode = null;
    if (cardOn) {
      // Satz-Antwort (Option A): Claudes Prüfung für die Karte – Warten, Erklärung, Fehler und „Claude fragen, warum“ (erster Aufruf bzw. Neuversuch).
      const scRes = fb.sc ? mc.res : null;
      const scErr = !mc.busy ? (scRes?.err ?? null) : null;
      const scAgain = scErr === 'busy' || scErr === 'signin' || scErr === 'retry';
      const checkView: MistakeCheckView | null =
        sentTask && !fb.dontKnow
          ? { waiting: !!fb.sc && mc.busy, data: scRes?.out ?? null, failed: !!scErr && scErr !== 'off', onAsk: (!fb.sc || scAgain) && !mc.busy && mistakeAskable() ? askCheck : null }
          : null;
      // Geprüfter Text zuerst: die hinterlegte Erklärung zu genau dieser Antwort (`why.wrong`, Zeile „Deine Antwort“), sonst die Begründung der
      // Lösung (`why.ok`). Claude fragt nur, wer tippt.
      const yoursLine = fb.dontKnow ? undefined : shown.lines.find((l): l is Extract<ExplainLine, { k: 'yours' }> => l.k === 'yours');
      const okLine = shown.lines.find((l): l is Extract<ExplainLine, { k: 'why' }> => l.k === 'why');
      const whyText = yoursLine?.text.trim() ? { text: yoursLine.text.trim(), src: 'catalog' as const } : okLine?.text.trim() ? { text: okLine.text.trim(), src: 'ok' as const } : null;
      const mxNow = task.x?.kind === 'meaning' ? task.x : null;
      const fixedNow = task.x?.kind === 'find' ? task.x.fixed : null;
      dxNode = (
        <MistakeCard
          taskKey={`gr:${task.key}:${fb.dontKnow ? '?' : (fb.picked ?? fb.given)}`}
          spot={dxSpot}
          why={whyText}
          vars={{
            task: mxNow
              ? `${mxNow.q.en}\na) ${mxNow.a}\nb) ${mxNow.b}`
              : kwtKey && task.x?.kind === 'kwt'
                ? `${task.x.from}\nKey word: ${kwtKey}\n${task.prompt}`
                : findTask
                  ? `Find the mistake: ${task.prompt}`
                  : choiceType && task.options
                    ? `${task.prompt}\nOptions: ${task.options.join(' | ')}`
                    : task.prompt,
            given: fb.dontKnow ? '' : choiceType ? (fb.picked ?? '') : fb.given,
            answer: findTask && fixedNow ? fixedNow : solution,
            accepted: task.accepted,
            pattern: promptPattern(task),
            clues: [...(pattern?.signals ?? []), ...(kwtKey ? [kwtKey] : [])],
          }}
          form={pattern ? pattern.form[lang] : null}
          ai={!noHelp && action !== 'askAi'}
          again={noHelp ? null : again}
          rule={!!pattern || hasRule(task.topic, lang) ? <RuleSide topic={task.topic} pattern={pattern} onWhole={() => setSheet(true)} /> : null}
          onUnfair={!noHelp && !fb.void ? () => setReportOpen(true) : null}
          lead={sentTask && !fb.dontKnow ? targetLine(fb.given, !fb.sc && mistakeAskable()) : null}
          // „Satz nochmal tippen“ (Kap. 5 Nr. 2): freiwillig, ohne Leitfrage, zählt nicht.
          onRetype={sentTask && fb.verdict === 'wrong' && !fb.dontKnow && !copyOpen ? () => setCopyOpen(true) : null}
          check={checkView}
        />
      );
      // Alles Allgemeine (Muster, Begründung der Lösung, Falle, Kontrast, Beispiele) unter „Mehr“; die Karte zeigt nur den eigenen Fehler.
      // Der offene Beispielsatz entfiele sonst nicht (ohne Merke-Block steht er offen): Beispiele stehen im Themenblatt.
      // Nachprüfung ux-reviewer (Polierrunde 2, Kap. 15): Muster und typischer Fehler stehen schon in der Regel-Karte („Regel ansehen“) – unter „Mehr“
      // nicht noch einmal (sonst stand das ✓/✕-Paar zweimal und die Formel viermal auf dem Bildschirm).
      // `tighten` macht aus dem typischen Fehler eine Zeile „Hinweis“ („falsch → richtig · Ursache“ bzw. nur die Ursache).
      const inRule = (l: ExplainLine): boolean =>
        !!pattern &&
        (l.k === 'pattern' || l.k === 'mistake' || (l.k === 'note' && (l.text.startsWith(`${pattern.trap.bad} →`) || l.text === pattern.trap.cause.de || l.text === pattern.trap.cause.en)));
      explanation = { ...shown, lines: shown.lines.filter((l) => l.k !== 'yours' && !(whyText?.src === 'ok' && l.k === 'why') && !inRule(l)), examples: [] };
      dxOn = true;
    }
    feedback = {
      verdict: rv,
      ...(checking ? { title: t('exJudgingTitle') } : alsoRight ? { title: t('exAlsoRight') } : unsureHead ? { title: t('ttJgUnsureTitle') } : {}),
      sub: subLine,
      comparison,
      ...(choiceLine ? { choice: choiceLine } : {}),
      ...(helped ? { helped: true } : {}),
      explanation,
      ...(whyTitle ? { whyTitle } : {}),
      // Flach, ohne Kasten im Kasten: die Fehler-Karte steht als ruhige Zeilen direkt unter Satz und Lösung (Platz `tail`), alles Allgemeine unter „Mehr“.
      ...(dxNode ? { tail: dxNode, fold: ['pattern' as const, 'why' as const, 'contrast' as const, 'note' as const, 'mistake' as const] } : {}),
      ...(comeBack ? { nextIn: comeBack } : {}),
      depth,
      menu,
      tutor,
      act: foot,
      // G6 (M14): Melden nicht nur hinter „…“ – mit der neuen Grammatik ein leiser Link bei „Noch nicht“/„Fast“, solange die Antwort noch nicht zählt.
      ...(mod && !dxNode && !held && !noHelp && !fb.void && !fb.override && (fb.verdict === 'wrong' || fb.verdict === 'near')
        ? {
            late: (
              <button type="button" className="self-start text-sm text-muted underline underline-offset-4 min-h-11" onClick={() => setReportOpen(true)} data-testid="gm-unfair">
                {t('gmUnfairLink')}
              </button>
            ),
          }
        : {}),
      ...(foldWhy && !dxNode ? { fold: ['why' as const] } : {}),
      auto: fb.help.level === 0 && !fb.override && !alsoRight && !fixedCase && rawAction === 'next' && !fb.aiMsg && !lesson,
      ...find,
      ...(variantModel ? { title: t('exAlsoRight') } : {}),
      ...(alsoRight && !variantModel ? { unfold: [...(find.unfold ?? []), 'note' as const] } : {}),
    };
  }

  const kindLabel = t(findTask ? 'gxKind_find' : type === 'kwt' ? 'gxKind_kwt' : type === 'meaning' ? 'gxKind_meaning' : (`grKind_${type}` as MessageKey));
  const taskKey: MessageKey = findTask
    ? stage === 'locate'
      ? 'gxTask_find1'
      : 'gxTask_find2'
    : type === 'kwt'
      ? 'gxTask_kwt'
      : type === 'meaning'
        ? 'gxTask_meaning'
        : type === 'transform' && whole
          ? 'grTask_transformWhole'
          : (`grTask_${type}` as MessageKey);
  const purposeKey: MessageKey = findTask ? 'gxPurpose_find' : type === 'kwt' ? 'gxPurpose_kwt' : type === 'meaning' ? 'gxPurpose_meaning' : 'purposeGrammar';
  // Vor dem Prüfen nur ein neutraler Mustername ohne Formel (UX-Prüfung 19.10.2026: das ⓘ verrät die Lösung nicht).
  const patName = pattern ? (lang === 'de' ? pattern.name.de : pattern.name.en) : null;
  const learnLine = learning && pattern ? { topic: topicLabel, pattern: fb ? patName : null } : { topic: null, pattern: null };
  // UX-Prüfung W1 (07.10.2026): vor dem Prüfen kein „Geübt wird: …“ – das Muster steht danach in der Rückmeldekarte.
  const goalText = findTask && task.goal && (stage === 'replace' || !!fb) ? (lang === 'de' ? task.goal.de : task.goal.en) : '';
  const taskText = goalText ? `${t(taskKey)} ${t('grGoal', { goal: goalText })}` : t(taskKey);

  const primary = fb
    ? { label: t('exNext'), onClick: () => next(), testId: 'next' }
    : {
        // Klausur (`blind`): kein Urteil je Aufgabe, der Knopf geht nur weiter (UX-Prüfung 09.11.2026).
        label: fit.busy ? t('exChecking') : blind ? t('exNext') : t('exCheck'),
        onClick: () => submit(),
        testId: 'check',
        disabled: fit.busy || (choiceType ? chosen === null : findTask && stage === 'locate' ? !tapped : false),
      };

  return (
    <div
      ref={(el) => {
        root.current = el;
        sharedRef.current = el;
      }}
      tabIndex={-1}
      className="outline-none"
      data-testid="gr-item"
      data-type={type}
      data-topic={task.topic}
      data-src={task.src}
      data-pat={patId ? '1' : undefined}
      data-profile={profile}
      data-shared={shared ? '' : undefined}
      data-review={task.errorT !== null ? '' : undefined}
      data-lesson={lesson ? '' : undefined}
    >
      <GrammarShell
        gtask={task}
        pattern={pattern}
        noHelp={noHelp || blind}
        meta={{ ex: `gr_${type}`, id: `${task.topic}|${task.key}`, kind: type }}
        // Klausur: Enter geht nur weiter, es wird nicht geprüft (Nachprüfung 09.11.2026 N2).
        {...(blind ? { keysHint: t('exKeysHintNext') } : {})}
        status={{
          area: 'grammar',
          state,
          kindLabel,
          topic: learnLine.topic,
          pattern: learnLine.pattern,
          badge,
          ...(badgeTone ? { badgeTone } : {}),
          ...(badgeTestId ? { badgeTestId } : {}),
          noInfo: noHelp,
        }}
        task={{ text: taskText, purpose: t(purposeKey), reason: reason ? () => reason(!!fb) : null }}
        // UX-Prüfung W1/W4: keine Regelkarte vor dem Prüfen (verrät die Lösung) – weder am Handy noch rechts am Laptop; die Regel gibt es als Tipp.
        aid={lead && !fb ? <LeadLine text={lead} /> : null}
        prompt={prompt}
        answer={answer}
        hint={hint}
        secondary={secondary}
        primary={primary}
        feedback={feedback}
        // D3 V-UEBUNG (Vorschau L3): nach dem Prüfen steht am Laptop die Karte „Regel“ in der Spalte (vorher nie, s. o.).
        side={stepsSide ?? (fb && !dxOn && fb.verdict !== 'correct' && (!!pattern || hasRule(task.topic, lang)) ? <RuleSide topic={task.topic} pattern={pattern} onWhole={() => setSheet(true)} /> : null)}
      />
      {sheet && <TopicSheet topic={task.topic} onClose={() => setSheet(false)} inRound />}
      <ReportSheet
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        tpl="task"
        id={`gr:${task.key}`}
        reasons={['solution', 'twofit', 'unnatural', 'other']}
        thanks={!held && (!noHelp || testVoid) ? 'ttReportVoid' : undefined}
        note={fb && !held && (!noHelp || testVoid) ? 'gmReportNote' : undefined}
        onReport={(info) => {
          // Gemeldet: die Antwort zählt nicht (noch nicht gebucht), die Lehrkraft-Prüfung findet die Aufgabe in `app/c1.bad`.
          // Ausnahme Vortest, Themen-Test und Wochen-Check (`noHelp`): dort zählt jede Antwort fürs Ergebnis; gemeldet wird trotzdem.
          // G8 (LS-B2): im Themen-Test fällt die gemeldete Antwort aus dem Ergebnis (`xt`), solange die Mindestzahl bleibt.
          const counted = !fb || held || (noHelp && !testVoid);
          if (fb && !held && !noHelp) setFb({ ...fb, void: true });
          else if (fb && !held && testVoid) setFb({ ...fb, xt: true });
          void reportTask(`gr:${task.key}`);
          // G8 (LS-B1): ein gemeldeter eigener Satz (`app/repair`) kommt nirgends wieder (Zähler, „Fehler korrigieren“), wie „Kann ich nicht nachvollziehen“.
          if (task.rep) void markUnclear({ store: 'repair', id: task.rep });
          // G6: Spur im Tagesprotokoll (`flags`, zählt nirgends) mit Satz, Antwort, Lösung und Grund für die wöchentliche Inhaltsprüfung.
          void recordFlag(day, {
            t: Date.now(),
            id: `gr:${task.key}`,
            topic: task.topic,
            q: task.prompt,
            given: fb ? (fb.dontKnow ? '?' : (fb.picked ?? fb.given)) : '',
            ans: task.answer,
            r: info.reason,
            ...(counted && fb ? { c: true as const } : {}),
          });
        }}
      />
      {film && <FilmSheet film={film} open={filmOpen} onClose={() => setFilmOpen(false)} />}
    </div>
  );
}

/**
 * Höchstens 45 sichtbare Wörter am Handy (§4.6): Der typische Fehler steht offen nur mit den beiden Sätzen; seine Ursache und – bei falscher
 * Antwort, wo „Deine Antwort“ schon genau erklärt – der ganze Fehler rutschen in den Aufklappbereich (Zeile „Hinweis“).
 */
function tighten(m: ExplanationModel): ExplanationModel {
  const hasYours = m.lines.some((l) => l.k === 'yours');
  const w = (x: string | null | undefined): number => (x ? x.split(/\s+/).filter(Boolean).length : 0);
  // Offene Wörter ohne den typischen Fehler: Muster, „Deine Antwort“, Warum und das eine offene Beispiel.
  const base = m.lines.reduce((n, l) => n + (l.k === 'pattern' ? w(l.name) + w(l.formula) : l.k === 'yours' ? w(l.given) + w(l.text) : l.k === 'why' ? w(l.text) : 0), 0) + w(m.examples[0]?.en);
  const lines = m.lines.flatMap((l): ExplanationModel['lines'] => {
    if (l.k !== 'mistake') return [l];
    const cause = nonEmpty(l.cause) ? l.cause : '';
    const sentences = w(l.bad) + w(l.good);
    // Passt der Fehler mit seinen zwei Sätzen noch in die 45 Wörter, bleibt er offen (ohne Ursache); sonst steht er unter „Mehr“.
    if (!hasYours && base + sentences <= 45)
      return cause
        ? [
            { k: 'mistake', bad: l.bad, good: l.good, cause: null },
            { k: 'note', text: cause },
          ]
        : [l];
    return [{ k: 'note', text: `${l.bad} → ${l.good}${cause ? ` · ${cause}` : ''}` }];
  });
  // Die Reihenfolge bleibt: pattern → yours → why → mistake → contrast → note (Notizen zuletzt).
  const order = ['pattern', 'yours', 'why', 'mistake', 'contrast', 'note'];
  return { ...m, lines: [...lines].sort((a, b) => order.indexOf(a.k) - order.indexOf(b.k)) };
}

/**
 * Stichwort unter dem Satz. Eine reine Wortzahl („(3 words)“ in den Startaufgaben) ist kein Stichwort: sie steht sprachtreu als
 * „Wortzahl: 3“ / „3 words“ (UX-Prüfung 19.10.2026, Sprachtreue); alles andere wie bisher als „Stichwort: …“.
 */
function Cue({ hint }: { hint: string }) {
  const { t, lang } = useT();
  const raw = hint.replace(/^\((.*)\)$/, '$1').trim();
  const words = /^(\d+)\s+words?$/i.exec(raw);
  return (
    <p className="lx-t-support text-muted" lang={words ? lang : /[äöüÄÖÜß]/.test(raw) ? 'de' : lang} data-testid="cue">
      {words ? t('grCueWords', { n: words[1] ?? '' }) : t('grCue', { cue: raw })}
    </p>
  );
}

/** „Einmal richtig schreiben“ (M5): freiwillig, zählt nicht als Antwort und ändert keine Note. */
function CopyOnceField({ solution }: { solution: string }) {
  const { t } = useT();
  const [value, setValue] = useState('');
  // Groß-/Kleinschreibung, Satzzeichen und Leerzeichen wie im Vergleich „Du / Richtig“ (Option A, 01.12.2026).
  const ok = nonEmpty(value) && sameSentence(value, solution);
  return (
    <label className="flex flex-col gap-1">
      <span className="lx-t-support text-muted">{t('lrCopyLabel')}</span>
      <input
        className="lx-field"
        lang="en"
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        data-testid="copy-input"
        data-state={ok ? 'correct' : undefined}
        autoFocus={inputProfile() === 'keys'}
      />
      {ok && (
        <span className="lx-t-support text-ok-text" data-testid="copy-ok">
          {t('lrCopyOk')}
        </span>
      )}
    </label>
  );
}
