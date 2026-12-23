/* eslint-disable @typescript-eslint/prefer-promise-reject-errors -- contract/sample.d.ts: `sample` lehnt mit schlichten Objekten ab. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { defineCheck, dismissCheck, installChecks, reloadChecksForTests, retryCheck, submitCheck, useChecks } from '../../src/ai/checks';
import { resetAiGate } from '../../src/ai/gate';
import { initCapabilities, markSampleConfirmed, resetSampleConsent, useCapabilities } from '../../src/platform/capabilities';
import type { PromptTemplate } from '../../src/prompts/types';

// Offensive O2: Satz abgeben → weiterlernen. Prüfungen überleben Bildschirmwechsel und Neuladen, werden einmal gefragt und einmal gebucht.

type V = { s: string };
type O = { ok: boolean };
const template: PromptTemplate<V, O> = { id: 'check-test', version: 1, tier: 'default', cache: false, build: (v) => `[check-test@1]\n${v.s}`, schema: () => z.object({ ok: z.boolean() }) };

let pending: { resolve: () => void; reject: (code: string) => void }[] = [];
const sample = () =>
  new Promise((resolve, reject) => pending.push({ resolve: () => resolve({ text: '{"ok":true}', truncated: false, modelTierApplied: 'default' }), reject: (code) => reject({ code, message: code }) }));
const mem = new Map<string, string>();
const items = () => useChecks.getState().items;

beforeEach(async () => {
  pending = [];
  mem.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubGlobal('window', {
    claude: { use: (n: string) => Promise.resolve(n === 'sample' ? sample : null) },
    localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), key: () => null, length: 0 },
  });
  initCapabilities();
  await vi.waitFor(() => expect(useCapabilities.getState().sample).toBe('ready'));
  resetAiGate();
  reloadChecksForTests();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const booked: string[] = [];
const define = (done?: (o: { id: string }) => void) => defineCheck<V, O>({ kind: 'own', template, done: done ?? ((o) => void booked.push(o.id)) });

describe('Prüfen, ohne zu warten', () => {
  it('Abgeben kehrt sofort zurück; das Ergebnis kommt nach und wird genau einmal gebucht', async () => {
    booked.length = 0;
    define();
    const id = submitCheck('own', { s: 'x' }, { word: 'postpone' });
    expect(items()).toMatchObject([{ id, state: 'open', meta: { word: 'postpone' } }]);
    await vi.waitFor(() => expect(pending).toHaveLength(1));
    pending[0]!.resolve();
    await vi.waitFor(() => expect(items()[0]).toMatchObject({ state: 'done', data: { ok: true }, booked: true }));
    expect(booked).toEqual([id]);
    dismissCheck(id);
    expect(items()).toHaveLength(0);
  });

  it('Neuladen mitten in der Prüfung: läuft weiter, aber erst nach einer beantworteten Frage, und nur einmal', async () => {
    booked.length = 0;
    define();
    const id = submitCheck('own', { s: 'x' });
    await vi.waitFor(() => expect(pending).toHaveLength(1));
    resetAiGate();
    resetSampleConsent();
    reloadChecksForTests();
    const off = installChecks();
    define();
    expect(items()).toMatchObject([{ id, state: 'open' }]);
    await new Promise((r) => setTimeout(r, 20));
    expect(pending).toHaveLength(1);
    markSampleConfirmed();
    await vi.waitFor(() => expect(pending).toHaveLength(2));
    pending[1]!.resolve();
    await vi.waitFor(() => expect(booked).toEqual([id]));
    off();
  });

  it('Buchung scheitert: beim nächsten Start noch einmal, ohne neue Anfrage', async () => {
    booked.length = 0;
    define(() => {
      throw new Error('db');
    });
    const id = submitCheck('own', { s: 'x' });
    await vi.waitFor(() => expect(pending).toHaveLength(1));
    pending[0]!.resolve();
    await vi.waitFor(() => expect(items()[0]?.state).toBe('done'));
    expect(items()[0]?.booked).toBeUndefined();
    reloadChecksForTests();
    define();
    await vi.waitFor(() => expect(booked).toEqual([id]));
    expect(pending).toHaveLength(1);
  });

  it('Wegwischen vor der Buchung verliert nichts: bleibt liegen, bucht beim nächsten Anmelden, verschwindet danach', async () => {
    booked.length = 0;
    define(() => {
      throw new Error('db');
    });
    const id = submitCheck('own', { s: 'x' });
    await vi.waitFor(() => expect(pending).toHaveLength(1));
    pending[0]!.resolve();
    await vi.waitFor(() => expect(items()[0]?.state).toBe('done'));
    dismissCheck(id);
    expect(items()).toMatchObject([{ id, gone: true }]);
    // Ohne Neuladen: die Art meldet sich erneut an (z. B. Runde geöffnet).
    define();
    await vi.waitFor(() => expect(booked).toEqual([id]));
    await vi.waitFor(() => expect(items()).toHaveLength(0));
    expect(pending).toHaveLength(1);
  });

  it('Fehler: Text bleibt, erneut nur auf Tipp', async () => {
    define();
    const id = submitCheck('own', { s: 'x' });
    await vi.waitFor(() => expect(pending).toHaveLength(1));
    pending[0]!.reject('upstream_error');
    await vi.waitFor(() => expect(items()[0]).toMatchObject({ state: 'failed', error: 'aiFailed', vars: { s: 'x' } }));
    await new Promise((r) => setTimeout(r, 20));
    expect(pending).toHaveLength(1);
    retryCheck(id);
    await vi.waitFor(() => expect(pending).toHaveLength(2));
    expect(items()[0]?.state).toBe('open');
    dismissCheck(id);
    expect(items()).toHaveLength(1);
  });
});

describe('Zwei Tabs auf demselben Gerät', () => {
  const KEY = 'lx:checks';
  type Item = { id: string; kind: string; t: number; state: string; vars: unknown; meta: object; data?: unknown; booked?: boolean };
  const stored = (): Item[] => JSON.parse(mem.get(KEY) ?? '[]') as Item[];
  /** Der andere Tab schreibt seine Fassung der Ablage. */
  const other = (fn: (l: Item[]) => Item[]): void => void mem.set(KEY, JSON.stringify(fn(stored())));
  const item = (id: string, over: Partial<Item> = {}): Item => ({ id, kind: 'own', t: 1, state: 'open', vars: { s: id }, meta: {}, ...over });

  it('die offene Abgabe des anderen Tabs bleibt liegen und wird hier nicht noch einmal gefragt', async () => {
    booked.length = 0;
    define();
    const a = submitCheck('own', { s: 'a' });
    await vi.waitFor(() => expect(pending).toHaveLength(1));
    other((l) => [...l, item('b')]);
    pending[0]!.resolve();
    await vi.waitFor(() => expect(booked).toEqual([a]));
    await vi.waitFor(() => expect(stored()).toMatchObject([{ id: a, booked: true }, { id: 'b', state: 'open' }]));
    // Erneutes Anmelden (nächste Runde) fragt nur Eigenes: „b“ läuft drüben.
    define();
    await new Promise((r) => setTimeout(r, 20));
    expect(pending).toHaveLength(1);
    // Ist der andere Tab zu, läuft es nach dem Neuladen hier weiter.
    reloadChecksForTests();
    define();
    await vi.waitFor(() => expect(pending).toHaveLength(2));
  });

  it('Weggewischtes kommt nicht wieder, egal in welchem Tab', () => {
    mem.set(KEY, JSON.stringify([item('x', { state: 'done', data: { ok: true }, booked: true }), item('y', { state: 'done', data: { ok: true }, booked: true }), item('z', { state: 'failed' })]));
    reloadChecksForTests();
    dismissCheck('x');
    expect(stored().map((i) => i.id)).toEqual(['y', 'z']);
    // Der andere Tab räumt „y“ weg und legt „n“ dazu; danach schreibt dieser Tab.
    other((l) => [...l.filter((i) => i.id !== 'y'), item('n', { state: 'failed' })]);
    dismissCheck('z');
    expect(stored().map((i) => i.id)).toEqual(['n']);
    expect(items().map((i) => i.id)).toEqual(['n']);
  });

  it('hier nur übernommen (Anmelden) und drüben weggewischt: kommt nicht zurück', () => {
    mem.set(KEY, JSON.stringify([item('z', { state: 'failed' })]));
    reloadChecksForTests();
    other((l) => [...l, item('n', { state: 'failed' })]);
    define();
    other((l) => l.filter((i) => i.id !== 'n'));
    dismissCheck('z');
    expect(stored()).toEqual([]);
  });

  it('was der andere Tab schon fertig hat, wird nicht auf „offen“ zurückgesetzt', async () => {
    mem.set(KEY, JSON.stringify([item('x')]));
    reloadChecksForTests();
    expect(items()).toMatchObject([{ id: 'x', state: 'open' }]);
    other((l) => l.map((i) => ({ ...i, state: 'done', data: { ok: true }, booked: true })));
    define();
    const mine = submitCheck('own', { s: 'm' });
    expect(stored()).toMatchObject([{ id: 'x', state: 'done', booked: true }, { id: mine, state: 'open' }]);
    await vi.waitFor(() => expect(pending.length).toBeGreaterThan(0));
  });

  it('Ablage nicht beschreibbar oder geleert: hier geht trotzdem nichts verloren', async () => {
    booked.length = 0;
    define();
    const a = submitCheck('own', { s: 'a' });
    await vi.waitFor(() => expect(pending).toHaveLength(1));
    const w = window as unknown as { localStorage: { setItem: (k: string, v: string) => void } };
    const set = w.localStorage.setItem;
    w.localStorage.setItem = () => {
      throw new Error('voll');
    };
    const b = submitCheck('own', { s: 'b' });
    pending[0]!.resolve();
    await vi.waitFor(() => expect(booked).toEqual([a]));
    await vi.waitFor(() => expect(items()).toMatchObject([{ id: a, state: 'done', booked: true }, { id: b, state: 'open' }]));
    w.localStorage.setItem = set;
    mem.clear();
    dismissCheck(a);
    expect(stored()).toMatchObject([{ id: b, state: 'open' }]);
  });
});
