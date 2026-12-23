import { hash32, mulberry32, shuffle } from '../random';
import { alignWords } from '../answer/align';
import { checkTyped } from '../answer/check';
import { normalize } from '../answer/normalize';
import { wordTypo } from '../grammar/check';
import { locate } from '../srs/context';
import type { GrammarAnswer, GrammarTask } from '../learn/types';
import type { Lesson, LessonCorrection, LessonOwn } from './types';
import { GAP, plain, wordGate } from './verify';

// Aufgaben der Stunden-Runde (O5): Korrekturen → Satz selbst verbessern, Übungen der Lehrkraft und neue Wendungen → Lücke im ganzen Satz,
// Themen → geprüfte Grammatik-Aufgaben, zum Schluss eigene Sätze. Was richtig war (`done[id] = 1`), kommt nicht noch einmal.

export type GapStep = {
  kind: 'gap';
  id: string;
  src: 'exercise' | 'word';
  /** Satz mit `___`. */
  s: string;
  a: string;
  accept: string[];
  /** Deutsche Bedeutung des Gesuchten (steht immer da: sonst wären mehrere Wörter richtig). */
  de: string;
  /** Übersetzung des ganzen Satzes bzw. Begründung, erst nach dem Prüfen. */
  after: string;
  /** Grundform für die Prüfung („andere Form desselben Worts“). */
  lemma: string;
  /** Vorgegebenes Wort, dessen Form gesucht ist. */
  base?: string;
  /** Wortkasten der Übung (gemischt), leer bei Wendungen. */
  bank: string[];
  ai: boolean;
};
export type LessonStep =
  | { kind: 'fix'; id: string; c: LessonCorrection }
  | GapStep
  | { kind: 'gram'; id: string; task: GrammarTask }
  | { kind: 'own'; id: string; o: LessonOwn };

export const LIMITS = { fix: 5, gap: 8, word: 6, gram: 3, own: 2 } as const;
/** Ohne Übung und ohne Korrektur (reine Wortliste) trägt die Runde mehr Wendungen. */
const WORDS_ALONE = 10;

/** Alle Aufgaben der Stunde ohne Grammatik (die wählt `features/lesson` aus dem geprüften Bestand). */
export function lessonSteps(l: Lesson, first: readonly number[] = []): LessonStep[] {
  const out: LessonStep[] = [];
  const order = [...first, ...l.corrections.map((_, i) => i).filter((i) => !first.includes(i))];
  for (const i of order) {
    const c = l.corrections[i];
    if (c && !c.style && plain(c.wrong) !== plain(c.right)) out.push({ kind: 'fix', id: `c${i}`, c });
  }
  const gaps = l.gaps ?? [];
  const bank = shuffle([...new Set(gaps.filter((g) => !g.opts).map((g) => g.a))], mulberry32(hash32(l.id)));
  gaps.forEach((g, i) => out.push({ kind: 'gap', id: `g${i}`, src: 'exercise', s: g.s, a: g.a, accept: g.accept, de: g.de, after: g.why, lemma: g.base ?? g.a, ...(g.base ? { base: g.base } : {}), bank: g.opts ?? (bank.length > 2 ? bank : []), ai: !!g.ai }));
  const covered = gaps.map((g) => g.s.replace(GAP, g.a));
  l.words.forEach((w, i) => {
    // Schon in einer Übung der Lehrkraft geübt: nicht doppelt.
    if (wordGate(w) === 'no_example' || covered.some((s) => locate(s, w.en))) return;
    const hit = locate(w.ex, w.en);
    if (!hit) return;
    const a = w.ex.slice(hit.start, hit.end);
    out.push({ kind: 'gap', id: `w${i}`, src: 'word', s: `${w.ex.slice(0, hit.start)}${GAP}${w.ex.slice(hit.end)}`, a, accept: [], de: w.de, after: w.exDe ?? '', lemma: w.en, bank: [], ai: false });
  });
  // Natürlichere Fassung: frei umformulieren mit der Wendung der Lehrkraft (die Lösung wortgenau zu erraten wäre unfair).
  l.corrections.forEach((c, i) => {
    if (c.style) out.push({ kind: 'own', id: `c${i}`, o: { q: `Say this more naturally: “${c.wrong}”`, de: '', target: c.key ?? '', model: { from: c.wrong, text: c.right, why: c.why } } });
  });
  (l.own ?? []).forEach((o, i) => out.push({ kind: 'own', id: `o${i}`, o }));
  return out;
}

