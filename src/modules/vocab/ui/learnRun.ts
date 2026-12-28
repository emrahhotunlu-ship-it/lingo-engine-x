import { addDays, dayKey, dayStartOf, daysBetween, logError, logWarn } from '../shared';
import { teachOf } from '../content';
import { lexOf } from '../data/lex';
import { vocabModuleMarkSchema } from '../data/schemas';
import { addLater, dropLater, freezeDay, keepKnown, markLife, replayDraft, type UseDoc, readUseDoc, type VocabDeps, writeAnswer, writeIntro, writeOwnLate, writeProbe, writeShown, writeUp, writeUse, writeVlog } from '../data/store';
import type { UseLater } from '../data/schemas';
import type { LateItem } from '../aiPort';
import { type OwnLate, ownInput, type OwnMeta, ownResult, release } from './ownLate';
import type { OwnSentenceVars } from '../prompts/ownSentence';
import { applyLate, applyUse, EV_MIN_LV, sentenceWith, type UseInput, type UseResult } from '../domain/apply';
import { openWhys, answerOfUse, promptTarget, type UseModel, modelOfUse } from '../domain/use';
import { type FirstVerdict, milder, type UseVerdict } from '../prompts/common';
import { type ExtraFix, isEvade, type WordJudgement } from '../prompts/judge';
import type { Band } from '../domain/band';
import { Catalog, formMs, freshOk, isNewLex, type Item } from '../domain/catalog';
import { holdsGroup, openStock, OTHERS_PER_DAY, pickFresh, TEACHER_PER_DAY } from '../domain/fresh';
import { senseKeys } from '../domain/senseGroup';
import { fairCheck, type OwnCard } from '../domain/twin';
import { type AlltagRaw, FOCUS_WEIGHTS, weightsOf, type WtRaw } from '../domain/sources';
import { srcPart, tagOf, upOf } from '../domain/alltag';
import type { AlltagSource } from '../data/alltag';
import type { SourceData } from '../data/refill';
import { VMOD_PACE_PATH, VMOD_PLACE_PATH, VMOD_TEMPO_PATH } from '../registry';
import { readTempo, writeTempo } from '../data/tempo';
import { nextDayRecall, nextTempo, type Recall, startTempo, type Tempo, type TempoInfo, TEMPO_FREE_FROM, TEMPO_MAX, TEMPO_READ_DAYS } from '../domain/tempo';
export type { TempoInfo } from '../domain/tempo';
import type { VlogTuple } from '../domain/vlog';
import type { Check, CheckDict } from '../domain/check';
import { buildDayPlan, type DayPlan, everydayRuns, MIN_NEW, NEW_LOW, newCostMs, newTarget, swapEntry } from '../domain/day';
import { type Reason, reasonOf } from '../domain/reason';
import { answerOf, audioOf, type CardModel, cardOf, headOf, type Draft, evaluate, type Frozen, isDraft, senseDoc, senseTeachOf, isHear, planCtxOf, previewOf, resultOf, textOf } from '../domain/flow';
import { type Answer, type AnswerResult, FLAG, introduce, probeRight } from '../domain/planner';
import { type PickCand, type PickModel, pickOptions, teacherOrder } from '../domain/pick';
/** Auswahl nach so vielen anderen Karten (vor Schritt A, der nach ≥ 3 kommt). */
const PICK_AFTER = 2;
import { tuple } from '../domain/vlog';
import { doneToday, planCount } from '../domain/dayCount';
import { paceFromLog, planMed } from '../domain/pace';
import { windowActivity } from '../data/activity';
import { capToday, readPace, swapToday, writePace } from '../data/shrink';
import { exampleKey, sentencesOf, usableSentences } from '../domain/card';
import { deAll, mshPatch } from '../domain/senses';
import { famAsked, famOf } from '../domain/care';
import { type CardIssue, checkCard, waitsForSentence } from '../domain/cardCheck';
import { writeHealth } from '../data/health';
import { NEW5_SIZE, type RoundReport, type SessionKind, SessionRun, type Task } from '../domain/session';
import { groupOf } from '../domain/ladder';
import { CHECK_SIZE, type FormStats, type Grade, type Lex, OS_TEXT_MAX, type VocabCfg } from '../domain/types';
import { vocabCfg, wordsMinShown } from '../api';
import { type ReadDoc, readVlogRecent } from '../data/history';
import { retention, RET_WINDOW_DAYS, youngBoost } from '../domain/stats';

// Wörter-Modul V3 Schritt 2b-2: Steuerung EINER Lernrunde, ohne React (testbar). Sie hält Runde, Bestand im Speicher und die gezeigte Karte,
// rechnet jede Antwort rein (flow.ts) und bucht erst beim Weiter bzw. beim Verlassen, genau einmal (v3-bau.md §3). Bis die Buchung steht,
// liegt sie als Entwurf im Browser (`lx:vm-pending`) und wird beim nächsten Start nachgebucht, wenn das Lexem sie noch nicht kennt.
// Geschrieben wird nur bei `vcfg.mod = 1` UND `app/schema.vocabModule.state = 'done'` (data-guard V2); sonst zeigt die Runde einen ruhigen Hinweis.

type Doc = Record<string, unknown>;

/** Was die Antwort ist: normale Antwort, Einführung eines neuen Worts oder „Kenne ich schon“-Probe. */
export type AnswerKind = Draft['kind'];
/** „Das wusste ich eigentlich“ oder „Später prüfen lassen“ gewählt (bis zum Weiter rückgängig zu machen). */
export type Choice = 'knewIt' | 'later' | null;
/** Ergebnis von „Aufgabe melden“ (Hinweistext): zählt nicht · kommt gleich in neuem Satz · zählt trotzdem. */
export type UnfairResult = 'void' | 'again' | 'counts';

export type LearnView =
  | { k: 'loading' }
  | { k: 'closed'; why: 'off' | 'migrate' | 'error' }
  /**
   * `teach`: übernommenes Wort zum ersten Mal in der neuen App – erst einmal die Einführungskarte (nur Anzeige), dann diese Karte (K10).
   * Politur P2: `ask` = Vorkarte „Kennst du es schon?“ vor der Einführung eines neuen Einzelworts (Wort + Ton; „Ja, prüf mich“ → Probe,
   * „Nein, neu“ → Einführung). `again` = Einführung kurz noch einmal nach falscher Auswahl (nur Anzeige, keine Buchung). `look` (mit `again`,
   * learning-scientist 10.12.2026 B1): nach bestandener Probe eines Worts mit mehreren Bedeutungen einmal alle Bedeutungen zum Lesen.
   */
  | { k: 'card'; card: CardModel; task: Task; kind: AnswerKind; n: number; left: number; canProbe: boolean; tip: boolean; flip?: FlipBack | null; teach?: CardModel | null; ask?: boolean; again?: boolean; look?: boolean }
  | { k: 'band'; card: CardModel; task: Task; kind: AnswerKind; n: number; left: number; given: string; check: Check; band: Band; choice: Choice }
  /**
   * Großpaket WT: Wiedererkennen gleich nach der Einführung – die richtige Bedeutung aus vier wählen (keine Planwirkung, im Verlauf als
   * `choice`). `chosen` = getippte Möglichkeit (danach Lösung sichtbar, „Weiter“).
   */
  | { k: 'pick'; path: string; head: string; sentence: string | null; mark: string | null; pos: string | null; options: string[]; right: number; from: (string | null)[]; chosen: number | null; n: number; left: number; shownAt: number }
  /** Start der Pflicht-Runde (V3 Schritt 4, Bild B8/B11): einmal am Lerntag vor der ersten Karte. */
  | { k: 'start'; s: StartInfo }
  /** Anwenden oder eigener Satz (Großpaket A S5c, Bilder s2-07 … s2-12); `later` = Nachprüfung eines gemerkten Textes (nur Belege). */
  | { k: 'use'; m: UseModel; task: Task; n: number; left: number; text: string; spoken: boolean; spokenKeys: readonly string[] | null; st: UseState; later: UseLater | null }
  /** `fresh` neue Wörter, `review` geplante Wiederholungen, `extra` Übung ohne Planwirkung (je Wort einmal gezählt); `sum` = Abschluss-Übersicht. */
  | { k: 'done'; n: number; fresh: number; review: number; extra: number; sum: DoneSummary | null; /** Zeitdeckel: so viele geplante Wörter kommen morgen. */ capped?: number | null };

/**
 * Start-Bildschirm: Zahlen aus dem eingefrorenen Plan. `back` = letzter Lerntag liegt ≥ 2 Tage zurück („Willkommen zurück“);
 * `sp` = Rückstand je Lerntag (fehlt ohne Rückstand); `fewer` = weniger neue als üblich, weil viel fällig ist.
 */
export type StartInfo = { /** „Alltag zuerst“: 80 % der Zeit gehören den Alltagswörtern (domain/day.ts). */ everyday: boolean; min: number; due: number; ahead: number; fresh: number; fewer: boolean; back: boolean; today: string; sp: [string, number][] | null; /** Politur P2: Tempo neuer Wörter heute, mit Grund (fehlt ohne Stand von heute). */ tempo?: TempoInfo | null };


/**
 * Abschluss (Bild B8): Minuten (aktive Zeit), Pflicht oder Extra, neue Wörter (Stichwörter), aufgestiegene (ohne neue; `w` = Beispiel,
 * `produce` = jetzt in „Selbst schreiben“), gestolperte mit nächstem Termin (Lerntag), morgen (Vorschau aus dem Planer, ohne Speichern).
 */
export type DoneSummary = {
  min: number;
  duty: boolean;
  learned: string[];
  /** Bei „Kennst du es schon?“ sofort gewusst: zählt nicht als neu, eine Kontrolle kommt später. */
  known: string[];
  up: { n: number; w: string | null; lv: number; produce: boolean };
  /** `days`: Anzahl je Termin über ALLE Gestolperten (die Liste ist auf `SLIP_MAX` gekürzt; die Überschrift nennt die echte Zahl, UX-Nachprüfung K2). */
  slips: { n: number; list: { w: string; day: string }[]; days?: Record<string, number> };
  tomorrow: { min: number; due: number; fresh: number } | null;
  today: string;
  /**
   * Alltags-Check: so viele von `n` sofort gewusst; der Rest mit Bedeutung (`slow` = richtig, aber nicht flott) kommt in den nächsten Tagen dran, etwa
   * `perDay` am Tag.
   */
  check?: { n: number; known: number; perDay: number; list: { w: string; de: string; slow: boolean }[] };
};

/**
 * Wirkung je Wort in Worten (Bild s2-08 „Zählt als Wiederholung …“): `up` rückt weiter · `soon` kommt bald wieder · `none` ohne Planwirkung.
 * `ev` = eigene, geprüfte Sätze für Stufe 7 nach dieser Buchung (nur ab Stufe 5, sonst `null`); `evNew` = dieser zählt dazu;
 * `evS` = davon gesprochen; `core` = Kernwort (für Stufe 7 muss einer der Sätze gesprochen sein, ladder.ts).
 */
export type UseRow = WordJudgement & { path: string; head: string; fx: 'up' | 'soon' | 'none'; ev: number | null; evNew: boolean; evS: number; core: boolean };

/**
 * Zustand der Anwenden-Karte: schreiben (mit Fehlertext nach einem fehlgeschlagenen Prüfen, Knopf „Erneut versuchen“) → Claude prüft →
 * Urteil je Wort (Erklärungen falsch vor fast richtig, höchstens zwei offen; „Nochmal selbst schreiben“ und dann erst die bessere Fassung;
 * „War das auch richtig?“ einmal) · ohne Claude: Muster und Selbstvergleich (`later` = „Später prüfen lassen“ gewählt).
 * `id` (eigener Satz, Offensive O8): Kennung der Abgabe – damit geht „Weiter“ auch während der Prüfung und nach einem Fehler.
 */
export type UseState =
  | { s: 'write'; fail: string | null; id?: string }
  | { s: 'checking'; id?: string }
  | {
      s: 'judged';
      id?: string;
      rows: UseRow[];
      open: string[];
      extra: ExtraFix | null;
      fixed: string;
      fixedUnsure: boolean;
      better: string;
      reveal: boolean;
      redo: string | null;
      recheck: 'can' | 'busy' | 'done' | 'failed';
    }
  | { s: 'self'; later: boolean };

/** Fehler beim Prüfen, schon eingeordnet (die Oberfläche übersetzt `AiFailure`): abgebrochen · Claude fehlt (Muster) · später erneut (Text). */
/** Fehlschlag der Prüfung: abgebrochen, Claude nicht nutzbar (→ Selbstvergleich) oder „Erneut versuchen“ (mit Text-Schlüssel). */
export class UseFail extends Error {
  constructor(
    readonly kind: 'cancelled' | 'noai' | 'retry',
    readonly key: string | null = null,
  ) {
    super(`use-check: ${kind}`);
    this.name = 'UseFail';
  }
}
/** Urteil von Claude, je Zielwort in der Reihenfolge der Ziele (`key` w1 …). */
export type UseVerdicts = { words: WordJudgement[]; extra: ExtraFix | null; fixed: string; fixedUnsure: boolean; better: string };
export type UseQuery = { m: UseModel; text: string; spoken: boolean; first: FirstVerdict[] | null };
/** KI-Tor für Anwenden, von außen (wortschatz.tsx): `ready` = Claude nutzbar; `check` wirft `UseFail`. */
export type UseAi = {
  ready(): boolean;
  check(q: UseQuery, signal: AbortSignal): Promise<UseVerdicts>;
  /** Eigener Satz ohne Warten; fehlt = die Karte wartet wie beim Anwenden. */
  late?: OwnLate & { vars(q: Omit<UseQuery, 'first'>): OwnSentenceVars };
};
/** Fehlertexte, bei denen Claude hier gar nicht geht (dann Muster und Selbstvergleich). */
const NO_AI: ReadonlySet<string | undefined> = new Set(['aiUnavailable', 'aiSignin', 'aiRefused']);


const isUseFail = (e: unknown): e is UseFail => e instanceof UseFail;

/** Gemerkte Texte („Später prüfen lassen“), die eine Runde am Anfang zeigt, höchstens so viele. */
export const LATER_PER_ROUND = 2;

/** Kleiner Speicher für den Entwurf (im Browser `lx:vm-pending`; Tests geben eine Map hinein). */
export type DraftStore = { get(): string | null; set(v: string): void; remove(): void };

export type LearnEnv = {
  deps: VocabDeps;
  dict: CheckDict;
  /** Oberflächensprache zum Zeitpunkt des Prüfens. */
  lang: () => 'de' | 'en';
  drafts: DraftStore;
  /** `vmod/day` frisch lesen (`null` = fehlt oder ungültig). */
  readDay: () => Promise<Doc | null>;
  now: () => number;
  meaningOf?: (w: string) => string | null;
  /** Claude für Anwenden und eigenen Satz (fehlt = nie bereit: Muster und Selbstvergleich). */
  ai?: UseAi;
  /** `vmod/use` frisch lesen (Alltags-Lage, „Später prüfen lassen“); fehlt = leer. */
  readUse?: () => Promise<Doc | null>;
  /** Ein Dokument frisch lesen (Verlauf `vmod/ix`, `vlog/…` für „Junge Wörter früher“); fehlt = kein Nachsteuern. */
  read?: ReadDoc;
  /** Quellen neuer Wörter (S7; die App lädt sie per dynamischem Import). Fehlt = kein Nachfüllen. */
  loadSources?: () => Promise<SourceData>;
  /** Alltagswörter (Verzeichnis und Portionen). Fehlt = keine. */
  alltag?: AlltagSource;
  /** Aktueller Bestand: Karten, die ein zweiter Lauf erst nach dem Start angelegt hat (Heute friert den Plan zur selben Zeit ein). */
  live?: () => Iterable<readonly [string, Doc]>;
  /** Politur P2 (E3 „Hören“): kann das Gerät gerade vorlesen? Fehlt = nein (dann keine Hör-Karten). */
  audio?: () => boolean;
  /** Offensive O1: Leerlauf (ms) zwischen zwei Zeitpunkten (Hintergrund, lange nichts getippt). Fehlt = Aufzeichnung dieses Fensters. */
  idle?: (from: number, to: number) => number;
};

export type LearnStart = { kind: SessionKind; docs: Iterable<readonly [string, Doc]>; profile: Doc | null; schema: Doc | null; paths?: string[] };

/** Eingabe beim Prüfen (von der Oberfläche gemessen): Dauer und Zeit bis zum ersten Zeichen ohne Nachschlage-Pausen. */
export type Measured = { ms: number; fk: number };
/** Bedeutungs-Auswahl: richtig bis zu dieser Dauer „Gut“, danach „Schwer“. */
export const SENSE_GOOD_MS = 15_000;

