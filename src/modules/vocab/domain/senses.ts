import { dayKey as dayKeyOf, isWrongLang, toUSText } from '../shared';
import { bracketed, exampleKey, exDeKey, locateGap, sentenceKey } from './card';
import { acceptKnow, type KnowCol, senseStems, sharesRun } from './know';
import { hash32 } from './rand';
import type { Lex } from './types';
import { SENSES_EXAMPLE } from '../prompts/senses';

// Mehrere Bedeutungen je Wort (Emrah 30.11.2026, docs/umbau/vokabeln/bedeutungen.md), rein gerechnet, ohne Datenbank.
// Emrahs Entscheidung (Umbau 30.11.2026): EINE Karte je Wort mit bis zu 3 Bedeutungen und EINEM Lernstand; alle Bedeutungen werden sofort geübt.
//  - Bedeutung 0 ist die Karte selbst (`de`/`pos`/`def`/`ex` und ihre Sätze), Bedeutungen 1–2 stehen in `mns` am Kartendokument
//    (`{pos, de, def?, pat?, ex, exDe?, cue?, wx?, col?, t, by}`). `mrk` = Reihenfolge nach Wichtigkeit (Indizes, z. B. `[1,0,2]`), fehlt = 0, 1, 2.
//  - Je Abfrage wählt die Übung EINE Bedeutung (`pickMeaning`), gewichtet nach Rang (2: 70/30, 3: 60/30/10), nie dieselbe Nebenbedeutung zweimal
//    hintereinander (die zuletzt gezeigte steht im Lexem als zuletzt gezeigter Satz `sn[0]`).
//  - Prüfung der Vorlage `word-senses@1` je Bedeutung (`acceptSenses`); die gespeicherte Karte wird ihrer Bedeutung zugeordnet (`matchCard`), die
//    übrigen werden `mns` (`mnsPatch`, nur fehlende, höchstens 3 Bedeutungen insgesamt).
//  - Übung „Welche Bedeutung ist hier gemeint?“ (`senseSlot`, `senseChoice`).

type Doc = Record<string, unknown>;
const isObj = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/** Höchstens so viele Bedeutungen je Wort (die Karte + 2 in `mns`). */
export const SENSE_MAX = 3;
/** Version der Vorlage (Herkunft `by`, Sätze `pv`). */
export const SENSES_PV = 'word-senses@2';

// ---------------------------------------------------------------- S3 Prüfung der Vorlage

export type SensePos = 'noun' | 'verb' | 'adjective' | 'adverb' | 'phrasal verb' | 'phrase' | 'preposition' | 'conjunction';
const POS: Readonly<Record<string, SensePos>> = {
  n: 'noun',
  noun: 'noun',
  v: 'verb',
  verb: 'verb',
  adj: 'adjective',
  adjective: 'adjective',
  adv: 'adverb',
  adverb: 'adverb',
  'phrasal verb': 'phrasal verb',
  phrase: 'phrase',
  idiom: 'phrase',
  preposition: 'preposition',
  prep: 'preposition',
  conjunction: 'conjunction',
  conj: 'conjunction',
};
export const sensePos = (raw: unknown): SensePos | null => POS[str(raw).toLowerCase()] ?? null;
/** Wortart der Karte in der Schreibweise der Karten (`adj`/`adv` kurz wie im Übersetzer, sonst lang). */
const POS_CARD: Readonly<Record<SensePos, string>> = { noun: 'noun', verb: 'verb', adjective: 'adj', adverb: 'adv', 'phrasal verb': 'phrasal verb', phrase: 'phrase', preposition: 'preposition', conjunction: 'conjunction' };
export const cardPos = (p: SensePos): string => POS_CARD[p];

/** `cue` (optional): das Wort des Satzes, das die Bedeutung verrät (steht im Satz, ist nicht das Stichwort). */
export type SenseSent = { en: string; de: string; sit: string; t: number; pv: string; cue?: string };
/** Eine geprüfte Bedeutung: Wortart, deutsche Bedeutung, englische Kurzdefinition, 1–2 Sätze (genau diese Bedeutung), 0–3 Wortpartner. */
/** `col`: Wortpartner wie `word-know` (`{p, de, ex, ai, pv, t}`); aus Pflege-Aufträgen auch ohne Satz (`ex` fehlt: nur gezeigt, nie geübt). */
/** `pat` (optional): typisches Muster dieser Bedeutung (2–5 Wörter). */
export type Sense = { pos: SensePos; de: string; def: string; pat?: string; sents: SenseSent[]; col: (KnowCol | { p: string; de: string; ex?: string; pv: string; t: number })[] };
export type SenseReject = 'shape' | 'pos' | 'de' | 'def' | 'sents' | 'mix' | 'dup' | 'copy' | 'max';
/** `conflict`: Claude sagt, der Kartensatz passt zu keiner Bedeutung (`cardConflict`); dann entstehen keine Geschwister. */
export type SensesAccepted = { senses: Sense[]; card: number | null; conflict: string | null; rejected: SenseReject[] };

