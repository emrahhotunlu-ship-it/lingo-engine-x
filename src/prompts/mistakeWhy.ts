import { z } from 'zod';
import { isWrongLang } from '../domain/lang/detect';
import type { Deviation } from '../domain/grammar/sentenceFix';
import { clip, header } from './common';
import { looseBool } from './produceCheck';
import { PLAIN_RULE } from './plainRule';
import type { PromptTemplate, UiLang } from './types';

// mistake-why@1 „Warum genau meine Antwort?“ (Emrah 08.11.2026: „ich checke meinen Fehler nicht, weil du ihn nicht erklärst, sondern mir generelle Regeln gibst“; Lehrer-Stichprobe:
// Erklärungen zu echten Fehlern 3,5/10, 13 von 15 erklären nicht seine Antwort). Bei einer falschen Antwort sagt Claude in EINEM Satz, warum genau
// diese Form nicht passt, und schreibt EINEN neuen Lückensatz zum selben Punkt („Gleich nochmal“). „Du → richtig“ rechnet die App selbst (alignWords),
// Claude bekommt die Stelle mitgeteilt. Gibt es eine hinterlegte Erklärung zu genau dieser falschen Antwort (`known`), nutzt Claude sie.
// `quick`, 24 h zwischengespeichert, nie automatisch wiederholt; genau ein Neuversuch nur bei Schemafehler (A6.3).
//
// mistake-why@2 (Emrah 01.12.2026, Option A): Claude URTEILT zusätzlich – `ok` = die Antwort ist trotzdem richtig und gleichwertig (ersetzt
// `alsoOk`, das als Altname weiter gelesen wird). Neu die Satzform (`sentence`, Aufgaben mit ganzem Satz: Satzkorrektur, Umformung): die App
// gibt den Zielfehler (verbessert oder nicht) und jede Abweichung mit; Claude erklärt in 1–3 Sätzen GENAU diese Abweichungen (nicht die Regel
// der Aufgabe) und sagt mit `fitsGoal`, ob der geübte Punkt getroffen ist. In der Satzform gibt es kein „nochmal“. Bei `ok` bucht die App die
// Antwort über den bestehenden Weg „Auch richtig“ (GrammarItem). Die Lückenform bleibt inhaltlich wie @1.

export type MistakeWhyVars = {
  /** Aufgabe: Satz mit ___ (Verb-Vorgabe in Klammern) oder Auftrag, ≤ 300. */
  task: string;
  /** Antwort des Lernenden, ≤ 160. */
  given: string;
  answer: string;
  accepted: readonly string[];
  /** Die abweichende Stelle (von der App berechnet). */
  du: string;
  richtig: string;
  /** Hinterlegte Erklärung zu genau dieser falschen Antwort (Deutsch), sonst null. */
  known: string | null;
  pattern: { name: string; form: string } | null;
  /** Signalwörter des Musters und das Schlüsselwort (KWT): nur gegen diese prüft das Schema den „Hinweis im Satz“ (english-teacher 08.11.2026). */
  clues?: readonly string[];
  /**
   * Satzform (@2): ganzer Satz als Antwort. `target` = Zielfehler der Aufgabe (Aufgabensatz → Lösung) und ob er verbessert ist (`null` bei
   * Umformungen ohne Fehlersatz); `devs` = jede Abweichung der Antwort von der Lösung außerhalb des Zielfehlers (von der App berechnet).
   */
  sentence?: { target: (Deviation & { fixed: boolean }) | null; devs: readonly Deviation[] } | null;
  uiLang: UiLang;
};

export type MistakeWhyOut = {
  warum: { de: string; en: string };
  /** Urteil (@2, vorher `alsoOk`): die Antwort ist trotzdem richtig und gleichwertig – dann sagt `warum` das, statt einen Grund zu erfinden. */
  ok: boolean;
  /** Trifft die Antwort den geübten Punkt (Satzkorrektur: Zielfehler verbessert)? Nur bei `ok` von Belang (sonst Zielform-Angebot). */
  fitsGoal: boolean;
  /** Neuer Lückensatz (genau einmal ___), Lösung und weitere gültige Lösungen; null, wenn Claude keinen brauchbaren lieferte (Satzform: immer null). */
  nochmal: { en: string; answer: string; accepted: string[] } | null;
};

const ID = 'mistake-why';
// @3 (Offensive O4): Alltagssprache statt Fachwörter (`PLAIN_RULE`).
const VERSION = 3;
/** Prompt-Version für `fitAlt.pv` (Claudes Ja über die Fehler-Karte). */
export const MISTAKE_WHY_PV = `${ID}@${VERSION}`;
export const MISTAKE_WHY_EXAMPLE_JSON = '{"ok":false,"fitsGoal":true,"warum":{"de":"…","en":"…"},"nochmal":{"en":"…","answer":"…","accepted":[]}}';
const MISTAKE_WHY_SENTENCE_JSON = '{"ok":false,"fitsGoal":true,"warum":{"de":"…","en":"…"},"nochmal":null}';

