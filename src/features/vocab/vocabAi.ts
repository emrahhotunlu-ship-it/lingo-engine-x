import { defineCheck, dismissCheck, retryCheck, submitCheck, useChecks, useCheckText } from '../../ai/checks';
import { askJson } from '../../ai/gate';
import { readPartial } from '../../ai/partial';
import { selectAiAvailable } from '../../ai/scope';
import { isAiFailure } from '../../ai/types';
import { useCapabilities } from '../../platform/capabilities';
import type { VocabAi } from '../../modules/vocab/api';

/**
 * Claude für das Wörter-Modul (Großpaket A S5c): das Modul kennt das KI-Tor nicht (Isolation), es bekommt Fragen, Bereitschaft und die
 * Einordnung der Fehler von hier. Claude fehlt, keine Anmeldung oder Ablehnung → Muster und Selbstvergleich; sonst „Erneut versuchen“.
 * Eine Stelle für den Bereich Wörter und für „Mehrere Bedeutungen“ beim Speichern eines Worts (features/lookup/store.ts).
 */
export const vocabAi: VocabAi = {
  ready: () => selectAiAvailable(useCapabilities.getState()),
  ask: async (template, vars, signal) => (await askJson({ template, vars, signal, priority: 'user' })).data,
  // Großpaket W2: Wortpartner und Sätze im Hintergrund (Tagesdeckel der Vorlage, still); ebenso die Bedeutungen eines neuen Worts.
  bg: async (template, vars, signal) => (await askJson({ template, vars, signal, priority: 'background' })).data,
  fail: (err) => {
    if (!isAiFailure(err)) return { kind: 'retry', key: null };
    if (err.kind === 'cancelled') return { kind: 'cancelled', key: null };
    if (err.kind === 'unavailable' || err.kind === 'signin' || err.kind === 'refused') return { kind: 'noai', key: null };
    return { kind: 'retry', key: err.messageKey };
  },
  // Offensive O8: eigener Satz ohne Warten (ai/checks.ts).
  late: {
    define: defineCheck,
    submit: submitCheck,
    items: () => useChecks.getState().items,
    partial: (id) => readPartial(useCheckText.getState()[id] ?? ''),
    subscribe: (fn) => {
      const a = useChecks.subscribe(fn);
      const b = useCheckText.subscribe(fn);
      return () => {
        a();
        b();
      };
    },
    retry: retryCheck,
    dismiss: dismissCheck,
  },
};
