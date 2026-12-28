import { describe, expect, it } from 'vitest';
import { addDays, dayKey } from '../../../src/domain/date';
import { Catalog, type Item } from '../../../src/modules/vocab/domain/catalog';
import { buildDayPlan, type DayPlan } from '../../../src/modules/vocab/domain/day';
import { openStock, pickFresh, SENSE_GAP_DAYS } from '../../../src/modules/vocab/domain/fresh';
import { KNOWN_LV } from '../../../src/modules/vocab/domain/ladder';
import { emptyLex } from '../../../src/modules/vocab/domain/planner';
import { senseKeys } from '../../../src/modules/vocab/domain/senseGroup';
import { SessionRun } from '../../../src/modules/vocab/domain/session';
import { DEFAULT_CFG } from '../../../src/modules/vocab/domain/types';
import { headOfDoc, LESSON, lessonDocs, normalDocs, planEntries, simulate, START } from './alikeWorld';
import { D } from './p2World';

// Reihenfolge neuer Wörter (domain/fresh.ts): Ähnliches über Tage verteilt, Unterricht höchstens die Hälfte, gleiche Reihenfolge überall.

const T0 = START;
const DAY = dayKey(T0);
const item = (id: string, sg: string[], o: Partial<Item> = {}): Item => ({ path: `vocab/${id}`, lex: emptyLex('w', 'edge', T0), order: 1, src: 'band', sg, ...o });
const teach = (id: string, sg: string[], teacher: number, o: Partial<Item> = {}): Item => item(id, sg, { src: 'own', teacher, ...o });
const intro = (it: Item, ago: number, lv = 3): Item => ({ ...it, lex: { ...it.lex, intro: addDays(DAY, -ago), lv, ev: { ...it.lex.ev, f: lv >= 4 ? [addDays(DAY, -ago + 1), DAY] : [] } } });
const plain = (n: number, from = 0): Item[] => Array.from({ length: n }, (_, i) => item(`b${String(from + i).padStart(2, '0')}`, [`d:b${from + i}`], { order: from + i }));
const pick = (items: Item[], n: number, o = {}): string[] => pickFresh(new Catalog(items), DAY, n, o).map((p) => p.slice(6));

describe('eine Sinngruppe, ein neues Wort', () => {
  it('höchstens eins am Tag, auch bei normalen Wörtern', () => {
    expect(pick([item('a1', ['g:x'], { order: 0 }), item('a2', ['g:x', 'd:q'], { order: 1 }), ...plain(5, 2)], 3)).toEqual(['a1', 'b02', 'b03']);
  });
  it('das nächste erst nach 7 Lerntagen – oder wenn das vorige sicher sitzt', () => {
    const next = item('a2', ['g:x'], { order: 0 });
    const w = (ago: number, lv = 3) => pick([intro(item('a1', ['g:x']), ago, lv), next, ...plain(5, 1)], 2);
    expect(w(0)).toEqual(['b01', 'b02']);
    expect(w(SENSE_GAP_DAYS - 1)).toEqual(['b01', 'b02']);
    expect(w(SENSE_GAP_DAYS)).toEqual(['a2', 'b01']);
    expect(w(3, 4)).toEqual(['b01', 'b02']); // „fast sicher“ genügt nicht
    expect(w(3, 5)).toEqual(['a2', 'b01']); // sicher
    expect(w(0, 5)).toEqual(['b01', 'b02']); // heute eingeführt sperrt immer
    // Sofort Gewusstes („fast sicher“ ohne Beleg-Tag) sperrt nur seinen eigenen Tag.
    const known = intro(item('a1', ['g:x']), 3, KNOWN_LV);
    expect(pick([{ ...known, lex: { ...known.lex, ev: { f: [], o: 0, s: 0 } } }, next, ...plain(5, 1)], 2)).toEqual(['a2', 'b01']);
  });
  it('nur noch Ähnliches da: das am längsten Zurückliegende, zuletzt auch eine Gruppe von heute – die Zahl sinkt nie', () => {
    const items = [intro(item('x0', ['g:x']), 2), intro(item('y0', ['g:y']), 5), item('x1', ['g:x'], { order: 0 }), item('x2', ['g:x'], { order: 1 }), item('y1', ['g:y'], { order: 2 }), item('y2', ['g:y'], { order: 3 })];
    expect(pick(items, 1)).toEqual(['y1']);
    expect(pick(items, 3)).toEqual(['y1', 'x1', 'x2']);
    // Ein freies Wort geht immer vor.
    expect(pick([...items, ...plain(1, 9)], 2)).toEqual(['b09', 'y1']);
    // Code-Prüfung 27.12.2026 Nr. 7: 20 wartende einer Gruppe, nichts nachgefüllt – es bleiben fünf, auch wenn heute schon eins der Gruppe kam.
    const alike = Array.from({ length: 20 }, (_, i) => item(`z${String(i).padStart(2, '0')}`, ['g:z'], { order: i }));
    expect(pick(alike, 5)).toHaveLength(5);
    expect(pick([intro(item('z', ['g:z']), 0), ...alike], 5)).toHaveLength(5);
    // Verwechslungspartner bleiben auch dann gesperrt.
    const a = item('p1', ['g:p'], { order: 0 });
    const b = { ...item('p2', ['g:p'], { order: 1 }), lex: { ...item('p2', []).lex, pair: a.path } };
    expect(pick([a, b], 2)).toEqual(['p1']);
  });
  it('die Zahl neuer Wörter bleibt gleich, solange genug andere da sind', () => {
    for (const n of [1, 3, 5, 10]) {
      const lesson = Array.from({ length: 15 }, (_, i) => teach(`t${i}`, ['g:x'], i));
      expect(pick([intro(item('x0', ['g:x']), 1), ...lesson, ...plain(12)], n)).toHaveLength(n);
      expect(pick([intro(item('x0', ['g:x']), 1), ...lesson, ...plain(12)], n).filter((p) => p.startsWith('t'))).toEqual([]);
    }
  });
});

