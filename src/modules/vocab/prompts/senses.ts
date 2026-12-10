import { z } from 'zod';
import { clip, header, type PromptTemplate } from '../shared';

// word-senses@2 (10.12.2026: nur nützliche Bedeutungen, Emrahs Regel; @1 seit 30.11.2026) (Mehrere Bedeutungen je Wort, Emrah 30.11.2026, docs/umbau/vokabeln/bedeutungen.md S3): beim Hinzufügen eines Worts die wirklich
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
/** `cardConflict`: kurzer Grund, wenn der Kartensatz zu keiner der Bedeutungen passt (dann `card: null`, es entstehen keine Geschwister). */
export type SensesOut = { senses: unknown[]; card: number | null; cardConflict: string | null };

export const SENSES_BG_PER_DAY = 8;
export const SENSES_MAX_OUT = 3;
const CTX_MAX = 300;

/**
 * Beispielantwort im Prompt (Wort „charge“, nicht das Testwort „appeal“; Prüfbefund 30.11.2026). Kopf und Wortpartner bestehen `acceptSenses`;
 * ihre Sätze gelten als abgeschrieben (`SENSES_EXAMPLE_SENTENCES`, Test).
 */
export const SENSES_EXAMPLE =
  '{"card":1,"cardConflict":null,"senses":[' +
  '{"pos":"noun","de":"Gebühr, Kosten","def":"an amount of money that you have to pay for a service","pat":"a charge for sth",' +
  '"sents":[{"en":"The bank adds a small charge for every transfer to a foreign account.","de":"Die Bank berechnet für jede Überweisung auf ein Auslandskonto eine kleine Gebühr.","sit":"finance","cue":"bank"},' +
  '{"en":"Delivery is free, but there is an extra charge for weekend service.","de":"Die Lieferung ist kostenlos, aber für den Wochenendservice fällt eine zusätzliche Gebühr an.","sit":"customer email","cue":"free"}],' +
  '"col":[{"p":"free of charge","de":"kostenlos","ex":"Software updates are [free of charge] for all customers."},' +
  '{"p":"an extra charge","de":"ein Aufpreis","ex":"Express delivery comes at [an extra charge] of twenty dollars."}]},' +
  '{"pos":"noun","de":"Anklage, Vorwurf","def":"a formal statement saying that someone has committed a crime","pat":"a charge of sth",' +
  '"sents":[{"en":"The police dropped the charge against the driver after they watched the video.","de":"Die Polizei ließ die Anklage gegen den Fahrer fallen, nachdem sie das Video gesehen hatte.","sit":"news","cue":"police"},' +
  '{"en":"The former manager now faces a charge of fraud in a federal court.","de":"Dem ehemaligen Manager droht jetzt vor einem Bundesgericht eine Anklage wegen Betrugs.","sit":"news","cue":"court"}],' +
  '"col":[{"p":"drop the charges","de":"die Anklage fallen lassen","ex":"The prosecutor decided to [drop the charges] last week."},' +
  '{"p":"face charges","de":"angeklagt sein","ex":"Two employees now [face charges] of insider trading."}]}' +
  ']}';

const ID = 'word-senses';
const VERSION = 2;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Tolerant lesen: `{senses, card}`, ein nacktes Array, `meanings`/`items`; höchstens 3 Bedeutungen (der Rest wird abgeschnitten). */
function loose(v: unknown): unknown {
  if (Array.isArray(v)) return { senses: v.slice(0, SENSES_MAX_OUT + 2), card: null, cardConflict: null };
  if (!isObj(v)) return v;
  const list = v.senses ?? v.meanings ?? v.items;
  const card = typeof v.card === 'number' ? v.card : typeof v.card === 'string' && /^\d$/.test(v.card) ? Number(v.card) : null;
  const conflict = typeof v.cardConflict === 'string' && v.cardConflict.trim() ? v.cardConflict.trim().slice(0, 200) : null;
  return { senses: Array.isArray(list) ? list.slice(0, SENSES_MAX_OUT + 2) : list, card, cardConflict: conflict };
}

