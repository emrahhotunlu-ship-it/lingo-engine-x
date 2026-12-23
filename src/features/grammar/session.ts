import { create } from 'zustand';
import { unitDone } from '../../app/unit/done';
import { easierTask } from '../../domain/grammar/easier';
import { afterUnclear } from '../../domain/grammar/unclear';
import { wasUnclear } from './unclear';
import type { UnitBlockNo } from '../../app/unit/types';
import { useClock } from '../../app/clock';
import { useSettings } from '../../app/settings';
import { answerRight } from '../../domain/learn/right';
import { flags } from '../../app/flags';
import { kindRound } from '../../domain/grammar/kindRound';
import { focusFor, focusTopicOf } from '../../domain/progress/weekly3';
import { lexDoneSet } from '../c1x/lexDone';
import { isReportedTask, reportedSetOf } from '../../domain/c1/report';
import type { C1Kind } from '../../domain/c1x/types';
import { c1ErrorResolver, ensureC1xLoaded } from '../c1x/resolve';
import { useLive } from '../../data/live';
import { dueFehlersaetze } from '../../domain/repair/fehlersaetze';
import { grammarModuleOn } from '../../modules/grammar/api';
import { repairTasks } from '../../modules/grammar/domain/repairTasks';
import { checkKwtOf, preloadCheckRepairs } from './checkRepairItems';
import { topicById } from '../../domain/content';
import { isNewTopic, introTopic, stepDownTasks } from '../../domain/grammar/path';
import { SKIP_TEST_N, SKIP_TEST_PASS, skipTopicsOf } from '../../domain/c1/placement/run';
import { patternsOf } from '../../domain/grammar/patterns';
import { fillGap } from '../../domain/grammar/explain';
import { TT_MIN, TT_N, ttPassed } from '../../domain/grammar/topicTest';
import { examGrade, examTasks, pageTasks, weakTopics, type BookPart } from '../../domain/grammar/book';
import { recordExam, recordPage } from './bookStore';
import { programChapters } from '../../domain/c1/chapters';
import {
  allSeedTasks,
  gramRoundPartial,
  INTRO_TASKS,
  planFocusTopic,
  ROUND_SIZE,
  selectRound,
  selectTopicTest,
  selectVortest,
  variantOf,
  wholeSentence,
  type InputProfile,
  type RoundInput,
  type RoundMode,
} from '../../domain/grammar/tasks';
import { patPush, patsOf, type PatEntry } from '../../domain/metrics/pattern';
import { focusDay, focusOpen, focusStepLive, groupOf, groupsLeft, readFocus, stageOf, type FocusMove, type FocusStage, type FocusState } from '../../domain/grammar/focus';
import { refocus, selectFocusRound, type FocusRoundIn } from '../../domain/grammar/focusRound';
import { dayKeyNoon } from '../../domain/date';
import { DUTY_ROUND } from '../../domain/plan/channels';
import { planRvOf, unitGrammarArgs } from '../../domain/unit/plan';
import type { Ctx, GrammarAnswer, GrammarTask } from '../../domain/learn/types';
import type { Lang } from '../../domain/srs/types';
import { logWarn } from '../../platform/diagnostics';
import { inputProfile } from '../../platform/input';
import { learnRecorder } from '../progress/persist';
import { useLearnInputs } from '../learn/inputs';
import { openGrammarBlock, roundCtx } from '../today/state';
import { useTodayPlan } from '../today/store';
import { allTrainCards } from '../vocab/session';
import { wordsToday } from '../../domain/metrics';
import { factOf, roundMove, type Move, type WhyCode } from '../../domain/tutor/policy';
import { learnerNow } from '../tutor/learnerLive';
import { flushLeaveBook } from '../../ui/exercise/leaveBook';
import { markTask, plantedOf, tutorRecord, tutorRoundStart, useTutorSession } from '../tutor/sessionStore';

// Eine Grammatikrunde (phase2-plan §5.2): die Aufgaben werden synchron im Klick zusammengestellt
// (Tastatur am iPhone) und für die Runde eingefroren. Jede bewertete Antwort geht sofort über
// den `LearnRecorder` (grammar/<topic> sofort, Log/Zähler/Radar über die Sammel-Warteschlange).
//
// Lernplattform 2.0 (§5.3): Die Runde liest das eingefrorene Tagesthema (`u.gt`). Am Einführungstag eines neuen Themas stehen vorn
// zwei Vortest-Aufgaben; bestanden entfallen die Karten und es geht gemischt weiter, sonst folgen die Musterkarten und 4 Aufgaben
// am Stück. Ein Folgeschritt eines begonnenen Themas beginnt gleich mit den Karten. Das Eingabeprofil wird einmal eingefroren.

export type GrammarRow = {
  key: string;
  topic: string;
  ok: boolean;
  verdict: GrammarAnswer['verdict'];
  /** Ab Lernplattform 2.0; ältere gespeicherte Runden haben diese Felder nicht. */
  pat?: string | null;
  help?: boolean;
  given?: string;
  right?: string;
  dontKnow?: boolean;
  /** Richtig, ohne Hilfe und schnell genug (Vortest, §5.3). */
  clean?: boolean;
  /** Im Themen-Test gemeldet: zählt nicht fürs Testergebnis (G8). */
  xt?: true;
};

/** Einführung des Tages in dieser Runde (nur wenn es Karten oder einen Vortest gibt). */
export type IntroState = {
  topic: string;
  /** Muster des heutigen Schritts (leer: Thema ohne Musterdatei, dann die alte Regelkarte). */
  pats: string[];
  /** Erster Schritt eines neuen Themas. */
  fresh: boolean;
  /** Zahl der Vortest-Aufgaben vorn (0 oder 2; 4 beim Kurzweg der Einstufung). */
  vtN: number;
  /** Fokus-Runde: Stelle, an der die kurze Regel steht (nach dem Aufwärmen); ohne Angabe nach dem Vortest (`vtN`). */
  at?: number;
  /** Kurzweg der Einstufung (Lernplattform 3.0 P34): 4 Aufgaben über alle Muster, bestanden bei mindestens 3 sauberen. */
  kurz?: boolean;
  /** Karten schon gesehen? */
  cards: 'pending' | 'done';
  /** Vortest: `null` = noch nicht entschieden. */
  passed: boolean | null;
  /** Gemischter Ersatz für die Einführungsaufgaben, falls der Vortest besteht. */
  alt: GrammarTask[];
  /** Position und Länge des Einführungsblocks in `tasks` (Ersatz-Stelle). */
  blockAt: number;
  blockLen: number;
};

type State = {
  active: boolean;
  status: 'running' | 'summary';
  mode: RoundMode;
  topic: string | null;
  ctx: Ctx;
  day: string;
  lang: Lang;
  /** Eingabeprofil der Runde, einmal beim Start eingefroren. */
  profile: InputProfile;
  /** Regelversion des Plans beim Start (2: keine identische Wiederholung). */
  rv: 1 | 2;
  tasks: GrammarTask[];
  pos: number;
  step: number;
  results: GrammarRow[];
  /** N47: Ab dieser Stelle stehen die falschen Aufgaben der Runde noch einmal (nur Übung, nicht gezählt). */
  repeatAt: number | null;
  startedAt: number;
  activeMs: number;
  /** Antworten, die schon ein früheres Rundenende (Verlassen mit ✕) gezählt hat; das nächste zählt nur die neuen (Wiedereinstieg, 04.11.2026). */
  endedN: number;
  lastInteract: number;
  /** Block der Tageseinheit (Grammatik als Block 2 seit 04.10.2026), sonst `null`. */
  block: UnitBlockNo | null;
  /** Einführung (Vortest, Karten), sonst `null`. */
  intro: IntroState | null;
  /** Muster-Einträge vom Start der Runde (für „was hat sich bewegt“ am Ende). */
  before: Record<string, PatEntry | undefined>;
  /** Beantwortete Aufgaben der Runde nach Muster, in Reihenfolge (für den Zuwachs am Ende). */
  patLog: Array<{ pat: string; ok: boolean; help: boolean; t: number }>;
  /** Themen-Test (Kapitel-Arbeit K4): die ersten `n` Aufgaben sind der Test; `result` steht nach der letzten Testantwort fest. */
  test: TestState | null;
  /** Kapitel-Arbeit: Übungsrunde statt Themen-Test, weil das Thema zu wenig Testaufgaben hat (Hinweis `pxKTestPrep` vor der ersten Aufgabe). */
  prep: boolean;
  /** Feste Aufgabenfolge (Themen-Test, Kontrast-Runde, Runde einer c1x-Art): die Tutor-Engine ersetzt dort nichts. */
  fixed?: boolean;
  /** Von `win` verdrängte Aufgaben (Tutor-Engine S3): kommen vorrangig in die freiwillige Wiederholung am Ende. */
  displaced?: GrammarTask[];
  /** M0: Runde einer c1x-Art aus Praxis (freiwillig): kwt/err/wf-Antworten tragen `ext: 'c1x'` (gedeckelte BKT-Wirkung, `grammarWrite`). */
  ext?: 'c1x' | null;
  /** Grammatik-Buch: Seite oder Klausur (sonst `null`). */
  book?: BookRun | null;
  /** Fokus-Runde (Politur P3): ein Thema in der Stufe des Tages, vorn das Aufwärmen (sonst `null`). */
  focus?: FocusRun | null;
};

