// Wörter-Pflege (Emrah 25.11.2026, docs/umbau/vokabeln/pflege.md), rein gerechnet: was eine Pflege-Operation an EINEM Kartendokument ändert.
// Jede Operation trägt den erwarteten alten Stand; passt er auf dem FRISCHEN Dokument nicht mehr, wird sie übersprungen (nie Neueres
// überschreiben). Ist der neue Stand schon da, ist sie erledigt (idempotent, auch nach einem Abbruch zwischen Schreiben und Status).
// Nichts wird gelöscht: alte Werte gehen in den Pflege-Verlauf der Karte (`care`), ein Doppel wird stillgelegt (`hidden`, `merged`, `lex.of`).
// Lesen der neuen Felder (`famx`, `rel`, `merged`) ohne zod: tolerant, Ungültiges fällt weg.

import { exampleKey, exDeKey } from './sentKey';

type Doc = Record<string, unknown>;
const isObj = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export const CARD_PATH = /^(vocab|chunk)\/[^/]{1,80}$/;
/** Höchstens so viele Formen je Wortfamilie, verknüpfte Karten und Verlaufseinträge (gleich wie data/schemas.ts). */
export const FAM_LIMIT = 6;
export const REL_LIMIT = 12;
export const HIST_LIMIT = 50;

/** Wortarten, nach denen die Abfrage „Wortfamilie“ fragt (Prüfung `check.ts`, Warum-Sätze „braucht ein Nomen …“). */
export type FamPos = 'noun' | 'verb' | 'adj' | 'adv';
/** Wortart einer Form vereinheitlicht: die vier abfragbaren und die nur gezeigten (Wortseite). */
export type FamKind = FamPos | 'phrasal' | 'phrase' | 'prep' | 'conj';
export type Fam = { form: string; pos: FamKind; de?: string; ex: string };
/** Lehrer-Schreibweisen (kurz oder lang) → einheitlich. */
const FAM_POS: Readonly<Record<string, FamKind>> = {
  noun: 'noun',
  verb: 'verb',
  adj: 'adj',
  adjective: 'adj',
  adv: 'adv',
  adverb: 'adv',
  'phrasal verb': 'phrasal',
  phrase: 'phrase',
  preposition: 'prep',
  conjunction: 'conj',
};
/** Wird diese Form abgefragt? Nur Nomen, Verb, Adjektiv, Adverb (die anderen stehen nur auf der Wortseite). */
export const famAsked = (f: Fam): f is Fam & { pos: FamPos } => f.pos === 'noun' || f.pos === 'verb' || f.pos === 'adj' || f.pos === 'adv';

/** Stichwort eines Kartendokuments (`vocab/*` → `word`, `chunk/*` → `en`). */
export const cardHead = (path: string, doc: Doc | undefined): string => (doc ? str(path.startsWith('chunk/') ? doc.en : doc.word) : '');
/** Vergleich der Stichwörter: klein, Leerraum vereinheitlicht, typografische Apostrophe gleich. */
export const sameHead = (a: string, b: string): boolean => norm(a) === norm(b);
/** Gleiches Stichwort ohne Infinitiv-„to“ (Geschwister-Bedeutungen tragen die Form ihrer Wortart: „to treat“ ↔ Nomen „treat“). */
const sameBare = (a: string, b: string): boolean => norm(a).replace(/^to /, '') === norm(b).replace(/^to /, '');
const norm = (s: string): string => s.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

/** Genau eine `[Form]` im Satz, keine weitere Klammer. */
const oneMark = (s: string): boolean => (s.match(/\[[^\]]+\]/g) ?? []).length === 1 && !/[[\]]/.test(s.replace(/\[[^\]]+\]/, ''));

