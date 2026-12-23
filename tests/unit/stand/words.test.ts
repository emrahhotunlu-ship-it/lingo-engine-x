import { describe, expect, it } from 'vitest';
import { cardStatus, isFestCard } from '../../../src/domain/metrics/cardStatus';
import { festGrowthUnits, festUnits } from '../../../src/domain/metrics/vocab';
import { buildTrainCards } from '../../../src/domain/srs/cards';
import { addDays } from '../../../src/domain/date';
import { countTiers, eventsOf, nextSafe, safeDelta, safeSeries, unchecked, wordHistory, wordUnits } from '../../../src/domain/progress/stand/words';

// Paket O6: „sicher“ ist eine Regel (Stufe 5 bis 7), der Verlauf stammt nur aus belegten Antworten.

type Doc = Record<string, unknown>;
const TODAY = '2026-12-23';
const at = (day: string, h = 12): number => Date.parse(`${day}T${String(h).padStart(2, '0')}:00:00+01:00`);
const track = (last: number, due = last + 86_400_000) => ({ due, s: 9, d: 5, st: 2, reps: 3, lapses: 0, last, sd: 1, ls: 0 });
const word = (w: string, lv: number, o: { intro?: string | null; last?: string; due?: string; k?: string; of?: string; hidden?: boolean } = {}): Doc => ({
  word: w,
  de: `${w}-de`,
  ...(o.hidden ? { hidden: true } : {}),
  lex: { v: 1, k: o.k ?? 'w', of: o.of ?? null, lv, intro: o.intro === undefined ? '2026-10-01' : o.intro, u: track(at(o.last ?? '2026-12-20')), b: track(at(o.last ?? '2026-12-20'), at(o.due ?? '2026-12-24')) },
});
const tup = (day: string, path: string, note: number, lv: number, h = 12): unknown[] => [at(day, h), path, 1, 'gap', note, note === 1 ? 'wrong' : 'ok', 1000, 500, 0, '', lv, 0];
const vlog = (...xs: (unknown[] | null)[]): Doc => ({ v: 1, e: Object.fromEntries(xs.map((x, i) => [`k${i}`, x])) });
const vocab = new Map<string, Doc>([
  ['up', word('up', 5)],
  ['down', word('down', 4, { due: '2026-12-30' })],
  ['still', word('still', 6, { last: '2026-11-10' })],
  ['soon', word('soon', 4, { due: '2026-12-24' })],
  ['young', word('young', 2, { intro: '2026-12-20' })],
  ['fresh', word('fresh', 1, { intro: null })],
  ['dupe', word('dupe', 5, { of: 'vocab/up' })],
  ['gone', word('gone', 5, { hidden: true })],
]);
const chunk = new Map<string, Doc>([['c-x', { en: 'on track', de: 'im Plan', lex: { ...(word('x', 5).lex as Doc), k: 'ch' } }]]);
const units = wordUnits(vocab, chunk);
const events = eventsOf([
  vlog(tup('2026-11-20', 'vocab/up', 2, 4), tup('2026-12-19', 'vocab/up', 3, 5), tup('2026-11-20', 'vocab/down', 3, 5), tup('2026-12-21', 'vocab/down', 1, 4), tup('2026-11-10', 'vocab/still', 3, 6), null, tup('2026-12-01', 'chunk/c-x', 3, 5)),
]);
const h = wordHistory(events);

describe('Stufen → sicher, fast sicher, lernst du, neu', () => {
  it('zählt sichtbare Wörter einmal, Doppel und ausgeblendete nie', () => {
    expect(countTiers(units)).toEqual({ safe: 3, almost: 2, learning: 1, new: 1 });
    expect(units.filter((u) => u.phrase).map((u) => u.head)).toEqual(['on track']);
  });
  it('fast sichere Wörter in der Reihenfolge ihres Termins', () => {
    expect(nextSafe(units).map((u) => u.head)).toEqual(['soon', 'down']);
  });
  it('lange nicht geprüft wird genannt, senkt die Zahl aber nicht', () => {
    const still = units.find((u) => u.head === 'still')!;
    expect(unchecked(still, TODAY)).toBe(true);
    expect(still.tier).toBe('safe');
  });
});

