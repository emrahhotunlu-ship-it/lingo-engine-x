import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addDays, dayKey, dayStartOf } from '../../../src/domain/date';
import { clearLog, getLog } from '../../../src/platform/diagnostics';
import { loadAlltag, readAlltag, tagExisting } from '../../../src/modules/vocab/data/alltag';
import { writeVocabSettings } from '../../../src/modules/vocab/data/settings';
import { type AlltagIndex, filesFor, levelStats, LEVELS, NEXT_FILE_AT, tagOf, upOf } from '../../../src/modules/vocab/domain/alltag';
import { Catalog, type Item } from '../../../src/modules/vocab/domain/catalog';
import { sentencesOf } from '../../../src/modules/vocab/domain/card';
import { cardOf, evaluate } from '../../../src/modules/vocab/domain/flow';
import { pickFresh } from '../../../src/modules/vocab/domain/fresh';
import { learnedOn } from '../../../src/modules/vocab/domain/ladder';
import { applyAnswer, emptyLex, KNEW_START_MS, KNEW_TOTAL_MS, knewNow, knownNow, KNOWN_CHECK, type PlanCtx } from '../../../src/modules/vocab/domain/planner';
import { whyOf } from '../../../src/modules/vocab/domain/band';
import { CHECK_SIZE, DEFAULT_CFG, type Lex } from '../../../src/modules/vocab/domain/types';
import { vocabCfg } from '../../../src/modules/vocab/api';
import { KNOW_ASKS } from '../../../src/modules/vocab/ui/learnRun';
import { D, entry, isAsk, list, PROFILE, skipTo, source, T0, world } from './alltagWorld';

type Doc = Record<string, unknown>;
const DAY = dayKey(T0);
const WT = join(import.meta.dirname, '../../../src/content/wt');
const read = (f: string): Doc => JSON.parse(readFileSync(join(WT, f), 'utf8')) as Doc;

describe('Inhalt: Portionen und Verzeichnis', () => {
  const files = readdirSync(WT).filter((n) => /^alltag(-\d+)?\.json$/.test(n));
  const index = read('alltag-index.json') as unknown as AlltagIndex;
  const all = files.flatMap((f) => (read(f).items as Doc[]).map((e) => ({ f: f.replace('.json', ''), e })));
  it('das Verzeichnis stimmt (sonst `node scripts/alltag-index.mjs`)', () => {
    expect(index.files.map((x) => x.f).sort()).toEqual(files.map((f) => f.replace('.json', '')).sort());
    for (const x of index.files) {
      const mine = all.filter((y) => y.f === x.f).map((y) => y.e);
      expect([Math.min(...mine.map((e) => e.r as number)), Math.max(...mine.map((e) => e.r as number))]).toEqual([x.from, x.to]);
      for (const l of LEVELS) expect(x.n[l], `${x.f} ${l}`).toBe(mine.filter((e) => e.lvl === l).length);
    }
  });
  it('jeder Eintrag ist gültig, `r` und Wort kommen nur einmal vor, jeder Satz hat genau eine Lücke', () => {
    const items = files.flatMap((f) => readAlltag(read(f)));
    expect(items).toHaveLength(all.length);
    expect(new Set(items.map((e) => e.r)).size).toBe(items.length);
    expect(new Set(items.map((e) => e.w.toLowerCase())).size).toBe(items.length);
    for (const e of items) for (const s of e.s) expect(s.x.match(/\[[^\]]+\]/g), `${e.r} ${e.w}`).toHaveLength(1);
  });
});

