import { useCallback, useRef, useState } from 'react';
import { askJson } from '../../ai/gate';
import { useAiScope } from '../../ai/scope';
import { takeTutorCall, tutorLeft } from '../../ai/tutorBudget';
import { isAiFailure, type AiPhase } from '../../ai/types';
import { useCapabilities } from '../../platform/capabilities';
import { logWarn } from '../../platform/diagnostics';
import { mistakeWhy, type MistakeWhyOut, type MistakeWhyVars } from '../../prompts/mistakeWhy';
import { fitErrOf, type FitErr } from './fit';

// Claude prüft eine falsche Satz-Antwort von selbst (Emrah 01.12.2026, Option A): `mistake-why@2` in der Satzform – Urteil `ok` und eine kurze
// Erklärung genau zu seiner Abweichung. Genau EIN Aufruf je Antwort (Topf `explain` der Tutor-Tagesbremse, wie die automatische Erklärung bei
// falscher Antwort), über das eine KI-Tor (Zwischenspeicher 24 h, ein Neuversuch nur bei Schemafehler, A6.3). Kein Timer (A6.2), kein
// Neuversuch aus dem Code: `busy` (rate_limited) und alle anderen Fehler enden mit der Fehlerart; „Claude fragen, warum“ in der Fehler-Karte
// ist dann der Neuversuch des Nutzers (`refresh`). Von selbst nur mit beantwortetem Nutzeraufruf in dieser Ansicht (`sampleConfirmed`):
// sonst fragte ungefragt der Zustimmungsdialog. Ohne `sample` (`not_granted`) bleibt es bei der Rückmeldung ohne KI.

export type MistakeCheckResult = { out: MistakeWhyOut | null; err: FitErr | null };

/** Darf Claude jetzt von selbst prüfen? Verfügbar, Zustimmung schon gegeben, Topf `explain` nicht leer. */
export function mistakeAutoOk(now: number = Date.now()): boolean {
  const cap = useCapabilities.getState();
  return cap.sample === 'ready' && !cap.sampleRevoked && cap.sampleConfirmed && tutorLeft(now, 'explain') > 0;
}

/** Ist Claude überhaupt nutzbar (für den Knopf)? */
export const mistakeAskable = (): boolean => {
  const cap = useCapabilities.getState();
  return cap.sample === 'ready' && !cap.sampleRevoked;
};

export function useMistakeCheck() {
  const scope = useAiScope();
  const [phase, setPhase] = useState<AiPhase | 'idle'>('idle');
  const [res, setRes] = useState<MistakeCheckResult | null>(null);
  const token = useRef(0);
  const ac = useRef<AbortController | null>(null);
  const failedOnce = useRef(false);

  /** Ein Aufruf. Das Ergebnis kommt auch über `res`; `{out:null, err:null}` = abgebrochen (oder überholt). */
  const run = useCallback(
    async (vars: MistakeWhyVars): Promise<MistakeCheckResult> => {
      const cap = useCapabilities.getState();
      if (cap.sample !== 'ready' || cap.sampleRevoked) {
        const r = { out: null, err: 'off' as const };
        setRes(r);
        return r;
      }
      if (!takeTutorCall(Date.now(), 'explain')) {
        const r = { out: null, err: 'limit' as const };
        setRes(r);
        return r;
      }
      const mine = ++token.current;
      ac.current?.abort();
      const c = scope.controller();
      ac.current = c;
      // Ein Aufruf nach einem Fehler ist der Neuversuch des Nutzers: einmal am Zwischenspeicher vorbei (wie `useAsk`).
      const refresh = failedOnce.current;
      failedOnce.current = false;
      setRes(null);
      setPhase('queued');
      try {
        const r = await askJson({
          template: mistakeWhy,
          vars,
          signal: c.signal,
          priority: 'user',
          refresh,
          onPhase: (p) => {
            if (token.current === mine) setPhase(p);
          },
        });
        if (mine !== token.current) return { out: null, err: null };
        setPhase('done');
        const out = { out: r.data, err: null };
        setRes(out);
        return out;
      } catch (err) {
        if (mine !== token.current) return { out: null, err: null };
        setPhase('idle');
        if (!isAiFailure(err)) logWarn('grammar:mistake-check', err, 'run');
        const kind = isAiFailure(err) ? fitErrOf(err.kind) : 'retry';
        if (kind === null) {
          setRes(null);
          return { out: null, err: null };
        }
        failedOnce.current = true;
        const out = { out: null, err: kind };
        setRes(out);
        return out;
      }
    },
    [scope],
  );

  /** Abbrechen (Weiter, Einspruch, Verlassen): ein späteres Ergebnis wird verworfen. */
  const cancel = useCallback(() => {
    token.current++;
    ac.current?.abort();
    setPhase('idle');
  }, []);

  const busy = phase === 'queued' || phase === 'thinking' || phase === 'slow' || phase === 'streaming';
  return { run, cancel, busy, phase, res };
}
