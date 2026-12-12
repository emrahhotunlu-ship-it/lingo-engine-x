import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays } from '../../src/domain/date';
import type { StoredPlan } from '../../src/domain/plan/types';
import { berlin, loadSeed, SEED_ANCHOR, type Doc } from './helpers';

// Polierrunde 2 Q4 Punkt 3 (docs/umbau/politur-2/plan.md, B5): Heute zeigte beim Öffnen „0 von 73 erledigt“ (Kartenzahl des alten Tagesplans) und
// sprang nach einigen Sekunden auf „0 von 18“ (eingefrorener Wörter-Plan); Heute sagte „ca. 18 Min.“, die Runde „ca. 16 Min.“.
// Regel: Heute nennt die Wortzahl erst, wenn der Wörter-Plan gelesen ist, und Minuten aus derselben Quelle wie der Start der Runde.

vi.mock('../../src/data', () => ({ getWriter: () => null }));

const { useClock } = await import('../../src/app/clock');
const { useLive, LIVE_DOCS, LIVE_COLLECTIONS } = await import('../../src/data/live');
const store = await import('../../src/features/today/store');
const { useUnitMarks } = await import('../../src/features/today/marks');
const { computeToday } = await import('../../src/features/today/state');
const { useWordsDay, wordsDayMinutes } = await import('../../src/features/today/wordsDay');
const { wordsMinShown } = await import('../../src/modules/vocab/api');

const DAY = addDays(SEED_ANCHOR, 2);
const SEED = loadSeed();
const VCFG_ON = { min: 15, ret: 0.9, mod: 1 };

function setLive(profile: Doc | undefined): void {
  const now = berlin(DAY, 10);
  vi.setSystemTime(now);
  useClock.setState({ now, today: DAY });
  const docs: Record<string, Doc | null> = {};
  for (const p of LIVE_DOCS) if (p !== 'app/profile') docs[p] = SEED[p] ?? null;
  if (profile !== undefined) docs['app/profile'] = profile;
  const collections: Record<string, Map<string, Doc>> = {};
  for (const c of LIVE_COLLECTIONS) {
    const m = new Map<string, Doc>();
    for (const [p, d] of Object.entries(SEED)) if (p.startsWith(`${c}/`) && p.split('/').length === 2) m.set(p.slice(c.length + 1), d);
    collections[c] = m;
  }
  useLive.setState({ status: profile === undefined ? 'waiting' : 'ready', docs, collections, invalid: {}, day: { key: DAY, doc: { date: DAY, entries: [] }, invalid: false } });
  useUnitMarks.setState({ done: {} });
}

/** Alter Tagesplan mit 73 Karten (wie bei Emrah), Schritt 1 = Wörter mit 18 Minuten. */
const PLAN = {
  d: DAY,
  v: 1,
  ids: [],
  why: [],
  duty: ['review'],
  goal: { review: 73, new: 0 },
  lesson: null,
  at: 1,
} as unknown as StoredPlan;

const review = () => computeToday(DAY).duties.items.find((x) => x.id === 'review')?.progress;

describe('Heute nennt nur die Wortzahl der Runde (Q4 Punkt 3)', () => {
  beforeEach(() => {
    useWordsDay.setState({ d: null, plan: null, min: null });
    store.useTodayPlan.setState({ day: DAY, plan: PLAN, status: 'local', exhausted: null });
  });

  it('Profil noch nicht gelesen: keine Zahl (nicht „0 von 73“)', () => {
    setLive(undefined);
    expect(review()).toBeNull();
  });

  it('Wörter-App an, Plan noch nicht gelesen: keine Zahl; danach die Zahl der Runde', () => {
    setLive({ ...(SEED['app/profile'] ?? {}), vcfg: VCFG_ON });
    expect(review()).toBeNull();
    // 18 Wörter der Wörter-App (mit Lexem, noch nicht geübt) im eingefrorenen Plan.
    const vocab = new Map(useLive.getState().collections.vocab);
    const ids = [...vocab.keys()].slice(0, 18);
    for (const id of ids) vocab.set(id, { ...vocab.get(id), lex: { day: null, dayU: null, intro: null } });
    useLive.setState((s) => ({ collections: { ...s.collections, vocab } }));
    useWordsDay.setState({ d: DAY, plan: ids.map((id) => [`vocab/${id}`, 'u', 'due'] as const), min: 16.2 });
    expect(review()).toEqual({ done: 0, total: 18 });
  });

  it('Wörter-App aus (Rückweg): die Zahl des alten Plans gilt weiter', () => {
    setLive({ ...(SEED['app/profile'] ?? {}), vcfg: { ...VCFG_ON, mod: 0 } });
    expect(review()?.total).toBe(73);
  });
});

describe('Minuten der Wörter-Runde: eine Regel für Heute, Start und Plan', () => {
  it('füllt der Plan die Zeit fast, steht die gewählte Zeit da; sonst die eigene Dauer', () => {
    expect(wordsMinShown(17, 18)).toBe(18);
    expect(wordsMinShown(16.4, 18)).toBe(16);
    expect(wordsMinShown(0.2, 18)).toBe(1);
  });
  it('Heute liest die Minuten aus dem eingefrorenen Plan', () => {
    expect(wordsDayMinutes(DAY, { d: DAY, plan: [['vocab/a', 'u', 'due']], min: 16.2 }, 18)).toBe(16);
    expect(wordsDayMinutes(DAY, { d: DAY, plan: null, min: null }, 18)).toBeNull();
    expect(wordsDayMinutes(DAY, { d: addDays(DAY, -1), plan: [['vocab/a', 'u', 'due']], min: 16 }, 18)).toBeNull();
  });
});