const schema: z.ZodType<SensesOut> = z.preprocess(loose, z.object({ senses: z.array(z.unknown()).min(1).max(SENSES_MAX_OUT + 2), card: z.number().int().min(1).max(9).nullable(), cardConflict: z.string().nullable() }));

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
      'You are an experienced Business English teacher (CELTA/DELTA). A German-speaking business professional (CEFR B2, aiming for C1) has just saved a word card. List the IMPORTANT meanings of the word; they are all practiced on the same card.',
      'American English only: US spelling and US vocabulary.',
      ctx ? `Learner work context: ${ctx}` : 'Learner work context: (none, use general business life)',
      `Word: ${clip(vars.word, 60)}`,
      `Card part of speech: ${clip(vars.pos, 20) || '-'}`,
      `Card meaning (German): ${clip(vars.de, 80) || '-'}`,
      `Card sentence: ${clip(vars.ex, 220) || '-'}`,
      'Reply with only one JSON object, no other text, exactly this shape:',
      SENSES_EXAMPLE,
      'Rules:',
      '- senses: only USEFUL meanings: the ones this learner will really meet or need at work or in normal adult conversation, most useful for the work of the learner first, usually 1 or 2; a third only if it is as useful as the others. Usefulness for the learner beats dictionary order. Leave out rare, archaic and slang meanings, narrow specialist meanings from other fields (medicine, sports, science) unless the card itself uses them, and literal physical or household meanings that an office worker hardly ever talks about (for stroke: not stroke a dog, not a brush stroke). Meanings common in the field of the learner (software, document management, sales, finance) count as important. A figurative meaning that is mostly used in one typical pattern counts as a sense when a learner dictionary defines it (for stroke: a stroke of luck, in broad strokes); give that pattern in pat. Never list a mere phrase built from the main meaning or a phrasal verb as a sense (for account: not take into account, not on account of); those belong in col. Two entries are different senses only if a learner dictionary gives them clearly different definitions AND a German speaker needs a different German word. The same meaning in another part of speech is ONE sense, not two (charge n. = Gebühr and charge v. = berechnen are one sense), and a mere nuance is not a sense (issue = Problem, Frage, Thema is one sense). Give such a sense once, in the part of speech used most in business.',
      '- If the word has only ONE important meaning, give exactly one sense. Never invent a second meaning to fill the list.',
      '- The meaning used in the card sentence must be one of the senses, in the part of speech of the card and with the German meaning of the card as its first German word. card: its number in your list (1 = first). If the card sentence fits none of the important senses (or uses the word in a rare meaning), set card to null and cardConflict to a short English reason; otherwise cardConflict is null.',
      '- pos: noun, verb, adjective, adverb, preposition or conjunction; phrasal verb or phrase ONLY if the card word itself is one. de: the natural German equivalent(s) for exactly this meaning, 1 to 4 words each, separated by a comma, at most 60 characters; most common equivalent first, verbs in the infinitive, nouns capitalized without article. Never a false friend or look-alike (eventually is not eventuell, actual is not aktuell, become is not bekommen, sensible is not sensibel). The German words of two senses must not overlap. def: a short English definition (6 to 18 words) of exactly this meaning, as in a learner dictionary, without using the word itself. pat (optional): the typical pattern of this sense in 2 to 5 words (a charge for sth, charge sb with sth).',
      '- sents: exactly 2 new, natural sentences (8 to 20 words) from meetings, emails, clients, projects or everyday life, each containing the word exactly once with exactly THIS meaning and part of speech. Apart from the word itself use only B1 to B2 vocabulary, so that the sentence is easy to understand. A reader must be able to tell the meaning from the sentence alone: give a clear context clue (for the legal sense of charge: police, court, lawyer) and use the word in its typical pattern. Write as a native US colleague would, not as a textbook definition. Never a sentence that would also fit another sense in the list.',
      '  - de: a natural German translation that contains one of the German words from de for this sense, also inside a compound such as Bearbeitungsgebühr (never the German word of another sense). sit: the situation in 1 to 3 English words. cue (optional): the ONE word of the sentence that gives the meaning away (bank, court), never the word itself.',
      '- col: 2 or 3 fixed collocations (2 to 5 words, containing the word) that belong to exactly this meaning, as listed in a collocations dictionary, never ending with a bare preposition. de: the natural German collocation, not word for word (free of charge = kostenlos, not frei von Gebühr); prefer verb + noun and adjective + noun patterns a business user needs, never trivial ones (a charge, the charge). ex: one business sentence (6 to 20 words) with the collocation inside exactly ONE pair of square brackets, in exactly the form of p (only an article may change: [drop the charges] for drop the charges).',
      '- The example answer above only shows the format (it is for the word charge). Never reuse its sentences or collocations.',
      '- Do not repeat or closely copy the card sentence. Invented names only, never facts about real companies or people.',
      '- No straight double quotes, no brackets except the one pair in col.ex, no British spelling.',
    ].join('\n');
  },
  schema: () => schema,
};
