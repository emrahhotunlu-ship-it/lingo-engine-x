import { z } from 'zod';
import { isWrongLang } from '../domain/lang/detect';
import { bridgeWordInText, type BridgePatVars } from './applyBridge';
import { clip, header, langName } from './common';
import { PLAIN_RULE } from './plainRule';
import { clipped } from './tolerant';
import type { PromptTemplate, UiLang } from './types';

// apply-bridge-help@1 (Live-Kommentar Emrah 07.12.2026 zu „Eigener Satz“ mit `cp.pp`: „ich verstehe die Aufgabenform gar nicht … ohne Hilfe“):
// Knopf „Hilfe – Beispiel mit meinem Wort“ der Brücken-Sätze. EIN Beispielsatz mit genau diesem Zielwort in genau diesem Muster, dazu die deutsche
// Übersetzung und ein Satz, wo das Muster im Satz steckt (`at` = die wörtlichen Musterwörter, die App hebt sie hervor).
// Der Satz wird nur gezeigt, nie ins Eingabefeld übernommen (Emrah schreibt seinen eigenen). Stufe `quick`, nur auf Antippen, 24 h
// zwischengespeichert (dasselbe Wort mit demselben Muster braucht keinen neuen Aufruf); ein Neuversuch nur bei Schemaverletzung (A6.3), dann gilt
// `lenient` (eine unbelegte Fundstelle oder eine Erklärung in der falschen Sprache fällt weg, statt die Hilfe zu verwerfen).
// Die Situation und der Satzanfang der Aufgabe gehen nur als „nicht benutzen“ mit: die Hilfe soll das Muster zeigen, nicht Emrahs Satz vorwegnehmen.

export type BridgeHelpVars = {
  word: { word: string; meaning: string; kind: 'w' | 'pv' | 'col' | 'ch' };
  pat: Pick<BridgePatVars, 'id' | 'name' | 'form' | 'use' | 'example'>;
  /** Situation der Aufgabe (englisch) und vorgeschlagener Satzanfang; die Hilfe nimmt beide NICHT vorweg. */
  situation?: string;
  starter?: string;
  uiLang: UiLang;
};

export type BridgeHelpOut = {
  /** Beispielsatz (US-Englisch) mit Zielwort und Muster. */
  sentence: string;
  /** Deutsche Übersetzung; "" wenn Claude keine brauchbare geliefert hat (nur im Neuversuch). */
  de: string;
  /** Ein Satz in der Oberflächensprache: wo steckt das Muster? "" wenn unbrauchbar (nur im Neuversuch). */
  why: string;
  /** Die Wörter des Satzes, die das Muster tragen (wörtlich), sonst "". */
  at: string;
};

const ID = 'apply-bridge-help';
// @2 (Offensive O4): Alltagssprache statt Fachwörter.
const VERSION = 2;
export const HELP_MIN_WORDS = 8;
export const HELP_MAX_WORDS = 18;
/** Etwas Luft um die genannten Grenzen, bevor die App nachfragt. */
const HARD_MIN_WORDS = 6;
const HARD_MAX_WORDS = 22;
const SENTENCE_MAX = 220;
const WHY_MAX = 220;
const AT_MAX = 120;
/** Fundstelle: das kürzeste Stück, das das Muster trägt (Lehrer-Befund 07.12.2026). */
export const AT_MAX_WORDS = 6;

export const BRIDGE_HELP_EXAMPLE = '{"sentence":"…","de":"…","why":"…","at":"…"}';

const flat = (s: string): string => s.toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim();
const words = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;
const blank = (v: unknown): unknown => (v === null || v === undefined ? '' : v);

