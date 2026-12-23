import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Akzent (Emrah 23.12.2026, „2: Auch Knopf“): Flieder ist der Standard. Wer noch einen Wert von früher gespeichert hat (`iris` war der alte Standard, `amber`
// die alte zweite Farbe), sieht Flieder; „ohne Farbe“ gibt es nur mit dem neuen, ausdrücklich gewählten Wert `graphite`. Beim Öffnen wird nichts geschrieben.

const CASES: Array<[string | null, 'lilac' | 'graphite']> = [
  [null, 'lilac'],
  ['iris', 'lilac'],
  ['amber', 'lilac'],
  ['lilac', 'lilac'],
  ['irgendwas', 'lilac'],
  ['graphite', 'graphite'],
];

afterEach(() => {
  vi.doUnmock('../../src/platform/storage');
  vi.resetModules();
});

describe('Akzent: alte Werte zeigen Flieder, Graphit nur auf ausdrückliche Wahl', () => {
  it.each(CASES)('gespeichert „%s“ → %s, ohne den gespeicherten Wert anzufassen', async (stored, want) => {
    const set = vi.fn();
    vi.doMock('../../src/platform/storage', async (orig) => ({ ...(await orig<Record<string, unknown>>()), local: { get: (k: string) => (k.endsWith('accent') ? stored : null), set, remove: vi.fn() } }));
    const { accentOf, useSettings } = await import('../../src/app/settings');
    expect(accentOf(stored)).toBe(want);
    expect(useSettings.getState().accent).toBe(want);
    expect(set).not.toHaveBeenCalled();
  });

  it.each(CASES)('Start-Bild (index.html): gespeichert „%s“ → %s, bevor die App geladen ist', (stored, want) => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    expect(html).toMatch(/<html[^>]*data-accent="lilac"/);
    const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';
    const attrs: Record<string, string> = {};
    const setItem = vi.fn();
    const win = { localStorage: { getItem: (k: string) => (k === 'lx:accent' ? stored : null), setItem }, matchMedia: () => ({ matches: false }) };
    const doc = { documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v), style: {}, lang: 'de' }, querySelector: () => null, getElementById: () => null, addEventListener: () => undefined };
    // Das Skript läuft vor allem anderen im Kopf der Seite; hier mit nachgebautem Fenster ausgeführt.
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    (new Function('window', 'document', script) as (w: unknown, d: unknown) => void)(win, doc);
    expect(attrs['data-accent']).toBe(want);
    expect(setItem).not.toHaveBeenCalled();
  });
});
