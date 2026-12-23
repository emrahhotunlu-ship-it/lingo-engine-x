/* eslint-disable @typescript-eslint/prefer-promise-reject-errors -- contract/tts.d.ts: `speak` lehnt mit schlichten Objekten {code, message} ab. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeSpeech, type FakeSpeechHandle } from '../../src/platform/dev/fakeSpeech';
import { initSpeech, onSpeechPlan, planSpeech, previewVoice, resetSpeech, speak, stopSpeech, useSpeech } from '../../src/platform/speech';
import { resetClaudeVoice, START_MS } from '../../src/platform/voice/claudeVoice';
import { resetCapabilityCache } from '../../src/platform/runtime';

// Zusammenspiel der Stimmen (Offensive O2): Claude-Stimme zuerst, sonst wie bisher; nie zwei gleichzeitig, nie Stille ohne Absicht.
// (Unter Node gibt es die eigene Stimme nicht; hier springt deshalb die Gerätestimme ein – derselbe Weg in speech.ts.)

let log: string[] = [];
let active = false;
let finish: { ok: () => void; fail: (e: unknown) => void } | null = null;
let line: ((e: { line: number; id?: string }) => void) | null = null;
let ids: string[] = [];
const tts = {
  speak: (lines: { text: string; id: string }[]) => {
    log.push(`claude: ${lines.map((l) => l.text).join('|')}`);
    active = true;
    ids = lines.map((l) => l.id);
    return new Promise((ok, fail) => {
      finish = {
        ok: () => {
          active = false;
          ok({ playedMs: 1 });
        },
        fail: (e) => {
          active = false;
          fail(e);
        },
      };
    });
  },
  stop: () => {
    if (active) log.push('claude: stopp');
    finish?.fail({ code: 'stopped', message: '', reason: 'stopped' });
    return Promise.resolve();
  },
  active: () => active,
  onLine: (f: typeof line) => {
    line = f;
    return () => undefined;
  },
};

let fake: FakeSpeechHandle;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  log = [];
  active = false;
  finish = null;
  vi.stubGlobal('window', { claude: { use: (n: string) => Promise.resolve(n === 'tts' ? tts : null) } });
  resetCapabilityCache();
  resetClaudeVoice();
  resetSpeech();
  fake = installFakeSpeech(window, { spoken: log });
  initSpeech();
  await vi.advanceTimersByTimeAsync(10);
});
afterEach(() => {
  resetSpeech();
  resetClaudeVoice();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Claude-Stimme in speak()', () => {
  it('spricht allein; der Knopf zeigt bis zum ersten Ton „lädt“', async () => {
    const p = speak('Hello there.');
    await vi.advanceTimersByTimeAsync(1);
    expect(useSpeech.getState()).toMatchObject({ speaking: true, waiting: 'Hello there.' });
    line?.({ line: 0, id: ids[0]! });
    expect(useSpeech.getState().waiting).toBeNull();
    finish?.ok();
    await expect(p).resolves.toBe('done');
    expect(log).toEqual(['claude: Hello there.']);
  });

  it('bleibt der Ton aus: erst Stopp, dann genau einmal die nächste Stimme', async () => {
    const p = speak('Hello there.');
    await vi.advanceTimersByTimeAsync(START_MS + 5_000);
    await expect(p).resolves.toBe('done');
    expect(log).toEqual(['claude: Hello there.', 'claude: stopp', 'Hello there.']);
  });

  it('Anhalten und eine neue Ausgabe beenden die Claude-Stimme; nichts springt ein', async () => {
    const a = speak('First.');
    await vi.advanceTimersByTimeAsync(1);
    line?.({ line: 0, id: ids[0]! });
    stopSpeech();
    await expect(a).resolves.toBe('stopped');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(log).toEqual(['claude: First.', 'claude: stopp']);
    expect(fake.synth.speaking).toBe(false);
  });

  it('Probehören einer bestimmten Gerätestimme bleibt bei dieser Stimme', async () => {
    const p = previewVoice('Samantha');
    await vi.runAllTimersAsync();
    await p;
    expect(log.some((x) => x.startsWith('claude'))).toBe(false);
  });
});

it('Texte der nächsten Karten erreichen Mitleser auch ohne neue Stimme', () => {
  const got: string[] = [];
  const off = onSpeechPlan((t) => got.push(...t));
  planSpeech(['One sentence here.'], { prio: 'next' });
  off();
  planSpeech(['Two sentences here.'], { prio: 'next' });
  expect(got).toEqual(['One sentence here.']);
});
