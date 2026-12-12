import { describe, expect, it, vi } from 'vitest';

class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v);
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
}
vi.stubGlobal('window', { localStorage: new MemStorage(), sessionStorage: new MemStorage(), addEventListener: () => undefined, removeEventListener: () => undefined });
const { getLog } = await import('../../src/platform/diagnostics');
const { recordWait, summary, waitsToday } = await import('../../src/platform/waits');

// Messpunkte für Wartezeiten (Polierrunde 2 Q4 Punkt 2): je Tag zusammengefasst, ins Diagnose-Protokoll nur der erste Wert und Ausreißer.
describe('Wartezeiten', () => {
  it('Median und längste Zeit', () => {
    expect(summary([])).toEqual({ n: 0, med: 0, max: 0 });
    expect(summary([300, 100, 200])).toEqual({ n: 3, med: 200, max: 300 });
  });
  it('vermerkt je Art; Protokoll nur beim ersten Wert und bei Ausreißern (ab 5 s)', () => {
    const now = Date.parse('2026-12-12T10:00:00+01:00');
    const before = getLog().filter((e) => e.scope === 'wait:ai:test@1').length;
    recordWait('ai:test@1', 1200, now);
    recordWait('ai:test@1', 800, now);
    recordWait('ai:test@1', 6400, now);
    recordWait('ai:test@1', Number.NaN, now);
    expect(waitsToday(now)['ai:test@1']).toEqual({ n: 3, med: 1200, max: 6400 });
    expect(getLog().filter((e) => e.scope === 'wait:ai:test@1').length - before).toBe(2);
  });
});