/** Was die Prüfung von der gespeicherten Karte wissen muss. */
export type SenseCard = { head: string; pv: boolean; de: string; pos: string; ex: string; wrong?: readonly string[]; known?: readonly string[] };

const BAD = /["„“”[\]{}<>]/;

/** Sätze der Beispielantwort der Vorlage (prompts/senses.ts): wer sie übernimmt, hat abgeschrieben. */
export const SENSES_EXAMPLE_SENTENCES: readonly string[] = (JSON.parse(SENSES_EXAMPLE) as { senses: { sents: { en: string }[] }[] }).senses.flatMap((x) => x.sents.map((y) => y.en));

const plainKey = (s: string): string => s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
/** Steht das Hinweiswort als ganzes Wort im Satz (und ist es nicht das Stichwort)? */
function cueIn(en: string, cue: string, head: string): boolean {
  const w = plainKey(cue);
  return !!w && w !== plainKey(head.replace(/^to\s+/i, '')) && ` ${plainKey(en)} `.includes(` ${w} `);
}

/** Stämme einer deutschen Bedeutung, die in KEINER anderen vorkommen (Unterscheidungsmerkmal gegen Mischung). */
function ownStems(de: string, others: readonly string[]): string[] {
  const theirs = new Set(others.flatMap(senseStems));
  return senseStems(de).filter((s) => !theirs.has(s));
}

/**
 * Antwort `{senses: [...], card: n}` prüfen. Je Bedeutung: Wortart bekannt, deutsche Bedeutung (Deutsch, kurz), englische Kurzdefinition
 * (Englisch), Sätze und Wortpartner wie `word-know` (Wort im Satz, Länge, Übersetzung trägt die Bedeutung, keine Abschrift), dazu: keine
 * Übersetzung trägt das Unterscheidungsmerkmal einer ANDEREN Bedeutung (Mischung), keine zwei Bedeutungen gleich. Höchstens SENSE_MAX.
 * `card` = 0-basierter Index der Bedeutung des Kartensatzes (aus `card` 1-basiert der Antwort), `null` wenn unbrauchbar.
 */
export function acceptSenses(raw: unknown, c: SenseCard, nowMs: number, pv = SENSES_PV): SensesAccepted {
  const out: SensesAccepted = { senses: [], card: null, conflict: null, rejected: [] };
  const list = isObj(raw) && Array.isArray(raw.senses) ? raw.senses : Array.isArray(raw) ? raw : null;
  if (!list) return (out.rejected.push('shape'), out);
  const t = Math.floor(nowMs);
  // Erst die Kopfangaben aller Einträge, damit die Mischungsprüfung jede Bedeutung gegen alle anderen sieht.
  type Head = { i: number; pos: SensePos; de: string; def: string; raw: Doc };
  const heads: Head[] = [];
  for (const [i, s] of list.slice(0, SENSE_MAX + 2).entries()) {
    if (!isObj(s)) {
      out.rejected.push('shape');
      continue;
    }
    const pos = sensePos(s.pos);
    const de = str(s.de);
    const def = toUSText(str(s.def));
    if (!pos) {
      out.rejected.push('pos');
      continue;
    }
    if (de.length < 2 || de.length > 60 || BAD.test(de) || isWrongLang(de, 'de')) {
      out.rejected.push('de');
      continue;
    }
    if (def.length < 8 || def.length > 140 || BAD.test(def) || isWrongLang(def, 'en')) {
      out.rejected.push('def');
      continue;
    }
    const key = de.toLowerCase();
    if (heads.some((h) => h.de.toLowerCase() === key || (h.pos === pos && senseStems(h.de).some((x) => senseStems(de).includes(x))))) {
      out.rejected.push('dup');
      continue;
    }
    heads.push({ i, pos, de, def, raw: s });
  }
  const known = [...(c.known ?? []), c.ex].filter(Boolean);
  const taken: string[] = [];
  const idx = new Map<number, number>();
  for (const h of heads) {
    if (out.senses.length >= SENSE_MAX) {
      out.rejected.push('max');
      break;
    }
    const a = acceptKnow({ id: 's', col: h.raw.col, sents: h.raw.sents }, { id: 's', head: c.head, pv: c.pv, wrong: c.wrong ?? [], known: [...known, ...taken], de: h.de, pos: h.pos }, t, pv);
    // Mischung: die Übersetzung trägt das Merkmal einer anderen Bedeutung (z. B. „Reiz“ im Gerichtssatz) → der Satz fällt weg.
    const foreign = heads.filter((o) => o !== h).flatMap((o) => ownStems(o.de, [h.de]));
    // Hinweiswort je Satz (`cue`, optional): nur ein Wort, das im Satz steht und nicht das Stichwort ist.
    const cues = new Map<string, string>();
    for (const r of Array.isArray(h.raw.sents) ? h.raw.sents : []) {
      if (!isObj(r)) continue;
      const cue = str(r.cue);
      const en = toUSText(str(r.en));
      if (cue && cue.length <= 30 && !/\s/.test(cue) && cueIn(en, cue, c.head)) cues.set(plainKey(en), cue);
    }
    const sents: SenseSent[] = [];
    for (const s of a.sb) {
      const en = toUSText(s.en);
      if (foreign.some((st) => s.de.toLowerCase().includes(st))) {
        out.rejected.push('mix');
        continue;
      }
      if (SENSES_EXAMPLE_SENTENCES.some((x) => sharesRun(en, x))) {
        out.rejected.push('copy');
        continue;
      }
      if (!locateGap(en, c.head, { pv: c.pv })) {
        out.rejected.push('sents');
        continue;
      }
      const cue = cues.get(plainKey(en));
      sents.push({ en, de: s.de, sit: s.sit, t, pv, ...(cue ? { cue } : {}) });
    }
    if (!sents.length) {
      out.rejected.push('sents');
      continue;
    }
    taken.push(...sents.map((s) => s.en));
    idx.set(h.i, out.senses.length);
    const pat = str(h.raw.pat);
    out.senses.push({ pos: h.pos, de: h.de, def: h.def, ...(pat && pat.length <= 60 && !BAD.test(pat) && pat.split(' ').length <= 6 ? { pat } : {}), sents, col: a.col });
  }
  const n = isObj(raw) && typeof raw.card === 'number' && Number.isInteger(raw.card) ? idx.get(raw.card - 1) : undefined;
  out.card = n ?? null;
  const conflict = isObj(raw) && typeof raw.cardConflict === 'string' ? raw.cardConflict.trim() : '';
  if (conflict) out.conflict = conflict.slice(0, 200);
  return out;
}

/**
 * Welche geprüfte Bedeutung ist die der gespeicherten Karte? Vorrang hat Claudes Angabe (`card`), aber nur, wenn die deutsche Bedeutung der
 * Karte ihr nicht widerspricht (Stamm einer ANDEREN Bedeutung, nicht der genannten). Ohne Angabe: die einzige Bedeutung, deren Stamm die
 * Karte trägt. Sonst `null` (dann entstehen keine Geschwister: lieber keine als ein Doppel der eigenen Bedeutung).
 */
export function matchCard(a: SensesAccepted, c: Pick<SenseCard, 'de' | 'pos'>): number | null {
  // Claude sagt ausdrücklich: der Kartensatz passt zu keiner Bedeutung → nichts zuordnen (keine Geschwister, nur Protokoll).
  if (a.conflict) return null;
  const own = senseStems(c.de);
  const hits = a.senses.map((s, i) => ({ i, hit: senseStems(s.de).some((x) => own.includes(x)) })).filter((x) => x.hit);
  if (a.card !== null) {
    if (!own.length || !hits.length || hits.some((h) => h.i === a.card)) return a.card;
    return null;
  }
  return hits.length === 1 ? hits[0]!.i : null;
}

// ---------------------------------------------------------------- Anlegen (rein: was geschrieben wird)

/** Satz mit der Fundstelle in eckigen Klammern (`ex`-Format) oder `''`. */
export function markedEx(en: string, head: string, pv: boolean): string {
  const g = locateGap(en, head, { pv });
  return g ? bracketed(g) : '';
}

/** Eine weitere Bedeutung am Kartendokument (`mns[i]`). */
export type Mn = {
  pos: string;
  de: string;
  def?: string;
  pat?: string;
  /** Satz mit genau einer `[Fundstelle]`, seine Übersetzung und sein Hinweiswort. */
  ex: string;
  exDe?: string;
  cue?: string;
  wx?: { en: string; de: string; cue?: string; pv: string; t: number; bad?: number }[];
  col?: Record<string, unknown>[];
  /** „Passt auch“ nur für diese Bedeutung (*raise* „großziehen“ → *bring up*). */
  syn?: string[];
  t: number;
  /** Herkunft: `word-senses@1`, `alltag@1`, `care:<kennung>` bzw. der Absender des Pflege-Auftrags. */
  by: string;
};

/** `mns`-Eintrag aus einer geprüften Bedeutung; `null`, wenn der erste Satz keine Fundstelle hat. */
export function mnOf(s: Sense, head: string, pv: boolean, by: string, t: number): Mn | null {
  const [first, ...rest] = s.sents;
  if (!first) return null;
  const ex = markedEx(first.en, head, pv);
  if (!ex) return null;
  return {
    pos: cardPos(s.pos),
    de: s.de,
    ...(s.def ? { def: s.def } : {}),
    ...(s.pat ? { pat: s.pat } : {}),
    ex,
    exDe: first.de,
    ...(first.cue ? { cue: first.cue } : {}),
    wx: rest.map((x) => ({ en: x.en, de: x.de, pv: x.pv, t: x.t, ...(x.cue ? { cue: x.cue } : {}) })),
    col: s.col,
    t: Math.floor(t),
    by: by.slice(0, 60),
  };
}

const sameDe = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Neue `mns` der Karte: vorhandene bleiben, neue kommen dazu, wenn ihre `de` noch nicht da ist (weder an der Karte noch in `mns`), höchstens
 * SENSE_MAX Bedeutungen insgesamt. `null` = nichts zu tun. `added` = Indizes der neuen Einträge in `mns`.
 */
export function mnsPatch(cur: Doc, add: readonly Mn[]): { mns: Mn[]; added: number[] } | null {
  // Vorhandenes bleibt genau so stehen (data-guard Nr. 10: nie kürzen, nie verwerfen); neue Einträge nur hinten an, bis höchstens 2.
  const next: unknown[] = Array.isArray(cur.mns) ? [...(cur.mns as unknown[])] : [];
  const des = [str(cur.de), ...next.map((m) => (isObj(m) ? str(m.de) : ''))].filter(Boolean);
  const added: number[] = [];
  for (const m of add) {
    if (next.length >= SENSE_MAX - 1) break;
    if (des.some((d) => sameDe(d, m.de))) continue;
    des.push(m.de);
    added.push(next.length);
    next.push(m);
  }
  return added.length ? { mns: next as Mn[], added } : null;
}

/** Ergänzung der Karte aus ihrer Bedeutung: nur fehlende `pos`/`def` (nie überschreiben). `null` = nichts zu tun. */
export function mainPatch(cur: Doc, s: Sense): Doc | null {
  const patch: Doc = {};
  if (!str(cur.pos)) patch.pos = cardPos(s.pos);
  if (!str(cur.def)) patch.def = s.def;
  return Object.keys(patch).length ? patch : null;
}

/**
 * Rang aus Claudes Reihenfolge (nach Nützlichkeit sortiert): `order[i]` = Index der i-t wichtigsten Bedeutung in der Karte (0 = Karte, 1.. = `mns`).
 * `own` = Index der Kartenbedeutung in Claudes Liste, `mapped[j]` = `mns`-Index (1-basiert) der j-ten Bedeutung in Claudes Liste oder `null`.
 */
export function rankFrom(n: number, own: number, mapped: readonly (number | null)[]): number[] {
  const out: number[] = [];
  for (let j = 0; j < mapped.length; j++) {
    if (j === own) out.push(0);
    else if (mapped[j] !== null && mapped[j] !== undefined) out.push(mapped[j] as number);
  }
  for (let i = 0; i < n; i++) if (!out.includes(i)) out.push(i);
  return out.slice(0, n);
}

// ---------------------------------------------------------------- Lesen (tolerant)

const MARK1 = (s: string): boolean => (s.match(/\[[^\]]+\]/g) ?? []).length === 1;
function rawMns(doc: Doc | null | undefined): Doc[] {
  const raw = doc?.mns;
  return Array.isArray(raw) ? raw.filter(isObj).slice(0, SENSE_MAX - 1) : [];
}

