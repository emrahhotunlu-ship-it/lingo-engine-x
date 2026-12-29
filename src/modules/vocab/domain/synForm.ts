import { pluralsOf, VERB_FORMS, type VerbForm, verbForms, verbTo } from './wordForms';

// Alltagsliste (28.12.2026): Gleichwertiges („passt auch“) und Verwechslungen stehen dort in der Grundform mit Platzhaltern (*decline*, *drive
// someone*, *cross your fingers*). In der Lücke gilt nur die Form, die auch das Gesuchte dort hat: *turned down* → *declined*, *gave her a ride*
// → *drove her*, *keeping my fingers crossed* → *crossing my fingers*. Rein, ohne Wörterbuch.

const WHO = new Set(['me', 'you', 'him', 'her', 'us', 'them', 'myself', 'yourself', 'himself', 'herself', 'ourselves', 'themselves']);
const POSS = new Set(['my', 'your', 'his', 'her', 'its', 'our', 'their']);
/** *yourself* richtet sich nach der Person davor (*I enjoyed myself*). */
const SELF: Readonly<Record<string, readonly string[]>> = { i: ['myself'], you: ['yourself', 'yourselves'], he: ['himself'], she: ['herself'], it: ['itself'], we: ['ourselves'], they: ['themselves'] };
const SELVES = Object.values(SELF).flat();
/** Dasselbe für *your* einer Tätigkeit (*set an alarm* → *I set my alarm*); *it's your call* und *in your opinion* bleiben. */
const OWN: Readonly<Record<string, string>> = { myself: 'my', yourself: 'your', yourselves: 'your', himself: 'his', herself: 'her', itself: 'its', ourselves: 'our', themselves: 'their' };
/** *get on my nerves* → *annoy me*: die Person zum Besitzwort von *someone's*. */
const OF: Readonly<Record<string, string>> = { my: 'me', your: 'you', his: 'him', her: 'her', its: 'it', our: 'us', their: 'them' };
/** Objekt direkt vor der Lücke (*I heard him …*, *I told her to …*): es handelt. */
const OBJECT: Readonly<Record<string, string>> = { me: 'i', him: 'he', her: 'she', us: 'we', them: 'they' };
const NOT_DOING = /'|^(?:it|that|this|what|in|on|at|to|for|from|off|by|with|out|up|of|as)$/;
/** Ohne Satz getippte Platzhalter. */
const SOMEONE = new Set(['someone', 'somebody', 'sb', 'sb.']);
/** Personen nach *the* und *my*, die ohne Satz für *someone* stehen dürfen (*give my sister a hand*) – sonst gälte *take the bus* als *take someone*. */
const PEOPLE = new Set('team kids kid boss client clients guest guests family friend friends sister brother mom mother dad father parents son daughter children child neighbor neighbors colleague colleagues coworker coworkers husband wife customer customers guys girl boy man woman people group others baby teacher company'.split(' '));

/** Wie das Gesuchte in dieser Lücke steht. `be` = das Wort für *be* genau so (*was*); `who`, `whose` und `poss` = was für *someone*, *someone's* und *your* steht, `self` = was für *yourself* dort passt, `aux` = Grundform nach Hilfsverb, *to* oder in einer Aufforderung, `by` = wer davor steht. */
export type Use = { forms: readonly VerbForm[]; be: string | null; plural: boolean; who: string | null; whose: string | null; poss: string | null; self: readonly string[]; aux: boolean; by: Subject };

const words = (s: string): string[] => s.replace(/[’‘]/g, "'").trim().split(/\s+/).filter(Boolean);
const low = (s: string): string => s.toLowerCase();

