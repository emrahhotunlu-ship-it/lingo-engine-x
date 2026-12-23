import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { bootAt, layoutProblems, type Lang, type Theme } from './fixtures';
import { dumpDb } from './diagnoseHelpers';
import { FLAGS, NOW, openReview, reviewPatch, type Doc } from './wochenrueckblickHelpers';

// Wochenrückblick (Paket O6, davor P50): höchstens fünf feste Sätze ohne KI, alle neu sicheren Wörter, neu sichere Muster, EINE Karte „Für deine Lehrkraft“
// (Kapitel-Notiz zuerst, dann der Wochentext in reinem Englisch), Fokus für die Woche (wirkt erst ab dem nächsten Plan), Einsatz-Satz.
// Stichtag: Montag 21.09.2026 10:00 (der Rückblick gilt der Woche 14.–20.09., KW 38; die Wahl zählt für KW 39).

async function axe(page: Page): Promise<string[]> {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  await page.waitForTimeout(250);
  const res = await new AxeBuilder({ page }).include('[data-testid="weekly-page"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

const profileOf = async (page: Page): Promise<Doc> => (await dumpDb(page))['app/profile'] ?? {};

for (const [label, width, height] of [
  ['Handy 390', 390, 844],
  ['Laptop', 1440, 900],
] as const) {
  test.describe(label, () => {
    test.use({ viewport: { width, height }, hasTouch: width < 600 });

    for (const theme of ['dark', 'dim', 'light'] as Theme[]) {
      for (const lang of ['de', 'en'] as Lang[]) {
        test(`Rückblick: Sätze, Wörter, Muster, Lehrer, Fokus, Einsatz · axe 0 · ${theme} · ${lang}`, async ({ page }) => {
          const { errors, external } = await openReview(page, { theme, lang });
          expect(await page.getByTestId('wk-line').evaluateAll((els) => els.map((e) => e.getAttribute('data-id')))).toEqual(['days', 'words', 'sentence', 'tough', 'plan']);
          await expect(page.getByTestId('wk-line').nth(2)).toContainText('we will have finished the rollout');
          await expect(page.getByTestId('wk-line').nth(3)).toContainText('annoy');
          // Alle vier neu sicheren Wörter stehen da, nicht nur Beispiele.
          await expect(page.getByTestId('wk-names').getByTestId('wk-name')).toHaveCount(4);
          await expect(page.getByTestId('wk-lost').getByTestId('wk-name')).toContainText(['overcome']);
          await expect(page.getByTestId('wk-name').filter({ hasText: 'on the same page' })).toHaveAttribute('data-path', 'chunk/zz-page');
          await expect(page.getByTestId('wk-pattern')).toHaveCount(1);
          await expect(page.getByTestId('wk-pattern')).toHaveAttribute('data-pat', 'art.definite');
          // EINE Karte für den Lehrer, die erste Zeile ist die Kapitel-Notiz.
          await page.getByTestId('wk-teacher-open').click();
          await expect(page.getByTestId('wk-teacher')).toHaveCount(1);
          const textarea = page.getByTestId('wk-teacher').locator('textarea');
          const value = await textarea.inputValue();
          expect(value.split('\n')[0]).toMatch(/^This month I'm working on /);
          expect(value).toContain('This week I worked on');
          expect(value).toContain('Words and phrases I can now recall reliably:');
          expect(value).not.toMatch(/[äöüÄÖÜß]|verfehl|!/i);
          await expect(page.getByTestId('wk-focus-opt')).toHaveCount(3);
          await expect(page.getByTestId('wk-use')).toBeVisible();
          expect(await layoutProblems(page)).toEqual([]);
          expect(await axe(page)).toEqual([]);
          expect(errors).toEqual([]);
          expect(external).toEqual([]);
        });
      }
    }
  });
}

test.describe('Handy 390: Verhalten', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('Fokus wählen: gespeichert in app/profile.wf für KW 39, der gespeicherte Plan von heute bleibt unverändert; zurück auf „Die App entscheidet“', async ({ page }) => {
    await openReview(page);
    // Der Plan von heute wird beim Start gespeichert; erst danach ist „vorher“ der eingefrorene Stand.
    await expect.poll(async () => ((await profileOf(page)).plan as { d?: string } | undefined)?.d).toBe('2026-09-21');
    await page.waitForTimeout(800);
    const before = await profileOf(page);
    await expect(page.getByTestId('wk-focus-opt').first()).toHaveAttribute('data-value', /.+/);
    const opts = await page.getByTestId('wk-focus-opt').evaluateAll((els) => els.map((e) => e.getAttribute('data-value') ?? ''));
    expect(opts.at(-1)).toBe('');
    const target = opts[0] as string;
    await page.getByTestId('wk-focus-opt').first().click();
    await expect(page.getByTestId('wk-focus-status')).toHaveAttribute('data-state', 'saved');
    await expect(page.getByTestId('wk-focus-opt').first()).toHaveAttribute('data-on', '1');
    const after = await profileOf(page);
    const wf = after.wf as Array<{ w: string; a: string; t: number }>;
    expect(wf).toHaveLength(1);
    expect(wf[0]).toMatchObject({ w: '2026-W39', a: target });
    expect(wf[0]?.t).toBeGreaterThan(0);
    // Nur `wf` kam dazu: der gespeicherte Plan von heute ist unverändert (Eintrag für Eintrag gleich), kein anderes Feld ist neu.
    expect(after.plan).toEqual(before.plan);
    expect(Object.keys(after).sort()).toEqual([...Object.keys(before), 'wf'].sort());
    // Zurück auf „Die App entscheidet“.
    await page.getByTestId('wk-focus-opt').last().click();
    await expect(page.getByTestId('wk-focus-opt').last()).toHaveAttribute('data-on', '1');
    await expect.poll(async () => ((await profileOf(page)).wf as Array<{ a: string }>)[0]?.a).toBe('');
    expect(((await profileOf(page)).wf as unknown[]).length).toBe(1);
  });

  test('Sonntag: der Fokus gilt für die kommende Woche, der Titel sagt es; montags der normale Titel', async ({ page }) => {
    await openReview(page, { now: '2026-09-20T21:00:00+02:00' });
    await expect(page.getByTestId('wk-focus')).toContainText('Fokus für nächste Woche');
    const monday = await page.context().newPage();
    await monday.setViewportSize({ width: 390, height: 844 });
    await openReview(monday);
    await expect(monday.getByTestId('wk-focus')).toContainText('Fokus für diese Woche');
  });

  test('Rückblick fragt nie Claude, auch mit sample', async ({ page }) => {
    await openReview(page);
    await expect(page.getByTestId('wk-review')).toBeVisible();
    await page.waitForTimeout(500);
    const n = await page.evaluate(() => (window as unknown as { __LINGO_FAKE__: { sampleCalls: Array<{ id: string | null }> } }).__LINGO_FAKE__.sampleCalls.filter((c) => c.id === 'weekly-report').length);
    expect(n).toBe(0);
  });

  test('Das Wort „verfehlt“ und Ausrufezeichen kommen auf der ganzen Seite nie vor (DE und EN)', async ({ page }) => {
    for (const lang of ['de', 'en'] as Lang[]) {
      await openReview(page, { lang });
      await page.getByTestId('wk-teacher-open').click();
      const text = await page.getByTestId('weekly-page').innerText();
      const area = await page.getByTestId('wk-teacher').locator('textarea').inputValue();
      expect(`${text}\n${area}`).not.toMatch(/verfehl|!/i);
      await page.reload();
    }
  });

  test('ohne Verlauf nur, was belegt ist; ohne alles ein ruhiger Satz', async ({ page }) => {
    await openReview(page, { bare: true, fake: { seed: 'empty' } });
    await expect(page.getByTestId('wk-line')).toHaveCount(1);
    await expect(page.getByTestId('wk-line')).toHaveText('Diese Woche war frei.');
  });

  test('Fortschritt › Diese Woche hat die Zeile „Wochenrückblick“, die die Seite öffnet; ohne Schalter bleibt der alte Bericht', async ({ page }) => {
    await bootAt(page, { name: 'overview' }, { now: NOW, localStorage: FLAGS, fake: { patch: reviewPatch() } });
    await page.getByTestId('wk-entry').click();
    await expect(page.getByTestId('wk3')).toBeVisible();
    const off = await page.context().newPage();
    await off.setViewportSize({ width: 390, height: 844 });
    await bootAt(off, { name: 'weekly' }, { now: NOW, localStorage: { 'lx:flags': '{"weekly3":false}' }, fake: { patch: reviewPatch() } });
    await expect(off.getByTestId('weekly')).toBeVisible();
    await expect(off.getByTestId('wk3')).toHaveCount(0);
  });

  test('Montag auf Heute: das Band führt in den neuen Rückblick', async ({ page }) => {
    await bootAt(page, { name: 'today' }, { now: NOW, localStorage: FLAGS, fake: { patch: reviewPatch() } });
    await expect(page.getByTestId('weekly-band')).toBeVisible();
    await page.getByTestId('weekly-band-open').click();
    await expect(page.getByTestId('wk3')).toHaveAttribute('data-state', 'ready');
  });
});
