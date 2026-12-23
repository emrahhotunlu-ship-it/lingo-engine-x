import type { C1Item, C1Kind } from '../c1x/types';
import type { TaskWhy } from '../explain/types';
import type { Grade, Lang } from '../srs/types';

// Gemeinsame Typen von Phase 2 (docs/phase2-plan.md §10.1, S0a). Nur der Lead ändert diese
// Datei; die Pakete A, B, C, D und E bauen darauf auf.

export type Ctx = 'rev' | 'duty' | 'xtra';
export type LearnAct = 'lesson' | 'gram' | 'dictate' | 'cloze' | 'order' | 'sprint';
export type ChannelId = 'gram' | 'vocab' | 'sprint' | 'dictate' | 'cloze' | 'order' | 'listen' | 'read' | 'write' | 'speak' | 'discover';
export type ExecChannel = 'gram' | 'vocab' | 'sprint' | 'dictate' | 'cloze' | 'order';
/** `order` nur noch in gespeicherten Plänen (seit „Sag es“ freiwillig); `say` = „Sag es“ (Lernberatung V1/V2). */
export type DutyChannel = 'gram' | 'cloze' | 'order' | 'say';
export type Verdict = 'correct' | 'near' | 'wrong';
/** `meaning`, `find` und `kwt` sind Aufgabenarten von Lernplattform 2.0 (docs/umbau/lernplattform-2.md §4.7). */
export type GrammarTaskType = 'mc' | 'gap' | 'transform' | 'correct' | 'meaning' | 'find' | 'kwt';
export type TaskSrc = 'seed' | 'daily' | 'pool' | 'lesson' | 'ai' | 'review';

export type GrammarTask = {
  /** Schlüssel der alten App (`legacyTaskKey(prompt)`), Grundlage von `seen` und Pool-Abgleich. */
  key: string;
  topic: string;
  type: GrammarTaskType;
  prompt: string;
  answer: string;
  accepted: string[];
  /** Richtig, aber ein anderes Muster als das geübte (z. B. `had` statt `used to have`): „Auch richtig“, zählt nie als Fehler, aber auch nicht als Beleg für das Muster. */
  alt?: string[];
  /** Ziel der Aufgabe in einem Satz (nur „Fehler finden“), ohne die Lösung zu verraten. */
  goal?: { de: string; en: string };
  options: string[] | null;
  hint: string | null;
  expl: { de: string | null; en: string | null };
  src: TaskSrc;
  /** Herkunft, z. B. `daily/2026-09-27` oder `lesson/l07`. */
  ref: string | null;
  /** Zeitstempel des Fehlereintrags, wenn die Aufgabe eine Fehler-Wiederholung ist. */
  errorT: number | null;
  /** Muster-Kennung (Lernplattform 2.0 §3.1). */
  pat?: string | null;
  /** Aufgabengenaue Begründung (Lernplattform 2.0 §3.1). */
  why?: TaskWhy | null;
  /** Zusatzdaten der neuen Aufgabenarten `kwt`, `find` und `meaning` (Lernplattform 2.0 §3.4); `prompt` trägt dort den Rahmensatz, den Satz bzw. Satz a. */
  x?: TaskExtra;
  /** Aufgabe des Aufgabensystems c1x (Lernplattform 3.0 §3.2): der Rahmen zeigt dann `<C1Item/>`; die alten Felder bleiben die Wahrheit für `seen`, Fehlersätze und Protokoll. */
  c1?: C1Item;
  /** Platz, für den `selectRound` die Aufgabe gewählt hat (Tutor-Engine v3 S2, „Warum diese Aufgabe?“); nur in der Runde, nie gespeichert. */
  slot?: TaskSlot;
  /** Großpaket G4: eigener Fehlersatz aus `app/repair` (Kennung des Eintrags). Die Antwort gehört in `app/repair` (Boxen 1/3/9), nie in `grammar/<thema>`. */
  rep?: string;
  /**
   * Fokus-Thema (Politur P3): Stufe (1 Verstehen … 4 Mischen), für die die Aufgabe im Fokus-Teil der Runde gewählt wurde. Nur solche Antworten
   * bewegen den Lauf (`grammar/<thema>.fo`, `domain/grammar/focus.ts`). Nur in der Runde, nie in Pool oder Protokoll gespeichert.
   */
  fo?: 1 | 2 | 3 | 4;
  /** Fokus-Runde: Aufwärm-Aufgabe vorn (fällige Wiederholung eines früheren Themas oder eigener Fehlersatz). Nur in der Runde. */
  warm?: true;
  /** Leichtere Aufgabe direkt nach „Verstehe ich nicht“: richtig zählt nur mit Hilfe. Nur in der Runde. */
  soft?: true;
  /** Fokus-Runde, Stufe „Umformen“: die erste Umformung mit Bausteinen statt getippt (auf jedem Gerät). Nur in der Runde. */
  ease?: 'tiles';
};