/** Geprüfte Wortfamilie einer Karte (`famx`), tolerant: ungültige Einträge fallen weg. Formen gleich dem Stichwort zählen nicht (keine Aufgabe). */
export function famOf(doc: Doc | undefined, head?: string): Fam[] {
  const raw = doc?.famx;
  if (!Array.isArray(raw)) return [];
  const out: Fam[] = [];
  for (const x of raw) {
    if (!isObj(x)) continue;
    const form = str(x.form);
    const ex = str(x.ex);
    const pos = FAM_POS[str(x.pos).toLowerCase()];
    if (form.length < 2 || form.length > 40 || !pos || ex.length < 8 || ex.length > 200 || !oneMark(ex)) continue;
    if (head && sameHead(form, head.replace(/^to /i, ''))) continue;
    const de = str(x.de);
    out.push({ form, pos, ...(de ? { de: de.slice(0, 80) } : {}), ex });
    if (out.length >= FAM_LIMIT) break;
  }
  return out;
}

/** Verknüpfte Karten („Gehört zusammen mit …“), tolerant. */
export function relOf(doc: Doc | undefined, self?: string): string[] {
  const raw = doc?.rel;
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((p): p is string => typeof p === 'string' && CARD_PATH.test(p) && p !== self))].slice(0, REL_LIMIT);
}

/** Stillgelegt als Doppel? Liefert den Gewinner (`merged.into`) oder `null`. */
export function mergedInto(doc: Doc | undefined): string | null {
  const m = doc?.merged;
  return isObj(m) && typeof m.into === 'string' && CARD_PATH.test(m.into) ? m.into : null;
}

// ---------------------------------------------------------------- Operationen

type Base = { t: number; st: string; why?: string };
/** `exDe`: deutsche Übersetzung des neuen Hauptsatzes `set.ex` (Polierrunde 2 Q1). */
export type FixOp = Base & { k: 'fix'; p: string; set: Partial<Record<'de' | 'word' | 'en' | 'pos' | 'ex' | 'def', { from: string | null; to: string }>>; exDe?: string };
export type MergeOp = Base & { k: 'merge'; keep: string; drop: string; kw: string; dw: string; ok: string };
export type LinkOp = Base & { k: 'link'; hs: Record<string, string> };
export type FamOp = Base & { k: 'fam'; p: string; w: string; from: Fam[] | null; fam: Fam[] };
export type SenseEntryOp = { pos: string; de: string; def?: string; pat?: string; sents: { en: string; de: string; cue?: string }[]; col?: { p: string; de: string; ex?: string }[] };
export type SenseOp = Base & { k: 'sense'; p: string; w: string; senses: SenseEntryOp[]; rank?: number[] };
export type SentOp = Base & { k: 'sent'; p: string; src: 'xEx' | 'wx' | 'sb' | 'col'; en: string; to?: string };
export type RestOp = Base & { k: 'rest'; p: string; on: boolean; w?: string };
export type Op = FixOp | MergeOp | LinkOp | FamOp | SenseOp | SentOp | RestOp;

/** Ergebnis für EIN Dokument: schreiben (`update`), schon so (`same`), übersprungen bzw. Fehler mit Grund. */
export type DocStep = { kind: 'write'; update: Doc } | { kind: 'same' } | { kind: 'skip'; msg: string } | { kind: 'err'; msg: string };

/** Pflege-Verlauf der Karte um einen Eintrag ergänzen (neueste zuletzt, höchstens HIST_LIMIT; der volle Auftrag bleibt in `vmod/care`). */
export function histWith(cur: Doc, e: { id: string; t: number; k: Op['k']; old: Doc }): unknown[] {
  const prev: unknown[] = Array.isArray(cur.care) ? (cur.care as unknown[]).filter((x) => !(isObj(x) && x.id === e.id)) : [];
  return [...prev, e].slice(-HIST_LIMIT);
}

/** Wertgleichheit wie JSON (Reihenfolge der Schlüssel egal). */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isObj(a) && isObj(b)) {
    const ka = Object.keys(a).filter((k) => a[k] !== undefined);
    const kb = Object.keys(b).filter((k) => b[k] !== undefined);
    return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
  }
  return false;
}

