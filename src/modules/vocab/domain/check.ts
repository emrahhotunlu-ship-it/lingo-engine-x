import type { LexKind, Outcome } from './types';
import { numberRel, ownPlural, pluralOnly, sameComparison, sameIrregularVerb, UNCOUNT } from './wordForms';

// Wörter-Modul V2: Auswertung einer getippten Antwort (synthese M40 Regeln (a)–(h), M41 Auch richtig/Ausweichwort, M56 Kollokation,
// M78 Präposition/Muster, M79 Zählbarkeit, M81 Partikel/Stellung). Fest, nicht einstellbar. Rein: Wörterbuch und Listen kommen als Daten.
//
// Reihenfolge (M40): (g) angleichen → (h) britisch → Listen des Lehrers (Auch richtig, Ausweichwort, Kollokation, Muster, Plural, Stellung)
// → (c) Beugung → (f) Bindestrich/Leerzeichen → (b) Rechtschreibliste → (e) anderes echtes Wort → (a) Tippfehler → (d) Wortart/Ableitung.
// Die Listen des Lehrers stehen vor (c), weil sie genau festgelegte Antworten sind (*informations* ist „Plural falsch“, keine Beugung)
// und weil Strukturfehler (*discuss about*, *set up it*) sonst als „anderes Wort“ endeten. So landet *lead times* bei (c), nicht bei (e).

export type Target = {
  /** gesuchte Antwort genau so, wie sie in die Lücke gehört (z. B. `lead time`, `set it up`). */
  answer: string;
  k: LexKind;
  /** Wortart der Antwort (für (f)). */
  pos?: 'noun' | 'verb' | 'adj' | 'adv' | null;
  /** Varianten des Lexems (`gr.var`) und Synonyme dieses Satzes: „Auch richtig“. */
  syn?: readonly string[];
  /** britischer Wortschatz: „Auch richtig“ mit US-Hinweis. */
  uk?: readonly string[];
  /** einfachere Ausweichwörter dieses Satzes (M41). */
  evade?: readonly string[];
  /** bekannte falsche Verbindungen (M56: *hold a presentation*). */
  colloc?: readonly string[];
  /** bekannte falsche Muster (M78: *discuss about*). */
  prep?: readonly string[];
  /** nicht zählbar (M79): `gr.cnt === 'u'`. */
  uncount?: boolean;
  /** Wörter derselben Familie (M40d), zusätzlich zur Faustregel. */
  family?: readonly string[];
  /** Wort direkt vor bzw. nach der Lücke: mitgetippt ist es kein Sprachfehler (english-teacher V2). */
  before?: string;
  after?: string;
  /** Falscher Freund (für die Warum-Zeile: Hinweis `ff` statt `pair`). */
  ff?: boolean;
  /**
   * Infinitiv-„to“ am Anfang ist nie Pflicht (Live-Kommentar 23.11.2026): *be aware of* = *to be aware of*, in beide Richtungen. Nur das
   * eine Wort am Anfang; ein „to“ weiter hinten (*look forward to*) bleibt Pflicht. In der Lücke nur gesetzt, wenn sie kein „to“ enthält.
   */
  toFree?: boolean;
  /** Nur ohne Satz: bei „to be + Adjektiv/Partizip“ zählt auch die Form ohne „be“ (*aware of*). */
  beFree?: boolean;
  /**
   * Karte ohne Satz (Offensive O1): nichts gibt Zahl, Artikel oder Zeitform vor. Eine andere Zahl oder ein anderer Artikel ist dann richtig, eine
   * andere Zeitform nur ein Formhinweis – das Wort ist gewusst.
   */
  bare?: boolean;
  /** Die Lücke verlangt eine Zeit (`tenseOf`): dieselbe Wendung in der anderen Zeit ist gewusst, nur die Form weicht ab. */
  tense?: { want: 'past' | 'now'; other: readonly string[] };
  /** Hilfsverb vor der Lücke (*did*, *can*, *to*), das die Grundform verlangt: Grund bei *Did you left*. */
  helper?: string;
};