/** Eine Bedeutung zum Zeigen und Üben: `i` = Index in der Karte (0 = Karte selbst). */
export type Meaning = { i: number; de: string; pos: string; def: string; pat: string; ex: string; exDe: string; cue: string; wx: Doc[]; col: unknown[]; syn: string[]; t: number; by: string };

/**
 * Alle Bedeutungen der Karte (0 = die Karte selbst, dann gültige `mns`: `de` und ein Satz mit genau einer Markierung). Ungültige Einträge fallen
 * still weg (Rückweg: die alte App liest `mns` nie).
 */
export function meaningsOf(doc: Doc | null | undefined): Meaning[] {
  if (!doc) return [];
  const own: Meaning = { i: 0, de: str(doc.de), pos: str(doc.pos), def: str(doc.def), pat: str(doc.pat), ex: str(doc.ex), exDe: '', cue: '', wx: [], col: Array.isArray(doc.col) ? doc.col : [], syn: [], t: 0, by: '' };
  const out: Meaning[] = [own];
  rawMns(doc).forEach((m, k) => {
    const de = str(m.de);
    const ex = str(m.ex);
    if (!de || de.length > 80 || !ex || ex.length > 300 || !MARK1(ex)) return;
    out.push({
      i: k + 1,
      de,
      pos: str(m.pos),
      def: str(m.def),
      pat: str(m.pat),
      ex,
      exDe: str(m.exDe),
      cue: str(m.cue),
      wx: Array.isArray(m.wx) ? m.wx.filter(isObj).filter((x) => x.bad !== 1 && str(x.en)) : [],
      col: Array.isArray(m.col) ? m.col : [],
      syn: Array.isArray(m.syn) ? m.syn.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, 8) : [],
      t: typeof m.t === 'number' ? m.t : 0,
      by: str(m.by),
    });
  });
  return out;
}

