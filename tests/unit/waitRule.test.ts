import { describe, expect, it } from 'vitest';
import { WAIT_OFFER_MS, WAIT_SAY_MS, waitStage } from '../../src/ui/waitRule';

// Warte-Regel (Polierrunde 2 Q4 Punkt 1): ab 1 s sagen, was passiert; ab 5 s einen Weg ohne Warten anbieten; nie ein Abbruch-Timer.
describe('Warte-Regel', () => {
  it('Stufen 0 / 1 (ab 1 s) / 2 (ab 5 s)', () => {
    expect([WAIT_SAY_MS, WAIT_OFFER_MS]).toEqual([1_000, 5_000]);
    expect(waitStage(0)).toBe(0);
    expect(waitStage(999)).toBe(0);
    expect(waitStage(1_000)).toBe(1);
    expect(waitStage(4_999)).toBe(1);
    expect(waitStage(5_000)).toBe(2);
  });
});
