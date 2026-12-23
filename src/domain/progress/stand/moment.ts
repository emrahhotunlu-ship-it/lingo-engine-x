import { addDays, dayKey, daysBetween } from '../../date';
import { type WordEvent, type WordUnit, SAFE_LV } from './words';

// Paket O6 „kleine Momente statt Punkte“: am Ende einer Runde genau EINE wahre, persönliche Aussage. Jede Aussage folgt nur aus Antworten im
// Verlauf (`vlog`) und wird nie geschätzt. Nie zweimal dieselbe hintereinander: `lastId` (vom Aufrufer gemerkt) fällt heraus.

export type Moment =
  /** Wort ist heute sicher geworden. `tries` = Zahl der gewerteten Abfragen seit der Einführung, `null`, wenn der Verlauf nicht so weit reicht (dann nennt der Satz `since`, den Einführungstag). */
  | { id: string; kind: 'safe'; word: string; path: string; tries: number | null; since: string | null }
  /** Nach mindestens drei Wochen Pause noch ohne Hilfe gewusst. */
  | { id: string; kind: 'gap'; word: string; path: string; days: number }
  /** Zuletzt mindestens zweimal falsch, heute ohne Hilfe richtig. */
  | { id: string; kind: 'back'; word: string; path: string; wrong: number }
  /** Heute fast sicher geworden. */
  | { id: string; kind: 'almost'; word: string; path: string }
  /** Schlichte Zahl, immer wahr: abgefragt und gewusst. */
  | { id: string; kind: 'plain'; n: number; right: number };

export const GAP_DAYS = 21;

/** `events` = Verlauf (möglichst 98 Tage), `since` = Beginn der Runde in ms (sonst Beginn des Lerntags). */
export function roundMoment(i: { events: readonly WordEvent[]; units: readonly WordUnit[]; day: string; since?: number; lastId?: string | null; coversFrom?: string | null }): Moment | null {
  const units = new Map(i.units.map((u) => [u.path, u]));
  const by = new Map<string, WordEvent[]>();
  for (const e of i.events) {
    const l = by.get(e.path);
    if (l) l.push(e);
    else by.set(e.path, [e]);
  }
  const inRound = (e: WordEvent): boolean => dayKey(e.t) === i.day && (i.since === undefined || e.t >= i.since);
  const found: Array<{ rank: number; m: Moment }> = [];
  let n = 0;
  let right = 0;
  for (const [path, list] of by) {
    const now = list.filter((e) => inRound(e) && e.note > 0);
    if (!now.length) continue;
    n++;
    if (now[0]!.note >= 3 && now[0]!.hint === 0) right++;
    const u = units.get(path);
    if (!u) continue;
    const last = now[now.length - 1]!;
    const before = list.filter((e) => e.t < now[0]!.t);
    const known = [...before].reverse().find((e) => e.lv > 0);
    const word = u.head;
    const base = { word, path };
    // Erst falsch und in derselben Runde richtig ist kein Erfolg, der eine Aussage trägt.
    if (now.some((e) => e.note === 1)) continue;
    if (known && known.lv < SAFE_LV && last.lv >= SAFE_LV) {
      const full = !!i.coversFrom && !!u.intro && u.intro >= i.coversFrom;
      found.push({ rank: 0, m: { id: `safe:${path}`, kind: 'safe', ...base, tries: full ? list.filter((e) => e.note > 0 && e.t <= last.t).length : null, since: u.intro } });
      continue;
    }
    const graded = before.filter((e) => e.note > 0);
    const prev = graded[graded.length - 1];
    // Aufdecken bewertet man selbst: kein Beleg für „ohne Hilfe gewusst“.
    const free = now[0]!.hint === 0 && now[0]!.note >= 3 && now[0]!.form !== 'flip';
    if (!prev || !free) continue;
    let wrong = 0;
    for (let k = graded.length - 1; k >= 0 && graded[k]!.note === 1; k--) wrong++;
    const gap = daysBetween(dayKey(before[before.length - 1]!.t), i.day);
    if (wrong >= 2) found.push({ rank: 1, m: { id: `back:${path}`, kind: 'back', ...base, wrong } });
    else if (gap >= GAP_DAYS) found.push({ rank: 2 - gap / 1000, m: { id: `gap:${path}`, kind: 'gap', ...base, days: gap } });
    else if (known && known.lv < 4 && last.lv === 4) found.push({ rank: 3, m: { id: `almost:${path}`, kind: 'almost', ...base } });
  }
  const list = found.sort((a, b) => a.rank - b.rank || a.m.id.localeCompare(b.m.id)).map((x) => x.m);
  if (n > 0) list.push({ id: `plain:${i.day}:${n}:${right}`, kind: 'plain', n, right });
  return list.find((m) => m.id !== i.lastId) ?? null;
}

/** Der Moment des letzten Übungstags (für „Zuletzt“ in Mein Stand): höchstens `maxAge` Tage alt, nur wenn er ein Wort nennt. */
export function latestMoment(i: { events: readonly WordEvent[]; units: readonly WordUnit[]; today: string; coversFrom?: string | null; maxAge?: number }): { day: string; m: Exclude<Moment, { kind: 'plain' }> } | null {
  for (let k = 0; k <= (i.maxAge ?? 6); k++) {
    const day = addDays(i.today, -k);
    const m = roundMoment({ events: i.events, units: i.units, day, coversFrom: i.coversFrom ?? null });
    if (m && m.kind !== 'plain') return { day, m };
  }
  return null;
}
