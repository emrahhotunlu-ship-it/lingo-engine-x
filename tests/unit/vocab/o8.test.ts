import { describe, expect, it } from 'vitest';
import { tierOfLv } from '../../../src/domain/progress/stand/words';
import { TALK_MAX_BYTES, talkMaxBytes } from '../../../src/domain/lesson/transcript';
import { Catalog, type Item } from '../../../src/modules/vocab/domain/catalog';
import { buildDayPlan } from '../../../src/modules/vocab/domain/day';
import { pickFresh } from '../../../src/modules/vocab/domain/fresh';
import { tierOf } from '../../../src/modules/vocab/domain/ladder';
import { teacherOrder } from '../../../src/modules/vocab/domain/pick';
import { emptyLex } from '../../../src/modules/vocab/domain/planner';
import { SessionRun } from '../../../src/modules/vocab/domain/session';
import { whyOf } from '../../../src/modules/vocab/ui/tone';
import { DEFAULT_CFG } from '../../../src/modules/vocab/domain/types';

// Offensive O8: Lehrer-Wörter zuerst (Punkt 5), eine Regel für „sicher“ (6), Grenze langer Mitschriften (10).

const T0 = Date.parse('2026-12-23T18:00:00Z');
const DAY = '2026-12-23';
const item = (id: string, o: Partial<Item> = {}): Item => ({ path: `vocab/${id}`, lex: emptyLex('w', 'edge', T0), order: 1, src: 'band', ...o });
const base = Array.from({ length: 20 }, (_, i) => item(`b${i}`));
const teach = Array.from({ length: 15 }, (_, i) => item(`t${String(i).padStart(2, '0')}`, { order: 900, src: 'own', teacher: i }));
const freshOf = (items: Item[], n: number): string[] => buildDayPlan(new Catalog(items), T0, { ...DEFAULT_CFG, min: 60, newPerDay: n }, {}).plan.plan.filter((e) => e[1] === 'n').map((e) => e[0]);

describe('Lehrer-Wörter zuerst', () => {
  it('stehen vorn, die Zahl neuer Wörter bleibt gleich', () => {
    for (const n of [3, 5, 10]) expect(freshOf([...base, ...teach], n)).toHaveLength(freshOf(base, n).length);
    // Seit 26.12.2026 höchstens die Hälfte (aufgerundet), siehe fresh.test.ts.
    expect(freshOf([...base, ...teach], 3)).toEqual(['vocab/t00', 'vocab/t01', 'vocab/b0']);
  });
  it('höchstens fünf am Tag vor den anderen, heute schon eingeführte zählen mit', () => {
    const ten = freshOf([...base, ...teach], 10);
    expect(ten.slice(0, 5).every((p) => p.startsWith('vocab/t'))).toBe(true);
    expect(ten.filter((p) => p.startsWith('vocab/b')).length).toBeGreaterThan(2);
    const done = teach.map((t, i) => (i < 4 ? { ...t, lex: { ...t.lex, intro: DAY } } : t));
    expect(pickFresh(new Catalog([...base, ...done]), DAY, 1)).toEqual(['vocab/b0']);
    expect(pickFresh(new Catalog([...base, ...done]), DAY, 6)[0]).toBe('vocab/t04');
  });
  it('wartende Karten und Geschwister bleiben gesperrt', () => {
    const a = { ...teach[0]!, wait: true };
    const b = teach[1]!;
    const c = { ...teach[2]!, lex: { ...teach[2]!.lex, pair: b.path } };
    expect(freshOf([...base, a, b, c], 3)).not.toContain(a.path);
    expect(freshOf([...base, a, b, c], 3)).toContain(b.path);
    expect(freshOf([...base, a, b, c], 3)).not.toContain(c.path);
  });
  it('„Noch 5“, Schnellstart und „5 neue“ nehmen dieselben zuerst', () => {
    for (const kind of ['more5', 'free10', 'new5'] as const) {
      const run = new SessionRun(kind, new Catalog([...base, ...teach]), null, T0, { cfg: { ...DEFAULT_CFG, newPerDay: 5 } });
      expect(run.ahead().filter((s) => s.intro).slice(0, 3).map((s) => s.path), kind).toEqual(['vocab/t00', 'vocab/t01', 'vocab/t02']);
    }
  });
  it('älteste Stunde zuerst, Ähnliches nicht direkt nebeneinander', () => {
    const c = (path: string, head: string, de: string, at: string) => ({ path, head, de, pos: null, at });
    expect(teacherOrder([c('3', 'invoice', 'Rechnung', '2026-11-20'), c('1', 'adapt', 'anpassen', '2026-11-06'), c('2', 'adopt', 'übernehmen', '2026-11-06')], 4)).toEqual(['1', '3', '2']);
    // Heute schon eingeführt: Ähnliches rückt nach hinten.
    expect(teacherOrder([c('2', 'adopt', 'übernehmen', 'a'), c('3', 'invoice', 'Rechnung', 'b')], 4, [c('1', 'adapt', 'anpassen', 'a')])).toEqual(['1', '3', '2']);
    expect(teacherOrder([c('1', 'adapt', 'anpassen', 'a'), c('2', 'adopt', 'übernehmen', 'a')], 4)).toEqual(['1', '2']);
  });
});

describe('Warum-Satz', () => {
  const t = ((k: string, v?: Record<string, string>) => `${k}${v?.at ? `:${v.at}` : ''}`) as unknown as Parameters<typeof whyOf>[0];
  it('ohne Begründung nie „Passt“ bei falsch; ausgewichen sagt zuerst, was dastand', () => {
    for (const v of ['odd', 'wrong'] as const) expect(whyOf(t, { v, at: 'x', why: '' }, 'postpone')).toBe('vmUseWhy_err');
    expect(whyOf(t, { v: 'ok', at: 'x', why: '' }, 'postpone')).toBe('vmUseWhy_ok');
    expect(whyOf(t, { v: 'unused', at: 'delay', why: 'Grund.' }, 'postpone')).toBe('vmUseWhy_evade:delay Grund.');
  });
});

describe('eine Regel für „sicher“', () => {
  it('Wörter-App und „Mein Stand“ ordnen jede Stufe gleich ein', () => {
    for (let lv = 1; lv <= 7; lv++) expect(tierOf(lv)).toBe(tierOfLv(lv, true));
  });
});

describe('lange Mitschriften', () => {
  it('alter Vertrag: alte Grenze; neuer: mehr, mit Reserve', () => {
    expect(talkMaxBytes(65_536)).toBe(TALK_MAX_BYTES);
    expect(talkMaxBytes(0)).toBe(TALK_MAX_BYTES);
    expect(talkMaxBytes(262_144)).toBe(150_000);
  });
});