const futureLex = (doc: Doc): boolean => isObj(doc.lex) && typeof doc.lex.v === 'number' && doc.lex.v > 1;

/** Satz ohne Klammern (so wird er gezeigt und so ist seine Übersetzung `exDe` geschlüsselt). */
const plainSentence = (s: string): string => s.replace(/\[([^\]]*)\]/g, '$1').replace(/\s+/g, ' ').trim();

/**
 * Neuer Hauptsatz (Polierrunde 2 Q1, Emrah F1 = A): die Übersetzung kommt nach `exDe` (unter dem Schlüssel des neuen Satzes), der frühere
 * Hauptsatz bleibt als `found` `{en, de?, t, by}` stehen (Wortseite „Gefunden in“) – nur der ERSTE (der Fundsatz), nie überschrieben,
 * und nur, wenn sich der Satz wirklich ändert (eine neue Markierung desselben Satzes ist kein neuer Satz).
 */
function exExtras(cur: Doc, oldEx: string, newEx: string, de: string | undefined, id: string, t: number): Doc {
  const out: Doc = {};
  const curExDe = isObj(cur.exDe) ? cur.exDe : {};
  const key = exDeKey(plainSentence(newEx));
  if (de && str(curExDe[key]) !== de) out.exDe = { ...curExDe, [key]: de };
  const oldPlain = plainSentence(oldEx);
  if (oldPlain && exampleKey(oldPlain) !== exampleKey(plainSentence(newEx)) && !isObj(cur.found)) {
    const oldDe = str(curExDe[exDeKey(oldPlain)]);
    out.found = { en: oldEx, ...(oldDe ? { de: oldDe } : {}), t, by: `care:${id}` };
  }
  return out;
}

/** Korrektur (`fix`): jedes Feld nur, wenn es noch den erwarteten alten Wert hat; alle oder keins. */
export function fixStep(cur: Doc | undefined, op: FixOp, id: string, t: number): DocStep {
  if (!cur) return { kind: 'skip', msg: 'missing' };
  const chunk = op.p.startsWith('chunk/');
  const entries = Object.entries(op.set).filter((e): e is [keyof FixOp['set'], { from: string | null; to: string }] => !!e[1]);
  if (!entries.length) return { kind: 'err', msg: 'empty' };
  const update: Doc = {};
  const old: Doc = {};
  for (const [f, v] of entries) {
    if ((f === 'word' && chunk) || (f === 'en' && !chunk)) return { kind: 'err', msg: `field:${f}` };
    const now = str(cur[f]);
    const to = v.to.trim();
    if (now === to) continue;
    if (now !== (v.from ?? '').trim()) return { kind: 'skip', msg: `stale:${f}` };
    update[f] = to;
    old[f] = typeof cur[f] === 'string' ? cur[f] : null;
  }
  // Neuer Hauptsatz: Übersetzung und Fundsatz im selben Schritt. Steht der Satz schon da (Abbruch zwischen Schreiben und Status), fehlt aber
  // seine Übersetzung, wird nur sie nachgetragen (idempotent).
  const exTo = op.set.ex?.to.trim();
  const de = op.exDe?.trim() || undefined;
  if (exTo) Object.assign(update, exExtras(cur, typeof update.ex === 'string' ? str(cur.ex) : '', exTo, de, id, t));
  if (!Object.keys(update).length) return { kind: 'same' };
  return { kind: 'write', update: { ...update, care: histWith(cur, { id, t, k: 'fix', old }) } };
}

/**
 * Zusammenführen (`merge`), Schritt am Verlierer `drop`: stilllegen statt löschen. `hidden: true` (für alle Bereiche der App ausgeblendet),
 * `merged` (Gewinner, Zeit, Auftrag, ob schon vorher pausiert) und – mit Lernstand – `lex.of` (das Doppel-Zeichen der Wörter-App: nie in Plan,
 * Abfragen, Zählern). Lernstand und Antworten beider Karten bleiben unverändert stehen. `keep` = frischer Stand des Gewinners.
 */
