import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { claudeVoiceActive, claudeVoiceWanted, initClaudeVoice, PAUSE_MAX_MS, PAUSE_MIN_MS, resetClaudeVoice, setClaudeVoice, speakClaude, START_MS, useClaudeVoice } from '../../src/platform/voice/claudeVoice';
import { resetCapabilityCache } from '../../src/platform/runtime';

// Claude-Stimme (Offensive O2, contract/tts.d.ts): erster Weg, wo es sie gibt; jeder Fehler führt sauber zur eigenen Stimme – nie zwei
// Stimmen zugleich, nie Stille, und ein bewusstes Anhalten des Nutzers wird nie überstimmt.

type Line = { text: string; id?: string };
type Reading = { lines: Line[]; opts: { rate?: number; language?: string }; resolve: () => void; reject: (e: object) => void };
let readings: Reading[] = [];
let stops = 0;
let onLine: ((e: { line: number; id?: string }) => void) | null = null;
let platformButton: boolean | undefined;

const tts = {
  speak: (lines: Line[], opts: Reading['opts']) => new Promise((resolve, reject) => readings.push({ lines, opts, resolve: () => resolve({ playedMs: 1 }), reject })),
  stop: () => {
    stops += 1;
    readings.at(-1)?.reject({ code: 'stopped', message: 'stop', reason: 'stopped' });
    return Promise.resolve();
  },
  active: () => true,
  onLine: (fn: typeof onLine) => {
    onLine = fn;
    return () => {
      onLine = null;
    };
  },
  soundButton: () => Promise.resolve(platformButton ?? false),
};
const start = (i: number) => onLine?.({ line: i, id: readings.at(-1)!.lines[i]!.id! });

function stub(offered = true, nav: object = { userAgent: 'Chrome', maxTouchPoints: 0, platform: 'MacIntel' }): void {
  const m = new Map<string, string>();
  vi.stubGlobal('navigator', nav);
  vi.stubGlobal('window', {
    claude: { use: (n: string) => Promise.resolve(offered && n === 'tts' ? tts : null) },
    localStorage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), key: () => null, length: 0 },
  });
}

let said: number[] = [];
let waits: boolean[] = [];
const run = (chunks: string[], from = 0, alive = () => true) => speakClaude({ chunks, from, rate: 0.9, alive, onWait: (w) => waits.push(w), onChunk: (i) => said.push(i) });

beforeEach(async () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  readings = [];
  stops = 0;
  onLine = null;
  platformButton = false;
  said = [];
  waits = [];
  resetCapabilityCache();
  resetClaudeVoice();
  stub();
  await initClaudeVoice();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Verfügbarkeit', () => {
  it('angeboten → erster Weg; nicht angeboten (Safari, Handy-App, alte Laufzeit) → eigene Stimme', async () => {
    expect(useClaudeVoice.getState().status).toBe('on');
    expect(claudeVoiceWanted()).toBe(true);
    resetClaudeVoice();
    resetCapabilityCache();
    stub(false);
    await initClaudeVoice();
    expect(useClaudeVoice.getState().status).toBe('off');
    expect(claudeVoiceWanted()).toBe(false);
  });

  it('gehört der Ton-Schalter der Plattform, bleibt es bei der eigenen Stimme', async () => {
    resetClaudeVoice();
    platformButton = true;
    await initClaudeVoice();
    expect(claudeVoiceWanted()).toBe(false);
  });

  it('Schalter aus und wieder an', () => {
    setClaudeVoice(false);
    expect(claudeVoiceWanted()).toBe(false);
    setClaudeVoice(true);
    expect(claudeVoiceWanted()).toBe(true);
  });
});

