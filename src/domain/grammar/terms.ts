// Fachwort-Inventar der Grammatik (Offensive O4, 23.12.2026; Emrah: „Sachen, die ich auf Deutsch nicht verstehe, so was wie Passiv Partizip“).
// EINE Liste aller Grammatikbegriffe, die in Mustern, Aufgaben, Regeln, Erklärungen und Claude-Texten vorkommen, je mit Alltagswort oder
// Mini-Beispiel. `termExplainer()` setzt es beim ersten Vorkommen je Karte in Klammern dahinter: „das Partizip (done, signed)“. So steht nie ein
// Begriff ohne Erklärung im selben Bild, auch nicht in Texten, die Claude gerade erst geschrieben hat. Rein, ohne Zustand über die Karte hinaus.

export type TermLang = 'de' | 'en';
type Term = { id: string; de: RegExp; en: RegExp; gloss: { de: string; en: string } };

/** Ein Wort mit deutschen Endungen, nie mitten in einem anderen Wort. */
const w = (src: string): RegExp => new RegExp(`(?<![\\p{L}-])(?:${src})(?![\\p{L}-])`, 'gu');
const NEVER = /(?!)/gu;

// Reihenfolge = Vorrang: längere Begriffe zuerst („Past Perfect“ vor „Past“). Gleiche `id` = dieselbe Erklärung, nur einmal je Karte.
export const TERMS: readonly Term[] = [
  { id: 'ing-participle', de: w('Partizip(?:ien)? (?:Präsens|I)|Partizip(?:ien)?(?= (?:braucht|auf|mit)(?: die Endung)? -ing)'), en: w('[Pp]resent [Pp]articiples?|[Pp]articiples?(?= (?:needs|with|in) (?:the ending )?-ing)'), gloss: { de: 'using, knowing', en: 'using, knowing' } },
  { id: 'fut-perf-cont', de: w('Future Perfect (?:Continuous|Progressive)'), en: w('[Ff]uture [Pp]erfect (?:[Cc]ontinuous|[Pp]rogressive)'), gloss: { de: 'will have been doing', en: 'will have been doing' } },
  { id: 'pres-perf-cont', de: w('Present Perfect (?:Continuous|Progressive)'), en: w('[Pp]resent [Pp]erfect (?:[Cc]ontinuous|[Pp]rogressive)'), gloss: { de: 'have been doing', en: 'have been doing' } },
  { id: 'past-perf-cont', de: w('Past Perfect (?:Continuous|Progressive)'), en: w('[Pp]ast [Pp]erfect (?:[Cc]ontinuous|[Pp]rogressive)'), gloss: { de: 'had been doing', en: 'had been doing' } },
  { id: 'fut-perf', de: w('Future Perfect'), en: w('[Ff]uture [Pp]erfect'), gloss: { de: 'will have done', en: 'will have done' } },
  { id: 'fut-cont', de: w('Future (?:Continuous|Progressive)'), en: w('[Ff]uture (?:[Cc]ontinuous|[Pp]rogressive)'), gloss: { de: 'will be doing', en: 'will be doing' } },
  { id: 'pres-perf', de: w('Present Perfect'), en: w('[Pp]resent [Pp]erfect'), gloss: { de: 'have done', en: 'have done' } },
  { id: 'past-perf', de: w('Past Perfect'), en: w('[Pp]ast [Pp]erfect'), gloss: { de: 'had done', en: 'had done' } },
  { id: 'past-cont', de: w('Past (?:Continuous|Progressive)'), en: w('[Pp]ast (?:[Cc]ontinuous|[Pp]rogressive)'), gloss: { de: 'was doing', en: 'was doing' } },
  { id: 'pres-cont', de: w('Present (?:Continuous|Progressive)'), en: w('[Pp]resent (?:[Cc]ontinuous|[Pp]rogressive)|(?:[Cc]ontinuous|[Pp]rogressive)(?: form| tense)?'), gloss: { de: 'is doing', en: 'is doing' } },
  { id: 'past-participle', de: w('Past Participles?'), en: w('[Pp]ast [Pp]articiples?'), gloss: { de: 'done, signed', en: 'done, signed' } },
  { id: 'past-simple', de: w('Past Simple|Simple Past|Past(?! (?:Perfect|Continuous|Progressive|Participle))'), en: w('[Pp]ast [Ss]imple|[Ss]imple [Pp]ast|[Pp]ast (?:tense|form)'), gloss: { de: 'did, signed', en: 'did, signed' } },
  { id: 'pres-simple', de: w('Present Simple|Simple Present|Present(?! (?:Perfect|Continuous|Progressive|Participle))'), en: w('[Pp]resent [Ss]imple|[Ss]imple [Pp]resent|[Pp]resent (?:tense|form)'), gloss: { de: 'do, signs', en: 'do, signs' } },
  { id: 'praesens', de: w('Präsens'), en: NEVER, gloss: { de: 'Gegenwart: do, signs', en: '' } },
  { id: 'praeteritum', de: w('Präteritums?'), en: NEVER, gloss: { de: 'Vergangenheit: did, signed', en: '' } },
  { id: 'verlaufsform', de: w('Verlaufsform(?:en)?'), en: NEVER, gloss: { de: 'Form mit -ing: is doing, was doing', en: '' } },
  { id: 'cond0', de: w('Zero Conditionals?'), en: w('[Zz]ero [Cc]onditionals?'), gloss: { de: 'If it rains, we stay', en: 'If it rains, we stay' } },
  { id: 'cond1', de: w('First Conditionals?'), en: w('[Ff]irst [Cc]onditionals?'), gloss: { de: 'If you sign, we will start', en: 'If you sign, we will start' } },
  { id: 'cond2', de: w('Second Conditionals?'), en: w('[Ss]econd [Cc]onditionals?'), gloss: { de: 'If we had time, we would help', en: 'If we had time, we would help' } },
  { id: 'cond3', de: w('Third Conditionals?'), en: w('[Tt]hird [Cc]onditionals?'), gloss: { de: 'If we had known, we would have called', en: 'If we had known, we would have called' } },
  { id: 'condm', de: w('Mixed Conditionals?'), en: w('[Mm]ixed [Cc]onditionals?'), gloss: { de: 'If we had signed, we would be ready now', en: 'If we had signed, we would be ready now' } },
  { id: 'cond', de: w('Conditionals?|Konditionals?|Konditionals[aä]tz(?:e|es|en)?'), en: w('[Cc]onditionals?(?: clauses?| sentences?)?'), gloss: { de: 'Satz mit if', en: 'sentence with if' } },
  { id: 'participle-clause', de: w('Partizips[aä]tz(?:e|es|en)?|Partizipialkonstruktion(?:en)?'), en: w('[Pp]articiple (?:clauses?|phrases?)'), gloss: { de: 'Satzteil wie Hosted in Germany, …', en: 'part like Hosted in Germany, …' } },
  { id: 'participle', de: w('Partizip(?:s|ien|ium)?(?: (?:Perfekt|Passiv|II))?|(?:3\\.|dritte[nr]?) (?:Verbform|Form)'), en: w('[Pp]articiples?|(?:3rd|third) form'), gloss: { de: 'done, signed', en: 'done, signed' } },
  { id: 'reported', de: w('[Ii]ndirekte[nr]? Rede|[Zz]eitenrückschritt|Backshift'), en: w('[Rr]eported speech|[Ii]ndirect speech|[Bb]ackshift(?:ing)?'), gloss: { de: 'weitergeben, was jemand sagte', en: 'passing on what someone said' } },
  { id: 'rel-clause', de: w('Relativs[aä]tz(?:e|es|en)?'), en: w('[Rr]elative clauses?'), gloss: { de: 'der Teil mit who, which, that', en: 'the part with who, which, that' } },
  { id: 'rel-pron', de: w('Relativ(?:pronomens?|w[oö]rt(?:er|s|es)?)'), en: w('[Rr]elative pronouns?'), gloss: { de: 'who, which, that', en: 'who, which, that' } },
  { id: 'antecedent', de: w('Bezugsw[oö]rt(?:er|s|es)?'), en: w('[Aa]ntecedents?'), gloss: { de: 'das Wort davor: the report, everything', en: 'the word before it: the report, everything' } },
  { id: 'passive', de: w('Passiv(?:s|satz|sätze|form|formen)?|passive[nrms]?'), en: w('[Pp]assive(?: voice| form)?'), gloss: { de: 'is done, was signed', en: 'is done, was signed' } },
  { id: 'gerund', de: w('Gerundiums?|Gerunds?'), en: w('[Gg]erunds?'), gloss: { de: 'doing, signing', en: 'doing, signing' } },
  { id: 'base', de: w('Grundform(?:en)?|bloße[rnm]? Infinitiv|Infinitiv ohne to'), en: w('[Bb]ase forms?|[Bb]are infinitives?'), gloss: { de: 'do, sign', en: 'do, sign' } },
  { id: 'infinitive', de: w('(?:to-)?Infinitiv(?:s|e|en)?'), en: w('(?:to-)?[Ii]nfinitives?'), gloss: { de: 'to do, zu tun', en: 'to do, to sign' } },
  { id: 'subjunctive', de: w('Subjunctives?'), en: w('[Ss]ubjunctives?'), gloss: { de: 'that he sign', en: 'that he sign' } },
  { id: 'konjunktiv', de: w('Konjunktivs?(?: I{1,2})?'), en: NEVER, gloss: { de: 'er schicke, er wäre', en: '' } },
  { id: 'modal', de: w('Modal(?:verb(?:en|s)?|w[oö]rt(?:er|s)?)'), en: w('[Mm]odals?(?: verbs?)?'), gloss: { de: 'can, must, should', en: 'can, must, should' } },
  { id: 'aux', de: w('Hilfsverb(?:en|s)?'), en: w('[Aa]uxiliar(?:y|ies)(?: verbs?)?|[Hh]elping verbs?'), gloss: { de: 'be, do, have, will', en: 'be, do, have, will' } },
  { id: 'passive-aux', de: w('Passiv-Helfer'), en: NEVER, gloss: { de: 'is, was, been', en: '' } },
  { id: 'stative', de: w('Zustandsverb(?:en|s)?'), en: w('[Ss]tat(?:e|ive) verbs?'), gloss: { de: 'know, need, own', en: 'know, need, own' } },
  { id: 'phrasal', de: w('Phrasal Verbs?'), en: w('[Pp]hrasal verbs?'), gloss: { de: 'Verb + kleines Wort: pick up', en: 'verb + small word: pick up' } },
  { id: 'particle', de: w('Partikeln?'), en: w('[Pp]articles?'), gloss: { de: 'kleines Wort: up, off, out', en: 'small word: up, off, out' } },
  { id: 'inversion', de: w('Inversion(?:en)?'), en: w('[Ii]nversions?'), gloss: { de: 'had we statt we had', en: 'had we, not we had' } },
  { id: 'superlative', de: w('Superlativ(?:e|en|s)?'), en: w('[Ss]uperlatives?'), gloss: { de: 'the best', en: 'the best' } },
  { id: 'comparative', de: w('Komparativ(?:e|en|s)?'), en: w('[Cc]omparatives?'), gloss: { de: 'cheaper, more useful', en: 'cheaper, more useful' } },
  { id: 'main-clause', de: w('Haupts[aä]tz(?:e|es|en)?'), en: w('[Mm]ain clauses?'), gloss: { de: 'der Teil, der allein stehen kann', en: 'the part that can stand alone' } },
  { id: 'sub-clause', de: w('Nebens[aä]tz(?:e|es|en)?'), en: w('[Ss]ubordinate clauses?'), gloss: { de: 'der Teil mit if, when, that', en: 'the part with if, when, that' } },
  { id: 'subject', de: w('Subjekt(?:s|es|e|en)?'), en: w('[Ss]ubjects?'), gloss: { de: 'wer oder was', en: 'who or what' } },
  { id: 'object', de: w('Objekt(?:s|es|e|en)?'), en: w('[Oo]bjects?'), gloss: { de: 'wen oder was', en: 'what it is done to' } },
  { id: 'uncountable', de: w('[Uu]nzählbar(?:e[nrms]?|es)?'), en: w('[Uu]ncountable'), gloss: { de: 'advice, ohne Mehrzahl', en: 'advice, no plural' } },
  { id: 'countable', de: w('[Zz]ählbar(?:e[nrms]?|es)?'), en: w('[Cc]ountable'), gloss: { de: 'one idea, two ideas', en: 'one idea, two ideas' } },
  { id: 'preposition', de: w('Präposition(?:en)?'), en: w('[Pp]repositions?'), gloss: { de: 'in, for, on', en: 'in, for, on' } },
  { id: 'pronoun', de: w('Pronomens?'), en: w('[Pp]ronouns?'), gloss: { de: 'he, it, them', en: 'he, it, them' } },
  { id: 'adverb', de: w('Adverb(?:s|ien)?'), en: w('[Aa]dverbs?'), gloss: { de: 'quickly, often', en: 'quickly, often' } },
  { id: 'adjective', de: w('Adjektiv(?:s|e|en)?|Adj\\.'), en: w('[Aa]djectives?'), gloss: { de: 'late, useful', en: 'late, useful' } },
  { id: 'article', de: w('Artikels?|Artikeln'), en: w('[Aa]rticles?'), gloss: { de: 'a, the', en: 'a, the' } },
  { id: 'noun', de: w('Nomens?|Substantiv(?:s|e|en)?|Maßnomens?'), en: w('[Nn]ouns?'), gloss: { de: 'Hauptwort', en: 'a word for a thing' } },
  { id: 'singular', de: w('Singulars?'), en: NEVER, gloss: { de: 'Einzahl', en: 'one' } },
  { id: 'plural', de: w('Plurals?'), en: NEVER, gloss: { de: 'Mehrzahl', en: 'several' } },
  { id: 'futur', de: w('Futurs?(?: I{1,2})?'), en: NEVER, gloss: { de: 'will do', en: '' } },
  { id: 'perfekt', de: w('Perfekts?'), en: NEVER, gloss: { de: 'ich habe gemacht', en: '' } },
  { id: 'conjunction', de: w('Konjunktion(?:en)?|Konnektor(?:en|s)?'), en: w('[Cc]onjunctions?'), gloss: { de: 'Bindewort: because, but', en: 'joining word: because, but' } },
  { id: 'imperative', de: w('Imperativ(?:s|e)?'), en: w('[Ii]mperatives?'), gloss: { de: 'Befehl: Send it', en: 'command: Send it' } },
  { id: 'collocation', de: w('Kollokation(?:en)?'), en: w('[Cc]ollocations?'), gloss: { de: 'festes Wortpaar', en: 'fixed word pair' } },
  { id: 'genitive', de: w('Genitivs?'), en: w('[Gg]enitives?'), gloss: { de: 'wessen?', en: 'whose?' } },
  { id: 'modifier', de: w('Modifikator(?:en|s)?'), en: w('[Mm]odifiers?'), gloss: { de: 'beschreibendes Wort: long-term', en: 'describing word: long-term' } },
  { id: 'determiner', de: w('Determinantien|Begleiter'), en: w('[Dd]eterminers?'), gloss: { de: 'a, the, some', en: 'a, the, some' } },
  { id: 'nominal', de: w('Nominalstils?|Nominalisierung(?:en)?'), en: w('[Nn]ominal style|[Nn]ominali[sz]ations?'), gloss: { de: 'the approval statt approve', en: 'the approval, not approve' } },
  { id: 'cleft', de: w('Cleft(?:-S[aä]tz(?:e|es|en)?)?|Spalts[aä]tz(?:e|es|en)?'), en: w('[Cc]left(?: sentences?)?'), gloss: { de: 'What we need is …', en: 'What we need is …' } },
];