/**
 * Auswahlgrund einer Aufgabe in der Runde (Fehlersätze erkennt man an `errorT`): `intro` neuer Schritt des Tages · `chapter` aktuelles Kapitel ·
 * `focus` Wochen- bzw. Tagesfokus · `need` größter Übungsbedarf (`rankTopics`, Fehler-Radar) · `family` leicht verwechselbares Nachbarthema ·
 * `chosen` selbst gewählt (Thema, Muster) · `mix` Wiederholung, damit nichts einrostet.
 */
export type TaskSlot = 'intro' | 'chapter' | 'focus' | 'need' | 'family' | 'chosen' | 'mix';

/** `kwt`: Ausgangssatz, Schlüsselwort (Großbuchstaben), erlaubte Wortzahl in der Lücke. `find`: Wortbereich des Fehlers (`null` = fehlerfrei) und der ganze richtige Satz. `meaning`: Satz a und b, Frage. */
export type TaskExtra =
  | { kind: 'kwt'; from: string; key: string; words: [number, number] }
  | { kind: 'find'; err: [number, number] | null; fixed: string | null; errAlt?: readonly FindAlt[] }
  | { kind: 'meaning'; a: string; b: string; q: { de: string; en: string } };

/** „Fehler finden“: andere gültige Korrektur an einer anderen Stelle (Tutor-Engine v3 §3.2, `errAlt`). Wortbereich einschließlich, 0-basiert. */
export type FindAlt = { err: [number, number]; answer: string; accepted: readonly string[]; why: { de: string; en: string } };

export type Help = { level: 0 | 1 | 2; replays?: number };
export type WordOp = { op: 'eq' | 'typo' | 'sub' | 'ins' | 'del'; given?: string; expected?: string };
export type GrammarCheck = {
  verdict: Verdict;
  kind?: 'typo' | 'uk' | 'contraction' | 'alt' | 'other' | 'form' | 'key' | 'words';
  /** US-Form als Hinweis, wenn britisch geantwortet wurde (A7.3). */
  us?: string;
  ops: WordOp[];
  /** Lokal abgelehnt, frei formuliert und lang genug: das KI-Urteil darf gefragt werden (D13). */
  needsJudge: boolean;
};
export type Timing = { submitMs: number; firstKeyMs?: number; units?: number; replays?: number };