describe('Sprechen', () => {
  it('eine Ausgabe aus allen Stücken ab `from`, Tempo und Sprache; Rückruf je Stück mit dem Stück-Index', async () => {
    const p = run(['a.', 'b.', 'c.'], 1);
    expect(readings[0]!.lines.map((l) => l.text)).toEqual(['b.', 'c.']);
    expect(readings[0]!.opts).toMatchObject({ rate: 0.9, language: 'en-US' });
    expect(waits).toEqual([true]);
    start(0);
    expect(waits).toEqual([true, false]);
    start(1);
    readings[0]!.resolve();
    await expect(p).resolves.toEqual({ end: 'done' });
    expect(said).toEqual([1, 2]);
  });

  it('kein Ton nach START_MS: erst anhalten, dann eigene Stimme ab demselben Stück', async () => {
    const p = run(['a.', 'b.']);
    await vi.advanceTimersByTimeAsync(START_MS + 10);
    await expect(p).resolves.toEqual({ end: 'fallback', next: 0 });
    expect(stops).toBe(1);
  });

  it('langes Lesen nach dem ersten Ton ist kein Hänger', async () => {
    const p = run(['a.', 'b.']);
    start(0);
    await vi.advanceTimersByTimeAsync(START_MS * 4);
    expect(stops).toBe(0);
    readings[0]!.resolve();
    await expect(p).resolves.toEqual({ end: 'done' });
  });

  it('Störung mitten im Text: die eigene Stimme macht beim nächsten Stück weiter (nichts doppelt)', async () => {
    const p = run(['a.', 'b.', 'c.']);
    start(0);
    readings[0]!.reject({ code: 'upstream_error', message: 'x' });
    await expect(p).resolves.toEqual({ end: 'fallback', next: 1 });
    expect(claudeVoiceWanted()).toBe(true);
  });

  const fail = async (e: object): Promise<void> => {
    const p = run(['a.']);
    readings.at(-1)!.reject({ message: 'x', ...e });
    await expect(p).resolves.toEqual({ end: 'fallback', next: 0 });
  };
  const after = async (ms: number): Promise<boolean> => {
    await vi.advanceTimersByTimeAsync(ms);
    return claudeVoiceWanted();
  };

  // Emrah 30.12.2026 („Warum wird … nicht mehr die Claude Stimme verwendet??“): vorher hieß jedes „gerade zu viel“ mindestens 10 Minuten Pause.
  it('Claude nennt eine Wartezeit: genau so lange die eigene Stimme, dann wieder Claude', async () => {
    await fail({ code: 'rate_limited', retryAfterMs: 4_000 });
    expect(claudeVoiceWanted()).toBe(false);
    expect(claudeVoiceActive()).toBe(false);
    expect(useClaudeVoice.getState().rest).toMatchObject({ why: 'limit', until: Date.now() + 4_000 });
    expect(await after(4_100)).toBe(true);
    expect(useClaudeVoice.getState().rest).toBeNull();
    await fail({ code: 'rate_limited', retryAfterMs: 30 * 60_000 });
    expect(await after(20 * 60_000)).toBe(false);
    expect(await after(11 * 60_000)).toBe(true);
  });

  it('ohne Wartezeit: 15 s, dann doppelt so lang, höchstens 10 min; der erste Ton setzt zurück', async () => {
    await fail({ code: 'rate_limited' });
    expect(await after(PAUSE_MIN_MS + 100)).toBe(true);
    await fail({ code: 'rate_limited' });
    expect(await after(PAUSE_MIN_MS + 100)).toBe(false);
    expect(await after(PAUSE_MIN_MS)).toBe(true);
    for (let i = 0; i < 8; i++) {
      await fail({ code: 'rate_limited' });
      await vi.advanceTimersByTimeAsync(PAUSE_MAX_MS + 100);
      expect(claudeVoiceWanted()).toBe(true);
    }
    // Ein Ton genügt, auch wenn „Weiter“ den Satz abbricht.
    let live = true;
    const p = run(['a.', 'b.'], 0, () => live);
    start(0);
    live = false;
    readings.at(-1)!.reject({ code: 'stopped', message: 'x', reason: 'stopped' });
    await expect(p).resolves.toEqual({ end: 'stopped' });
    await fail({ code: 'rate_limited' });
    expect(await after(PAUSE_MIN_MS + 100)).toBe(true);
  });

  it('zwei Störungen in Folge: kurze Pause; mit einem Ton dazwischen keine', async () => {
    await fail({ code: 'upstream_error' });
    let live = true;
    const p = run(['a.'], 0, () => live);
    start(0);
    live = false;
    readings.at(-1)!.reject({ code: 'stopped', message: 'x', reason: 'stopped' });
    await p;
    await fail({ code: 'upstream_error' });
    expect(claudeVoiceWanted()).toBe(true);
    await fail({ code: 'upstream_error' });
    expect(claudeVoiceWanted()).toBe(false);
    expect(useClaudeVoice.getState().rest?.why).toBe('trouble');
    expect(await after(PAUSE_MIN_MS + 100)).toBe(true);
  });

  it('„gerade nicht verfügbar“ gilt nicht bis zum Neuladen', async () => {
    await fail({ code: 'unavailable' });
    expect(claudeVoiceWanted()).toBe(false);
    expect(await after(PAUSE_MIN_MS + 100)).toBe(true);
  });
});

