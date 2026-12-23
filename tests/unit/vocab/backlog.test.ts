import { describe, expect, it } from 'vitest';
import { seedCards, simulateBacklog, summary } from './backlogWorld';

// Offensive O1: Aufholen mit einem Bestand wie am 23.12.2026 (gut 160 von 295 Wörtern fällig). Vorher (b88e3980) mit denselben Zahlen: 1 neues
// Wort am Tag bei 15 Minuten, bei 25 Minuten 2; der Rückstand wurde dabei täglich weitergeschoben. Werte im Bericht `offensive/status/o1.md`.

const pace = { 'vmod/pace': { v: 1, med: { gap: 50_560, nosent: 11_760 }, n: { gap: 5, nosent: 6 }, t: 1 } };

describe('Aufholplan über drei Wochen (Simulation)', () => {
  it.concurrent('Tagesziel 25: Rückstand unter 20, mehrere neue Wörter an jedem Tag', async () => {
    const x = await simulateBacklog({ goalMin: 25, seed: 7, days: 21, cards: seedCards(), seedDocs: pace });
    const s = summary(x);
    expect(s.rueckstand.at(-1), JSON.stringify(s)).toBeLessThan(20);
    for (const d of x.days) expect(d.fresh, `Tag ${d.d}`).toBeGreaterThanOrEqual(2);
    expect(s.karten).toBeGreaterThanOrEqual(40);
    // Die Wörter-Zeit (18 Minuten) wird gefüllt, aber nicht überzogen.
    expect(s.min).toBeGreaterThan(15);
    for (const d of x.days) expect(d.min).toBeLessThanOrEqual(20);
  }, 120_000);
  it.concurrent('Tagesziel 15: mindestens 25 Karten und 2 neue Wörter je Tag, der Rückstand schrumpft deutlich', async () => {
    const x = await simulateBacklog({ goalMin: 15, seed: 7, days: 21, cards: seedCards(), seedDocs: pace });
    const s = summary(x);
    expect(s.karten, JSON.stringify(s)).toBeGreaterThanOrEqual(25);
    for (const d of x.days) expect(d.fresh, `Tag ${d.d}`).toBeGreaterThanOrEqual(2);
    // Ehrlich: unter 20 kommt der Rückstand bei 15 Minuten in drei Wochen nicht (Start gut 160), er schrumpft aber deutlich.
    expect(s.rueckstand[2]!).toBeLessThan(120);
    expect(s.rueckstand[2]!).toBeLessThan(0.8 * s.rueckstand[0]!);
    for (const d of x.days) expect(d.min).toBeLessThanOrEqual(13);
  }, 120_000);
});
