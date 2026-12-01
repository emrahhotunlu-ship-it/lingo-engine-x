import { expect, test, type Page } from '@playwright/test';
import { bootAt } from './fixtures';
import { answerGrammar, grammarKey, nextItem, shownPrompt, skipMiniLesson } from './learnHelpers';

// Satzkorrektur (Emrah 01.12.2026, Option A): Bei einer falschen Satz-Antwort steht sofort „Du / Richtig“ mit markierter Abweichung und – wenn
// der Zielfehler richtig verbessert ist – die Zeile „Den Fehler (… → …) hast du richtig verbessert. Abweichung woanders: …“. Claude prüft die
// Antwort (mistake-why@2, Satzform) von selbst, sobald die KI-Zustimmung in dieser Ansicht steht; vorher über „Claude fragen, warum“.
// Ein Ja („zzok“ in der Testlaufzeit, canned/mistakeWhy.ts) bucht die Antwort über den Weg „Auch richtig“ (fitAlt by ai, pv mistake-why@2).

const solve = grammarKey();
type Fake = { sampleCalls: Array<{ id: string | null; tier: string }>; db: { dump(): Record<string, Record<string, unknown>> } };
const calls = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { __LINGO_FAKE__: Fake }).__LINGO_FAKE__.sampleCalls.map((c) => `${c.id}:${c.tier}`).filter((c) => c.startsWith('mistake-why')));
const allCalls = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as { __LINGO_FAKE__: Fake }).__LINGO_FAKE__.sampleCalls.length);
const dump = (page: Page) => page.evaluate(() => (window as unknown as { __LINGO_FAKE__: Fake }).__LINGO_FAKE__.db.dump());

/** Bis zur nächsten Satzkorrektur (andere Aufgaben werden richtig gelöst); `null`, wenn die Runde vorher endet. */
async function toCorrect(page: Page): Promise<{ prompt: string; answer: string } | null> {
  for (let i = 0; i < 14; i++) {
    const item = page.getByTestId('gr-item');
    await expect(item.or(page.getByTestId('summary')).first()).toBeVisible();
    if (!(await item.isVisible().catch(() => false))) return null;
    if ((await item.getAttribute('data-type')) === 'correct') {
      const prompt = await shownPrompt(page);
      const answer = solve(prompt);
      if (answer) return { prompt, answer };
    }
    await answerGrammar(page, solve);
    await nextItem(page);
    await expect(page.getByTestId('gr-item').getByTestId('result').or(page.getByTestId('summary'))).toHaveCount(0, { timeout: 5000 }).catch(() => undefined);
  }
  return null;
}

