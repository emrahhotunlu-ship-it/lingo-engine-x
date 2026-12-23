import { MomentLine } from './MomentLine';
import { useRoundMoment } from './useRoundMoment';

/** Der eine Satz am Ende einer Wörter-Runde (Offensive O8). Erst im Abschluss einbauen: der Haken liest den Verlauf. */
export function RoundMoment({ since }: { since: number }) {
  const m = useRoundMoment(since, true);
  return m ? <MomentLine moment={m} className="text-center" /> : null;
}
