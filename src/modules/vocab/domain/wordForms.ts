// Offensive O1 (Befund B7, „guardrails“ für „Schutzmechanismen“ galt als Fehler): Einzahl/Mehrzahl und Zeitform vom Wort selbst trennen. Rein.
// Gefragt ist: Ist es DASSELBE Wort in anderer Form? Dann ist das Wort gewusst, und nur die Form wird (wenn der Satz sie vorgibt) erklärt.

/** Nomen mit unregelmäßigem Plural (Einzahl → Mehrzahl), wie sie im Business-Englisch vorkommen. */
const NOUNS: Readonly<Record<string, string>> = {
  analysis: 'analyses', basis: 'bases', crisis: 'crises', thesis: 'theses', hypothesis: 'hypotheses', emphasis: 'emphases', diagnosis: 'diagnoses',
  criterion: 'criteria', phenomenon: 'phenomena', medium: 'media', memorandum: 'memoranda', addendum: 'addenda', curriculum: 'curricula',
  appendix: 'appendices', index: 'indices', matrix: 'matrices', stimulus: 'stimuli', person: 'people', child: 'children', man: 'men', woman: 'women',
  axis: 'axes', synthesis: 'syntheses', synopsis: 'synopses', wife: 'wives', foot: 'feet', tooth: 'teeth', mouse: 'mice', life: 'lives', knife: 'knives', half: 'halves', shelf: 'shelves', leaf: 'leaves', loaf: 'loaves', self: 'selves',
};
/** Unregelmäßige Verben: Grundform, Vergangenheit, Partizip. */
const VERBS: readonly (readonly string[])[] =
  'arise arose arisen|be is are am was were been being|bear bore borne|beat beat beaten|become became|begin began begun|bend bent|bind bound|break broke broken|bring brought|build built|buy bought|catch caught|choose chose chosen|come came|cost|cut|deal dealt|do does did done|draw drew drawn|drive drove driven|fall fell fallen|feed fed|feel felt|fight fought|find found|fly flew flown|forbid forbade forbidden|forecast|foresee foresaw foreseen|forget forgot forgotten|freeze froze frozen|get got gotten|give gave given|go goes went gone|grow grew grown|have has had|hear heard|hide hid hidden|hit|hold held|keep kept|know knew known|lay laid|lead led|leave left|lend lent|let|lie lay lain|lose lost|make made|mean meant|meet met|overcome overcame|oversee oversaw overseen|pay paid|put|read|ride rode ridden|ring rang rung|rise rose risen|run ran|say said|see saw seen|seek sought|sell sold|send sent|set|shake shook shaken|shrink shrank shrunk|shut|sink sank sunk|sit sat|speak spoke spoken|spend spent|split|spread|stand stood|steal stole stolen|stick stuck|strike struck|strive strove striven|swear swore sworn|swing swung|take took taken|teach taught|tell told|think thought|throw threw thrown|undergo underwent undergone|understand understood|undertake undertook undertaken|wear wore worn|win won|withdraw withdrew withdrawn|write wrote written|show showed shown|prove proved proven|withhold withheld|withstand withstood|uphold upheld|override overrode overridden|mislead misled|misunderstand misunderstood|rebuild rebuilt|rethink rethought|overtake overtook overtaken|undercut|offset|bid|quit|broadcast|tear tore torn|sweep swept|bite bit bitten|forgive forgave forgiven|sleep slept|oversleep overslept|eat ate eaten|hang hung|hurt|wind wound|wake woke woken|drink drank drunk|sing sang sung|swim swam swum|dig dug|burst|fit|blow blew blown|shine shone|light lit|kneel knelt|lean leant|dream dreamt|slide slid|stink stank stunk|spit spat|sting stung|cling clung|fling flung|creep crept|weep wept|leap leapt|shoot shot|flee fled|spin spun|cast|thrust|awake awoke awoken|bet|bleed bled|breed bred|grind ground|rid|sew sewed sewn|shed|sneak snuck|speed sped|spring sprang sprung|swell swelled swollen|wring wrung|dive dove dived|stride strode stridden|tread trod trodden|knit|weave wove woven|wet|babysit babysat|proofread'
    .split('|')
    .map((x) => x.split(' '));