/** Zielfehler verbessert (Lösung), aber das letzte Wort ersetzt: die Abweichung liegt woanders. */
const elsewhere = (answer: string, word: string): string => answer.replace(/[A-Za-z’']+([.!?]?)\s*$/, `${word}$1`);

test('Satzkorrektur ohne Zustimmung: Zielfehler verbessert, Abweichung woanders – sofort ohne KI, Claude prüft und erklärt auf Tipp', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await bootAt(page, { name: 'grammarSession', mode: 'topic', topic: 'c1-participle' }, { grammarNew: true });
  await skipMiniLesson(page);

  // 1) Ohne Zustimmung: Rückmeldung sofort, Claude erst auf Tipp.
  const first = await toCorrect(page);
  expect(first, 'eine Satzkorrektur in der Runde').not.toBeNull();
  const given1 = elsewhere(first!.answer, 'zzno');
  const item = page.getByTestId('gr-item');
  await item.getByTestId('correct-input').fill(given1);
  await page.getByTestId('check').click();
  // Keine Leitfrage („Welche Verbform …?“): der Zielfehler ist ja verbessert – die Rückmeldung kommt gleich.
  const card = page.getByTestId('mistake-card');
  await expect(card).toBeVisible();
  await expect(item.locator('[data-testid="hint-line"][data-tone="near"]')).toHaveCount(0);
  await expect(card.getByTestId('mistake-target')).toContainText('hast du richtig verbessert');
  await expect(card.getByTestId('mistake-target')).toContainText('„zzno“ statt');
  // Ohne Claudes Prüfung: der feste Satz zur Musterlösung mit dem Hinweis auf Claude.
  await expect(card.getByTestId('mistake-target')).toContainText('Die Musterlösung sagt hier „');
  await expect(card.getByTestId('mistake-target')).toContainText('frag Claude, ob deine Form auch geht.');
  await expect(item.getByTestId('sentence-diff')).toContainText('zzno');
  await expect(item.getByTestId('diff-given').locator('[data-op="sub"]')).toContainText('zzno');
  // Das Regel-Warum steht weiter darunter.
  await expect(card.getByTestId('mistake-why')).not.toBeEmpty();
  await page.waitForTimeout(300);
  expect(await calls(page)).toEqual([]);
  await card.getByTestId('mistake-ask').click();
  await expect(card.getByTestId('mistake-ai')).toContainText('zzno');
  expect(await calls(page)).toEqual(['mistake-why:quick']);
  // Claudes Nein: aus „unsicher“ wird „falsch“; der Hinweis „frag Claude“ entfällt, „Kommt morgen wieder“ nicht (kein Fehlersatz).
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-verdict', 'wrong');
  await expect(card.getByTestId('mistake-target')).not.toContainText('frag Claude');
  await expect(card.getByTestId('mistake-ask')).toHaveCount(0);
  // „Satz nochmal tippen“: freiwillig, ohne Leitfrage, zählt nicht.
  await card.getByTestId('mistake-retype').click();
  await item.getByTestId('copy-input').fill(first!.answer.toLowerCase().replace(/[.,]/g, ''));
  await expect(item.getByTestId('copy-ok')).toBeVisible();
  // Gebucht ohne Fehlersatz zum Zielfehler (Abweichung woanders, kein Ja von Claude).
  await nextItem(page);
  await expect.poll(async () => ((await dump(page))['grammar/c1-participle']?.seen as string[] | undefined)?.length ?? 0).toBeGreaterThan(0);
  const errs = ((await dump(page))['grammar/c1-participle']?.errors ?? []) as Array<{ q?: string }>;
  expect(errs.map((e) => e.q)).not.toContain(first!.prompt);
  expect(errors).toEqual([]);
});

// Sicher im Thema (p > 0,7): die Runde wünscht sich Satzkorrekturen (`wantTypes`), davor Schlüsselwort-Lücken.
const SURE = { id: 'c1-participle', p: 0.85, n: 20, c: 17, last: Date.parse('2026-09-18T10:00:00+02:00'), hist: [{ d: '2026-09-10', p: 0.8 }], recent: [1, 1, 1], seen: [], seenText: [], errors: [] };

test('Satzkorrektur mit Zustimmung: Claude prüft von selbst, ein Ja zählt als „Auch richtig“ (fitAlt by ai, mistake-why@2)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await bootAt(page, { name: 'grammarSession', mode: 'topic', topic: 'c1-participle' }, { grammarNew: true, fake: { patch: { 'grammar/c1-participle': SURE } } });
  await skipMiniLesson(page);
  // Zustimmung in dieser Ansicht: eine erste Antwort von Claude (Lücke falsch → Claude auf Tipp).
  let consent = false;
  for (let i = 0; i < 8 && !consent; i++) {
    const item = page.getByTestId('gr-item');
    await expect(item).toBeVisible();
    const type = (await item.getAttribute('data-type')) ?? '';
    if (type === 'gap' || type === 'kwt' || (type === 'transform' && !(await item.getByTestId('correct-input').count()))) {
      await answerGrammar(page, solve, { given: 'zzz' });
      // Je nach Urteil „Claude fragen, warum“ (Fehler-Karte) oder „Claude fragen“ (unsicher): beides ist ein Nutzeraufruf.
      await page.getByTestId('mistake-ask').or(page.getByTestId('ask-claude')).first().click();
      await expect.poll(() => allCalls(page)).toBeGreaterThan(0);
      // Erst die Antwort von Claude setzt die Zustimmung dieser Ansicht.
      await expect(page.getByTestId('mistake-ai').or(page.getByTestId('ai-msg')).or(page.locator('[data-testid="verdict"][data-verdict="ok"]')).first()).toBeVisible();
      consent = true;
    } else await answerGrammar(page, solve);
    await nextItem(page);
  }
  expect(consent, 'eine Lückenaufgabe vor der Satzkorrektur').toBe(true);
  const n0 = (await calls(page)).length;
  const second = await toCorrect(page);
  expect(second, 'eine Satzkorrektur in der Runde').not.toBeNull();
  const item = page.getByTestId('gr-item');
  await item.getByTestId('correct-input').fill(elsewhere(second!.answer, 'zzok'));
  await page.getByTestId('check').click();
  const verdict = page.getByTestId('verdict');
  await expect(verdict).toHaveAttribute('data-verdict', 'ok');
  await expect(verdict).toContainText('Auch richtig');
  expect((await calls(page)).length).toBe(n0 + 1);
  await expect(page.getByTestId('mistake-card')).toHaveCount(0);
  // Ziel getroffen: voll richtig, ohne „Als richtig werten“.
  await expect(page.getByTestId('counts')).toHaveCount(0);
  const c0 = Number((await dump(page))['grammar/c1-participle']?.c ?? 0);
  await nextItem(page);
  await expect.poll(async () => JSON.stringify((await dump(page))['grammar/c1-participle']?.fitAlt ?? {})).toContain('zzok');
  expect(Number((await dump(page))['grammar/c1-participle']?.c)).toBe(c0 + 1);
  const fa = JSON.stringify((await dump(page))['grammar/c1-participle']?.fitAlt);
  expect(fa).toContain('"by":"ai"');
  expect(fa).toContain('mistake-why@2');
  expect(errors).toEqual([]);
});
