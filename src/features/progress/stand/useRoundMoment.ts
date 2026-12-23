import { useEffect, useState } from 'react';
import { useClock } from '../../../app/clock';
import { roundMoment, type Moment } from '../../../domain/progress/stand/moment';
import { addDays } from '../../../domain/date';
import { KEY_PREFIX, local } from '../../../platform/storage';
import { useWordStand } from './useWordStand';

// Paket O6: die eine Aussage am Rundenende. `since` = Beginn der Runde (ms), `done` = Runde ist fertig. Sie wird einmal bestimmt und bleibt dann stehen.
// Die zuletzt gezeigte Aussage liegt nur im Browser (Bequemlichkeit): zweimal hintereinander dieselbe gibt es nicht.

const KEY = `${KEY_PREFIX}moment:last`;

export function useRoundMoment(since: number, done: boolean): Moment | null {
  const today = useClock((s) => s.today);
  const { events, units, status } = useWordStand();
  const [shown, setShown] = useState<{ since: number; m: Moment } | null>(null);
  const has = shown?.since === since;
  const fresh = events.length > 0 && events[events.length - 1]!.t >= since;
  useEffect(() => {
    if (!done || has || status !== 'ready' || !fresh) return;
    const m = roundMoment({ events, units, day: today, since, lastId: local.get(KEY), coversFrom: addDays(today, -67) });
    if (!m) return;
    local.set(KEY, m.id);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShown({ since, m });
  }, [done, has, status, fresh, events, units, today, since]);
  return has ? shown.m : null;
}
