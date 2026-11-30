import { z } from 'zod';
import { clip, header, type PromptTemplate } from '../shared';

// word-senses@1 (Mehrere Bedeutungen je Wort, Emrah 30.11.2026, docs/umbau/vokabeln/bedeutungen.md S3): beim Hinzufügen eines Worts die wirklich
// wichtigen Bedeutungen (höchstens 3, B2–C1, Beruf und Alltag), je Bedeutung Wortart, deutsche Bedeutung, englische Kurzdefinition, 2 Sätze mit
// GENAU dieser Bedeutung (mit deutscher Übersetzung) und 2–3 Wortpartner; dazu, welche Bedeutung der Kartensatz meint (`card`, 1-basiert).
// Das Schema prüft nur die Hülle; jeder Eintrag geht durch `acceptSenses` (domain/senses.ts), ein schlechter fällt allein weg und löst keinen
// Neuversuch aus. Stufe `default`, nie zwischengespeichert, Hintergrund-Budget im KI-Tor (still, nie ein Dialog).

export type SensesVars = {
  /** Stichwort der Karte (Grundform). */
  word: string;
  /** Wortart und deutsche Bedeutung der gespeicherten Karte, ihr Satz. */
  pos: string;
  de: string;
  ex: string;
  /** Berufsumfeld des Lernenden (kurz). */
  ctx: string;
};
export type SensesOut = { senses: unknown[]; card: number | null };

export const SENSES_BG_PER_DAY = 8;
export const SENSES_MAX_OUT = 3;
const CTX_MAX = 300;

/** Beispielantwort im Prompt; muss selbst `acceptSenses` bestehen (Test). */
export const SENSES_EXAMPLE =
  '{"card":1,"senses":[' +
  '{"pos":"noun","de":"Berufung, Einspruch","def":"a formal request to a higher authority or court to change a decision",' +
  '"sents":[{"en":"Our lawyer thinks an appeal against the court ruling has a good chance of success.","de":"Unser Anwalt hält eine Berufung gegen das Urteil für aussichtsreich.","sit":"legal review"},' +
  '{"en":"The supplier filed an appeal after the procurement committee rejected its bid.","de":"Der Lieferant legte Einspruch ein, nachdem die Vergabestelle sein Angebot abgelehnt hatte.","sit":"tender"}],' +
  '"col":[{"p":"file an appeal","de":"Berufung/Einspruch einlegen","ex":"The vendor plans to [file an appeal] against the fine."},' +
  '{"p":"lose an appeal","de":"mit der Berufung scheitern","ex":"The company may [lose the appeal] if the contract is unclear."}]},' +
  '{"pos":"noun","de":"Reiz, Anziehungskraft","def":"the quality that makes something attractive or interesting",' +
  '"sents":[{"en":"The main appeal of the new dashboard is that managers can see every risk at a glance.","de":"Der Hauptreiz des neuen Dashboards ist, dass Manager jedes Risiko auf einen Blick sehen.","sit":"product demo"},' +
  '{"en":"Remote work has lost some of its appeal for younger staff who miss the office.","de":"Homeoffice hat für jüngere Mitarbeitende, die das Büro vermissen, etwas von seinem Reiz verloren.","sit":"team meeting"}],' +
  '"col":[{"p":"have broad appeal","de":"breiten Anklang finden","ex":"The new pricing model should [have broad appeal] among small businesses."},' +
  '{"p":"lose its appeal","de":"seinen Reiz verlieren","ex":"After a few weeks the tool began to [lose its appeal] for the team."}]}' +
  ']}';

const ID = 'word-senses';
const VERSION = 1;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Tolerant lesen: `{senses, card}`, ein nacktes Array, `meanings`/`items`; höchstens 3 Bedeutungen (der Rest wird abgeschnitten). */
function loose(v: unknown): unknown {
  if (Array.isArray(v)) return { senses: v.slice(0, SENSES_MAX_OUT + 2), card: null };
  if (!isObj(v)) return v;
  const list = v.senses ?? v.meanings ?? v.items;
  const card = typeof v.card === 'number' ? v.card : typeof v.card === 'string' && /^\d$/.test(v.card) ? Number(v.card) : null;
  return { senses: Array.isArray(list) ? list.slice(0, SENSES_MAX_OUT + 2) : list, card };
}

const schema: z.ZodType<SensesOut> = z.preprocess(loose, z.object({ senses: z.array(z.unknown()).min(1).max(SENSES_MAX_OUT + 2), card: z.number().int().min(1).max(9).nullable() }));

