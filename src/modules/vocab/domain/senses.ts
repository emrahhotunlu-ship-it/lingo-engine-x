import { isWrongLang, toUSText } from '../shared';
import { bracketed, exDeKey, locateGap } from './card';
import { acceptKnow, type KnowCol, senseStems, sharesRun } from './know';
import { waitOf } from './senseWait';
import type { Lex } from './types';

// Mehrere Bedeutungen je Wort (Emrah 30.11.2026, docs/umbau/vokabeln/bedeutungen.md), rein gerechnet, ohne Datenbank.
//  S1 Geschwister-Karte: eigenes Dokument `vocab/<kennung>~<n>` (n = 2, 3) mit demselben Stichwort `word`, eigener Bedeutung, eigenen Sätzen,
//     Wortpartnern und eigenem Lernstand. `lex.sense` zeigt auf die erste Bedeutung (Hauptkarte), `sw` (wartet auf) auf die vorige Bedeutung.
//  S2 Nacheinander: eine Karte mit `sw` wird nicht eingeführt, solange die vorige nicht SITZT (`senseSits`); bis dahin ist sie kein neues Wort.
//  S3 Prüfung der Vorlage `word-senses@1` je Bedeutung (`acceptSenses`): ein schlechter Eintrag fällt allein weg; bleibt nur eine Bedeutung,
//     entstehen keine Geschwister.
//  S4 Übung „Welche Bedeutung ist hier gemeint?“ (`senseSlot`, `senseChoice`): Satz mit dem Wort, Auswahl unter den deutschen Bedeutungen der
//     eingeführten Geschwister.

type Doc = Record<string, unknown>;
const isObj = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
/** Noch nicht eingeführt (wie `isNewLex` in catalog.ts; hier eigen, weil catalog.ts diese Datei nutzt). */
const isNewLex = (l: Pick<Lex, 'intro'>): boolean => l.intro === null;

/** Höchstens so viele Bedeutungen je Wort (Hauptkarte + 2 Geschwister). */
export const SENSE_MAX = 3;
/** Version der Vorlage, die Geschwister anlegt (Herkunft `origin.ref`, Sätze `pv`). */
export const SENSES_PV = 'word-senses@1';

// ---------------------------------------------------------------- S1 Kennung

/** Kennung einer Geschwister-Karte: `<kennung der Hauptkarte>~<n>`, n = 2 … SENSE_MAX. */
const SIB_ID = /^(.+)~([2-9])$/;

/** Pfad der n-ten Bedeutung (n = 1 → Hauptkarte selbst). Nur `vocab/`. */
export function sensePath(main: string, n: number): string {
  return n <= 1 ? main : `${main}~${n}`;
}

/** Nummer der Bedeutung aus dem Pfad (Hauptkarte 1, `~2` → 2). */
export function senseNo(path: string): number {
  const m = SIB_ID.exec(path.slice(path.indexOf('/') + 1));
  return m ? Number(m[2]) : 1;
}

/** Ist der Pfad eine Geschwister-Karte (Kennung mit `~n`)? */
export const isSiblingPath = (path: string): boolean => senseNo(path) > 1;

/** Hauptkarte einer Gruppe: `lex.sense`, sonst die Kennung ohne `~n`, sonst der Pfad selbst. */
export function mainOf(path: string, lex: Pick<Lex, 'sense'> | null | undefined): string {
  if (lex?.sense) return lex.sense;
  const m = SIB_ID.exec(path.slice(path.indexOf('/') + 1));
  return m ? `${path.slice(0, path.indexOf('/'))}/${m[1]}` : path;
}

export { senseSits, SITS_MIN_DAYS, SITS_MIN_LV, waitOf, waits } from './senseWait';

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
export const SENSES_EXAMPLE_SENTENCES: readonly string[] = [
  'The bank adds a small charge for every transfer to a foreign account.',
  'Delivery is free, but there is an extra charge for weekend service.',
  'The police dropped the charge against the driver after they watched the video.',
  'The former manager now faces a charge of fraud in a federal court.',
];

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

// ---------------------------------------------------------------- S1 Anlegen (rein: was geschrieben wird)

/** Satz mit der Fundstelle in eckigen Klammern (`ex`-Format) oder `''`. */
export function markedEx(en: string, head: string, pv: boolean): string {
  const g = locateGap(en, head, { pv });
  return g ? bracketed(g) : '';
}