/**
 * Fokus-Runde (Emrah E1 „A“ 13.11.2026): das Fokus-Thema, seine Stufe beim Start und jetzt, die lokale Kopie des Laufs (dieselbe reine Rechnung
 * wie beim Speichern, `focusStep`), die Muster des Tages, die Zahl der Aufwärm-Aufgaben und die geplante Größe (für die ehrliche Zeit).
 */
export type FocusRun = {
  topic: string;
  stage0: FocusStage;
  stage: FocusStage;
  st: FocusState | null;
  pats: string[];
  /** Lokal eingeführte Muster (`all` = Altbestand ohne `pats`). */
  introduced: string[] | 'all';
  warm: number;
  size: number;
  /** Letzte Bewegung in dieser Runde (für die Abschlusszeile). */
  moved: FocusMove;
};

export type TestState = { topic: string; n: number; result: { c: number; n: number; ok: boolean } | null };

/**
 * Grammatik-Buch (Emrah 08.11.2026, docs/umbau/buch/plan.md): eine Seite einer Lektion (A/B/C Übung, T Lektionstest) oder die Klausur eines
 * Kapitels (X). Feste Aufgabenfolge; im Test und in der Klausur ohne Hilfe, in der Klausur ohne Rückmeldung je Aufgabe. `saved`: Ergebnis gespeichert.
 */
export type BookRun = { part: BookPart | 'X'; topic: string | null; chapter: string | null; attempt: number; saved?: boolean; /** Zahl der Buch-Aufgaben vorn (dahinter fällige Fehlersätze, nicht gezählt). */ n?: number };
/** Läuft gerade ein Buch-Test (Lektionstest oder Klausur)? Dann ohne Hilfe, ohne Claude und ohne Wiederholung am Ende. */
export const bookTesting = (b: BookRun | null | undefined): boolean => !!b && (b.part === 'T' || b.part === 'X');

/** G8 (LS-B2): Läuft der Themen-Test und darf eine weitere gemeldete Aufgabe noch aus dem Ergebnis fallen (danach bleiben mindestens `TT_MIN`)? */
export function testVoidOpen(s: { test: TestState | null; pos: number; results: readonly GrammarRow[] }): boolean {
  if (!s.test || s.test.result || s.pos >= s.test.n) return false;
  const out = s.results.slice(0, s.test.n).filter((r) => r.xt).length;
  return s.test.n - out - 1 >= TT_MIN;
}

export const useGrammarSession = create<State>(() => ({
  active: false,
  status: 'running',
  mode: 'xtra',
  topic: null,
  ctx: 'xtra',
  day: '',
  lang: 'de',
  profile: 'keys',
  rv: 1,
  tasks: [],
  pos: 0,
  step: 0,
  results: [],
  repeatAt: null,
  startedAt: 0,
  activeMs: 0,
  endedN: 0,
  lastInteract: 0,
  block: null,
  intro: null,
  before: {},
  patLog: [],
  test: null,
  prep: false,
  focus: null,
}));

const IDLE_CAP_MS = 60_000;
let roundNo = 0;

/** Zusätzliche Aufgaben (z. B. frisch von Claude erzeugt), die in der nächsten Themenrunde vorn stehen. */
let extraTasks: GrammarTask[] = [];
export function setExtraTasks(tasks: readonly GrammarTask[]): void {
  extraTasks = [...tasks];
}

/** Auswahlzustand der laufenden Runde (für die Varianten am Rundenende). Nur im Speicher. */
let ctxInput: Pick<RoundInput, 'grammarDocs' | 'dailyOpen' | 'pool' | 'seed' | 'gt' | 'profile' | 'wordsToday'> | null = null;

/** `block`/`size`: als Block der Tageseinheit (immer Pflicht, Rundengröße aus dem Plan). `pat`: nur dieses Muster üben (Themenblatt, 4 Aufgaben). */
export type StartOpts = {
  /** Kapitel-Arbeit (K4): Themen-Test zu `topic` (6 Aufgaben ohne Hilfe, Kontext `xtra`). Weniger als 4 passende Aufgaben: keine Runde (Rückgabe `null`, `active` bleibt aus). */
  test?: boolean;
  /** Kapitel-Arbeit (K5): Einführungsschritt in einer Themenrunde (Karten, beim neuen Thema mit Vortest), wie die Einführung des Tages. */
  intro?: { topic: string; pats: readonly string[] } | null;
  /** Kapitel-Arbeit (K5): nur diese Muster üben (Übung der schwachen Stellen); fehlen passende Aufgaben, gilt das ganze Thema. */
  pats?: readonly string[] | null;
  /** Kapitel-Arbeit: Übung statt Themen-Test (zu wenig Testaufgaben); die Runde zeigt vorn den Hinweis `pxKTestPrep`. */
  prep?: boolean;
  /** Fokus-Runde zu `topic` aus dem Grammatik-Reiter (auch nach erledigter Pflicht: „Noch eine Runde“). Die Pflichtrunde erkennt sie selbst am Plan (`u.gt.fo`). */
  focus?: boolean;
} & {
  /** Grammatik-Buch: diese Seite (`topic` + A/B/C/T) bzw. die Klausur (`chapter` + X); `attempt` = Zahl der bisherigen Versuche (mischt neu). */
  book?: BookRun;
} & { /** Nur Anwenden: eine Runde nur dieser c1x-Art (freiwillig, nie Pflicht). */ kind?: C1Kind; /** M0: Herkunft Praxis (nur mit `kind`, nur freiwillig): Antworten tragen `ext`. */ ext?: 'c1x'; /** Fertig gebaute Aufgaben (Kontrast-Runde, P49): freiwillig, nie Pflicht, nie Einführung. */ tasks?: readonly GrammarTask[]; mode: RoundMode; topic?: string | null; day?: string; block?: UnitBlockNo | null; size?: number; pat?: string | null };

/** Lemmata der Karten von heute (Gleichstand-Brecher der Rundenwahl); ohne Karten leer. */
function safeWords(nowMs: number, plan: ReturnType<typeof useTodayPlan.getState>['plan']): string[] {
  try {
    return wordsToday({ cards: allTrainCards(nowMs), plan, nowMs });
  } catch (err) {
    logWarn('grammar:words', err);
    return [];
  }
}

const kindOf = (t: GrammarTask | undefined): 'typed' | 'choice' | null => (!t ? null : t.type === 'mc' || t.type === 'meaning' ? 'choice' : wholeSentence(t) ? null : 'typed');

/** Anfangs gibt es für den ersten Handler noch keine Karten: dann ist die erste Aufgabe der Vortest oder die erste Aufgabe. */
function firstKind(s: Pick<State, 'tasks' | 'intro'>): 'typed' | 'choice' | null {
  if (s.intro && (s.intro.at ?? s.intro.vtN) === 0 && s.intro.cards === 'pending') return null;
  return kindOf(s.tasks[0]);
}

/** Themen-Test (K4): 6 Aufgaben über alle Muster des Themas. Eine Quelle für den Start und für „Gibt es genug Testaufgaben?“ (`topicTestReady`). */
function pickTopicTest(base: Pick<RoundInput, 'grammarDocs' | 'dailyOpen' | 'pool' | 'seed' | 'gt' | 'profile' | 'wordsToday'>, topic: string): GrammarTask[] {
  const all = patternsOf(topic)?.patterns.map((p) => p.id) ?? [];
  return selectTopicTest({ ...base, mode: 'topic', topic, pats: all, n: TT_N });
}

/**
 * Hat das Thema genug passende Aufgaben für den Themen-Test (mindestens `TT_MIN`)? Dieselbe Auswahl wie beim Start (`startGrammar({ test })`),
 * nur ohne Runde. Sonst ist der Test „in Vorbereitung“ und der Kapitel-Knopf startet eine Übung (`pxKTestPrep`).
 */
export function topicTestReady(topic: string, grammarDocs?: ReadonlyMap<string, Record<string, unknown>>): boolean {
  const live = useLive.getState();
  const inputs = useLearnInputs.getState();
  const docs = grammarDocs ?? live.collections.grammar ?? new Map<string, Record<string, unknown>>();
  // Die Rangfolge der Wörter von heute ändert nur die Reihenfolge, nie die Zahl: hier nicht nötig.
  const base = { grammarDocs: docs, dailyOpen: [...extraTasks, ...inputs.dailyOpen], pool: inputs.pool, seed: 'tt-probe', gt: null, profile: inputProfile(), wordsToday: [] };
  return pickTopicTest(base, topic).length >= TT_MIN;
}