export type CheckDict = {
  /** echtes englisches Wort? (Wörterbuch der App; der Aufrufer liefert es). */
  isWord: (w: string) => boolean;
  /** Rechtschreibliste deutscher Lerner (M40b): falsch → richtig. */
  misspell: ReadonlyMap<string, string>;
  /** echte Verwechslungspaare (M40e, M14): Wort → Partner. */
  confusable: ReadonlyMap<string, readonly string[]>;
  /** britische Schreibweise → US (`toUSText`). */
  toUS: (s: string) => string;
  /** Deutsche Bedeutungen des Stichworts aus dem Wörterbuch (Emrah 05.11.2026: „grant“ = „gewähren“ galt als falsch), je Wortart. Fehlt = nur `de`. */
  senses?: (head: string) => ReadonlyArray<{ pos: string; de: string }>;
};

export type Check = {
  outcome: Outcome;
  /** Hinweis-Schlüssel für die Warum-Zeile (V3): z. B. `uk`, `grammar`, `plural`, `partner`, `article`. */
  note?: string;
  /** Fundstück aus einer Liste (Ausweichwort, falsche Verbindung, Rechtschreibung). */
  hit?: string;
  /** Nur bei `syn` ohne Satz: die deutsche Bedeutung, die beide Wörter gemeinsam haben (Warum: „… kann auch „…“ heißen“). */
  de?: string;
  /** Damerau-Abstand bei (a). */
  dist?: number;
};

const ARTICLES = /^(the|a|an)\s+/;
const POSSESSIVES = new Set(['my', 'your', 'his', 'her', 'its', 'our', 'their']);
const PRONOUNS = new Set(['it', 'them', 'him', 'her', 'me', 'us', 'you', 'this', 'that']);
export const PREPOSITIONS = new Set(['about', 'at', 'by', 'for', 'from', 'in', 'into', 'of', 'on', 'onto', 'to', 'until', 'with', 'within', 'over', 'under', 'against', 'towards', 'toward', 'through', 'during', 'since', 'after', 'before']);