/** Reihenfolge nach Wichtigkeit (`mrk`), nur wenn sie genau die vorhandenen Bedeutungen ordnet; sonst die Karte zuerst, dann `mns`. */
export function rankOf(doc: Doc | null | undefined, ms: readonly Meaning[]): Meaning[] {
  const raw = doc?.mrk;
  const ids = ms.map((m) => m.i);
  if (Array.isArray(raw) && raw.length === ids.length && raw.every((x) => typeof x === 'number') && [...raw].sort().join() === [...ids].sort().join())
    return (raw).map((i) => ms.find((m) => m.i === i)!);
  return [...ms];
}

/** Deutsche Bedeutungen der Karte in Rangfolge, für Liste und Suche („Reiz, ansprechen · Berufung“). */
export function deAll(doc: Doc | null | undefined): string {
  return rankOf(doc, meaningsOf(doc))
    .map((m) => m.de)
    .filter(Boolean)
    .join(' · ');
}

// ---------------------------------------------------------------- Wahl der Bedeutung je Abfrage

/** Gewichte nach Rang (Emrah 30.11.2026): 2 Bedeutungen 70/30, 3 Bedeutungen 60/30/10. */
export const RANK_WEIGHTS: Readonly<Record<number, readonly number[]>> = { 1: [1], 2: [0.7, 0.3], 3: [0.6, 0.3, 0.1] };

