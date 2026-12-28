import { describe, expect, it } from 'vitest';
import { wordsDayCount } from '../../../src/modules/vocab/api';
import { planCount } from '../../../src/modules/vocab/domain/dayCount';
import { dayKey } from '../../../src/domain/date';
import { T0, world } from './p2World';

// Emrah 28.12.2026: „Da steht 12 Wörter, ich habe die 12 Wörter längst durch und es kommen ständig neue Aufgaben. Die Anzeige kann ja so nicht
// stimmen.“ Neue Wörter zählten schon nach der Lernkarte als erledigt; ihre Übungen kamen erst danach.

/** Runde durchspielen (neue Wörter unbekannt, alles andere richtig); je Karte der Zähler davor. */
async function counts(fresh: number, due: number, wrongAt: readonly number[] = []) {
  const w = world({ due, fresh });
  await w.start('pflicht');
  if (w.run.get().k === 'start') w.run.begin();
  const seen: { n: number; total: number; fill: number; kind: string }[] = [];
  for (let i = 0; i < 200; i++) {
    const v = w.run.get();
    if (v.k === 'done') break;
    const p = w.run.progress();
    if (v.k === 'card' || v.k === 'pick') seen.push({ ...p!, kind: v.k === 'pick' ? 'pick' : v.kind });
    if (v.k === 'pick') {
      w.run.pickChoose(v.right);
      w.run.pickNext();
    } else if (v.k === 'card' && v.kind === 'probe') w.run.check('', { ms: 2000, fk: 0 }, true);
    else if (v.k === 'card' && v.kind === 'intro') w.run.introSeen({ ms: 4000, fk: 0 });
    else if (v.k === 'card') w.run.check(wrongAt.includes(i) ? 'zzzz' : v.card.mode === 'meaning' ? v.card.de.split(',')[0]! : v.card.answer, { ms: 4000, fk: 1000 });
    else if (v.k === 'band') w.run.next();
    else throw new Error(v.k);
  }
  await w.run.settled();
  return { seen, w };
}

describe('Zähler „x von y erledigt“: ein Wort zählt erst, wenn heute nichts mehr zu ihm kommt', () => {
  it('nach der letzten Lernkarte ist noch lange nicht alles erledigt; die letzte Karte steht bei „alle bis auf eins“', async () => {
    const { seen } = await counts(4, 8);
    const total = seen[0]!.total;
    expect(new Set(seen.map((x) => x.total))).toEqual(new Set([total]));
    const lastIntro = seen.map((x) => x.kind).lastIndexOf('intro');
    // Vorher standen hier alle neuen Wörter schon als erledigt da.
    expect(total - (seen[lastIntro + 1]!.n - 1)).toBeGreaterThanOrEqual(3);
    // Kommt noch eine Karte, ist nie schon alles erledigt.
    for (const x of seen) expect(x.n - 1).toBeLessThan(total);
    expect(seen.at(-1)!.n - 1).toBeGreaterThanOrEqual(total - 2);
  });
  it('Zähler und Balken gehen nie zurück, auch nach Fehlern; der Balken bewegt sich auch bei angefangenen Wörtern', async () => {
    const { seen } = await counts(3, 8, [6, 12, 20, 26]);
    for (let i = 1; i < seen.length; i++) {
      expect(seen[i]!.n).toBeGreaterThanOrEqual(seen[i - 1]!.n);
      expect(seen[i]!.fill).toBeGreaterThanOrEqual(seen[i - 1]!.fill);
      expect(seen[i]!.fill).toBeGreaterThanOrEqual((seen[i]!.n - 1) / seen[i]!.total - 1e-9);
    }
    // Irgendwo steigt der Balken, während die Zahl stehen bleibt (Lernkarte gelesen, Übung folgt).
    expect(seen.some((x, i) => i > 0 && x.fill > seen[i - 1]!.fill && x.n === seen[i - 1]!.n)).toBe(true);
  });
  it('Heute zählt nach derselben Regel: offener Lernschritt von heute = noch nicht erledigt', () => {
    const day = dayKey(T0);
    const plan = [['vocab/a', 'n', 'intro'], ['vocab/b', 'n', 'intro'], ['vocab/c', 'b', 'gap']] as const;
    const doc = (o: object) => ({ lex: { day, dayU: null, intro: day, step: null, ...o } });
    const docs: Record<string, object> = { 'vocab/a': doc({ step: { n: 1, at: T0, gap: 3 } }), 'vocab/b': doc({}), 'vocab/c': doc({ step: { n: 11, at: T0, gap: 3 } }) };
    expect(wordsDayCount(plan, day, (p) => docs[p] as Record<string, unknown>)).toEqual({ done: 1, total: 3 });
    expect(planCount([['x', 'b', 'gap']], () => ({ day, dayU: null, intro: null, part: 0.5 }), day)).toEqual({ done: 0, part: 0.5, total: 1 });
  });
});
