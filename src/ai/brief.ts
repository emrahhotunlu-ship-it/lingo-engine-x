import { sentenceDe, SENTENCE_DE_MAX } from '../prompts/sentenceDe';
import type { TranslateOut, TranslateVars } from '../prompts/translate';
import { knownDe, rememberDe } from './sentenceDeStore';
import type { PromptTemplate } from './types';

// Kurze Fassung für Karten (Offensive O2). `useAsk` ist der Weg der Karten: Dort zeigt „Auf Deutsch“ genau einen Satz, die Vorlage `translate`
// schrieb aber auch Alternativen, Hinweise und Fachbegriffe (rund zehnmal so viel Text). Für ganze englische Sätze nimmt `useAsk` deshalb
// `sentence-de` und schaut zuerst in die Ablage. Der Übersetzer (features/companion/translate) ruft `askJson` direkt und bekommt weiter alles.

export type Brief<V, O> = { template: PromptTemplate<V, O>; known: O | null; keep(out: O): void };

export function briefFor<V, O>(template: PromptTemplate<V, O>, vars: V, refresh: boolean): Brief<V, O> {
  const v = vars as unknown as TranslateVars;
  if (template.id !== 'translate' || v.from !== 'en' || v.register !== 'neutral' || v.text.trim().length > SENTENCE_DE_MAX || v.text.trim().split(/\s+/).length < 3)
    return { template, known: null, keep: () => undefined };
  const de = refresh ? null : knownDe(v.text);
  const known: TranslateOut | null = de ? { source: 'en', translation: de, register: 'neutral', alternatives: [], notes: [], terms: [] } : null;
  return {
    template: sentenceDe as unknown as PromptTemplate<V, O>,
    known: known as O | null,
    keep: (out) => rememberDe([[v.text, (out as unknown as TranslateOut).translation]]),
  };
}