it('ein Text, den die Claude-Stimme nicht annimmt, zählt nicht als Störung', async () => {
  for (let i = 0; i < 3; i++) {
    const p = run(['***']);
    readings.at(-1)!.reject({ code: 'invalid_argument', message: 'x' });
    await expect(p).resolves.toEqual({ end: 'fallback', next: 0 });
  }
  expect(claudeVoiceWanted()).toBe(true);
});

describe('Der Wille des Nutzers', () => {
  it('über die Plattform angehalten: still, und das nächste automatische Vorlesen wird nicht umgeleitet', async () => {
    const p = run(['a.', 'b.']);
    start(0);
    readings[0]!.reject({ code: 'stopped', message: 'x', reason: 'viewer_stopped' });
    await expect(p).resolves.toEqual({ end: 'stopped' });
    const q = run(['c.']);
    readings.at(-1)!.reject({ code: 'no_gesture', message: 'x' });
    await expect(q).resolves.toEqual({ end: 'stopped' });
  });

  it('Vorlesen im Berechtigungsmenü ausgeschaltet: keine andere Stimme springt ein', async () => {
    const p = run(['a.']);
    readings[0]!.reject({ code: 'not_granted', message: 'x' });
    await expect(p).resolves.toEqual({ end: 'stopped' });
    expect(useClaudeVoice.getState().status).toBe('denied');
    await expect(run(['b.'])).resolves.toEqual({ end: 'stopped' });
    expect(readings).toHaveLength(1);
  });

  it('dort wieder eingeschaltet: der nächste eigene Tipp spricht ohne Neuladen; noch ausgeschaltet bleibt es still', async () => {
    const nav = { userAgent: 'Chrome', maxTouchPoints: 0, platform: 'MacIntel', userActivation: { isActive: true } };
    vi.stubGlobal('navigator', nav);
    const p = run(['a.']);
    readings[0]!.reject({ code: 'not_granted', message: 'x' });
    await p;
    // Tipp, aber noch aus: eine Nachfrage, keine andere Stimme.
    const q = run(['b.']);
    expect(readings).toHaveLength(2);
    readings[1]!.reject({ code: 'not_granted', message: 'x' });
    await expect(q).resolves.toEqual({ end: 'stopped' });
    // Von allein (kein frischer Tipp): keine Nachfrage.
    nav.userActivation.isActive = false;
    await expect(run(['c.'])).resolves.toEqual({ end: 'stopped' });
    expect(readings).toHaveLength(2);
    // Eingeschaltet und Tipp: spricht, und ab da wieder ganz normal.
    nav.userActivation.isActive = true;
    const r = run(['d.']);
    start(0);
    readings[2]!.resolve();
    await expect(r).resolves.toEqual({ end: 'done' });
    expect(useClaudeVoice.getState().status).toBe('on');
  });

  it('ausgeschaltet und beim Nachfragen kein Ton: still, keine andere Stimme', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Chrome', maxTouchPoints: 0, platform: 'MacIntel', userActivation: { isActive: true } });
    const p = run(['a.']);
    readings[0]!.reject({ code: 'not_granted', message: 'x' });
    await p;
    const q = run(['b.']);
    await vi.advanceTimersByTimeAsync(START_MS + 10);
    await expect(q).resolves.toEqual({ end: 'stopped' });
  });

  it('inzwischen ersetzte Ausgabe meldet nichts mehr und fällt nicht zurück', async () => {
    let on = true;
    const p = run(['a.'], 0, () => on);
    on = false;
    start(0);
    readings[0]!.reject({ code: 'upstream_error', message: 'x' });
    await expect(p).resolves.toEqual({ end: 'stopped' });
    expect(said).toEqual([]);
  });
});
