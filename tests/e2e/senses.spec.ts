import { expect, test, type Page } from '@playwright/test';
import { boot, bootAt, layoutProblems, MIGRATED, openTab, SEED_EVENING, screen } from './fixtures';
import { dump } from './trainerHelpers';

// Mehrere Bedeutungen je Wort (Emrah 30.11.2026, docs/umbau/vokabeln/bedeutungen.md): beim Hinzufügen legt die App im Hintergrund die zweite
// Bedeutung als eigene Karte an (sie wartet, bis die erste sitzt; die Wortseite zeigt beide), und die Wiederholung fragt gelegentlich
// „Welche Bedeutung ist hier gemeint?“ (Auswahl, Warum auch bei richtig, gebucht als Bedeutung). Nur erfundene Daten.

type Doc = Record<string, unknown>;
const NOW = Date.parse(SEED_EVENING);
const D = 86_400_000;

const base = (): Record<string, Doc> => ({
  'app/schema': { ...MIGRATED['app/schema'], vocabModule: { v: 1, t: NOW - 3_600_000, state: 'done' } },
  'app/profile': { vcfg: { min: 15, ret: 0.9, mod: 1 } },
});

/** Eingeführtes Lexem: Stufe `lv`, Verstehen fällig (`uDue`), Benutzen in 20 Tagen; `uN` bisherige Verstehen-Abfragen. */
function lexAt(lv: number, o: { uDue: number; uN: number; sense?: string | null; h?: Record<string, [number, number]> }): Doc {
  const t = NOW - 30 * D;
  const day = new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const fs = { s: 12, d: 3, st: 2, reps: 4, lapses: 0, last: t, sd: 5, ls: 0 };
  return {
    v: 1,
    k: 'w',
    of: null,
    core: null,
    sense: o.sense ?? null,
    lv,
    u: { due: o.uDue, ...fs },
    b: { due: NOW + 20 * D, ...fs },
    day: null,
    dayU: null,
    step: null,
    ev: { f: [day, day, day], o: 0, s: 0 },
    sn: [['a', day]],
    gr: null,
    reg: null,
    pri: 'core',
    lc: 0,
    pair: null,
    mv: 0,
    sync: NOW,
    mig: null,
    intro: day,
    fq: { l: 'gap', c: 0, h: o.h ?? { meaning: [o.uN, o.uN] }, nb: 0, ak: null, ew: [] },
  };
}

const startRound = async (page: Page) => {
  const go = page.getByTestId('vm-start-go');
  await expect(go.or(page.getByTestId('vm-sense')).first()).toBeVisible();
  if (await go.isVisible()) await go.click();
};

