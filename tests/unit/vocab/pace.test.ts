import { describe, expect, it } from 'vitest';
import { capPlanToDone, cardCosts, PACE_ANSWER_CAP_MS, PACE_READ_CAP_MS, PACE_READ_DEFAULT_MS, paceFromLog, paceObs, PLAN_MAX_FACTOR, PLAN_START_FACTOR, planMed } from '../../../src/modules/vocab/domain/pace';
import { DEFAULT_FORM_MS, type Form } from '../../../src/modules/vocab/domain/types';
import type { VlogTuple } from '../../../src/modules/vocab/domain/vlog';
import { Activity, IDLE_AFTER_MS } from '../../../src/modules/vocab/data/activity';
import { buildDayPlan } from '../../../src/modules/vocab/domain/day';
import { D, learned, play, T0, world } from './p2World';

// Emrah 07.11.2026 (Tageszeit „A“): 37 Wörter in einem 10-Minuten-Plan, weil mit 14 s je Lücke gerechnet wurde. Echte Zeit + Zeitdeckel.
// Offensive O1 (23.12.2026, B4/B5): 50,6 s je Lücke im Plan, wirklich rund 30 s – eine Karte mit neun Minuten Pause hatte den Wert verdorben.

const tp = (t: number, path: string, form: Form, ms: number, note = 3, flags = 0): VlogTuple => [t, path, 2, form, note, 'ok', ms, 0, 0, '', 3, flags];
/** Eine Runde: `n` Lücken im Abstand von `every` ms, je 10 s Antwortzeit. */
const roundOf = (start: number, n: number, every = 25_000): VlogTuple[] => Array.from({ length: n }, (_, i) => tp(start + i * every, `vocab/w${i}`, 'gap', 10_000));

describe('Planungszeiten', () => {
  it('ohne Messwerte: Startwerte × 2; gemessene Formen gewinnen, überhöhte zählen höchstens dreifach (heilt B4 sofort)', () => {
    const m = planMed(null);
    expect(m.gap).toBe(DEFAULT_FORM_MS.gap * PLAN_START_FACTOR);
    expect(planMed({ gap: 35_000 }).gap).toBe(35_000);
    expect(planMed({ gap: 35_000 }).nosent).toBe(DEFAULT_FORM_MS.nosent * PLAN_START_FACTOR);
    expect(planMed({ gap: 250_000 }).gap).toBe(DEFAULT_FORM_MS.gap * PLAN_MAX_FACTOR);
  });
  it('Kosten je Karte: Antwort + Lesen der Rückmeldung; eine Pause zählt nicht', () => {
    const log = [tp(T0, 'vocab/a', 'gap', 10_000), tp(T0 + 25_000, 'vocab/b', 'gap', 10_000), tp(T0 + 25_000 + 1_124_000, 'vocab/c', 'gap', 521_000), tp(T0 + 1_300_000, 'vocab/d', 'gap', 10_000)];
    expect(cardCosts(log)).toEqual([25_000, 10_000 + PACE_READ_DEFAULT_MS, PACE_ANSWER_CAP_MS + PACE_READ_CAP_MS, 10_000 + PACE_READ_DEFAULT_MS]);
  });
  it('ein Ausreißer (521 s) kippt den Plan nicht', () => {
    const calm = paceFromLog(roundOf(T0, 14))!.med.gap!;
    const log = roundOf(T0, 14).map((x, i) => (i === 7 ? ([...x.slice(0, 6), 521_000, ...x.slice(7)] as unknown as VlogTuple) : x));
    const odd = paceFromLog(log)!.med.gap!;
    expect(calm).toBeGreaterThan(20_000);
    expect(calm).toBeLessThan(30_000);
    expect(odd / calm).toBeLessThan(1.2);
  });
  it('Wiederholung = alle Auftritte des Worts am Tag; neues Wort = Einführung samt Auswahl, Schritt A, freier Abruf', () => {
    const obs = paceObs([
      tp(T0, 'vocab/a', 'gap', 10_000, 1),
      tp(T0 + 20_000, 'vocab/n', 'intro', 15_000, 0),
      tp(T0 + 40_000, 'vocab/n', 'choice', 5_000, 0),
      tp(T0 + 60_000, 'vocab/a', 'nosent', 10_000, 0),
      tp(T0 + 80_000, 'vocab/n', 'gap_hint', 10_000, 0),
      tp(T0 + 100_000, 'vocab/n', 'gap', 10_000, 3),
      // Belege aus anderen Bereichen und umgerechnete Einträge zählen nicht.
      tp(T0 + 110_000, 'vocab/x', 'gap', 10_000, 3, 16),
    ]);
    expect(obs.get('intro')).toEqual([45_000]);
    expect(obs.get('gap_hint')).toEqual([20_000]);
    expect(obs.get('gap')?.sort()).toEqual([10_000 + PACE_READ_DEFAULT_MS, 35_000].sort());
    expect(obs.has('nosent')).toBe(false);
  });
  it('kein Verlauf: null (es bleibt beim gespeicherten Stand)', () => {
    expect(paceFromLog([])).toBeNull();
  });
  it('Zeitdeckel: nur Erledigtes bleibt, der Rest wird gezählt', () => {
    const plan = [
      ['vocab/a', 'b', 'gap'],
      ['vocab/b', 'b', 'gap'],
      ['vocab/c', 'n', 'intro'],
    ] as const;
    expect(capPlanToDone(plan, (e) => e[0] === 'vocab/a')).toEqual({ kept: [plan[0]], dropped: 2 });
    expect(capPlanToDone(plan, () => true)).toBeNull();
  });
});

