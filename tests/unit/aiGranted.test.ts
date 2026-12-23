import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Offensive O2: Ist Claude für die App schon erlaubt, dürfen Hintergrund-Anfragen ab dem Start laufen – ohne je einen Dialog auszulösen.

const boot = async (state: () => Promise<string>) => {
  vi.resetModules();
  const request = vi.fn();
  const sample = vi.fn();
  vi.stubGlobal('window', { claude: { use: (n: string) => Promise.resolve(n === 'sample' ? sample : n === 'permissions' ? { state, request } : null) } });
  const m = await import('../../src/platform/capabilities');
  m.initCapabilities();
  await vi.waitFor(() => expect(m.useCapabilities.getState().sample).toBe('ready'));
  await new Promise((r) => setTimeout(r, 5));
  expect(request).not.toHaveBeenCalled();
  expect(sample).not.toHaveBeenCalled();
  return m.useCapabilities.getState().sampleConfirmed;
};

beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => undefined));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Zustimmung ohne Dialog lesen', () => {
  it('schon erlaubt → bestätigt', async () => expect(await boot(() => Promise.resolve('granted'))).toBe(true));
  it('noch nicht gefragt, abgelehnt oder Fehler → wie bisher erst nach der ersten Antwort', async () => {
    expect(await boot(() => Promise.resolve('prompt'))).toBe(false);
    expect(await boot(() => Promise.resolve('denied'))).toBe(false);
    expect(await boot(() => Promise.reject(new Error('x')))).toBe(false);
  });
});