export type SiblingInput = {
  /** Pfad und frischer Stand der Hauptkarte. */
  main: string;
  mainDoc: Doc;
  /** Lexem für die neue Karte (Art und Rang wie die Hauptkarte, `sense` = Hauptkarte); der Aufrufer baut es (Planer). */
  lex: Lex;
  /** Nummer der Bedeutung (2, 3) und Pfad der vorigen (`sw`). */
  n: number;
  prev: string;
  sense: Sense;
  nowMs: number;
  today: string;
  /** Herkunft (`word-senses@1` bzw. Pflege-Auftrag `care:<kennung>`). */
  ref: string;
};

/** Dokument einer Geschwister-Karte, oder `null`, wenn der erste Satz keine Fundstelle hat. */
export function siblingDoc(i: SiblingInput): { path: string; doc: Doc } | null {
  const head = str(i.mainDoc.word);
  const [first, ...rest] = i.sense.sents;
  if (!head || !first) return null;
  const pv = i.lex.k === 'pv';
  const ex = markedEx(first.en, head, pv);
  if (!ex) return null;
  const id = `${i.main.slice(i.main.indexOf('/') + 1)}~${i.n}`;
  // Stichwort in der Form der eigenen Wortart (wie `displayWord` beim Speichern): Verben mit „to“, alles andere ohne („to treat“ → Nomen „treat“).
  const base = head.replace(/^to\s+/i, '');
  const word = i.sense.pos === 'verb' && !/\s/.test(base) ? `to ${base}` : base;
  const order = typeof i.mainDoc.order === 'number' ? i.mainDoc.order + i.n / 10 : i.nowMs;
  const level = str(i.mainDoc.level) || 'B2';
  const src = typeof i.mainDoc.src === 'string' ? i.mainDoc.src : 'lookup';
  return {
    path: `vocab/${id}`,
    doc: {
      id,
      word,
      pos: cardPos(i.sense.pos),
      de: i.sense.de,
      def: i.sense.def,
      ex,
      exDe: { [exDeKey(first.en)]: first.de },
      // Hinweiswörter je Satz (Schlüssel wie `exDe`), für das Warum der Bedeutungs-Übung.
      ...(i.sense.sents.some((x) => x.cue) ? { scue: Object.fromEntries(i.sense.sents.filter((x) => x.cue).map((x) => [exDeKey(x.en), x.cue])) } : {}),
      ...(i.sense.pat ? { pat: i.sense.pat } : {}),
      // Der zweite Satz geht wie die Claude-Sätze schwacher Wörter in `wx` (sofort für Abfragen, gemeldet → nie mehr gezeigt).
      wx: rest.map((s) => ({ en: s.en, de: s.de, sit: s.sit, t: s.t, pv: s.pv })),
      col: i.sense.col,
      level,
      state: 'new',
      S: 0,
      D: 5,
      last: 0,
      due: 0,
      reps: 0,
      lapses: 0,
      modes: {},
      order,
      src,
      added: i.today,
      origin: { v: 1, kind: 'ai', ref: i.ref.slice(0, 120), t: Math.floor(i.nowMs) },
      sw: i.prev,
      lex: i.lex,
    },
  };
}

/** Ergänzung der Hauptkarte aus ihrer Bedeutung: nur fehlende `pos`/`def` (nie überschreiben). `null` = nichts zu tun. */
export function mainPatch(cur: Doc, s: Sense): Doc | null {
  const patch: Doc = {};
  if (!str(cur.pos)) patch.pos = cardPos(s.pos);
  if (!str(cur.def)) patch.def = s.def;
  return Object.keys(patch).length ? patch : null;
}

/** Hat die Hauptkarte schon Geschwister (irgendeine `~n` im Bestand) bzw. ist sie selbst eine? Dann legt S3 nichts an. */
export function hasSenses(main: string, paths: Iterable<string>, mainDoc: Doc | undefined): boolean {
  if (isSiblingPath(main)) return true;
  if (mainDoc && isObj(mainDoc.lex) && typeof mainDoc.lex.sense === 'string' && mainDoc.lex.sense) return true;
  for (const p of paths) if (p !== main && p.startsWith(`${main}~`)) return true;
  return false;
}

// ---------------------------------------------------------------- Gruppe (Wortseite, Übung)

export type SenseMember = { path: string; n: number; de: string; def: string; pos: string; lex: Lex | null; wait: string | null };