const words = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;
// Abkürzungen („z. B.“, „u. a.“, „e.g.“) zählen nicht als Satzende (english-teacher 08.11.2026).
const ABBR = /\b(?:z\.\s?B|u\.\s?a|d\.\s?h|bzw|ca|etc|e\.g|i\.e|vs)\./gi;
const sentences = (s: string): number => (s.replace(ABBR, '').trim().match(/[.!?](?=\s|$)/g) ?? []).length;
const low = (s: string): string => s.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
/** Die Signalwörter bzw. das Schlüsselwort, die in der Aufgabe wirklich vorkommen. Ohne solche entfällt die Prüfung (sonst fielen gute Sätze wie „h in hour wird nicht gesprochen“ durch). */
function clueWords(v: MistakeWhyVars): string[] {
  const task = ` ${low(v.task).replace(/[^a-z' ]+/g, ' ')} `;
  return (v.clues ?? []).map(low).filter((c) => c.length > 0 && task.includes(` ${c} `));
}

const oneSentence = (lang: 'de' | 'en', v: MistakeWhyVars) =>
  z
    .string()
    .trim()
    .min(10)
    .max(260)
    .superRefine((s, ctx) => {
      if (words(s) > 26) ctx.addIssue({ code: 'custom', message: 'at most 26 words' });
      if (sentences(s) > 1 || s.includes('\n')) ctx.addIssue({ code: 'custom', message: 'exactly one sentence' });
      if (isWrongLang(s, lang)) ctx.addIssue({ code: 'custom', message: lang === 'de' ? 'must be written in German' : 'must be written in English' });
      const t = low(s);
      // Kurze eigene Form (1–4 Wörter): sie muss genannt sein – sonst wäre es wieder eine Regel über die Lösung (english-teacher 08.11.2026).
      const du = low(v.du);
      const needDu = du.length > 0 && words(du) <= 4;
      const named = needDu ? t.includes(du) : [v.du, v.richtig].map(low).filter((x) => x.length > 0).some((x) => t.includes(x));
      if (!named) ctx.addIssue({ code: 'custom', message: needDu ? `must quote the learner form "${v.du}"` : 'must quote the learner form or the correct form' });
    });

/** Kein Zirkelschluss („der Satz verlangt X“): mindestens ein Inhaltswort der Aufgabe (Signalwort, Zeit, Bedeutung) steht im deutschen oder englischen Satz. */
function hasClue(w: { de: string; en: string }, v: MistakeWhyVars): boolean {
  const clues = clueWords(v);
  if (!clues.length) return true;
  const t = ` ${low(w.de)} ${low(w.en)} `.replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ');
  return clues.some((c) => t.includes(` ${c} `));
}

/** „Gleich nochmal“: fällt still weg statt Neuversuch, wenn es nicht passt (keine Lücke, Aufgabe wiederholt, zu lang, Lösung leer). */
function acceptNochmal(x: unknown, v: MistakeWhyVars): MistakeWhyOut['nochmal'] {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const en = typeof o.en === 'string' ? o.en.trim() : '';
  const answer = typeof o.answer === 'string' ? o.answer.trim() : '';
  if (!en || !answer || answer.length > 60) return null;
  if ((en.match(/_{3,}/g) ?? []).length !== 1) return null;
  // Umformung (Schlüsselwort): Ausgangssatz → Rahmen, deshalb länger erlaubt.
  if (words(en) < 5 || words(en) > (en.includes('→') ? 40 : 24)) return null;
  if (low(en) === low(v.task)) return null;
  const accepted = Array.isArray(o.accepted) ? o.accepted.filter((a): a is string => typeof a === 'string' && !!a.trim() && a.length <= 60).map((a) => a.trim()).slice(0, 3) : [];
  return { en, answer, accepted };
}

/** Die Wörter, von denen Claude in der Satzform mindestens eins nennen muss: die Abweichungen der Antwort (und der Zielfehler, wenn offen). */
function sentenceQuotes(v: MistakeWhyVars): string[] {
  const s = v.sentence;
  if (!s) return [];
  const t = s.target && !s.target.fixed ? [s.target.du, s.target.richtig] : [];
  return [...s.devs.flatMap((d) => [d.du, d.richtig]), ...t].map(low).filter((x) => x.length > 0);
}

