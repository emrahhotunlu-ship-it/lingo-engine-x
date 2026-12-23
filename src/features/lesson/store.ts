import { create } from 'zustand';
import { getWriter } from '../../data';
import { useLive } from '../../data/live';
import { readDoc } from '../../data/reads';
import { isNewTopic } from '../../domain/grammar/path';
import { roundPicker } from '../../domain/grammar/tasks';
import { addDays, dayKey } from '../../domain/date';
import { monthOf } from '../../domain/monthDoc';
import type { GrammarTask } from '../../domain/learn/types';
import { countTypes, looksLikeTalk, ownText, talkCount, talkForPrompt, type Transcript } from '../../domain/lesson/transcript';
import type { Lesson, LessonTalk } from '../../domain/lesson/types';
import { markTeacherDone, teacherId, teacherPath, upsertTeacher } from '../../domain/teacher/store';
import { getDb } from '../../platform/capabilities';
import { logError } from '../../platform/diagnostics';
import { inputProfile } from '../../platform/input';
import type { SpeakingOut } from '../../prompts/lessonSpeaking';
import type { TeacherOut } from '../../prompts/teacherFeedback';

// Stunden (O5): lesen aus `teacher/<Monat>` (die letzten Monate, einmal beim Öffnen), schreiben nur über den einen Writer.

type State = { status: 'idle' | 'loading' | 'ready' | 'error'; all: Lesson[]; cur: string | null };
export const useLessons = create<State>(() => ({ status: 'idle', all: [], cur: null }));

/** So viele Monate zurück zählen für „zum dritten Mal“ und die Liste „Letzte Stunden“. */
export const MONTHS_BACK = 6;

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const numbers = (v: unknown): Record<string, number> => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter((x): x is [string, number] => typeof x[1] === 'number')) : {});
function withTalk(v: unknown): { talk?: Lesson['talk'] } {
  if (!v || typeof v !== 'object' || typeof (v as LessonTalk).own !== 'number' || typeof (v as LessonTalk).other !== 'number') return { talk: undefined };
  const k = v as LessonTalk;
  return { talk: { ...k, types: numbers(k.types), good: arr(k.good), up: arr(k.up) } };
}
/** Tolerant lesen: Listen fehlen in alten oder verdichteten Einträgen. */
function lessonOf(raw: unknown): Lesson | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Partial<Lesson>;
  if (typeof e.id !== 'string' || typeof e.t !== 'number') return null;
  const ok = <T extends object>(v: unknown, keys: readonly string[]): T[] => arr<T>(v).filter((x) => !!x && typeof x === 'object' && keys.every((k) => typeof (x as Record<string, unknown>)[k] === 'string'));
  return {
    ...(e as Lesson),
    lang: typeof e.lang === 'string' ? e.lang : 'de',
    raw: typeof e.raw === 'string' ? e.raw : '',
    title: typeof e.title === 'string' ? e.title : '',
    summary: typeof e.summary === 'string' ? e.summary : '',
    corrections: ok(e.corrections, ['wrong', 'right', 'why']),
    words: ok(e.words, ['en', 'de', 'ex']),
    tasks: arr<string>(e.tasks).filter((x) => typeof x === 'string'),
    gaps: ok<NonNullable<Lesson['gaps']>[number]>(e.gaps, ['s', 'a', 'de']).map((g) => ({ ...g, accept: arr<string>(g.accept), why: g.why ?? '' })),
    own: ok(e.own, ['q', 'de', 'target']),
    topics: arr<string>(e.topics).filter((x) => typeof x === 'string'),
    ...withTalk(e.talk),
    done: numbers(e.done),
  };
}

export async function loadLessons(nowMs: number = Date.now()): Promise<void> {
  const db = getDb();
  if (!db) {
    useLessons.setState({ status: 'error' });
    return;
  }
  if (useLessons.getState().status === 'idle') useLessons.setState({ status: 'loading' });
  const months = new Set<string>();
  for (let day = dayKey(nowMs), i = 0; i < MONTHS_BACK; i++) {
    months.add(day);
    day = addDays(`${monthOf(day)}-01`, -1);
  }
  try {
    const docs = await Promise.all([...months].map((d) => readDoc(db, teacherPath(d))));
    const all = docs.flatMap((r) => (r.status === 'valid' ? arr(r.doc.items).map(lessonOf) : [])).filter((x): x is Lesson => !!x);
    // Eine Antwort, die noch in der Schreib-Warteschlange steht, geht beim Nachladen nicht verloren: je Aufgabe gilt der bessere Stand.
    const local = new Map(useLessons.getState().all.map((x) => [x.id, x.done ?? {}]));
    const merged = all.map((x) => ({ ...x, done: Object.fromEntries([...Object.entries(local.get(x.id) ?? {}), ...Object.entries(x.done ?? {})].sort((a, b) => a[1] - b[1])) }));
    // Ein gerade gespeicherter Eintrag, den die Datenbank noch nicht zurückgibt, bleibt stehen.
    const seen = new Set(all.map((x) => x.id));
    useLessons.setState((s) => ({ status: 'ready', all: [...merged, ...s.all.filter((x) => !seen.has(x.id))].sort((a, b) => b.t - a.t) }));
  } catch (err) {
    logError('lesson:load', err);
    useLessons.setState({ status: 'error' });
  }
}