test.describe('Handy 390', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('Hinzufügen (Übersetzer): zweite Bedeutung als eigene Karte, wartet auf die erste; Wortseite zeigt beide', async ({ page }) => {
    const { errors, external } = await boot(page, { fake: { patch: base() } });
    await screen(page, 'today');
    await page.getByTestId('open-companion').tap();
    await page.getByTestId('companion-tab-translate').tap();
    await page.getByTestId('tr-input').fill('Wir müssen das Budget freigeben');
    await page.getByTestId('tr-go').tap();
    const main = page.getByTestId('tr-main');
    await expect(main).toContainText('We need to approve the budget.');
    await main.locator('button.lx-word', { hasText: 'approve' }).tap();
    await page.getByTestId('lk-save').tap();
    await expect.poll(async () => (await dump(page))['vocab/approve~2']?.sw, { timeout: 15_000 }).toBe('vocab/approve');
    const d = await dump(page);
    expect(d['vocab/approve~2']).toMatchObject({ word: 'approve', de: 'Anziehungskraft, Reiz', state: 'new', origin: { ref: 'word-senses@1' } });
    expect((d['vocab/approve~2']!.lex as Doc).sense).toBe('vocab/approve');
    expect(d['vocab/approve']).toMatchObject({ src: 'translate', sns: { pv: 'word-senses@1', n: 2 } });
    const calls = await page.evaluate(() => (window as unknown as { __LINGO_FAKE__: { sampleCalls: { id: string | null; tier: string; cache?: unknown }[] } }).__LINGO_FAKE__.sampleCalls.filter((c) => c.id === 'word-senses'));
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ tier: 'default' });
    expect(calls[0]!.cache ?? false).toBeFalsy();

    // Wortseite der zweiten Bedeutung: beide Bedeutungen, die zweite wartet auf die erste.
    await page.keyboard.press('Escape');
    await openTab(page, 'vocab');
    await page.getByTestId('vocab-search').fill('approve');
    // Beide Bedeutungen stehen in der Liste, jede mit ihrer Bedeutung.
    await expect(page.getByTestId('vw-word').filter({ hasText: 'approve' })).toHaveCount(2);
    await page.locator('[data-testid="vw-word"][data-path="vocab/approve~2"]').tap();
    await screen(page, 'vword');
    const items = page.getByTestId('vw-sense-item');
    await expect(items).toHaveCount(2);
    await expect(items.nth(1)).toHaveAttribute('data-wait', 'vocab/approve');
    await expect(items.nth(1)).toContainText('diese Karte');
    await expect(items.nth(0)).toContainText('noch nicht gelernt');
    expect(await layoutProblems(page)).toEqual([]);
    await page.getByTestId('vw-sense-link').tap();
    await expect(page.getByTestId('vword')).toHaveAttribute('data-path', 'vocab/approve');
    await expect(page.getByTestId('vw-sense-item').nth(1)).toContainText('kommt, sobald');
    expect(errors).toEqual([]);
    expect(external).toEqual([]);
  });

  test('Wiederholung: „Welche Bedeutung ist hier gemeint?“ – Satz mit dem Wort, Auswahl, Warum bei richtig, gebucht als Bedeutung', async ({ page }) => {
    // Keine neuen Wörter heute (sonst stünden Einführungen vor der Wiederholung): nur die fällige Abfrage von „appeal“.
    const patch = {
      ...base(),
      'app/profile': { vcfg: { min: 15, ret: 0.9, mod: 1 }, newPerDay: 0 },
      'vocab/appeal': {
        id: 'appeal',
        word: 'appeal',
        de: 'Berufung',
        def: 'a formal request to a court to change a decision',
        pos: 'noun',
        ex: 'The company filed an [appeal] against the court decision.',
        state: 'learning',
        // Zwei Verstehen-Abfragen bisher (je eine gehört); „Bedeutung lesen“ ist die schwächste Form → die dritte ist der Platz der Auswahl.
        lex: lexAt(5, { uDue: NOW - D, uN: 2, h: { meaning: [0, 0], tone_mean: [1, 1], listen: [1, 1] } }),
      },
      'vocab/appeal~2': {
        id: 'appeal~2',
        word: 'appeal',
        de: 'Reiz, Anziehungskraft',
        def: 'the quality that makes something attractive',
        pos: 'noun',
        ex: 'The [appeal] of the new office is the rooftop terrace.',
        sw: 'vocab/appeal',
        state: 'learning',
        lex: lexAt(4, { uDue: NOW + 9 * D, uN: 0, sense: 'vocab/appeal' }),
      },
    };
    const { errors } = await bootAt(page, { name: 'vlearn', kind: 'pflicht' }, { migrated: false, fake: { patch } });
    await screen(page, 'vlearn');
    await startRound(page);
    const card = page.getByTestId('vm-sense');
    await expect(card).toBeVisible();
    await expect(page.getByText('Welche Bedeutung ist hier gemeint?')).toBeVisible();
    await expect(page.getByTestId('vm-sense-sentence')).toContainText('appeal');
    const opts = page.getByTestId('vm-sense-choices').getByRole('button');
    await expect(opts).toHaveCount(2);
    expect(await layoutProblems(page)).toEqual([]);
    // Antwort eine Minute nach dem Start (der Stand im Lexem gilt sonst als schon gebucht: gleiche Zeit wie `sync`).
    await page.clock.setFixedTime(new Date(NOW + 60_000));
    await opts.filter({ hasText: 'Berufung' }).tap();
    await expect(card).toHaveAttribute('data-state', 'ok');
    await expect(page.getByTestId('vm-why')).toContainText('Hier heißt „appeal“ „Berufung“');
    await expect(page.getByTestId('vm-why')).toContainText('Die andere Bedeutung („Reiz, Anziehungskraft“) passt nicht');
    await expect(page.getByTestId('vm-sense-def').locator('[lang="en"]')).toHaveText('a formal request to a court to change a decision');
    expect(await layoutProblems(page)).toEqual([]);
    await page.getByTestId('vm-next').tap();
    // Die Auswahl zählt nicht in h.meaning; sie steht als letzte Form „choice“ (nie zweimal in Folge).
    await expect.poll(async () => (((await dump(page))['vocab/appeal']?.lex as Doc | undefined)?.fq as Doc | undefined)?.l).toBe('choice');
    const d = await dump(page);
    const tuples = Object.entries(d)
      .filter(([p]) => p.startsWith('vlog/'))
      .flatMap(([, v]) => Object.values((v.e as Doc) ?? {})) as unknown[][];
    const t = tuples.find((x) => x[1] === 'vocab/appeal')!;
    expect(t[3]).toBe('meaning');
    expect((t[11] as number) & 256).toBe(256);
    expect(errors).toEqual([]);
  });
});
