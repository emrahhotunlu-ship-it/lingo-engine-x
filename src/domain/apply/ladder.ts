import type { GrammarTask } from '../learn/types';
import { withTiles } from '../grammar/focusRound';
import { exampleSpans, patternById, patternOf } from '../grammar/patterns';
import { allSeedTasks, wholeSentence, type InputProfile } from '../grammar/tasks';
import { hash32 } from '../random';
import { freeUsesOf, patsOf, patternState } from '../metrics/pattern';
import { isUnclear, unclearOf } from '../grammar/unclear';

// Stufen statt Sprung in Anwenden (Offensive O4, Emrah 07.12. „viel zu komplex und ohne Hilfe“, 23.12. „keine Ahnung was das ist“). Rein.
//   1 Ansehen   Muster in Alltagssprache mit zwei Beispielen (kein Urteil)
//   2 Ergänzen  Satz mit Lücke (geprüfter Vorrat)
//   3 Umbauen   Satz umbauen (geprüfter Vorrat; das erste Mal mit Bausteinen)
//   4 Selbst    eigener Satz mit einem Wort aus der Wörter-App
// Aufstieg: 2 saubere Antworten in der Stufe (erster Versuch, ohne Hilfe). Abstieg: 2 Fehler. „Verstehe ich nicht“: höchstens Stufe 2, ohne Fehler.
// Gespeichert wird nur `grammar/<thema>.ap[<muster>] = {s, k, w, d, t?}` (ergänzend, tolerant gelesen); nie BKT, nie `pats`.

type Doc = Readonly<Record<string, unknown>>;
export type LadderStage = 1 | 2 | 3 | 4;
/** `t` = Abgabe-Zeit des zuletzt gebuchten eigenen Satzes: dieselbe Abgabe zählt nie zweimal (zweiter Tab, Nachbuchen nach einem Absturz). */
export type LadderState = { s: LadderStage; k: number; w: number; d: string | null; t?: number };
export const LADDER_UP = 2;
export const LADDER_DOWN = 2;
/** Höchstens so viele Karten (ohne eigenen Satz) je Muster und Runde: danach geht es am nächsten Tag weiter. */
export const LADDER_CARDS = 3;
export const LADDER_KEYS = 16;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PAT = /^[a-z0-9]{2,6}\.[a-z0-9-]{2,32}$/;
const isObj = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null);

export function readLadder(raw: unknown): LadderState | null {
  if (!isObj(raw)) return null;
  const s = int(raw.s, 1, 4);
  if (s === null) return null;
  return { s: s as LadderStage, k: int(raw.k, 0, 9) ?? 0, w: int(raw.w, 0, 9) ?? 0, d: typeof raw.d === 'string' && DAY.test(raw.d) ? raw.d : null, ...(typeof raw.t === 'number' && raw.t > 0 ? { t: raw.t } : {}) };
}

/**
 * Einstieg ohne gespeicherte Stufe aus dem, was die Grammatik schon weiß: sicher oder schon frei verwendet → eigener Satz; gut geübt → umbauen;
 * schon einmal richtig → ergänzen; sonst erst ansehen. Ein danach nicht verstandenes Muster beginnt wieder beim Ansehen.
 */
export function ladderOf(doc: Doc | null | undefined, pat: string, today: string): LadderState {
  const saved = readLadder(isObj(doc?.ap) ? doc.ap[pat] : null);
  const nu = unclearOf(doc)[pat];
  const fresh: LadderState = { s: 1, k: 0, w: 0, d: null };
  if (nu && isUnclear(doc, pat, today) && (!saved?.d || saved.d < nu.d)) return fresh;
  if (saved) return saved;
  const e = patsOf(doc ?? undefined)[pat];
  const st = patternState(e, today);
  if (st === 'safe' || st === 'firm' || (freeUsesOf(doc)[pat]?.n ?? 0) > 0) return { ...fresh, s: 4 };
  const n = e?.n ?? 0;
  const c = e?.c ?? 0;
  if (c >= 3 && c / Math.max(1, n) >= 0.6) return { ...fresh, s: 3 };
  if (c >= 1) return { ...fresh, s: 2 };
  // Altbestand ohne Musterzähler: das Thema wurde als Ganzes geübt.
  if (!Object.keys(patsOf(doc ?? undefined)).length && typeof doc?.n === 'number' && doc.n > 0) return { ...fresh, s: 2 };
  return fresh;
}

/** `clean` richtig ohne Hilfe · `helped` richtig mit Hilfe oder nicht entscheidbar · `wrong` falsch oder Muster nicht benutzt · `seen` Karte angesehen · `unclear` „Verstehe ich nicht“. */
export type LadderEvent = 'clean' | 'helped' | 'wrong' | 'seen' | 'unclear';

export function ladderStep(cur: LadderState, ev: LadderEvent, day: string): LadderState {
  const at = (s: number, k = 0, w = 0): LadderState => ({ s: s as LadderStage, k, w, d: day });
  if (ev === 'unclear') return at(Math.max(1, Math.min(2, cur.s - 1)));
  if (cur.s === 1) return at(2);
  if (ev === 'clean') return cur.k + 1 >= LADDER_UP && cur.s < 4 ? at(cur.s + 1) : at(cur.s, Math.min(LADDER_UP, cur.k + 1), 0);
  if (ev === 'wrong') return cur.w + 1 >= LADDER_DOWN ? at(cur.s - 1) : at(cur.s, 0, cur.w + 1);
  return at(cur.s, cur.k, cur.w);
}

