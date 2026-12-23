import { levelRank, type AssessRead, type Confidence, type Level } from '../../assessment/types';
import { nextAssessDay } from '../../assessment/due';
import { daysBetween } from '../../date';
import type { OwnSentence, WritingStats } from './sentences';
import { nextSafe, type WordUnit } from './words';

// Paket O6 „Weg zu C1“: eine Niveau-Aussage mit Belegen und drei Bausteine (Grammatik, Wendungen, freies Schreiben). Rein. Keine Prozentzahl „x % C1“.
// Die Stufe kommt aus Claudes Einschätzung (`app/assess`), wird hier aber beruhigt: Sie gilt erst, wenn zwei Einschätzungen nacheinander sie nennen.

export type LevelStatement = {
  /** Die geltende Stufe, `null` ohne Einschätzung. */
  level: Level | null;
  /** Seit diesem Tag gilt sie ohne Unterbrechung. */
  since: string | null;
  /** Mindestens zwei Einschätzungen nacheinander gleich, mit `CONFIRM_DAYS` Abstand. */
  stable: boolean;
  /** Es gibt erst eine einzige Einschätzung. */
  first: boolean;
  /** Die neueste Einschätzung sagt etwas anderes, ist aber noch nicht bestätigt. */
  pending: Level | null;
  /** Wie gut belegt: die schwächere der beiden Seiten Wörter und Grammatik. */
  confidence: Confidence;
  /** Tag der letzten Einschätzung und nächster fester Termin (1. und 15.). */
  day: string | null;
  next: string;
  /** Was für C1 noch fehlt (Claudes Worte, nur in der Oberflächensprache), höchstens zwei. */
  gaps: string[];
};

/** So viele Tage liegen zwischen zwei Einschätzungen, damit die zweite die erste bestätigt: Zwei Läufe kurz nacheinander sehen dieselben Antworten. */
export const CONFIRM_DAYS = 10;

const CONF: readonly Confidence[] = ['thin', 'fair', 'good'];

export function levelStatement(a: AssessRead | null, lang: 'de' | 'en', today: string): LevelStatement {
  const next = nextAssessDay(today, a);
  const empty: LevelStatement = { level: null, since: null, stable: false, first: false, pending: null, confidence: 'thin', day: null, next, gaps: [] };
  if (!a) return empty;
  const byDay = new Map<string, Level>();
  for (const h of a.hist) if (h.cefr && levelRank(h.cefr) >= 0) byDay.set(h.d, h.cefr);
  if (a.d && a.data.cefr) byDay.set(a.d, a.data.cefr);
  const rows = [...byDay].sort((x, y) => (x[0] < y[0] ? -1 : 1));
  if (!rows.length) return { ...empty, day: a.d };
  let level = rows[0]![1];
  let since = rows[0]![0];
  let from = since;
  let stable = false;
  let pending = null as { l: Level; d: string } | null;
  for (const [d, l] of rows.slice(1)) {
    if (l === level) {
      // Nach einem Ausreißer beginnt die Zählung neu: „stabil“ heißt zweimal nacheinander gleich.
      if (pending) {
        from = d;
        stable = false;
      } else stable ||= daysBetween(from, d) >= CONFIRM_DAYS;
      pending = null;
    } else if (pending?.l === l) {
      if (daysBetween(pending.d, d) < CONFIRM_DAYS) continue;
      level = l;
      since = pending.d;
      from = pending.d;
      stable = true;
      pending = null;
    } else pending = { l, d };
  }
  const dims = a.data.dims.filter((d) => d.id === 'grammar' || d.id === 'vocabulary');
  const confidence = dims.length ? CONF[Math.min(...dims.map((d) => CONF.indexOf(d.confidence)))]! : 'thin';
  return { level, since, stable, first: rows.length === 1, pending: pending?.l ?? null, confidence, day: a.d, next, gaps: a.lang === lang ? a.data.c1gap.slice(0, 2) : [] };
}