describe('Unterricht höchstens die Hälfte', () => {
  const lesson = Array.from({ length: 12 }, (_, i) => teach(`t${String(i).padStart(2, '0')}`, [`d:t${i}`], i));
  it('aufgerundet, zuerst, heute schon eingeführte zählen mit', () => {
    expect(pick([...lesson, ...plain(12)], 3)).toEqual(['t00', 't01', 'b00']);
    expect(pick([...lesson, ...plain(12)], 1)).toEqual(['t00']);
    expect(pick([...lesson, ...plain(20)], 20).filter((p) => p.startsWith('t'))).toHaveLength(5);
    const later = [intro(lesson[0]!, 0), intro(lesson[1]!, 0), ...lesson.slice(2), ...plain(12)];
    expect(pick(later, 1)).toEqual(['b00']);
  });
  it('ist nichts anderes da, füllen sie auf – die Gruppenregel gilt weiter', () => {
    expect(pick([...lesson, ...plain(1)], 5)).toEqual(['t00', 't01', 't02', 'b00', 't03']);
    expect(pick([teach('a', ['g:x'], 0), teach('b', ['g:x'], 1), teach('c', ['d:c'], 2), teach('d', ['d:d'], 3)], 3)).toEqual(['a', 'c', 'd']);
  });
});