/** Steht die gesuchte Antwort hier, ist ihre Einzahl ein anderes Wort (*good* ist nicht die Einzahl von *goods*). Umgekehrt gilt das nicht. */
const OWN_PLURAL = new Set(['customs', 'goods', 'means', 'minutes', 'premises', 'odds', 'arms', 'glasses', 'logistics', 'economics', 'politics', 'news', 'securities', 'spirits', 'manners', 'damages', 'proceeds', 'works', 'grounds', 'sales', 'funds']);
export const ownPlural = (given: string, answer: string): boolean => OWN_PLURAL.has(answer) && answer === `${given}s`;
/** Nur in der Mehrzahl üblich: die Einzahl ist eine falsche Form desselben Worts. */
const PLURAL_ONLY = new Set(['headquarters', 'earnings']);
export const pluralOnly = (given: string, answer: string): boolean => PLURAL_ONLY.has(answer) && answer === `${given}s`;
/** Nicht zählbar, auch ohne Markierung an der Karte (`gr.cnt`): *evidences*, *feedbacks* bleiben ein Fehler. */
export const UNCOUNT: ReadonlySet<string> = new Set(['evidence', 'information', 'advice', 'feedback', 'equipment', 'software', 'hardware', 'progress', 'knowledge', 'research', 'training', 'staff', 'leverage', 'expertise', 'guidance', 'traffic', 'homework', 'luggage', 'furniture', 'money']);