/** Patch für `writer.transform` auf dem frischen Thema-Dokument; `null` = nichts zu schreiben (Dokument fehlt, Aufbau unerwartet, Liste voll, Abgabe `t` schon gebucht). */
export function ladderPatch(cur: Doc | null | undefined, pat: string, ev: LadderEvent, day: string, t?: number): { ap: Record<string, LadderState> } | null {
  if (!cur || !PAT.test(pat) || !DAY.test(day)) return null;
  if (cur.ap !== undefined && cur.ap !== null && !isObj(cur.ap)) return null;
  const ap = isObj(cur.ap) ? cur.ap : {};
  if (pat in ap ? !readLadder(ap[pat]) : Object.keys(ap).length >= LADDER_KEYS) return null;
  const had = readLadder(ap[pat])?.t;
  if (t !== undefined && had === t) return null;
  const mark = t ?? had;
  // „Verstehe ich nicht“ rechnet von der gespeicherten Stufe: der gerade geschriebene Vermerk `nu` setzte sie sonst zusätzlich zurück.
  const from = (ev === 'unclear' ? readLadder(ap[pat]) : null) ?? ladderOf(ev === 'unclear' ? { ...cur, nu: null } : cur, pat, day);
  return { ap: { [pat]: { ...ladderStep(from, ev, day), ...(mark !== undefined ? { t: mark } : {}) } } };
}

const oneGap = (p: string): boolean => (p.match(/_{3,}/g)?.length ?? 0) === 1;

/** Lücke aus einem Musterbeispiel (Rückfall ohne geprüfte Lücke): die markierte Stelle fehlt, der deutsche Satz steht als Stichwort dabei. */
function exampleGaps(pat: string): GrammarTask[] {
  const p = patternById(pat);
  if (!p) return [];
  return p.ex.flatMap((e): GrammarTask[] => {
    const sp = exampleSpans(e.en, e.mark);
    if (!sp || sp.length !== 1 || !sp[0] || !e.de) return [];
    const [a, b] = sp[0];
    return [{ key: `ap-ex|${pat}|${hash32(e.en)}`, topic: p.topic, type: 'gap', prompt: `${e.en.slice(0, a)}___${e.en.slice(b)}`, answer: e.en.slice(a, b), accepted: [], options: null, hint: e.de, expl: { de: p.use.de, en: p.use.en }, src: 'seed', ref: 'content/grammar/patterns', errorT: null, pat }];
  });
}

let index: Map<string, GrammarTask[]> | null = null;
/** Vorrat je Muster: Lücke oder Auswahl (Stufe 2), Umformung mit EINER Lücke (Stufe 3). Einmal gebaut. */
function pool(): Map<string, GrammarTask[]> {
  if (index) return index;
  const out = new Map<string, GrammarTask[]>();
  for (const t of allSeedTasks()) {
    if (t.c1 || wholeSentence(t) || !['gap', 'mc', 'kwt', 'transform'].includes(t.type) || !oneGap(t.prompt.split('→').pop() ?? '')) continue;
    const id = patternOf(t)?.id;
    if (!id) continue;
    const k = `${id}|${t.type === 'gap' || t.type === 'mc' ? 2 : 3}`;
    const l = out.get(k);
    if (l) l.push(t);
    else out.set(k, [t]);
  }
  index = out;
  return out;
}

/** Aufgabe der Stufe 2 oder 3 (fest je Lerntag und Platz): ungesehene zuerst, getippte Lücke vor Auswahl. `null` = diese Stufe entfällt für das Muster. */
export function ladderTask(pat: string, stage: 2 | 3, o: { day: string; seen?: ReadonlySet<string>; avoid?: ReadonlySet<string>; first?: boolean; profile?: InputProfile }): GrammarTask | null {
  // Schon gestellt heißt: der Satz war da – die Fassung mit Bausteinen hat einen eigenen Schlüssel (sonst käme derselbe Satz gleich noch einmal zum Tippen).
  const had = (t: GrammarTask): boolean => !!o.avoid?.size && (o.avoid.has(t.key) || (stage === 3 && o.avoid.has(withTiles(t).key)));
  const all = [...(pool().get(`${pat}|${stage}`) ?? []), ...(stage === 2 ? exampleGaps(pat) : [])].filter((t) => !had(t));
  const score = (t: GrammarTask): number => (o.seen?.has(t.key) ? 10 : 0) + (t.type === 'mc' ? 2 : 0) + (t.key.startsWith('ap-ex|') ? 4 : 0);
  const t = [...all].sort((a, b) => score(a) - score(b) || hash32(`${o.day}|${a.key}`) - hash32(`${o.day}|${b.key}`))[0];
  if (!t) return null;
  return stage === 3 && o.first ? withTiles(t) : t;
}

/**
 * Was für ein Muster als Nächstes kommt: `look` ansehen · `card` Aufgabe der Stufe · `enough` reicht für heute · `own` eigener Satz. Ist der Vorrat der
 * Stufe in dieser Runde aufgebraucht (`used`), geht es am nächsten Tag weiter (dann ist `used` leer) – nie mit einem Sprung zum eigenen Satz. Nur wenn
 * es für das Muster gar keine Aufgabe dieser Stufe gibt, entfällt die Stufe.
 */
export function ladderNext(pat: string, s: LadderStage, o: { day: string; steps: number; used: ReadonlySet<string> }): 'look' | 'card' | 'enough' | 'own' {
  if (s === 1) return 'look';
  if (s === 4) return 'own';
  if (o.steps >= LADDER_CARDS) return 'enough';
  if (ladderTask(pat, s, { day: o.day, avoid: o.used })) return 'card';
  return ladderTask(pat, s, { day: o.day }) ? 'enough' : 'own';
}