describe('Portionen nachladen und Niveau zählen', () => {
  const src = source({ alltag: list(60), 'alltag-2': list(60, 61), 'alltag-3': list(60, 121) });
  const used = (n: number) => new Set(Array.from({ length: n }, (_, i) => i + 1));
  it('erst die erste Portion; die nächste, wenn weniger als 40 übrig sind', () => {
    expect(filesFor(src.index, used(0))).toEqual(['alltag']);
    expect(filesFor(src.index, used(60 - NEXT_FILE_AT))).toEqual(['alltag']);
    expect(filesFor(src.index, used(60 - NEXT_FILE_AT + 1))).toEqual(['alltag', 'alltag-2']);
    expect(filesFor(src.index, used(60))).toEqual(['alltag-2']);
    expect(filesFor(src.index, used(180))).toEqual([]);
    // Ein nach vorn geholtes Wort lädt seine Portion.
    expect(filesFor(src.index, used(0), [130])).toEqual(['alltag', 'alltag-3']);
  });
  it('„sicher von gesamt“ aus den Daten: Stufe 5–7, auch pausiert; neue und fast sichere nicht', () => {
    const c = (r: number, lvl: string, lv: number, intro: string | null = DAY) => ({ doc: { alltag: { r, lvl } }, lex: { lv, intro } });
    const s = levelStats(src.index, [c(1, 'A2', 5), c(2, 'A2', 4), c(3, 'B1', 7), c(4, 'B2', 1, null), { doc: {}, lex: { lv: 6, intro: DAY } }]);
    expect(s).toEqual([{ lvl: 'A2', safe: 1, total: 60 }, { lvl: 'B1', safe: 1, total: 60 }, { lvl: 'B2', safe: 0, total: 60 }]);
  });
  it('schon vorhandene Karten mit einem Wort der Liste werden einmal gekennzeichnet, sonst nichts geändert', async () => {
    const seed = { 'vocab/x': { word: 'to apple', de: 'Apfel', src: 'lookup', lex: emptyLex('w', 'edge', T0) }, 'vocab/y': { word: 'nothing', de: 'nichts' } };
    const w = world({ seed });
    const docs = new Map(w.cards());
    const l = await loadAlltag(src, docs, []);
    expect([...(await tagExisting(w.writer, l, docs)).keys()]).toEqual(['vocab/x']);
    expect(w.h.dump()['vocab/x']).toEqual({ ...seed['vocab/x'], alltag: { r: 1, lvl: 'B1' } });
    expect(w.h.dump()['vocab/y']).toEqual(seed['vocab/y']);
    expect((await tagExisting(w.writer, l, new Map(w.cards()))).size).toBe(0);
  });
  it('ein kaputter Eintrag fällt weg, nicht die Portion', () => {
    expect(readAlltag({ items: [entry(1), { r: 'x' }, entry(2)] }).map((e) => e.r)).toEqual([1, 2]);
    expect(readAlltag(null)).toEqual([]);
  });
  it('eine unbrauchbare Verwechslung oder Gleichwertiges verliert nur sich selbst, und das Protokoll nennt es', () => {
    clearLog();
    const good = { w: 'lend', de: `lend = verleihen. ${'x'.repeat(122)}` };
    const [e] = readAlltag({ items: [{ ...entry(1), syn: ['ok', '', 7], trap: [good, { w: 'loan', de: 'y'.repeat(141) }, { w: 'z' }] }] });
    expect(good.de).toHaveLength(140);
    expect(e).toMatchObject({ syn: ['ok'], trap: [good] });
    expect(getLog().filter((x) => x.scope === 'vocab:alltag')).toHaveLength(4);
  });
});