type FocusBase = Pick<RoundInput, 'dailyOpen' | 'pool' | 'profile' | 'wordsToday' | 'reported'>;

/**
 * Eingabe der Fokus-Runde aus dem Stand des Themas: Stufe und Lauf (`fo`), die Muster des Tages, ob vorn die kurze Regel steht, und die schon
 * eingeführten Muster. `state`: der lokal fortgeschriebene Lauf (nach einem Stufenwechsel mitten in der Runde), sonst der gespeicherte.
 */
function focusInput(a: {
  topic: string;
  day: string;
  seed: string;
  size: number;
  docs: ReadonlyMap<string, Record<string, unknown>>;
  base: FocusBase;
  nowMs: number;
  repairs?: readonly GrammarTask[];
  c1?: RoundInput['c1'];
  state?: FocusState | null;
}): { input: FocusRoundIn; day: ReturnType<typeof focusDay>; st: FocusState | null; introduced: string[] | 'all' } {
  const doc = a.docs.get(a.topic);
  const st0 = a.state === undefined ? readFocus(doc) : a.state;
  const st = focusOpen(st0) ? st0 : null;
  const day = focusDay(a.topic, doc, a.day, st);
  const entries = patsOf(doc);
  const introduced: string[] | 'all' = !isNewTopic(doc) && !Object.keys(entries).length ? 'all' : Object.entries(entries).filter(([, e]) => e.i !== undefined).map(([id]) => id);
  // Abwechselnd je Lerntag: zuerst ein eigener Fehlersatz bzw. zuerst eine fällige Themen-Wiederholung (bei nur einem Aufwärm-Platz kommt so beides dran).
  const warmFirst = Math.floor(dayKeyNoon(a.day) / 86_400_000) % 2 === 0 ? ('error' as const) : ('review' as const);
  const input: FocusRoundIn = {
    grammarDocs: a.docs,
    dailyOpen: a.base.dailyOpen,
    pool: a.base.pool,
    seed: a.seed,
    ...(a.base.profile ? { profile: a.base.profile } : {}),
    ...(a.base.wordsToday ? { wordsToday: a.base.wordsToday } : {}),
    ...(a.base.reported ? { reported: a.base.reported } : {}),
    ...(a.repairs?.length ? { repairs: a.repairs } : {}),
    ...(a.c1 ? { c1: a.c1 } : {}),
    nowMs: a.nowMs,
    size: a.size,
    topic: a.topic,
    stage: stageOf(st),
    pats: day.pats,
    rule: day.rule,
    warmFirst,
  };
  return { input, day, st, introduced };
}

/**
 * Fokus-Runde: eine Antwort auf eine Fokus-Aufgabe im Lauf buchen (dieselbe reine Rechnung wie beim Speichern) und nach einem Stufenwechsel
 * die noch offenen Fokus-Aufgaben in der neuen Stufe neu wählen (Aufstieg nach 3 sauberen Antworten in Folge, Abstieg nach 2 Fehlern am selben Muster).
 */
function focusAnswer(s: State, f: FocusRun, a: GrammarAnswer, tasks: GrammarTask[], pos: number): { focus: FocusRun; tasks: GrammarTask[] } {
  const stage = a.task.fo;
  if (!stage) return { focus: f, tasks };
  const live = useLive.getState();
  const docs = live.collections.grammar ?? new Map<string, Record<string, unknown>>();
  const nowMs = useClock.getState().now;
  const ok = isOk(a);
  const pat = a.task.pat ?? null;
  const add = pat ? (stage === 1 ? groupOf(f.topic, pat) : [pat]) : [];
  const introduced: string[] | 'all' = f.introduced === 'all' ? 'all' : [...new Set([...f.introduced, ...add])];
  const has = (id: string): boolean => introduced === 'all' || introduced.includes(id);
  const r = focusStepLive(f.topic, docs.get(f.topic), f.st, { day: s.day, clean: ok && a.help.level === 0, wrong: !ok, pat, stage, more: groupsLeft(f.topic, has), type: a.task.type, tiles: a.task.ease === 'tiles' }, nowMs);
  let next: FocusRun = { ...f, st: r.next, stage: r.next.s, introduced, moved: r.move === 'none' ? f.moved : r.move };
  const end = s.repeatAt ?? tasks.length;
  if ((r.move !== 'up' && r.move !== 'down') || pos >= end) return { focus: next, tasks };
  const inputs = useLearnInputs.getState();
  const fin = focusInput({
    topic: f.topic,
    day: s.day,
    seed: `${s.day}|focus|${s.step}`,
    size: f.size,
    docs,
    base: { dailyOpen: inputs.dailyOpen, pool: inputs.pool, profile: s.profile, wordsToday: ctxInput?.wordsToday ?? [], reported: reportedSetOf(live.docs['app/c1']) },
    nowMs,
    state: r.next,
  });
  next = { ...next, pats: fin.day.pats };
  return { focus: next, tasks: refocus(fin.input, tasks, pos, end) };
}