/**
 * Anki-Modus, Rückseite (S6b-3): je Note der nächste Termin, wie er gebucht würde (`soon` = heute noch einmal, `day` = Lerntag, `none` = ohne
 * Planwirkung, z. B. Übung oder heute schon gebucht), dazu Warum und Wortpartner aus dem Band der Note „Gut“ (Kap. 2 Nr. 4: auch bei richtig).
 */
export type FlipWhen = { k: 'soon' } | { k: 'day'; day: string } | { k: 'none' };
export type FlipBack = { opts: { g: Grade; when: FlipWhen }[]; why: Band['why'] | null; partners: Band['partners'] };

/** Erst wenn die geplante Restzeit die Wörter-Zeit um mehr als so viel überschreitet, rücken neue Wörter hinter die Wiederholungen. */
export const HOLD_SLACK_MS = 60_000;
/** Das echte Tempo der Runde zählt ab so vielen beantworteten Karten, höchstens mit diesem Faktor. */
const PACE_MIN_CARDS = 3;
const PACE_FACTOR_MAX = 3;
/** Gestolperte Wörter im Abschluss höchstens so viele mit Namen (gruppiert nach Tag, der Rest als „+n“). */
const SLIP_MAX = 12;
/** Schutz gegen eine endlose Folge von Aufgaben ohne Karte (spätere Formen werden übersprungen). */
const SKIP_MAX = 500;
/** Aktive Zeit je Karte höchstens so lange (Pause, Telefonat): für die Minuten im Abschluss. */
const CARD_MS_MAX = 120_000;
/** „Willkommen zurück“ ab so vielen Tagen seit dem letzten Lerntag. */
const BACK_DAYS = 2;
/** Im Abschluss höchstens so viele Stichwörter je Zeile. */
const LIST_MAX = 10;
/** „Kennst du es schon?“ auf Englisch (Alltagswörter): höchstens so oft am Tag. */
export const KNOW_ASKS = 8;

type Pending = {
  task: Task;
  card: CardModel;
  kind: AnswerKind;
  before: Lex;
  given: string;
  check: Check;
  f: Frozen;
  choice: Choice;
  a: Answer;
  result: AnswerResult;
  committed: boolean;
  /** Schon gekonnt: das Wort, das im Tagesplan an seine Stelle gerückt ist (`undefined` = noch nicht getauscht). */
  swap?: string | null;
};

const teacherCand = (path: string, doc: Doc): PickCand & { at: string } => ({ path, head: headOf(path, doc), de: typeof doc.de === 'string' ? doc.de : '', pos: null, at: typeof doc.added === 'string' ? doc.added : '' });

/** Sinngruppe einer Karte (domain/senseGroup.ts) – nur, wo sie zählt: neue Wörter und kürzlich eingeführte, die ihre Gruppe noch halten. */
const groupPart = (path: string, doc: Doc, lex: Lex, day: string): Pick<Item, 'sg'> => (isNewLex(lex) || holdsGroup(lex, day) ? { sg: senseKeys(headOf(path, doc), deAll(doc)) } : {});

/** So viele wartende neue Wörter könnten heute wirklich drankommen (mit Satz, je Sinngruppe eins; „Alltag zuerst“: ohne Business und Listen). */
const openCount = (items: readonly Item[], day: string, reserved: readonly string[], everyday: boolean): number => {
  const { stock } = openStock(items.filter((it) => !it.wait), day, reserved);
  return everyday ? stock.alltag + stock.own : Object.values(stock).reduce((a, b) => a + b, 0);
};

/** Neue Wörter im heute eingefrorenen Plan (`vmod/day`), für Extra-Runden vor oder neben der Pflicht. */
const pendingOf = (cur: Doc | null, day: string): string[] =>
  cur?.d === day && Array.isArray(cur.plan) ? (cur.plan as unknown[]).flatMap((e) => (Array.isArray(e) && e[1] === 'n' && typeof e[0] === 'string' ? [e[0]] : [])) : [];

/** Einwilligung zum Schreiben: Schalter an UND Umrechnung fertig. */
export function writeGate(profile: Doc | null, schema: Doc | null): 'ok' | 'off' | 'migrate' {
  if (vocabCfg(profile).mod !== 1) return 'off';
  const raw = schema?.vocabModule;
  const mark = raw && typeof raw === 'object' ? vocabModuleMarkSchema.safeParse(raw) : null;
  return mark?.success && mark.data.state === 'done' ? 'ok' : 'migrate';
}

/** Entwürfe aus dem Speicher (eine Liste; ein einzelner Entwurf aus älterem Stand wird zur Liste). Kaputtes wird verworfen und gemeldet. */
export function readDrafts(s: DraftStore): Draft[] {
  const raw = s.get();
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    const list = Array.isArray(v) ? v : [v];
    const ok = list.filter(isDraft);
    if (ok.length !== list.length) logWarn('vocab:draft', 'Entwurf verworfen (ungültig)', String(list.length - ok.length));
    return ok;
  } catch (err) {
    logError('vocab:draft', err, 'lx:vm-pending');
    return [];
  }
}

function writeDrafts(s: DraftStore, list: readonly Draft[]): void {
  if (list.length) s.set(JSON.stringify(list));
  else s.remove();
}

/** K10 (03.11.2026) Einführungskarte für übernommene Wörter – aus seit Emrahs Rückmeldung vom 05.11.2026. */
const TEACH_MIGRATED = false as boolean;

export class LearnRun {
  private view: LearnView = { k: 'loading' };
  private readonly subs = new Set<() => void>();
  private cat: Catalog | null = null;
  private run: SessionRun | null = null;
  private docs = new Map<string, Doc>();
  private cfg: VocabCfg | null = null;
  private med: FormStats = {};
  private sbGate: unknown = null;
  private readonly lastSent = new Map<string, string>();
  /** Übernommene Wörter, deren Einführungskarte diese Runde schon kam (K10). */
  private readonly taught = new Set<string>();
  /** Pfad, dessen Einführungskarte gerade gelesen wurde: die nächste Antwort darauf zählt wie mit Hilfe (siehe `check`). */
  private justTaught: string | null = null;
  private pending: Pending | null = null;
  /** Großpaket WT: wartende Auswahlen (Wiedererkennen) neuer Wörter, je mit Kartenzahl, ab der sie kommen. */
  private pickQ: (PickModel & { path: string; head: string; sentence: string | null; mark: string | null; pos: string | null; at: number })[] = [];
  /** Anki-Modus: eingefrorene Zeit beim Aufdecken (Antwortzeit = Zeit bis zum Aufdecken). */
  private flipF: Frozen | null = null;
  private chain: Promise<void> = Promise.resolve();
  private n = 0;
  private tally = { fresh: new Set<string>(), review: new Set<string>(), extra: new Set<string>() };
  private started = false;
  /** Beginn der Runde (ms). */
  startedAt = 0;
  private kind: SessionKind = 'pflicht';
  /** Stufe je Wort beim ersten Kontakt in dieser Runde (für „Aufgestiegen“). */
  private readonly lv0 = new Map<string, number>();
  /** Falsch beantwortet in dieser Runde (für „Gestolpert“). */
  private readonly slips = new Set<string>();
  private activeMs = 0;
  /** Die Zeit wurde knapp: neue Wörter stehen hinter den Wiederholungen (einmal je Runde, `SessionRun.holdFresh`). */
  private heldFresh = false;
  /** Geplante Zeit der schon beantworteten Karten dieser Runde und ihre Zahl: daraus das echte Tempo der Runde (`paceFactor`). */
  private plannedDoneMs = 0;
  private cardsDone = 0;
  /** Zeitdeckel erreicht: so viele geplante Wörter kommen morgen (`null` = nicht gedeckelt). */
  private capped: number | null = null;
  /** Geschätzte Wörter-Zeit, die heute schon vor dieser Runde lief (erledigte Planeinträge × Planungszeit) – der Deckel gilt für den ganzen Tag. */
  private priorMs = 0;
  private shownAt: number | null = null;
  /** Polierrunde 2 Q1: Gründe der Kartenprüfung je gezeigter Karte dieser Runde (leer = sauber); geht beim Ende/Verlassen nach `vmod/health`. */
  private readonly health = new Map<string, CardIssue[]>();
  private right = 0;
  private day: string | null = null;
  private reported = false;
  private endFn: ((r: RoundReport) => void) | null = null;
  /** `vmod/use` beim Start (Alltag dieser Woche, gemerkte Texte). */
  private useDoc: UseDoc = { life: null, later: [] };
  /** Gemerkte Texte, die diese Runde zuerst prüft (nur mit Claude). */
  private laterQ: UseLater[] = [];
  /** Wörter mit heute gezähltem Beleg (je Wort höchstens einer am Tag, apply.ts). */
  private readonly evToday = new Set<string>();
  /** Laufende Prüfung (Abbruch beim Verlassen) und Schreibzeit des Textes. */
  private useCtl: AbortController | null = null;
  private useMs = 0;
  /** Offensive O8: abgegebene eigene Sätze dieser Runde, noch nicht gebucht. `free` = die Runde ist verlassen, gebucht wird im Hintergrund. */
  private readonly own = new Map<string, { v: Extract<LearnView, { k: 'use' }>; m: OwnMeta; free: boolean; off: () => void }>();
  /** Wörter mit abgegebenem Satz von heute: zählen im Zähler als erledigt und kommen in dieser Runde nicht noch einmal. */
  private readonly ownDay = new Set<string>();
  /** Angezeigte Anwenden-Karte schon gebucht (Weiter und Verlassen zugleich). */
  private useBooked = false;
  /** Politur P2: „Kann gerade nicht hören“ getippt – bis zum Ende der Runde nur noch Textformen. */
  private noHear = false;
  /** Alltagswörter, die zuerst kommen (`app/profile.alltag.up`). */
  private up: number[] = [];
  /** So oft kam heute schon „Kennst du es schon?“ auf Englisch. */
  private asks = 0;
  /** Heute schon gefragt und nicht (flott) gewusst: die Lösung war zu sehen. */
  private readonly seenProbe = new Set<string>();
  /** In dieser Runde sofort gewusst (zählt nicht als neues Wort). */
  private readonly known = new Set<string>();
  /** Alltags-Check: nicht (oder nicht flott) gewusst, in dieser Reihenfolge; `missedSaved` = so viele davon stehen schon im Merker. */
  private readonly missed: { path: string; slow: boolean }[] = [];
  private missedSaved = 0;

  constructor(private readonly env: LearnEnv) {}

  subscribe = (fn: () => void): (() => void) => {
    this.subs.add(fn);
    return () => {
      this.subs.delete(fn);
    };
  };
  get = (): LearnView => this.view;

  private set(v: LearnView): void {
    this.view = v;
    for (const f of this.subs) f();
  }

  /** Der heutige, eingefrorene Wörter-Plan (nur Pflicht): die Zählquelle, die auch Heute nutzt (K11). */
  private dayPlan: DayPlan | null = null;
  /** Politur P2: Tempo neuer Wörter von heute (für die Zeile am Rundenstart); `null` = kein Stand von heute. */
  private tempo: TempoInfo | null = null;
  /** Neue Wörter, die der Tagesplan noch vorsieht (Runden neben der Pflicht). */
  private planned: string[] = [];
  /** Verlauf der letzten Lerntage, einmal je Runde gelesen (Tempo und „Junge Wörter früher“). */
  private hist: Promise<VlogTuple[]> | null = null;

  /**
   * Zähler der Übungsleiste (K11/K12/K13, Emrah 04.11.2026): `n` = erledigte Wörter + 1 (die gezeigte Karte), `total` = Wörter der Runde.
   * Pflicht: dieselbe Quelle wie Heute – der eingefrorene `vmod/day`, einzelne Wörter (`planCount`); vor der Runde Erledigtes zählt mit.
   * Sonst: einzelne Wörter der Runde (`wordCount`). Fehler, Lernschritte und Wiederkehr erhöhen die Gesamtzahl nie.
   */
  progress(): { n: number; total: number } | null {
    const cat = this.cat;
    if (this.dayPlan && cat) {
      const d = this.dayPlan.d;
      const c = planCount(
        this.dayPlan.plan,
        (p) => {
          const lex = cat.get(p)?.lex ?? null;
          return lex && this.ownDay.has(p) ? { ...lex, day: d, dayU: d } : lex;
        },
        d,
      );
      if (c.total > 0) return { n: c.done + 1, total: c.total };
    }
    const w = this.run?.wordCount();
    return w && w.total > 0 ? { n: w.done + 1, total: w.total } : null;
  }

  /** Gerade mit der Einführungskarte aufgefrischt (übernommenes Wort, K10)? Statuszeile: nie „Wiederholung“ (K4-Nachprüfung 05.11.2026). */
  refreshedNow(path: string): boolean {
    return this.taught.has(path);
  }

  /** Heute eingeführt? (Statuszeile: dann nie „Wiederholung“, sondern Abruf, K4.) */
  introducedToday(path: string): boolean {
    const lex = this.cat?.get(path)?.lex;
    return !!lex && lex.intro === dayKey(this.env.now());
  }

  /**
   * Weitere Beispielsätze des Worts für die Wortkarte nach der Antwort (K5): nur echte, nutzbare Sätze aus dem Wort-Dokument (wie die Karten
   * sie wählen), ohne den gerade gezeigten; höchstens `max`. Nichts erfunden – ohne weitere Sätze leer.
   */
  moreExamples(card: CardModel, max = 2): { en: string; de: string | null; mark: readonly [number, number] | null }[] {
    const doc = this.docs.get(card.path);
    const lex = this.cat?.get(card.path)?.lex;
    // Nicht an `card.moreSentences` (zählt nur Abfragesätze) binden: zum Lesen zählen auch Claude-Sätze der Satzbank (Großpaket W).
    if (!doc || !lex) return [];
    const shown = card.sentence?.sent.key ?? null;
    // Emrah 10.12.2026 („stroke“: im streicheln-Satz gefragt, danach Schlaganfall-Sätze): nur sichere Sätze der GEFRAGTEN Bedeutung.
    const { doc: src, only } = senseDoc(doc, card);
    // Nur zum Lesen: auch Claude-Sätze in der Satzbank-Quarantäne (Emrahs Wahl „A“, 05.11.2026); abgefragt werden sie erst nach der Freigabe.
    const { ok } = usableSentences(sentencesOf(src, this.env.now(), this.sbGate, { read: true }), card.head, lex.k === 'pv');
    return ok
      .filter((s) => s.sent.key !== shown && (!only || s.sent.key === 'a' || only.has(exampleKey(s.sent.en))))
      .slice(0, max)
      .map((s) => {
        // Das Wort im Satz markieren (wie auf der Einführungskarte): Lage aus den Lücken-Teilen.
        let en = '';
        let a = -1;
        let b = -1;
        for (const seg of s.gap.segs) {
          if (seg.t === 'gap' && a < 0) a = en.length;
          en += seg.s;
          if (seg.t === 'gap') b = en.length;
        }
        return { en, de: s.sent.de, mark: a >= 0 ? ([a, b] as const) : null };
      });
  }

  /**
   * „Mehr zum Wort“ auf der Lernkarte eines neuen Worts (Emrah 28.12.2026): weitere Beispiele mit Übersetzung und, was genauso richtig ist
   * (`gr.var`). Bei mehreren Bedeutungen ohne `alike`: die Varianten gehören nur zur Hauptbedeutung.
   */
  introMore(card: CardModel): { examples: ReturnType<LearnRun['moreExamples']>; alike: string[] } {
    const lex = this.cat?.get(card.path)?.lex;
    return { examples: this.moreExamples(card), alike: card.meanings && card.meanings.length >= 2 ? [] : [...(lex?.gr?.var ?? [])].slice(0, 3) };
  }