describe('Verlauf aus belegten Antworten', () => {
  it('Zuwachs und Verlust nennen die Wörter; die Differenz passt zur Kurve', () => {
    const d = safeDelta(units, h, addDays(TODAY, -7))!;
    expect(d.gained.map((u) => u.head)).toEqual(['up']);
    expect(d.lost.map((u) => u.head)).toEqual(['down']);
    const s = safeSeries(units, h, TODAY, 56);
    expect(s.at(-1)).toEqual({ d: TODAY, n: 3 });
    for (const back of [1, 3, 7, 14, 30]) {
      const from = addDays(TODAY, -back);
      expect(s.at(-1)!.n - s.find((x) => x.d === from)!.n, from).toBe(safeDelta(units, h, from)!.delta);
    }
  });
  it('ohne bekannte Antwort davor entsteht weder Zuwachs noch Verlust', () => {
    const one = wordHistory(eventsOf([vlog(tup('2026-12-01', 'vocab/young', 2, 2), tup('2026-12-20', 'vocab/up', 3, 5))]));
    expect(safeDelta(units, one, '2026-12-10')).toMatchObject({ gained: [], lost: [], delta: 0 });
  });
  it('ist die erste bekannte Antwort falsch, war das Wort davor sicher: der Verlust wird genannt', () => {
    const one = wordHistory(eventsOf([vlog(tup('2026-12-01', 'vocab/young', 2, 2), tup('2026-12-20', 'vocab/down', 1, 4))]));
    expect(safeDelta(units, one, '2026-12-10')!.lost.map((u) => u.head)).toEqual(['down']);
  });
  it('vor dem ersten bekannten Tag gibt es keine Aussage', () => {
    expect(safeDelta(units, h, '2026-11-01')).toBeNull();
    expect(safeSeries(units, wordHistory([]), TODAY, 56)).toEqual([]);
  });
  it('Zeit allein nimmt nie ein Wort weg', () => {
    const later = addDays(TODAY, 200);
    expect(countTiers(wordUnits(vocab, chunk)).safe).toBe(3);
    expect(safeSeries(units, h, later, 30).every((x) => x.n === 3)).toBe(true);
  });
});

describe('dieselbe Regel in den gemeinsamen Zählern (Heute, Abschluss, Weg zu C1)', () => {
  const now = at(TODAY, 18);
  it('Karten mit Lernstand der Wörter-App: sicher ab Stufe 5, nie „fest“, nie durch Zeit verloren', () => {
    const cards = buildTrainCards(vocab, now);
    const c = (w: string) => cards.find((x) => x.word === w)!;
    expect(cardStatus(c('up'), now).tier).toBe('safe');
    expect(cardStatus(c('down'), now).tier).toBe('learning');
    expect(isFestCard(c('still'), now + 400 * 86_400_000)).toBe(true);
    expect(festUnits(cards.filter((x) => ['up', 'down', 'still'].includes(x.word)), now)).toBe(2);
  });
  it('aus der Umstellung der Zählung entsteht kein erfundener Zuwachs', () => {
    const old = Array.from({ length: 28 }, (_, k) => ({ d: addDays('2026-12-01', k), va: 1, vu: 1 }));
    expect(festGrowthUnits({ vocabFest: 31, unitsFest: 47, history: old, today: '2026-12-29' })).toBeNull();
    const neu = [{ d: '2026-12-29', sa: 31, su: 47 }];
    expect(festGrowthUnits({ vocabFest: 35, unitsFest: 52, history: [...old, ...neu], today: '2027-01-10' })).toBeNull();
    expect(festGrowthUnits({ vocabFest: 35, unitsFest: 52, history: [...old, ...neu], today: '2027-01-20' })?.delta).toBe(4);
  });
});