/** Runde bauen. Rückgabe: Eingabeart der ersten Aufgabe (für den Fokus im selben Handler). */
export function startGrammar(o: StartOpts): 'typed' | 'choice' | null {
  const live = useLive.getState();
  const nowMs = useClock.getState().now;
  const day = o.day ?? useClock.getState().today;
  const lang = useSettings.getState().lang;
  const inputs = useLearnInputs.getState();
  // D9: Eine Grammatikrunde, solange „Grammatik" heute Pflicht und offen ist, zählt als Pflicht.
  // Tagesweg: eine Themen- oder Kapitelrunde aus dem Grammatik-Reiter erledigt den offenen Grammatik-Schritt (nicht freie Mischrunde, Test, Kontrast, Art, Muster).
  // Nur ein Thema des Tages (`u.gt.topics`) oder eine Runde ohne festes Thema (Kapitel) – sonst erfüllte jede beliebige Themenrunde den Schritt
  // und das heutige Thema bliebe ungeübt (learning-scientist 02.11.2026, Befund 4).
  const gtToday = useTodayPlan.getState().plan?.u?.gt?.topics ?? [];
  const todayTopic = !o.topic || gtToday.includes(o.topic);
  // Grammatik-Buch (Emrah 08.11.2026, „Buch A“): eine Buch-Seite oder Klausur erledigt den offenen Grammatik-Schritt des Tages.
  const tabBlock = !o.block && !o.kind && !o.tasks?.length && !o.test && !o.pat && ((o.mode === 'topic' && todayTopic) || !!o.book) ? openGrammarBlock(day) : null;
  const ctx: Ctx = o.block || tabBlock ? 'duty' : o.kind || o.tasks?.length || o.test ? 'xtra' : roundCtx('gram', day);
  let mode: RoundMode = o.mode;
  if (mode === 'xtra' && ctx === 'duty') mode = 'duty';
  if (mode === 'duty' && ctx !== 'duty') mode = 'xtra';
  const plan = useTodayPlan.getState().plan;
  const docs = live.collections.grammar ?? new Map<string, Record<string, unknown>>();
  const profile = inputProfile();
  // Der Plan von heute friert das Tagesthema ein (`u.gt`); ältere Pläne ohne `gt` rechnen wie bisher.
  const gt = mode === 'duty' ? (plan?.u?.gt ?? null) : null;
  const rv = planRvOf(plan);
  const errorsMax = mode === 'duty' ? unitGrammarArgs(plan).errs : undefined;
  const words = safeWords(nowMs, plan);
  const wfFocus = focusFor(live.docs['app/profile']?.wf, { planAt: plan?.at ?? null, day });
  roundNo++;
  const seed = `${day}|${mode}|${o.topic ?? ''}|${roundNo}`;
  // Gemeldete Aufgaben (`app/c1.bad`) kommen nie wieder (learning-scientist 02.11.2026).
  const reported = reportedSetOf(live.docs['app/c1']);
  const base = {
    grammarDocs: docs,
    dailyOpen: [...(mode === 'topic' ? extraTasks : []), ...inputs.dailyOpen],
    pool: inputs.pool,
    seed,
    gt,
    profile,
    wordsToday: words,
    reported,
  } as const;
  ensureC1xLoaded();
  void preloadCheckRepairs();
  const c1 = c1ErrorResolver({ grammarDocs: docs, nowMs, seed, profile });
  // Kapitel-Arbeit (K3): Im Kapitel-Plan stehen Fehlersätze aus dem Kapitel vorn.
  const chapterTopics = mode === 'duty' && gt?.ch ? (programChapters()[gt.ch - 1]?.topics ?? null) : null;
  // Großpaket G4 (Entscheidung 2): Mit der neuen Grammatik kommen eigene Fehlersätze (`app/repair`) im Grammatik-Schritt und in der
  // Fehlersatz-Runde zurück, innerhalb derselben Höchstzahl. Der alte Weg (`gcfg.mod = 0`) bleibt unverändert.
  const gmod = grammarModuleOn(live.docs['app/profile']);
  // Fokus-Thema (Politur P3): die Pflichtrunde folgt dem eingefrorenen Fokus-Thema des Plans (`u.gt.fo`); aus dem Reiter ausdrücklich (`o.focus`).
  // Nie im Buch, im Test, in festen Runden und nicht mit dem Schalter „Neue Grammatik“ aus (dann der bisherige gemischte Weg).
  const gtFocus = gt?.fo === 1 && gt.topics[0] && topicById(gt.topics[0]) ? gt.topics[0] : null;
  const plainRound = !o.book && !o.test && !o.tasks?.length && !o.kind && !o.pat && !o.intro && !o.pats?.length && !o.prep;
  const focusTopic = !gmod || !plainRound ? null : o.focus && o.topic && topicById(o.topic) ? o.topic : mode === 'duty' && (!o.topic || o.topic === gtFocus) ? gtFocus : null;
  const repairs = (mode === 'duty' || mode === 'errors' || !!focusTopic) && gmod
    ? repairTasks(dueFehlersaetze({ grammarDocs: docs, repairDoc: live.docs['app/repair'], nowMs, today: day, lang }).filter((f) => f.store === 'repair' && !isReportedTask(reported, `rep:${f.id}`)), checkKwtOf)
    : [];
  const common = { ...base, nowMs, topic: o.topic ?? null, ...(errorsMax !== undefined ? { errorsMax } : {}), ...(c1 ? { c1 } : {}), ...(chapterTopics ? { chapter: chapterTopics } : {}), ...(repairs.length ? { repairs } : {}) };

  let tasks: GrammarTask[];
  let bookN = 0;
  let intro: IntroState | null = null;
  let test: TestState | null = null;
  const size = o.size ?? (tabBlock || focusTopic ? unitGrammarArgs(plan).n : ROUND_SIZE[mode]);
  let focus: FocusRun | null = null;
  // Einführung: die des Tages (Pflicht, `u.gt`) oder ein Einführungsschritt aus dem Kapitel (`o.intro`, Themenrunde).
  const introSrc = o.intro && topicById(o.intro.topic) ? { topic: o.intro.topic, pats: [...o.intro.pats] } : gt?.intro ? { topic: gt.intro, pats: gt.pats } : null;
  const introTopicId = introSrc ? introSrc.topic : null;

  if (o.book) {
    // Grammatik-Buch: feste Aufgaben der Seite bzw. der Klausur (pageTasks/examTasks), ohne Einführung, ohne Fehlersätze.
    const own = o.book.part === 'X' ? (o.book.chapter ? examTasks(o.book.chapter, o.book.attempt) : []) : o.book.topic ? pageTasks(o.book.topic, o.book.part, o.book.attempt) : [];
    if (!own.length) return null;
    // learning-scientist 08.11.2026: Ist die Buch-Seite der Grammatik-Schritt des Tages, kommen die fälligen Fehlersätze danach als Wiederholung
    // (nicht im Lektionstest und nicht in der Klausur); sie zählen nicht ins Seitenergebnis.
    // Zeit ehrlich (Politur P3): höchstens 2 angehängte Fehlersätze.
    const due = ctx === 'duty' && o.book.part !== 'T' && o.book.part !== 'X' ? selectRound({ ...common, mode: 'errors', size: Math.min(APPEND_MAX, errorsMax ?? APPEND_MAX) }).filter((t) => t.errorT !== null || !!t.rep) : [];
    tasks = [...own, ...due.filter((t) => !own.some((x) => x.key === t.key))];
    bookN = own.length;
  } else if (focusTopic) {
    // Fokus-Runde: 1–2 Aufwärm-Aufgaben, dann nur das Fokus-Thema in der Stufe des Tages; am ersten Tag (bzw. beim nächsten Einführungsschritt)
    // steht nach dem Aufwärmen die kurze Regel (höchstens 2 Muster).
    const fin = focusInput({ topic: focusTopic, day, seed, size, docs, base, nowMs, repairs, c1 });
    const r = selectFocusRound(fin.input);
    tasks = r.tasks;
    if (fin.day.rule && tasks.some((t) => t.fo !== undefined)) intro = { topic: focusTopic, pats: fin.day.pats, fresh: isNewTopic(docs.get(focusTopic)), vtN: 0, at: r.warm, cards: 'pending', passed: null, alt: [], blockAt: 0, blockLen: 0 };
    focus = { topic: focusTopic, stage0: fin.input.stage, stage: fin.input.stage, st: fin.st, pats: fin.day.pats, introduced: fin.introduced, warm: r.warm, size, moved: 'none' };
  } else if (o.test && o.topic) {
    // Themen-Test (K4): 6 Aufgaben über alle Muster des Themas; weniger als 4 → „in Vorbereitung“, keine Runde.
    const picked = pickTopicTest(base, o.topic);
    if (picked.length < TT_MIN) return null;
    tasks = picked;
    test = { topic: o.topic, n: picked.length, result: null };
  } else if (o.tasks?.length) {
    // Kontrast-Runde (P49): die Aufgaben stehen fest (A und B im Wechsel); Kontext `xtra`.
    tasks = [...o.tasks];
  } else if (o.kind) {
    // Anwenden: eine Runde nur einer c1x-Art, über die eingeführten Muster.
    tasks = kindRound({ kind: o.kind, size: o.size ?? 6, grammarDocs: docs, seed, wordsToday: words, lexDone: lexDoneSet(), bad: reported });
  } else if (o.pat && o.topic) {
    // Ein Muster üben (Themenblatt): 4 Aufgaben nur dieses Musters.
    tasks = selectRound({ ...common, mode: 'topic', size: 4, errorsMax: 0, introBlock: { topic: o.topic, pats: [o.pat] }, gt: null });
  } else if (introSrc && introTopicId && topicById(introTopicId)) {
    const pats = introSrc.pats.filter((p) => patternsOf(introTopicId)?.patterns.some((x) => x.id === p));
    const fresh = isNewTopic(docs.get(introTopicId));
    if (pats.length) {
      // Kurzweg (P34): Thema in `app/c1.place.skip` und neu → Kurztest mit 4 Aufgaben über alle Muster des Themas statt zwei.
      const kurz = fresh && skipTopicsOf(live.docs['app/c1']).has(introTopicId);
      const allPats = patternsOf(introTopicId)?.patterns.map((p) => p.id) ?? pats;
      const vt0 = fresh ? selectVortest({ ...base, mode: 'duty', topic: introTopicId, pats: kurz ? allPats : pats, introduce: introTopicId, n: kurz ? SKIP_TEST_N : 2 }) : [];
      const vtN = kurz && vt0.length === SKIP_TEST_N ? SKIP_TEST_N : vt0.length >= 2 ? 2 : 0;
      const vt = vt0.slice(0, vtN);
      const exclude = new Set(vtN ? vt.map((x) => x.key) : []);
      const main = selectRound({ ...common, mode, size: Math.max(1, size - vtN), introBlock: { topic: introTopicId, pats }, exclude });
      // Lage des Einführungsblocks in `main` (Fehlersätze stehen davor).
      const at = main.findIndex((x) => x.errorT === null && x.topic === introTopicId && !!x.pat && pats.includes(x.pat));
      let len = 0;
      while (at >= 0 && len < INTRO_TASKS && main[at + len] && main[at + len]!.topic === introTopicId && pats.includes(main[at + len]!.pat ?? '') && main[at + len]!.errorT === null) len++;
      const alt = vtN && len ? selectRound({ ...common, mode, size: len, introBlock: null, errorsMax: 0, exclude: new Set([...exclude, ...main.map((x) => x.key)]) }) : [];
      tasks = [...(vtN ? vt : []), ...main];
      intro = { topic: introTopicId, pats, fresh, vtN, ...(vtN === SKIP_TEST_N ? { kurz: true } : {}), cards: 'pending', passed: null, alt, blockAt: Math.max(0, at) + vtN, blockLen: len };
    } else {
      // Thema ohne Musterdatei: wie bisher eine Regelkarte vor der ersten Aufgabe.
      tasks = selectRound({ ...common, mode, size });
      if (fresh) intro = { topic: introTopicId, pats: [], fresh: true, vtN: 0, cards: 'pending', passed: null, alt: [], blockAt: 0, blockLen: 0 };
    }
  } else if (o.pats?.length && o.topic) {
    // Übung der schwachen Stellen (K5): die Muster zuerst, der Rest der Runde aus dem ganzen Thema.
    const weak = selectRound({ ...common, mode: 'topic', size: Math.min(INTRO_TASKS, size), errorsMax: 0, introBlock: { topic: o.topic, pats: [...o.pats] }, gt: null });
    const rest = selectRound({ ...common, mode: 'topic', size: Math.max(0, size - weak.length), introBlock: null, gt: null, exclude: new Set(weak.map((x) => x.key)) });
    tasks = [...rest.filter((x) => x.errorT !== null), ...weak, ...rest.filter((x) => x.errorT === null)].slice(0, size);
  } else {
    tasks = selectRound({
      ...common,
      mode,
      size,
      // Einführungsbremse (höchstens 1 neues Thema je 3 Lerntage, nie bei ≥ 10 offenen Fehlersätzen): nur die Pflichtrunde führt ein Thema ein.
      introduce: mode === 'duty' && !gt ? introTopic(docs, day, nowMs) : null,
      // Wochenfokus (P50): erst für Pläne, die nach der Wahl angelegt wurden; der gespeicherte Plan von heute bleibt eingefroren.
      // Im Kapitel-Plan (`gt.ch`) rückt kein Wochenfokus nach vorn: er steckt schon in `gt.topics` (`chapterDay`).
      focusTopic: mode === 'duty' && !gt?.ch ? (focusTopicOf(wfFocus) ?? (!gt ? planFocusTopic(plan) : null)) : null,
      ...(flags.slotPlan && (mode === 'duty' || mode === 'xtra') ? { slotPlan: { focus: wfFocus } } : {}),
    });
    // Regelkarte vor der ersten Runde eines neuen Themas (Lernweg ①): das erste Thema der Runde, das noch nie geübt wurde.
    const t0 = tasks.find((t) => t.errorT === null && isNewTopic(docs.get(t.topic)))?.topic ?? null;
    if (t0) {
      const pats = (patternsOf(t0)?.introPlan[0] ?? []).slice(0, 2);
      intro = { topic: t0, pats, fresh: true, vtN: 0, cards: 'pending', passed: null, alt: [], blockAt: 0, blockLen: 0 };
    }
  }
  extraTasks = [];
  ctxInput = { grammarDocs: docs, dailyOpen: base.dailyOpen, pool: base.pool, seed, gt, profile, wordsToday: words };

  // Stand der Muster beim Start: Grundlage für „was hat sich bewegt“.
  const before: Record<string, PatEntry | undefined> = {};
  for (const t of tasks) if (t.pat && !(t.pat in before)) before[t.pat] = patsOf(docs.get(t.topic))[t.pat];
  const next: Partial<State> = {
    intro,
    test,
    prep: !!o.prep && !test,
    active: true,
    status: tasks.length ? 'running' : 'summary',
    mode,
    topic: o.topic ?? null,
    ctx,
    day,
    lang,
    profile,
    rv,
    tasks,
    pos: 0,
    step: useGrammarSession.getState().step + 1,
    results: [],
    repeatAt: null,
    startedAt: performance.now(),
    activeMs: 0,
    endedN: 0,
    lastInteract: performance.now(),
    block: o.block ?? tabBlock ?? null,
    before,
    patLog: [],
  };
  useGrammarSession.setState({ ...next, fixed: !!(test || o.tasks?.length || o.kind || o.book), displaced: [], ext: o.ext && o.kind && ctx === 'xtra' ? o.ext : null, book: o.book ? { ...o.book, saved: false, n: bookN } : null, focus });
  tutorRoundStart(day, ctx === 'duty');
  return tasks.length ? firstKind({ tasks, intro }) : null;
}