describe('Auswahl: Alltag zuerst', () => {
  const it0 = (id: string, src: Item['src'], order: number, o: Partial<Item> = {}): Item => ({ path: `vocab/${id}`, lex: emptyLex('w', 'edge', T0), order, src, ...o });
  const many = (p: string, src: Item['src'], n: number): Item[] => Array.from({ length: n }, (_, i) => it0(`${p}${String(i).padStart(2, '0')}`, src, i));
  const pool = [...many('a', 'alltag', 20), ...many('o', 'own', 20), ...many('j', 'job', 9), ...many('c', 'col', 9), ...many('b', 'band', 9)];
  const pick = (items: Item[], n: number, focus?: 'mix') => pickFresh(new Catalog(items), DAY, n, { focus }).map((p) => p.slice(6));
  it('vier Alltagswörter, ein eigener Fund; Business, Wortpartner und Listen warten', () => {
    expect(pick(pool, 5)).toEqual(['a00', 'a01', 'o00', 'a02', 'a03']);
    expect(pick(pool, 20).filter((p) => /^[jcb]/.test(p))).toEqual([]);
  });
  it('der Anteil eigener Funde gilt über die Tage: bei zwei neuen am Tag nicht jeden Tag einer', () => {
    let items = pool;
    const got: string[] = [];
    for (let d = 0; d < 10; d++) {
      const day = addDays(DAY, d);
      const now = pickFresh(new Catalog(items), day, 2);
      got.push(...now);
      items = items.map((it) => (now.includes(it.path) ? { ...it, lex: { ...it.lex, intro: day, lv: 3 } } : it));
    }
    const own = got.filter((p) => p.startsWith('vocab/o')).length;
    expect(own).toBeGreaterThanOrEqual(3);
    expect(own).toBeLessThanOrEqual(5);
  });
  it('Unterricht zuerst, höchstens die Hälfte; ein eigener Fund bleibt trotzdem möglich', () => {
    const lesson = Array.from({ length: 6 }, (_, i) => it0(`t${i}`, 'own', i, { teacher: i, lesson: true }));
    expect(pick([...lesson, ...pool], 5)).toEqual(['t0', 't1', 't2', 'a00', 'a01']);
    expect(pick([...lesson, ...pool], 10).filter((p) => p.startsWith('o'))).toHaveLength(1);
  });
  it('Sinngruppen gelten auch hier; schon Gekonntes zählt nicht als neues Wort', () => {
    expect(pick([it0('a1', 'alltag', 1, { sg: ['g:x'] }), it0('a2', 'alltag', 2, { sg: ['g:x'] }), it0('a3', 'alltag', 3)], 2)).toEqual(['a1', 'a3']);
    const knew = { ...it0('k', 'own', 0), lex: { ...emptyLex('w', 'edge', T0), intro: DAY, lv: 5 } };
    expect(learnedOn(knew.lex, DAY)).toBe(false);
    expect(pick([knew, ...pool], 5)).toEqual(pick(pool, 5));
  });
  it('keine Alltagswörter mehr: die alte Mischung; „Alles gemischt“: alle Quellen', () => {
    const rest = pool.filter((x) => x.src !== 'alltag');
    expect(new Set(pick(rest, 8).map((p) => p[0]))).toEqual(new Set(['o', 'j', 'c', 'b']));
    expect(new Set(pick(pool, 12, 'mix').map((p) => p[0]))).toEqual(new Set(['a', 'o', 'j', 'c', 'b']));
  });
});

describe('Einstellung „Neue Wörter“', () => {
  it('fehlt = Alltag zuerst; `mix` steht am Profil, `vcfg` bleibt unberührt', async () => {
    expect(vocabCfg(PROFILE).focus).toBeUndefined();
    const w = world();
    expect(await writeVocabSettings(w.writer, { focus: 'mix' })).toBe(true);
    const p = w.h.dump()['app/profile']!;
    expect(p).toEqual({ ...PROFILE, newFocus: 'mix' });
    expect(vocabCfg(p).focus).toBe('mix');
    await writeVocabSettings(w.writer, { focus: 'alltag' });
    expect(vocabCfg(w.h.dump()['app/profile']).focus).toBeUndefined();
  });
});