export const wordSenses: PromptTemplate<SensesVars, SensesOut> = {
  id: ID,
  version: VERSION,
  tier: 'default',
  cache: false,
  budget: { bgPerDay: SENSES_BG_PER_DAY },
  build(vars) {
    const ctx = clip(vars.ctx, CTX_MAX);
    return [
      header({ id: ID, version: VERSION }),
      'You are an experienced Business English teacher (CELTA/DELTA). A German-speaking business professional (CEFR B2, aiming for C1) has just saved a word card. List the IMPORTANT meanings of the word, so that each can be learned as its own card.',
      'American English only: US spelling and US vocabulary.',
      ctx ? `Learner work context: ${ctx}` : 'Learner work context: (none, use general business life)',
      `Word: ${clip(vars.word, 60)}`,
      `Card part of speech: ${clip(vars.pos, 20) || '-'}`,
      `Card meaning (German): ${clip(vars.de, 80) || '-'}`,
      `Card sentence: ${clip(vars.ex, 220) || '-'}`,
      'Reply with only one JSON object, no other text, exactly this shape:',
      SENSES_EXAMPLE,
      'Rules:',
      '- senses: the meanings a C1 learner really needs in work and everyday life, most useful for the work of the learner first, usually 1 or 2; a third only if it is as common in business as the others. Leave out rare, archaic and slang meanings and narrow specialist meanings from other fields (medicine, sports, science); meanings common in the field of the learner (software, document management, sales, finance) count as important. Never list a fixed phrase, idiom or phrasal verb that contains the word as a sense (for account: not take into account, not on account of); those belong in col. Two entries are different senses only if a learner dictionary gives them clearly different definitions AND a German speaker needs a different German word. The same meaning in another part of speech is ONE sense, not two (appeal n. = Reiz and appeal to v. = ansprechen are one sense), and a mere nuance is not a sense (issue = Problem, Frage, Thema is one sense). Give such a sense once, in the part of speech used most in business.',
      '- If the word has only ONE important meaning, give exactly one sense. Never invent a second meaning to fill the list.',
      '- The meaning used in the card sentence must be one of the senses, in the card\'s part of speech and with the card\'s German meaning as its first German word. card: its number in your list (1 = first).',
      '- pos: noun, verb, adjective, adverb, preposition or conjunction; phrasal verb or phrase ONLY if the card word itself is one. de: the natural German equivalent(s) for exactly this meaning, 1 to 4 words each, separated by a comma, at most 60 characters; most common equivalent first, verbs in the infinitive, nouns capitalized without article. Never a false friend or look-alike (eventually is not eventuell, actual is not aktuell, become is not bekommen, sensible is not sensibel). The German words of two senses must not overlap. def: a short English definition (6 to 18 words) of exactly this meaning, as in a learner dictionary, without using the word itself.',
      '- sents: exactly 2 new, natural sentences (8 to 20 words) from meetings, emails, clients, projects or everyday life, each containing the word exactly once with exactly THIS meaning and part of speech. A reader must be able to tell the meaning from the sentence alone: give a clear context clue (for the legal sense: court, ruling, lawyer) and use the word in its typical pattern (appeal to sb, appeal against a decision). Write as a native US colleague would, not as a textbook definition. Never a sentence that would also fit another sense in the list.',
      '  - de: a natural German translation that contains one of the German words from de for this sense, also inside a compound such as Hauptreiz (never the German word of another sense). sit: the situation in 1 to 3 English words.',
      '- col: 2 or 3 fixed collocations (2 to 5 words, containing the word) that belong to exactly this meaning, as listed in a collocations dictionary, never ending with a bare preposition. de: the natural German collocation, not word for word (have broad appeal = breiten Anklang finden, not breite Anziehungskraft); prefer verb + noun and adjective + noun patterns a business user needs, never trivial ones (an appeal, the appeal). ex: one business sentence (6 to 20 words) with the collocation inside exactly ONE pair of square brackets (only the words of the collocation, plus an article if needed).',
      '- The example answer above only shows the format (it is for the word appeal). Never reuse its sentences or collocations.',
      '- Do not repeat or closely copy the card sentence. Invented names only, never facts about real companies or people.',
      '- No straight double quotes, no brackets except the one pair in col.ex, no British spelling.',
    ].join('\n');
  },
  schema: () => schema,
};