/** Block der Tageseinheit abschließen (Knopf „Weiter“ in der Zusammenfassung). */
export function reportGrammarDone(): void {
  const s = useGrammarSession.getState();
  if (s.block) unitDone(s.block);
}

export function touchGrammar(): void {
  const s = useGrammarSession.getState();
  if (!s.active) return;
  const now = performance.now();
  const add = s.lastInteract > 0 ? Math.min(IDLE_CAP_MS, Math.max(0, now - s.lastInteract)) : 0;
  useGrammarSession.setState({ activeMs: s.activeMs + add, lastInteract: now });
}

/** Höchstens so viele falsche Aufgaben kommen am Rundenende noch einmal (N47). */
export const REPEAT_MAX = 3;
/** Zeit ehrlich (Politur P3): höchstens so viele Aufgaben werden an eine Fokus-Runde bzw. Buch-Seite angehängt. */
export const APPEND_MAX = 2;
/** Geplante Dauer: rund 0,8 Aufgaben je Minute (`grammarTasksFor`); je angehängter Aufgabe muss so viel Zeit übrig sein. */
const TASK_MS = 75_000;
const REPEAT_MS = 50_000;

/**
 * Wie viele falsche Aufgaben dürfen am Ende noch einmal kommen? Fokus-Runde: höchstens `APPEND_MAX` und nur, solange die geplante Zeit
 * (Plätze ÷ 0,8 Aufgaben je Minute) nicht überschritten wird – die Runde dauert nie länger als angekündigt. Sonst wie bisher `REPEAT_MAX`.
 */
export function repeatCap(s: Pick<State, 'focus' | 'activeMs'>): number {
  if (!s.focus) return REPEAT_MAX;
  const left = s.focus.size * TASK_MS - s.activeMs;
  return Math.max(0, Math.min(APPEND_MAX, Math.floor(left / REPEAT_MS)));
}

/** Steht die Runde gerade in der Wiederholung der falschen Aufgaben? */
export const inRepeat = (s: Pick<State, 'repeatAt' | 'pos'>): boolean => s.repeatAt !== null && s.pos >= s.repeatAt;

/** Sind jetzt die Musterkarten (bzw. die Regelkarte) dran? Vor der ersten Aufgabe, bzw. nach dem nicht bestandenen Vortest. */
export const cardsDue = (s: Pick<State, 'status' | 'pos' | 'intro'>): boolean => s.status === 'running' && !!s.intro && s.intro.cards === 'pending' && s.pos === (s.intro.at ?? s.intro.vtN) && s.intro.passed !== true;

/** Läuft gerade der Vortest (Position 0 oder 1 bei zwei Vortest-Aufgaben)? */
export const inVortest = (s: Pick<State, 'pos' | 'intro' | 'status'>): boolean => s.status === 'running' && !!s.intro && s.pos < s.intro.vtN;

function finish(s: State, aborted0: boolean): void {
  // Nur Antworten seit dem letzten gezählten Rundenende (nach Verlassen und Wiedereinstieg nichts doppelt).
  const fresh = s.results.slice(Math.min(s.endedN ?? 0, s.results.length));
  const n = fresh.length;
  if (n < 1) return;
  // Die Wiederholung am Ende ist freiwillige Übung: Abbruch dort ist kein Abbruch der Runde.
  const aborted = aborted0 && !inRepeat(s);
  void learnRecorder.roundEnd({
    day: s.day,
    act: 'gram',
    ctx: s.ctx,
    partial: gramRoundPartial({ aborted, pos: Math.min(s.pos, s.repeatAt ?? s.tasks.length), tasks: s.repeatAt ?? s.tasks.length, ctx: s.ctx, mode: s.mode, answers: n, dutyMin: DUTY_ROUND.gram }),
    n,
    right: fresh.filter((r) => r.ok).length,
    activeMs: s.activeMs,
  });
}

const isOk = (a: GrammarAnswer): boolean => answerRight(a) && a.firstWrong === undefined;

/** Vortest bestanden (§5.3): beide Aufgaben richtig, ohne Hilfe, jede in höchstens 20 s. */
const VT_MS = 20_000;
const cleanAnswer = (a: GrammarAnswer): boolean => isOk(a) && a.help.level === 0 && a.ms <= VT_MS;

/**
 * Korrekturrunde P3 (Punkt 4, LS3): beim Verbergen gebuchte Antworten (Zeitstempel). Gespeichert ist schon; das spätere
 * „Weiter“ bzw. Verlassen rechnet die Runde weiter, ohne ein zweites Mal zu speichern.
 */
const bookedT = new Set<number>();

/** Die Antwort mit dem, was an dieser Stelle der Runde feststeht (Vortest, Themen-Test), und der daraus folgende Zustand. */
type Enriched = { a: GrammarAnswer; intro: State['intro']; tasks: GrammarTask[]; test: State['test'] };

/**
 * Die Antwort so anreichern, wie sie gebucht wird: mit der zweiten (bzw. vierten) Vortest-Antwort steht das Ergebnis fest (`vt`), mit der
 * letzten Themen-Test-Antwort ebenfalls (`tt`). EINE Stelle für „Weiter“ und für das Buchen beim Verlassen (`bookGrammarLeft`) – sonst gingen
 * `vt`/`tt` verloren, wenn die Antwort beim Verbergen gebucht wurde (der spätere „Weiter“-Weg schreibt dann nicht mehr). Rein: ändert den Zustand nicht.
 */