/**
 * Bedeutung (Index in der Karte) aus der Rangfolge `ranked` (Indizes, wichtigste zuerst) mit Zufallswerten `r`, `r2` aus [0, 1). Die zuletzt
 * gezeigte Bedeutung `last` kommt nicht noch einmal, wenn sie eine Nebenbedeutung ist (die Hauptbedeutung darf sich wiederholen): dann wird unter
 * den übrigen nach ihren Gewichten gezogen.
 */
export function pickMeaning(ranked: readonly number[], last: number | null, r: number, r2: number): number {
  const w = RANK_WEIGHTS[ranked.length] ?? ranked.map(() => 1 / ranked.length);
  const draw = (cands: number[], x: number): number => {
    const sum = cands.reduce((a, k) => a + (w[k] ?? 0), 0);
    let acc = 0;
    for (const k of cands) {
      acc += (w[k] ?? 0) / sum;
      if (x < acc) return k;
    }
    return cands[cands.length - 1]!;
  };
  const all = ranked.map((_, k) => k);
  let k = draw(all, r);
  if (last !== null && ranked[k] === last && k !== 0) k = draw(all.filter((x) => x !== k), r2);
  return ranked[k]!;
}

/**
 * Zuletzt gefragte Bedeutung (learning-scientist 10.12.2026, S2): vorrangig die gespeicherte `mlq` am Kartendokument (Index der zuletzt gebuchten
 * Antwort, auch ohne Satz); sonst die, zu der der zuletzt gezeigte Satz (`lex.sn[0]`) gehört; ohne beides `null`.
 */
