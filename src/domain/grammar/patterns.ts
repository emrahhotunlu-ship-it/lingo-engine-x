import patternMapRaw from '../../content/grammar/pattern-map.json?raw';
import pathRaw from '../../content/grammar/path.json?raw';
import plainRaw from '../../content/grammar/plain.json?raw';
import retiredRaw from '../../content/grammar/retired.json?raw';
import tasksV2Raw from '../../content/grammar/tasks-v2.json?raw';
import { logError } from '../../platform/diagnostics';
import type { Bi, TaskWhy, WhyRule } from '../explain/types';
import type { GrammarTask } from '../learn/types';
import { legacyNorm, legacyTaskKey } from './key';
import {
  PathFileSchema,
  PatternMapSchema,
  RetiredFileSchema,
  TopicPatternsSchema,
  V2FileSchema,
  type PatternMap,
  type PathFile,
  type Pattern,
  type TopicPatterns,
  type V2Task,
} from './patternTypes';

// Muster der Grammatik (Lernplattform 2.0 §3.2–§3.5, §4.7). Alle Inhaltsdateien sind als Text eingebettet und werden erst
// beim ersten Gebrauch geparst (wie `raw.ts`); ungültige Dateien werden protokolliert und fehlen dann (die App fällt auf
// die aufgabeneigene Erklärung zurück, Leitsatz 5: lieber kein Beispiel als ein falsches).

const patternFiles = import.meta.glob('../../content/grammar/patterns/*.json', { query: '?raw', import: 'default', eager: true });

function parseJson(raw: string, name: string): unknown {
  try {
    return JSON.parse(raw);
  } catch (err) {
    logError('grammar:patterns', err, name);
    return null;
  }
}

/** Alltagssprache je Muster (`plain.json`, Offensive O4): [Name de, Name en, Aussage de, Aussage en]. */
type Plain = readonly [nameDe: string, nameEn: string, sayDe: string, sayEn: string];
let plainCache: ReadonlyMap<string, Plain> | null = null;
function plainMap(): ReadonlyMap<string, Plain> {
  if (plainCache) return plainCache;
  const raw = parseJson(plainRaw, 'plain.json') as { patterns?: Record<string, unknown> } | null;
  const out = new Map<string, Plain>();
  for (const [id, v] of Object.entries(raw?.patterns ?? {})) if (Array.isArray(v) && v.length === 4 && v.every((x) => typeof x === 'string' && x)) out.set(id, v as unknown as Plain);
  plainCache = out;
  return out;
}
/**
 * Offensive O4 (Emrah 23.12.2026: „Passiv Partizip … keine Ahnung was das ist“): überall steht der Alltagsname des Musters; der Fachname bleibt in
 * `tech` (höchstens klein dahinter), `say` ist die Aussage der Aufgabe vom Sinn her („Sag, …“).
 */
const withPlain = (p: Pattern): Pattern => {
  const x = plainMap().get(p.id);
  return x ? { ...p, tech: p.name, name: { de: x[0], en: x[1] }, say: { de: x[2], en: x[3] } } : p;
};