describe('Karte eines Alltagsworts', () => {
  const remind = entry(1, { w: 'remind', p: 'verb', d: 'erinnern', syn: ['prompt'], trap: [{ w: 'remember', de: 'sich erinnern' }], s: [{ x: 'Can you [remind] me tomorrow?', xd: 'Kannst du mich morgen erinnern?' }, { x: 'She [reminded] him twice.', xd: 'Sie hat ihn zweimal erinnert.' }, { x: 'It [reminds] me of home.', xd: 'Es erinnert mich an zu Hause.' }] });
  const card = async () => {
    const w = world({ src: source({ alltag: [remind, ...list(5, 2)] }) });
    await w.round();
    return w.h.dump()['vocab/remind']!;
  };
  const ctx = (doc: Doc, form: 'intro' | 'gap', lex = doc.lex as Lex) => ({ task: { path: 'vocab/remind', form, step: 0 as const, intro: form === 'intro', planned: true, why: '', sent: 's' as const, cue: true }, doc, lex, teach: {}, nowMs: T0, sbGate: null });
  it('Einführung mit dem ersten Satz samt Übersetzung und „Nicht verwechseln“; die anderen beiden kommen später', async () => {
    const doc = await card();
    expect(doc).toMatchObject({ word: 'remind', de: 'erinnern', src: 'v5:alltag', level: 'B1', alltag: { r: 1, lvl: 'B1' }, state: 'new' });
    const intro = cardOf(ctx(doc, 'intro'))!;
    expect(intro.sentence!.sent).toMatchObject({ en: 'Can you remind me tomorrow?', de: 'Kannst du mich morgen erinnern?' });
    expect(intro.traps).toEqual([{ w: 'remember', de: 'sich erinnern' }]);
    expect(sentencesOf(doc, T0, null).map((s) => [s.en, s.de])).toEqual([
      ['Can you remind me tomorrow?', 'Kannst du mich morgen erinnern?'],
      ['She reminded him twice.', 'Sie hat ihn zweimal erinnert.'],
      ['It reminds me of home.', 'Es erinnert mich an zu Hause.'],
    ]);
    // Drei Termine nach der Einführung: drei verschiedene Sätze.
    let lex: Lex = { ...(doc.lex as Lex), intro: addDays(DAY, -9), lv: 3 };
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const s = cardOf({ ...ctx(doc, 'gap', lex), nowMs: T0 + i * D })!.sentence!.sent;
      seen.add(s.en);
      lex = { ...lex, sn: [[s.key, addDays(DAY, i)], ...lex.sn] };
    }
    expect(seen.size).toBeGreaterThanOrEqual(2);
  });
  it('`syn` gilt als „passt auch“; genau die Verwechslung getippt → kurzer Kontrast', async () => {
    const m = cardOf(ctx(await card(), 'gap'))!;
    const dict = { isWord: () => true, misspell: new Map<string, string>(), confusable: new Map<string, string[]>(), toUS: (x: string) => x, senses: () => [{ pos: 'verb', de: 'erinnern' }] };
    expect(evaluate(m, 'prompt', dict)).toMatchObject({ outcome: 'syn' });
    for (const given of ['remember', 'remembered']) {
      const c = evaluate(m, given, dict);
      expect(c).toMatchObject({ outcome: 'other', note: 'pair', de: 'sich erinnern' });
      expect(whyOf({ check: c, given, answer: m.answer, de: m.de, pos: m.pos, teach: {}, lang: 'de' })).toEqual({ kind: 'teach', text: 'sich erinnern' });
      expect(whyOf({ check: c, given, answer: m.answer, de: m.de, pos: m.pos, teach: {}, lang: 'en' })).toMatchObject({ kind: 'rule', key: 'vmWhyOtherPair' });
    }
    expect(evaluate(m, 'forget', dict).note).toBeUndefined();
    // Ohne Satz lässt das Wörterbuch vieles gelten – die geprüfte Verwechslung nie.
    expect(evaluate({ ...m, mode: 'nosent' }, 'remember', dict)).toMatchObject({ outcome: 'other', note: 'pair' });
  });
});

describe('„Kennst du es schon?“ auf Englisch', () => {
  const ctx: PlanCtx = { cfg: DEFAULT_CFG, path: 'vocab/x', planned: true, load: () => 0, siblings: new Set() };
  it('richtig und zügig = gekonnt; Tippfehler zählt, Hilfe, Zögern und „passt auch“ nicht', () => {
    const a = { form: 'gap' as const, outcome: 'ok' as const, hint: 0, fk: 2000, ms: 8000 };
    expect(knewNow(a)).toBe(true);
    expect(knewNow({ ...a, outcome: 'typo' })).toBe(true);
    for (const x of [{ hint: 1 }, { fk: KNEW_START_MS + 1 }, { ms: KNEW_TOTAL_MS + 1 }, { outcome: 'syn' as const }, { outcome: 'wrong' as const }]) expect(knewNow({ ...a, ...x })).toBe(false);
  });
  it('gekonnt: Stufe 5, eine Kontrolle in rund zwei Wochen; danach wochenlang Ruhe – oder normal üben', () => {
    const l = knownNow(emptyLex('w', 'core', T0), { t: T0, sentence: 'a' }, ctx).lex;
    const wait = (l.b!.due - dayStartOf(DAY)) / D;
    expect(l).toMatchObject({ intro: DAY, day: DAY, lv: 5, step: null });
    expect(wait).toBeGreaterThanOrEqual(KNOWN_CHECK[0]);
    expect(wait).toBeLessThanOrEqual(KNOWN_CHECK[1]);
    expect(l.u.due).toBe(l.b!.due);
    const t = l.b!.due + 10 * 3_600_000;
    const ans = (outcome: 'ok' | 'wrong') => applyAnswer(l, { t, form: 'gap', outcome, hint: 0, ms: 5000, fk: 1500, sentence: null }, ctx).lex;
    expect(ans('ok').lv).toBe(6);
    expect((ans('ok').b!.due - t) / D).toBeGreaterThan(21);
    expect(ans('wrong').lv).toBe(4);
    expect(dayKey(ans('wrong').b!.due)).toBe(addDays(dayKey(t), 1));
  });
});

