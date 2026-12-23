import { quietPause, inputQuietLeft } from '../platform/inputQuiet';
import { cancelledFailure } from './errors';
import { aiQueue } from './queue';

// Hintergrund-Anfragen ruhen, solange Emrah tippt oder selbst auf Claude wartet (Offensive O2: „Hintergrund-Aufrufe dürfen nie vor einem Tipp von
// Emrah laufen und ruhen, solange er tippt“). Dieselbe Ruhe-Regel wie für die Stimme (platform/inputQuiet.ts). Kein Abbruch, kein Zeitlimit.

/** So oft wird nachgesehen, ob eine Nutzer-Anfrage fertig ist. */
const RECHECK_MS = 400;

const calm = (): boolean => inputQuietLeft() <= 0 && aiQueue.userBusy === 0;

export async function untilCalm(signal: AbortSignal): Promise<void> {
  while (!calm()) {
    if (signal.aborted) throw cancelledFailure();
    await quietPause(RECHECK_MS);
  }
  if (signal.aborted) throw cancelledFailure();
}
