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