export function lastMeaning(lex: Lex, ms: readonly Meaning[], doc?: Doc | null): number | null {
  const lq = doc?.mlq;
  if (typeof lq === 'number' && ms.some((m) => m.i === lq)) return lq;
  const key = lex.sn[0]?.[0];
  if (!key) return null;
  for (const m of ms) {
    if (m.i === 0) continue;
    const ens = [m.ex.replace(/\[([^\]]*)\]/g, '$1'), ...m.wx.map((x) => str(x.en))];
    if (ens.some((en) => sentenceKey(en) === key)) return m.i;
  }
  return 0;
}

/**
 * Bedeutung für die nächste Abfrage dieses Lexems (fester Zufall je Wort und Zahl der bisherigen Abrufe). Ist heute ein Wiederholungsschritt offen
 * (`lex.step.n ≥ 10`, nach einem Fehler), kommt dieselbe Bedeutung noch einmal – ohne Losen und ohne Sperre (learning-scientist Nr. 4).
 */
export function meaningFor(path: string, lex: Lex, doc: Doc, nowMs?: number): Meaning | null {
  const ms = meaningsOf(doc);
  if (ms.length < 2) return null;
  if (nowMs !== undefined && lex.step && lex.step.n >= 10 && dayKeyOf(lex.step.at) === dayKeyOf(nowMs)) {
    const hit = ms.find((m) => m.i === lastMeaning(lex, ms, doc));
    if (hit) return hit;
  }
  const ranked = rankOf(doc, ms).map((m) => m.i);
  const n = lex.u.reps + (lex.b?.reps ?? 0) + (lex.fq?.h ? Object.values(lex.fq.h).reduce((a, x) => a + (x?.[0] ?? 0), 0) : 0);
  const r = (hash32(`${path}|${n}|mn`) % 10_000) / 10_000;
  const r2 = (hash32(`${path}|${n}|mn2`) % 10_000) / 10_000;
  const i = pickMeaning(ranked, lastMeaning(lex, ms, doc), r, r2);
  return ms.find((m) => m.i === i) ?? null;
}

/**
 * Sicht der Karte auf EINE Bedeutung (für Satz, „Gesucht“, Bedeutung): bei Bedeutung 0 die Karte selbst, sonst ihre Felder und ihre Sätze
 * (der markierte Satz und `wx`, als Claude-Sätze, damit ihre Schlüssel nie mit dem Ankersatz der Karte verwechselt werden).
 */
export function viewOf(doc: Doc, m: Meaning): Doc {
  if (m.i === 0) return doc;
  const en = m.ex.replace(/\[([^\]]*)\]/g, '$1').replace(/\s+/g, ' ').trim();
  const cues: Doc = {};
  if (m.cue) cues[exDeKey(en)] = m.cue;
  for (const x of m.wx) if (typeof x.cue === 'string' && x.cue) cues[exDeKey(str(x.en))] = x.cue;
  return {
    ...doc,
    de: m.de,
    pos: m.pos || doc.pos,
    def: m.def,
    pat: m.pat,
    ex: '',
    exDe: {},
    xEx: [],
    sb: [],
    wx: [{ en, de: m.exDe || null, pv: SENSES_PV }, ...m.wx.map((x) => ({ ...x, pv: typeof x.pv === 'string' ? x.pv : SENSES_PV }))],
    col: m.col,
    scue: cues,
  };
}

/** Sätze einer Bedeutung, als Vergleichsschlüssel (für die sichere Satzwahl der Bedeutungs-Übung). */
export function meaningKeys(m: Meaning): Set<string> {
  return new Set([m.ex.replace(/\[([^\]]*)\]/g, '$1'), ...m.wx.map((x) => str(x.en))].filter(Boolean).map(exampleKey));
}