export type BlockState = 'done' | 'growing' | 'open' | 'few';
export type PathBlock =
  | { id: 'grammar'; state: BlockState; safe: number; total: number; next: string | null; /** Thema und Muster des nächsten Schritts: der Knopf übt genau dieses Muster. */ topic: string | null; pat: string | null; proof: OwnSentence | null }
  | { id: 'phrases'; state: BlockState; safe: number; total: number; next: string | null; /** Wortseite der nächsten Wendung. */ path: string | null; proof: OwnSentence | null }
  | { id: 'writing'; state: BlockState; clean: number; n: number; proof: OwnSentence | null };

/** Grammatik gilt als geschafft, wenn 80 % der Bausteine des C1-Programms sicher sind (dieselbe Schwelle wie K1). */
export const GRAMMAR_DONE = 0.8;
/** Schreiben: drei von vier Texten ohne Fehler, bei mindestens 8 geprüften in 28 Tagen. */
export const WRITING_DONE = 0.75;
export const WRITING_MIN = 8;
export const WRITING_DAYS = 28;
/** … darunter mindestens so viele ganze Texte: Kurze Sätze mit vorgegebenem Wort belegen noch kein Schreiben auf C1. */
export const WRITING_TEXTS = 3;
/** „Wächst“ erst bei mindestens 3 fehlerfreien Texten und 10 Punkten mehr als in den 28 Tagen davor (ein einzelner Satz ist kein Trend). */
export const WRITING_GROW_MIN = 3;
export const WRITING_GROW = 0.1;

export function pathBlocks(i: {
  grammar: { safe: number; total: number; newSafe: number; practiced: boolean; next: string | null; topic: string | null; pat: string | null };
  units: readonly WordUnit[];
  phraseDelta: number | null;
  sentences: readonly OwnSentence[];
  writing: WritingStats;
  writingBefore: WritingStats;
}): PathBlock[] {
  const g = i.grammar;
  const phrases = i.units.filter((u) => u.phrase);
  const pSafe = phrases.filter((u) => u.tier === 'safe').length;
  const learned = phrases.filter((u) => u.tier !== 'new');
  // Nächster Schritt: die fast sichere Wendung, die am frühesten dran ist.
  const nextPhrase = nextSafe(phrases)[0];
  const phraseHeads = new Set(phrases.map((u) => u.head.toLowerCase()));
  const share = (w: WritingStats): number => (w.n ? w.clean / w.n : 0);
  const used = new Set<string>();
  const pick = (ok: (s: OwnSentence) => boolean): OwnSentence | null => {
    const s = i.sentences.find((x) => !used.has(x.id) && ok(x)) ?? null;
    if (s) used.add(s.id);
    return s;
  };
  // Jeder Satz steht höchstens einmal (Kap. 15): Schreiben bekommt den fehlerfreien, dann Wendungen, dann Grammatik.
  const pWrite = pick((s) => s.quality === 'clean');
  const pPhrase = pick((s) => phraseHeads.has(s.word.toLowerCase()));
  const pGram = pick((s) => !!s.pat);
  return [
    {
      id: 'grammar',
      state: !g.practiced ? 'few' : g.safe >= g.total * GRAMMAR_DONE ? 'done' : g.newSafe >= 2 ? 'growing' : 'open',
      safe: g.safe,
      total: g.total,
      next: g.next,
      topic: g.topic,
      pat: g.pat,
      proof: pGram,
    },
    {
      id: 'phrases',
      state: learned.length < 5 ? 'few' : (i.phraseDelta ?? 0) > 0 ? 'growing' : 'open',
      safe: pSafe,
      total: learned.length,
      next: nextPhrase?.head ?? null,
      path: nextPhrase?.path ?? null,
      proof: pPhrase,
    },
    {
      id: 'writing',
      state: i.writing.n < WRITING_MIN ? 'few' : share(i.writing) >= WRITING_DONE && i.writing.texts >= WRITING_TEXTS ? 'done' : i.writingBefore.n >= WRITING_MIN && i.writing.clean >= WRITING_GROW_MIN && share(i.writing) >= share(i.writingBefore) + WRITING_GROW ? 'growing' : 'open',
      clean: i.writing.clean,
      n: i.writing.n,
      proof: pWrite,
    },
  ];
}