/** M0: c1x-Arten, deren Antworten aus einer Praxis-Runde `ext` tragen (kwt/err buchen nur Grammatik, wf nur Wörter). */
const EXT_KINDS: ReadonlySet<C1Kind> = new Set<C1Kind>(['kwt', 'err', 'wf']);

function enrichGrammar(s: State, given: GrammarAnswer, repeating: boolean): Enriched {
  // „Verstehe ich nicht“ (O4): nie „ohne Hilfe“, nie ein Fehler – für beide Aufgaben-Oberflächen an EINER Stelle.
  const a0 = wasUnclear(given.task) ? afterUnclear(given) : given;
  const kind = a0.task.c1?.kind;
  let a = s.ext && kind && EXT_KINDS.has(kind) ? { ...a0, ext: s.ext } : a0;
  let intro = s.intro;
  let tasks = s.tasks;
  // Vortest: Mit der zweiten Antwort steht das Ergebnis fest und geht als `vt` mit dieser Antwort ins Thema.
  if (intro && !repeating && intro.vtN >= 2 && s.pos === intro.vtN - 1 && intro.passed === null) {
    // 2 Aufgaben: beide sauber. Kurzweg (4 Aufgaben): mindestens 3 sauber (Lernplattform 3.0 P34). „Sauber“ = richtig, ohne Hilfe, unter 20 s.
    const cleanN = s.results.slice(0, intro.vtN - 1).filter((r) => r.clean === true).length + (cleanAnswer(a) ? 1 : 0);
    const ok = cleanN >= (intro.vtN === SKIP_TEST_N ? SKIP_TEST_PASS : 2);
    const pats = [...new Set(tasks.slice(0, intro.vtN).map((x) => x.pat).filter((x): x is string => !!x))];
    a = { ...a, vt: { ok, pats } };
    intro = { ...intro, passed: ok };
    if (ok && intro.alt.length && intro.blockLen) {
      tasks = [...tasks.slice(0, intro.blockAt), ...intro.alt.slice(0, intro.blockLen), ...tasks.slice(intro.blockAt + intro.blockLen)];
      intro = { ...intro, cards: 'done' };
    }
  }
  // Themen-Test (K4): Mit der letzten Testantwort steht das Ergebnis fest und geht als `tt` mit dieser Antwort ins Thema. Zählt nur richtig ohne Hilfe.
  let test = s.test;
  if (test && !repeating && test.result === null && s.pos === test.n - 1) {
    // G8 (LS-B2): gemeldete Testaufgaben (`xt`) fallen aus dem Ergebnis, solange mindestens `TT_MIN` bleiben (`testVoidOpen` sorgt dafür).
    const rows = s.results.slice(0, test.n - 1);
    const out = rows.filter((r) => r.xt).length + (a.xt ? 1 : 0);
    const all = test.n;
    const n = all - out >= TT_MIN ? all - out : all;
    const counts = (xt: boolean | undefined): boolean => n === all || !xt;
    const c = rows.filter((r) => counts(r.xt) && r.ok && !r.help).length + (counts(a.xt) && isOk(a) && a.help.level === 0 ? 1 : 0);
    // Schwache Muster (falsch oder mit Hilfe), dieselbe Regel wie die Liste „Das übst du als Nächstes“ im Ergebnis: danach wird genau das geübt (`tt.w`).
    const weakRows = [...rows.filter((r) => counts(r.xt) && (!r.ok || r.help)).map((r) => r.pat), ...(counts(a.xt) && (!isOk(a) || a.help.level > 0 || a.firstWrong !== undefined) ? [a.task.pat] : [])];
    const w = [...new Set(weakRows.filter((x): x is string => !!x))];
    a = { ...a, tt: { c, n, ...(w.length ? { w } : {}) } };
    test = { ...test, result: { c, n, ok: ttPassed(c, n) } };
  }
  return { a, intro, tasks, test };
}

/** Beim Verbergen: die Antwort speichern (mit `left: true`, angereichert wie bei „Weiter“), die Aufgabe bleibt mit ihrem Ergebnis stehen. Genau einmal je Antwort. */
export function bookGrammarLeft(a: GrammarAnswer): void {
  const s = useGrammarSession.getState();
  if (!s.active || bookedT.has(a.t)) return;
  bookedT.add(a.t);
  const repeating = inRepeat(s);
  if (!repeating && !a.void) void learnRecorder.grammar({ ...enrichGrammar(s, a, repeating).a, left: true });
}

/** Antwort übernehmen und weiter. Rückgabe: Eingabeart der nächsten Aufgabe. */
export function commitGrammar(a0: GrammarAnswer): 'typed' | 'choice' | null {
  if (!a0.left) touchGrammar();
  const s = useGrammarSession.getState();
  // N47: Die Wiederholung am Rundenende wird nicht noch einmal gespeichert oder gezählt.
  const repeating = inRepeat(s);
  const e = enrichGrammar(s, a0, repeating);
  const a = e.a;
  const intro = e.intro;
  const test = e.test;
  let tasks = e.tasks;
  // Schon beim Verbergen gespeichert (Punkt 4): nicht noch einmal.
  const booked = bookedT.delete(a.t);
  // Gemeldete Aufgabe (UX-Neuanfang D): zählt nicht – nicht gespeichert, keine Zeile in der Runde, kein Musterlog.
  // Auch wenn sie beim Verbergen schon „gebucht“ war: gespeichert wurde sie dann nicht (`learnRecorder.grammar` übergeht `void`).
  // Im Vortest zählt jede Antwort für das Ergebnis; im Themen-Test fällt eine gemeldete Antwort aus dem Ergebnis (`xt`, G8), gespeichert wird sie.
  const voided = a.void === true;
  if (!repeating && !booked && !voided) void learnRecorder.grammar(a);
  const row: GrammarRow = {
    key: a.task.key,
    topic: a.task.topic,
    ok: isOk(a),
    verdict: a.verdict,
    pat: a.task.pat ?? null,
    help: a.help.level > 0 || a.firstWrong !== undefined,
    given: a.firstWrong ?? a.given,
    right: a.task.x?.kind === 'find' && a.task.x.fixed ? a.task.x.fixed : a.task.prompt.includes('___') ? fillGap(a.task.prompt, a.task.answer) : a.task.answer,
    dontKnow: a.dontKnow,
    clean: cleanAnswer(a),
    ...(a.xt ? { xt: true as const } : {}),
  };
  const results = repeating || voided ? s.results : [...s.results, row];
  const patLog = repeating || voided || !a.task.pat || a.alt || a.aside ? s.patLog : [...s.patLog, { pat: a.task.pat, ok: row.ok, help: row.help ?? false, t: a.t }];
  const pos = s.pos + 1;
  let repeatAt = s.repeatAt;
  // Fokus-Runde: nur Antworten auf Fokus-Aufgaben (`task.fo`) bewegen den Lauf; „Auch richtig“ ist kein Beleg (wie beim Speichern).
  let focus = s.focus ?? null;
  if (focus && !repeating && !voided && a.task.fo && a.task.topic === focus.topic && !a.alt && !a.aside) {
    const fa = focusAnswer(s, focus, a, tasks, pos);
    focus = fa.focus;
    tasks = fa.tasks;
  }
  // Themen-Test: keine „Nochmal“-Runde, das Ergebnis kommt sofort; die schwachen Stellen übt die nächste Runde (Cursor-Phase „Üben“).
  if (pos >= tasks.length && repeatAt === null && !test && !bookTesting(s.book)) {
    const wrong = new Set(results.filter((r) => !r.ok).map((r) => r.key));
    const used = new Set(tasks.map((t) => t.key));
    const again: GrammarTask[] = [];
    // Zeit ehrlich (Politur P3): in der Fokus-Runde höchstens 2 und nur, solange die geplante Zeit reicht.
    const cap = repeatCap(s);
    // Von `win` verdrängte Aufgaben zuerst (sie kamen heute sonst nicht mehr dran), dann die falschen.
    for (const t of s.displaced ?? []) {
      if (again.length >= cap || used.has(t.key)) continue;
      used.add(t.key);
      again.push(t);
    }
    for (const t of tasks.filter((x) => wrong.has(x.key))) {
      if (again.length >= cap) break;
      // Eine ungesehene Variante desselben Musters statt derselben Aufgabe (§4.7). Ohne Muster gilt nur in Plänen der alten Regel dieselbe Aufgabe.
      if (t.pat && ctxInput) {
        const v = variantOf(t, { mode: 'xtra', ...ctxInput, exclude: used });
        if (v) {
          used.add(v.key);
          again.push({ ...v, errorT: null });
        }
      } else if (s.rv === 1) again.push(t);
    }
    if (again.length) {
      repeatAt = tasks.length;
      tasks = [...tasks, ...again];
    }
  }
  const done = pos >= tasks.length;
  const next: State = { ...s, tasks, intro, test, repeatAt, results, patLog, pos, step: s.step + 1, status: done ? 'summary' : 'running', focus };
  // Grammatik-Buch: Ergebnis speichern, sobald die Seite (ohne die freiwillige Wiederholung am Ende) fertig ist – genau einmal.
  if (s.book && !s.book.saved && pos >= Math.min(s.book.n ?? Infinity, repeatAt ?? tasks.length)) next.book = saveBook(s.book, results, s.activeMs, bookKeys(s));
  // Im Themen-Test bleibt jede Aufgabe, wie sie ist (keine Rückstufung).
  // Tutor-Engine (S3): Zug nach der Antwort (bekannte Aufgabe nach 3 Fehlern, Mini-Lektion, Stufenwechsel). Nie im Vortest, Themen-Test, in der
  // Wiederholung am Ende oder in einer festen Aufgabenfolge; ersetzt wird an Ort und Stelle, die Runde wird nie kürzer.
  const acted = !repeating && !voided && !s.book && !inVortest(s) && !(s.test && s.pos < s.test.n) ? tutorStep(s, next, a, done) : false;
  // Hat die Tutor-Engine die Runde schon eine Stufe gestützter gestellt (−1), greift die alte Rückstufung nicht zusätzlich (nicht doppelt erleichtern).
  const eased = !next.fixed && useTutorSession.getState().s.shift === -1;
  // Fokus-Runde: die Stufe des Laufs entscheidet über leichtere Formen (`focusStep`), nicht die Rückstufung der gemischten Runde.
  if (!acted && !eased && !done && !s.book && !s.focus && !inRepeat(next) && !cardsDue(next) && !(test && pos < test.n)) {
    // Rückstufung: zwei Fehlschläge in Folge im Thema der nächsten Aufgabe → eine Form leichter (nur in dieser Runde), gleiches Muster.
    const live = useLive.getState();
    const nextTask = tasks[pos];
    const nextTopic = nextTask?.topic;
    const seen = new Set<string>(nextTopic && Array.isArray(live.collections.grammar?.get(nextTopic)?.seen) ? (live.collections.grammar?.get(nextTopic)?.seen as unknown[]).map(String) : []);
    const inputs = useLearnInputs.getState();
    const samePat = (c: GrammarTask) => !nextTask?.pat || c.pat === nextTask.pat;
    const cands = [...inputs.dailyOpen, ...inputs.pool, ...allSeedTasks()].filter((c) => samePat(c) && (s.profile === 'keys' || !wholeSentence(c)));
    next.tasks = stepDownTasks(tasks, pos, results, cands, seen);
  }
  if (done) finish(next, false);
  useGrammarSession.setState(next);
  const t = next.tasks[pos];
  if (!t || done) return null;
  if (cardsDue(next)) return null;
  return kindOf(t);
}