  /** Runde starten (einmal): Sperre prüfen, offene Entwürfe nachbuchen, Tagesplan einfrieren (Pflicht), erste Karte. */
  async start(s: LearnStart): Promise<void> {
    if (this.started) return;
    this.started = true;
    this.startedAt = this.env.now();
    if (!this.env.idle) windowActivity();
    const gate = writeGate(s.profile, s.schema);
    if (gate !== 'ok') {
      this.set({ k: 'closed', why: gate });
      return;
    }
    try {
      const { cat, cfg, plan, nowMs, pending } = await this.setup(s);
      this.planned = pending;
      // Wiedereinstieg (Emrah 04.11.2026): Der Zähler zählt mit, was vom heutigen Plan schon erledigt ist („6 von 20“ statt wieder „1 von 14“).
      this.dayPlan = s.kind === 'pflicht' && plan && plan.d === dayKey(nowMs) ? plan : null;
      if (this.dayPlan) {
        const d = this.dayPlan.d;
        for (const [path, track, form] of this.dayPlan.plan) {
          const l = cat.get(path)?.lex;
          if (!l || !(track === 'n' ? l.intro === d : doneToday(l, d))) continue;
          this.priorMs += track === 'n' ? newCostMs(this.med) : formMs(form, this.med);
        }
      }
      const paths = s.kind === 'check' ? await this.checkCards(new Map(s.docs), cat, pending, nowMs) : s.paths;
      this.run = new SessionRun(s.kind, cat, plan, nowMs, { cfg, pending, ...(paths ? { paths } : {}) });
      this.kind = s.kind;
      // Sätze von heute, deren Prüfung noch läuft: nicht noch einmal nach demselben Wort fragen.
      for (const p of this.env.ai?.late?.openPaths(dayKey(nowMs)) ?? []) {
        this.ownDay.add(p);
        this.run.block(p);
      }
      // Zeitdeckel schon erreicht (heute vorher gelernt, z. B. auf einem anderen Gerät): gleich kürzen und abschließen.
      if (this.dayPlan && this.priorMs >= cfg.min * 60_000 && this.run.remaining() > 0) {
        await this.capNow();
        return;
      }
      const info = plan ? this.startInfo(cat, plan, cfg, nowMs) : null;
      if (info) this.set({ k: 'start', s: info });
      else this.advance();
    } catch (err) {
      logError('vocab:learn-start', err);
      this.set({ k: 'closed', why: 'error' });
    }
  }

  /**
   * Tagesplan der Wörter vorab einfrieren (Heute öffnet, Befund ux 4b Nr. 1): dieselben Schritte wie der Start einer Pflichtrunde (Bestand,
   * Entwürfe nachbuchen, `freezeDay`), aber ohne Karte. Liefert die Minuten des Plans, damit Heute und die Runde dieselbe Zahl nennen;
   * `null`, wenn nicht geschrieben werden darf oder etwas fehlschlägt (dann bleibt die gewählte Wörter-Zeit stehen).
   */
  async prepare(s: Omit<LearnStart, 'kind' | 'paths'>): Promise<number | null> {
    if (this.started || writeGate(s.profile, s.schema) !== 'ok') return null;
    this.started = true;
    try {
      const { plan } = await this.setup({ ...s, kind: 'pflicht' });
      return plan && plan.plan.length ? Math.max(1, Math.round(plan.min)) : null;
    } catch (err) {
      logError('vocab:prepare-day', err);
      return null;
    }
  }

  /** Gemeinsamer Anfang von Start und Vorab-Einfrieren: Bestand im Speicher, Entwürfe nachbuchen, bei Pflicht den Tagesplan einfrieren. */
  private async setup(s: LearnStart): Promise<{ cat: Catalog; cfg: VocabCfg; plan: DayPlan | null; nowMs: number; pending: string[] }> {
    const cfg = vocabCfg(s.profile);
    this.cfg = cfg;
    // Emrah 07.11.2026 (Tageszeit „A“): geplant wird mit der echten Zeit je Karte (`vmod/pace`), ohne Messwerte mit realistischen Startwerten.
    try {
      this.med = planMed(this.env.read ? readPace(await this.env.read(VMOD_PACE_PATH)) : null);
    } catch (err) {
      logError('vocab:pace-read', err);
      this.med = planMed(null);
    }
    this.sbGate = s.profile?.sbGate ?? null;
    const items: Item[] = [];
    const startMs = this.env.now();
    this.up = upOf(s.profile);
    const add = (path: string, doc: Doc): void => {
      const it = this.itemOf(path, doc, items.length, startMs);
      if (it) items.push(it);
    };
    for (const [path, doc] of s.docs) add(path, doc);
    // Großpaket A S7: Vor dem ersten Pflicht-Plan des Lerntags fehlende neue Wörter aus den Quellen anlegen (Wortpartner, Beruf, Häufigkeitsliste).
    const dayNow = this.env.now();
    const cur = await this.env.readDay();
    // Was der eingefrorene Plan von heute an neuen Wörtern noch vorsieht: „Noch 5“ kommt zusätzlich dazu und braucht eigene Kandidaten.
    const pending = s.kind === 'pflicht' ? [] : pendingOf(cur, dayKey(dayNow));
    const reserved = s.kind === 'new5' ? pending : [];
    // „Noch 5 neue Wörter“ (Emrah 08.11.2026): fehlen Kandidaten, legt das Nachfüllen bis zu 5 an (sonst bliebe die Runde nach ein paar Tagen leer).
    const refillNow = (s.kind === 'pflicht' && !(cur && cur.d === dayKey(dayNow))) || (s.kind === 'new5' && (this.up.length > 0 || openCount(items, dayKey(dayNow), reserved, !cfg.focus) < NEW5_SIZE));
    // Politur P2: das Tempo kann über der Einstellung liegen (gut behalten) – der Vorrat neuer Wörter reicht dann bis zur Obergrenze.
    const stock = cfg.newPerDay >= TEMPO_FREE_FROM && !cfg.short ? Math.max(cfg.newPerDay, TEMPO_MAX) : cfg.newPerDay;
    // Heute schon gefragt: jedes heute eingeführte Alltagswort kam zuerst als Frage (im freiwilligen Check Gewusstes zählt nicht mit).
    for (const it of items) if (it.src === 'alltag' && it.lex.intro === dayKey(dayNow) && !tagOf(this.docs.get(it.path))?.c) this.asks++;
    if (refillNow && this.env.loadSources) {
      const everyday = s.kind === 'new5' ? NEW5_SIZE : Math.min(stock, await this.tempoNow(cfg));
      for (const [path, doc] of await this.refill(new Map(s.docs), items, { ...cfg, newPerDay: s.kind === 'new5' ? NEW5_SIZE : stock }, everyday, dayNow, reserved)) {
        // Schon vorhandene Karte, deren Wort in der Alltagsliste steht (data/alltag.ts): sie zählt ab jetzt als Alltagswort.
        const at = items.findIndex((it) => it.path === path);
        if (at >= 0) items.splice(at, 1);
        add(path, doc);
      }
    }
    // Offensive O8: Wörter aus dem Unterricht kommen bei der Einführung zuerst.
    const today = dayKey(dayNow);
    const taught = (keep: (it: Item) => boolean) => items.filter((it) => this.docs.get(it.path)?.src === 'teacher' && keep(it)).map((it) => teacherCand(it.path, this.docs.get(it.path)!));
    const rank = new Map(teacherOrder(taught(freshOk), TEACHER_PER_DAY - 1, taught((it) => it.lex.intro === today)).map((p, k) => [p, k]));
    const cat = new Catalog(items.map((it) => (rank.has(it.path) ? { ...it, teacher: rank.get(it.path)! } : it)));
    this.cat = cat;
    // Offensive O1: ein neuer Pflicht-Plan rechnet die Zeit je Karte frisch aus dem Verlauf (heilt überhöhte Werte von selbst).
    if (s.kind === 'pflicht' && !(cur && cur.d === dayKey(dayNow))) await this.paceFor(dayNow);
    // „Junge Wörter früher“ (Großpaket A S6): steht fest im heutigen Plan; nur ein neuer Pflicht-Plan rechnet es aus dem Verlauf.
    const planned = !!cur && cur.d === dayKey(dayNow);
    if (planned) cfg.retY = typeof cur.ry === 'number' ? cur.ry : null;
    else if (s.kind === 'pflicht') cfg.retY = this.behind(cat, cfg, dayNow) ? null : await this.youngTarget(cfg, dayNow);
    // Politur P2 (E3): Tempo neuer Wörter nach Behalten. Es steht je Lerntag fest; nur ein neuer Pflicht-Plan rechnet es fort.
    cfg.newPerDay = await this.tempoFor(cat, cfg, dayNow, s.kind === 'pflicht' && !planned);
    // Vor dem Nachbuchen merken: eine offene Vorfrage steht noch im Entwurf, nicht im Verlauf.
    for (const d of readDrafts(this.env.drafts)) if (d.kind === 'probe' && dayKey(d.a.t) === today) this.seenProbe.add(d.path);
    await this.replay();
    await this.loadSeen(dayNow);
    await this.loadUse();
    const nowMs = this.env.now();
    this.day = dayKey(nowMs);
    // freezeDay nimmt den heutigen Plan unverändert, wenn er schon steht (auch von einem anderen Gerät).
    const plan = s.kind === 'pflicht' ? await freezeDay(this.env.deps, cat, nowMs, cfg, this.med, cur) : null;
    if (plan) cfg.retY = plan.ry ?? null;
    return { cat, cfg, plan, nowMs, pending };
  }

  /** Karte in den Bestand der Runde aufnehmen und ihr Lexem für den Katalog; `null` = keine Karte dieser Runde (ohne Lexem, pausiert). */
  private itemOf(path: string, doc: Doc, order: number, nowMs: number): Item | null {
    const lex = lexOf(doc);
    if (!lex || doc.hidden === true) return null;
    this.docs.set(path, doc);
    // Lehrer-Falle des Stichworts (falscher Freund / Paar): steuert Kontrastkarte und Paar-Regel (catalog.ts `trap`).
    const tc = teachOf(headOf(path, doc));
    return {
      path,
      lex,
      order: typeof doc.order === 'number' ? doc.order : order,
      ...srcPart(doc, this.up),
      ...(doc.src === 'teacher' ? { lesson: true } : {}),
      trap: tc.ff ? ('ff' as const) : tc.pair ? ('pair' as const) : null,
      // Eigener Satz (Stufe 5/6) nur, wenn Claude ihn prüfen kann; Hör-Formen nur, wenn das Gerät gerade vorlesen kann (Politur P2, E3); sonst
      // die Grundformen (forms.ts `available`). Wortfamilie (Emrah 25.11.2026): nur mit geprüfter Familie an der Karte (`famx`).
      av: { de: true, ai: this.aiReady(), anki: !!this.cfg?.anki, audio: this.audioOk(), family: famOf(doc, headOf(path, doc)).some(famAsked) },
      ...groupPart(path, doc, lex, dayKey(nowMs)),
      // Polierrunde 2 Punkt 9: neue Karte ohne nutzbaren Satz wartet höchstens 2 Tage auf die Pflege (domain/cardCheck.ts `waitsForSentence`).
      ...(isNewLex(lex) && waitsForSentence(doc, headOf(path, doc), { pv: lex.k === 'pv', nowMs, sbGate: this.sbGate }) ? { wait: true } : {}),
    };
  }

  /** Alltags-Check: die nächsten Wörter der Liste in den Bestand DIESER Runde holen (gespeichert wird nur, was gewusst war). */
  private async checkCards(docs: ReadonlyMap<string, Doc>, cat: Catalog, pending: readonly string[], nowMs: number): Promise<string[]> {
    if (!this.env.alltag) return [];
    const { checkWords } = await import('../data/refill');
    const list = await checkWords(this.env.alltag, { docs, up: this.up, skip: new Set([...pending, ...this.seenProbe]), nowMs });
    for (const [path, doc] of list) {
      const it = this.itemOf(path, doc, this.docs.size, nowMs);
      if (it) cat.add(it);
    }
    return list.map(([path]) => path);
  }

  /** Nachfüllen (S7): Quellen per dynamischem Import, Einstufung aus `vmod/place`; jeder Fehler lässt den Tag mit dem Bestand laufen. */
  private async refill(docs: Map<string, Doc>, items: Item[], cfg: VocabCfg, everyday: number, nowMs: number, reserved: readonly string[]): Promise<[string, Doc][]> {
    const load = this.env.loadSources;
    if (!load) return [];
    try {
      const { refillFresh, readPlace, readWtq, wtqPaths } = await import('../data/refill');
      const base = { items, nowMs, reserved, up: this.up };
      const writer = this.env.deps.writer;
      const { list, tagged } = await this.alltag(docs);
      // „Alltag zuerst“ (Emrah 28.12.2026): nur Alltagswörter auffüllen – die Tagesmenge (`everyday`), dazu Ersatz für jede noch mögliche Vorfrage.
      // Erst wenn es keine mehr gibt, geht es unten mit der alten Mischung weiter.
      if (!cfg.focus && (list.length || items.some((it) => it.src === 'alltag' && isNewLex(it.lex)))) {
        const only = () => Promise.resolve({ job: [], col: [], band: [], alltag: list });
        const made = await refillFresh(writer, { ...base, docs, quota: everyday + Math.max(0, KNOW_ASKS - this.asks), place: null, w: FOCUS_WEIGHTS, load: only });
        if (made.length || tagged.length || items.some((it) => it.src === 'alltag' && freshOk(it))) return [...tagged, ...made];
      }
      // Einstufung: fehlt = Grenze 4.500; vorhanden, aber nicht lesbar = Häufigkeitsliste heute auslassen; ein Lesefehler wirft und lässt das
      // Nachfüllen heute ganz aus (unten protokolliert, data-guard S7b).
      const raw = this.env.read ? await this.env.read(VMOD_PLACE_PATH) : null;
      const place = raw === null ? null : (readPlace(raw) ?? 'skip');
      // Großpaket WT (Emrah 10.11.2026: „jeden Tag aus dem Atlas Wörter aufbereiten“): täglich gelieferte, Lehrer-geprüfte Wörter je Monat.
      const read = this.env.read;
      const wtDb: WtRaw[] = [];
      if (read)
        for (const p of wtqPaths(nowMs)) {
          try {
            wtDb.push(...readWtq(await read(p)));
          } catch (err) {
            logWarn('vocab:wtq-read', err);
          }
        }
      const withDb = async () => ({ ...(await load()), wtDb, alltag: list });
      return [...tagged, ...(await refillFresh(writer, { ...base, docs, quota: cfg.newPerDay, place, w: weightsOf(cfg.w), load: withDb }))];
    } catch (err) {
      logError('vocab:refill', err);
      return [];
    }
  }

  /** Die gerade gebrauchten Alltagswörter; vorhandene Karten mit einem davon bekommen ihr Kennzeichen (auch in `docs`). Ein Fehler lässt sie heute weg. */
  private async alltag(docs: Map<string, Doc>): Promise<{ list: AlltagRaw[]; tagged: [string, Doc][] }> {
    if (!this.env.alltag) return { list: [], tagged: [] };
    try {
      const { loadAlltag, tagExisting } = await import('../data/refill');
      const list = await loadAlltag(this.env.alltag, docs, this.up);
      const tagged = [...(await tagExisting(this.env.deps.writer, list, docs))];
      for (const [p, d] of tagged) docs.set(p, d);
      return { list, tagged };
    } catch (err) {
      logWarn('vocab:alltag-load', err);
      return { list: [], tagged: [] };
    }
  }

  /** So viele neue Wörter am Tag sind das Ziel: „Alltag zuerst“ darf mehr (80 % der Zeit gehören den Alltagswörtern, domain/day.ts). */
  private target(cfg: VocabCfg): number {
    return newTarget(cfg.min, !!this.env.alltag && !cfg.focus && !cfg.short && !((cfg.cnt ?? 0) > 0));
  }

  /** Tempo neuer Wörter vor dem Plan von heute: der gespeicherte Stand, sonst das Start-Tempo (für die Zahl der Karten, die heute entstehen dürfen). */
  private async tempoNow(cfg: VocabCfg): Promise<number> {
    const setting = startTempo(cfg.newPerDay, this.target(cfg));
    if (cfg.short || !this.env.read) return setting;
    try {
      return readTempo(await this.env.read(VMOD_TEMPO_PATH))?.n ?? setting;
    } catch (err) {
      logError('vocab:tempo-read', err);
      return setting;
    }
  }

  /**
   * Alltagswörter, deren Lösung er heute schon gesehen hat (Vorfrage nicht oder nicht flott gewusst, dann die Runde verlassen, bevor die Einführung
   * bestätigt war): keine zweite Vorfrage, sonst gälte die eben gelesene Lösung als gekonnt (Code-Prüfung 28.12.2026, Nr. 1).
   */
  private async loadSeen(nowMs: number): Promise<void> {
    const today = dayKey(nowMs);
    try {
      for (const e of await this.history(nowMs)) if (e[3] === 'probe' && dayKey(e[0]) === today) this.seenProbe.add(e[1]);
    } catch (err) {
      logError('vocab:probe-seen', err);
    }
    for (const p of this.seenProbe) if (this.cat?.get(p)?.lex.intro === null) this.asks++;
  }