type Hit = { id: string; at: number; end: number; gloss: string };

/** Alle Fachwörter eines Textes in Lesereihenfolge (längere Begriffe schlagen kürzere an derselben Stelle). */
export function termsIn(text: string, lang: TermLang): Hit[] {
  const out: Hit[] = [];
  for (const t of TERMS) {
    for (const m of text.matchAll(t[lang])) {
      const at = m.index;
      const end = at + m[0].length;
      if (out.some((h) => at < h.end && h.at < end)) continue;
      out.push({ id: t.id, at, end, gloss: t.gloss[lang] });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Steht der Begriff in einer Klammer? Dann folgt die Erklärung mit Doppelpunkt statt mit einer Klammer in der Klammer. */
function inBrackets(text: string, h: Hit): boolean {
  const open = text.lastIndexOf('(', h.at);
  return open >= 0 && !text.slice(open, h.at).includes(')') && text.indexOf(')', h.end) >= 0;
}

/** Steht die Erklärung schon da? Eine Klammer (oder in einer Klammer ein Doppelpunkt) direkt hinter dem Begriff. */
function explainedAt(text: string, h: Hit): boolean {
  return inBrackets(text, h) ? /^\s*:/.test(text.slice(h.end)) : /^["“”'’»]?\s*\(/.test(text.slice(h.end));
}

/** Begriffe, die in diesen Texten (EIN Bild, in Lesereihenfolge) beim ersten Vorkommen ohne Erklärung stehen. */
export function unexplained(texts: readonly string[], lang: TermLang): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const text of texts)
    for (const h of termsIn(text, lang)) {
      if (seen.has(h.id)) continue;
      seen.add(h.id);
      if (!explainedAt(text, h)) out.push(text.slice(h.at, h.end));
    }
  return out;
}

/** Erklärer für EINE Karte: jeder Begriff bekommt seine Klammer genau einmal, beim ersten Vorkommen. Zweimal angewandt ändert sich nichts. */
export function termExplainer(lang: TermLang): (text: string) => string {
  const seen = new Set<string>();
  return (text) => {
    let out = '';
    let pos = 0;
    for (const h of termsIn(text, lang)) {
      if (seen.has(h.id)) continue;
      seen.add(h.id);
      if (explainedAt(text, h)) continue;
      if (inBrackets(text, h)) {
        out += `${text.slice(pos, h.end)}: ${h.gloss}`;
        pos = h.end;
        continue;
      }
      // Schließendes Anführungszeichen gehört noch zum Begriff.
      const end = h.end + (/^["“”’»]/.test(text.slice(h.end)) ? 1 : 0);
      out += `${text.slice(pos, end)} (${h.gloss})`;
      pos = end;
    }
    return out + text.slice(pos);
  };
}

/** Ein einzelner Text für sich (Tipp, Hinweis, Claude-Satz). */
export const explainTerms = (text: string, lang: TermLang): string => termExplainer(lang)(text);