/** Wo steht `part` im Satz (Groß-/Kleinschreibung und Apostroph-Formen egal)? `[von, bis)` in Zeichen von `text`, sonst `null`. */
export function spanOf(text: string, part: string): [number, number] | null {
  const p = flat(part);
  if (!p) return null;
  // `flat` ändert die Länge nur bei Leerraum: die Suche läuft auf einer Fassung mit gleicher Länge (nur Kleinschreibung und Apostrophe).
  const same = (s: string): string => s.toLowerCase().replace(/[’‘`]/g, "'");
  const i = same(text).indexOf(same(part.trim()));
  return i >= 0 ? [i, i + part.trim().length] : null;
}

function schemaFor(v: BridgeHelpVars, lenient: boolean): z.ZodType<BridgeHelpOut> {
  return z
    .object({
      sentence: z.preprocess(blank, clipped(1, SENTENCE_MAX)),
      de: z.preprocess(blank, clipped(0, SENTENCE_MAX)),
      why: z.preprocess(blank, clipped(0, WHY_MAX)),
      at: z.preprocess(blank, clipped(0, AT_MAX)),
    })
    .transform((raw, ctx): BridgeHelpOut => {
      const issue = (path: string, message: string): void => ctx.addIssue({ code: 'custom', path: [path], message });
      const sentence = raw.sentence.replace(/\s+/g, ' ').trim();
      // Ohne das Zielwort oder weit außerhalb der Länge ist die Hilfe wertlos: auch im Neuversuch ein Fehler (Knopf „Erneut versuchen“).
      if (!bridgeWordInText(sentence, { word: v.word.word, kind: v.word.kind })) issue('sentence', `must contain the target word "${v.word.word}"`);
      const n = words(sentence);
      if (n < HARD_MIN_WORDS || n > HARD_MAX_WORDS) issue('sentence', `must have ${HELP_MIN_WORDS} to ${HELP_MAX_WORDS} words`);
      if (isWrongLang(sentence, 'en')) issue('sentence', 'must be written in English');
      let de = raw.de.trim();
      if (!de || isWrongLang(de, 'de')) {
        if (!lenient) issue('de', 'give the German translation of the sentence');
        else de = '';
      }
      let why = raw.why.trim();
      if (!why || isWrongLang(why, v.uiLang)) {
        if (!lenient) issue('why', `give one sentence in ${langName(v.uiLang)}`);
        else why = '';
      }
      let at = raw.at.trim();
      if (at && !spanOf(sentence, at)) {
        if (!lenient) issue('at', 'copy into "at" the exact words of the sentence that carry the pattern');
        else at = '';
      }
      if (at && words(at) > AT_MAX_WORDS) {
        if (!lenient) issue('at', `"at" must be the shortest stretch that carries the pattern, at most ${AT_MAX_WORDS} words`);
        else at = '';
      }
      if (!at && !lenient) issue('at', 'copy into "at" the exact words of the sentence that carry the pattern');
      return { sentence, de, why, at };
    });
}

export const applyBridgeHelp: PromptTemplate<BridgeHelpVars, BridgeHelpOut> = {
  id: ID,
  version: VERSION,
  tier: 'quick',
  cache: { gcTime: 86_400_000 },
  build(v) {
    const p = v.pat;
    const w = v.word;
    const meaning = w.meaning.trim() ? `; meaning: ${clip(w.meaning, 80)}` : '';
    return [
      header({ id: ID, version: VERSION }),
      'A German-speaking learner (B2, aiming for C1, business English) has to write his own sentence with a target word and a target grammar pattern. He does not yet see how the pattern works with his word. Show him ONE model sentence.',
      `Target word: ${clip(w.word, 60)} (${w.kind === 'pv' ? 'phrasal verb' : w.kind === 'col' ? 'collocation' : w.kind === 'ch' ? 'phrase' : 'word'}${meaning})`,
      `Target pattern: ${clip(p.id, 40)}: ${clip(p.name, 100)} | form: ${clip(p.form, 160)} | use: ${clip(p.use, 240)} | example: ${clip(p.example, 200)}`,
      ...(v.situation?.trim() ? [`His task situation (do NOT write about it, he writes that sentence himself): ${clip(v.situation, 200)}`] : []),
      ...(v.starter?.trim() ? [`Suggested start of his sentence (do NOT begin with it): ${clip(v.starter, 80)}`] : []),
      `Explanation language: ${langName(v.uiLang)}`,
      'Reply with only one JSON object in this format:',
      BRIDGE_HELP_EXAMPLE,
      'Rules:',
      `- sentence: one natural sentence in American business English, ${HELP_MIN_WORDS} to ${HELP_MAX_WORDS} words, that uses the target word in the meaning given (an inflected form is fine) AND the target pattern, clearly and correctly. Use the pattern exactly as its form describes; do not use a neighbouring pattern. Use only common words; never a word rarer than the target. A different topic than his task situation.`,
      '- If the pattern is a participle clause, its implied subject must be the subject of the main clause. Do not use fixed prepositional participles (based on, given, according to, considering) as the pattern.',
      '- Put the target word inside or right next to the pattern words whenever natural.',
      '- de: a natural German translation of the sentence; keep the participle structure if German allows it.',
      '- why: one short sentence in the explanation language that says where the pattern is in the sentence and what it does there; quote the pattern words; for participles say who does the action (e.g. the schedule was revised – it did not revise anything).',
      PLAIN_RULE,
      `- at: the shortest exact stretch that carries the pattern (max ${AT_MAX_WORDS} words, e.g. the participle phrase before the comma), copied character by character.`,
      '- Never use the straight double quote character inside text values.',
    ].join('\n');
  },
  schema: (v) => schemaFor(v, false),
  lenient: (v) => schemaFor(v, true),
};
