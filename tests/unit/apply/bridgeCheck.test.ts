import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ChecksModule from '../../../src/ai/checks';
import type * as DataModule from '../../../src/data';
import { useLive } from '../../../src/data/live';
import { createWriter, type Writer } from '../../../src/data/writer';
import { createMemoryDb } from '../../../src/platform/dev/memoryDb';
import { dayKey } from '../../../src/domain/date';

// Nahtstelle 23.12.2026: Brücken-Satz abgegeben, App während der Prüfung geschlossen. Beim nächsten Start ist das Ergebnis da, der Bestand noch nicht.

const holder = vi.hoisted((): { writer: Writer | null; define: () => void } => ({ writer: null, define: () => undefined }));
vi.mock('../../../src/data', async (orig) => ({ ...(await orig<typeof DataModule>()), getWriter: () => holder.writer }));
// Die Anmeldung des Bildschirms festhalten: nach dem „Neuladen“ meldet er sich wieder an.
vi.mock('../../../src/ai/checks', async (orig) => {
  const real = await orig<typeof ChecksModule>();
  return { ...real, defineCheck: (def: Parameters<typeof real.defineCheck>[0]) => void (holder.define = () => real.defineCheck(def)) };
});
const { reloadChecksForTests, useChecks } = await import('../../../src/ai/checks');

type Doc = Record<string, unknown>;
const NOW = Date.parse('2026-12-22T18:00:00Z');
const D = 86_400_000;
const DAY = dayKey(NOW);
const SENT = 'If we had asked them earlier, we would have postponed the launch.';
const mem = new Map<string, string>();

type Lex = { ev: { o: number }; os?: unknown[][] };
/** Lernstand auf Stufe 6, eingeführt vor 30 Tagen, nicht fällig. */
const track = { due: NOW + 20 * D, s: 40, d: 5, st: 2, reps: 6, lapses: 0, last: NOW - 2 * D, sd: 22, ls: 0 };
const INTRO = dayKey(NOW - 30 * D);
const LEX: Doc = {
  v: 1, k: 'w', of: null, core: null, sense: null, lv: 6, u: track, b: track, day: null, dayU: null, step: null, ev: { f: [], o: 0, s: 0 }, sn: [['a', INTRO]], gr: null, reg: null, pri: 'edge',
  lc: 0, pair: null, mv: 0, sync: NOW - 2 * D, mig: null, intro: INTRO, fq: { l: 'gap', c: 0, h: { gap: [3, 3] }, nb: 0, ak: null, ew: [] },
};
const WORD: Doc = { id: 'postpone', word: 'postpone', de: 'verschieben', ex: 'We had to postpone the meeting until Friday.', pos: 'verb', lex: LEX };
const GRAM: Doc = { ap: { 'cn.third': { s: 4, k: 0, w: 0, d: DAY } } };
const out = { word: { v: 'ok', err: null, at: 'postponed', why: 'passt' }, pat: { v: 'ok', at: 'If we had asked', why: 'passt' }, extra: null, fixed: '', better: '', keep: '' };
const check = (over: Doc = {}): Doc => ({
  id: 'c1', kind: 'bridge', t: NOW, state: 'done', vars: {}, data: out,
  meta: { day: DAY, now: NOW, target: { slot: 1, word: { key: 'vocab/postpone', path: 'vocab/postpone', head: 'postpone', word: 'postpone', de: 'verschieben', kind: 'w', lv: 6, example: null, own: 0, intro: null, practiced: null }, topic: 'conditionals', pat: 'cn.third', whyWord: 'sits', whyPat: 'known', frame: null }, sentence: SENT, ms: 20_000, help: null, ctx: null, starterUsed: false },
  ...over,
});

beforeAll(async () => {
  await import('../../../src/modules/apply/ui/bridgeCheck');
  // Nachgeladene Stücke vorab: sonst wartet die Buchung aus Versehen lange genug.
  await Promise.all([import('../../../src/modules/vocab/ui/bridgeCtx'), import('../../../src/modules/vocab/ui/evidenceCtx')]);
}, 60_000);
beforeEach(() => {
  mem.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubGlobal('window', { localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), key: () => null, length: 0 }, addEventListener: () => undefined, removeEventListener: () => undefined, matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  holder.writer = null;
});

/** Wie nach einem Neustart: Ablage gefüllt, Bestand wartet, dann erst meldet sich die Art an. */
function start(items: Doc[], h = createMemoryDb({ seed: { 'app/profile': { vcfg: { min: 15, ret: 0.9, mod: 1 } }, 'vocab/postpone': WORD, 'grammar/conditionals': GRAM } })) {
  holder.writer = createWriter(h.db);
  mem.set('lx:checks', JSON.stringify(items));
  useLive.setState({ status: 'waiting', docs: {}, collections: {} });
  reloadChecksForTests();
  holder.define();
  const ready = () =>
    useLive.setState({ status: 'ready', docs: { 'app/profile': h.dump()['app/profile'] as Doc }, collections: { vocab: new Map([['postpone', h.dump()['vocab/postpone'] as Doc]]), chunk: new Map(), grammar: new Map([['conditionals', GRAM]]) } });
  const word = () => (h.dump()['vocab/postpone'] as { lex: Lex }).lex;
  const ap = () => ((h.dump()['grammar/conditionals'] as Doc).ap as Record<string, Doc>)['cn.third'];
  return { h, ready, word, ap, item: () => useChecks.getState().items[0] };
}
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

describe('Brücken-Satz beim nächsten Start nachbuchen', () => {
  it('wartet auf den Bestand: der Wort-Beleg geht nicht verloren', async () => {
    const s = start([check()]);
    await tick();
    expect(s.item()?.booked).toBeUndefined();
    s.ready();
    await vi.waitFor(() => expect(s.item()?.booked).toBe(true));
    expect(s.word().ev.o).toBe(1);
    expect(s.word().os?.[0]?.[1]).toBe(SENT);
    expect(s.ap()).toMatchObject({ s: 4, k: 1 });
  });

  it('Bestand nicht ladbar: nichts gilt als gebucht', async () => {
    const s = start([check()]);
    useLive.setState({ status: 'error' });
    await tick();
    expect(s.item()).toMatchObject({ state: 'done' });
    expect(s.item()?.booked).toBeUndefined();
    expect(s.h.dump()[`out/${DAY.slice(0, 7)}`]).toBeUndefined();
  });

  it('Absturz zwischen Buchen und Merken oder zweiter Tab: noch einmal buchen ändert nichts, auch nicht die Stufe des Musters', async () => {
    const first = start([check()]);
    first.ready();
    await vi.waitFor(() => expect(first.item()?.booked).toBe(true));
    const before = JSON.stringify(first.h.dump());
    const again = start([check()], first.h);
    again.ready();
    await vi.waitFor(() => expect(again.item()?.booked).toBe(true));
    expect(JSON.stringify(first.h.dump())).toBe(before);
  });
});
