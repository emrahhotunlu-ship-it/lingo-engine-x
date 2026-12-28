import { describe, expect, it } from 'vitest';
import { dayMinutes, grammarTasksFor, mixedErrorsFor } from '../../src/domain/plan/dayMinutes';

describe('dayMinutes (Tagesweg, eine Quelle)', () => {
  it('Wörter = 80 % des Tagesziels, Grammatik der Rest (Emrah 28.12.2026); „Anwenden“ hat kein Budget mehr', () => {
    expect(dayMinutes(25)).toEqual({ words: 20, grammar: 5, total: 25 });
    expect(dayMinutes(30)).toEqual({ words: 24, grammar: 6, total: 30 });
    expect(dayMinutes(40)).toEqual({ words: 32, grammar: 8, total: 40 });
    expect(dayMinutes(20)).toEqual({ words: 16, grammar: 4, total: 20 });
    expect(dayMinutes(15)).toEqual({ words: 12, grammar: 3, total: 15 });
  });
  it('kleines Tagesziel: immer zwei echte Schritte, Wörter nie unter 10', () => {
    expect(dayMinutes(10)).toEqual({ words: 10, grammar: 3, total: 13 });
  });
  it('ungültiges Ziel fällt auf 25 zurück', () => {
    expect(dayMinutes(Number.NaN).total).toBe(25);
  });
  it('Aufgabenzahl und eingemischte Fehlersätze', () => {
    expect(grammarTasksFor(10)).toBe(8);
    expect(grammarTasksFor(3)).toBe(3);
    expect(grammarTasksFor(30)).toBe(12);
    expect(mixedErrorsFor(undefined)).toBe(0);
    expect(mixedErrorsFor(7)).toBe(3);
  });
});

import { unitPlanFor } from '../../src/domain/unit/planFor';

describe('Tagesweg (tw: 1)', () => {
  const day = '2026-11-03'; // Dienstag
  it('zwei Schritte Wörter → Grammatik mit den Minuten aus dem Tagesziel; Anwenden ist nie Pflicht', () => {
    const p = unitPlanFor(day, null, { goalMin: 30, tw: 1, reviewCount: 20, fixDue: 5 });
    expect(p.tw).toBe(1);
    expect(p.blocks.map((b) => [b.block, b.kind, b.channel, b.min])).toEqual([
      [1, 'review', 'review', 24],
      [2, 'grammar', 'ch:u-focus', 6],
    ]);
    expect(p.duty).toEqual(['review', 'ch:u-focus']);
    expect(p.minutes).toBe(30);
    expect(p.blocks[1]!.opts.n).toBe(5);
  });
  it('jeden Tag gleich: Samstag, Sonntag (kein Wochen-Check in der Pflicht), Neustart-Woche und kleines Tagesziel', () => {
    for (const d of ['2026-11-02', '2026-11-07', '2026-11-08']) expect(unitPlanFor(d, null, { goalMin: 40, tw: 1, reviewCount: 20 }).blocks.map((b) => [b.kind, b.min])).toEqual([['review', 32], ['grammar', 8]]);
    expect(unitPlanFor('2026-11-08', null, { goalMin: 25, tw: 1, reviewCount: 20, comeback: 'restart' }).blocks.map((b) => [b.kind, b.min])).toEqual([['review', 12], ['grammar', 3]]);
    expect(unitPlanFor(day, null, { goalMin: 10, tw: 1, reviewCount: 20 }).blocks.map((b) => [b.kind, b.min])).toEqual([['review', 10], ['grammar', 3]]);
  });
  it('ohne tw bleibt der bisherige Plan (Rückweg)', () => {
    const old = unitPlanFor(day, null, { goalMin: 25, rv: 2, reviewCount: 20 });
    expect(old.tw).toBeUndefined();
    expect(old.blocks.some((b) => b.kind === 'task.apply')).toBe(false);
  });
});