let topicCache: Map<string, TopicPatterns> | null = null;
function topicMap(): Map<string, TopicPatterns> {
  if (topicCache) return topicCache;
  const out = new Map<string, TopicPatterns>();
  for (const [path, raw] of Object.entries(patternFiles)) {
    const name = path.replace(/^.*\//, '');
    const r = TopicPatternsSchema.safeParse(parseJson(raw, name));
    if (r.success) out.set(r.data.topic, { ...r.data, patterns: r.data.patterns.map(withPlain) });
    else logError('grammar:patterns', r.error, name);
  }
  topicCache = out;
  return out;
}

/** Muster eines Themas oder `null`, wenn es (noch) keine Musterdatei gibt. */
export function patternsOf(topic: string): TopicPatterns | null {
  return topicMap().get(topic) ?? null;
}

/** Themen mit Musterdatei. */
export const topicsWithPatterns = (): string[] => [...topicMap().keys()];

let idCache: Map<string, Pattern & { topic: string }> | null = null;
function idMap(): Map<string, Pattern & { topic: string }> {
  if (idCache) return idCache;
  const out = new Map<string, Pattern & { topic: string }>();
  for (const [topic, tp] of topicMap()) for (const p of tp.patterns) out.set(p.id, { ...p, topic });
  idCache = out;
  return out;
}

const FIXED_PARTICIPLE = /^(based on|given|according to|considering)\b/i;
/** Beispiele, die das Muster deutlich zeigen, zuerst: feste Wendungen (Based on …, Given …) und Sätze ohne Übersetzung stehen hinten. */
export const clearExamples = (p: Pick<Pattern, 'ex'>): Pattern['ex'] => {
  const score = (e: Pattern['ex'][number]): number => (FIXED_PARTICIPLE.test(e.en) ? 2 : 0) + (e.de ? 0 : 1);
  return [...p.ex].sort((a, b) => score(a) - score(b));
};

/** Fachname eines Musters (für Claude-Aufträge und die kleine Zeile dahinter); ohne eigenen Alltagsnamen der Name selbst. */
export const techName = (p: Pick<Pattern, 'name' | 'tech'>, lang: 'de' | 'en'): string => (p.tech ?? p.name)[lang];

/** Muster nach Kennung. `topic:id` und die bloße `id` sind beide erlaubt. */
export function patternById(id: string): (Pattern & { topic: string }) | null {
  const bare = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
  const hit = idMap().get(bare) ?? null;
  if (!hit) return null;
  if (id.includes(':') && hit.topic !== id.slice(0, id.indexOf(':'))) return null;
  return hit;
}

let mapCache: PatternMap | null = null;
function patternMap(): PatternMap {
  if (mapCache) return mapCache;
  const r = PatternMapSchema.safeParse(parseJson(patternMapRaw, 'pattern-map.json'));
  if (!r.success) logError('grammar:patterns', r.error, 'pattern-map.json');
  mapCache = r.success ? r.data : {};
  return mapCache;
}

/** Eintrag der Zuordnungstabelle: Schlüssel `${topic}|${legacyTaskKey(prompt)}`. */
export function mapEntryOf(topic: string, key: string): PatternMap[string] | null {
  return patternMap()[`${topic}|${key}`] ?? null;
}

type TaskRef = Pick<GrammarTask, 'topic' | 'prompt'> & { pat?: string | null; answer?: string; src?: string };

/** Zeichenfolge aus Satz und Lösung für den Signalwort-Abgleich (Lücke gefüllt). */
const sentenceOf = (t: TaskRef): string => (t.answer ? t.prompt.replace(/_{3,}/, t.answer) + ' ' + t.answer : t.prompt);

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Typografischer Apostroph ’ gleich gerader ' (gleiche Länge, Stellen bleiben deckungsgleich). */
export const plainApos = (s: string): string => s.replace(/’/g, "'");
/** Kommt das Signalwort als ganzes Wort (bzw. ganze Wortfolge) im Text vor? Groß-/Kleinschreibung und Apostrophform egal. */
export function hasSignal(text: string, signal: string): boolean {
  const s = plainApos(signal).trim();
  if (!s) return false;
  return new RegExp(`(^|[^A-Za-z'])${escapeRe(s).replace(/\s+/g, '\\s+')}($|[^A-Za-z'])`, 'i').test(plainApos(text));
}

/** Kleinster Abstand (in Zeichen) eines Signalwort-Treffers zur gefüllten Lücke `[from, to)`; `null` ohne Treffer. */
function signalDistance(text: string, signals: readonly string[], from: number, to: number): number | null {
  let best: number | null = null;
  text = plainApos(text);
  for (const sg of signals) {
    const s = plainApos(sg).trim();
    if (!s) continue;
    const re = new RegExp(`(^|[^A-Za-z'])(${escapeRe(s).replace(/\s+/g, '\\s+')})(?=$|[^A-Za-z'])`, 'gi');
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const a = m.index + (m[1]?.length ?? 0);
      const b = a + (m[2]?.length ?? 0);
      const d = b <= from ? from - b : a >= to ? a - to : 0;
      if (best === null || d < best) best = d;
    }
  }
  return best;
}

/**
 * Welches Muster des Themas trägt die Lücke? Das Muster mit dem Signalwort, das der Lücke am nächsten steht (Kontrastsätze wie
 * „We ___ it yet, although we sent it on Monday“ tragen Signale zweier Muster). `null` bei Gleichstand oder ohne Treffer.
 * Der Prompt braucht eine Lücke `___`; die Lösung wird eingesetzt.
 */
export function patternNearGap(tp: TopicPatterns, prompt: string, answer: string): Pattern | null {
  const gap = /_{3,}/.exec(prompt);
  if (!gap || !answer) return null;
  const text = prompt.replace(/_{3,}/, answer);
  const from = gap.index;
  const to = from + answer.length;
  const scored = tp.patterns.flatMap((p) => {
    const d = signalDistance(text, p.signals, from, to);
    return d === null ? [] : [{ p, d }];
  });
  if (!scored.length) return null;
  const min = Math.min(...scored.map((x) => x.d));
  const top = scored.filter((x) => x.d === min);
  return top.length === 1 ? (top[0] as { p: Pattern }).p : null;
}

