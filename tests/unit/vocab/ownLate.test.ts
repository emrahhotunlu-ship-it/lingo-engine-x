import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWriter } from '../../../src/data/writer';
import { createMemoryDb } from '../../../src/platform/dev/memoryDb';
import type { LateItem, VocabAi, VocabLate } from '../../../src/modules/vocab/aiPort';
import { applyLate, type UseInput } from '../../../src/modules/vocab/domain/apply';
import { type CheckDict } from '../../../src/modules/vocab/domain/check';
import { applyAnswer, emptyLex, introduce, type PlanCtx } from '../../../src/modules/vocab/domain/planner';
import { DEFAULT_CFG, type Lex } from '../../../src/modules/vocab/domain/types';
import { earlyVerdict } from '../../../src/modules/vocab/prompts/judge';
import { makeUseAi } from '../../../src/modules/vocab/ui/aiCheck';
import { LearnRun, type LearnView } from '../../../src/modules/vocab/ui/learnRun';
import { ownResult } from '../../../src/modules/vocab/ui/ownLate';

// Offensive O8 Punkt 1: eigener Satz ohne Warten. Nie doppelt buchen, nie verlieren – auf der Karte, nach „Weiter“, nach dem Verlassen.

const env = vi.hoisted((): { cur: unknown; ready: Promise<void> | null } => ({ cur: null, ready: null }));
vi.mock('../../../src/modules/vocab/ui/evidenceCtx', () => ({ evidenceCtx: () => Promise.resolve(env.cur), liveReady: () => env.ready ?? Promise.resolve() }));

type Doc = Record<string, unknown>;
const T0 = Date.parse('2026-11-02T18:00:00Z');
const D = 86_400_000;
const dict: CheckDict = { isWord: () => false, misspell: new Map(), confusable: new Map(), toUS: (w) => w };
const PROFILE: Doc = { vcfg: { min: 15, ret: 0.9, mod: 1 }, newPerDay: 0 };
const SCHEMA: Doc = { vocabModule: { v: 1, t: 1, state: 'done' } };
const A = 'vocab/budget';
const SENT = 'Our budget for the audit is gone.';
const ctxOf = (path: string): PlanCtx => ({ cfg: DEFAULT_CFG, path, planned: true, load: () => 0, siblings: new Set() });

function learned(path: string): Lex {
  const t = T0 - 30 * D;
  let l = introduce(emptyLex('w', 'core', t), t);
  l = applyAnswer(l, { t: t + 60_000, form: 'gap_hint', outcome: 'ok', hint: 0, ms: 9000, fk: 2000, sentence: 'a' }, ctxOf(path)).lex;
  l = applyAnswer(l, { t: t + 300_000, form: 'gap', outcome: 'ok', hint: 0, ms: 9000, fk: 2000, sentence: 'a' }, ctxOf(path)).lex;
  return { ...l, lv: 6, step: null, u: { ...l.u, due: T0 + 30 * D }, b: { ...l.b!, due: T0 - D } };
}
const DOC = (): Doc => ({ word: 'budget', de: 'Budget, Etat', pos: 'noun', ex: 'We are still within budget this quarter.', lex: learned(A) });