export type GrammarAnswer = {
  kind: 'g';
  t: number;
  day: string;
  lang: Lang;
  ctx: Ctx;
  task: GrammarTask;
  given: string;
  dontKnow: boolean;
  /** UX-Neuanfang D: Aufgabe gemeldet, bevor die Antwort gebucht war – sie zählt nicht (nie gespeichert, nicht in der Runde). Nur im Speicher. */
  void?: true;
  /** G8 (LS-B2): im Themen-Test gemeldet – gespeichert wie jede Antwort, zählt aber nicht fürs Testergebnis. Nur im Speicher. */
  xt?: true;
  verdict: Verdict;
  grade: Grade;
  ms: number;
  help: Help;
  judged: 'local' | 'ai' | 'noai';
  /** Einspruch „Ich lag richtig" (M4): als richtig gewertet, höchstens „Gut", im Log `override:true`. */
  override?: boolean;
  /** „Auch richtig“ (Art `other`): grammatisch richtig, aber nicht das geübte Muster. Richtig gewertet, kein Fehler, aber kein Beleg für das Muster (kein BKT-Schritt, kein `pats`). */
  alt?: boolean;
  /**
   * Satzkorrektur (Emrah 01.12.2026, Option A): Zielfehler richtig verbessert, Abweichung nur woanders, ohne Ja von Claude. Bleibt falsch gewertet,
   * aber ohne BKT-Schritt, ohne Musterbeleg (`pats`, `recent`) und ohne Fehlersatz zum Zielfehler – die Abweichung wird nur angezeigt.
   */
  aside?: true;
  /** „Verstehe ich nicht“ vor der Antwort und falsch: nicht gewertet (kein Fehler, keine Ergebniszeile). Nur im Speicher. */
  lost?: true;
  /** Lücke mit Stütze (Platzhalter oder Anfangsbuchstabe sichtbar): zählt beim Muster nie als „ohne Hilfe“ (Offensive O4 Punkt 8). Nur im Speicher. */
  sup?: true;
  /** Erster, falscher Versuch vor dem Hinweis (Selbstkorrektur): zählt für Beherrschung und Fehler als falsch. */
  firstWrong?: string;
  /** Eingabeprofil der Runde: Touch oder Tastatur (Lernplattform 2.0 §3.1). */
  dev?: 't' | 'k';
  /** Letzte Antwort des Vortests (§5.3): trägt das Ergebnis beider Aufgaben; der Schreibweg legt daraus `vt` im Thema an. */
  vt?: { ok: boolean; pats: string[] };
  /** Kapitel-Arbeit (K4): letzte Antwort eines Themen-Tests, trägt das Ergebnis (richtig, gestellt); der Schreibweg legt daraus `tt` im Thema an. */
  tt?: { c: number; n: number; /** Schwache Muster des Tests (falsch oder mit Hilfe), → `tt.w`. */ w?: string[] };
  /** c1x (Lernplattform 3.0 §3.4): Punkte `[erreicht, möglich]`. Gebucht wird `ok` nur bei voller Punktzahl; „1 von 2“ ist „Fast“. */
  pts?: [number, number];
  /** Art der c1x-Aufgabe. */
  c1k?: C1Kind;
  /** Der urteilstragende Anteil wurde getippt (freier Abruf). Auswahl und Bausteine allein nie: sie setzen das Hilfe-Bit der Muster. */
  free?: boolean;
  /** Antwort aus einer Tempo-Runde: im Protokoll `tp: true`, zählt nicht für K6 (P44-Nachbesserung). */
  tempo?: boolean;
  /**
   * M0 (docs/umbau/module/plan.md, Nachträge architect/learning-scientist): Herkunft aus einem freiwilligen Bereich – Tempo-Runde bzw. eine
   * Runde einer c1x-Art (kwt/err/wf) aus Praxis. Wirkung in `grammarWrite`: höchstens EINE BKT-Wirkung je Thema und Lerntag (`grammar/<t>.xd`),
   * nur bei freier Produktion (`free`); sonst kein BKT-Schritt, alles andere wie bisher. Nur im Speicher, nie im Protokoll.
   */
  ext?: 'tempo' | 'c1x';
  /** M0 Tempo: die Antwort kam nach Ablauf der Zielzeit (falsch → kein BKT-Schritt; schnelle Fehler legen keinen Fehlersatz an). Nur im Speicher. */
  late?: true;
  /** Korrekturrunde P3 (Punkt 4, LS3): geprüft, aber nicht mit „Weiter“ bestätigt – beim Verlassen gebucht. Im Protokoll `left: true`. */
  left?: true;
  /** Zweite Sicht einer schon gesehenen Aufgabe: hebt BKT nie, setzt das Bit „ohne Hilfe“ nicht. */
  again?: boolean;
  /** Zahl der Wahlmöglichkeiten für die Ratekorrektur im BKT (z. B. `pair` = 6, `err` Fundort = Wortzahl); sonst aus der Aufgabenart. */
  nOpt?: number;
  /**
   * Urteil der Tutor-Engine (v3 §3.2), nur ergänzend: `v` c/a/n/w/u (richtig, auch richtig, fast, falsch, unsicher), `h` Ursache (≤ 12 Zeichen),
   * `vs` Gegenmuster (≤ 40, nur bei sicherer Diagnose). Landet im Log-Eintrag derselben Schreibaktion und als `h` im Fehlersatz.
   */
  tj?: { v: 'c' | 'a' | 'n' | 'w' | 'u'; h?: string; vs?: string };
  /** Gelernte Antwort für `grammar/<topic>.fitAlt` (Claudes Ja `ai`, Emrahs Einspruch `me`), im selben Schreibweg wie die Antwort. */
  fit?: { by: 'ai' | 'me'; pv: string; /** Die gemerkte Antwort, falls sie nicht `given` ist (Zielform-Zweitversuch). */ a?: string };
};