/** Kurzformen gelten wie die Langform (*I'm* = *I am*, english-teacher V2, Charge 3 Teil 2). */
const CONTRACTIONS: readonly [RegExp, string][] = [
  [/\b(i|you|we|they)'re\b/g, '$1 are'],
  [/\bi'm\b/g, 'i am'],
  [/\blet's\b/g, 'let us'],
  [/\b(it|that|what|there|here|he|she|who)'s\b/g, '$1 is'],
  [/\b(i|you|we|they|he|she|it|that|there)'d\b/g, '$1 would'],
  [/\b(i|you|we|they|he|she|it|that|there)'ll\b/g, '$1 will'],
  [/\b(i|you|we|they)'ve\b/g, '$1 have'],
  [/\bcan't\b/g, 'cannot'],
  [/\bwon't\b/g, 'will not'],
  [/\b(do|does|did|is|are|was|were|has|have|had|would|should|could|must|need)n't\b/g, '$1 not'],
];

/** (g) Angleichen: Groß/klein, typografische Apostrophe und Anführungen, Leerraum, Satzzeichen am Rand, Kurzformen. */
export function normalize(s: string): string {
  let out = normalizeRaw(s);
  for (const [re, rep] of CONTRACTIONS) out = out.replace(re, rep);
  return out.replace(/\bcan not\b/g, 'cannot');
}

function normalizeRaw(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[‐-–]/g, '-')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'(]+|["'.,;:!?)]+$/g, '')
    .trim();
}

/** (g) Artikel vor dem Wort angleichen, wenn die Lösung keinen Artikel hat (*the lead time* → *lead time*). */
function dropArticle(input: string, answer: string): string {
  return ARTICLES.test(answer) ? input : input.replace(ARTICLES, '');
}

const tokens = (s: string): string[] => s.split(/\s+/).filter(Boolean);
const noApos = (s: string): string => normalizeRaw(s).replace(/'/g, '');
/** `raw` = Eingabe, wie getippt: nur der Apostroph einer Kurzform fehlt (*its your call*) → zählt mit. */
const inList = (x: string, l: readonly string[] | undefined, us: (s: string) => string, raw = ''): string | null => {
  for (const v of l ?? []) {
    const n = normalize(v);
    if (x === n || us(x) === us(n) || (raw && v.includes("'") && noApos(raw) === noApos(v))) return v;
  }
  return null;
};
/**
 * Tippfehler in einer Kurzform (*cant stand*, *it dosn't matter*, *thats why*)? Verglichen wird, wie es getippt wurde – aufgelöst (*cannot stand*) sähe
 * ein fehlender Apostroph wie ein anderes Wort aus. Genau ein Wort weicht um einen Buchstaben ab und ist nicht selbst eine Kurzform (*I'm rather*).
 */
function contractionTypo(raw: string, answer: string): boolean {
  const it = tokens(normalizeRaw(raw));
  const at = tokens(normalizeRaw(answer));
  const diff = it.length === at.length ? at.flatMap((w, i) => (w === it[i] ? [] : [i])) : [];
  if (diff.length !== 1) return false;
  const [x, y] = [it[diff[0]!]!, at[diff[0]!]!];
  return y.includes("'") && normalize(y) !== y && normalize(x) === x && damerau(x, y) === 1;
}

/** Damerau-Levenshtein (eingeschränkt, „optimal string alignment“): eine Vertauschung zählt 1. */
export function damerau(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min((d[i - 1]![j] as number) + 1, (d[i]![j - 1] as number) + 1, (d[i - 1]![j - 1] as number) + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, (d[i - 2]![j - 2] as number) + 1);
      d[i]![j] = v;
    }
  return d[m]![n] as number;
}

/** Beugungsformen eines Worts (-s/-es/-ies, -ed/-d/-ied, Doppelung, -ing, -er/-est). */
export function inflections(w: string): Set<string> {
  const out = new Set<string>();
  const add = (x: string) => x !== w && out.add(x);
  const e = w.endsWith('e');
  const y = /[^aeiou]y$/.test(w);
  const stem = e ? w.slice(0, -1) : w;
  const dbl = /[^aeiou][aeiou][bdgklmnprt]$/.test(w) ? w + w.slice(-1) : null;
  add(/(s|x|z|ch|sh)$/.test(w) ? `${w}es` : y ? `${w.slice(0, -1)}ies` : `${w}s`);
  add(e ? `${w}d` : y ? `${w.slice(0, -1)}ied` : `${w}ed`);
  add(`${stem}ing`);
  add(e ? `${w}r` : y ? `${w.slice(0, -1)}ier` : `${w}er`);
  add(e ? `${w}st` : y ? `${w.slice(0, -1)}iest` : `${w}est`);
  if (dbl) for (const s of ['ed', 'ing', 'er', 'est']) add(dbl + s);
  // Rückwärts: die Lösung ist schon gebeugt (*postponed*), die Eingabe die Grundform.
  for (const [suf, rep] of [['ies', 'y'], ['ied', 'y'], ['es', ''], ['s', ''], ['ed', ''], ['ed', 'e'], ['d', ''], ['ing', ''], ['ing', 'e'], ['er', ''], ['est', '']] as const)
    if (w.endsWith(suf) && w.length - suf.length >= 3) add(w.slice(0, -suf.length) + rep);
  if (/([bdgklmnprt])\1(ed|ing)$/.test(w)) add(w.replace(/([bdgklmnprt])\1(ed|ing)$/, '$1'));
  return out;
}

/** Genau ein Wort weicht ab; liefert die beiden Wörter. */
function oneTokenDiff(a: string[], b: string[]): [string, string] | null {
  if (a.length !== b.length) return null;
  let diff: [string, string] | null = null;
  for (let i = 0; i < a.length; i++)
    if (a[i] !== b[i]) {
      if (diff) return null;
      diff = [a[i] as string, b[i] as string];
    }
  return diff;
}

/** Gleicher Anfang, aber keine Familie. */
const NOT_FAMILY = new Set(['guardian', 'guardians', 'guardrail', 'guardrails']);

/** Faustregel Wortfamilie (M40d): gemeinsamer Anfang ≥ 5, oder ≥ 4 bei kurzen Wörtern (≥ 60 % des kürzeren). *decide/decision*, *manage/manager*. */
export function sameFamily(a: string, b: string, extra?: readonly string[]): boolean {
  if (a === b || (NOT_FAMILY.has(a) && NOT_FAMILY.has(b))) return false;
  if (extra?.some((x) => normalize(x) === a)) return true;
  if (a.includes(' ') || b.includes(' ')) return false;
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  return p >= 5 || (p >= 4 && p >= 0.6 * Math.min(a.length, b.length));
}

const isConfusable = (a: string, b: string, d: CheckDict) => !!d.confusable.get(b)?.includes(a) || !!d.confusable.get(a)?.includes(b);

/** Wortart ändert sich zwischen getrennter und verbundener Schreibung? (*follow up* Verb ↔ *follow-up* Nomen). */
function hyphenChangesPos(input: string, t: Target, answer: string): boolean {
  const spaced = (s: string) => s.includes(' ');
  if (spaced(answer) === spaced(input)) return false; // nur Bindestrich ↔ zusammen: gleiche Wortart (*e-mail/email*)
  // Nur mit Partikel am Ende ist die getrennte Schreibung ein Verb (*follow up*, *check in*, *break even*). „guard rail“ für „guardrail“ ist
  // bloß eine Schreibvariante (Befund B7); „a heads up“ ist getrennt genauso üblich.
  const parts = (spaced(answer) ? answer : input).split(' ');
  const end = parts.at(-1) as string;
  if (parts[0] === 'heads' || !(PARTICLES.has(end) || end === 'by' || end === 'even')) return false;
  const verbish = t.k === 'pv' || t.pos === 'verb';
  const nounish = t.pos === 'noun' || t.pos === 'adj';
  return spaced(answer) ? verbish || t.pos === undefined || t.pos === null : nounish || t.pos === undefined || t.pos === null;
}

/** Strukturfehler bei Mehrwort-Antworten: Pronomen falsch gestellt (M81 *set up it*). */
function isOrderError(inp: string[], ans: string[]): boolean {
  if (inp.length !== ans.length || inp.length < 3) return false;
  if ([...inp].sort().join(' ') !== [...ans].sort().join(' ')) return false;
  return inp.some((w, i) => PRONOUNS.has(w) && ans[i] !== w);
}

/** Präposition ergänzt, weggelassen oder getauscht (M78), sonst gleich. */
function isPrepError(inp: string[], ans: string[]): boolean {
  const strip = (l: string[]) => l.filter((w) => !PREPOSITIONS.has(w)).join(' ');
  if (strip(inp) !== strip(ans)) return false;
  const pi = inp.filter((w) => PREPOSITIONS.has(w)).join(' ');
  const pa = ans.filter((w) => PREPOSITIONS.has(w)).join(' ');
  return pi !== pa;
}

const DETS = new Set(['a', 'an', 'the']);
/** Partikeln der Phrasal Verbs (M81): ein anderer Partikel ist ein anderes Verb (*set out* ≠ *set up*). */
export const PARTICLES = new Set(['up', 'out', 'off', 'down', 'back', 'away', 'over', 'in', 'on', 'through', 'around', 'along', 'ahead', 'forward', 'aside']);

const erOf = (a: string, b: string) => [`${a}er`, `${a}r`, `${a}est`, `${a}st`, `${a.slice(0, -1)}ier`, `${a.slice(0, -1)}iest`, `${a}${a.slice(-1)}er`, `${a}${a.slice(-1)}est`].includes(b);
const ingOf = (a: string, b: string) => [`${a}ing`, `${a.slice(0, -1)}ing`, `${a}${a.slice(-1)}ing`].includes(b);
/** (c) Beugung; -er/-est ist bei Nomen/Verb Ableitung (ohne Wortart: Beugung), -ing ↔ Stamm beim Nomen ist Ableitung (d): *manage/manager*, *meet/meeting* (english-teacher V2). */
function isInfl(inp: string, ans: string, pos: Target['pos']): boolean {
  if (!inflections(ans).has(inp)) return false;
  if ((erOf(ans, inp) || erOf(inp, ans)) && (pos === 'noun' || pos === 'verb')) return false;
  if ((ingOf(ans, inp) || ingOf(inp, ans)) && pos === 'noun') return false;
  return true;
}

/**
 * Dasselbe Wort, nur andere Zahl? (`numPl` = gesucht ist die Mehrzahl, `numSg` = die Einzahl.) Bei Wendungen nur hinter dem ersten Wort (*files a
 * complaint* ist eine Verbform) und nicht nach „a/an“ (*a complaints* bleibt ein Grammatikfehler).
 */
function numNote(it: readonly string[], at: readonly string[], pos: Target['pos'], us: (s: string) => string): 'numPl' | 'numSg' | null {
  if (it.length !== at.length) return null;
  const i = it.findIndex((w, k) => us(w) !== us(at[k] as string));
  if (i < 0 || it.some((w, k) => k !== i && us(w) !== us(at[k] as string))) return null;
  if (pos !== 'noun' && (at.length === 1 || i === 0 || pos === 'verb')) return null;
  const rel = numberRel(us(it[i] as string), us(at[i] as string));
  if (!rel || (rel === 'sg' && i > 0 && /^an?$/.test(it[i - 1] as string))) return null;
  return rel === 'pl' ? 'numPl' : 'numSg';
}

/** Antwort auswerten. `raw` = Eingabe, wie getippt. */
export function checkAnswer(raw: string, t: Target, d: CheckDict): Check {
  let answer = normalize(t.answer);
  const uncount = !!t.uncount || (t.pos !== 'verb' && UNCOUNT.has(tokens(answer).at(-1) ?? ''));
  let input = normalize(raw);
  if (!input) return { outcome: 'dunno' };
  // *first come, first served*: das Komma ist nie Pflicht.
  if (answer.includes(',')) {
    const flat = (x: string) => x.replace(/\s*,\s*/g, ' ');
    if (flat(input) === flat(answer)) return { outcome: 'ok' };
    const hit = t.syn?.find((s) => flat(normalize(s)) === flat(input));
    if (hit) return { outcome: 'syn', hit };
  }
  // Infinitiv-„to“ (und ohne Satz bei „to be + Adjektiv“ auch „be“) angleichen, bevor verglichen wird: sonst wäre *be aware of* für
  // *to be aware of* ein Präpositionsfehler (Live-Kommentar 23.11.2026). Tippfehler im Rest bleiben Tippfehler.
  if (t.toFree) {
    answer = answer.replace(/^to /, '');
    input = input.replace(/^to /, '');
    if (t.beFree && /^be /.test(answer) && !/^be /.test(input)) input = `be ${input}`;
    if (input === answer) return { outcome: 'ok' };
  }
  // (g) Kurzformen in beide Lesarten: *she's been* = *she has been*, *I'd sent* = *I had sent* (english-teacher V2)
  const hadHas = (x: string) => normalize(normalizeRaw(x).replace(/\b(it|that|what|there|here|he|she|who)'s\b/g, '$1 has').replace(/\b(i|you|we|they|he|she|it|that|there)'d\b/g, '$1 had'));
  const alt = hadHas(raw);
  const altAns = hadHas(t.answer);
  if ((alt !== input && (alt === answer || dropArticle(alt, answer) === answer)) || (altAns !== answer && (input === altAns || alt === altAns))) return { outcome: 'ok' };
  // Mitgetipptes Nachbarwort aus dem Satz (*to discuss*, wenn „to“ vor der Lücke steht; *responsible for*, wenn „for“ folgt): kein Fehler.
  {
    const b = t.before ? normalize(t.before) : '';
    const a = t.after ? normalize(t.after) : '';
    let x = input;
    if (b && x.startsWith(`${b} `)) x = x.slice(b.length + 1);
    if (a && x.endsWith(` ${a}`)) x = x.slice(0, -(a.length + 1));
    if (t.pos === 'verb' && !/^to /.test(answer)) x = x.replace(/^to /, '');
    if (x !== input && (x === answer || dropArticle(x, answer) === answer)) return { outcome: 'ok', note: 'gap' };
  }
  // *few* (kaum welche) und *a few* (ein paar) sind Gegenteile, *little* und *a little* ebenso: hier ist das „a“ kein Beiwerk.
  if (/^(few|little)$/.test(answer) && input === `a ${answer}`) return { outcome: 'other' };
  // (g) Artikel, Groß/klein, Apostrophe. Bei nicht Zählbarem bleibt „a/an“ stehen: *a feedback* ist ein Zählbarkeitsfehler (M79).
  const noArt = uncount && /^an? /.test(input) ? input : dropArticle(input, answer);
  if (noArt === answer) return { outcome: 'ok', ...(noArt !== input ? { note: 'article' } : {}) };
  // *a little* für *kind of*: der Artikel gehört zur gleichwertigen Antwort.
  const whole = input;
  input = noArt;
  // (h) britische Schreibweise ist richtig (A7)
  if (d.toUS(input) === d.toUS(answer)) return { outcome: 'ok', note: 'uk' };

  if (contractionTypo(raw, t.answer)) return { outcome: 'typo', dist: 1 };

  // Listen des Lehrers (genau festgelegte Antworten)
  const us = d.toUS;
  let hit = inList(input, t.syn, us, raw) ?? inList(whole, t.syn, us);
  if (hit) return { outcome: 'syn', hit };
  hit = inList(input, t.uk, us);
  if (hit) return { outcome: 'syn', hit, note: 'uk' };
  hit = inList(input, t.evade, us);
  if (hit) return { outcome: 'evade', hit };
  hit = inList(input, t.colloc, us);
  if (hit) return { outcome: 'colloc', hit, note: 'partner' };
  hit = inList(input, t.prep, us);
  if (hit) return { outcome: 'prep', hit };
  const it = tokens(input);
  const at = tokens(answer);
  if (uncount) {
    if (/^an? /.test(input) && it.slice(1).join(' ') === answer) return { outcome: 'plural', note: 'plural', hit: input };
    const last = at.at(-1) as string;
    const il = it.at(-1) as string;
    if (it.length === at.length && it.slice(0, -1).join(' ') === at.slice(0, -1).join(' ') && (il === `${last}s` || il === `${last}es`)) return { outcome: 'plural', note: 'plural' };
  }
  if (isOrderError(it, at)) return { outcome: 'order', note: 'particle' };
  // M81: anderer Partikel beim Phrasal Verb = anderes Verb (*take on* statt *take over*), vor der Präpositions-Regel (english-teacher V2).
  {
    const d1 = oneTokenDiff(it, at);
    if (d1 && t.k === 'pv' && PARTICLES.has(d1[0]) && PARTICLES.has(d1[1])) return { outcome: 'other', note: 'particle' };
  }
  // M78: Präposition ergänzt, weggelassen oder getauscht, auch bei einem Lösungswort (*discuss about*); nicht, wenn die Präposition selbst die Lösung ist (*by/until*).
  if ((at.length > 1 || !PREPOSITIONS.has(at[0] as string)) && isPrepError(it, at)) return { outcome: 'prep' };

  // Andere Zeit (*It takes me* statt *It took me*, Emrah 29.12.2026): oft passen beide in den Satz. Das Wort ist gewusst, wie bei der Zahl unten.
  if (t.tense && inList(input, t.tense.other, us)) return { outcome: 'typo', note: t.tense.want === 'past' ? 'tensePast' : 'tenseNow', dist: 0 };

  // (c) Beugung: gleicher Stamm, nur die Endung (bei Mehrwort genau ein Wort)
  const tok = oneTokenDiff(it, at);
  const flat = (s: string) => s.replace(/[\s-]+/g, '');
  // Offensive O1: nur die Zahl weicht ab (auch zusammen mit Bindestrich/Leerzeichen, *guard rails* für *guardrail*). Ohne Satz ist beides richtig;
  // im Satz ist das Wort gewusst („Wort richtig, hier Einzahl“): zählt wie ein Tippfehler, kein Rückfall, keine Wiederkehr in der Runde.
  if (tok && t.pos !== 'verb' && ownPlural(tok[0], tok[1])) return { outcome: 'other' };
  if (tok && pluralOnly(tok[0], tok[1])) return { outcome: 'typo', note: 'form', dist: 0 };
  const num = numNote(it, at, t.pos, us) ?? (t.pos === 'noun' ? numNote([flat(input)], [flat(answer)], 'noun', us) : null);
  if (num) return t.bare ? { outcome: 'ok', note: num } : { outcome: 'typo', note: num, dist: 0 };
  // „a“ + Mehrzahl (*file a complaints*): Grammatikfehler mit eigenem Grund.
  if (tok) {
    const i = it.findIndex((w, k) => w !== at[k]);
    if (i > 0 && /^an?$/.test(it[i - 1] as string) && numberRel(tok[0], tok[1]) === 'sg') return { outcome: t.bare ? 'typo' : 'infl', note: 'afterA', ...(t.bare ? { dist: 0 } : {}) };
  }
  // Beugung, auch unregelmäßig (*brought up*) und in britischer Schreibweise. Ohne Satz verlangt nichts eine bestimmte Form: Wort gewusst.
  if (tok && (isInfl(us(tok[0]), us(tok[1]), t.pos) || (t.pos !== 'noun' && (sameIrregularVerb(tok[0], tok[1]) || sameComparison(tok[0], tok[1])))))
    return t.bare ? { outcome: 'typo', note: 'form', dist: 0 } : { outcome: 'infl', note: t.helper ? `helper:${t.helper}` : 'grammar' };
  if (t.bare && at.length > 1 && it.filter((w) => !DETS.has(w)).join(' ') === at.filter((w) => !DETS.has(w)).join(' ')) return { outcome: 'ok', note: 'article' };
  // Artikel und Pronomen sind Grammatik, kein falsches Partnerwort (*raise a question* statt *raise the question*, *set them up*).
  if (tok && DETS.has(tok[0]) && DETS.has(tok[1])) return /^an?$/.test(tok[0]) && /^an?$/.test(tok[1]) ? { outcome: 'typo', dist: 1, note: 'an' } : { outcome: 'infl', note: 'article' };
  if (tok && ((PRONOUNS.has(tok[0]) && PRONOUNS.has(tok[1])) || (POSSESSIVES.has(tok[0]) && POSSESSIVES.has(tok[1])))) return { outcome: 'infl', note: 'grammar' };
  if (at.length > 1 && it.join(' ') !== at.join(' ') && it.filter((w) => !DETS.has(w)).join(' ') === at.filter((w) => !DETS.has(w)).join(' ')) return { outcome: 'infl', note: 'article' };

  // (f) Bindestrich und Leerzeichen
  if (flat(input) === flat(answer)) return hyphenChangesPos(input, t, answer) ? (t.bare ? { outcome: 'typo', note: 'form', dist: 0 } : { outcome: 'hyph', note: 'pos' }) : { outcome: 'ok', note: 'hyphen' };

  // Kollokation: bei Mehrwort-Lösungen genau ein anderes echtes Wort, das kein Funktionswort ist (*do a decision*)
  if (tok && at.length > 1 && !PREPOSITIONS.has(tok[0]) && !PREPOSITIONS.has(tok[1]) && d.isWord(tok[0]) && !sameFamily(tok[0], tok[1]) && !isConfusable(tok[0], tok[1], d))
    return { outcome: 'colloc', hit: tok[0], note: 'partner' };

  // (b) Rechtschreibliste deutscher Lerner: Formfehler mit eigener Erklärung, nie „fast richtig“
  const words = it.map((w, i) => (d.misspell.get(w) === at[i] ? w : null)).filter(Boolean);
  if (it.length === at.length && words.length && it.every((w, i) => w === at[i] || d.misspell.get(w) === at[i])) return { outcome: 'spell', hit: words[0] as string };

  // (e) anderes echtes Wort: nie Tippfehler (Verwechslungspaar oder Wort außerhalb der Familie)
  const a1 = tok ? tok[1] : answer;
  const i1 = tok ? tok[0] : input;
  if (isConfusable(i1, a1, d)) return { outcome: 'other', note: t.ff ? 'ff' : 'pair', hit: i1 };
  if (d.isWord(i1) && !sameFamily(i1, a1, t.family)) return { outcome: 'other' };

  // (a) Tippfehler: 1 Fehler (Vertauschung = 1) ab 5 Buchstaben, ohne dass ein echtes Wort entsteht
  const dist = damerau(input, answer);
  if (dist === 1 && answer.replace(/[^a-z]/g, '').length >= 5 && !d.isWord(i1)) return { outcome: 'typo', dist };

  // (d) Wortart oder Ableitung (*decide* statt *decision*)
  if (sameFamily(i1, a1, t.family)) return { outcome: 'pos', note: 'pos' };
  return { outcome: 'wrong' };
}