/** Grammatik-Antwort in der Runde: richtig oder falsch; `null` = zählt nicht (gemeldet, oder „Verstehe ich nicht“ und dann falsch). */
export const gramResult = (a: Pick<GrammarAnswer, 'verdict' | 'dontKnow' | 'lost' | 'void'>): boolean | null => (a.void || a.lost ? null : a.verdict !== 'wrong' && !a.dontKnow);

const doneOf = (l: Lesson, id: string): boolean => l.done?.[id] === 1;

/** Offene Aufgaben der ganzen Stunde (Zahl auf der Karte). */
export const openSteps = (l: Lesson): LessonStep[] => lessonSteps(l).filter((s) => !doneOf(l, s.id));

/** Eine Runde: höchstens rund 10 Minuten, feste Reihenfolge, eigene Sätze am Ende (mit den gerade geübten Wendungen im Kopf). */
export function buildRound(l: Lesson, o: { first?: readonly number[]; gram?: readonly GrammarTask[]; ai: boolean }): LessonStep[] {
  const open = lessonSteps(l, o.first).filter((s) => !doneOf(l, s.id));
  const take = (f: (s: LessonStep) => boolean, n: number): LessonStep[] => open.filter(f).slice(0, n);
  const fix = take((s) => s.kind === 'fix', LIMITS.fix);
  const gap = take((s) => s.kind === 'gap' && s.src === 'exercise', LIMITS.gap);
  const word = take((s) => s.kind === 'gap' && s.src === 'word', fix.length || gap.length ? LIMITS.word : WORDS_ALONE);
  const gram: LessonStep[] = (o.gram ?? []).slice(0, LIMITS.gram).map((task) => ({ kind: 'gram', id: `t:${task.key}`, task }));
  const own = o.ai ? take((s) => s.kind === 'own', LIMITS.own) : [];
  const main = [...fix, ...gap, ...word];
  // Grammatik liegt nur bei, solange die Stunde selbst noch Aufgaben hat (erledigt heißt erledigt).
  return main.length || own.length ? [...main, ...gram, ...own] : [];
}

/**
 * Getippte Lücke bewerten. Ein Tippfehler zählt nur, wenn jedes abweichende Wort für sich einer ist: „interested on“, „manage“ statt „managed“ und
 * das andere Wort aus dem Wortkasten („affect“/„effect“) sind echte Fehler, auch wenn nur ein Buchstabe fehlt.
 */
export function checkGapAnswer(step: Pick<GapStep, 'a' | 'accept' | 'lemma' | 'bank'>, given: string): 'ok' | 'typo' | 'form' | 'wrong' {
  const targets = [step.a, ...step.accept];
  const other = new Set(step.bank.map(normalize).filter((b) => !targets.some((t) => normalize(t) === b)));
  if (other.has(normalize(given))) return 'wrong';
  const r = checkTyped(given, targets, { lemma: step.lemma });
  if (r.verdict === 'correct') return 'ok';
  if (r.kind === 'form') return 'form';
  if (r.verdict !== 'near') return 'wrong';
  return targets.some((t) => alignWords(given, t, { typo: wordTypo }).every((o) => o.op === 'eq' || o.op === 'typo')) ? 'typo' : 'wrong';
}

const MIN: Record<LessonStep['kind'], number> = { fix: 0.7, gap: 0.4, gram: 0.6, own: 1.5 };
export const roundMinutes = (steps: readonly LessonStep[]): number => Math.max(1, Math.round(steps.reduce((a, s) => a + MIN[s.kind], 0)));