/** Ergebnis einer Buch-Seite bzw. Klausur speichern (im Hintergrund) und als gespeichert markieren. Gemeldete Aufgaben zählen nicht. */
/** Schlüssel der Buch-Aufgaben einer Runde (ohne angehängte Fehlersätze). */
export function bookKeys(s: Pick<State, 'tasks' | 'book'>): ReadonlySet<string> {
  return new Set(s.tasks.slice(0, s.book?.n ?? s.tasks.length).map((t) => t.key));
}

function saveBook(b: BookRun, rows: readonly GrammarRow[], activeMs: number, keys: ReadonlySet<string>): BookRun {
  const counted = rows.filter((r) => !r.xt && keys.has(r.key));
  const c = counted.filter((r) => r.ok).length;
  const n = counted.length;
  const t = Date.now();
  // data-guard 08.11.2026: ein fehlgeschlagenes Speichern wird genau einmal wiederholt (danach steht der Fehler im Protokoll).
  const once = (run: () => Promise<boolean>): void => void run().then((ok) => (ok ? true : run()));
  if (b.part === 'X' && b.chapter) {
    const g = examGrade(c, n);
    const ch = b.chapter;
    const e = { t, c, n, p: g.pct, g: g.grade, w: weakTopics(counted) };
    once(() => recordExam(ch, e));
  } else if (b.topic && b.part !== 'X') {
    const topic = b.topic;
    const part = b.part;
    once(() => recordPage(topic, part, c, n, t));
  }
  void activeMs;
  return { ...b, saved: true };
}

/** Kandidaten für Ersatzaufgaben (dieselbe Quelle wie die Rückstufung). */
function tutorPool(profile: InputProfile): GrammarTask[] {
  const inputs = useLearnInputs.getState();
  return [...inputs.dailyOpen, ...inputs.pool, ...allSeedTasks()].filter((c) => !c.c1 && (profile === 'keys' || !wholeSentence(c)));
}

/** Gesehene Aufgaben aller Themen (bevorzugt werden ungesehene). */
function seenAll(): Set<string> {
  const out = new Set<string>();
  for (const doc of useLive.getState().collections.grammar?.values() ?? []) if (Array.isArray(doc.seen)) for (const k of doc.seen as unknown[]) out.add(String(k));
  return out;
}

/**
 * Antwort in die Tutor-Sitzung buchen und den Zug in der Runde umsetzen (ändert `next` an Ort und Stelle). Wahr, wenn eine Aufgabe ersetzt wurde
 * (dann keine zusätzliche Rückstufung). Ohne Lernermodell zählt die Sitzung mit, ersetzt wird nichts.
 */
function tutorStep(s: State, next: State, a: GrammarAnswer, done: boolean): boolean {
  // Von der Engine absichtlich leicht eingesetzte Aufgaben (`win`, nach `explain`) zählen nicht für die Quote (sie würden sie nach oben ziehen).
  const fresh = a.task.errorT === null && !a.task.c1 && !plantedOf(a.task);
  const m = learnerNow();
  const open = !done && !next.fixed && !inRepeat(next) && !cardsDue(next) && !!m;
  const end = next.repeatAt ?? next.tasks.length;
  const pool = open ? tutorPool(s.profile) : [];
  const seen = open ? seenAll() : new Set<string>();
  const run = (d: { move: Move; why: WhyCode }) =>
    m ? roundMove({ tasks: next.tasks, pos: next.pos, end, d, m, shift: useTutorSession.getState().s.shift, profile: s.profile, seed: `${next.day}|${next.step}`, pool, seen, pat: a.task.pat ?? null }) : null;
  // `win` nur, wenn es eine bekannte Aufgabe gibt; sonst bleibt die Runde, wie sie ist (die Serie zählt weiter). `explain` gilt, wo die
  // Rückmeldung die Mini-Lektion zeigt (nicht in festen Runden), auch wenn danach keine leichtere Aufgabe bereitsteht.
  // Fokus-Runde: kein Stufenwechsel über die Quote (freier/gestützter) – dort führt die Stufe des Laufs; Mini-Lektion und „Kurz etwas Bekanntes“ bleiben.
  const d = tutorRecord(factOf(a, fresh), m, (x) => (x.move === 'win' ? open && (run(x)?.at ?? null) !== null : x.move === 'explain' ? !next.fixed : !next.focus));
  if (!open) return false;
  const r = run(d);
  if (!r || r.at === null) return false;
  let t = r.tasks[r.at] as GrammarTask;
  // Nach der Mini-Lektion ersetzt die Engine die nächste Aufgabe durch dasselbe Muster in leichterer Form: sie bleibt eine Fokus-Aufgabe.
  const replaced = next.tasks[r.at];
  if (next.focus && d.move === 'explain' && replaced?.fo && t.topic === next.focus.topic) {
    t = { ...t, slot: 'focus', fo: next.focus.stage };
    r.tasks[r.at] = t;
  }
  next.tasks = r.tasks;
  if (r.displaced) next.displaced = [...(next.displaced ?? []), r.displaced];
  if (t.pat && !(t.pat in next.before)) next.before = { ...next.before, [t.pat]: patsOf(useLive.getState().collections.grammar?.get(t.topic))[t.pat] };
  if (r.why) markTask(t, r.why, d.move === 'win' || d.move === 'explain');
  return true;
}

/** „Los“ in der Einführung: die erste (bzw. nächste) Aufgabe erscheint. Rückgabe: Eingabeart dieser Aufgabe (für den Fokus im selben Handler). */
export function startAfterIntro(): 'typed' | 'choice' | null {
  const s = useGrammarSession.getState();
  if (!s.intro || s.intro.cards !== 'pending') return null;
  useGrammarSession.setState({ intro: { ...s.intro, cards: 'done' }, step: s.step + 1, startedAt: performance.now(), lastInteract: performance.now() });
  return kindOf(s.tasks[s.pos]);
}