  /** Verlauf der letzten Lerntage (für „Junge Wörter früher“ und das Tempo), einmal je Runde gelesen. Ohne Lesezugang leer. */
  private history(nowMs: number): Promise<VlogTuple[]> {
    const read = this.env.read;
    if (!read) return Promise.resolve([]);
    this.hist ??= readVlogRecent(read, nowMs, Math.max(RET_WINDOW_DAYS, TEMPO_READ_DAYS));
    return this.hist;
  }

  /** Planungszeiten aus dem Verlauf rechnen, benutzen und als Zwischenstand speichern; ohne Verlauf bleibt es beim gespeicherten Stand. */
  private async paceFor(nowMs: number): Promise<void> {
    if (!this.env.read) return;
    try {
      const next = paceFromLog(await this.history(nowMs));
      if (!next) return;
      this.med = planMed(next.med);
      await writePace(this.env.deps.writer, nowMs, next);
    } catch (err) {
      logError('vocab:pace', err);
    }
  }

  /**
   * Bleiben heute gefährdete Wiederholungen liegen? (Probe-Plan, nichts wird gespeichert.) Offensive O1: dann keine kürzeren Abstände für junge
   * Wörter – die Rate ist niedrig, weil Wörter zu spät drankommen, und noch mehr Termine vergrößern den Rückstand.
   */
  private behind(cat: Catalog, cfg: VocabCfg, nowMs: number): boolean {
    try {
      return (buildDayPlan(cat, nowMs, cfg, this.med).plan.sp ?? []).length > 0;
    } catch (err) {
      logError('vocab:tempo-plan', err);
      return false;
    }
  }

  /** Ziel für junge Wörter aus der echten Rate der letzten 30 Tage (`null` = nicht nachsteuern; ein Lesefehler steuert nie nach). */
  private async youngTarget(cfg: VocabCfg, nowMs: number): Promise<number | null> {
    if (!this.env.read) return null;
    try {
      return youngBoost(cfg.ret, retention(await this.history(nowMs), nowMs));
    } catch (err) {
      logError('vocab:young-target', err);
      return null;
    }
  }

  /**
   * Politur P2 (E3): Tempo neuer Wörter für diese Runde (= Obergrenze im Tagesplan, domain/day.ts). `fresh` = es entsteht gleich ein neuer
   * Pflicht-Plan: dann wird das Tempo aus dem Verlauf fortgeschrieben und in `vmod/tempo` gespeichert. Sonst gilt der gespeicherte Stand
   * (heute eingefroren oder zuletzt), ohne zu schreiben. Am kurzen Tag und ohne Lesezugang gilt die Einstellung. Jeder Fehler lässt den Tag mit
   * dem letzten bekannten Tempo bzw. der Einstellung laufen – nie mit mehr.
   */
  private async tempoFor(cat: Catalog, cfg: VocabCfg, nowMs: number, fresh: boolean): Promise<number> {
    // Start-Tempo: die Einstellung, höchstens so viele, wie auf Dauer in die Wörter-Zeit passen (bei 25 Minuten fünf).
    const setting = startTempo(cfg.newPerDay, this.target(cfg));
    const read = this.env.read;
    if (cfg.short || !read) return setting;
    const today = dayKey(nowMs);
    let prev: Tempo | null;
    let rec: Recall;
    try {
      prev = readTempo(await read(VMOD_TEMPO_PATH));
      rec = nextDayRecall(await this.history(nowMs), nowMs);
    } catch (err) {
      logError('vocab:tempo-read', err);
      return setting;
    }
    const lastOf = (): TempoInfo['last'] => (rec.last ? { ago: daysBetween(rec.last.d, today), ok: rec.last.ok, all: rec.last.all } : null);
    const same = prev && prev.base === setting ? prev : null;
    if (same && same.d === today) {
      this.tempo = { n: same.n, why: same.why, ok: same.ok, all: same.all, last: lastOf() };
      return same.n;
    }
    if (!fresh) return same ? same.n : setting;
    // Rückstand: bleiben mit dem bisherigen Tempo heute fällige Wiederholungen liegen?
    const cur = same ? same.n : setting;
    const backlog = this.behind(cat, { ...cfg, newPerDay: cur }, nowMs);
    const next = nextTempo(same, setting, rec, backlog, today);
    let stored: Tempo | null = null;
    try {
      stored = await writeTempo(this.env.deps.writer, next, nowMs);
    } catch (err) {
      logError('vocab:tempo-write', err);
    }
    const t = stored ?? next;
    this.tempo = { n: t.n, why: t.why, ok: t.ok, all: t.all, last: lastOf() };
    return t.n;
  }

  /**
   * Start-Bildschirm nur beim ersten Öffnen am Lerntag (noch nichts gebucht) und mit Inhalt; danach (Neuöffnen mitten in der Runde) direkt
   * zur Karte. Zahlen aus dem eingefrorenen Plan, damit Start, Heute-Zeile und Runde dasselbe sagen (Kap. 2 Nr. 2).
   */
  private startInfo(cat: Catalog, plan: DayPlan, cfg: VocabCfg, nowMs: number): StartInfo | null {
    const today = dayKey(nowMs);
    if (!plan.plan.length || plan.d !== today) return null;
    let last: string | null = null;
    for (const it of cat.items()) {
      for (const d of [it.lex.day, it.lex.dayU, it.lex.intro]) {
        if (d === today) return null;
        if (d && d < today && (!last || d > last)) last = d;
      }
    }
    const sp = Array.isArray(plan.sp) && plan.sp.length ? plan.sp : null;
    const everyday = !cfg.short && !((cfg.cnt ?? 0) > 0) && everydayRuns(cat, cfg, today);
    return {
      // K12 (Nachprüfung 05.11.2026): füllt die Runde die Wörter-Zeit (Planer passt sie an, Entscheidung „A“), steht hier dieselbe Zahl wie auf Heute
      // (`cfg.min` = Schritt 1); nur eine deutlich kürzere Runde nennt ihre eigene Dauer.
      min: wordsMinShown(plan.min, cfg.min),
      due: plan.due,
      ahead: plan.ahead,
      fresh: plan.fresh,
      fewer: !everyday && plan.fresh < cfg.newPerDay && plan.due > 0,
      back: !!last && daysBetween(last, today) >= BACK_DAYS,
      today,
      sp,
      everyday,
      // „Alltag zuerst“: die Zahl der neuen kommt aus der Zeit; ein Satz genügt, solange das Behalten noch nichts dazu sagt.
      tempo: everyday && (this.tempo?.why === 'start' || this.tempo?.why === 'few') ? null : this.tempo,
    };
  }

  private aiReady(): boolean {
    try {
      return !!this.env.ai?.ready();
    } catch (err) {
      logError('vocab:use-ai', err);
      return false;
    }
  }

  /** `vmod/use` lesen; gemerkte Texte kommen am Anfang der Runde dran, wenn Claude bereit ist (älteste zuerst). */
  private async loadUse(): Promise<void> {
    if (!this.env.readUse) return;
    try {
      this.useDoc = readUseDoc(await this.env.readUse());
    } catch (err) {
      logError('vocab:use-read', err);
    }
    this.laterQ = this.aiReady() ? this.useDoc.later.slice(0, LATER_PER_ROUND) : [];
  }

  /** „Los geht's“ auf dem Start-Bildschirm: erste Karte. */
  begin(): void {
    if (this.view.k === 'start') this.advance();
  }

  /** Offene Entwürfe aus dem Browser nachbuchen (nur, was das Lexem noch nicht kennt); Erfolgreiches verschwindet aus der Liste. */
  private async replay(): Promise<void> {
    const cat = this.cat;
    const cfg = this.cfg;
    if (!cat || !cfg) return;
    const left: Draft[] = [];
    for (const d of readDrafts(this.env.drafts)) {
      try {
        await replayDraft(this.env.deps, d, { cfg, cat, med: this.med });
      } catch (err) {
        logError('vocab:draft-replay', err, d.path);
        left.push(d);
      }
    }
    writeDrafts(this.env.drafts, left);
  }

  // `left`: Karten nach dieser; ein neues Wort bringt seinen Schritt A mit (kommt in dieser Runde, session.ts `remaining`).
  /** Nächste Aufgabe mit Karte zeigen; Aufgaben ohne Karte (Formen späterer Schritte) laufen ohne Buchung durch. */
  private advance(): void {
    const run = this.run;
    const cat = this.cat;
    if (!run || !cat) return;
    while (this.laterQ.length) if (this.showLater(this.laterQ.shift()!)) return;
    if (this.showPick(false)) return;
    for (let i = 0; i < SKIP_MAX; i++) {
      const nowMs = this.env.now();
      const task = run.next(nowMs);
      if (!task) {
        if (this.showPick(true)) return;
        this.set(this.doneView());
        return;
      }
      if (task.form === 'transfer' || task.form === 'own') {
        const m = this.useFor(task, nowMs);
        if (m) {
          this.shownAt = nowMs;
          this.useBooked = false;
          this.set({ k: 'use', m, task, n: this.n, left: run.remaining(), text: '', spoken: false, spokenKeys: null, st: { s: 'write', fail: null }, later: null });
          return;
        }
        run.done(task, nowMs);
        continue;
      }
      const card = this.cardFor(task);
      // Übernommenes Wort (K10) bzw. eine Bedeutung, die Emrah noch nie gesehen hat (learning-scientist 10.12.2026, S1): erst die Lesekarte.
      const teach = task.intro ? null : (this.teachFor(task) ?? (card ? this.senseTeach(task, card) : null));
      const say = card && task.intro ? this.sayCard(task) : null;
      if (say) {
        this.shownAt = nowMs;
        this.set({ k: 'card', card: say, task, kind: 'probe', n: this.n, left: run.remaining() + 1, canProbe: false, tip: false, teach: null });
        return;
      }
      if (card) {
        this.shownAt = nowMs;
        // Politur P2: Hör-Karte ohne Ton (Gerät stumm, „Kann gerade nicht hören“) → dieselbe Abfrage als Text.
        const shown = isHear(card.mode) && !this.hearNow() ? textOf(card) : card;
        const ask = task.intro && this.asksKnown(task.path);
        this.set({ k: 'card', card: shown, task, kind: task.intro ? 'intro' : 'answer', n: this.n, left: run.remaining() + (task.intro ? 1 : 0), canProbe: ask, tip: false, teach, ...(ask ? { ask: true } : {}) });
        return;
      }
      run.done(task, nowMs);
    }
    logWarn('vocab:learn', 'zu viele Aufgaben ohne Karte', String(SKIP_MAX));
    this.set(this.doneView());
  }

  /**
   * Einführungskarte für ein übernommenes Wort (Emrah 03.11.2026, K10): einmal, beim ersten Auftauchen in der neuen App. „Noch nie hier
   * geübt“ steht in den Daten selbst – keine Antwort nach der Umstellung (`last` beider Spuren ≤ `mig.t`); kein eigenes Merkfeld. Der Satz
   * der Einführung gilt als zuletzt gezeigt, damit die folgende Abfrage einen anderen nimmt.
   */
  private teachFor(task: Task): CardModel | null {
    // Emrah 05.11.2026 („erst Erklärkarte, dann Übung – macht nur bei brandneuen Wörtern Sinn, kommt bei über 50 % der Bestandswörter“):
    // übernommene Wörter gehen direkt in die Abfrage. Die Einführungskarte bleibt nur für wirklich neue Wörter (`task.intro`). Ersetzt K10.
    if (!TEACH_MIGRATED) return null;
    const lex = this.cat?.get(task.path)?.lex;
    if (!lex?.mig || lex.intro === null || this.taught.has(task.path)) return null;
    if (Math.max(lex.u.last ?? 0, lex.b?.last ?? 0) > lex.mig.t) return null;
    const card = this.cardFor({ ...task, form: 'intro', intro: true });
    if (card?.sentence) this.lastSent.set(task.path, card.sentence.sent.key);
    return card;
  }

  /** Lesekarte „Weitere Bedeutung“ vor der ersten Abfrage einer noch nie gezeigten Bedeutung (S1); `null` = alles schon gezeigt. */
  private senseTeach(task: Task, card: CardModel): CardModel | null {
    const doc = this.docs.get(task.path);
    const lex = this.cat?.get(task.path)?.lex;
    if (!doc || !lex) return null;
    const head = typeof doc.word === 'string' ? doc.word : '';
    return senseTeachOf({ task, doc, lex, teach: teachOf(head), nowMs: this.env.now(), sbGate: this.sbGate }, card);
  }

  /** Bedeutungen als gezeigt merken (`msh`): im Speicher sofort, geschrieben dahinter, der Reihe nach (keine Buchung). */
  private markShown(path: string, add: readonly number[]): void {
    const doc = this.docs.get(path);
    const msh = doc ? mshPatch(doc.msh, add) : null;
    if (!doc || !msh) return;
    this.docs.set(path, { ...doc, msh });
    const writer = this.env.deps.writer;
    this.chain = this.chain.then(async () => {
      try {
        await writeShown(writer, path, add);
      } catch (err) {
        logError('vocab:senses-shown', err, path);
      }
    });
  }

  /** Einführungskarte eines übernommenen Worts bzw. Lesekarte „Weitere Bedeutung“ gelesen: ohne Buchung weiter zur eigentlichen Abfrage (K10, S1). */
  teachSeen(): void {
    const v = this.view;
    if (v.k !== 'card' || !v.teach) return;
    if (v.teach.newSense?.length) this.markShown(v.task.path, v.teach.newSense);
    this.taught.add(v.task.path);
    this.justTaught = v.task.path;
    this.shownAt = this.env.now();
    this.set({ ...v, teach: null });
  }

  private cardFor(task: Task): CardModel | null {
    const doc = this.docs.get(task.path);
    const lex = this.cat?.get(task.path)?.lex;
    if (!doc || !lex) return null;
    const head = task.path.startsWith('chunk/') ? doc.en : doc.word;
    const h = typeof head === 'string' ? head : '';
    // Was die Karte als unbrauchbar erkennt, nicht mehr wegwerfen (Q1 Punkt 5): einmal je Karte und Runde merken.
    if (!this.health.has(task.path)) this.health.set(task.path, checkCard(doc, h, { chunk: task.path.startsWith('chunk/'), pv: lex.k === 'pv', nowMs: this.env.now(), sbGate: this.sbGate }).issues);
    return cardOf({ task, doc, lex, teach: teachOf(h), nowMs: this.env.now(), sbGate: this.sbGate, avoid: this.lastSent.get(task.path) ?? null });
  }

  /** Gesammelte Kartenprüfung nach `vmod/health` (hinter den Buchungen, einmal je Anlass; nur bei Änderung geschrieben). */
  private flushHealth(): void {
    if (!this.health.size) return;
    const notes = new Map(this.health);
    this.health.clear();
    const t = this.env.now();
    const deps = this.env.deps;
    this.chain = this.chain.then(async () => {
      try {
        await writeHealth(deps.writer, notes, dayKey(t), t);
      } catch (err) {
        logError('vocab:health', err);
      }
    });
  }

  /** Bedeutungs-Auswahl (S4): Möglichkeit `i` gewählt. Gebucht als `meaning` (Verstehen) mit `FLAG.sense`, ohne Zeit-Urteil (höchstens „Gut“). */
  senseChoose(i: number, m?: Measured): void {
    const v = this.view;
    const cat = this.cat;
    if (v.k !== 'card' || !v.card.sense || !cat) return;
    const opt = v.card.sense.options[i];
    const before = cat.get(v.task.path)?.lex;
    if (opt === undefined || !before) return;
    const t = this.env.now();
    // Ohne Messung der Oberfläche: Zeit seit dem Erscheinen der Karte (eine Auswahl hat kein „erstes Zeichen“).
    const ms = m ? m.ms : this.shownAt !== null ? Math.max(0, t - this.shownAt) : 0;
    const f: Frozen = { t, ms: Math.max(0, Math.round(ms)), fk: Math.max(0, Math.round(m ? m.fk : ms)), hint: 0 };
    const right = i === v.card.sense.right;
    const check: Check = { outcome: right ? 'ok' : 'wrong' };
    const a0 = answerOf(v.card, check, f);
    // learning-scientist 30.11.2026, Nr. 2: richtig zählt nur bis 15 s als „Gut“ (danach „Schwer“, nie „Leicht“); falsch ist mild – wie ein zweiter
    // Versuch: „Nochmal“ für die Verstehen-Spur, aber kein Abstieg der Stufe, kein Fehlerzähler, keine Beleg-Tage weg.
    const a: Answer = { ...a0, speed: right && f.ms > SENSE_GOOD_MS ? 'slow' : null, flags: (a0.flags ?? 0) | FLAG.sense, ...(right ? {} : { second: true }) };
    this.pending = { task: v.task, card: v.card, kind: 'answer', before, given: opt, check, f, choice: null, a, result: this.compute('answer', v.card, v.task, before, a), committed: false };
    if (v.card.sentence) this.lastSent.set(v.task.path, v.card.sentence.sent.key);
    this.showBand(v.n, v.left);
  }

