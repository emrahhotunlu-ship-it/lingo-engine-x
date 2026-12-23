import { expect, test, type Page } from '@playwright/test';
import { boot, openTab, screen, type BootOptions } from './fixtures';
import { dump } from './trainerHelpers';

// Nach der Stunde (Offensive O5): Notizen, Arbeitsblatt oder Mitschrift einfügen → EINE Runde mit echten Aufgaben. Wörter werden Karten,
// Korrekturen Fehlersätze, geübte Aufgaben bleiben erledigt, frühere Stunden lassen sich weiterüben.

type Doc = Record<string, unknown>;

async function openPage(page: Page, opts: BootOptions = {}): Promise<{ errors: string[] }> {
  const { errors } = await boot(page, { migrated: true, ...opts });
  await screen(page, 'today');
  await openTab(page, 'vocab');
  await page.getByTestId('vocab-add').click();
  await page.getByTestId('add-teacher-feedback').click();
  await expect(page.getByTestId('teacher-feedback')).toBeVisible();
  return { errors };
}
const send = async (page: Page, text: string) => {
  await page.getByTestId('tf-input').fill(text);
  await page.getByTestId('tf-go').click();
  await expect(page.getByTestId('ls-card')).toBeVisible();
};
const lessons = async (page: Page): Promise<Doc[]> => Object.entries(await dump(page)).filter(([k]) => k.startsWith('teacher/')).flatMap(([, d]) => (d as { items: Doc[] }).items);
const teacherWords = async (page: Page): Promise<unknown[]> => Object.entries(await dump(page)).filter(([k, d]) => k.startsWith('vocab/') && (d).src === 'teacher').map(([, d]) => (d).word);

test('Notizen → Runde: Korrektur, Wendung, eigene Antwort; Karten und Fehlersätze sind gespeichert', async ({ page }) => {
  const { errors } = await openPage(page);
  await send(page, 'Teacher: "depend of" -> depend on. New phrase: would rather.');
  await expect(page.getByTestId('ls-parts')).toContainText('1 Korrektur');
  await page.getByTestId('ls-start').click();
  await expect(page.getByTestId('lesson-round')).toBeVisible();

  // Speichern läuft im Hintergrund: Karte (Stapel „Lehrer“) und Fehlersatz.
  await expect.poll(() => teacherWords(page)).toEqual(['would rather']);
  await expect.poll(async () => ((await dump(page))['app/repair']?.items as Doc[] | undefined)?.some((r) => r.src === 'teacher')).toBe(true);

  // 1. Korrektur: den eigenen Satz verbessern (Laptop: Satzfeld, vorbefüllt).
  await expect(page.getByTestId('lesson-round')).toHaveAttribute('data-kind', 'fix');
  await page.getByTestId('repair-input').fill('It depends on the budget.');
  await page.getByTestId('repair-check').click();
  await page.getByTestId('repair-next').click();

  // 2. Wendung in der Lücke, erst falsch.
  await expect(page.getByTestId('ls-gap')).toHaveAttribute('data-src', 'word');
  await page.getByTestId('ls-dontknow').click();
  await expect(page.getByTestId('ls-gap')).toHaveAttribute('data-state', 'dontKnow');
  await page.getByTestId('ls-next').click();

  // Grammatik zum Thema (nur geprüfter Bestand, schon begonnene Themen), dann die eigene Antwort.
  const round = page.getByTestId('lesson-round');
  for (let i = 0; i < 3 && (await round.getAttribute('data-kind')) === 'gram'; i++) {
    await page.getByTestId('dont-know').click();
    await page.getByTestId('next').click();
  }
  await expect(page.getByTestId('ls-own')).toBeVisible();
  await page.getByTestId('ls-own-input').fill('I would rather to work from home.');
  await page.getByTestId('ls-check').click();
  await expect(page.getByTestId('ls-own')).toHaveAttribute('data-state', 'near');
  await page.getByTestId('ls-next').click();

  // Die falsche Lücke kommt einmal wieder; richtig zählt jetzt nicht als gekonnt (die Lösung stand gerade da).
  await expect(page.getByTestId('ls-gap')).toBeVisible();
  await page.keyboard.type('would rather');
  await page.getByTestId('ls-check').click();
  await expect(page.getByTestId('ls-gap')).toHaveAttribute('data-state', 'ok');
  await page.getByTestId('ls-next').click();
  await expect(page.getByTestId('ls-end')).toBeVisible();

  await expect.poll(async () => (await lessons(page))[0]?.done).toMatchObject({ sw: 1, sr: 1, c0: 1, w0: 0, o0: 1 });
  await page.getByTestId('session-end-next').click();
  await expect(page.getByTestId('ls-card')).toHaveAttribute('data-open', '1');
  expect(errors).toEqual([]);
});

