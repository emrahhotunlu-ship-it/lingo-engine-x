import { z } from 'zod';
import { termsIn } from '../domain/grammar/terms';
import { isWrongLang } from '../domain/lang/detect';
import { clip, header, langName } from './common';
import { clipped } from './tolerant';
import type { PromptTemplate, UiLang } from './types';

// apply-bridge-goal@1 (Offensive O4, 23.12.2026): die Aufgabe vom Sinn her. Bisher stand die Situation fest beim Muster und das Übungswort kam zufällig
// dazu („narrow“ + „Hosting in Deutschland“: Emrah brach den Satz ab). Claude schreibt je Satz EINE Situation und EINE Aussage, die Wort UND Muster
// natürlich brauchen – in der Oberflächensprache, ohne die englische Lösung zu verraten. Stufe `quick`, ein Aufruf für alle Sätze der Runde, beim Öffnen;
// kommt nichts Brauchbares, gilt der geprüfte Rahmen des Musters. Benotet wird damit nie.

export type BridgeGoalItem = { id: string; word: string; meaning: string; pat: { say: string; form: string; example: string } };
export type BridgeGoalVars = { items: BridgeGoalItem[]; uiLang: UiLang; ctx?: string };
export type BridgeGoal = { id: string; sit: string; say: string };
export type BridgeGoalOut = { goals: BridgeGoal[] };

const ID = 'apply-bridge-goal';
const VERSION = 1;
export const GOAL_SIT_WORDS = 18;
export const GOAL_SAY_WORDS = 24;
const words = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;
const flat = (s: string): string => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ')} `;

/** Brauchbar: richtige Sprache, kurz, kein Fachwort, und das englische Übungswort steht nicht schon da. */
export function goalOk(g: BridgeGoal, item: BridgeGoalItem, lang: UiLang): boolean {
  const both = `${g.sit} ${g.say}`;
  if (!g.sit.trim() || !g.say.trim() || words(g.sit) > GOAL_SIT_WORDS + 6 || words(g.say) > GOAL_SAY_WORDS + 6) return false;
  if (isWrongLang(both, lang) || termsIn(both, lang).length > 0) return false;
  // „to strip“ → „strip“: auch die Grundform allein darf nicht schon dastehen.
  const bare = item.word.trim().toLowerCase().replace(/^(?:to|an?|the) /, '');
  return lang === 'en' || bare.length < 4 || !flat(both).includes(` ${bare} `);
}

export const applyBridgeGoal: PromptTemplate<BridgeGoalVars, BridgeGoalOut> = {
  id: ID,
  version: VERSION,
  tier: 'quick',
  cache: { gcTime: 86_400_000 },
  build(v) {
    return [
      header({ id: ID, version: VERSION }),
      'A German-speaking professional (B2, aiming for C1) practices saying things in English. For each item, invent ONE everyday work or life situation and tell him WHAT to say. He then writes one English sentence of his own that needs the word AND the way of saying it.',
      ...(v.ctx?.trim() ? [`His work: ${clip(v.ctx, 200)}`] : []),
      `Language of sit and say: ${langName(v.uiLang)}`,
      ...v.items.map((i) => `Item ${i.id}: word "${clip(i.word, 60)}"${i.meaning.trim() ? ` in the meaning "${clip(i.meaning, 80)}"` : ''} | what he should express: ${clip(i.pat.say, 160)} | English form he should end up using: ${clip(i.pat.form, 140)} | example: ${clip(i.pat.example, 160)}`),
      'Reply with only one JSON object in this format:',
      '{"goals":[{"id":"…","sit":"…","say":"…"}]}',
      'Rules:',
      '- One goal per item, same id. If no natural sentence needs both the word and the form, leave this item out.',
      `- sit: who he talks or writes to and what is going on, one short sentence, at most ${GOAL_SIT_WORDS} words, concrete and believable.`,
      `- say: starts with "Sag" or "Schreib" (German) or "Say" or "Write" (English) and gives the full message in his own language, at most ${GOAL_SAY_WORDS} words, so that he only has to find the English. The meaning must naturally call for the word in the given meaning and for the given form; a simpler form would lose part of the message.`,
      '- If the form depends on time, say must contain the clue (seit März, bis Freitag, gestern, bevor …).',
      '- Good: Sag, dass ihr die Auswahl bis Freitag auf zwei Anbieter eingegrenzt haben werdet. Bad (too vague): Sag etwas über die Auswahl.',
      '- German: natural everyday German, informal du, never a word-for-word translation of an English sentence.',
      '- Never write the English word, the English solution or part of it. Never mention grammar, tenses or forms.',
      '- Do not reuse the topic of the example. No straight double quote character inside text values.',
    ].join('\n');
  },
  schema: (v) =>
    z
      .object({ goals: z.array(z.object({ id: z.string(), sit: clipped(0, 260), say: clipped(0, 320) })) })
      // Unbrauchbares fällt still weg (der geprüfte Rahmen gilt), nie ein Neuversuch dafür.
      .transform((o) => ({ goals: o.goals.flatMap((g) => { const it = v.items.find((i) => i.id === g.id); return it && goalOk(g, it, v.uiLang) ? [{ id: g.id, sit: g.sit.trim(), say: g.say.trim() }] : []; }) })),
};