describe('Runde', () => {
  const src = () => source({ alltag: list(30), 'alltag-2': list(30, 31) });
  const ITEM = (w: string) => list(60).find((e) => e.w === w)!;
  it('Plan mit fünf neuen: vier aus dem Alltag, ein Fund; angelegt nur, was bald drankommt, Business wartet', async () => {
    const own = Object.fromEntries(['quiver', 'tundra', 'marsh', 'plume'].map((w, i) => [`vocab/${w}`, { word: w, de: `Fund${'abcd'[i]}`, ex: `We saw the ${w} today.`, src: i < 2 ? 'lookup' : 'v5:band', order: i, lex: emptyLex('w', 'edge', T0) }]));
    const w = world({ src: src(), seed: own });
    await w.round();
    expect(w.plan()).toEqual(['apple', 'bridge', 'quiver', 'candle', 'doctor']);
    const made = w.cards().filter(([, d]) => d.src === 'v5:alltag');
    expect(made.length).toBeGreaterThanOrEqual(5 + KNOW_ASKS);
    expect(made.length).toBeLessThanOrEqual(18);
  });
  it('schon gekannt → rückt nach: zählt nicht als neu, Plan und Zähler bleiben gleich groß', async () => {
    const w = world({ src: src() });
    const run = await w.round();
    expect(w.plan()).toHaveLength(5);
    const first = skipTo(run, isAsk);
    expect(first).toMatchObject({ k: 'card', kind: 'probe', task: { path: 'vocab/apple' }, card: { mode: 'gap', cue: { de: 'Dinga0' }, firstLetters: false } });
    const total = run.progress()!.total;
    run.check('apple', { ms: 6000, fk: 2000 });
    expect(run.get()).toMatchObject({ k: 'band', band: { verdict: 'ok', next: { kind: 'known' }, knewIt: false, alsoRight: false } });
    run.next();
    expect(run.get()).toMatchObject({ k: 'card', kind: 'probe', task: { path: 'vocab/forest' } });
    expect(run.progress()).toEqual({ n: 1, total });
    await run.settled();
    expect(w.plan()).toEqual(['forest', 'bridge', 'candle', 'doctor', 'engine']);
    expect(w.lex('apple')).toMatchObject({ lv: 5, intro: DAY });
    // Zweites Öffnen am selben Tag: derselbe Plan.
    const again = await w.round();
    expect(w.plan()).toEqual(['forest', 'bridge', 'candle', 'doctor', 'engine']);
    const end = skipTo(again, () => false);
    expect(end).toMatchObject({ k: 'done', fresh: 5 });
  });
  it('Heute friert den Plan zur selben Zeit ein: die Runde kennt trotzdem alle Karten, und ein Ersatz rückt nach', async () => {
    // Beide Läufe starten mit demselben (leeren) Bestand.
    const w = world({ src: src() });
    const [run] = await Promise.all([w.round(), w.round()]);
    expect(skipTo(run, isAsk)).toMatchObject({ k: 'card', task: { path: 'vocab/apple' } });
    expect(run.progress()!.total).toBe(5);
    // Der Bestand beim Start war älter als der eingefrorene Plan: nur die fünf geplanten Karten waren schon da.
    const x = world({ src: src() });
    await x.round();
    const all = x.cards();
    const old = await x.round('pflicht', { docs: all.slice(0, 5), env: { live: () => all } });
    skipTo(old, isAsk);
    old.check('apple', { ms: 6000, fk: 2000 });
    old.next();
    await old.settled();
    expect(x.plan()).toEqual(['forest', 'bridge', 'candle', 'doctor', 'engine']);
  });
  it('„Weiß ich nicht“ → sofort die Einführung; falsch → Kontrast im Band, dann die Einführung; richtig, aber langsam → üben', async () => {
    const w = world({ src: source({ alltag: [entry(1), entry(2, { trap: [{ w: 'however', de: 'jedoch' }] }), ...list(20, 3)] }) });
    const run = await w.round();
    skipTo(run, isAsk);
    run.check('', { ms: 3000, fk: 0 }, true);
    expect(run.get()).toMatchObject({ k: 'card', kind: 'intro', task: { path: 'vocab/apple' } });
    skipTo(run, (v) => isAsk(v) && v.k === 'card' && v.task.path === 'vocab/bridge');
    run.check('however', { ms: 3000, fk: 900 });
    expect(run.get()).toMatchObject({ k: 'band', band: { verdict: 'notYet', next: { kind: 'relearn' }, why: { kind: 'teach', text: 'jedoch' } } });
    run.next();
    expect(run.get()).toMatchObject({ k: 'card', kind: 'intro', task: { path: 'vocab/bridge' } });
    skipTo(run, (v) => isAsk(v) && v.k === 'card' && v.task.path === 'vocab/candle');
    run.check('candle', { ms: 40_000, fk: 20_000 });
    expect(run.get()).toMatchObject({ k: 'band', band: { verdict: 'ok', next: { kind: 'relearn', slow: true } } });
    run.next();
    expect(run.get()).toMatchObject({ k: 'card', kind: 'intro', task: { path: 'vocab/candle' } });
  });
  it('höchstens acht solcher Fragen am Tag, auch über zwei Runden; danach normal lernen', async () => {
    const w = world({ src: src() });
    let asked = 0;
    for (const kind of ['pflicht', 'new5'] as const) {
      const run = await w.round(kind);
      for (let i = 0; i < 60; i++) {
        const v = skipTo(run, isAsk);
        if (v.k !== 'card') break;
        asked++;
        run.check(v.card.answer, { ms: 5000, fk: 1000 });
        run.next();
      }
      await run.settled();
    }
    expect(asked).toBe(KNOW_ASKS);
    expect(w.cards().filter(([, d]) => learnedOn(d.lex as Lex, DAY)).length).toBeGreaterThanOrEqual(5);
  });
  it('Alltagswörter aufgebraucht oder nicht ladbar: der Tag läuft mit der alten Mischung', async () => {
    const own = Object.fromEntries(['quiver', 'tundra', 'marsh'].map((x, i) => [`vocab/${x}`, { word: x, de: `Fund${'abc'[i]}`, ex: `We saw the ${x} today.`, src: 'v5:band', order: i, lex: emptyLex('w', 'edge', T0) }]));
    const w = world({ seed: own, src: { index: source({ alltag: list(3) }).index, load: () => Promise.reject(new Error('weg')) } });
    await w.round();
    expect(w.plan()).toEqual(['quiver', 'tundra', 'marsh']);
  });
  it('Alltags-Check: 20 am Stück ohne Erklärung; Gewusstes wird angelegt, Gefehltes nur gemerkt; am Ende die Liste; am nächsten Tag kommt es zuerst', async () => {
    const w = world({ src: src() });
    await w.round();
    const plan = w.plan();
    const cards = new Set(w.cards().map(([p]) => p));
    const run = await w.round('check');
    const asked: string[] = [];
    for (let i = 0; i < CHECK_SIZE; i++) {
      const v = run.get();
      if (v.k !== 'card') throw new Error(v.k);
      expect(v).toMatchObject({ kind: 'probe', task: { why: 'check' }, card: { mode: 'gap' } });
      expect(run.progress()).toEqual({ n: i + 1, total: CHECK_SIZE });
      asked.push(v.card.head);
      // Der Reihe nach: gewusst, falsch, „Weiß ich nicht“, richtig aber langsam.
      if (i % 4 === 0) run.check(v.card.answer, { ms: 5000, fk: 1000 });
      else if (i % 4 === 1) run.check('nonsense', { ms: 5000, fk: 1000 });
      else if (i % 4 === 2) run.check('', { ms: 2000, fk: 0 }, true);
      else run.check(v.card.answer, { ms: 40_000, fk: 20_000 });
    }
    expect(new Set(asked).size).toBe(CHECK_SIZE);
    expect(asked.filter((x) => plan.includes(x))).toEqual([]);
    const end = run.get();
    expect(end).toMatchObject({ k: 'done', fresh: 0, review: 0, sum: { duty: false, learned: [], check: { n: 20, known: 5 } } });
    const list = end.k === 'done' ? end.sum!.check!.list : [];
    expect(list.map((x) => x.slow)).toEqual([...Array<boolean>(10).fill(false), ...Array<boolean>(5).fill(true)]);
    expect(list[0]).toEqual({ w: asked[1], de: ITEM(asked[1]!).d, slow: false });
    run.end(false);
    await run.settled();
    const d = w.h.dump();
    // Gewusst: Stufe 5, zählt nicht als neu und nicht als Vorfrage. Gefehlt: kein Dokument je Wort, nur der gemeinsame Merker.
    expect(d[`vocab/${asked[0]}`]).toMatchObject({ alltag: { r: ITEM(asked[0]!).r, c: 1 }, lex: { lv: 5, intro: DAY } });
    expect(w.plan()).toEqual(plan);
    const fresh = asked.filter((x, i) => i % 4 === 0 && !cards.has(`vocab/${x}`)).length;
    expect(w.cards()).toHaveLength(cards.size + fresh);
    expect(fresh).toBeGreaterThan(0);
    expect(upOf(d['app/profile'])).toEqual(list.map((x) => ITEM(x.w).r));
    expect({ ...d['app/profile'], alltag: undefined }).toEqual({ ...PROFILE, alltag: undefined });
    // Zweiter Check: andere Wörter, was schon gefehlt hat, bleibt vorn.
    const two = await w.round('check');
    const v2 = two.get();
    expect(v2.k === 'card' && !asked.includes(v2.card.head)).toBe(true);
    // Morgen: zuerst, was gefehlt hat – ohne Vorfrage, gleich die Einführung.
    w.setNow(T0 + D);
    const next = await w.round();
    const want = list.map((x) => x.w).filter((x) => !plan.includes(x)).slice(0, 4);
    expect(w.plan()).toEqual(expect.arrayContaining(want));
    const first = skipTo(next, (v) => v.k === 'card' && w.lex(v.task.path.slice(6)).intro === null);
    expect(first).toMatchObject({ k: 'card', kind: 'intro' });
  });
  it('Alltags-Check mitten drin verlassen: was gefehlt hat, ist trotzdem gemerkt, einmal', async () => {
    const w = world({ src: src() });
    const run = await w.round('check');
    run.check('', { ms: 2000, fk: 0 }, true);
    await run.leave();
    run.check('', { ms: 2000, fk: 0 }, true);
    run.end(true);
    await run.settled();
    expect(upOf(w.h.dump()['app/profile'])).toEqual([1, 2]);
    expect(w.cards()).toEqual([]);
  });
  it('was im Check gefehlt hat, kommt zuerst und wird nicht noch einmal gefragt', async () => {
    const w = world({ src: src(), profile: { ...PROFILE, alltag: { up: [20, 45] } } });
    const run = await w.round();
    expect(upOf(w.h.dump()['app/profile'])).toEqual([20, 45]);
    expect(w.plan().slice(0, 3)).toEqual(['ticket', entry(45).w, 'apple']);
    const v = skipTo(run, (x) => x.k === 'card');
    expect(v).toMatchObject({ k: 'card', kind: 'intro', task: { path: 'vocab/ticket' } });
    expect(tagOf(w.h.dump()['vocab/ticket'])).toEqual({ r: 20, lvl: 'B2' });
  });
});