test('Arbeitsblatt: die Lücken der Lehrkraft werden Aufgaben, nichts Erfundenes; Verlassen und Weiterüben', async ({ page }) => {
  const { errors } = await openPage(page);
  await send(page, 'zzsheet Exercise 1\nThe team managed to ______ a practical solution.\nWe plan to ______ the new system in May.\nAnswer key: come up with, roll out');
  await expect(page.getByTestId('ls-card')).toHaveAttribute('data-open', '2');
  await page.getByTestId('ls-start').click();
  await expect(page.getByTestId('ls-gap')).toHaveAttribute('data-src', 'exercise');
  await expect(page.getByTestId('ls-gap')).toContainText('sich ausdenken');
  await page.getByTestId('ls-tip').click();
  await expect(page.getByTestId('ls-gap')).toContainText('c… u… w…');
  await page.keyboard.type('come up with');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('ls-gap')).toHaveAttribute('data-state', 'ok');
  await expect.poll(async () => (await lessons(page))[0]?.done).toMatchObject({ g0: 1 });
  await page.getByTestId('ls-close').click();

  // Zurück auf der Stunde: nur noch eine Aufgabe offen; auch nach dem Neuladen aus der Datenbank (Liste „Letzte Stunden“).
  await expect(page.getByTestId('ls-card')).toHaveAttribute('data-open', '1');
  await page.getByTestId('ls-new').click();
  await expect(page.getByTestId('ls-item')).toHaveAttribute('data-open', '1');
  await page.getByTestId('ls-item').click();
  await page.getByTestId('ls-start').click();
  await expect(page.getByTestId('ls-gap')).toHaveAttribute('data-id', 'g1');
  expect(errors).toEqual([]);
});

test('„Verstehe ich nicht“ bei einer Grammatik-Aufgabe zählt am Ende der Runde nicht als Fehler (Nahtstelle 23.12.2026)', async ({ page }) => {
  const item = { id: 'tf-g1', t: Date.parse('2026-09-10T10:00:00Z'), lang: 'de', raw: 'x', title: 'Stunde G', summary: '', corrections: [], words: [{ en: 'phase out', de: 'auslaufen lassen', pos: 'verb', ex: 'We will phase out the old version.', fromLesson: true }], tasks: [], topics: ['conditionals'] };
  const { errors } = await openPage(page, { fake: { patch: { 'teacher/2026-09': { v: 1, items: [item] } } } });
  await page.getByTestId('ls-item').first().click();
  await page.getByTestId('ls-start').click();
  const round = page.getByTestId('lesson-round');
  await expect(page.getByTestId('ls-gap')).toBeVisible();
  await page.keyboard.type('phase out');
  await page.getByTestId('ls-check').click();
  await page.getByTestId('ls-next').click();
  let grams = 0;
  await expect(round).toHaveAttribute('data-kind', 'gram');
  for (; (await round.getAttribute('data-kind')) === 'gram'; grams++) {
    const card = await page.getByTestId('exercise').getAttribute('data-card');
    if (grams === 0) {
      await page.getByTestId('gu-open').click();
      await expect(page.getByTestId('gu-note')).toContainText('nicht als Fehler');
      await page.getByTestId('gu-back').click();
    }
    await page.getByTestId('dont-know').click();
    await page.getByTestId('next').click();
    await expect.poll(async () => (await page.getByTestId('ls-end').count()) > 0 || (await page.getByTestId('exercise').first().getAttribute('data-card').catch(() => card)) !== card).toBe(true);
  }
  expect(grams).toBeGreaterThan(1);
  // Lücke richtig, die nicht verstandene Aufgabe fehlt, die übrigen zählen als falsch.
  await expect(page.getByTestId('session-end')).toHaveAttribute('data-total', String(grams));
  await expect(page.getByTestId('session-end')).toHaveAttribute('data-right', '1');
  expect(errors).toEqual([]);
});

const TALK = ['Speaker 1: Hi, how was your week?', 'Speaker 2: Good. We work with this customer since three years.', 'Speaker 1: You have worked with them for three years.', 'Speaker 2: Yes. It makes no sense to pay for a software and nobody uses it.', 'Speaker 1: Good point.', 'Speaker 2: Thank you.'].join('\n');

test('Mitschrift: fragt, wer Emrah ist, zeigt nur belegte Aussagen und speichert den Wortlaut nicht', async ({ page }) => {
  const { errors } = await openPage(page);
  await page.getByTestId('tf-input').fill(TALK);
  await expect(page.getByTestId('tf-talk')).toBeVisible();
  await expect(page.getByTestId('tf-go')).toBeDisabled();
  await page.getByTestId('tf-speaker').filter({ hasText: 'We work with this customer' }).or(page.getByTestId('tf-speaker').filter({ hasText: 'Speaker 2' })).first().click();
  await page.getByTestId('tf-go').click();
  await expect(page.getByTestId('ls-talk')).toBeVisible();
  await expect(page.getByTestId('ls-share')).toContainText('63 %');
  await expect(page.getByTestId('ls-talk')).toContainText('since three years');
  await expect(page.getByTestId('teacher-feedback')).not.toContainText('I never said this');
  // Gespeichert wird im Hintergrund, die Karte steht schon vorher da.
  await expect.poll(async () => (await lessons(page)).length).toBe(1);
  const l = (await lessons(page))[0]!;
  expect(l.raw).toBe('');
  expect(JSON.stringify(l)).not.toContain('Good point');
  expect(errors).toEqual([]);
});