/** Quellen: g Grammatik, s Sprint, w Schreiben, v Vokabeln (alte App); k Sprechen, b Business (Phase 3). */
/** Quellen der alten App: g Grammatik/Preply, w Schreiben, r Lesen, v Vokabeln, s Sprint; k Sprechen, b Business. */
export type RadarEvent = { c: string; s: 'g' | 's' | 'w' | 'r' | 'v' | 'k' | 'b'; t: number; q: string; g: string; a: string };

export type DrillAnswer = {
  kind: 'x';
  t: number;
  day: string;
  lang: Lang;
  ctx: Ctx;
  type: 'dictate' | 'cloze' | 'order' | 'lesson-q';
  q: string;
  given: string;
  ans: string;
  verdict: Verdict;
  grade: Grade;
  ms: number;
  lesson?: string;
  radar?: RadarEvent;
  /** Einspruch „Ich lag richtig" (M4). */
  override?: boolean;
  /** Eingabeprofil der Runde: Touch oder Tastatur (Lernplattform 2.0 §3.1). */
  dev?: 't' | 'k';
};

export type SprintEntry = { t: number; score: number; ok: number; n: number; avgMs: number; combo: number };

export type LearnRoundEnd = {
  day: string;
  act: LearnAct;
  ctx: Ctx;
  partial: boolean;
  n: number;
  right: number;
  activeMs: number;
  sprint?: SprintEntry;
  lessonAi?: boolean;
};

export type LessonDone = { lid: string; day: string; t: number; n: number; ok: number };

export type LessonMeta = {
  id: string;
  unit: string;
  kind: string;
  grammar: string;
  level: string;
  de: string;
  en: string;
  cando_de: string;
  cando_en: string;
  situation: string;
  words: Array<[en: string, de: string]>;
};

export type LessonContent = {
  words: Array<{ en: string; de: string; pos: string; def: string; ex: string }>;
  dialogue: { title: string; lines: Array<{ sp: string; en: string; de: string }> };
  /** Bereits in der Oberflächensprache aufgelöst. */
  questions: Array<{ q: string; options: string[]; answer: string }>;
  tasks: GrammarTask[];
  output: { de: string; en: string; mustUse: string[] } | null;
  source: 'db' | 'ai' | 'base';
};

export type GrammarItemProps = { task: GrammarTask; ctx: Ctx; p: number; onDone(a: GrammarAnswer): void };

/** Aufzeichnung (implementiert in features/progress/persist.ts, genutzt von B, C, D). */
export interface LearnRecorder {
  /** grammar/<topic> sofort + Log/Zähler/Radar in den Puffer. */
  grammar(a: GrammarAnswer): Promise<boolean>;
  /** Puffer (Sprint-Antworten nicht). */
  drill(a: DrillAnswer): void;
  radar(e: readonly RadarEvent[]): void;
  /** act, Minuten, sprints; sofort speichern. */
  roundEnd(r: LearnRoundEnd): Promise<boolean>;
  /** app/course im Sammel-Stapel, sofort. */
  lessonDone(d: LessonDone): Promise<boolean>;
}