/** Trägt der Satz Signalwörter eines ANDEREN Musters desselben Themas (die das gewählte nicht auch führt)? Liefert dessen Kennung. */
export function foreignSignalPattern(tp: TopicPatterns, patId: string, text: string): string | null {
  const own = tp.patterns.find((p) => p.id === patId);
  const ownSig = (own?.signals ?? []).map((o) => plainApos(o).toLowerCase());
  for (const q of tp.patterns) {
    if (q.id === patId) continue;
    if (q.signals.some((sg) => hasSignal(text, sg) && !ownSig.includes(plainApos(sg).toLowerCase()))) return q.id;
  }
  return null;
}

// ------------------------------------------------------------------ Passung Muster ↔ Aufgabe

/** Konstruktionen, die man im ausgefüllten Satz erkennt und die ein Muster ausdrücklich tragen muss (`inPattern`). */
const CONSTRUCTS: Array<{ inText: RegExp; inPattern: RegExp }> = [
  { inText: /(^|[.!;]\s*)(had|were|should)\s+(we|i|you|they|he|she|it|the|there|anything)\b[^?]*,/i, inPattern: /\bhad we\b|\bwere i\b|\bshould you\b|ohne if|without if/i },
  { inText: /\b(wish(es|ed)?|if only)\b/i, inPattern: /\bwish|if only/i },
  { inText: /\bwould rather\b/i, inPattern: /would rather/i },
  { inText: /\b(high|about) time\b/i, inPattern: /high time|about time/i },
];
const biText = (b: Bi): string => `${b.de} ${b.en}`;

/**
 * Passt das Muster zur Konstruktion des Satzes? Enthält der Satz eine Inversion (Had we …), wish/if only, would rather oder
 * high time, muss das Muster sie tragen (Name, Formel, Verwendung, Signalwörter). Umgekehrt darf ein Muster, dessen Formel auf so eine Konstruktion lautet (z. B. „wish + had + Partizip“), nicht an einem Satz ohne sie hängen. Das schützt vor
 * Verwechslung über bloße Zeitwörter wie „earlier“ (Fall „Had we hired …“ → wish-Muster).
 */
export function patternFits(p: Pattern, text: string): boolean {
  const all = `${p.id} ${biText(p.name)} ${biText(p.form)} ${biText(p.use)} ${p.signals.join(' ')}`;
  const head = biText(p.form);
  for (const c of CONSTRUCTS) {
    const inSentence = c.inText.test(text);
    if (inSentence && !c.inPattern.test(all)) return false;
    if (!inSentence && c.inPattern.test(head)) return false;
  }
  return true;
}

/**
 * Anzeige-Wächter für von Claude erzeugte Aufgaben (`src: 'ai'`, gespeichert ohne Prüfung gegen die Lücke): Trägt der Satz außerhalb der Lücke
 * Signalwörter eines anderen Musters desselben Themas, zählt das Muster des Signals nahe der Lücke. Ergebnis: das passende Muster, `null`
 * (kein Muster zeigen, lieber nichts als etwas Falsches) oder `undefined` (kein Eingriff, `p` bleibt). Kuratierte Aufgaben fasst er nie an.
 */
function guardAiPattern(p: Pattern & { topic: string }, task: TaskRef): Pattern | null | undefined {
  const tp = patternsOf(task.topic);
  if (!tp || !task.answer || !/_{3,}/.test(task.prompt)) return undefined;
  if (mapEntryOf(task.topic, legacyTaskKey(task.prompt))) return undefined;
  if (!foreignSignalPattern(tp, p.id, task.prompt.replace(/_{3,}/, ' '))) return undefined;
  const near = patternNearGap(tp, task.prompt, task.answer);
  if (!near) return null;
  if (near.id === p.id) return undefined;
  return patternFits(near, sentenceOf(task)) ? near : null;
}

/**
 * Muster einer Aufgabe: erst `task.pat`, dann die Zuordnungstabelle, bei Aufgaben außerhalb der Tabelle (Pool, Tagesauftrag)
 * über die Signalwörter in Satz und Lösung, aber nur bei eindeutigem Treffer (genau ein Muster mit der höchsten Wertung,
 * mindestens ein Treffer). Muster aus `pat` und Signalen müssen `patternFits` bestehen, sonst `null` (lieber kein Muster als
 * ein falsches, Leitsatz 5).
 */
