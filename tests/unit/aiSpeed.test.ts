import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { askJson, resetAiGate } from '../../src/ai/gate';
import { readPartial } from '../../src/ai/partial';
import { aiQueue } from '../../src/ai/queue';
import { speedOf } from '../../src/ai/speed';
import { initCapabilities, markSampleConfirmed, useCapabilities } from '../../src/platform/capabilities';
import { INPUT_QUIET_MS, noteInputActivity, resetInputQuiet } from '../../src/platform/inputQuiet';
import type { PromptTemplate } from '../../src/prompts/types';

// Offensive O2: Denkaufwand je Vorlage, Hintergrund ohne Vorrang, Urteil vor der Erklärung.

let calls: Record<string, unknown>[] = [];
const sample = (_p: string, o: Record<string, unknown>) => {
  calls.push(o);
  return Promise.resolve({ text: '{"ok":true}', truncated: false, modelTierApplied: o.modelTier });
};
const tpl = (id: string, o: Partial<PromptTemplate<null, { ok: boolean }>> = {}): PromptTemplate<null, { ok: boolean }> => ({ id, version: 1, tier: 'default', cache: false, build: () => `[${id}@1]`, schema: () => z.object({ ok: z.boolean() }), ...o });
const ask = (t: PromptTemplate<null, { ok: boolean }>, priority: 'user' | 'background' = 'user', signal = new AbortController().signal) => askJson({ template: t, vars: null, signal, priority });

beforeEach(async () => {
  calls = [];
  const mem = new Map<string, string>();
  vi.stubGlobal('window', {
    claude: { use: (n: string) => Promise.resolve(n === 'sample' ? sample : null) },
    localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: () => undefined, key: () => null, length: 0 },
  });
  initCapabilities();
  await vi.waitFor(() => expect(useCapabilities.getState().sample).toBe('ready'));
  resetAiGate();
  resetInputQuiet();
});
afterEach(() => {
  resetInputQuiet();
  vi.unstubAllGlobals();
});

describe('Tempo', () => {
  it('Denkaufwand nur für gelistete Vorlagen, nie für quick; ohne Eintrag bleibt die Voreinstellung der Plattform', () => {
    const table = { x: 'low' } as const;
    expect(speedOf('x', 'default', 'user', table)).toEqual({ effort: 'low' });
    expect(speedOf('x', 'quick', 'user', table)).toEqual({});
    expect(speedOf('y', 'default', 'user', table)).toEqual({});
    // Blindvergleich 23.12.2026: Satzprüfungen laufen nicht mit `low` (schlechter, nicht schneller).
    for (const id of ['vocab-own-sentence', 'vocab-transfer', 'apply-bridge', 'sentence-clinic']) expect(speedOf(id, 'default')).toEqual({});
  });
  it('Hintergrund bittet um normales Tempo, Nutzer-Anfragen lassen die Plattform wählen', async () => {
    await ask(tpl('apply-bridge'));
    expect(calls[0]).toMatchObject({ modelTier: 'default' });
    expect(calls[0]).not.toHaveProperty('fast');
    await ask(tpl('assess-x'), 'background');
    expect(calls[1]).toMatchObject({ fast: false });
  });
});

describe('Hintergrund ruht', () => {
  const bg = tpl('sentences-x', { budget: { bgPerDay: 5 } });

  it('solange getippt wird', async () => {
    markSampleConfirmed();
    noteInputActivity();
    const p = ask(bg, 'background');
    await new Promise((r) => setTimeout(r, INPUT_QUIET_MS / 2));
    expect(calls).toHaveLength(0);
    await p;
    expect(calls).toHaveLength(1);
  });

  it('solange Emrah selbst auf Claude wartet; Abbruch beendet das Warten', async () => {
    markSampleConfirmed();
    const release = await aiQueue.acquire(new AbortController().signal);
    const c = new AbortController();
    const p = ask(bg, 'background', c.signal).catch((e: unknown) => e);
    await new Promise((r) => setTimeout(r, 60));
    expect(calls).toHaveLength(0);
    c.abort();
    expect(await p).toMatchObject({ kind: 'cancelled' });
    release();
    await ask(bg, 'background');
    expect(calls).toHaveLength(1);
  });
});

describe('readPartial', () => {
  it('liefert nur abgeschlossene Felder, in jedem Zwischenstand ohne Fehler', () => {
    const full = '```json\n{"v":"odd","ok":true,"n":12,"extra":{"from":"a","to":"b, \\"c\\""},"list":[1,2],"why":"Weil {es} so ist."}\n```';
    for (let i = 0; i <= full.length; i++) expect(() => readPartial(full.slice(0, i))).not.toThrow();
    expect(readPartial(full)).toEqual({ v: 'odd', ok: true, n: 12, extra: { from: 'a', to: 'b, "c"' }, list: [1, 2], why: 'Weil {es} so ist.' });
    expect(readPartial('{"v":"odd","why":"Weil')).toEqual({ v: 'odd' });
    expect(readPartial('{"n":1')).toEqual({});
  });
});