/** Grundform mit Hilfsverb davor (*did you put off*, *had to put off*), Vollendung oder „be“ davor (*has put off*, *was turned down*)? */
const AUX = /(?:^| )(?:to|do|does|did|can|could|will|would|shall|should|may|might|must|cannot|let|let's|please|(?:do|does|did|ca|could|wo|would|should|must)n't|\S+'(?:ll|d))(?: \S+){0,2}$/;
const PERFECT = /(?:^| )(?:have|has|had|having|\S+'ve|(?:have|has|had)n't)(?: \S+){0,2}$/;
const PASSIVE = /(?:^| )(?:am|is|are|was|were|be|been|being|get|gets|got)(?: \S+ly)?$/;

/** Mehrzahl ohne -s (*the kids and the children put off*). */
const MANY = /(?:^| )(?:people|children|men|women|police|feet|teeth|mice|fish|sheep|staff|data|media|crew|\S*folk)$| and (?:\S+ )*\S+$/;
const tail = (before: string): string => low(before.split(/[,;:–]/).at(-1)!.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim());
/** Das Subjekt direkt vor der Lücke, Adverbien überlesen: ich · Einzahl · Mehrzahl (auch *you*) · keins (Aufforderung) · unklar. */
const SUBJECTS: readonly [RegExp, string][] = [[/^i /, 'i'], [/^(?:he|she|it|this|that|someone|everyone|nobody) /, 'one'], [/^(?:we|you|they|these|those|people|(?:the|my|your|his|her|our|their) [a-z]*[^s\W]s) /, 'many'], [/^(?:the|a|an|my|your|his|her|our|their) /, 'one']];
type Subject = 'i' | 'one' | 'many' | 'none' | null;
function subjectOf(before: string): Subject {
  // *Call him now and …*, *You should sit down and …*: das Subjekt steht vor dem ersten Verb, nicht vor dem „and“.
  const and = / (?:and|or|but)$/.test(tail(before)) ? tail(before) : null;
  if (and) return /(?:^| )(?:to|can|could|will|would|should|must|might|may|let's|\S+'(?:ll|d))(?: |$)/.test(and) ? 'none' : ((SUBJECTS.find(([re]) => re.test(and))?.[1] as Subject | undefined) ?? null);
  const b = tail(before).replace(/(?:^| )(?:(?:always|never|often|usually|also|just|still|even|already|sometimes|only|then|now|please|and|but|so|or|[a-z]+ly)(?: |$))+$/, '');
  if (!b) return 'none';
  if (/(?:^| )and i$/.test(b)) return 'many';
  if (/(?:^| )i$/.test(b)) return 'i';
  if (/(?:^| )(?:he|she|it|this|that|someone|somebody|everyone|everybody|nobody|no one)$/.test(b)) return 'one';
  if (/(?:^| )(?:we|you|they|these|those)$/.test(b) || MANY.test(b)) return 'many';
  const noun = /(?:^| )(?:the|a|an|this|that|these|those|my|your|his|her|our|their)(?: [a-z]+)? ([a-z]+)$/.exec(b)?.[1];
  return noun ? (/[^s]s$/.test(noun) ? 'many' : 'one') : null;
}
const bareAt = (before: string): boolean => AUX.test(tail(before)) || subjectOf(before) === 'none';
/** Mehrdeutige Formen (*put*: Grundform, Vergangenheit, Partizip; *turned*: Vergangenheit, Partizip) am Text vor der Lücke entscheiden. */
function narrow(forms: VerbForm[], before: string): VerbForm[] {
  if (forms.length < 2) return forms;
  const b = tail(before);
  const only = (f: VerbForm): VerbForm[] => (forms.includes(f) ? [f] : forms);
  if (forms.includes('base') && bareAt(before)) return only('base');
  if (PERFECT.test(b) || PASSIVE.test(b)) return only('pp');
  const rest = forms.filter((f) => f !== 'pp');
  // *She put off …*, *The ball hit …*: ohne -s kann es nur Vergangenheit sein.
  return subjectOf(before) === 'one' ? rest.filter((f) => f !== 'base') : rest;
}

/** Wer handelt vor der Lücke? Letztes Personenwort (*she's*, *Tom and I* = wir), am Satzanfang eine Aufforderung (*yourself*), bei einem Namen alle Formen. */
function selfOf(before: string): readonly string[] {
  const b = words(low(before.split(/[.!?:]/).at(-1)!)).map((w) => w.replace(/[,;]/g, '').replace(/'.*$/, ''));
  if (!b.length) return SELF.you!;
  const near = OBJECT[(b.at(-1) === 'to' ? b.at(-2) : b.at(-1)) ?? ''];
  if (near) return SELF[near]!;
  const at = b.findLastIndex((w) => w in SELF);
  // *It's hard to …* meint niemanden Bestimmten.
  if (b[at] === 'it' && b.at(-1) === 'to') return ['yourself', 'myself', 'ourselves'];
  // *Tom and I* = wir.
  return at < 0 ? SELVES : SELF[b[at - 1] === 'and' && b[at] === 'i' ? 'we' : b[at]!]!;
}

/** Vergleicht das Stichwort mit der Lösung in der Lücke. `null` = sie passen nicht aufeinander (dann bleibt die Liste, wie sie ist). */
export function slotUse(head: string, answer: string, before: string, noun: boolean): Use | null {
  const h = words(low(head));
  const a = words(low(answer));
  const u: Use & { forms: VerbForm[] } = { forms: ['base'], be: null, plural: false, who: null, whose: null, poss: null, self: selfOf(before), aux: bareAt(before) || (subjectOf(before) === null && / (?:and|or|but)$/.test(tail(before))), by: subjectOf(before) };
  let open = !noun;
  const step = (i: number, j: number): boolean => {
    if (i === h.length) return j === a.length;
    const t = h[i]!;
    const x = a[j];
    if (x === undefined) return false;
    if (t === 'someone') {
      const n = x === 'the' || POSS.has(x) ? 2 : 1;
      if (n === 1 && !WHO.has(x)) return false;
      if (n === 2 && WHO.has(x) && step(i + 1, j + 1)) return ((u.who = x), true);
      return a.length >= j + n && step(i + 1, j + n) && ((u.who = a.slice(j, j + n).join(' ')), true);
    }
    if (t === 'your') return POSS.has(x) && step(i + 1, j + 1) && ((u.poss = x), true);
    if (t === "someone's") {
      const n = (x === 'the' || POSS.has(x)) && /(?:'s|s')$/.test(a[j + 1] ?? '') ? 2 : 1;
      const whose = a.slice(j, j + n).join(' ');
      if (n === 1 && !POSS.has(x) && !/(?:'s|s')$/.test(x)) return false;
      return step(i + 1, j + n) && ((u.whose = whose), (u.who = OF[whose] ?? whose.replace(/'s?$/, '')), true);
    }
    if (t === 'yourself') return SELVES.includes(x) && step(i + 1, j + 1) && ((u.self = [x]), true);
    const forms = open ? VERB_FORMS.filter((f) => verbForms(t)[f].includes(x)) : [];
    if (x !== t && !forms.length) {
      if (!noun || i !== h.length - 1 || !pluralsOf(t).includes(x)) return false;
      u.plural = true;
    }
    // Genau ein Wort trägt die Form: das erste gebeugte, sonst das erste überhaupt.
    if (forms.length && (x !== t || i === 0)) {
      u.forms = forms;
      u.be = t === 'be' ? x : null;
      if (x !== t) open = false;
    }
    return step(i + 1, j + 1);
  };
  return step(0, 0) ? { ...u, forms: narrow(u.forms, before) } : null;
}

/** Am Anfang einer gleichwertigen Wendung kein Verb (*excited about*, *able to*): bleibt unverändert. */
const isVerb = (w: string): boolean => !/^(able|ready|about|aware|afraid|sure|likely|willing|going|fond|keen|used|supposed)$/.test(w) && !(w.length > 4 && w.endsWith('ed') && !/(eed|ede)$/.test(w));

/** *am/are* bzw. *was/were* zum Subjekt vor der Lücke; ist es unklar, alle. */
const beFor = (f: 'base' | 'past', by: Subject): string[] => {
  const all = f === 'base' ? ['am', 'are'] : ['was', 'were'];
  return by === 'i' || by === 'one' ? [all[0]!] : by === 'many' ? [all[1]!] : all;
};

/** Alle Schreibweisen der Wendung `phrase` in der Form dieser Lücke; leer = dort nicht möglich. */
export function formsOf(phrase: string, u: Use): string[] {
  const t = words(phrase);
  // *to the side*, *to begin with*: hier gehört das „to“ zur Wendung.
  if (verbTo(low(t.join(' ')))) t.shift();
  const self = t.findIndex((w) => low(w) === 'yourself');
  if (self >= 0 && !(u.self.length === 1 && u.self[0] === 'yourself')) {
    const at = (x: string): string => [...t.slice(0, self), x, ...t.slice(self + 1)].join(' ');
    return [...new Set(u.self.flatMap((x) => (x === 'yourself' ? formsOf(at(x), { ...u, self: ['yourself'] }) : formsOf(at(x), u))))];
  }
  const own = u.poss || NOT_DOING.test(low(t[0] ?? '')) ? -1 : t.findIndex((w) => low(w) === 'your');
  if (own >= 0) return [...new Set(u.self.map((x) => OWN[x]!))].flatMap((p) => formsOf([...t.slice(0, own), p, ...t.slice(own + 1)].join(' '), { ...u, poss: p }));
  const rest = t.map((w) => (low(w) === 'someone' && u.who ? u.who : low(w) === 'your' && u.poss ? u.poss : low(w) === "someone's" && u.whose ? u.whose : w));
  if (u.plural) return pluralsOf(low(rest.at(-1)!)).map((p) => [...rest.slice(0, -1), p].join(' '));
  const first = low(rest[0] ?? '');
  const line = (v: string): string => [v, ...rest.slice(1)].join(' ');
  if (first === 'be' && u.be) return [line(u.be)];
  // *I envy her* → *I am jealous of her*, *I've always envied* → *been jealous of*, *to envy* → *to be jealous of*.
  if (first === 'be') return [...new Set(u.forms.flatMap((f) => (f === 'base' && u.aux ? ['be'] : f === 'base' || f === 'past' ? beFor(f, u.by) : verbForms('be')[f])))].map(line);
  if (u.forms.every((f) => f === 'base') || !isVerb(first)) return [rest.join(' ')];
  if (first === "don't") return u.forms.flatMap((f) => (f === 'base' ? [line("don't")] : f === 's' ? [line("doesn't")] : f === 'past' ? [line("didn't")] : []));
  if (first.includes("'")) return [];
  // *lie* „lügen“ ist regelmäßig (*lied*), *lie down* nicht (*lay down*).
  const flat = first === 'lie' && /^(down|in|on|back|around|flat|ahead|awake|still)$/.test(low(rest[1] ?? ''));
  const of = (f: VerbForm): readonly string[] => (first !== 'lie' || (f !== 'past' && f !== 'pp') ? verbForms(first)[f] : !flat ? ['lied'] : f === 'past' ? ['lay'] : ['lain']);
  return [...new Set(u.forms.flatMap(of))].map(line);
}

/**
 * Ohne Satz: eingesetzte Personen und Besitzwörter wieder als Platzhalter schreiben (*did him a favor* → *did someone a favor*, *change my mind* →
 * *change your mind*). `loose` (gesuchte Wendung): *someone* und ein *be* am Anfang dürfen fehlen, und ein vertipptes oder anderes Wort bleibt einfach
 * stehen (*give me a rride* → *give someone a rride*), damit die Prüfung den Fehler sieht und nicht die Person. Passt die Eingabe sonst nicht zum
 * Muster, bleibt sie, wie sie ist. `us` = britische Schreibweise angleichen (nur zum Vergleichen).
 */
export function toPattern(given: string, pattern: string, o: { loose?: boolean; us?: (s: string) => string } = {}): string {
  const loose = !!o.loose;
  const us = o.us ?? ((s: string) => s);
  const p = words(low(pattern));
  const g = words(low(given)).map((w) => w.replace(/[.,!?]+$/, ''));
  if (g[0] === 'to' && p[0] !== 'to') g.shift();
  const step = (i: number, j: number, slip: boolean): string[] | null => {
    if (i === p.length) return j === g.length ? [] : null;
    const t = p[i]!;
    const x = g[j];
    const go = (n: number, w: string, left = slip): string[] | null => {
      const r = step(i + 1, j + n, left);
      return r && [w, ...r];
    };
    if (t === 'someone')
      return (
        (x !== undefined && (WHO.has(x) || SOMEONE.has(x)) ? go(1, t) : null) ??
        (x !== undefined && (x === 'the' || POSS.has(x)) && PEOPLE.has(g[j + 1] ?? '') ? go(2, t) : null) ??
        (loose ? go(0, t) : null)
      );
    if (t === 'your') return x && (POSS.has(x) || x === "one's") ? go(1, t) : null;
    if (t === "someone's")
      return (
        (x !== undefined && (POSS.has(x) || /^(?:someone|somebody|one|sb)'s$/.test(x)) ? go(1, t) : null) ??
        (x !== undefined && (x === 'the' || POSS.has(x)) && PEOPLE.has((g[j + 1] ?? '').replace(/'s?$/, '')) ? go(2, t) : null) ??
        (loose ? go(0, t) : null)
      );
    if (t === 'yourself') return x && (SELVES.includes(x) || x === 'oneself') ? go(1, t) : null;
    if (x !== undefined && (us(x) === us(t) || (i === 0 && VERB_FORMS.some((f) => verbForms(t)[f].includes(x))))) return go(1, x);
    return (loose && i === 0 && t === 'be' ? go(0, t) : null) ?? (slip && x !== undefined ? go(1, x, false) : null);
  };
  return (step(0, 0, false) ?? (loose ? step(0, 0, true) : null))?.join(' ') ?? given;
}

/** Zeit der Lücke: gesucht ist die Vergangenheit bzw. die Gegenwart; `other` = dieselbe Wendung in der anderen Zeit. */
export type Tense = { want: 'past' | 'now'; other: readonly string[] };
/** Form von be/have/get (auch verkürzt) oder ein Verb mit Objekt + Partizip (*I need this finished*) vor der Lücke. */
const MAYBE_PP = /(?:^| )(?:am|is|are|was|were|be|been|being|have|has|had|having|gets?|got|getting|need|needs|needed|want|wants|wanted|keeps?|kept|leaves?|left|sees?|saw|hears?|heard|finds?|found|likes?|makes?|made|\S+n't|\S+'(?:m|s|re|ve|d))(?: |$)/;
/**
 * *allowed*, *repaired*, *left* können auch Partizip sein (*Dogs aren't allowed*, *get the roof repaired*, *items purchased today*). Vergangenheit ist
 * dann nur sicher, wenn das Subjekt direkt davor steht und nichts im Satzteil ein Partizip verlangt. *went*, *took* sind eindeutig.
 */
function surelyPast(h: string, answer: string, by: Subject, before: string): boolean {
  const pair = words(low(h)).map((w, i) => [w, words(low(answer))[i] ?? ''] as const).find(([w, x]) => w !== x && verbForms(w).past.includes(x));
  const pp = pair ? verbForms(pair[0]).pp.includes(pair[1]) : true;
  return !pp || (by !== null && by !== 'none' && !MAYBE_PP.test(tail(before)));
}

/** Steht direkt vor der Lücke ein Artikel oder Besitzwort (+ höchstens ein Wort), ist das Gesuchte dort ein Nomen (*the total cost*, *our bid*). */
export const afterDet = (before: string): boolean => /(?:^| )(?:the|a|an|my|your|his|her|its|our|their|this|that|these|those|no|some|any|each|every)(?: \S+)?$/.test(tail(before));

const INNER = /^(it|that|this|he|she) (\S+?)(?:(?<=o|ch|sh|x|ss)es|s)(?= |$)/;
/**
 * *___ forever to find a parking spot* (Emrah 29.12.2026, „nicht gut lösbar“): Hier passen *It takes me* und *It took me*, der Satz allein verrät die
 * Zeit nicht. Deshalb steht „Vergangenheit“ schon in der Frage, und dasselbe Wort in der anderen Zeit gilt als gewusst. Nur wo die Lücke wirklich
 * eine Zeit trägt: nicht nach Hilfsverb (*Did you leave*), Vollendung oder „be“. `null` = keine Zeit zu wählen.
 */
export function tenseOf(head: string, answer: string, before: string): Tense | null {
  // Steht das Subjekt mit in der Wendung (*it takes me*), gehört es vor die Lücke.
  const inner = INNER.exec(low(head));
  if (inner) {
    const [subject, ...rest] = answer.trim().split(/\s+/);
    if (low(subject ?? '') !== inner[1]) return null;
    const t = tenseOf(inner[2]! + head.slice(inner[0].length), rest.join(' '), `${before} ${subject}`);
    return t && { ...t, other: t.other.map((x) => `${subject} ${x}`) };
  }
  const h = head.replace(/^to /i, '');
  const u = slotUse(h, answer, before, false);
  if (!u || u.plural || !isVerb(low(words(h)[0] ?? ''))) return null;
  const only = u.forms.length === 1 ? u.forms[0]! : null;
  const other = (forms: readonly VerbForm[]): string[] => formsOf(h, { ...u, be: null, forms }).filter((x) => low(x) !== low(answer));
  if (only === 'past' && !surelyPast(h, answer, u.by, before)) return null;
  if (only === 'past') return { want: 'past', other: other(u.by === 'one' ? ['s'] : u.by === null ? ['base', 's'] : ['base']) };
  if (only === 's' || (only === 'base' && !u.aux && (u.by === 'i' || u.by === 'many'))) return { want: 'now', other: other(['past']) };
  return null;
}

const HELPER = /(?:^|.* )(?:(do|does|did|can|could|will|would|should|may|might|must|(?:do|does|did|ca|could|wo|would|should|must)n't)(?: \S+){0,2}|(to)(?: not| \S+ly)?)$/;
/** Das Hilfsverb vor der Lücke, das die Grundform verlangt (*Did you leave …?*): für den Grund „Nach did steht die Grundform“. */
export const helperOf = (before: string): string | null => ((m) => m?.[1] ?? m?.[2] ?? null)(HELPER.exec(tail(before)));
