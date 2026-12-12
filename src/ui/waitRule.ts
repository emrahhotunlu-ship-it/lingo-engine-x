import { useEffect, useState } from 'react';

// Warte-Regel der ganzen App (Polierrunde 2 Q4 Punkt 1, docs/umbau/politur-2/plan.md): Lernen wird nie blockiert; ab 1 s steht in einem Satz, was
// passiert; ab 5 s gibt es einen Weg ohne Warten (Gerätestimme, „Weiter ohne Prüfung“ …). Kein eigener Abbruch-Timer (A6 Nr. 2): Die Stufen ändern
// nur, was angezeigt wird; abgebrochen wird nur auf Knopfdruck.

/** Ab hier sagt die Anzeige, was passiert. */
export const WAIT_SAY_MS = 1_000;
/** Ab hier bietet die Anzeige einen Weg ohne Warten an. */
export const WAIT_OFFER_MS = 5_000;

/** 0 = gerade erst begonnen, 1 = ab 1 s (sagen, was passiert), 2 = ab 5 s (Weg ohne Warten anbieten). */
export type WaitStage = 0 | 1 | 2;

/** Stufe einer Wartezeit (rein): Millisekunden seit Beginn → Stufe. */
export const waitStage = (ms: number): WaitStage => (ms >= WAIT_OFFER_MS ? 2 : ms >= WAIT_SAY_MS ? 1 : 0);

/** Stufe der laufenden Wartezeit; beginnt bei jedem Wechsel von `active` auf `true` neu. Nur Anzeige-Zeitgeber, nie ein Abbruch. */
export function useWaitStage(active: boolean): WaitStage {
  // Stufe je Wartezeit: `run` zählt die Wartezeiten, die Stufe gilt nur für die laufende (ein neues Warten beginnt wieder bei 0).
  const [run, setRun] = useState(0);
  const [stage, setStage] = useState<{ run: number; v: WaitStage }>({ run: 0, v: 0 });
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (active) setRun((r) => r + 1);
  }
  useEffect(() => {
    if (!active) return;
    const a = setTimeout(() => setStage({ run, v: 1 }), WAIT_SAY_MS);
    const b = setTimeout(() => setStage({ run, v: 2 }), WAIT_OFFER_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [active, run]);
  return active && stage.run === run ? stage.v : 0;
}