/**
 * Alle Bedeutungen der Gruppe von `path` (Hauptkarte + Karten mit `lex.sense` = Hauptkarte bzw. Kennung `~n`), sortiert nach Nummer. Ausgeblendete,
 * zusammengeführte und Doppel (`lex.of`) fallen weg. `docs` = Pfad → Dokument, `lexOf` liest das Lexem.
 */
export function senseGroup(path: string, docs: ReadonlyMap<string, Doc>, lexOf: (d: Doc, path: string) => Lex | null): SenseMember[] {
  if (!path.startsWith('vocab/')) return [];
  const own = docs.get(path);
  const main = mainOf(path, own ? lexOf(own, path) : null);
  const out: SenseMember[] = [];
  for (const [p, d] of docs) {
    if (p !== main && !p.startsWith(`${main}~`)) continue;
    if (d.hidden === true || isObj(d.merged)) continue;
    const lex = lexOf(d, p);
    if (lex?.of) continue;
    if (p !== main && lex?.sense && lex.sense !== main) continue;
    out.push({ path: p, n: senseNo(p), de: str(d.de), def: str(d.def), pos: str(d.pos), lex, wait: waitOf(d, p) });
  }
  return out.sort((a, b) => a.n - b.n || a.path.localeCompare(b.path));
}

// ---------------------------------------------------------------- S4 „Welche Bedeutung ist hier gemeint?“

/** Ab dieser Stufe (des gefragten Worts) kann eine Verstehen-Abfrage die Bedeutungs-Auswahl sein. */
export const SENSE_MIN_LV = 3;
/** Höchstens jede so vielte Verstehen-Abfrage eines Worts (wie die Wortfamilie: gelegentlich, nie zweimal in Folge). */
export const SENSE_EVERY = 3;
/** Verstehen-Formen, die eine Bedeutungs-Auswahl ersetzen darf (alle mit Antwort „Bedeutung“ bzw. Hören; nie das Aufdecken). */
const U_FORMS = ['meaning', 'tone_mean', 'listen', 'tiles', 'dictation'] as const;

/**
 * Ist die nächste Verstehen-Abfrage dieses Worts der Platz für die Bedeutungs-Auswahl? Gezählt über die Verstehen-Abfragen in `fq.h` (die Auswahl
 * selbst zählt dort nicht, sie setzt nur `fq.l = 'choice'`: nie zweimal in Folge). Ab Stufe 3 jede 3.; bei einer weiteren Bedeutung (`lex.sense`)
 * ist schon die ERSTE Verstehen-Abfrage nach der Einführung die Auswahl (learning-scientist 30.11.2026, Nr. 3: gleich unterscheiden lernen).
 */
export function senseSlot(l: Lex): boolean {
  if (isNewLex(l) || l.fq?.l === 'choice') return false;
  const h = l.fq?.h ?? {};
  const n = U_FORMS.reduce((a, f) => a + (h[f]?.[0] ?? 0), 0);
  if (l.sense && n === 0) return true;
  if (l.lv < SENSE_MIN_LV) return false;
  return n % SENSE_EVERY === SENSE_EVERY - 1;
}

export type SenseChoice = { options: string[]; right: number; paths: string[]; defs: string[] };

/**
 * Auswahl für die Karte `path`: die deutschen Bedeutungen aller EINGEFÜHRTEN Bedeutungen der Gruppe (mindestens 2, die gefragte eingeschlossen),
 * in fester, je Lerntag gemischter Reihenfolge. `null` = keine Übung möglich (zu wenig eingeführt, Bedeutungen gleich lautend).
 */
export function senseChoice(path: string, group: readonly SenseMember[], seed: number): SenseChoice | null {
  const intro = group.filter((m) => m.lex && !isNewLex(m.lex) && m.de);
  if (intro.length < 2 || !intro.some((m) => m.path === path)) return null;
  const keys = new Set(intro.map((m) => m.de.toLowerCase()));
  if (keys.size !== intro.length) return null;
  const order = intro.map((m, i) => ({ m, k: (seed + i * 7919) % 9973 })).sort((a, b) => a.k - b.k || a.m.n - b.m.n);
  const list = order.map((x) => x.m);
  return { options: list.map((m) => m.de), right: list.findIndex((m) => m.path === path), paths: list.map((m) => m.path), defs: list.map((m) => m.def) };
}