export function leaveGrammar(): void {
  // Punkt 4 (LS3): ein geprüftes, noch nicht mit „Weiter“ bestätigtes Ergebnis wird gebucht – genau einmal, vor dem Abräumen.
  flushLeaveBook();
  const s = useGrammarSession.getState();
  if (!s.active) return;
  if (s.status === 'running') finish(s, true);
  useGrammarSession.setState({ active: false, endedN: s.results.length });
}

/** Stand der Muster am Rundenende: die Einträge vom Start plus alle Antworten der Runde (`patPush`, dieselbe Regel wie beim Schreiben). */
export function patternGrowth(s: Pick<State, 'before' | 'patLog' | 'day'>): Array<{ pat: string; from: PatEntry | undefined; to: PatEntry; n: number; clean: number }> {
  const out = new Map<string, { from: PatEntry | undefined; to: PatEntry; n: number; clean: number }>();
  for (const e of s.patLog) {
    const cur = out.get(e.pat);
    const from = cur ? cur.from : s.before[e.pat];
    const prev = cur ? cur.to : s.before[e.pat];
    const to = patPush(prev, { ok: e.ok, help: e.help, day: s.day, t: e.t });
    out.set(e.pat, { from, to, n: (cur?.n ?? 0) + 1, clean: (cur?.clean ?? 0) + (e.ok && !e.help ? 1 : 0) });
  }
  return [...out.entries()].map(([pat, v]) => ({ pat, ...v }));
}

// ------------------------------------------------------------------ Fortsetzen (architektur.md §3.2, G3)

/** Zähler der Grammatik-Runde (R4): Nenner = geplante Runde, Wiederholungen falscher Aufgaben getrennt als `extra`. */
export function grammarProgress(s: Pick<State, 'status' | 'tasks' | 'pos' | 'repeatAt'> & { book?: State['book'] }): { n: number; total: number; extra: number } | null {
  if (s.status !== 'running') return null;
  // Buch-Seite (UX-Prüfung 09.11.2026 S2): der Zähler zählt die Seite („6 Lücken“); angehängte fällige Fehlersätze laufen danach als Wiederholung.
  const bookN = s.book?.n && s.book.n < s.tasks.length ? s.book.n : null;
  const total = bookN ?? s.repeatAt ?? s.tasks.length;
  return { n: Math.min(total, s.pos + 1), total, extra: Math.max(0, s.tasks.length - total) };
}

export type GrammarSnap = Pick<State, 'status' | 'mode' | 'topic' | 'ctx' | 'day' | 'lang' | 'tasks' | 'pos' | 'results' | 'repeatAt'> & {
  /** Älterer Stand: nur das Thema der Regelkarte. */
  intro?: IntroState | string | null;
  profile?: InputProfile;
  rv?: 1 | 2;
  before?: State['before'];
  patLog?: State['patLog'];
  test?: TestState | null;
  fixed?: boolean;
  displaced?: GrammarTask[];
  endedN?: number;
  /** M0: Herkunft Praxis der c1x-Runde (fehlt bei älteren Ständen = keine). */
  ext?: 'c1x' | null;
  book?: BookRun | null;
  /** Fokus-Runde (fehlt bei älteren Ständen = keine). */
  focus?: FocusRun | null;
};

/** Momentaufnahme der laufenden Runde (Aufgaben, Position, Ergebnisse); Antworten liegen schon in der db. */
export function grammarSnapshot(): GrammarSnap | null {
  const s = useGrammarSession.getState();
  if (!s.active || !s.tasks.length) return null;
  const { status, mode, topic, ctx, day, lang, tasks, pos, results, repeatAt, intro, profile, rv, before, patLog, test, fixed, displaced, endedN, ext, book, focus } = s;
  return { status, mode, topic, ctx, day, lang, tasks, pos, results, repeatAt, intro, profile, rv, before, patLog, test, ...(fixed ? { fixed } : {}), ...(displaced?.length ? { displaced } : {}), ...(endedN ? { endedN } : {}), ...(ext ? { ext } : {}), ...(book ? { book } : {}), ...(focus ? { focus } : {}) };
}

const legacyIntro = (topic: string): IntroState => ({ topic, pats: [], fresh: true, vtN: 0, cards: 'pending', passed: null, alt: [], blockAt: 0, blockLen: 0 });

/** Synchron herstellen (gleiche Aufgabe); schreibt nie in die db, aktive Minuten zählen neu. */
export function restoreGrammar(snap: GrammarSnap): boolean {
  if (!snap || !Array.isArray(snap.tasks) || !snap.tasks.length || typeof snap.pos !== 'number' || snap.pos < 0 || snap.pos > snap.tasks.length) return false;
  const raw = snap.intro;
  const intro: IntroState | null = typeof raw === 'string' ? (snap.pos === 0 ? legacyIntro(raw) : null) : raw && typeof raw === 'object' ? raw : null;
  useGrammarSession.setState({
    ...snap,
    results: Array.isArray(snap.results) ? snap.results : [],
    repeatAt: typeof snap.repeatAt === 'number' ? snap.repeatAt : null,
    intro,
    profile: snap.profile === 'touch' || snap.profile === 'keys' ? snap.profile : inputProfile(),
    rv: snap.rv === 2 ? 2 : 1,
    before: snap.before && typeof snap.before === 'object' ? snap.before : {},
    patLog: Array.isArray(snap.patLog) ? snap.patLog : [],
    test: snap.test && typeof snap.test === 'object' && typeof snap.test.topic === 'string' && typeof snap.test.n === 'number' ? snap.test : null,
    prep: false,
    fixed: !!(snap.test && typeof snap.test === 'object') || !!snap.fixed,
    displaced: Array.isArray(snap.displaced) ? snap.displaced : [],
    ext: snap.ext === 'c1x' && snap.ctx === 'xtra' ? 'c1x' : null,
    book: snap.book && typeof snap.book === 'object' && ['A', 'B', 'C', 'T', 'X'].includes(String(snap.book.part)) ? snap.book : null,
    focus: snap.focus && typeof snap.focus === 'object' && typeof snap.focus.topic === 'string' && [1, 2, 3, 4].includes(snap.focus.stage) && typeof snap.focus.size === 'number' ? snap.focus : null,
    active: true,
    step: useGrammarSession.getState().step + 1,
    startedAt: performance.now(),
    activeMs: 0,
    endedN: typeof snap.endedN === 'number' && snap.endedN >= 0 ? snap.endedN : 0,
    lastInteract: performance.now(),
  });
  if (useTutorSession.getState().day !== snap.day) tutorRoundStart(snap.day, snap.ctx === 'duty');
  return true;
}

/** Leichtere Aufgabe zum selben Muster („Verstehe ich nicht“, O4), solange `task` die laufende Aufgabe einer Übungsrunde ist; sonst `null`. */
export function easierFor(task: GrammarTask): GrammarTask | null {
  const s = useGrammarSession.getState();
  if (!s.active || s.status !== 'running' || s.tasks[s.pos]?.key !== task.key || inVortest(s) || (s.test && s.pos < s.test.n) || s.book) return null;
  const doc = useLive.getState().collections.grammar?.get(task.topic);
  return easierTask(task, { seen: new Set(Array.isArray(doc?.seen) ? (doc.seen as unknown[]).map(String) : []), avoid: new Set(s.tasks.map((t) => t.key)), profile: s.profile });
}

/**
 * Leichtere Aufgabe übernehmen. Vor dem Prüfen ersetzt sie die laufende (nichts wird gebucht); nach dem Prüfen (`after`) kommt sie als nächste.
 */
export function takeEasier(task: GrammarTask, easier: GrammarTask, after: boolean): void {
  const s = useGrammarSession.getState();
  if (!s.active || s.status !== 'running' || s.tasks[s.pos]?.key !== task.key) return;
  const tasks = [...s.tasks];
  if (after) tasks.splice(s.pos + 1, 0, easier);
  else tasks[s.pos] = easier;
  // Einfügen verschiebt die Marke der Wiederholung am Ende.
  useGrammarSession.setState({ ...s, tasks, ...(after ? { repeatAt: s.repeatAt === null ? null : s.repeatAt + 1 } : { step: s.step + 1 }) });
}

/** Fehlergrenze (G4): kaputte Aufgabe ohne Bewertung überspringen. */
export function skipGrammar(): void {
  const s = useGrammarSession.getState();
  if (!s.active || s.status !== 'running') return;
  const pos = s.pos + 1;
  const done = pos >= s.tasks.length;
  const next: State = { ...s, pos, step: s.step + 1, status: done ? 'summary' : 'running' };
  if (done) finish(next, false);
  useGrammarSession.setState(next);
}