/**
 * Muster für die Claude-Aufträge einer Grammatik-Aufgabe (`mistake-why`, Fehler-Karte; Stimmigkeit, Polierrunde 2 Punkt 7): dasselbe `patternOf(task)`,
 * das Erklär-Karte und Regel-Karte zeigen – englischer Name und Formel.
 */
export function promptPattern(task: TaskRef): { name: string; form: string } | null {
  const p = patternOf(task);
  return p ? { name: techName(p, 'en'), form: p.form.en } : null;
}

export function patternOf(task: TaskRef): Pattern | null {
  if (task.pat) {
    const p = patternById(task.pat.includes(':') ? task.pat : `${task.topic}:${task.pat}`);
    if (p && (!task.answer || patternFits(p, sentenceOf(task)))) {
      const fixed = task.src === 'ai' && task.answer ? guardAiPattern(p, task) : undefined;
      if (fixed !== undefined) return fixed;
      return p;
    }
  }
  const tp = patternsOf(task.topic);
  if (!tp) return null;
  const e = mapEntryOf(task.topic, legacyTaskKey(task.prompt));
  if (e) return tp.patterns.find((p) => p.id === e.pat) ?? null;
  return patternBySignals(tp, sentenceOf(task));
}

/** Eindeutiger Treffer über Signalwörter (siehe `patternOf`). Eine Wortfolge zählt nach Wortzahl, ein einzelnes Zeitwort schlägt sie nie. */
export function patternBySignals(tp: TopicPatterns, text: string): Pattern | null {
  const weight = (sig: string): number => sig.trim().split(/\s+/).length;
  const scored = tp.patterns
    .filter((p) => patternFits(p, text))
    .map((p) => ({ p, n: p.signals.filter((s) => hasSignal(text, s)).reduce((sum, s) => sum + weight(s), 0) }));
  const best = Math.max(0, ...scored.map((x) => x.n));
  if (best <= 0) return null;
  const top = scored.filter((x) => x.n === best);
  return top.length === 1 ? (top[0] as { p: Pattern }).p : null;
}

// ------------------------------------------------------------------ Begründung zu einer Antwort

/** Aufgabengenaue Begründung: die der Aufgabe selbst, sonst aus der Zuordnungstabelle. */
export function taskWhy(task: Pick<GrammarTask, 'topic' | 'prompt' | 'why'>): TaskWhy | null {
  return task.why ?? mapEntryOf(task.topic, legacyTaskKey(task.prompt))?.why ?? null;
}

const normWords = (s: string): string => ` ${legacyNorm(s)} `;
const has = (hay: string, needle: string): boolean => {
  const n = legacyNorm(needle);
  return n !== '' && hay.includes(` ${n} `);
};
const sameText = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

function matches(rule: WhyRule, input: { given?: string; picked?: string; tapped?: string }): boolean {
  const cond = rule.opt !== undefined || rule.tap !== undefined || rule.if !== undefined || rule.not !== undefined;
  if (!cond) return true; // nur `pat`: allgemeine Auffangregel
  if (rule.opt !== undefined) return input.picked !== undefined && sameText(input.picked, rule.opt);
  if (rule.tap !== undefined) {
    if (input.tapped === undefined) return false;
    if (rule.tap === '*') return input.tapped !== 'none';
    return sameText(String(input.tapped), rule.tap);
  }
  const given = normWords(input.given ?? '');
  if (rule.if && !rule.if.every((w) => has(given, w))) return false;
  if (rule.not && rule.not.some((w) => has(given, w))) return false;
  return true;
}

/** Die erste passende Regel zur falschen Antwort und der „Richtig, weil“-Text der Aufgabe (beides `null`, wenn es keine Begründung gibt). */
export function whyFor(
  task: Pick<GrammarTask, 'topic' | 'prompt' | 'why'>,
  input: { given?: string; picked?: string; tapped?: string },
): { rule: WhyRule | null; ok: Bi | null } {
  const w = taskWhy(task);
  if (!w) return { rule: null, ok: null };
  return { rule: w.wrong.find((r) => matches(r, input)) ?? null, ok: w.ok };
}

// ------------------------------------------------------------------ Pfad, Familien, neue Aufgaben, stillgelegte Aufgaben

let pathCache: PathFile | null = null;
function pathFile(): PathFile {
  if (pathCache) return pathCache;
  const r = PathFileSchema.safeParse(parseJson(pathRaw, 'path.json'));
  if (!r.success) logError('grammar:patterns', r.error, 'path.json');
  pathCache = r.success ? r.data : { chapters: [] as unknown as PathFile['chapters'], families: [] };
  return pathCache;
}