  /** Alle eigenen Karten (ohne ausgeblendete), für die Fairness-Prüfung (domain/twin.ts). */
  private *ownCards(): Iterable<OwnCard> {
    for (const it of this.cat?.items() ?? []) {
      const doc = this.docs.get(it.path);
      if (doc) yield { path: it.path, doc, lex: it.lex };
    }
  }

  private lookup = (path: string) => {
    const doc = this.docs.get(path);
    const lex = this.cat?.get(path)?.lex;
    return doc && lex ? { doc, lex, teach: teachOf(headOf(path, doc)) } : null;
  };

  private useFor(task: Task, nowMs: number): UseModel | null {
    return modelOfUse({ task, lookup: this.lookup, nowMs, sbGate: this.sbGate, lastLife: this.useDoc.life });
  }

  /** Gemerkten Text zur Prüfung zeigen (Rahmen und Lage wie beim Schreiben; Wörter, die es nicht mehr gibt, fallen weg). */
  private showLater(it: UseLater): boolean {
    const paths = it.w.map(([p]) => p);
    const task: Task = { path: paths[0]!, form: it.form, step: 0, intro: false, planned: false, why: 'later', ...(it.form === 'transfer' ? { group: paths } : {}), sent: '-', cue: false };
    const m = this.useFor(task, it.t);
    if (!m) return false;
    this.useBooked = false;
    this.set({
      k: 'use',
      m: { ...m, frame: it.frame, sit: it.sit, evidence: true },
      task,
      n: this.n,
      left: this.run?.remaining() ?? 0,
      text: it.text,
      spoken: it.spoken,
      spokenKeys: null,
      st: { s: 'write', fail: null },
      later: it,
    });
    return true;
  }

  /** Stufe beim Schreiben: beim gemerkten Text die gemerkte, sonst die jetzige. */
  private lvAt(v: Extract<LearnView, { k: 'use' }>, path: string): number {
    const kept = v.later?.w.find(([p]) => p === path);
    return kept ? kept[1] : (this.cat?.get(path)?.lex.lv ?? 0);
  }

  /** „Deine Sätze“: beim eigenen Satz der ganze Text, beim Anwenden der Satz mit der Fundstelle (sonst nichts). */
  private sentOf(v: Extract<LearnView, { k: 'use' }>, at: string): { sent?: string } {
    const text = v.text.trim();
    const sent = v.m.form === 'own' ? (text.length <= OS_TEXT_MAX ? text : null) : sentenceWith(text, at);
    return sent ? { sent } : {};
  }

  /** Verwendung je Ziel aus dem Urteil (Zeit `t + i`, damit jeder Verlaufseintrag eigen ist). */
  private inputs(v: Extract<LearnView, { k: 'use' }>, words: readonly WordJudgement[], t: number): { path: string; u: UseInput }[] {
    const out: { path: string; u: UseInput }[] = [];
    v.m.targets.forEach((tg, i) => {
      const w = words.find((x) => x.key === tg.key);
      if (!w) return;
      out.push({
        path: tg.path,
        u: {
          t: t + i,
          form: v.m.form,
          v: w.v,
          err: w.err,
          at: w.at,
          evade: isEvade(w),
          spoken: v.spokenKeys ? v.spokenKeys.includes(tg.key) : v.spoken,
          lvAt: this.lvAt(v, tg.path),
          evidenceOnly: v.m.evidence || !!v.later,
          evDone: this.evToday.has(tg.path),
          ...this.sentOf(v, w.at),
        },
      });
    });
    return out;
  }

  /** Rein gerechnete Wirkung je Wort (gebucht wird dasselbe beim Weiter auf dem frischen Dokument). */
  private rowsOf(v: Extract<LearnView, { k: 'use' }>, words: readonly WordJudgement[], t: number): UseRow[] {
    const rows: UseRow[] = [];
    for (const { path, u } of this.inputs(v, words, t)) {
      const lex = this.cat?.get(path)?.lex;
      const w = words.find((x) => x.key === v.m.targets.find((tg) => tg.path === path)?.key)!;
      const tg = v.m.targets.find((x) => x.path === path)!;
      const r: UseResult | null = lex ? applyUse(lex, u, planCtxOf(this.cat!, this.med, path, u.t, this.cfg!, v.task.planned && !u.evidenceOnly)) : null;
      const g = r?.grade ?? null;
      rows.push({
        ...w,
        path,
        head: tg.word,
        fx: g === null ? 'none' : g >= 3 ? 'up' : 'soon',
        ev: u.lvAt >= EV_MIN_LV && r ? r.lex.ev.o : null,
        evNew: !!r?.ev,
        evS: r?.lex.ev.s ?? 0,
        core: lex?.pri === 'core',
      });
    }
    return rows;
  }

  private judged(v: Extract<LearnView, { k: 'use' }>, out: UseVerdicts, t: number): Extract<UseState, { s: 'judged' }> {
    const rows = this.rowsOf(v, out.words, t);
    return { s: 'judged', rows, open: [...openWhys(rows)], extra: out.extra, fixed: out.fixed, fixedUnsure: out.fixedUnsure, better: out.better, reveal: false, redo: null, recheck: 'can' };
  }

  /** Zeitpunkt der Buchung: beim abgegebenen Satz der Moment der Abgabe, sonst jetzt. */
  private stampOf(st: Extract<UseState, { s: 'judged' }>): number {
    return (st.id && this.own.get(st.id)?.m.now) || this.env.now();
  }

  /** Kann Claude gerade prüfen? (Wozu-Text der Anwenden-Karte sagt es vorher, Kap. 2 Nr. 2.) */
  canCheck(): boolean {
    return this.aiReady();
  }

  /**
   * Text prüfen lassen (Anwenden-Karte). Ohne Claude: Muster und Selbstvergleich; Fehler: Text bleibt, „Erneut versuchen“.
   * `spoken` = Text überwiegend diktiert (fürs Prompt); `spokenKeys` = Zielwörter, die in einem diktierten Stück stehen (gesprochener Beleg je Wort).
   */
  useCheck(text: string, spoken: boolean, m: Measured, spokenKeys?: readonly string[]): void {
    const v = this.view;
    if (v.k !== 'use' || (v.st.s !== 'write' && v.st.s !== 'self') || !text.trim()) return;
    this.useMs = Math.max(0, Math.round(m.ms));
    const base = { ...v, text: v.later ? v.later.text : text.trim(), spoken: v.later ? v.later.spoken : spoken, spokenKeys: v.later || !spokenKeys ? null : [...spokenKeys] };
    const ai = this.env.ai;
    if (!ai || !this.aiReady()) {
      this.set({ ...base, st: { s: 'self', later: false } });
      return;
    }
    if (ai.late && v.m.form === 'own' && !v.later) {
      this.sendOwn(ai.late, base, v.st.s === 'write' ? (v.st.id ?? null) : null, v.text);
      return;
    }
    this.set({ ...base, st: { s: 'checking' } });
    void this.ask(base, null).then(
      (out) => {
        const cur = this.view;
        if (cur.k !== 'use' || cur.task !== v.task || cur.st.s !== 'checking') return;
        this.set({ ...cur, st: this.judged(cur, out, this.env.now()) });
      },
      (f: UseFail) => {
        const cur = this.view;
        if (cur.k !== 'use' || cur.task !== v.task || cur.st.s !== 'checking') return;
        this.set({ ...cur, st: f.kind === 'noai' ? { s: 'self', later: false } : { s: 'write', fail: f.kind === 'retry' ? (f.key ?? 'aiFailed') : null } });
      },
    );
  }

  /** Eigenen Satz abgeben (Offensive O8). `prev` = fehlgeschlagene Abgabe dieser Karte: derselbe Text → noch einmal fragen, sonst verwerfen. */
  private sendOwn(late: NonNullable<UseAi['late']>, v: Extract<LearnView, { k: 'use' }>, prev: string | null, prevText: string): void {
    const t = this.env.now();
    if (prev && this.own.has(prev) && prevText === v.text) {
      this.set({ ...v, st: { s: 'checking', id: prev } });
      late.retry(prev);
      return;
    }
    if (prev) this.closeOwn(prev, true);
    const tg = v.m.targets[0]!;
    const m: OwnMeta = {
      path: tg.path,
      word: tg.word,
      de: tg.de,
      sentence: v.text,
      now: t,
      lv: this.lvAt(v, tg.path),
      ms: this.useMs,
      spoken: v.spokenKeys ? v.spokenKeys.includes(tg.key) : v.spoken,
      planned: v.task.planned && !v.m.evidence,
      evidence: v.m.evidence,
    };
    const id = late.submit(late.vars({ m: v.m, text: v.text, spoken: v.spoken }), m);
    this.own.set(id, { v, m, free: false, off: late.watch(id, (it) => this.onOwn(it)) });
    this.set({ ...v, st: { s: 'checking', id } });
  }

  /** Ergebnis einer Abgabe: auf der Karte zeigen; ist Emrah schon weiter, still buchen (steht am Ende der Runde). */
  private onOwn(it: LateItem): void {
    const e = this.own.get(it.id);
    if (!e) return;
    const cur = this.view;
    const here = cur.k === 'use' && cur.st.s === 'checking' && cur.st.id === it.id ? cur : null;
    const out = ownResult(it);
    if (!out) {
      if (!here) return;
      if (NO_AI.has(it.error)) {
        this.closeOwn(it.id, true);
        this.set({ ...here, st: { s: 'self', later: false } });
      } else this.set({ ...here, st: { s: 'write', fail: it.error ?? 'aiFailed', id: it.id } });
      return;
    }
    if (here) {
      const v = { words: [{ key: here.m.targets[0]!.key, v: out.v, err: out.err, at: out.at, why: out.why }], extra: out.extra, fixed: out.fixed, fixedUnsure: !!out.fixedUnsure, better: out.better };
      if (e.free) this.useBooked = true;
      this.set({ ...here, st: { ...this.judged(here, v, e.m.now), id: it.id } });
      return;
    }
    if (!e.free) this.bookOwn(it.id, e, out);
  }

  /** Abgabe abschließen, die auf der Karte erledigt ist: Buchung liegt bei der Runde, der Eintrag verschwindet aus der Ablage. */
  private closeOwn(id: string, drop: boolean): void {
    const e = this.own.get(id);
    if (!e) return;
    e.off();
    this.own.delete(id);
    release(id, true);
    if (drop) this.env.ai?.late?.dismiss(id);
  }

  /** Nachgekommenes Urteil buchen: Bestand im Speicher sofort, geschrieben der Reihe nach; erst danach gilt die Abgabe als gebucht. */
  private bookOwn(id: string, e: { v: Extract<LearnView, { k: 'use' }>; m: OwnMeta; off: () => void }, w: Pick<WordJudgement, 'v' | 'err' | 'at'>): void {
    e.off();
    this.own.delete(id);
    const { m } = e;
    const cat = this.cat!;
    const cfg = this.cfg!;
    const lex = cat.get(m.path)?.lex;
    if (!lex) {
      release(id, false);
      return;
    }
    const u: UseInput = { ...ownInput(m, w), evDone: this.evToday.has(m.path) };
    const r = applyLate(lex, u, planCtxOf(cat, this.med, m.path, u.t, cfg, m.planned));
    if (r) {
      cat.set(m.path, r.lex);
      if (r.ev) this.evToday.add(m.path);
      if (!this.lv0.has(m.path)) this.lv0.set(m.path, lex.lv);
      if (r.grade === 1) this.slips.add(m.path);
    }
    (m.planned ? this.tally.review : this.tally.extra).add(m.path);
    if (w.v === 'ok') this.right += 1;
    const deps = this.env.deps;
    this.chain = this.chain.then(async () => {
      try {
        await writeOwnLate(deps, m.path, answerOfUse(u, lex.k, m.ms, false), u, { cfg, cat, med: this.med, planned: m.planned });
        release(id, true);
      } catch (err) {
        logError('vocab:own-late', err, m.path);
        release(id, false);
      }
    });
    if (this.view.k === 'done') this.set(this.doneView());
  }

  /** Runde verlassen: was noch geprüft wird, bucht ab jetzt der Hintergrund. */
  private freeOwn(): void {
    for (const [id, e] of this.own) {
      e.free = true;
      release(id, false);
    }
  }

  /** Anzeige „Urteil zuerst“ (nur eigener Satz auf der Karte). */
  onLate = (fn: () => void): (() => void) => this.env.ai?.late?.subscribe(fn) ?? (() => undefined);
  earlyOwn(): UseVerdict | null {
    const v = this.view;
    return v.k === 'use' && v.st.s === 'checking' && v.st.id ? (this.env.ai?.late?.early(v.st.id, promptTarget(v.m.targets[0]!)) ?? null) : null;
  }

  private async ask(v: Extract<LearnView, { k: 'use' }>, first: FirstVerdict[] | null): Promise<UseVerdicts> {
    this.useCtl?.abort();
    const ctl = new AbortController();
    this.useCtl = ctl;
    try {
      return await this.env.ai!.check({ m: v.m, text: v.text, spoken: v.spoken, first }, ctl.signal);
    } catch (err) {
      if (isUseFail(err)) throw err;
      logError('vocab:use-check', err);
      throw new UseFail('retry');
    } finally {
      if (this.useCtl === ctl) this.useCtl = null;
    }
  }

  /** „War das auch richtig?“ (einmal): zweite Prüfung, je Wort gilt nur ein milderes Urteil. */
  useRecheck(): void {
    const v = this.view;
    if (v.k !== 'use' || v.st.s !== 'judged' || v.st.recheck !== 'can' || this.useBooked) return;
    const st = v.st;
    const first: FirstVerdict[] = st.rows.map((r) => ({ key: r.key, v: r.v, err: r.err, why: r.why }));
    this.set({ ...v, st: { ...st, recheck: 'busy' } });
    const done = (patch: Partial<Extract<UseState, { s: 'judged' }>>) => {
      const cur = this.view;
      if (cur.k !== 'use' || cur.task !== v.task || cur.st.s !== 'judged') return;
      this.set({ ...cur, st: { ...cur.st, ...patch } });
    };
    void this.ask(v, first).then(
      (out) => {
        const words = st.rows.map((r) => {
          const second = out.words.find((w) => w.key === r.key);
          const keep: WordJudgement = { key: r.key, v: r.v, err: r.err, at: r.at, why: r.why };
          return second ? milder(keep, second) : keep;
        });
        const rows = this.rowsOf(v, words, this.stampOf(st));
        done({ rows, open: [...openWhys(rows)], recheck: 'done' });
      },
      (f: UseFail) => done({ recheck: f.kind === 'cancelled' ? 'can' : 'failed' }),
    );
  }

  /** „Nochmal selbst schreiben“: zweiter eigener Versuch (bucht nichts), danach die korrigierte und die bessere Fassung. */
  useRedo(text: string): void {
    const v = this.view;
    if (v.k !== 'use' || v.st.s !== 'judged' || !text.trim()) return;
    this.set({ ...v, st: { ...v.st, redo: text.trim(), reveal: true } });
  }

  /** „Bessere Fassung zeigen“ ohne zweiten Versuch. */
  useReveal(): void {
    const v = this.view;
    if (v.k === 'use' && v.st.s === 'judged' && !v.st.reveal) this.set({ ...v, st: { ...v.st, reveal: true } });
  }

  /** Ohne Claude: „Später prüfen lassen“ an/aus (gemerkt wird beim Weiter; ein gemerkter Text bleibt ohnehin in der Liste). */
  useLater(on: boolean): void {
    const v = this.view;
    if (v.k === 'use' && v.st.s === 'self' && !v.later) this.set({ ...v, st: { s: 'self', later: on } });
  }

  /** Gemerkten Text verwerfen (Nachprüfung): aus der Liste nehmen, weiter. */
  useDrop(): void {
    const v = this.view;
    if (v.k !== 'use' || !v.later || v.st.s === 'checking') return;
    const t = v.later.t;
    this.useBooked = true;
    this.chain = this.chain.then(async () => {
      try {
        await dropLater(this.env.deps, t);
      } catch (err) {
        logError('vocab:use-later', err);
      }
    });
    this.advance();
  }