describe('10 Minuten Wörter mit realistischen Zeiten', () => {
  it('ein Plan mit 37 fälligen Lücken passt nicht mehr ganz hinein (höchstens ~15 Wiederholungen)', () => {
    const T = Date.parse('2026-11-07T09:00:00+01:00');
    const lex = (i: number) => ({
      path: `vocab/w${i}`,
      order: i,
      lex: { v: 1, k: 'w', of: null, core: null, sense: null, lv: 3, u: { due: T - 86_400_000, s: 5, d: 5, st: 2, reps: 3, lapses: 0, last: T - 5 * 86_400_000, sd: 4, ls: 0 }, b: { due: T - 86_400_000, s: 5, d: 5, st: 2, reps: 3, lapses: 0, last: T - 5 * 86_400_000, sd: 4, ls: 0 }, day: null, dayU: null, step: null, ev: { f: [], o: 0, s: 0 }, sn: [], gr: null, reg: null, pri: 'core', lc: 0, pair: null, mv: 0, sync: 0, mig: null, intro: '2026-10-01' },
    });
    return import('../../../src/modules/vocab/domain/catalog').then(({ Catalog }) => {
      const cat = new Catalog(Array.from({ length: 37 }, (_, i) => lex(i)) as never);
      const { plan } = buildDayPlan(cat, T, { min: 10, ret: 0.9, mod: 1, newPerDay: 2, restDow: null } as never, planMed(null));
      const reviews = plan.plan.filter((e) => e[1] !== 'n').length;
      expect(reviews).toBeLessThanOrEqual(15);
      expect(reviews).toBeGreaterThan(0);
    });
  });
});