export function mergeStep(drop: Doc | undefined, keep: Doc | undefined, op: MergeOp, id: string, t: number): DocStep {
  if (!drop || !keep) return { kind: 'skip', msg: 'missing' };
  if (!sameHead(cardHead(op.keep, keep), op.kw) || !sameHead(cardHead(op.drop, drop), op.dw)) return { kind: 'skip', msg: 'stale:head' };
  if (mergedInto(keep) || (isObj(keep.lex) && typeof keep.lex.of === 'string' && keep.lex.of)) return { kind: 'skip', msg: 'chain' };
  if (futureLex(drop)) return { kind: 'skip', msg: 'future' };
  const lex = isObj(drop.lex) ? drop.lex : null;
  const into = mergedInto(drop);
  if (into && into !== op.keep) return { kind: 'skip', msg: 'stale:merged' };
  if (lex && typeof lex.of === 'string' && lex.of && lex.of !== op.keep) return { kind: 'skip', msg: 'stale:of' };
  if (lex && lex.core === op.keep) return { kind: 'err', msg: 'core' };
  if (into === op.keep && drop.hidden === true && (!lex || lex.of === op.keep)) return { kind: 'same' };
  const wasHidden = drop.hidden === true;
  return {
    kind: 'write',
    update: {
      hidden: true,
      merged: into === op.keep && isObj(drop.merged) ? drop.merged : { into: op.keep, t, id, h: wasHidden ? 1 : 0 },
      ...(lex ? { lex: { of: op.keep } } : {}),
      care: histWith(drop, { id, t, k: 'merge', old: { hidden: typeof drop.hidden === 'boolean' ? drop.hidden : null } }),
    },
  };
}

/** Verknüpfen (`link`), Schritt an EINER Karte der Gruppe: `rel` um die anderen ergänzen (nie etwas entfernen). */
export function linkStep(cur: Doc | undefined, path: string, op: LinkOp, id: string, t: number): DocStep {
  if (!cur) return { kind: 'skip', msg: 'missing' };
  const want = op.hs[path];
  if (want === undefined || !sameHead(cardHead(path, cur), want)) return { kind: 'skip', msg: 'stale:head' };
  if (mergedInto(cur)) return { kind: 'skip', msg: 'merged' };
  const have = relOf(cur, path);
  const add = Object.keys(op.hs).filter((p) => p !== path && !have.includes(p));
  if (!add.length) return { kind: 'same' };
  const rel = [...have, ...add];
  if (rel.length > REL_LIMIT) return { kind: 'err', msg: 'rel_full' };
  return { kind: 'write', update: { rel, care: histWith(cur, { id, t, k: 'link', old: { rel: Array.isArray(cur.rel) ? cur.rel : null } }) } };
}

/** Wortfamilie (`fam`): `famx` setzen, wenn der bisherige Stand dem erwarteten entspricht; der alte Stand geht in den Verlauf. */
export function famStep(cur: Doc | undefined, op: FamOp, id: string, t: number): DocStep {
  if (!cur) return { kind: 'skip', msg: 'missing' };
  if (!sameHead(cardHead(op.p, cur), op.w)) return { kind: 'skip', msg: 'stale:head' };
  const now = cur.famx === undefined ? null : cur.famx;
  if (same(now, op.fam)) return { kind: 'same' };
  if (!same(now, op.from)) return { kind: 'skip', msg: 'stale:fam' };
  return { kind: 'write', update: { famx: op.fam, care: histWith(cur, { id, t, k: 'fam', old: { famx: now } }) } };
}

// ---------------------------------------------------------------- Pausieren (Emrah 28.12.2026)