/** Satzform: 1 bis 3 kurze Sätze in der verlangten Sprache. Die Pflicht, eine Abweichung zu nennen, prüft das Objekt (nur bei `ok: false`). */
const fewSentences = (lang: 'de' | 'en') =>
  z
    .string()
    .trim()
    .min(10)
    .max(480)
    .superRefine((s, ctx) => {
      // Prompt: höchstens 50 Wörter; das Schema lässt Puffer (wie 22/26 in der Lückenform).
      if (words(s) > 66) ctx.addIssue({ code: 'custom', message: 'at most 50 words' });
      if (sentences(s) > 3 || s.includes('\n')) ctx.addIssue({ code: 'custom', message: 'one to three sentences, no line breaks' });
      if (isWrongLang(s, lang)) ctx.addIssue({ code: 'custom', message: lang === 'de' ? 'must be written in German' : 'must be written in English' });
    });

/** Altname `alsoOk` (@1) wird als `ok` gelesen. */
const withOk = (x: unknown): unknown => {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return x;
  const o = x as Record<string, unknown>;
  return o.ok === undefined && o.alsoOk !== undefined ? { ...o, ok: o.alsoOk } : o;
};

export function mistakeWhySchema(v: MistakeWhyVars): z.ZodType<MistakeWhyOut> {
  const sent = !!v.sentence;
  // Ohne Angabe: der geübte Punkt gilt als getroffen, wenn der Zielfehler verbessert ist (Umformung ohne Fehlersatz: getroffen).
  const goal0 = v.sentence?.target ? v.sentence.target.fixed : true;
  return z.preprocess(
    withOk,
    z
      .object({
        warum: sent ? z.object({ de: fewSentences('de'), en: fewSentences('en') }) : z.object({ de: oneSentence('de', v), en: oneSentence('en', v) }),
        ok: z.preprocess(looseBool, z.boolean()).optional().default(false),
        fitsGoal: z.preprocess(looseBool, z.boolean()).catch(goal0).optional().default(goal0),
        nochmal: z.unknown().optional().transform((x) => (sent ? null : acceptNochmal(x, v))),
      })
      .superRefine((o, ctx) => {
        if (o.ok) return;
        if (sent) {
          const q = sentenceQuotes(v);
          const t = ` ${low(o.warum.de)} ${low(o.warum.en)} `;
          if (q.length && !q.some((x) => t.includes(x)))
            ctx.addIssue({ code: 'custom', path: ['warum'], message: `quote the learner's differing words (${q.slice(0, 6).join(', ')}) and explain exactly that difference` });
          return;
        }
        if (!hasClue(o.warum, v))
          ctx.addIssue({ code: 'custom', path: ['warum'], message: `name the clue in the task sentence that rules out the learner form (${clueWords(v).join(', ')}); "the sentence needs X" is not a reason` });
      })
      .transform((o) => ({ warum: o.warum, ok: o.ok, fitsGoal: o.fitsGoal, nochmal: o.ok ? null : o.nochmal })),
  );
}

const line = (label: string, text: string): string => `${label}: ${text}`;

const devText = (d: Deviation): string => (d.du && d.richtig ? `"${clip(d.du, 60)}" instead of "${clip(d.richtig, 60)}"` : d.du ? `extra "${clip(d.du, 60)}"` : `missing "${clip(d.richtig, 60)}"`);

/** Satzform (@2): Urteil und Erklärung genau zu den Abweichungen eines ganzen Satzes. */
function buildSentence(v: MistakeWhyVars, s: NonNullable<MistakeWhyVars['sentence']>): string {
  const target = s.target;
  return [
    header({ id: ID, version: VERSION }),
    'You check ONE answer of a German-speaking learner (B2, aiming for C1, business English) to a grammar exercise with a whole sentence. The app graded it as wrong because it differs from the model answer.',
    'Decide whether the learner sentence is nevertheless correct AND equivalent: fully grammatical, natural in American or British English, and saying the same thing as the model answer. A synonym is fine only if it keeps meaning AND register in this business context, e.g. customer/client, agreement/contract; not fine: a different action, time, person, number, article, modal or polarity, an informal word in a formal sentence, a German calque.',
    'Then explain in German and English exactly the differences listed below: what is wrong with the learner words and what fits instead, or why they also work. Do not explain the grammar point of the exercise unless the target mistake is still in the learner sentence.',
    line('Task', clip(v.task, 300)),
    line('Learner sentence', clip(v.given, 300)),
    line('Model answer', clip(v.answer, 300)),
    v.accepted.length > 1 ? line('Also accepted', v.accepted.slice(0, 4).map((a) => clip(a, 120)).join(' | ')) : '',
    v.pattern ? line('Grammar point practiced', `${clip(v.pattern.name, 100)} (${clip(v.pattern.form, 120)})`) : '',
    target ? line('Target mistake of the task', `"${clip(target.du, 60)}" → "${clip(target.richtig, 60)}" (${target.fixed ? 'the learner fixed it correctly' : 'NOT fixed by the learner'})`) : '',
    s.devs.length ? line('Differences from the model answer', s.devs.slice(0, 6).map(devText).join('; ')) : '',
    v.known ? line('Known explanation for the target mistake (German)', clip(v.known, 240)) : '',
    'Reply with only one JSON object in exactly this shape:',
    MISTAKE_WHY_SENTENCE_JSON,
    'Rules:',
    '- ok: true only if you have no real doubt that the learner sentence is correct and equivalent. Do not be generous: when in doubt, false.',
    '- fitsGoal: true if the learner sentence still uses the practiced grammar point correctly (for a correction task: the target mistake is fixed); otherwise false.',
    '- warum: German "de" and English "en", one to three short sentences each, at most 50 words. Quote the learner words in „…“ (de) and “…” (en). If the target mistake is fixed, confirm it first in a few words. Explain the most important difference first: what is wrong and what fits instead; group small ones in a few words; if a difference is fine, say so in a few words. If ok is true, say briefly why the learner version also works; if the words differ in nuance or register, name it in one short clause (e.g. client = rather a client of a service or consultancy, customer = a buyer; both fit here). Name the German habit only if it is a real transfer; never invent one. No general rules, no grammar terms beyond tense names, no abbreviations.',
    '- nochmal: always null.',
    PLAIN_RULE,
    '- Never invent grammar rules. Never use the straight double quote character inside text values.',
  ]
    .filter(Boolean)
    .join('\n');
}