  /** Anwenden-Karte buchen (einmal): Urteil je Wort → Entwurf und Buchung; ohne Claude nichts außer „später prüfen“. */
  private bookUse(v: Extract<LearnView, { k: 'use' }>): void {
    if (this.useBooked) return;
    this.useBooked = true;
    this.useCtl?.abort();
    const deps = this.env.deps;
    const cat = this.cat!;
    const cfg = this.cfg!;
    const jobs: (() => Promise<unknown>)[] = [];
    if (v.st.s === 'judged') {
      const t0 = this.stampOf(v.st);
      const own = !!v.st.id;
      const drafts: Draft[] = [];
      for (const { path, u } of this.inputs(v, v.st.rows, t0)) {
        const lex = cat.get(path)?.lex;
        if (!lex) continue;
        const planned = v.task.planned && !u.evidenceOnly;
        const r = applyUse(lex, u, planCtxOf(cat, this.med, path, u.t, cfg, planned));
        if (r.lex !== lex) cat.set(path, r.lex);
        if (r.ev) this.evToday.add(path);
        if (!this.lv0.has(path)) this.lv0.set(path, lex.lv);
        if (r.grade === 1) this.slips.add(path);
        const d: Draft = { v: 1, kind: 'use', path, planned, a: answerOfUse(u, lex.k, this.useMs, !!v.later), u };
        drafts.push(d);
        jobs.push(async () => {
          // Eigener Satz: Regel `applyLate` (ein anderes Gerät war inzwischen dran → der Beleg zählt trotzdem).
          await (own ? writeOwnLate : writeUse)(deps, path, d.a, u, { cfg, cat, med: this.med, planned });
          writeDrafts(
            this.env.drafts,
            readDrafts(this.env.drafts).filter((x) => !(x.path === d.path && x.a.t === d.a.t && x.kind === 'use')),
          );
        });
      }
      writeDrafts(this.env.drafts, [...readDrafts(this.env.drafts), ...drafts]);
      // Der Entwurf liegt im Browser: die Abgabe ist damit übernommen und gesehen.
      if (v.st.id) this.closeOwn(v.st.id, true);
      if (v.later) {
        const t = v.later.t;
        jobs.push(() => dropLater(deps, t));
      }
    } else if (v.st.s === 'self' && v.st.later && !v.later) {
      const item: UseLater = {
        t: this.env.now(),
        form: v.m.form,
        frame: v.m.frame,
        sit: v.m.sit,
        text: v.text.slice(0, 1200),
        spoken: v.spoken,
        w: v.m.targets.map((x) => [x.path, Math.max(0, Math.min(7, x.lv))] as [string, number]),
      };
      jobs.push(() => addLater(deps, item, item.t));
    }
    if (!v.later && v.m.frame === 'life' && v.st.s !== 'write' && v.st.s !== 'checking') {
      const day = dayKey(this.env.now());
      this.useDoc = { ...this.useDoc, life: day };
      jobs.push(() => markLife(deps, day));
    }
    for (const job of jobs)
      this.chain = this.chain.then(async () => {
        try {
          await job();
        } catch (err) {
          // Entwürfe bleiben im Browser und werden beim nächsten Start nachgebucht.
          logError('vocab:book-use', err);
        }
      });
  }

  /** Weiter auf der Anwenden-Karte: buchen, zählen, nächste Karte. Ohne Prüfung (noch beim Schreiben) geht es nicht weiter. */
  private useNext(v: Extract<LearnView, { k: 'use' }>): void {
    const now = this.env.now();
    if (v.st.s === 'write' || v.st.s === 'checking') {
      // Eigener Satz abgegeben: weiter, ohne zu warten.
      if (!v.st.id) return;
      this.ownDay.add(v.task.path);
    } else {
      this.bookUse(v);
      if (v.st.s === 'judged' && v.st.id) this.closeOwn(v.st.id, true);
    }
    if (this.shownAt !== null) this.activeMs += this.activeSince(now, CARD_MS_MAX * 2);
    this.shownAt = now;
    if (v.later) {
      this.advance();
      return;
    }
    // Die Pflicht zählt auch ohne Claude (Bild s2-09); die Wörter zählen nur mit geprüftem Urteil.
    this.n += 1;
    if (v.st.s === 'judged') {
      for (const r of v.st.rows) (v.task.planned && !v.m.evidence ? this.tally.review : this.tally.extra).add(r.path);
      if (v.st.rows.every((r) => r.v === 'ok')) this.right += 1;
    }
    this.run?.done(v.task, now);
    this.advance();
  }

  /** Tipp (Anfang + Wortzahl): zählt als Hilfe. */
  tip(): void {
    const v = this.view;
    if (v.k === 'card' && !v.tip) this.set({ ...v, tip: true });
  }

  /**
   * „Kennst du es schon?“ → „Ja, prüf mich“ (Politur P2, Prüfbericht S5): die Probe ohne Satz – das Wort steht da, gefragt ist die deutsche
   * Bedeutung. Richtig → Verstehen „Gut“, Stufe 2, Benutzen-Kontrolle am nächsten Lerntag (planner.ts `probeKnown`); falsch → die normale Einführung (`next`).
   */
  probe(): void {
    const v = this.view;
    if (v.k !== 'card' || !v.canProbe) return;
    const card = this.cardFor({ ...v.task, form: 'probe' });
    if (card) this.set({ ...v, card, kind: 'probe', canProbe: false, tip: false, ask: false });
  }

  /** „Kennst du es schon?“ → „Nein, neu“: die Einführungskarte (die Zeit der Vorkarte zählt zur Einführung). */
  knowNo(): void {
    const v = this.view;
    if (v.k === 'card' && v.ask) this.set({ ...v, ask: false, canProbe: false });
  }

  /**
   * Vorkarte „Kennst du es schon?“ (das englische Wort steht da) nur vor der Einführung eines neuen Einzelworts – Wendungen lernt man als Ganzes. Nie
   * bei Alltagswörtern: Verstehen kann er sie meist, die Frage nach der Bedeutung würde ihm die Einführung ersparen, die er braucht.
   */
  private asksKnown(path: string): boolean {
    const it = this.cat?.get(path);
    return !!it && it.src !== 'alltag' && it.lex.k === 'w' && it.lex.intro === null;
  }

  /**
   * „Kennst du es schon?“ für Alltagswörter (Emrah 28.12.2026): Verstehen kann er sie meist, nur abrufen nicht. Deshalb steht nicht das englische Wort
   * da, sondern der Satz mit Lücke und der deutsche Hinweis – er tippt gleich. Höchstens `KNOW_ASKS` am Tag; nicht, was im Check schon gefehlt hat.
   */
  private sayCard(task: Task): CardModel | null {
    const it = this.cat?.get(task.path);
    const tag = tagOf(this.docs.get(task.path));
    if (this.kind !== 'check') {
      if (!it || it.src !== 'alltag' || !tag || this.up.includes(tag.r) || this.seenProbe.has(task.path) || this.asks >= KNOW_ASKS) return null;
      this.asks++;
    }
    return this.cardFor({ ...task, form: 'gap', intro: false, step: 1, cue: true });
  }

  /** Kann gerade vorgelesen werden? (Gerät, nicht „Kann gerade nicht hören“ in dieser Runde.) */
  private hearNow(): boolean {
    return !this.noHear && this.audioOk();
  }

  private audioOk(): boolean {
    try {
      return !!this.env.audio?.();
    } catch (err) {
      logWarn('vocab:audio', err);
      return false;
    }
  }

  /**
   * „Kann gerade nicht hören“ (Politur P2): dieselbe Abfrage als Text, ohne Note für den Wechsel; bis zum Ende der Runde nur noch Textformen
   * (der Plan bleibt, die Hör-Formen kommen an einem anderen Tag wieder).
   */
  cantHear(): void {
    const v = this.view;
    if (v.k !== 'card' || !isHear(v.card.mode)) return;
    this.noHear = true;
    this.set({ ...v, card: textOf(v.card), tip: false });
  }

  /**
   * Darf die gezeigte Karte von selbst vorlesen? Hör-Karten immer (sie SIND der Ton); Einführung und Vorkarte nur beim ersten Zeigen (nicht
   * nach falscher Auswahl) – ob Emrah neue Wörter vorgelesen haben will, prüft die Karte (Einstellung „Neue Wörter vorlesen“).
   */
  autoAudio(): boolean {
    const v = this.view;
    if (v.k !== 'card' || v.flip) return false;
    return isHear(v.card.mode) ? this.hearNow() : v.kind === 'intro' && !v.again && this.hearNow();
  }

  /** Ton der nächsten Karte zum Vorab-Rechnen (`prefetchSpeech`), damit er beim Erscheinen sofort spielt; `null` = keiner. */
  upcomingAudio(): string | null {
    const next = this.run?.ahead()[0];
    if (!next || !this.hearNow()) return null;
    const card = this.cardFor({ path: next.path, form: next.form, step: next.step, intro: next.intro, planned: false, why: 'peek', sent: '-', cue: false });
    return card && (isHear(card.mode) || card.mode === 'intro') ? audioOf(card) : null;
  }

  /**
   * Stimme 2.0 (Vorab-Rechnen): die nächsten höchstens `n` Karten der Runde in ihrer Reihenfolge (nur zum Lesen, wie `upcomingAudio`). Die
   * Runde ist der heutige Wörter-Plan (`vmod/day`); Anwenden/eigener Satz haben keinen Ton und fehlen.
   */
  aheadCards(n: number): CardModel[] {
    const out: CardModel[] = [];
    for (const next of this.run?.ahead() ?? []) {
      if (out.length >= n) break;
      if (next.form === 'transfer' || next.form === 'own') continue;
      const card = this.cardFor({ path: next.path, form: next.form, step: next.step, intro: next.intro, planned: false, why: 'peek', sent: '-', cue: false });
      if (card) out.push(card);
    }
    return out;
  }

  /** Lerntag der Runde (Schlüssel für „schon vorgelesen“). */
  dayOf(): string {
    return this.day ?? dayKey(this.env.now());
  }

  /** Satz vor dem Prüfen anhören (Einstellung, Standard an). */
  listenFirst(): boolean {
    return this.cfg?.pre !== false;
  }

  /** Anki-Modus: aufdecken. Die Zeit bis hier ist die Antwortzeit; je Note wird der nächste Termin rein gerechnet. */
  flipOpen(m: Measured): void {
    const v = this.view;
    const cat = this.cat;
    if (v.k !== 'card' || v.card.mode !== 'flip' || v.flip || !cat) return;
    const before = cat.get(v.task.path)?.lex;
    if (!before) return;
    const t = this.env.now();
    const f: Frozen = { t, ms: Math.max(0, Math.round(m.ms)), fk: Math.max(0, Math.round(m.fk)), hint: 0 };
    this.flipF = f;
    const day = dayKey(t);
    const opts = ([1, 2, 3, 4] as const).map((g) => {
      const r = this.compute('answer', v.card, v.task, before, this.flipAnswer(v.card, v.task, f, g));
      const when: FlipWhen = r.lex.step && dayKey(r.lex.step.at) === day ? { k: 'soon' } : r.booked.includes('u') ? { k: 'day', day: dayKey(r.lex.u.due) } : { k: 'none' };
      return { g, when };
    });
    const good = this.compute('answer', v.card, v.task, before, this.flipAnswer(v.card, v.task, f, 3));
    const band = previewOf({
      m: v.card,
      check: { outcome: 'ok' },
      given: v.card.answer,
      lang: this.env.lang(),
      before,
      result: good,
      planned: v.task.planned,
      t,
      ...(this.env.meaningOf ? { meaningOf: this.env.meaningOf } : {}),
    });
    this.set({ ...v, flip: { opts, why: band?.why ?? null, partners: band?.partners ?? [] } });
  }

  private flipAnswer(card: CardModel, task: Task, f: Frozen, g: Grade): Answer {
    return answerOf(card, { outcome: g === 1 ? 'wrong' : 'ok' }, f, { self: g, step: task.step > 0 });
  }

  /** Anki-Modus: Selbsturteil 1–4 (A7). Wirkt nur auf Verstehen (Planer, F3); gebucht wird wie jede Antwort, dann sofort weiter. */
  flipGrade(g: Grade): void {
    const v = this.view;
    const cat = this.cat;
    const f = this.flipF;
    if (v.k !== 'card' || v.card.mode !== 'flip' || !v.flip || !f || !cat) return;
    const before = cat.get(v.task.path)?.lex;
    if (!before) return;
    const a = this.flipAnswer(v.card, v.task, f, g);
    const check: Check = { outcome: a.outcome };
    this.pending = { task: v.task, card: v.card, kind: 'answer', before, given: '', check, f, choice: null, a, result: this.compute('answer', v.card, v.task, before, a), committed: false };
    if (v.card.sentence) this.lastSent.set(v.task.path, v.card.sentence.sent.key);
    this.flipF = null;
    this.next();
  }

  /** Prüfen (bzw. Aufdecken/„Weiß ich nicht“ mit `dunno`). */
  check(given: string, m: Measured, dunno = false, asked = false): void {
    const v = this.view;
    const cat = this.cat;
    if (v.k !== 'card' || !cat) return;
    const before = cat.get(v.task.path)?.lex;
    if (!before) return;
    const t = this.env.now();
    // Fairness (Emrah 26.12.2026): eine austauschbare Wendung bzw. ohne Satz eine andere eigene Karte derselben Bedeutung passt auch. Nicht, wenn schon
    // Anfangsbuchstaben dastehen – dann ist die Antwort eindeutig.
    const c0 = evaluate(v.card, given, this.env.dict, dunno || !given.trim());
    const c = v.tip ? c0 : fairCheck(v.card, given, c0, { own: () => this.ownCards(), dict: this.env.dict });
    // `asked`: Claude vor dem Prüfen gefragt (learning-scientist 02.11.2026) = Hilfe wie der Tipp.
    // Kern (learning-scientist 03.11.2026): direkt nach der Einführungskarte eines übernommenen Worts ist die Antwort kein freier Abruf –
    // sie zählt wie mit Hilfe (höchstens „Gut“), damit das Intervall nicht aus dem Kurzzeitgedächtnis wächst.
    const justTaught = this.justTaught === v.task.path;
    this.justTaught = null;
    const f: Frozen = { t, ms: Math.max(0, Math.round(m.ms)), fk: Math.max(0, Math.round(m.fk)), hint: v.tip || asked || justTaught ? 1 : 0 };
    const p: Pending = {
      task: v.task,
      card: v.card,
      kind: v.kind,
      before,
      given,
      check: c,
      f,
      choice: null,
      a: answerOf(v.card, c, f),
      result: this.compute(v.kind, v.card, v.task, before, answerOf(v.card, c, f)),
      committed: false,
    };
    this.pending = p;
    if (v.card.sentence) this.lastSent.set(v.task.path, v.card.sentence.sent.key);
    // Alltagswort nicht gewusst („Weiß ich nicht“): gleich die Einführung, sie zeigt alles – kein Band dazwischen.
    // Im Alltags-Check kommt nach zügig Gewusstem gleich das nächste Wort; alles andere zeigt kurz die Rückmeldung (Kap. 2 Nr. 4).
    if (this.kind === 'check' ? p.result.lex.intro !== null : v.kind === 'probe' && v.card.mode !== 'probe' && c.outcome === 'dunno') this.next();
    else this.showBand(v.n, v.left);
  }

  /**
   * Kern (Emrah 03.11.2026, Vorschau 9pdpf… „Handy-Einfuehrung“): die Einführung ist eine reine Lernkarte ohne Eingabe. „Verstanden“ bucht
   * sie wie bisher das Aufdecken (`introduce`, `writeIntro`) und geht ohne Lösungs-Band direkt weiter; Schritt A fragt das Wort danach ab.
   */
  introSeen(m: Measured): void {
    const v = this.view;
    if (v.k !== 'card' || v.kind !== 'intro') return;
    this.check('', m, true);
    const after = this.view;
    if (after.k !== 'band' || after.kind !== 'intro' || this.pending?.kind !== 'intro') return;
    // Mehrere Bedeutungen (S1): die Einführung hat alle gezeigt.
    if (after.card.meanings && after.card.meanings.length >= 2) this.markShown(after.card.path, after.card.meanings.map((m) => m.i));
    // learning-scientist WT1 Befund 2: die Auswahl kommt nicht sofort (Kurzzeitgedächtnis), sondern nach zwei anderen Karten, vor Schritt A.
    const pick = this.pickFor(after.card);
    if (pick) this.pickQ.push({ ...pick, path: after.card.path, head: after.card.head, sentence: after.card.sentence?.sent.en ?? null, mark: after.card.sentence ? after.card.answer : null, pos: after.card.pos ?? null, at: this.n + 1 + PICK_AFTER });
    this.next();
  }