/** Zuletzt pausiert (`on`) oder zurückgeholt, wann und von wem (`user` oder `care:<kennung>`), mit Grund. Tolerant; `null` = nie. */
export function restOf(doc: Doc | undefined): { on: boolean; t: number; by: string; why: string } | null {
  const r = doc?.rest;
  return isObj(r) && typeof r.t === 'number' ? { on: r.on === 1, t: r.t, by: str(r.by), why: str(r.why) } : null;
}

/**
 * Änderung für „Pausieren“/„Wieder üben“ auf dem frischen Dokument: `hidden` (für alle Bereiche der App: nie im Plan, nie fällig, kein Rückstand)
 * und wer es zuletzt war. Der Lernstand bleibt unberührt. `null` = schon so.
 */
export function restPatch(cur: Doc, on: boolean, by: string, t: number, why = ''): Doc | null {
  if ((cur.hidden === true) === on) return null;
  return { hidden: on, rest: { on: on ? 1 : 0, t, by, why: why.slice(0, 200) } };
}

/** Auftrag `rest`: eine jüngere eigene Wahl von Emrah gewinnt; zusammengeführte Karten bleiben, wie sie sind. */
export function restStep(cur: Doc | undefined, op: RestOp, id: string, t: number): DocStep {
  if (!cur) return { kind: 'skip', msg: 'missing' };
  if (op.w && !sameBare(cardHead(op.p, cur), op.w)) return { kind: 'skip', msg: 'stale:head' };
  if (mergedInto(cur)) return { kind: 'skip', msg: 'merged' };
  const last = restOf(cur);
  if (last?.by === 'user' && last.t > op.t && last.on !== op.on) return { kind: 'skip', msg: 'stale:user' };
  const update = restPatch(cur, op.on, `care:${id}`, t, op.why);
  if (!update) return { kind: 'same' };
  return { kind: 'write', update: { ...update, care: histWith(cur, { id, t, k: 'rest', old: { hidden: typeof cur.hidden === 'boolean' ? cur.hidden : null, rest: cur.rest ?? null } }) } };
}

// ---------------------------------------------------------------- Mehrere Bedeutungen (Emrah 30.11.2026, docs/umbau/vokabeln/bedeutungen.md S5)

/** Vergleichsschlüssel eines Satzes: klein, ohne Klammern und Satzzeichen (wie `exampleKey` in card.ts). */
const sentKey = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Neue Bedeutungen (`sense`, Emrah 30.11.2026: eine Karte je Wort) an DIESER Karte: jede Bedeutung, deren `de` noch nicht da ist (Karte oder
 * `mns`), kommt als `mns`-Eintrag dazu (`build` macht ihn, `null` = Satz ohne Fundstelle → Fehler). Höchstens 3 Bedeutungen insgesamt; passt
 * eine neue nicht mehr, wird nichts geschrieben (`err`/`too_many`). Alle schon da → `same`. `rank` (optional) wird `mrk`, wenn er genau die
 * Bedeutungen danach ordnet. Alter Stand im Pflege-Verlauf.
 */