export const mistakeWhy: PromptTemplate<MistakeWhyVars, MistakeWhyOut> = {
  id: ID,
  version: VERSION,
  tier: 'quick',
  cache: { gcTime: 86_400_000 },
  build(v) {
    if (v.sentence) return buildSentence(v, v.sentence);
    return [
      header({ id: ID, version: VERSION }),
      'You diagnose ONE answer of a German-speaking learner (B2, aiming for C1, business English) that the app graded as wrong.',
      'Explain why exactly the learner form does not work HERE. Do not state a general rule without naming the learner form. American English is the standard; British forms count as correct.',
      'If the learner form is in fact also correct, natural English for this task, set "ok": true and say so in warum instead of inventing a reason. Otherwise "ok": false.',
      line('Task', clip(v.task, 300)),
      line('Learner answer', clip(v.given, 160)),
      line('Correct answer', clip(v.answer, 160)),
      v.accepted.length > 1 ? line('Also accepted', v.accepted.slice(0, 4).map((a) => clip(a, 80)).join(' | ')) : '',
      line('Wrong part (learner)', clip(v.du, 80)),
      line('Correct part', clip(v.richtig, 80)),
      clueWords(v).length ? line('Clue words in this sentence', clueWords(v).join(', ')) : '',
      v.pattern ? line('Grammar point', `${clip(v.pattern.name, 100)} (${clip(v.pattern.form, 120)})`) : '',
      v.known ? line('Known explanation for exactly this mistake (German; keep its content)', clip(v.known, 240)) : '',
      'Reply with only one JSON object in exactly this shape:',
      MISTAKE_WHY_EXAMPLE_JSON,
      'Rules:',
      // Wortlaut nach english-teacher 08.11.2026. Das Schema erlaubt 26 Wörter als Puffer für die 22 im Prompt.
      `- warum: ONE sentence, max 22 words, German "de" and English "en". Start with the learner form in „…“ (de) and “…” (en) (${clip(v.du || v.richtig, 60)}), say what it signals or means, then quote the word in THIS sentence that rules it out (signal word, key word, meaning); "the sentence needs X" is not a reason. Name the German habit only if this is a real German transfer (seit + Präsens, gestern habe ich …, Wenn … wird, Informationen); never invent one. Tense names (Past Simple) are fine; no other grammar terms, no abbreviations, no "always/never" rules.`,
      '- fitsGoal: true if the learner answer uses the practiced grammar point; otherwise false.',
      '- If the learner form is only a typo, say so and nothing else.',
      PLAIN_RULE,
      '- nochmal: ONE new business sentence (8 to 18 words). Keep the SAME trigger (same signal word, conjunction or key word) and the same answer form; change only the topic. Exactly one gap ___; exactly one natural solution; base verb in brackets if the point is a verb form, otherwise no hint. "answer" is the gap text; put contractions or other equally correct gap texts in "accepted" (at most 3).',
      '- Key word transformation task: nochmal is again a transformation in one line: "<new source sentence> → <frame with ___> (KEYWORD)". In warum, say what the learner version changes (meaning, missing word around the key word, key word changed).',
      '- Choice task: nochmal is a gap to type, not a choice. Never reuse the task sentence.',
      '- If ok is true, nochmal is null.',
      '- Never invent grammar rules. Never use the straight double quote character inside text values.',
    ]
      .filter(Boolean)
      .join('\n');
  },
  schema: (v) => mistakeWhySchema(v),
};
