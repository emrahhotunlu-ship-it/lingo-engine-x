// Offensive O1 (Befund B7, „guardrails“ für „Schutzmechanismen“ galt als Fehler): Einzahl/Mehrzahl und Zeitform vom Wort selbst trennen. Rein.
// Gefragt ist: Ist es DASSELBE Wort in anderer Form? Dann ist das Wort gewusst, und nur die Form wird (wenn der Satz sie vorgibt) erklärt.

/** Nomen mit unregelmäßigem Plural (Einzahl → Mehrzahl), wie sie im Business-Englisch vorkommen. */
const NOUNS: Readonly<Record<string, string>> = {
  analysis: 'analyses', basis: 'bases', crisis: 'crises', thesis: 'theses', hypothesis: 'hypotheses', emphasis: 'emphases', diagnosis: 'diagnoses',
  criterion: 'criteria', phenomenon: 'phenomena', medium: 'media', memorandum: 'memoranda', addendum: 'addenda', curriculum: 'curricula',
  appendix: 'appendices', index: 'indices', matrix: 'matrices', stimulus: 'stimuli', person: 'people', child: 'children', man: 'men', woman: 'women',
  foot: 'feet', tooth: 'teeth', mouse: 'mice', life: 'lives', knife: 'knives', half: 'halves', shelf: 'shelves', leaf: 'leaves', loaf: 'loaves', self: 'selves',
};
/** Unregelmäßige Verben: Grundform, Vergangenheit, Partizip. */
const VERBS: readonly (readonly string[])[] =
  'arise arose arisen|be is are am was were been being|bear bore borne|beat beat beaten|become became|begin began begun|bend bent|bind bound|break broke broken|bring brought|build built|buy bought|catch caught|choose chose chosen|come came|cost|cut|deal dealt|do does did done|draw drew drawn|drive drove driven|fall fell fallen|feed fed|feel felt|fight fought|find found|fly flew flown|forbid forbade forbidden|forecast|foresee foresaw foreseen|forget forgot forgotten|freeze froze frozen|get got gotten|give gave given|go goes went gone|grow grew grown|have has had|hear heard|hide hid hidden|hit|hold held|keep kept|know knew known|lay laid|lead led|leave left|lend lent|let|lie lay lain|lose lost|make made|mean meant|meet met|overcome overcame|oversee oversaw overseen|pay paid|put|read|ride rode ridden|ring rang rung|rise rose risen|run ran|say said|see saw seen|seek sought|sell sold|send sent|set|shake shook shaken|shrink shrank shrunk|shut|sink sank sunk|sit sat|speak spoke spoken|spend spent|split|spread|stand stood|steal stole stolen|stick stuck|strike struck|strive strove striven|swear swore sworn|swing swung|take took taken|teach taught|tell told|think thought|throw threw thrown|undergo underwent undergone|understand understood|undertake undertook undertaken|wear wore worn|win won|withdraw withdrew withdrawn|write wrote written'
    .split('|')
    .map((x) => x.split(' '));
const VERB_OF = new Map<string, number>();
VERBS.forEach((forms, i) => {
  for (const f of forms) if (!VERB_OF.has(f)) VERB_OF.set(f, i);
});

/** Mehrzahl mit eigener Bedeutung: *customs* (Zoll) ist nicht die Mehrzahl von *custom* (Brauch). */
const OWN_PLURAL = new Set(['customs', 'goods', 'means', 'minutes', 'premises', 'terms', 'odds', 'arms', 'glasses', 'headquarters', 'logistics', 'economics', 'politics', 'news', 'returns', 'securities', 'spirits', 'manners', 'damages', 'holdings', 'proceeds', 'savings', 'works', 'grounds', 'contents', 'utilities']);

/** Regelmäßige und unregelmäßige Mehrzahl eines Nomens. */
export function pluralsOf(w: string): string[] {
  const irr = NOUNS[w];
  const reg = /(s|x|z|ch|sh)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`;
  const alt = /[^aeiou]o$/.test(w) ? [`${w}es`] : [];
  return irr ? [irr, ...(w === 'index' || w === 'appendix' || w === 'memorandum' || w === 'curriculum' ? [reg] : [])] : [reg, ...alt];
}

/** Unterscheiden sich zwei Wörter nur in der Zahl? `pl` = `b` ist die Mehrzahl von `a`, `sg` = `b` ist die Einzahl; sonst `null`. */
export function numberRel(a: string, b: string): 'pl' | 'sg' | null {
  if (a === b || a.length < 2 || b.length < 2 || OWN_PLURAL.has(a) || OWN_PLURAL.has(b)) return null;
  if (pluralsOf(a).includes(b)) return 'pl';
  if (pluralsOf(b).includes(a)) return 'sg';
  return null;
}

/** Zwei Formen desselben unregelmäßigen Verbs (*bring/brought*)? */
export function sameIrregularVerb(a: string, b: string): boolean {
  const i = VERB_OF.get(a);
  return a !== b && i !== undefined && (VERBS[i] as readonly string[]).includes(b);
}

/** Steigerung mit y → i (*sturdy/sturdier*), die die Endungsregel allein nicht findet. */
export function sameComparison(a: string, b: string): boolean {
  const up = (w: string) => [`${w.slice(0, -1)}ier`, `${w.slice(0, -1)}iest`];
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
  const swap: [RegExp, string][] = [[/us$/, 'en'], [/um$/, 'en'], [/a$/, 'en']];
  return swap.some(([re, to]) => (re.test(a) && a.replace(re, to) === b) || (re.test(b) && b.replace(re, to) === a));
}