  /** Fällige Auswahl zeigen (nach PICK_AFTER anderen Karten, spätestens vor dem Abschluss). */
  private showPick(force: boolean): boolean {
    const i = this.pickQ.findIndex((q) => force || q.at <= this.n);
    if (i < 0) return false;
    const q = this.pickQ.splice(i, 1)[0]!;
    this.set({ k: 'pick', path: q.path, head: q.head, sentence: q.sentence, mark: q.mark, pos: q.pos, options: q.options, right: q.right, from: q.from, chosen: null, n: this.n, left: (this.run?.remaining() ?? 0) + this.pickQ.length + 1, shownAt: this.env.now() });
    return true;
  }

  /**
   * Großpaket WT: vier Bedeutungen für ein neues Wort (Ablenker aus dem Bestand); `null` = keine Auswahl möglich. Politur P2 (Prüfbericht S6):
   * auch für Wendungen (Ablenker aus Wendungen); bevorzugt Verwechslungspartner (Paar, offene Verwechslung, Lehrer-Paar), dann gleiche
   * Wortart, schon eingeführt, ähnlich (domain/pick.ts `rank`).
   */
  private pickFor(card: CardModel): PickModel | null {
    const cat = this.cat;
    const lex = cat?.get(card.path)?.lex;
    if (!cat || !lex || !card.de) return null;
    const prefix = card.path.startsWith('chunk/') ? 'chunk/' : 'vocab/';
    const head = card.head.toLowerCase();
    const pair = (card.teach.pair ?? '').toLowerCase();
    const pool: PickCand[] = [];
    for (const it of cat.items()) {
      if (it.path === card.path || !it.path.startsWith(prefix)) continue;
      const d = this.docs.get(it.path);
      if (!d || typeof d.de !== 'string' || !d.de) continue;
      const h = headOf(it.path, d);
      const lh = h.toLowerCase();
      const near = lex.pair === it.path || it.lex.pair === card.path || (!!pair && lh === pair) || (!!lex.ct?.w && lex.ct.w.toLowerCase() === lh) || (!!it.lex.ct?.w && it.lex.ct.w.toLowerCase() === head);
      pool.push({ path: it.path, de: d.de, pos: typeof d.pos === 'string' ? d.pos : null, ...(h ? { head: h } : {}), intro: it.lex.intro !== null, ...(near ? { near } : {}) });
    }
    return pickOptions({ path: card.path, de: card.de, pos: card.pos ?? null, head: card.head }, pool, `${card.path}|${dayKey(this.env.now())}`);
  }

  /** Auswahl getippt: Lösung zeigen, im Verlauf festhalten (Form `choice`, ohne Planwirkung). */
  pickChoose(i: number): void {
    const v = this.view;
    if (v.k !== 'pick' || v.chosen !== null) return;
    const now = this.env.now();
    this.set({ ...v, chosen: i });
    const lex = this.cat?.get(v.path)?.lex;
    if (!lex) return;
    const deps = this.env.deps;
    const t = tuple({ t: now, path: v.path, track: 0, form: 'choice', note: 0, outcome: i === v.right ? 'ok' : 'wrong', ms: Math.max(0, now - v.shownAt), fk: 0, hint: 0, sentence: null, lv: lex.lv, flags: FLAG.step });
    this.chain = this.chain.then(async () => {
      try {
        await writeVlog(deps, [t], deps.device);
      } catch (err) {
        logWarn('vocab:pick-log', err);
      }
    });
  }

  /**
   * Nach der Auswahl weiter (nächste Karte). Politur P2 (Prüfbericht S6): falsch gewählt → die Einführungskarte kurz noch einmal (nur zum
   * Lesen, keine Buchung), dann geht es weiter; Schritt A fragt das Wort danach ohnehin ab.
   */
  pickNext(): void {
    const v = this.view;
    if (v.k !== 'pick' || v.chosen === null) return;
    this.spendIntro();
    this.n += 1;
    if (v.chosen !== v.right) {
      const task: Task = { path: v.path, form: 'intro', step: 0, intro: true, planned: false, why: 'again', sent: '-', cue: false };
      const card = this.cardFor(task);
      if (card) {
        this.set({ k: 'card', card, task, kind: 'intro', n: this.n, left: (this.run?.remaining() ?? 0) + this.pickQ.length, canProbe: false, tip: false, again: true });
        return;
      }
    }
    this.advance();
  }

  /** Einführung nach falscher Auswahl gelesen: ohne Buchung weiter (die Zeit zählt zur Einführung des Worts). */
  againSeen(): void {
    const v = this.view;
    if (v.k !== 'card' || !v.again) return;
    if (v.look && v.card.meanings) this.markShown(v.task.path, v.card.meanings.map((m) => m.i));
    this.spendIntro();
    this.advance();
  }

  /** Aktive Zeit seit dem Erscheinen der Karte: ohne Leerlauf (Hintergrund, lange nichts getippt), höchstens `max`. */
  private activeSince(now: number, max: number): number {
    if (this.shownAt === null) return 0;
    const idle = this.env.idle ? this.env.idle(this.shownAt, now) : (windowActivity()?.idle(this.shownAt, now) ?? 0);
    return Math.min(max, Math.max(0, now - this.shownAt - idle));
  }

  /** Zeit für Auswahl und erneutes Zeigen eines neuen Worts zur aktiven Zeit der Runde zählen. */
  private spendIntro(): void {
    const now = this.env.now();
    if (this.shownAt !== null) {
      const d = this.activeSince(now, CARD_MS_MAX);
      this.activeMs += d;
    }
    this.shownAt = now;
  }

  /** Rein gerechnetes Ergebnis je Art (gebucht wird dasselbe auf dem frischen Dokument). */
  private compute(kind: AnswerKind, card: CardModel, task: Task, before: Lex, a: Answer): AnswerResult {
    if (kind === 'intro') return { lex: introduce(before, a.t), grade: null, booked: [], note: 0, track: 0, events: [], speed: null };
    const ctx = planCtxOf(this.cat!, this.med, card.path, a.t, this.cfg!, task.planned);
    return resultOf(before, a, ctx, kind === 'probe');
  }

  private showBand(n: number, left: number): void {
    const p = this.pending;
    if (!p) return;
    const band = previewOf({
      m: p.card,
      check: p.check,
      given: p.given,
      lang: this.env.lang(),
      before: p.before,
      result: p.result,
      planned: p.task.planned,
      t: p.f.t,
      ...(this.env.meaningOf ? { meaningOf: this.env.meaningOf } : {}),
      ...(this.run && !this.run.returnsThisRound(p.task) ? { soon: false } : {}),
    });
    if (!band) {
      // Abfrage, die nicht zählt: ohne Band weiter (kommt in V3 mit „Aufgabe war unfair“).
      this.next();
      return;
    }
    // Einführung und Probe: kein Einspruch (es gibt keine Note). Probe nicht bestanden: „Jetzt lernst du es neu.“ (die Einführung folgt
    // sofort, Prüfbefund 13.11.2026); bestanden: das Wort kommt am nächsten Lerntag als Lücke im Satz wieder (Benutzen-Kontrolle).
    const probeNext = (): Partial<Band> => {
      if (p.kind !== 'probe') return {};
      if (p.result.lex.intro === null) return { next: { kind: this.kind === 'check' ? 'queued' : 'relearn', ...(probeRight(p.a) ? { slow: true } : p.kind === 'probe' && p.a.hint > 0 && (p.a.outcome === 'ok' || p.a.outcome === 'typo') ? { help: true } : {}) } };
      if (p.card.mode !== 'probe') return { next: { kind: 'known', day: dayKey(p.result.lex.u.due) } };
      const due = p.result.lex.b?.due;
      return due !== undefined ? { next: { kind: 'date', day: dayKey(due), extra: null } } : {};
    };
    const fixed: Band = p.kind === 'answer' ? band : { ...band, knewIt: false, alsoRight: false, ...probeNext() };
    this.set({ k: 'band', card: p.card, task: p.task, kind: p.kind, n, left, given: p.given, check: p.check, band: fixed, choice: p.choice });
  }

  /** „Das wusste ich eigentlich“ / „Später prüfen lassen“ wählen oder zurücknehmen (`null`), bis zum Weiter. */
  choose(choice: Choice): void {
    const v = this.view;
    const p = this.pending;
    if (v.k !== 'band' || !p || p.kind !== 'answer' || p.committed || p.card.sense) return;
    if (choice === 'knewIt' && !v.band.knewIt && p.choice !== 'knewIt') return;
    if (choice === 'later' && !v.band.alsoRight && p.choice !== 'later') return;
    const a = answerOf(p.card, p.check, p.f, { ...(choice === 'knewIt' ? { override: true } : {}), ...(choice === 'later' ? { later: true } : {}), step: p.task.step > 0 });
    p.choice = choice;
    p.a = a;
    p.result = this.compute(p.kind, p.card, p.task, p.before, a);
    // Urteil und Lösung bleiben, wie geprüft; nur „Kommt wieder“ folgt der neuen Buchung.
    const band = previewOf({ m: p.card, check: p.check, given: p.given, lang: this.env.lang(), before: p.before, result: p.result, planned: p.task.planned, t: p.f.t, ...(this.run && !this.run.returnsThisRound(p.task) ? { soon: false } : {}) });
    this.set({ ...v, choice, band: band ? { ...v.band, next: band.next } : v.band });
  }

  /** „Warum heute?“ der gezeigten Karte (Menü „…“), aus dem Lexem vor der Antwort; erst beim Öffnen gerechnet. */
  reason(): Reason | null {
    const v = this.view;
    if (v.k !== 'card' && v.k !== 'band' && v.k !== 'use') return null;
    return reasonOf(v.task, this.cat?.get(v.task.path)?.lex ?? null, this.env.now());
  }

  /** „Aufgabe war unfair“ geht nur bei einer echten Abfrage (nicht bei Einführung und Probe) und solange nichts gebucht ist. */
  canUnfair(): boolean {
    const v = this.view;
    return (v.k === 'card' || v.k === 'band') && v.kind === 'answer' && !(v.k === 'band' && this.pending?.committed);
  }

  /**
   * „Aufgabe war unfair“ (M43). Vor dem Prüfen oder nach richtiger Antwort: die Abfrage zählt nicht (keine Note, kein Termin, kein Lernschritt;
   * `void`). Nach falscher Antwort darf Melden den Fehler nicht folgenlos löschen (learning-scientist V3 S3, B2): derselbe Weg wie „Später
   * prüfen lassen“ (Wiederkehr nach 4 Karten in einem neuen Satz, dort höchstens „Schwer“; `again`); ist dieser Weg heute schon verbraucht,
   * zählt die Antwort normal (`counts`). Immer: Verlaufseintrag mit FLAG.unfair und Diagnose für die Inhaltsprüfung. Danach weiter.
   */
  unfair(): UnfairResult | null {
    const v = this.view;
    const cat = this.cat;
    if (!cat || !this.canUnfair() || (v.k !== 'card' && v.k !== 'band')) return null;
    const c: Check = { outcome: 'unfair' };
    let p = this.pending;
    let res: UnfairResult = 'void';
    if (v.k === 'card') {
      const before = cat.get(v.task.path)?.lex;
      if (!before) return null;
      const f: Frozen = { t: this.env.now(), ms: 0, fk: 0, hint: v.tip ? 1 : 0 };
      const a = answerOf(v.card, c, f, { step: v.task.step > 0 });
      p = { task: v.task, card: v.card, kind: v.kind, before, given: '', check: c, f, choice: null, a, result: this.compute(v.kind, v.card, v.task, before, a), committed: false };
      this.pending = p;
      if (v.card.sentence) this.lastSent.set(v.task.path, v.card.sentence.sent.key);
    } else {
      if (!p) return null;
      p.choice = null;
      const plain = answerOf(p.card, p.check, p.f, { step: p.task.step > 0 });
      // Kontrastkarte ohne Note: falsch beantwortet zählt sie trotzdem (Termin höchstens morgen), der Kontrast ist danach erledigt (R2).
      const wrongContrast = p.card.form === 'contrast' && p.check.outcome !== 'ok' && p.check.outcome !== 'typo';
      const wrong = !wrongContrast && this.compute(p.kind, p.card, p.task, p.before, plain).grade === 1;
      if (wrongContrast) {
        p.a = answerOf(p.card, p.check, p.f, { unfair: true, step: p.task.step > 0 });
        p.result = this.compute(p.kind, p.card, p.task, p.before, p.a);
        res = 'counts';
      } else if (wrong) {
        p.a = answerOf(p.card, p.check, p.f, { later: true, unfair: true, step: p.task.step > 0 });
        p.result = this.compute(p.kind, p.card, p.task, p.before, p.a);
        res = p.result.grade === null ? 'again' : 'counts';
      } else {
        p.check = c;
        p.a = answerOf(p.card, c, p.f, { step: p.task.step > 0 });
        p.result = this.compute(p.kind, p.card, p.task, p.before, p.a);
      }
    }
    // Emrah 05.11.2026: Was als unfair gemeldet ist, kommt in dieser Runde nicht noch einmal (der Lernschritt bleibt für später).
    this.run?.block(v.task.path);
    logWarn('vocab:unfair', 'Aufgabe als unfair gemeldet (Inhaltsprüfung)', `${p.card.path} · ${p.card.form} · ${p.card.sentence?.sent.key ?? '-'} · ${res}`);
    this.next();
    return res;
  }

  /** Weiter: buchen (einmal), Bestand und Runde nachführen, nächste Karte. */
  next(): void {
    const v = this.view;
    if (v.k === 'use') {
      this.useNext(v);
      return;
    }
    const p = this.pending;
    const run = this.run;
    const cat = this.cat;
    if (!p || !run || !cat) return;
    const inCheck = this.kind === 'check';
    if (inCheck) this.bookCheck(p);
    else this.book(p);
    this.pending = null;
    const now = this.env.now();
    if (this.shownAt !== null) {
      const d = this.activeSince(now, CARD_MS_MAX);
      this.activeMs += d;
      this.plannedDoneMs += formMs(p.kind === 'answer' ? p.card.form : 'intro', this.med);
      this.cardsDone += 1;
    }
    this.shownAt = now;
    if (!this.lv0.has(p.card.path)) this.lv0.set(p.card.path, p.before.lv);
    if (p.kind === 'answer' && p.result.grade === 1) this.slips.add(p.card.path);
    if (p.kind === 'answer' && (p.result.grade ?? 0) > 1 && p.check.outcome !== 'unfair') this.right += 1;
    const failedProbe = p.kind === 'probe' && p.result.lex.intro === null;
    const known = p.kind === 'probe' && !failedProbe && p.card.mode !== 'probe';
    // Nicht bestandene Probe und die folgende Einführung sind eine Karte (Zähler und Fortschritt zählen sie einmal; UX-Prüfung V3 Nr. 7).
    if (!failedProbe || inCheck) this.n += 1;
    // Eine als unfair gemeldete Abfrage hat nicht stattgefunden: sie zählt im Abschluss weder als Wiederholung noch als Übung.
    if (known) this.known.add(p.card.path);
    else if (!inCheck && p.check.outcome !== 'unfair') (p.kind !== 'answer' ? this.tally.fresh : p.task.planned ? this.tally.review : this.tally.extra).add(p.card.path);
    // Probe nicht bestanden: das Wort wird jetzt normal eingeführt (ohne zweite Probe).
    if (failedProbe && !inCheck) {
      const card = this.cardFor(p.task);
      if (card) {
        this.set({ k: 'card', card, task: p.task, kind: 'intro', n: this.n, left: run.remaining() + 1, canProbe: false, tip: false });
        return;
      }
    }
    run.done(p.task, this.env.now());
    if (this.isKnown(p)) run.swapFresh(p.card.path, this.swapKnown(p));
    // Zeitdeckel (Emrah 07.11.2026, Wahl „A“): Ist die Wörter-Zeit der Pflicht um, endet die Runde nach dieser Karte; der Rest kommt morgen.
    if (this.kind === 'pflicht' && this.dayPlan && this.cfg && this.capped === null && this.priorMs + this.activeMs >= this.cfg.min * 60_000 && run.remaining() > 0) {
      void this.capNow();
      return;
    }
    this.holdFreshIfTight();
    if (this.lookAfterProbe(p)) return;
    this.advance();
  }

