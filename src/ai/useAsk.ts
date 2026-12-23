import { useCallback, useEffect, useRef, useState } from 'react';
import { briefFor } from './brief';
import { askJson } from './gate';
import { useAiScope } from './scope';
import { isAiFailure, type AiMessageKey, type AiPhase, type PromptTemplate } from './types';
import { logWarn } from '../platform/diagnostics';

// Eine KI-Anfrage aus der Oberfläche: Phase, Ergebnis, Fehlertext, Stopp.
// Ein Aufruf je `run()` (nur auf eine Handlung hin), nie automatisch wiederholt. Folgt ein
// `run()` auf einen Fehler, ist es der Neuversuch des Nutzers: Er übergeht den Zwischenspeicher
// von `sample` einmal (`refresh`), sonst käme dieselbe ungültige Antwort zurück.

/** `partial`: Antworttext bis hierher (roh, JSON) – `readPartial` (partial.ts) liest daraus fertige Felder, z. B. das Urteil vor der Erklärung. */
export type AskState<O> = { phase: AiPhase | 'idle'; data: O | null; error: AiMessageKey | null; partial: string };

export function useAsk<V, O>(template: PromptTemplate<V, O>) {
  const scope = useAiScope();
  const [state, setState] = useState<AskState<O>>({ phase: 'idle', data: null, error: null, partial: '' });
  const ctl = useRef<AbortController | null>(null);
  const failed = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = useCallback(
    async (vars: V, opts: { refresh?: boolean } = {}): Promise<O | null> => {
      ctl.current?.abort();
      const c = scope.controller();
      ctl.current = c;
      const refresh = opts.refresh ?? failed.current;
      failed.current = false;
      const brief = briefFor(template, vars, refresh);
      if (brief.known) {
        setState({ phase: 'done', data: brief.known, error: null, partial: '' });
        return brief.known;
      }
      setState({ phase: 'queued', data: null, error: null, partial: '' });
      try {
        const r = await askJson({
          template: brief.template,
          vars,
          signal: c.signal,
          refresh,
          onPhase: (p) => {
            if (alive.current && ctl.current === c) setState((s) => ({ ...s, phase: p }));
          },
          onPartial: (partial) => {
            if (alive.current && ctl.current === c) setState((s) => ({ ...s, partial }));
          },
        });
        brief.keep(r.data);
        if (alive.current && ctl.current === c) setState({ phase: 'done', data: r.data, error: null, partial: '' });
        return r.data;
      } catch (err) {
        if (!alive.current || ctl.current !== c) return null;
        if (isAiFailure(err) && err.kind === 'cancelled') {
          setState({ phase: 'idle', data: null, error: null, partial: '' });
          return null;
        }
        const key = isAiFailure(err) ? err.messageKey : 'aiFailed';
        if (!isAiFailure(err)) logWarn('ai:ask', err, template.id);
        failed.current = true;
        setState({ phase: 'error', data: null, error: key ?? 'aiFailed', partial: '' });
        return null;
      }
    },
    [scope, template],
  );

  const stop = useCallback(() => {
    ctl.current?.abort();
  }, []);

  return { ...state, run, stop };
}