/** Prüf-Ablage wie src/ai/checks.ts: Antworten kommen erst auf Zuruf (`answer`), gebucht wird danach über `done`. */
function fakeLate() {
  let items: LateItem[] = [];
  const subs = new Set<() => void>();
  let done: ((o: { id: string; meta: Readonly<Doc>; data: never }) => Promise<void>) | null = null;
  const set = (next: LateItem[]) => {
    items = next;
    for (const f of [...subs]) f();
  };
  const patch = (id: string, p: Partial<LateItem>) => set(items.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const book = async (id: string) => {
    const it = items.find((x) => x.id === id)!;
    try {
      await done!({ id, meta: it.meta, data: it.data as never });
      patch(id, { booked: true });
    } catch {
      // bleibt ungebucht
    }
  };
  let n = 0;
  const late: VocabLate = {
    define: (d) => void (done = d.done as unknown as typeof done),
    submit: (kind, _vars, meta) => {
      const id = `c${++n}`;
      set([...items, { id, kind, state: 'open', meta }]);
      return id;
    },
    items: () => items,
    partial: () => ({}),
    subscribe: (f) => (subs.add(f), () => void subs.delete(f)),
    retry: (id) => patch(id, { state: 'open' }),
    dismiss: (id) => set(items.filter((x) => x.id !== id)),
  };
  const answer = (v: string, err: string | null = null) => {
    const it = items.find((x) => x.state === 'open')!;
    patch(it.id, { state: 'done', data: { v, err, at: 'budget', why: 'Grund.', extra: null, fixed: '', better: '' } });
    return book(it.id);
  };
  return { late, answer, fail: (error: string) => patch(items.find((x) => x.state === 'open')!.id, { state: 'failed', error }), rebook: () => book(items[0]!.id) };
}

function setup() {
  const docs: [string, Doc][] = [[A, DOC()]];
  const h = createMemoryDb({ seed: Object.fromEntries(docs) });
  const writer = createWriter(h.db);
  const f = fakeLate();
  const ai: VocabAi = { ready: () => true, ask: () => Promise.reject(new Error('unerwartet')), fail: () => ({ kind: 'retry', key: null }), late: f.late };
  let now = T0;
  let store: string | null = null;
  const run = new LearnRun({
    deps: { writer, device: 'phone' },
    dict,
    lang: () => 'de',
    drafts: { get: () => store, set: (v) => void (store = v), remove: () => void (store = null) },
    readDay: () => Promise.resolve(null),
    now: () => (now += 1000),
    ai: makeUseAi(ai, () => null, () => 'de'),
  });
  env.cur = { writer, device: 'phone', docs: Object.entries(h.dump()).filter(([p]) => p === A), profile: PROFILE, dayDoc: null };
  const lex = () => (h.dump()[A] as Doc).lex as Lex;
  const vlog = () => Object.entries(h.dump()).filter(([p]) => /^vlog\/\d/.test(p)).flatMap(([, d]) => Object.values(d.e as Doc)).length;
  const toOwn = async () => {
    await run.start({ kind: 'pflicht', docs, profile: PROFILE, schema: SCHEMA });
    if (run.get().k === 'start') run.begin();
    // Die Form kommt aus dem Plan; hier zählt nur die Karte „eigener Satz“ (Bild S5c): direkt setzen.
    const inner = run as unknown as { set(v: LearnView): void; useFor(t: Doc, n: number): never; get(): LearnView };
    const task = { path: A, form: 'own', step: 0, intro: false, planned: true, why: 'due', sent: '-', cue: false };
    inner.set({ k: 'use', m: inner.useFor(task, T0), task: task as never, n: 0, left: 0, text: '', spoken: false, spokenKeys: null, st: { s: 'write', fail: null }, later: null });
  };
  const send = () => run.useCheck(SENT, false, { ms: 5000, fk: 500 });
  return { run, f, lex, vlog, toOwn, send, h, writer };
}
const tick = () => new Promise((r) => setTimeout(r, 5));
const st = (v: LearnView) => (v.k === 'use' ? v.st.s : v.k);

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('Eigener Satz ohne Warten', () => {
  it('warten: Urteil auf der Karte, gebucht erst beim Weiter und genau einmal; die Abgabe ist danach weg', async () => {
    const s = setup();
    await s.toOwn();
    s.send();
    expect(st(s.run.get())).toBe('checking');
    const done = s.f.answer('ok');
    expect(st(s.run.get())).toBe('judged');
    await tick();
    expect(s.vlog()).toBe(0);
    s.run.next();
    await s.run.settled();
    await done;
    expect(s.vlog()).toBe(1);
    expect(s.lex().ev.o).toBe(1);
    expect(s.f.late.items()).toHaveLength(0);
  });

  it('weiter ohne zu warten: Karte weg, Ergebnis bucht die Runde einmal und steht am Ende', async () => {
    const s = setup();
    await s.toOwn();
    s.send();
    s.run.next();
    expect(s.run.get().k).toBe('done');
    await s.f.answer('ok');
    await s.run.settled();
    expect(s.vlog()).toBe(1);
    expect(s.lex()).toMatchObject({ ev: { o: 1 } });
    expect(s.lex().os?.[0]?.[1]).toBe(SENT);
    expect(s.f.late.items()[0]).toMatchObject({ state: 'done', booked: true });
    // Absturz zwischen Buchen und Merken: noch einmal buchen ändert nichts.
    const before = JSON.stringify(s.h.dump());
    await s.f.rebook();
    expect(JSON.stringify(s.h.dump())).toBe(before);
  });

  it('Runde verlassen, dann kommt das Ergebnis: der Hintergrund bucht mit dem Zeitpunkt der Abgabe', async () => {
    const s = setup();
    await s.toOwn();
    s.send();
    await s.run.leave();
    await s.f.answer('wrong', 'sense');
    expect(s.vlog()).toBe(1);
    expect(s.lex().lv).toBeLessThan(6);
    expect(s.f.late.items()[0]).toMatchObject({ booked: true });
  });

  it('nicht gespeichert: bleibt ungebucht und wird nachgebucht', async () => {
    const s = setup();
    await s.toOwn();
    s.send();
    await s.run.leave();
    const keep = env.cur;
    env.cur = null;
    await s.f.answer('ok');
    expect(s.f.late.items()[0]?.booked).toBeUndefined();
    env.cur = keep;
    await s.f.rebook();
    expect(s.vlog()).toBe(1);
    expect(s.f.late.items()[0]?.booked).toBe(true);
  });

  it('App-Start, Bestand noch nicht geladen: wartet mit dem Buchen, statt das Wort für gelöscht zu halten', async () => {
    const s = setup();
    await s.toOwn();
    s.send();
    await s.run.leave();
    const full = env.cur as { docs: unknown };
    env.cur = { ...full, docs: [] };
    let go: () => void = () => undefined;
    env.ready = new Promise((r) => (go = r));
    const done = s.f.answer('ok');
    await tick();
    expect(s.f.late.items()[0]?.booked).toBeUndefined();
    env.cur = full;
    go();
    await done;
    env.ready = null;
    expect(s.vlog()).toBe(1);
  });

  it('Zeitdeckel: ein abgegebener Satz ist getan, nicht „kommt morgen“, und bleibt im Tagesplan (Nahtstelle 23.12.2026)', async () => {
    const s = setup();
    await s.toOwn();
    s.send();
    s.run.next();
    const plan = () => ((s.h.dump()['vmod/day'] as { plan: unknown[][] }).plan ?? []).map((e) => e[0]);
    expect(plan()).toEqual([A]);
    await (s.run as unknown as { capNow(): Promise<void> }).capNow();
    expect(s.run.get()).toMatchObject({ k: 'done', capped: 0 });
    expect(plan()).toEqual([A]);
    await s.f.answer('ok');
    await s.run.settled();
    expect(s.vlog()).toBe(1);
  });

  it('Fehler: Text bleibt, „Erneut“ fragt dieselbe Abgabe, „Weiter“ geht trotzdem', async () => {
    const s = setup();
    await s.toOwn();
    s.send();
    s.f.fail('aiFailed');
    expect(s.run.get()).toMatchObject({ k: 'use', text: SENT, st: { s: 'write', fail: 'aiFailed' } });
    s.send();
    expect(s.f.late.items()).toHaveLength(1);
    s.f.fail('aiFailed');
    s.run.next();
    expect(s.run.get().k).toBe('done');
    expect(s.f.late.items()).toHaveLength(1);
    s.f.late.retry('c1');
    await s.f.answer('ok');
    await s.run.settled();
    expect(s.vlog()).toBe(1);
  });

  it('Claude geht hier nicht: Muster zum Vergleich, keine offene Abgabe', async () => {
    const s = setup();
    await s.toOwn();
    s.send();
    s.f.fail('aiRefused');
    expect(st(s.run.get())).toBe('self');
    expect(s.f.late.items()).toHaveLength(0);
  });
});

describe('applyLate', () => {
  const lex = learned(A);
  const u: UseInput = { t: T0, form: 'own', v: 'ok', err: null, at: 'budget', evade: false, spoken: false, lvAt: 6, evidenceOnly: false, sent: SENT };

  it('Wort kam inzwischen dran: der Plan bleibt, der Satz zählt einmal als Beleg', () => {
    const newer = { ...lex, sync: T0 + 60_000 };
    const r = applyLate(newer, u, ctxOf(A))!;
    expect(r.booked).toEqual([]);
    expect(r.lex.u).toEqual(newer.u);
    expect(r.lex.sync).toBe(T0 + 60_000);
    expect(r.lex.ev.o).toBe(1);
    expect(applyLate(r.lex, u, ctxOf(A))).toBeNull();
    // Ein falsches Urteil ändert dann nichts mehr am Lernstand.
    expect(applyLate(newer, { ...u, v: 'wrong', err: 'sense' }, ctxOf(A))!.lex).toEqual(newer);
  });

  it('höchstens ein eigener Satz je Wort und Tag', () => {
    const r = applyLate({ ...lex, os: [[T0 - 60_000, 'Another one.', 0]] }, u, ctxOf(A))!;
    expect(r.ev).toBeNull();
  });
});

describe('Urteil zuerst', () => {
  const t = { key: 'w1', word: 'budget', meaning: 'Etat', kind: 'w' as const, example: 'We are still within budget this quarter.' };
  const o = { text: SENT, spoken: false };
  it('erst, wenn Urteil, Fehlerart und Fundstelle fertig sind, mit derselben Gegenprüfung', () => {
    expect(earlyVerdict(t, { v: 'ok' }, o)).toBeNull();
    expect(earlyVerdict(t, { v: 'ok', err: null, at: 'budget' }, o)).toBe('ok');
    expect(earlyVerdict(t, { v: 'ok', err: null, at: 'budget' }, { ...o, text: t.example })).toBe('thin');
    // Würde einen Neuversuch auslösen: nichts zeigen.
    expect(earlyVerdict(t, { v: 'ok', err: null, at: '' }, { ...o, text: 'We have no money.' })).toBeNull();
  });
  it('Ergebnis nur bei fertiger Abgabe', () => {
    expect(ownResult({ id: 'x', kind: 'own', state: 'open', meta: {} })).toBeNull();
  });
});
