import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { bootAt, layoutProblems, screen, type Lang, type Theme } from './fixtures';
import { dumpDb } from './diagnoseHelpers';
import { lex, NOW, reviewPatch, type Doc } from './wochenrueckblickHelpers';

// Paket O6 „Mein Stand“: Hauptzahl mit Kurve und Wörtern dahinter, Wochenziel, Weg zu C1. Erfundene Daten: vier sichere Wörter, eins vergessen.

const open = async (page: Page, o: { theme?: Theme; lang?: Lang; patch?: Record<string, Doc> } = {}) => {
  const { patch, ...rest } = o;
  const b = await bootAt(page, { name: 'overview' }, { now: NOW, ...rest, fake: { capabilities: { sample: false }, patch: { ...reviewPatch(), ...(patch ?? {}) } } });
  await screen(page, 'overview');
  await expect(page.getByTestId('stand-words')).toHaveAttribute('data-delta', /\d/);
  return b;
};

for (const [name, width, height] of [
  ['Duo außen', 375, 812],
  ['Duo innen', 834, 1112],
  ['Laptop', 1440, 900],
  ['40 Zoll', 2560, 1440],
] as const) {
  test(`Mein Stand ohne Überlauf, axe 0 · ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const [theme, lang] of [['light', 'de'], ['dim', 'en'], ['dark', 'de']] as const) {
      const p = await page.context().newPage();
      await p.setViewportSize({ width, height });
      const { errors, external } = await open(p, { theme, lang });
      expect(await layoutProblems(p), `${theme} ${lang}`).toEqual([]);
      await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
      const res = await new AxeBuilder({ page: p }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), `${theme} ${lang}`).toEqual([]);
      expect(errors).toEqual([]);
      expect(external).toEqual([]);
      await p.close();
    }
  });
}

test.describe('Handy', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('Hauptzahl = Länge der Liste, Veränderung und Vergessenes mit Namen, Wort öffnet die Wortseite', async ({ page }) => {
    await open(page);
    const card = page.getByTestId('stand-words');
    await expect(card).toHaveAttribute('data-safe', '4');
    // 21.09. gegen 14.09.: vier dazu, eins vergessen.
    await expect(card).toHaveAttribute('data-delta', '3');
    await expect(page.getByTestId('stand-trend')).toContainText('4 dazu, 1 zum Auffrischen');
    await expect(page.getByTestId('stand-forgot')).toContainText('overcome');
    await expect(page.getByTestId('word-curve')).toHaveAttribute('data-to', '4');
    await page.getByTestId('stand-open-words').click();
    const sheet = page.getByTestId('stand-words-sheet');
    await expect(sheet.getByTestId('stand-list-count')).toHaveText('4 Wörter');
    await expect(sheet.getByTestId('stand-list-new').getByTestId('stand-word')).toHaveCount(4);
    await expect(sheet.getByTestId('stand-list-lost').getByTestId('stand-word')).toHaveCount(1);
    await sheet.getByTestId('stand-word').first().click();
    await screen(page, 'vword');
  });

  test('ganze Liste statt Beispiele: 30 sichere Wörter sind 30 Zeilen', async ({ page }) => {
    const many = Object.fromEntries(Array.from({ length: 26 }, (_, i) => [`vocab/zz-${i}`, { word: `sample${i}`, de: `Beispiel ${i}`, ex: `This is sample${i} here.`, lex: lex(5) }]));
    await open(page, { patch: many });
    await expect(page.getByTestId('stand-words')).toHaveAttribute('data-safe', '30');
    await page.getByTestId('stand-open-words').click();
    await expect(page.getByTestId('stand-list-count')).toHaveText('30 Wörter');
    await expect(page.locator('[data-testid="stand-list-new"] [data-testid="stand-word"], [data-testid="stand-list-rest"] [data-testid="stand-word"]')).toHaveCount(30);
  });

  test('Wochenziel ändern: nur `wz` wird geschrieben, die Anzeige folgt', async ({ page }) => {
    await open(page);
    await expect(page.getByTestId('stand-week')).toHaveAttribute('data-goal', '5');
    await page.getByTestId('stand-week-set').click();
    await page.getByTestId('stand-week-4').click();
    await expect(page.getByTestId('stand-week')).toHaveAttribute('data-goal', '4');
    await expect.poll(async () => (await dumpDb(page))['app/profile']?.wz).toBe(4);
  });

  test('„Als Nächstes“ führt je Baustein zum genannten Ziel', async ({ page }) => {
    await open(page);
    const next = (id: string) => page.locator(`[data-testid="path-block"][data-id="${id}"]`).getByTestId('path-next');
    for (const [id, target] of [['grammar', 'grammarSession'], ['phrases', 'vword'], ['writing', 'apply']] as const) {
      if ((await next(id).count()) === 0) continue;
      await next(id).click();
      await screen(page, target);
      await page.goto('about:blank');
      await open(page);
    }
  });

  test('Heute und Mein Stand nennen dieselbe Zahl', async ({ page }) => {
    await open(page);
    await page.getByTestId('tab-today').click();
    await screen(page, 'today');
    await expect(page.getByTestId('today-stand-words')).toHaveAttribute('data-fest', '4');
  });
});
