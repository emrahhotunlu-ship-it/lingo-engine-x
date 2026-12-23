import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { useClock } from '../../../app/clock';
import { useLive } from '../../../data/live';
import { readDoc } from '../../../data/reads';
import { addDays } from '../../../domain/date';
import { latestMoment } from '../../../domain/progress/stand/moment';
import { countTiers, eventsOf, safeDelta, safeSeries, wordHistory, wordUnits, type SafeDelta, type WordCounts, type WordEvent, type WordHistory, type WordUnit } from '../../../domain/progress/stand/words';
import { VLOG_INDEX_PATH, vlogIdsOf, vlogPath } from '../../../modules/vocab/registry';
import { getDb } from '../../../platform/capabilities';
import { logWarn } from '../../../platform/diagnostics';

// Paket O6: Wortstand mit Verlauf. Der Stand kommt live aus `vocab`/`chunk`; der Verlauf (`vlog`, träge Sammlung) wird je Halbmonat einmal gelesen und
// erst neu gelesen, wenn eine neue Antwort da ist (Schlüssel: Lerntag und jüngste Buchung). Nur lesen, kein Abo.

type Doc = Record<string, unknown>;
const EMPTY = new Map<string, Doc>();

/** Gezeigt werden 8 Wochen; gelesen etwas mehr, damit die Stufe vor dem ersten gezeigten Tag bekannt ist. */
export const CURVE_DAYS = 56;
const READ_DAYS = 98;

type Hist = { key: string; status: 'idle' | 'loading' | 'ready' | 'error'; events: WordEvent[]; /** Schlüssel, zu dem `events` gehört. */ readFor: string };
const useHist = create<Hist>(() => ({ key: '', status: 'idle', events: [], readFor: '' }));

async function load(key: string, today: string): Promise<void> {
  const cur = useHist.getState();
  if (cur.key === key && cur.status !== 'error') return;
  const db = getDb();
  if (!db) return;
  // Beim Nachladen nach einer Runde bleibt der alte Verlauf sichtbar.
  useHist.setState({ key, status: cur.events.length ? cur.status : 'loading' });
  try {
    const ix = await readDoc(db, VLOG_INDEX_PATH);
    const from = `${addDays(today, -READ_DAYS).slice(0, 7)}-a`;
    // Teil 1 jedes Halbmonats immer mitlesen, auch wenn sein Verzeichnis-Eintrag verloren ging (zwei Geräte beim ersten Anlegen).
    const halves = Array.from({ length: Math.ceil(READ_DAYS / 14) + 1 }, (_, k) => addDays(today, -k * 14)).map((d) => `${d.slice(0, 7)}-${d.slice(8) <= '15' ? 'a' : 'b'}`);
    const ids = [...new Set([...halves, ...vlogIdsOf(ix.status === 'valid' ? ix.doc : null)])].filter((id) => id >= from).sort();
    const docs: Doc[] = [];
    for (let i = 0; i < ids.length; i += 4) {
      const part = await Promise.all(ids.slice(i, i + 4).map((id) => readDoc(db, vlogPath(id))));
      for (const r of part) if (r.status === 'valid') docs.push(r.doc);
    }
    if (useHist.getState().key === key) useHist.setState({ status: 'ready', events: eventsOf(docs), readFor: key });
  } catch (err) {
    logWarn('progress:word-history', err);
    if (useHist.getState().key === key) useHist.setState({ status: 'error' });
  }
}

/** Nur für Tests. */
export const resetWordStandForTests = (): void => useHist.setState({ key: '', status: 'idle', events: [], readFor: '' });

export function useWordUnits(): WordUnit[] {
  const vocab = useLive((s) => s.collections.vocab) ?? EMPTY;
  const chunk = useLive((s) => s.collections.chunk) ?? EMPTY;
  return useMemo(() => wordUnits(vocab, chunk), [vocab, chunk]);
}

export type WordStand = {
  units: WordUnit[];
  counts: WordCounts;
  status: 'loading' | 'ready' | 'error';
  events: WordEvent[];
  /** Der Verlauf enthält auch die jüngste Antwort. */
  fresh: boolean;
  history: WordHistory;
  /** Veränderung in 7 Tagen, `null` ohne ausreichenden Verlauf. */
  week: SafeDelta | null;
  series: Array<{ d: string; n: number }>;
  moment: ReturnType<typeof latestMoment>;
};

export function useWordStand(): WordStand {
  const today = useClock((s) => s.today);
  const ready = useLive((s) => s.status === 'ready');
  const units = useWordUnits();
  const last = useMemo(() => units.reduce((m, u) => Math.max(m, u.last ?? 0), 0), [units]);
  useEffect(() => {
    if (ready) void load(`${today}|${last}`, today);
  }, [ready, today, last]);
  const status = useHist((s) => s.status);
  const readFor = useHist((s) => s.readFor);
  const events = useHist((s) => s.events);
  // Ist seit dem Lesen eine Antwort dazugekommen, ist der Verlauf unvollständig, bis er nachgeladen ist (`fresh`).
  const fresh = status === 'ready' && readFor === `${today}|${last}`;
  return useMemo(() => {
    const history = wordHistory(events);
    return {
      units,
      counts: countTiers(units),
      status: status === 'idle' ? 'loading' : status,
      fresh,
      events,
      history,
      week: safeDelta(units, history, addDays(today, -7)),
      series: safeSeries(units, history, today, CURVE_DAYS),
      moment: latestMoment({ events, units, today, coversFrom: addDays(today, -READ_DAYS + 31) }),
    };
  }, [units, events, status, fresh, today]);
}