const put = (l: Lesson): void => useLessons.setState((s) => ({ cur: l.id, all: [l, ...s.all.filter((x) => x.id !== l.id)].sort((a, b) => b.t - a.t) }));

async function save(l: Lesson): Promise<boolean> {
  put(l);
  const writer = getWriter();
  if (!writer) return false;
  const day = dayKey(l.t);
  try {
    return (await writer.transform(teacherPath(day), (cur) => upsertTeacher(cur, day, l))) !== 'unchanged';
  } catch (err) {
    logError('lesson:save', err, teacherPath(day));
    return false;
  }
}

/** Aus Lehrer-Notizen: Ergebnis als Stunde speichern (immer, unabhängig davon, was Emrah übernimmt). */
export function saveNotes(raw: string, o: TeacherOut, lang: string): Promise<boolean> {
  const t = Date.now();
  return save({ id: teacherId(t), t, lang, raw: looksLikeTalk(raw) ? '' : raw, title: o.title, summary: o.summary, corrections: o.corrections, words: o.words, tasks: o.own.map((x) => x.de), gaps: o.gaps, own: o.own, topics: o.topics });
}

/** Aus einer Mitschrift: nur die Auswertung mit ihren Zitaten, nie der ganze Wortlaut (Datenschutz der Lehrkraft). */
export function saveTalk(tr: Transcript, me: string, o: SpeakingOut, lang: string, max?: number): Promise<boolean> {
  const t = Date.now();
  const n = talkCount(tr, me);
  return save({
    id: teacherId(t),
    t,
    lang,
    raw: '',
    title: o.title,
    summary: o.summary,
    corrections: o.errors,
    words: o.words,
    tasks: o.own.map((x) => x.de),
    own: o.own,
    topics: o.topics,
    talk: { own: n.own, other: n.other, types: countTypes(o.errors), ...(o.full ? { full: true } : {}), ...(talkForPrompt(tr, me, max).cut ? { cut: true } : {}), good: o.good, up: o.up },
  });
}
export { ownText };

/** Geübte Aufgabe merken (lokal sofort, dann Datenbank). */
export async function markDone(l: Pick<Lesson, 'id' | 't'>, step: string, ok: boolean): Promise<void> {
  useLessons.setState((s) => ({ all: s.all.map((x) => (x.id !== l.id || x.done?.[step] === 1 ? x : { ...x, done: { ...x.done, [step]: ok ? 1 : 0 } })) }));
  const writer = getWriter();
  if (!writer) return;
  const path = teacherPath(dayKey(l.t));
  try {
    await writer.transform(path, (cur) => markTeacherDone(cur, path, l.id, step, ok));
  } catch (err) {
    logError('lesson:done', err, path);
  }
}

const NO_DOCS = new Map<string, Readonly<Record<string, unknown>>>();
/**
 * Geprüfte Grammatik-Aufgaben zu den Themen der Stunde. Nur schon begonnene Themen: ein neues Thema führt der Grammatik-Weg mit seinen Karten ein,
 * die Stunden-Runde greift ihm nicht vor.
 */
export function lessonGrammar(l: Lesson, n: number): GrammarTask[] {
  const docs = useLive.getState().collections.grammar ?? NO_DOCS;
  const topics = (l.topics ?? []).filter((x) => docs.has(x) && !isNewTopic(docs.get(x)));
  if (!topics.length) return [];
  const p = roundPicker({ mode: 'topic', grammarDocs: docs, dailyOpen: [], pool: [], seed: `${l.id}|${Object.keys(l.done ?? {}).length}`, profile: inputProfile(), introBlock: null });
  const out: GrammarTask[] = [];
  for (let i = 0; i < n * 2 && out.length < n; i++) {
    const task = p.take(p.fresh({ topic: topics[i % topics.length] as string, prefer: ['gap', 'mc', 'find', 'transform'] }));
    if (task) out.push(task);
  }
  return out;
}