/** Regelmäßige und unregelmäßige Mehrzahl eines Nomens. */
export function pluralsOf(w: string): string[] {
  const irr = NOUNS[w];
  const reg = /(s|x|z|ch|sh)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`;
  const alt = /[^aeiou]o$/.test(w) ? [`${w}es`] : [];
  return irr ? [irr, ...(w === 'person' || w === 'index' || w === 'appendix' || w === 'memorandum' || w === 'curriculum' ? [reg] : [])] : [reg, ...alt];
}

/**
 * Ist „to“ am Anfang das Infinitiv-Zeichen (Verb: „to adjust“) und nicht Teil einer festen Wendung („to a certain extent“, „to the best of my
 * knowledge“, „to date“, „to begin with“, „to make matters worse“)? Inhalts-Audit 04.11.2026: vorher wurde „to“ immer abgeschnitten, die Lücke
 * zeigte „To ___“. Klein geschrieben.
 */
const KEEP_TO = new Set(['a', 'an', 'the', 'my', 'your', 'our', 'his', 'her', 'their', 'some', 'this', 'that', 'what', 'date', 'no', 'and', 'be']);
const FIXED_TO = /^to (?:(?:begin|start) with|make (?:matters|things) worse|say the least|top it (?:all )?off|name (?:just )?a few|put it (?:mildly|simply|bluntly)|tell you the truth|(?:make|cut) a long story short)$/;
/** Feste Wendung mit „to“ (*to make matters worse*): in der Lücke steht es da, beim Tippen ohne Satz ist es trotzdem nie Pflicht. */
export const fixedTo = (normalized: string): boolean => FIXED_TO.test(normalized);
export function verbTo(normalized: string): boolean {
  const m = /^to (\S+)/.exec(normalized);
  return !!m && !KEEP_TO.has(m[1]!) && !FIXED_TO.test(normalized);
}

/** Unterscheiden sich zwei Wörter nur in der Zahl? `pl` = `b` ist die Mehrzahl von `a`, `sg` = `b` ist die Einzahl; sonst `null`. */
export function numberRel(a: string, b: string): 'pl' | 'sg' | null {
  if (a === b || a.length < 2 || b.length < 2) return null;
  if (pluralsOf(a).includes(b)) return 'pl';
  if (pluralsOf(b).includes(a)) return 'sg';
  return null;
}

/** Zwei Formen desselben unregelmäßigen Verbs (*bring/brought*, *takes/took*, *taking/taken*)? */
export function sameIrregularVerb(given: string, answer: string): boolean {
  // *to found* (gründen) ist ein eigenes Verb.
  if (given === answer || answer === 'found') return false;
  const of = irregularIndex();
  const pre = PREFIX.exec(given)?.[1];
  // *overdo/overdid*, *redo/redone*: wie das Verb ohne Vorsilbe.
  if (pre && answer.startsWith(pre) && !of.has(given) && !of.has(answer)) return sameIrregularVerb(given.slice(pre.length), answer.slice(pre.length));
  return !!of.get(answer)?.some((v) => of.get(given)?.includes(v));
}
/** Form → Grundformen der unregelmäßigen Verben (beim ersten Gebrauch gebaut). */
let irregular: Map<string, string[]> | null = null;
function irregularIndex(): Map<string, string[]> {
  if (irregular) return irregular;
  const m = new Map<string, string[]>();
  for (const v of VERBS) for (const f of new Set([...v, ...verbForms(v[0]!).s, ...verbForms(v[0]!).ing])) m.set(f, [...(m.get(f) ?? []), v[0]!]);
  irregular = m;
  return m;
}

/** Formen eines Verbs: Grundform, -s, -ing, Vergangenheit, Partizip (je alle üblichen Schreibweisen). */
export type VerbForm = 'base' | 's' | 'ing' | 'past' | 'pp';
export const VERB_FORMS: readonly VerbForm[] = ['base', 's', 'ing', 'past', 'pp'];
/** Mehrsilbig, aber am Ende betont: der Endkonsonant wird doppelt (*permitted*, *referred*); sonst nur bei einer Silbe (*dropped*, nicht *offerred*). */
const DOUBLE = new Set(['permit', 'admit', 'commit', 'submit', 'omit', 'refer', 'prefer', 'occur', 'regret', 'control', 'begin', 'forget', 'upset', 'equip', 'transfer', 'confer', 'deter', 'compel', 'expel', 'propel', 'excel', 'rebel', 'patrol', 'concur', 'incur', 'recur', 'defer', 'infer', 'emit', 'transmit', 'allot', 'acquit', 'kidnap', 'program', 'handicap', 'format', 'zigzag', 'eavesdrop', 'babysit']);
/** Vorsilbe vor einem unregelmäßigen Verb (*overdo/overdid*, *rewrite/rewrote*). */
const PREFIX = /^(over|under|re|un|out|mis|with|up)(?=..)/;
/** Mit Vorsilbe wird wie beim Grundverb verdoppelt (*unplugged*, *overlapping*, *resetting*); *render*, *reckon* und *revel* nicht. */
const shortStem = (v: string): boolean => {
  const pre = v === 'revel' ? undefined : PREFIX.exec(v)?.[1];
  return !!pre && /^(?:[b-df-hj-np-tv-z]|[bcfgps][lr]|[dt]r|s[chklmnptw]|wr|tw|thr|shr|str|scr|spr)[aeiou][^aeiouwxyh]$/.test(v.slice(pre.length));
};
/** Unregelmäßige Formen, auch mit Vorsilbe; *relay* (weitergeben) ist regelmäßig. */
function irregularOf(v: string): readonly string[] | undefined {
  const own = VERBS.find((x) => x[0] === v);
  const pre = own || v === 'relay' ? undefined : PREFIX.exec(v)?.[1];
  return own ?? (pre ? VERBS.find((x) => x[0] === v.slice(pre.length))?.map((x) => pre + x) : undefined);
}
export function verbForms(v: string): Record<VerbForm, string[]> {
  if (v === 'be') return { base: ['be', 'am', 'are'], s: ['is'], ing: ['being'], past: ['was', 'were'], pp: ['been'] };
  const e = v.endsWith('e');
  const y = /[^aeiou]y$/.test(v);
  const dbl = v.endsWith('ic') ? `${v}k` : (/^[^aeiou]*(?:qu)?[aeiou][^aeiouwxy]$/.test(v) || DOUBLE.has(v) || shortStem(v)) && !v.endsWith('h') ? v + v.slice(-1) : v;
  const s = v === 'have' ? 'has' : /(s|x|z|ch|sh|[^aeiou]o)$/.test(v) ? `${v}es` : y ? `${v.slice(0, -1)}ies` : `${v}s`;
  const ing = /ie$/.test(v) ? [`${v.slice(0, -2)}ying`] : /ue$/.test(v) ? [`${v.slice(0, -1)}ing`, `${v}ing`] : e && !/(ee|oe|ye)$/.test(v) ? [`${v.slice(0, -1)}ing`] : [`${dbl}ing`];
  const reg = e ? `${v}d` : y ? `${v.slice(0, -1)}ied` : `${dbl}ed`;
  const irr = irregularOf(v)?.filter((x, i) => i > 0 && x !== s);
  const past = irr ? (irr[0] ?? v) : reg;
  const pp = irr ? (irr[1] ?? (/(come|run)$/.test(v) ? v : past)) : reg;
  // Zwei übliche Formen: *fit/fitted*, *lit/lighted*, *lay/lied*, *snuck/sneaked*, *spat/spit*; *shown/showed*, *gotten/got*.
  const also = /^(fit|dream|lean|leap|light|lie|sneak|dive|kneel|knit|wet|spit)$/.test(v) ? [v === 'lie' ? 'lied' : v === 'spit' ? v : reg] : [];
  return { base: [v], s: [s], ing, past: [past, ...also], pp: [...new Set([pp, ...also, ...(/^(show|prove|get)$/.test(v) ? [past] : [])])] };
}

const COMPARE = [['good', 'better', 'best'], ['bad', 'worse', 'worst']];
/** Steigerung mit y → i (*sturdy/sturdier*), die die Endungsregel allein nicht findet. */
export function sameComparison(a: string, b: string): boolean {
  const up = (w: string) => [`${w.slice(0, -1)}ier`, `${w.slice(0, -1)}iest`];
  if (a !== b && COMPARE.some((c) => c.includes(a) && c.includes(b))) return true;
  return (/[^aeiou]y$/.test(a) && up(a).includes(b)) || (/[^aeiou]y$/.test(b) && up(b).includes(a));
}

// ---------------------------------------------------------------- Deutsch (Bedeutung tippen)

const foldDe = (s: string): string => s.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
/** Mehrzahl auf -er nur bei Nomen, die sie wirklich haben (*Bild/Bilder*, nicht *Arbeit/Arbeiter*). */
const ER = /(bild|feld|kind|glied|gut|haus|wort|buch|land|rat|amt|rand|mann|band|brett|geld|licht|dorf|schild|blatt|fach|dach|ei)$/;

/** Unterscheiden sich zwei deutsche Nomen nur in der Zahl (*Rechnung/Rechnungen*, *Vertrag/Verträge*, *Mechanismus/Mechanismen*)? Klein geschrieben. */
export function sameNumberDe(a0: string, b0: string): boolean {
  if (a0 === b0 || /\s/.test(a0) || /\s/.test(b0)) return false;
  const [a, b] = [foldDe(a0), foldDe(b0)].sort((x, y) => x.length - y.length) as [string, string];
  if (a.length < 4) return false;
  // Nur Umlaut (*Mangel/Mängel*).
  if (a === b) return true;
  if (['e', 'en', 'n', 's', 'se', 'nen'].some((e) => a + e === b)) return true;
  if (ER.test(a) && a + 'er' === b) return true;
  const swap: [RegExp, string][] = [[/us$/, 'en'], [/um$/, 'en'], [/a$/, 'en'], [/o$/, 'en'], [/is$/, 'en']];
  return swap.some(([re, to]) => (re.test(a) && a.replace(re, to) === b) || (re.test(b) && b.replace(re, to) === a));
}