describe('Schreibwege vmod/day (Deckel) und vmod/pace (data-guard 07.11.2026)', () => {
  const setup = async (seed: Record<string, unknown>) => {
    const { createMemoryDb } = await import('../../../src/platform/dev/memoryDb');
    const { createWriter } = await import('../../../src/data/writer');
    const h = createMemoryDb({ seed: seed as never });
    return { h, w: createWriter(h.db) };
  };
  const plan = {
    v: 1,
    d: '2026-11-07',
    plan: [
      ['vocab/a', 'b', 'gap'],
      ['vocab/b', 'b', 'gap'],
      ['vocab/c', 'n', 'intro'],
    ],
    min: 6,
    due: 2,
    fresh: 1,
    ahead: 0,
    moved: 0,
    why: '2 due',
  };
  it('Deckel kürzt nur den bekannten Plan desselben Tages; Rest zählt morgen; ein zweiter Deckel ändert nichts mehr', async () => {
    const { capToday } = await import('../../../src/modules/vocab/data/shrink');
    const { h, w } = await setup({ 'vmod/day': plan });
    const next = await capToday(w, plan as never, (p) => p === 'vocab/a');
    expect(next?.plan).toEqual([['vocab/a', 'b', 'gap']]);
    const d = h.dump()['vmod/day'] as Record<string, unknown>;
    expect(d.plan).toEqual([['vocab/a', 'b', 'gap']]);
    expect(d.sp).toEqual([['2026-11-08', 2]]);
    expect(await capToday(w, plan as never, (p) => p === 'vocab/a')).toBeNull();
  });
  it('anderer Tag oder anderer Plan im Speicher: nichts angefasst', async () => {
    const { capToday } = await import('../../../src/modules/vocab/data/shrink');
    const other = { ...plan, d: '2026-11-08' };
    const { h, w } = await setup({ 'vmod/day': other });
    expect(await capToday(w, plan as never, () => false)).toBeNull();
    expect(h.dump()['vmod/day']).toEqual(other);
    const changed = { ...plan, plan: [['vocab/x', 'b', 'gap']] };
    const s2 = await setup({ 'vmod/day': changed });
    expect(await capToday(s2.w, plan as never, () => false)).toBeNull();
    expect(s2.h.dump()['vmod/day']).toEqual(changed);
  });
  it('vmod/pace: neu anlegen, ersetzen, Gleiches nicht schreiben; unbekannter Aufbau bleibt unberührt', async () => {
    const { writePace, readPace } = await import('../../../src/modules/vocab/data/shrink');
    const { h, w } = await setup({ 'vmod/pace': { v: 1, med: { gap: 50_560, nosent: 11_760 }, n: { gap: 5, nosent: 6 }, t: 500 } });
    await writePace(w, 1_000, { med: { gap: 30_000 }, n: { gap: 60 } });
    // Der überhöhte Wert ist ersetzt, die andere Form bleibt stehen.
    expect(readPace(h.dump()['vmod/pace'])).toEqual({ gap: 30_000, nosent: 11_760 });
    await writePace(w, 2_000, { med: { gap: 30_000 }, n: { gap: 60 } });
    expect((h.dump()['vmod/pace'] as Record<string, unknown>).t).toBe(1_000);
    const odd = { v: 2, med: { gap: 1 }, extra: true };
    const s2 = await setup({ 'vmod/pace': odd });
    await writePace(s2.w, 3_000, { med: { gap: 40_000 }, n: { gap: 2 } });
    expect(s2.h.dump()['vmod/pace']).toEqual(odd);
    expect(readPace(odd)).toBeNull();
  });
});

describe('Leerlauf (Offensive O1, B5)', () => {
  it('Hintergrund zählt ganz als Pause, Stille erst ab 45 s, Tippen hält wach', () => {
    const a = new Activity();
    expect(a.idle(0, 30_000)).toBe(0);
    expect(a.idle(0, 521_000)).toBe(521_000 - IDLE_AFTER_MS);
    a.mark(20_000);
    a.mark(60_000);
    expect(a.idle(0, 90_000)).toBe(0);
    a.mark(100_000, false);
    a.mark(400_000, true);
    expect(a.idle(90_000, 410_000)).toBe(300_000);
    // Beginnt der Abschnitt im Hintergrund, zählt er bis zur Rückkehr als Pause.
    expect(a.idle(200_000, 410_000)).toBe(200_000);
  });
  const many = (n: number) => Array.from({ length: n }, (_, i): [string, Record<string, unknown>] => [`vocab/r${i}`, { word: `rword${i}`, de: `Sinn${String.fromCharCode(97 + i)}wort`, pos: 'noun', ex: `We use the rword${i} every day.`, order: i, lex: learned(`vocab/r${i}`, T0 - 10 * D) }]);
  it('eine lange Pause beendet die Runde nicht mehr mit „Zeit ist um“', async () => {
    // 5 Wörter-Minuten wären ohne Leerlauf-Abzug nach drei Pausen von je 2 Minuten verbraucht.
    let k = 0;
    const w = world({ docs: many(12), tick: () => (++k % 12 === 0 ? 121_000 : 500), env: { idle: (from, to) => Math.max(0, to - from - 10_000) } });
    await w.start();
    play(w);
    const v = w.run.get();
    expect(v.k).toBe('done');
    if (v.k === 'done') expect(v.capped ?? null).toBeNull();
  });
});