test('Frühere Stunden (alte Einträge ohne Aufgaben) lassen sich üben; wiederkehrender Fehler wird genannt', async ({ page }) => {
  const old = (id: string, t: string, title: string) => ({
    id,
    t: Date.parse(t),
    lang: 'de',
    raw: 'x',
    title,
    summary: '',
    corrections: [{ wrong: 'That depends of you.', right: 'That depends on you.', why: 'on' }],
    words: [{ en: 'phase out', de: 'auslaufen lassen', pos: 'verb', ex: 'We will phase out the old version.', fromLesson: true }],
    tasks: ['Übung 1 bearbeiten.'],
  });
  const { errors } = await openPage(page, { fake: { seed: { 'teacher/2026-09': { v: 1, items: [old('tf-a1', '2026-09-03T10:00:00Z', 'Stunde A'), old('tf-b2', '2026-09-10T10:00:00Z', 'Stunde B')] } } } as BootOptions['fake'] });
  await expect(page.getByTestId('ls-item')).toHaveCount(2);
  await expect(page.getByTestId('ls-item').first()).toContainText('Stunde B');
  await page.getByTestId('ls-item').first().click();
  await expect(page.getByTestId('ls-recurring')).toContainText('Zum 2. Mal:');
  await page.getByTestId('ls-new').click();
  await send(page, 'Teacher: "depend of" -> depend on.');
  await expect(page.getByTestId('ls-recurring')).toContainText('Zum 3. Mal:');
  await expect(page.getByTestId('ls-recurring')).toContainText('depend on');
  expect(errors).toEqual([]);
});

test('Zeile unter Üben führt ebenfalls hierher', async ({ page }) => {
  const { errors } = await boot(page, { migrated: true });
  await screen(page, 'today');
  await openTab(page, 'learn');
  await page.getByTestId('entry-teacher-feedback').click();
  await expect(page.getByTestId('teacher-feedback')).toBeVisible();
  expect(errors).toEqual([]);
});

test('ohne Claude: Hinweis und einfacher Zeilen-Rückfall', async ({ page }) => {
  const { errors } = await openPage(page, { fake: { capabilities: { sample: false } } });
  await expect(page.getByTestId('tf-no-ai')).toBeVisible();
  await expect(page.getByTestId('tf-go')).toHaveCount(0);
  await page.getByTestId('tf-input').fill('depend on - abhängen von\nrely on - sich verlassen auf');
  await expect(page.getByTestId('tf-fallback')).toContainText('abhängen von');
  expect(errors).toEqual([]);
});

// Emrah 06.11.2026: „Wörter über das Lehrer-Feedback hinzugefügt – wo sind sie im Wörter-Bereich?“ Mit eingeschalteter Wörter-App
// bekommt die neue Karte sofort ihr Lexem und steht ohne Neuladen in der Wortliste. Schon vorhandene Wörter sind gekennzeichnet.
test('„Nur merken“ mit der Wörter-App: die Wendung steht sofort in der Wortliste, Vorhandenes ist gekennzeichnet', async ({ page }) => {
  const { errors } = await boot(page, { migrated: true, vocabAuto: true });
  await screen(page, 'today');
  await expect.poll(async () => ((await dump(page))['app/profile']?.vcfg as Doc | undefined)?.mod, { timeout: 20_000 }).toBe(1);
  await openTab(page, 'vocab');
  await expect(page.getByTestId('vocab-home')).toBeVisible();
  await page.getByTestId('vocab-add').click();
  await page.getByTestId('add-teacher-feedback').click();
  await send(page, 'New phrases from today: would rather, phase out. zzmulti');
  await page.getByTestId('ls-open-words').click();
  await expect(page.getByTestId('tf-word')).toHaveCount(2);
  await expect(page.getByTestId('tf-word').nth(1)).toContainText('Schon im Wortschatz');
  await page.getByTestId('ls-keep').click();
  await expect
    .poll(async () => Object.entries(await dump(page)).some(([k, d]) => k.startsWith('vocab/') && (d).word === 'would rather' && !!(d).lex), { timeout: 10_000 })
    .toBe(true);
  await openTab(page, 'vocab');
  await page.getByTestId('vocab-search').fill('would rather');
  await expect(page.getByTestId('vw-word').filter({ hasText: 'would rather' })).toBeVisible();
  expect(errors).toEqual([]);
});