// ---------------------------------------------------------------- „Welche Bedeutung ist hier gemeint?“

/** Höchstens jede so vielte Verstehen-Abfrage eines Worts (wie die Wortfamilie: gelegentlich, nie zweimal in Folge). */
export const SENSE_EVERY = 3;
/** Verstehen-Formen, deren Zahl den Platz bestimmt. */
const U_FORMS = ['meaning', 'tone_mean', 'listen', 'tiles', 'dictation'] as const;

/**
 * Ist die nächste Verstehen-Abfrage dieses Worts der Platz für die Bedeutungs-Auswahl? Ab der Einführung jede 3. Verstehen-Abfrage (gezählt in
 * `fq.h`; die Auswahl selbst zählt dort nicht, sie setzt nur `fq.l = 'choice'`: nie zweimal in Folge).
 */
export function senseSlot(l: Lex): boolean {
  if (l.intro === null || l.fq?.l === 'choice') return false;
  const h = l.fq?.h ?? {};
  const n = U_FORMS.reduce((a, f) => a + (h[f]?.[0] ?? 0), 0);
  return n % SENSE_EVERY === SENSE_EVERY - 1;
}

export type SenseChoice = { options: string[]; right: number; defs: string[] };

/**
 * Auswahl für die gefragte Bedeutung `i`: die deutschen Bedeutungen aller Bedeutungen der Karte (mindestens 2) in fester, gemischter Reihenfolge.
 * `null` = keine Übung möglich (eine Bedeutung, gleich lautende Bedeutungen).
 */
export function senseChoice(ms: readonly Meaning[], i: number, seed: number): SenseChoice | null {
  const list0 = ms.filter((m) => m.de);
  if (list0.length < 2 || !list0.some((m) => m.i === i)) return null;
  if (new Set(list0.map((m) => m.de.toLowerCase())).size !== list0.length) return null;
  const list = list0.map((m, k) => ({ m, k: (seed + k * 7919) % 9973 })).sort((a, b) => a.k - b.k || a.m.i - b.m.i).map((x) => x.m);
  return { options: list.map((m) => m.de), right: list.findIndex((m) => m.i === i), defs: list.map((m) => m.def) };
}

/** Kürzlich (in `days` Tagen bis `nowMs`) aus der Pflege ergänzte Bedeutungen der Karte (`by` nicht von `word-senses` beim Speichern). */
export function freshMeanings(doc: Doc, nowMs: number, days = 7): Meaning[] {
  return meaningsOf(doc).filter((m) => m.i > 0 && m.t > 0 && nowMs - m.t <= days * 86_400_000 && m.t <= nowMs && !/^(?:word-senses|alltag@)/.test(m.by));
}

// ---------------------------------------------------------------- Gezeigte Bedeutungen (learning-scientist 10.12.2026, S1)

/**
 * Bedeutungen, die Emrah schon gesehen hat (Einführung mit allen Bedeutungen, Lesekarte „Weitere Bedeutung“): `msh` am Kartendokument (Indizes in der
 * Karte, neben `mns`/`mrk`; nie im strengen `lex`, damit ältere Fassungen das Lexem weiter lesen). Fehlt es, gilt nur Bedeutung 0 als gezeigt
 * (Bestandswörter, alte Einführung); ungültige Einträge fallen still weg. Bedeutung 0 (die Karte selbst) gilt immer als gezeigt.
 */
export function shownMeanings(doc: Doc | null | undefined): Set<number> {
  const out = new Set<number>([0]);
  const raw = doc?.msh;
  if (Array.isArray(raw)) for (const x of raw.slice(0, 8)) if (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < SENSE_MAX) out.add(x);
  return out;
}

/** Neuer `msh`-Stand mit den Bedeutungen `add` (nur gültige, aufsteigend); `null` = alle schon gezeigt. Vorhandene gültige Einträge bleiben. */
export function mshPatch(raw: unknown, add: readonly number[]): number[] | null {
  const seen = shownMeanings({ msh: raw });
  const fresh = add.filter((x) => Number.isInteger(x) && x >= 0 && x < SENSE_MAX && !seen.has(x));
  if (!fresh.length) return null;
  return [...new Set([...seen, ...fresh])].sort((a, b) => a - b);
}
