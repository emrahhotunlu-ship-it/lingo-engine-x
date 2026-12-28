import { describe, expect, it } from 'vitest';
import { seedCards, simAlltag, simulateBacklog, summary } from './backlogWorld';

// Offensive O1: Aufholen mit einem Bestand wie am 23.12.2026 (gut 160 von 295 Wörtern fällig). Vorher (b88e3980) mit denselben Zahlen: 1 neues
// Wort am Tag bei 15 Minuten, bei 25 Minuten 2; der Rückstand wurde dabei täglich weitergeschoben. Werte im Bericht `offensive/status/o1.md`.

const pace = { 'vmod/pace': { v: 1, med: { gap: 50_560, nosent: 11_760 }, n: { gap: 5, nosent: 6 }, t: 1 } };

describe('Aufholplan über drei Wochen (Simulation)', () => {
  // Emrah 28.12.2026 („25 Min., etwa 5 Wörter“): mehr neue Wörter, dafür schrumpft der Rückstand langsamer (vorher unter 20 nach drei Wochen).
  it.concurrent('Tagesziel 25: der Rückstand schrumpft deutlich, zwei bis fünf neue Wörter an jedem Tag', async () => {
    const x = await simulateBacklog({ goalMin: 25, seed: 7, days: 21, cards: seedCards(), seedDocs: pace });
    const s = summary(x);
    expect(s.rueckstand.at(-1), JSON.stringify(s)).toBeLessThan(70);
    for (const d of x.days) {
      expect(d.fresh, `Tag ${d.d}`).toBeGreaterThanOrEqual(2);
      expect(d.fresh, `Tag ${d.d}`).toBeLessThanOrEqual(5);
    }
    expect(s.karten).toBeGreaterThanOrEqual(40);
    // Die Wörter-Zeit (20 Minuten, 80 % von 25) wird gefüllt, aber nicht überzogen.
    expect(s.min).toBeGreaterThan(15);
    for (const d of x.days) expect(d.min).toBeLessThanOrEqual(22);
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

// „Alltag zuerst“ mit 80 % der Wörter-Zeit für die Alltagswörter (Emrah 28.12.2026): 25 Minuten, 266 gelernte Karten, davon 87 pausiert; ein neues Wort
// kostet am ersten Tag 75 s, eine Wiederholung 25 s, ein Viertel der Alltagswörter kann er schon. Zwei Lernermodelle: `flat` trifft immer 72 %, egal
// wie lange die Pause war (so sah der Verlauf Nov/Dez aus, der ungünstige Fall), `fsrs` vergisst nach der FSRS-Formel. Hier laufen 28 Lerntage; die
// ganzen 60: `SIM_DAYS=60 npx vitest run tests/unit/vocab/backlog.test.ts --silent=false` (rund 80 s). Gemessen über 60 Tage: 79–84 % der Zeit für
// Alltagswörter, 287 (flat) bzw. 337 (fsrs) neue und dazu 74–80 sofort gewusste; der ältere Bestand wartet (bewusst, seine 20 % reichen nicht für alles).
const SIM_DAYS = Number(process.env.SIM_DAYS ?? 28);
describe(`Alltag zuerst über ${SIM_DAYS} Lerntage (Simulation)`, () => {
  const cards = () => {
    let k = 0;
    return seedCards().filter((c) => c === null || ++k <= 266);
  };
  const run = (o: { flat?: number }) => simulateBacklog({ goalMin: 25, seed: 7, days: SIM_DAYS, cards: cards(), hide: 87, alltag: simAlltag(800), knows: 0.25, pace: 0.74, paceNew: 0.83, ...o });
  it.concurrent.each([
    ['flat', { flat: 0.72 }],
    ['fsrs', {}],
  ] as const)('%s: Zeit bleibt im Deckel, vier Fünftel davon für Alltagswörter, ihr Rückstand läuft nicht davon', async (name, o) => {
    const x = await run(o);
    const weeks = (f: (d: (typeof x.days)[number]) => number) => Array.from({ length: Math.ceil(SIM_DAYS / 7) }, (_, i) => x.days.slice(i * 7, i * 7 + 7)).map((ds) => Math.round((10 * ds.reduce((a, d) => a + f(d), 0)) / ds.length) / 10);
    const at = x.days.filter((d) => d.d % 10 === 0 || d.d === 1).map((d) => d.due);
    const out = { minuten: weeks((d) => d.min), alltag: weeks((d) => (100 * d.evMin) / d.min), neu: weeks((d) => d.fresh), gekannt: weeks((d) => d.known), rueckstand: at, davonAlltag: x.days.filter((d) => d.d % 10 === 0 || d.d === 1).map((d) => d.evDue), sekNeu: weeks((d) => d.perNew), sekWdh: weeks((d) => d.perReview), summeNeu: x.days.reduce((a, d) => a + d.fresh, 0), behalten: x.keep };
    console.warn(`ALLTAG-SIM ${name} ${JSON.stringify(out)}`);
    for (const d of x.days) {
      expect(d.min, `Tag ${d.d}`).toBeLessThanOrEqual(21.5);
      expect(d.fresh, `Tag ${d.d}`).toBeGreaterThanOrEqual(2);
      expect(d.fresh, `Tag ${d.d}`).toBeLessThanOrEqual(10);
      expect(d.known, `Tag ${d.d}`).toBeLessThanOrEqual(8);
    }
    // Vom ersten Tag an: so viele neue, wie in die 80 % passen; danach nehmen ihre Wiederholungen den Platz.
    expect(x.days[0]!.fresh).toBeGreaterThanOrEqual(8);
    for (const w of out.alltag) expect(w, JSON.stringify(out)).toBeGreaterThanOrEqual(75);
    expect(Math.min(...out.neu)).toBeGreaterThanOrEqual(name === 'fsrs' ? 4.8 : 4);
    expect(Math.max(...x.days.map((d) => d.evDue)), JSON.stringify(out)).toBeLessThan(name === 'fsrs' ? 10 : 45);
  }, 240_000);
});