export function senseStep(cur: Doc | undefined, op: SenseOp, id: string, t: number, build: (e: SenseEntryOp) => Doc | null): DocStep {
  if (!cur) return { kind: 'skip', msg: 'missing' };
  if (!sameBare(cardHead(op.p, cur), op.w)) return { kind: 'skip', msg: 'stale:head' };
  if (cur.hidden === true || mergedInto(cur)) return { kind: 'skip', msg: 'merged' };
  if (futureLex(cur)) return { kind: 'skip', msg: 'future' };
  const have: unknown[] = Array.isArray(cur.mns) ? [...(cur.mns as unknown[])] : [];
  const des = [str(cur.de), ...have.map((m) => (isObj(m) ? str(m.de) : ''))].filter(Boolean).map((d) => d.toLowerCase());
  const add: Doc[] = [];
  for (const [i, e] of op.senses.entries()) {
    if (des.includes(e.de.trim().toLowerCase())) continue;
    const m = build(e);
    if (!m) return { kind: 'err', msg: `ex:${i + 1}` };
    des.push(e.de.trim().toLowerCase());
    add.push(m);
  }
  const mns = [...have, ...add];
  const n = mns.length + 1;
  const rank = op.rank && op.rank.length === n && [...op.rank].sort().join() === Array.from({ length: n }, (_, i) => i).join() ? op.rank : null;
  // `rank` nur zusammen mit neuen Bedeutungen (data-guard Nr. 9): ein vorhandenes `mrk` bleibt sonst unverändert.
  if (!add.length) return { kind: 'same' };
  if (mns.length > MNS_LIMIT) return { kind: 'err', msg: 'too_many' };
  return { kind: 'write', update: { mns, ...(rank ? { mrk: rank } : {}), care: histWith(cur, { id, t, k: 'sense', old: { mns: have.length ? have : null, mrk: cur.mrk ?? null } }) } };
}
/** Höchstens so viele weitere Bedeutungen je Karte (`mns`; mit der Karte selbst 3). */
export const MNS_LIMIT = 2;

/** Eintrag einer Kartenliste (`wx`, `xEx`, `sb`, `col`) zu einem Satz: Index und Eintrag. Bei `col` zählt `ex` (sonst die Wendung `p`). */
export function sentAt(cur: Doc, src: SentOp['src'], en: string): { i: number; e: Doc } | null {
  const list: unknown[] = Array.isArray(cur[src]) ? (cur[src] as unknown[]) : [];
  const key = sentKey(en);
  for (const [i, e] of list.entries()) {
    if (!isObj(e)) continue;
    const text = src === 'col' ? str(e.ex) || str(e.p) : str(e.en);
    if (text && sentKey(text) === key) return { i, e };
  }
  return null;
}

/**
 * Satz stilllegen (`sent`): `bad: 1` und `why` am Eintrag, nie gelöscht; schon stillgelegt → `same`. Mit `to` (`<p>~2` bzw. `<p>~3`, Emrah
 * 30.11.2026: eine Karte je Wort) wandert der Satz zuerst in die weitere Bedeutung `mns[0]` bzw. `mns[1]` derselben Karte (`wx`, bei `col` als
 * Wortpartner), dann wird er an der alten Stelle stillgelegt – ein Schreibschritt.
 */
export function sentStep(cur: Doc | undefined, op: SentOp, id: string, t: number): DocStep {
  if (!cur) return { kind: 'skip', msg: 'missing' };
  const hit = sentAt(cur, op.src, op.en);
  let mn: { i: number; next: unknown[] } | null = null;
  if (op.to) {
    const m = /~([23])$/.exec(op.to);
    if (!m || op.to.replace(/~[23]$/, '') !== op.p) return { kind: 'err', msg: 'not_sibling' };
    const i = Number(m[1]) - 2;
    const list: unknown[] = Array.isArray(cur.mns) ? [...(cur.mns as unknown[])] : [];
    const target = list[i];
    if (!isObj(target)) return { kind: 'skip', msg: 'missing:to' };
    const e = hit?.e ?? null;
    const moved = e ? moveInto(target, op.src, e, id, t) : null;
    if (moved === 'full') return { kind: 'err', msg: 'to_full' };
    if (moved) {
      list[i] = moved;
      mn = { i, next: list };
    } else if (!hit) {
      // Schon umgezogen und stillgelegt (zweiter Lauf): nichts mehr zu tun.
      return { kind: 'skip', msg: 'missing:sent' };
    }
  }
  if (!hit) return { kind: 'skip', msg: 'missing:sent' };
  const already = hit.e.bad === 1 || hit.e.bad === true;
  if (already && !mn) return { kind: 'same' };
  const update: Doc = { care: histWith(cur, { id, t, k: 'sent', old: { src: op.src, i: hit.i, ...(mn ? { to: mn.i } : {}) } }) };
  if (!already) {
    const list = [...(cur[op.src] as unknown[])];
    list[hit.i] = { ...hit.e, bad: 1, why: (op.why ?? '').slice(0, 200), care: id };
    update[op.src] = list;
  }
  if (mn) update.mns = mn.next;
  return { kind: 'write', update };
}