describe('der Tag würfelt nicht neu', () => {
  const lesson = Array.from({ length: 8 }, (_, i) => teach(`t${i}`, [`g:${i % 3}`], i));
  const own = Array.from({ length: 6 }, (_, i) => item(`o${i}`, [`d:o${i % 4}`], { src: 'own', order: i }));
  const job = Array.from({ length: 6 }, (_, i) => item(`j${i}`, [`d:j${i}`], { src: 'job', order: i }));
  const all = [...lesson, ...own, ...job, ...plain(12)];
  it('schon eingeführte weggelassen, bleibt der Rest derselbe', () => {
    for (const n of [3, 5, 10]) {
      const list = pick(all, n);
      expect(list).toHaveLength(n);
      for (let k = 1; k < n; k++) {
        const done = new Set(list.slice(0, k));
        expect(pick(all.map((it) => (done.has(it.path.slice(6)) ? intro(it, 0) : it)), n - k), `nach ${k} von ${n}`).toEqual(list.slice(k));
      }
    }
  });
  it('unabhängig von der Reihenfolge, in der die Karten geladen werden', () => {
    expect(pick([...all].reverse(), 10)).toEqual(pick(all, 10));
  });
  it('Extra-Runden: dieselbe Auswahl; „Noch 5“ kommt zusätzlich zur offenen Pflicht', () => {
    const cat = new Catalog(all);
    const cfg = { ...DEFAULT_CFG, min: 60, newPerDay: 3 };
    const plan: DayPlan = buildDayPlan(cat, T0, cfg, {}).plan;
    const planned = plan.plan.filter((e) => e[1] === 'n').map((e) => e[0]);
    expect(planned).toEqual(pickFresh(cat, DAY, 3));
    const freshOf = (kind: 'more5' | 'new5' | 'free10', p: DayPlan | null, pending?: string[]) =>
      new SessionRun(kind, cat, p, T0, { cfg, ...(pending ? { pending } : {}) }).ahead().filter((s) => s.intro).map((s) => s.path);
    // „Noch 5 Wörter“ im Kontingent nimmt, was der Plan noch vorsieht.
    expect(freshOf('more5', null)).toEqual(planned);
    expect(freshOf('more5', null, planned)).toEqual(planned);
    // „Noch 5 neue Wörter“ („Über dein Tagesziel hinaus“): fünf andere, die Pflicht behält ihre drei (Code-Prüfung 27.12.2026 Nr. 6).
    for (const l of [freshOf('new5', plan), freshOf('new5', null, planned)]) {
      expect(l).toEqual(pickFresh(cat, DAY, 5, { reserved: planned }));
      expect(l).toHaveLength(5);
      expect(l.filter((p) => planned.includes(p))).toEqual([]);
    }
    // Schnellstart mit Plan: die neuen des Plans bleiben der Pflicht, ihre Sinngruppen sind trotzdem belegt.
    const quick = freshOf('free10', plan);
    expect(quick.some((p) => planned.includes(p))).toBe(false);
    const sg = (p: string) => cat.get(p)!.sg!;
    const keys = [...planned, ...quick].flatMap(sg);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('Vorrat fürs Nachfüllen', () => {
  it('je Sinngruppe zählt höchstens ein wartendes Wort, eine belegte Gruppe gar nicht', () => {
    const items = [intro(item('x0', ['g:x']), 2), ...Array.from({ length: 5 }, (_, i) => item(`x${i + 1}`, ['g:x'])), item('y1', ['g:y']), item('y2', ['g:y']), ...plain(3), { ...item('n', []), sg: undefined }];
    const { stock, taken } = openStock(items, DAY);
    expect(stock).toEqual({ alltag: 0, col: 0, job: 0, own: 0, band: 5 });
    expect(taken.has('g:x') && taken.has('g:y')).toBe(true);
    // Fest vergebene Wörter (Rest des Plans) sind kein Vorrat, ihre Gruppe ist belegt.
    const kept = openStock(items, DAY, ['vocab/y1', 'vocab/b00']);
    expect(kept.stock.band).toBe(3);
    expect(kept.taken.has('d:b0')).toBe(true);
  });
});

describe('14 Tage mit der Unterrichtsliste (15 ähnliche Wendungen, 40 normale Wörter, 3 neue je Tag)', () => {
  const inLesson = new Set(LESSON.map((x) => x[0]));
  const keysOf = (w: string): string[] => {
    const l = LESSON.find((x) => x[0] === w);
    return l ? senseKeys(l[0], l[1]) : [`w:${w}`];
  };
  it('jeden Tag drei, höchstens zwei aus dem Unterricht, ähnlicher Sinn mindestens 7 Tage auseinander', async () => {
    const days = await simulate([...lessonDocs(), ...normalDocs()], 14);
    expect(days.map((d) => d.length)).toEqual(Array(14).fill(3));
    expect(Math.max(...days.map((d) => d.filter((w) => inLesson.has(w)).length))).toBe(2);
    const last = new Map<string, number>();
    days.forEach((d, i) => {
      for (const w of d)
        for (const k of keysOf(w)) {
          if (last.has(k)) expect(i - last.get(k)!, `${w} (Tag ${i + 1}, ${k})`).toBeGreaterThanOrEqual(SENSE_GAP_DAYS);
          last.set(k, i);
        }
    });
    expect(days.slice(0, 4)).toEqual([
      ['all things considered', 'from my perspective', 'invoice'],
      ["doesn't necessarily mean", 'having said that', 'warranty'],
      ['what makes me say that is', 'worth considering', 'shipment'],
      ['headcount', 'payroll', 'forecast'],
    ]);
    expect(days[7]).toEqual(['at the end of the day', "I'm inclined to believe that", 'bottleneck']);
  }, 30_000);
  it('sitzt ein Wort schnell sicher, darf das nächste der Gruppe früher kommen', async () => {
    const days = await simulate([...lessonDocs(), ...normalDocs()], 3, 3, (p) => (p === 'vocab/all-things-considered' ? 5 : 3));
    expect(days[1]).toContain('at the end of the day');
  });
  it('Stand vom 27.12.: die neun schon eingeführten werden normal wiederholt, die wartenden sechs kommen verteilt', async () => {
    // So kamen sie bisher: neun an drei Tagen.
    const early = ['all things considered', 'at the end of the day', 'from my perspective', "doesn't necessarily mean", 'having said that', "I'm inclined to believe that", 'I tend to think that', 'if you ask me', 'on balance'];
    const docs = new Map([...lessonDocs(), ...normalDocs()]);
    for (const [p, d] of docs) {
      const i = early.indexOf(headOfDoc(d));
      if (i >= 0) docs.set(p, { ...d, lex: { ...(d.lex as Item['lex']), intro: dayKey(T0 + Math.floor(i / 3) * D), lv: 3 } });
    }
    const plan = await planEntries(docs, T0 + 3 * D, 3);
    const heads = (fresh: boolean) => plan.filter((e) => (e[1] === 'n') === fresh).map((e) => headOfDoc(docs.get(e[0])!));
    expect(heads(false).sort()).toEqual([...early].sort());
    expect(heads(true)).toEqual(['what makes me say that is', 'worth considering', 'invoice']);
  });
});