/** Die sieben Kapitel des Grammatik-Pfads. */
export function chapters(): Array<{ id: string; name: Bi; topics: string[] }> {
  return pathFile().chapters.map((c) => ({ id: c.id, name: c.name, topics: [...c.topics] }));
}

/** Themen derselben Kontrastfamilie (ohne das Thema selbst); leer, wenn es keine gibt. */
export function familyOf(topic: string): string[] {
  const fam = pathFile().families.find((f) => f.includes(topic));
  return fam ? fam.filter((t) => t !== topic) : [];
}

let v2Cache: readonly V2Task[] | null = null;
/** Neue Aufgaben (Schlüsselwort, Fehler finden, Bedeutungspaar), optional eines Themas. */
export function v2Tasks(topic?: string): readonly V2Task[] {
  if (!v2Cache) {
    const r = V2FileSchema.safeParse(parseJson(tasksV2Raw, 'tasks-v2.json'));
    if (!r.success) logError('grammar:patterns', r.error, 'tasks-v2.json');
    v2Cache = r.success ? r.data.tasks : [];
  }
  return topic ? v2Cache.filter((t) => t.topic === topic) : v2Cache;
}

let retiredCache: { full: Set<string>; keys: Set<string> } | null = null;
function retired(): { full: Set<string>; keys: Set<string> } {
  if (retiredCache) return retiredCache;
  const r = RetiredFileSchema.safeParse(parseJson(retiredRaw, 'retired.json'));
  if (!r.success) logError('grammar:patterns', r.error, 'retired.json');
  const list = r.success ? r.data.retired : [];
  retiredCache = { full: new Set(list.map((x) => x.key)), keys: new Set(list.map((x) => x.key.slice(x.key.indexOf('|') + 1))) };
  return retiredCache;
}

/** Ist die Aufgabe stillgelegt (`retired.json`)? Ohne Thema zählt der Schlüssel des Satzes allein. */
export function isRetired(q: unknown, topic?: string): boolean {
  if (typeof q !== 'string' || !q.trim()) return false;
  const key = legacyTaskKey(q);
  return topic ? retired().full.has(`${topic}|${key}`) : retired().keys.has(key);
}

// ------------------------------------------------------------------ Musterstelle eines Beispiels
// Polierrunde 2 Q2 Punkt 2: Unter „So sieht das Muster aus“ (Eigener Satz) und in der Mini-Lektion wird die MUSTERFORM hervorgehoben („had already
// closed“), nie ein Signalwort („already“). Quelle ist allein die vom Lehrer gesetzte Stelle `ex.mark` (wörtlich im Satz). Zweiteilige Muster („If we
// had flagged … would have avoided“) trennen die Teile mit „ … “; jeder Teil muss der Reihe nach im Satz stehen. Fehlt die Stelle oder passt ein Teil
// nicht: keine Markierung – lieber keine als die falsche. (Hier statt in einer eigenen Datei: sonst entstünde eine weitere Teil-Datei.)

export type Span = readonly [number, number];

const normMark = (s: string): string => s.replace(/[’‘]/g, "'").toLowerCase();

/** Teile einer Musterstelle (getrennt durch „…“). */
export const markParts = (mark: string): string[] =>
  mark
    .split('…')
    .map((p) => p.trim())
    .filter(Boolean);

const WORDCH = /[\p{L}\p{N}']/u;
/** Erste Fundstelle ab `from`, die an Wortgrenzen beginnt und endet („had“ nie in „shadow“, „is“ nie in „This“), sonst -1. */
function wordAt(hay: string, needle: string, from: number): number {
  for (let i = hay.indexOf(needle, from); i >= 0; i = hay.indexOf(needle, i + 1)) {
    const before = i > 0 ? hay.charAt(i - 1) : '';
    const after = hay.charAt(i + needle.length);
    if ((!before || !WORDCH.test(before)) && (!after || !WORDCH.test(after))) return i;
  }
  return -1;
}

/** Stellen von `mark` im Satz als `[von, bis)` je Teil (Groß-/Kleinschreibung und Apostroph-Formen egal), sonst `null`. */
export function exampleSpans(en: string, mark: string | undefined | null): Span[] | null {
  const parts = mark ? markParts(mark) : [];
  if (!parts.length) return null;
  const low = normMark(en);
  const out: Span[] = [];
  let from = 0;
  for (const p of parts) {
    const i = wordAt(low, normMark(p), from);
    if (i < 0) return null;
    out.push([i, i + p.length]);
    from = i + p.length;
  }
  return out;
}