  /**
   * learning-scientist 10.12.2026 (B1): bestandene Probe („Kennst du es schon?“ → „Ja, prüf mich“) eines Worts mit mehreren Bedeutungen – die
   * Einführung mit allen Bedeutungen kam nie. Einmal als reine Lesekarte (ohne Buchung, wie nach falscher Auswahl), danach weiter.
   */
  private lookAfterProbe(p: Pending): boolean {
    if (p.kind !== 'probe' || p.check.outcome !== 'ok' || p.card.mode !== 'probe') return false;
    const task: Task = { ...p.task, form: 'intro', intro: true, step: 0, planned: false, why: 'again' };
    const card = this.cardFor(task);
    if (!card?.meanings || card.meanings.length < 2) return false;
    this.set({ k: 'card', card, task, kind: 'intro', n: this.n, left: this.run?.remaining() ?? 0, canProbe: false, tip: false, again: true, look: true });
    return true;
  }

  /**
   * Alltags-Check: sofort gewusst → Karte (falls neu) und Buchung wie bei „Kennst du es schon?“; sonst nur gemerkt – das Wort rückt nach vorn und wird
   * später ganz normal eingeführt.
   */
  private bookCheck(p: Pending): void {
    if (p.committed) return;
    const path = p.card.path;
    const doc = this.docs.get(path);
    if (p.result.lex.intro === null || !doc) {
      p.committed = true;
      this.missed.push({ path, slow: p.check.outcome === 'ok' || p.check.outcome === 'typo' });
      return;
    }
    this.right += 1;
    const writer = this.env.deps.writer;
    this.chain = this.chain.then(async () => {
      try {
        await keepKnown(writer, path, doc);
      } catch (err) {
        logError('vocab:check-known', err, path);
      }
    });
    this.book(p);
  }

  /** Was im Check gefehlt hat, in den gemeinsamen Merker (erst Falsches, dann Langsames); einmal je Stand. */
  private flushMissed(): void {
    if (this.missed.length === this.missedSaved) return;
    this.missedSaved = this.missed.length;
    const at = (slow: boolean): number[] => this.missed.filter((x) => x.slow === slow).flatMap((x) => tagOf(this.docs.get(x.path))?.r ?? []);
    const add = [...at(false), ...at(true)];
    const gone = new Set((this.cat?.items() ?? []).filter((it) => !isNewLex(it.lex)).flatMap((it) => tagOf(this.docs.get(it.path))?.r ?? []));
    const writer = this.env.deps.writer;
    this.chain = this.chain.then(async () => {
      try {
        await writeUp(writer, add, gone);
      } catch (err) {
        logError('vocab:check-up', err);
      }
    });
  }

  /** Sofort gewusst: das Wort zählt nicht als neu, das nächste rückt in Runde und Tagesplan an seine Stelle (dieselbe Auswahl wie der Plan). */
  private swapKnown(p: Pending): string | null {
    if (p.swap !== undefined) return p.swap;
    const path = p.card.path;
    const run = this.run!;
    const cat = this.cat!;
    const cfg = this.cfg!;
    const plan = this.dayPlan;
    const isOpen = (p: string): boolean => cat.get(p)?.lex.intro === null;
    const waiting = [...run.ahead().filter((s) => s.intro).map((s) => s.path), ...(plan?.plan ?? []).filter((e) => e[1] === 'n').map((e) => e[0]), ...this.planned].filter(isOpen);
    const pick = (): string | null => pickFresh(cat, this.dayOf(), 1, { w: cfg.w, focus: cfg.focus, reserved: [...new Set(waiting)] })[0] ?? null;
    const to = pick() ?? (this.takeLate(cat) ? pick() : null);
    p.swap = to;
    // Auch in einer Extra-Runde („Noch 5“ vor der Pflicht) kann ein Wort des heutigen Plans drankommen.
    if (plan) {
      const next = swapEntry(plan, path, to);
      if (!next) return to;
      this.dayPlan = next;
    } else {
      if (!this.planned.includes(path)) return to;
      this.planned = this.planned.flatMap((x) => (x === path ? (to ?? []) : x));
    }
    const day = plan?.d ?? this.dayOf();
    this.chain = this.chain.then(async () => {
      try {
        await swapToday(this.env.deps.writer, day, path, to);
      } catch (err) {
        logError('vocab:swap-day', err, path);
      }
    });
    return to;
  }

  /** Vorfrage auf Englisch bestanden (nicht im Check)? */
  private isKnown(p: Pending): boolean {
    return this.kind !== 'check' && p.kind === 'probe' && p.card.mode !== 'probe' && p.result.lex.intro !== null;
  }

  /** Neue Karten, die ein zweiter Lauf erst nach dem Start dieser Runde angelegt hat, in den Bestand holen. */
  private takeLate(cat: Catalog): boolean {
    let any = false;
    for (const [path, doc] of this.env.live?.() ?? []) {
      if (this.docs.has(path)) continue;
      const it = this.itemOf(path, doc, this.docs.size, this.env.now());
      if (!it || !isNewLex(it.lex)) continue;
      cat.add(it);
      any = true;
    }
    return any;
  }

  /** Geplante Zeit dessen, was in dieser Runde noch ansteht (neues Wort = Einführung + Schritt A + B, sonst die Form). */
  private plannedLeftMs(): number {
    let ms = 0;
    for (const s of this.run?.ahead() ?? []) ms += s.intro ? newCostMs(this.med) : formMs(s.form, this.med);
    return ms;
  }

  /**
   * Echtes Tempo dieser Runde gegen den Plan (1 = wie geplant, 2 = doppelt so langsam), ab `PACE_MIN_CARDS` Karten; nie unter 1 (wer schneller
   * ist, bekommt nichts weggenommen) und höchstens `PACE_FACTOR_MAX`.
   */
  private paceFactor(): number {
    if (this.cardsDone < PACE_MIN_CARDS || this.plannedDoneMs <= 0) return 1;
    return Math.min(PACE_FACTOR_MAX, Math.max(1, this.activeMs / this.plannedDoneMs));
  }

  /**
   * Politur P2 (E3 „Wiederholungen zuerst“): Reicht die Wörter-Zeit voraussichtlich nicht für alles, was noch ansteht (geplante Zeit × echtes
   * Tempo der Runde), kommen erst die Wiederholungen und danach die neuen Wörter. Der Zeitdeckel nimmt dann am Ende neue Wörter weg (sie
   * bleiben neu und kommen morgen), nie fällige Wiederholungen. Einmal je Runde; nur in der Pflicht.
   */
  private holdFreshIfTight(): void {
    if (this.heldFresh || this.kind !== 'pflicht' || !this.dayPlan || !this.cfg || !this.run) return;
    const left = this.cfg.min * 60_000 - (this.priorMs + this.activeMs);
    if (this.plannedLeftMs() * this.paceFactor() <= left + HOLD_SLACK_MS) return;
    this.heldFresh = true;
    // Die Untergrenze neuer Wörter je Lerntag bleibt eingestreut (Prüfbefund BLOCKER 13.11.2026): nur was darüber hinausgeht, rückt nach hinten.
    const plan = this.dayPlan;
    const cat = this.cat;
    const introduced = plan.plan.filter((e) => e[1] === 'n' && cat?.get(e[0])?.lex.intro === plan.d).length;
    // Zwei neue bleiben eingestreut, der Rest kommt nach den Wiederholungen – sonst nähme der Zeitdeckel fällige Wiederholungen weg.
    const keep = (this.cfg.cnt ?? 0) > 0 ? MIN_NEW : Math.min(plan.fresh, NEW_LOW);
    this.run.holdFresh(Math.max(0, keep - introduced));
  }

  /** Wörter-Zeit um: Plan auf das Erledigte kürzen (Heute zeigt „erledigt“), Messwerte speichern, Abschluss zeigen. */
  private async capNow(): Promise<void> {
    // Nachgerückte Wörter erst speichern: gekürzt wird nur der Plan, den diese Runde kennt.
    await this.chain;
    const cat = this.cat;
    const plan = this.dayPlan;
    if (!cat || !plan) return;
    const day = plan.d;
    const isDone = (path: string, track: string): boolean => {
      const l = cat.get(path)?.lex;
      // Abgegebener eigener Satz, Urteil steht noch aus: getan ist er – sonst stünde er am Ende als „kommt morgen“ da und fiele aus dem Plan.
      return !!l && (track === 'n' ? l.intro === day : doneToday(l, day) || this.ownDay.has(path));
    };
    const dropped = plan.plan.filter((e) => !isDone(e[0], e[1])).length;
    this.capped = dropped;
    try {
      const next = await capToday(this.env.deps.writer, plan, isDone);
      if (next) this.dayPlan = next;
    } catch (err) {
      logError('vocab:cap-day', err);
    }
    this.set(this.doneView());
  }

  private doneView(): LearnView {
    const { fresh, review, extra } = this.tally;
    // Ein neues Wort zählt nur als neu, auch wenn es heute schon seine Lernschritte hatte; eine Wiederholung zählt nicht zusätzlich als Übung.
    const rev = [...review].filter((x) => !fresh.has(x));
    return { k: 'done', n: this.n, fresh: fresh.size, review: rev.length, extra: [...extra].filter((x) => !fresh.has(x) && !review.has(x)).length, sum: this.summary(), capped: this.capped };
  }

  private head(path: string): string {
    const doc = this.docs.get(path);
    return doc ? headOf(path, doc) : '';
  }

  /** Abschluss-Übersicht aus dem Bestand im Speicher (schon nachgeführt); „Morgen“ rechnet der Planer, gespeichert wird nichts. */
  private summary(): DoneSummary | null {
    const cat = this.cat;
    const cfg = this.cfg;
    if (!cat || !cfg || this.n === 0) return null;
    const nowMs = this.env.now();
    const today = dayKey(nowMs);
    const fresh = this.tally.fresh;
    const learned = [...fresh].map((p) => this.head(p)).filter(Boolean);
    let upN = 0;
    let best: { w: string; lv: number; produce: boolean } | null = null;
    for (const [path, lv0] of this.lv0) {
      const lv = cat.get(path)?.lex.lv ?? lv0;
      if (fresh.has(path) || this.known.has(path) || lv <= lv0) continue;
      upN++;
      const produce = groupOf(lv) === 'produce' && groupOf(lv0) !== 'produce';
      if (!best || (produce && !best.produce) || (produce === best.produce && lv > best.lv)) best = { w: this.head(path), lv, produce };
    }
    const slipList: { w: string; day: string }[] = [];
    for (const path of this.slips) {
      const lex = cat.get(path)?.lex;
      if (!lex) continue;
      const at = Math.min(lex.u.due, lex.b?.due ?? Infinity);
      const d = dayKey(at);
      slipList.push({ w: this.head(path), day: d <= today ? addDays(today, 1) : d });
    }
    slipList.sort((a, b) => a.day.localeCompare(b.day) || a.w.localeCompare(b.w));
    let tomorrow: DoneSummary['tomorrow'] = null;
    try {
      const t = buildDayPlan(cat, dayStartOf(addDays(today, 1)) + 3_600_000, cfg, this.med).plan;
      tomorrow = { min: Math.max(1, Math.round(t.min)), due: t.due + t.ahead, fresh: t.fresh };
    } catch (err) {
      logError('vocab:done-tomorrow', err);
    }
    return {
      min: Math.max(1, Math.round(this.activeMs / 60_000)),
      duty: this.kind === 'pflicht',
      learned: learned.slice(0, LIST_MAX),
      known: [...this.known].map((p) => this.head(p)).filter(Boolean).slice(0, this.kind === 'check' ? CHECK_SIZE : LIST_MAX),
      up: { n: upN, w: best?.w ?? null, lv: best?.lv ?? 0, produce: best?.produce ?? false },
      slips: { n: slipList.length, list: slipList.slice(0, SLIP_MAX), days: slipList.reduce<Record<string, number>>((m, x) => ({ ...m, [x.day]: (m[x.day] ?? 0) + 1 }), {}) },
      tomorrow,
      today,
      ...(this.kind === 'check'
        ? {
            check: {
              n: this.n,
              known: this.known.size,
              // Auf Dauer (domain/day.ts `newTarget` ohne den Anlauf der ersten Tage): lieber eins zu wenig versprochen.
              perDay: Math.max(1, Math.min(cfg.newPerDay - OTHERS_PER_DAY, newTarget(cfg.min))),
              list: [...this.missed]
                .sort((a, b) => Number(a.slow) - Number(b.slow))
                .map((x) => {
                  const de = this.docs.get(x.path)?.de;
                  return { w: this.head(x.path), de: typeof de === 'string' ? de : '', slow: x.slow };
                }),
            },
          }
        : {}),
    };
  }

  /**
   * Rundenende einmal melden: beim Abschluss (`partial = false`) oder beim Verlassen mitten in der Runde (`partial = true`).
   * `null`, wenn schon gemeldet, die Runde nie lief oder (beim Verlassen) noch keine Karte beantwortet ist.
   */
  report(partial: boolean): RoundReport | null {
    if (this.reported || !this.day || !this.run) return null;
    if (partial && this.n < 1) return null;
    this.reported = true;
    return { kind: this.kind, day: this.day, n: this.n, right: this.right, activeMs: this.activeMs, partial };
  }

  /** Empfänger des Rundenendes (Heute, Serie); die Oberfläche setzt ihn. */
  onEnd(fn: ((r: RoundReport) => void) | null): void {
    this.endFn = fn;
  }

  /** Rundenende melden (höchstens einmal, siehe `report`) und an den Empfänger geben. */
  end(partial: boolean): void {
    this.flushMissed();
    this.flushHealth();
    const r = this.report(partial);
    if (!r || !this.endFn) return;
    try {
      this.endFn(r);
    } catch (err) {
      logError('vocab:round-end', err);
    }
  }

  /**
   * Beim Verlassen (Bildschirmwechsel, `pagehide`, `visibilitychange`): offene Antwort sofort buchen, ohne weiterzugehen. `abort = false`
   * (nur im Hintergrund): eine laufende Prüfung durch Claude läuft weiter.
   */
  leave(abort = true): Promise<void> {
    const v = this.view;
    if (v.k === 'use') {
      // Ein gezeigtes Urteil und „Später prüfen lassen“ werden gebucht; eine laufende Prüfung bricht beim Bildschirmwechsel ab (A6 Nr. 2).
      if (v.st.s === 'judged' || (v.st.s === 'self' && v.st.later)) this.bookUse(v);
      else if (abort) this.useCtl?.abort();
    }
    if (abort) this.freeOwn();
    if (this.pending) {
      if (this.kind === 'check') this.bookCheck(this.pending);
      else this.book(this.pending);
      if (this.isKnown(this.pending)) this.swapKnown(this.pending);
    }
    this.flushMissed();
    this.flushHealth();
    return this.chain;
  }

  /** Alle Buchungen abgeschlossen (für Tests und den Abschluss). */
  settled(): Promise<void> {
    return this.chain;
  }

  private book(p: Pending): void {
    if (p.committed) return;
    p.committed = true;
    const cat = this.cat!;
    const cfg = this.cfg!;
    // Bestand im Speicher sofort nachführen (die Runde plant mit dem neuen Stand); geschrieben wird dahinter, der Reihe nach.
    if (p.result.lex !== p.before) cat.set(p.card.path, p.result.lex);
    // Mehrere Bedeutungen (S2): zuletzt gefragte Bedeutung auch im Speicher (store.ts `lastAsked`).
    if (p.kind === 'answer' && p.a.mi !== undefined) {
      const doc = this.docs.get(p.card.path);
      if (doc && doc.mlq !== p.a.mi) this.docs.set(p.card.path, { ...doc, mlq: p.a.mi });
    }
    const draft: Draft = { v: 1, kind: p.kind, path: p.card.path, planned: p.task.planned, a: p.a };
    writeDrafts(this.env.drafts, [...readDrafts(this.env.drafts), draft]);
    const deps = this.env.deps;
    const opts = { cfg, cat, med: this.med, planned: p.task.planned };
    this.chain = this.chain.then(async () => {
      try {
        if (p.kind === 'intro') await writeIntro(deps, draft.path, draft.a, cat);
        else if (p.kind === 'probe') await writeProbe(deps, draft.path, draft.a, opts);
        else await writeAnswer(deps, draft.path, draft.a, opts);
        writeDrafts(
          this.env.drafts,
          readDrafts(this.env.drafts).filter((d) => !(d.path === draft.path && d.a.t === draft.a.t && d.kind === draft.kind)),
        );
      } catch (err) {
        // Der Entwurf bleibt im Browser und wird beim nächsten Start nachgebucht.
        logError('vocab:book', err, draft.path);
      }
    });
  }
}