/** Satz bzw. Wortpartner `e` in die Bedeutung `target` aufnehmen; `null` = steht schon dort, `full` = kein Platz. */
function moveInto(target: Doc, src: SentOp['src'], e: Doc, id: string, t: number): Doc | 'full' | null {
  if (src === 'col') {
    const col: unknown[] = Array.isArray(target.col) ? (target.col as unknown[]) : [];
    const p = str(e.p).toLowerCase();
    if (col.some((c) => isObj(c) && str(c.p).toLowerCase() === p)) return null;
    if (col.length >= COL_LIMIT) return 'full';
    const clean = Object.fromEntries(Object.entries(e).filter(([k]) => k !== 'bad' && k !== 'why' && k !== 'care'));
    return { ...target, col: [...col, { ...clean, care: id }] };
  }
  const en = str(e.en);
  const wx: unknown[] = Array.isArray(target.wx) ? (target.wx as unknown[]) : [];
  const have = [str(target.ex).replace(/\[([^\]]*)\]/g, '$1'), ...wx.map((x) => (isObj(x) ? str(x.en) : ''))].filter(Boolean).map(sentKey);
  if (have.includes(sentKey(en))) return null;
  if (wx.length >= WX_LIMIT) return 'full';
  const de = str(e.de);
  return { ...target, wx: [...wx, { en, ...(de ? { de } : {}), t, pv: `care:${id}`.slice(0, 60) }] };
}
/** Höchstens so viele Wortpartner je Bedeutung, wenn die Pflege einen dorthin mitnimmt (data-guard Nr. 11). */
export const COL_LIMIT = 6;
/** Höchstens so viele Claude-Sätze `wx` je Karte, wenn die Pflege einen Satz dorthin mitnimmt. */
export const WX_LIMIT = 8;

/** Anwendungsreihenfolge: nach Auftragszeit, dann Kennung. */
export const opOrder = (a: [string, Op], b: [string, Op]): number => a[1].t - b[1].t || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);

// ---------------------------------------------------------------- Anzeige auf der Wortseite (rein; hier statt in WordPage, Ladebudget)

export type FamRow = { form: string; pos: FamKind; de?: string };
const OLD_FAM: readonly FamPos[] = ['noun', 'verb', 'adj', 'adv'];

/** Wortfamilie zum Zeigen: geprüfte Liste `famx`, sonst das alte Format `fam` (`{noun, verb, adj, adv}`, C1-Paket, ohne Bedeutung). */
export function famRows(doc: Doc, head: string): FamRow[] {
  const list = famOf(doc, head);
  if (list.length) return list;
  const f = doc.fam;
  if (!isObj(f)) return [];
  const own = norm(head).replace(/^to /, '');
  return OLD_FAM.flatMap((pos) => {
    const form = str(f[pos]);
    return form && norm(form) !== own ? [{ form, pos }] : [];
  });
}

export type CardRef = { p: string; head: string; de: string };
type Cols = { vocab?: ReadonlyMap<string, Doc>; chunk?: ReadonlyMap<string, Doc> };
const docAt = (cols: Cols, p: string): Doc | undefined => {
  const [col, id] = p.split('/', 2);
  return (col === 'chunk' ? cols.chunk : col === 'vocab' ? cols.vocab : undefined)?.get(id ?? '');
};
const refOf = (cols: Cols, p: string): CardRef | null => {
  const d = docAt(cols, p);
  const head = cardHead(p, d);
  return d && head ? { p, head, de: str(d.de) } : null;
};

/** Verknüpfte Karten mit Stichwort und Bedeutung (fehlende und stillgelegte fallen weg). */
export function relRows(doc: Doc, path: string, cols: Cols): CardRef[] {
  return relOf(doc, path).flatMap((p) => {
    const r = refOf(cols, p);
    return r && !mergedInto(docAt(cols, p)) ? [r] : [];
  });
}

/** Stillgelegte Doppel, die in `path` zusammengeführt wurden (Verweis vom Gewinner auf den Verlierer). */
export function mergedFrom(path: string, cols: Cols): CardRef[] {
  const out: CardRef[] = [];
  for (const kind of ['vocab', 'chunk'] as const) for (const [id, d] of cols[kind] ?? []) if (mergedInto(d) === path) out.push({ p: `${kind}/${id}`, head: cardHead(`${kind}/${id}`, d), de: str(d.de) });
  return out;
}

/** Stichwort einer Karte im Bestand (für den Verweis auf den Gewinner), sonst der Pfad. */
export const headAt = (cols: Cols, p: string): string => refOf(cols, p)?.head ?? p;

/**
 * Früherer Hauptsatz (`found`, Polierrunde 2 Q1): gezeigter Satz ohne Klammern, Lage der Markierung und Übersetzung. Tolerant: fehlt oder
 * ungültig → `null`. Nur für die Wortseite („Gefunden in“), nie für Abfragen.
 */
export function foundOf(doc: Doc | undefined): { en: string; mark: [number, number] | null; de: string | null } | null {
  const f = doc?.found;
  if (!isObj(f)) return null;
  const raw = str(f.en);
  if (!raw || raw.length > 600) return null;
  const m = /\[([^\]]*)\]/.exec(raw);
  const start = m ? raw.slice(0, m.index).replace(/\[([^\]]*)\]/g, '$1').length : -1;
  return { en: plainSentence(raw), mark: m && start >= 0 ? [start, start + m[1]!.length] : null, de: str(f.de) || null };
}

/** Datum, das ein neuer Hauptsatz für die Satzwahl als „zuletzt gezeigt“ bekommt: lange her, also kommt er bald dran. */
export const ANCHOR_NEW_DAY = '2000-01-01';

/**
 * Hat die Pflege den Hauptsatz ersetzt (`found`), seit der Ankersatz zuletzt gezeigt wurde (oder nie)? Dann gilt der neue Satz für die
 * Satzwahl als lange nicht gezeigt (learning-scientist 12.12.2026, Q1 Punkt 2a): Sonst käme er bei einem schon eingeführten Wort nie in eine
 * Abfrage (`pickSentence` nimmt den Anker nach Tag 1 nur, wenn er schon gezeigt wurde) oder erbte das Datum des alten Satzes.
 */
export function anchorRenewed(doc: Doc | undefined, sn: readonly (readonly [string, string])[], dayOf: (ms: number) => string): boolean {
  const t = anchorSetAt(doc);
  if (t === null) return false;
  const shown = sn.find(([k]) => k === 'a')?.[1];
  return !shown || shown < dayOf(t);
}

const okTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/**
 * Wann der Hauptsatz zuletzt von der Pflege gesetzt wurde (Nachprüfung learning-scientist, Polierrunde 2): der jüngste `care`-Eintrag `fix` mit `ex`
 * in `old` – auch wenn der Hauptsatz vorher leer war (dann gibt es kein `found`) oder schon einmal erneuert wurde (`found` bleibt beim ersten).
 * Rückfall: `found.t`. `null` = nie von der Pflege gesetzt.
 */
function anchorSetAt(doc: Doc | undefined): number | null {
  let best: number | null = null;
  for (const e of Array.isArray(doc?.care) ? (doc.care as unknown[]) : []) if (isObj(e) && e.k === 'fix' && isObj(e.old) && 'ex' in e.old && okTime(e.t) && (best === null || e.t > best)) best = e.t;
  const f = doc?.found;
  if (best === null && isObj(f) && okTime(f.t)) best = f.t;
  return best;
}
