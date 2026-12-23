import { expect, test } from '@playwright/test';
import { boot, crashOnce, layoutProblems, screen } from './fixtures';
import { dump } from './trainerHelpers';
import { answerGrammar, grammarKey, nextItem, orderSolution } from './learnHelpers';
import { MON, MON_9, NO_GRAMMAR_ERRORS, SUN_9, TUE_9, TW_DUTY, WEEK_W39, profileWith, reviewedLog, unitStatus, vgPlan } from './heuteHelpers';
import { FOCUS2 } from './ruht';

// P1 (plan.md §4.2): Heute mit Tageskarte, Tageseinheit mit Ersatzblöcken, Wochenthema.
// Seit UX-Neuanfang C (02.11.2026) jeden Tag drei Pflicht-Schritte: Wörter · Grammatik · Anwenden. Tests mit gespeichertem
// Plan der alten Blockfolge (vgPlan: Wortschatz · Grammatik · Satzbau · Fehler korrigieren) prüfen, dass ein schon gespeicherter Tag
// unverändert weiterläuft. Paketkriterien: Morgen-Journey mit 1 Tipp bis zur ersten Aufgabe; Blöcke bis „Fertig“ und Serie +1;
// Neuladen in Block 3 setzt dort fort; ohne KI erfüllbar.

type Doc = Record<string, unknown>;

/** Älterer, heute fälliger Reparatur-Satz (aus „Sag es“ in der Vorwoche) – Material für Block 5 „Fehler korrigieren“. */
const SAY_REPAIR_T = Date.parse('2026-09-17T08:30:00+02:00');
const SAY_REPAIR = { id: 'rh01', wrong: 'Please send me the actual version of the contract.', right: 'Please send me the current version of the contract.', why: '„actual“ heißt „tatsächlich“.', src: 'say', t: SAY_REPAIR_T, box: 0, due: SAY_REPAIR_T + 86_400_000 };

test('Morgen-Journey: Tagesweg mit 3 Schritten (Wörter · Grammatik · Anwenden), ein Tipp bis zur ersten Aufgabe', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors, external } = await boot(page, { migrated: true, now: TUE_9, fake: { patch: { ...WEEK_W39 } } });
  await screen(page, 'today');
  const { done, total } = await unitStatus(page);
  expect(done).toBe(0);
  expect(total).toBe(3);
  // UX-Neuanfang C (Emrah 02.11.2026): jeden Tag genau drei Pflicht-Schritte; Satzbau und „Fehler korrigieren“ sind freiwillig.
  await expect(page.getByTestId('duty')).toHaveCount(3);
  expect(await page.getByTestId('duty').evaluateAll((els) => els.map((e) => e.getAttribute('data-duty')))).toEqual(TW_DUTY);
  await expect(page.locator('[data-testid="duty"][data-duty="ch:u-focus"]')).toContainText('Grammatik');
  await expect(page.locator('[data-testid="duty"][data-duty="ch:u-task"]')).toContainText('Anwenden');
  await expect(page.getByTestId('duty').first()).toHaveAttribute('data-now', 'true');
  // Tagesziel 25 → Wörter 18, Grammatik 5 (70/20/10), Anwenden 3 = zwei Brücken-Sätze (Großpaket P, P4, nicht das 10-%-Budget).
  expect(await page.getByTestId('duty').evaluateAll((els) => els.map((e) => e.getAttribute('data-min')))).toEqual(['18', '5', '3']);
  // Kern e (03.11.2026): Kopf der Pflicht-Karte „Pflicht: 0 von 3 erledigt“, ein Balken je Schritt (statt Minutenbalken).
  await expect(page.getByTestId('today-title')).toHaveText('Pflicht: 0 von 3 erledigt');
  await expect(page.getByTestId('day-segs')).toHaveAttribute('data-fills', '0,0,0');
  await expect(page.getByTestId('today-theme')).toHaveCount(0);
  await expect(page.getByTestId('start')).toBeInViewport();
  await expect(page.getByTestId('start')).toContainText('Los:');
  // Der eine Hauptknopf ist der volle Knopf der Vorschau.
  await expect(page.locator('main .lx-v-btn[data-variant="pri"]')).toHaveCount(1);
  expect(await layoutProblems(page)).toEqual([]);
  // Plan einmal je Lerntag gespeichert, mit Pflicht der Einheit.
  await expect.poll(async () => ((await dump(page))['app/profile']?.plan as Doc | undefined)?.d).toBe('2026-09-22');
  const plan = (await dump(page))['app/profile']?.plan as { duty: string[]; u: { b: Array<[number, string, number]> } };
  expect(plan.duty).toEqual(TW_DUTY);
  expect(plan.u.b.map(([n, kind]) => [n, kind])).toEqual([
    [1, 'review'],
    [2, 'grammar'],
    [3, 'task.apply'],
  ]);
  // Ein Tipp → erste Aufgabe (Wiederholen im Trainer), Zeile unter dem Balken nennt Pflicht.
  await page.getByTestId('start').click();
  await screen(page, 'trainer');
  await expect(page.getByTestId('exercise').or(page.locator('[data-testid="intro"]')).first()).toBeVisible();
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test('Montag: ohne Bestätigungskarte, Blöcke bis „Fertig“, Serie +1, ohne KI und ohne Sprachausgabe', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors } = await boot(page, {
    migrated: true,
    now: MON_9,
    // Grammatik (Block 2) und Satzbau (Block 3) sind schon erledigt; offen ist „Fehler korrigieren“.
    fake: { capabilities: { sample: false }, speech: false, patch: { ...profileWith(MON, vgPlan(), ['u-task', 'u-focus'], {}), ...reviewedLog(MON), ...NO_GRAMMAR_ERRORS, 'app/repair': { items: [SAY_REPAIR] } } },
  });
  await screen(page, 'today');
  await expect(page.getByTestId('today-status')).toHaveAttribute('data-done', '3');
  await expect(page.getByTestId('start')).toHaveAttribute('data-duty', 'ch:u-again');
  // Mit dem gespeicherten Plan der Einheit gilt ab heute die Pflicht-Regel (pflichtSince, nie rückwirkend).
  await expect.poll(async () => (await dump(page))['app/schema']?.pflichtSince).toBe(MON);
  // Am Tag von pflichtSince zählt noch die alte Regel (Regel 2: nie rückwirkend); Sonntag stand die Serie bei 12.
  // Seit dem Fokus-Umbau gibt es auch am ersten Lerntag der Woche keine Bestätigungskarte: der Tipp startet den Block.
  await page.getByTestId('start').click();
  // Block 5 „Fehler korrigieren“ (Anbieter `again`, Übung `unitAgain`): ohne Aufgabe des Tages die ältesten fälligen
  // Reparatur-Sätze – geräteübergreifend aus `app/repair`, ohne KI lokal verglichen.
  await screen(page, 'unitAgain');
  await page.getByTestId('repair-input').fill(SAY_REPAIR.right);
  await page.getByTestId('repair-check').click();
  await expect(page.getByTestId('repair-right')).toContainText(SAY_REPAIR.right);
  await page.getByTestId('repair-next').click();
  // Rundenende von Schritt 4 (ein Satz). Politur P1 (13.11.2026): EIN Abschluss je Schritt – der letzte offene Schritt nennt
  // „Fertig für heute“ und führt direkt zu Heute (kein zweites Ende der Einheit mehr): Fertig-Zustand, kein Knopf, Serie +1.
  await expect(page.getByTestId('session-end-next')).toHaveText(/Fertig für heute/);
  await page.getByTestId('session-end-next').click();
  await expect(page.getByTestId('unit-end')).toHaveCount(0);
  await screen(page, 'today');
  await expect(page.getByTestId('today-status')).toHaveAttribute('data-status', 'allDone');
  await expect(page.getByTestId('start')).toHaveCount(0);
  await expect.poll(async () => ((await dump(page))['app/profile']?.pflicht as Doc | undefined)?.[MON]).toBe(1);
  const act = ((await dump(page))['app/profile']?.act as Record<string, Doc>)[MON];
  expect(act).toMatchObject({ 'u-focus': 1, 'u-task': 1, 'u-again': 1 });
  // `app/week` bleibt unberührt (kein Wochenthema mehr, nichts wird geschrieben).
  expect((await dump(page))['app/week']).toMatchObject({ cur: { wk: '2026-W38' } });
  await expect(page.getByTestId('today-streak')).toHaveText('13 Tage in Folge · 1 von 5 Lerntagen diese Woche');
  expect(errors).toEqual([]);
});

test('Neuladen in Block 3 (Satzbau): Heute führt direkt zurück in Block 3', async ({ page }) => {
  const { errors } = await boot(page, {
    migrated: true,
    now: MON_9,
    fake: { persist: true, patch: { ...WEEK_W39, ...profileWith(MON, vgPlan(), ['u-focus']), ...reviewedLog(MON) } },
  });
  await screen(page, 'today');
  await expect(page.getByTestId('start')).toHaveAttribute('data-duty', 'ch:u-task');
  await page.getByTestId('start').click();
  await screen(page, 'drill');
  await expect(page.getByTestId('drill')).toHaveAttribute('data-kind', 'order');
  await expect(page.getByTestId('drill')).toHaveAttribute('data-ctx', 'duty');
  await page.reload();
  await page.locator('[data-screen="today"], [data-screen="drill"]').first().waitFor();
  if (await page.locator('[data-screen="today"]').isVisible()) {
    await expect(page.getByTestId('today-status')).toHaveAttribute('data-done', '2');
    await expect(page.getByTestId('start')).toHaveAttribute('data-duty', 'ch:u-task');
    await page.getByTestId('start').click();
  }
  await screen(page, 'drill');
  await expect(page.getByTestId('drill')).toHaveAttribute('data-kind', 'order');
  expect(errors).toEqual([]);
});

test('Sonntag: Tagesweg mit 3 Schritten, Wochen-Check statt Anwenden (Emrah 02.11.2026)', async ({ page }) => {
  await boot(page, { migrated: true, now: SUN_9, fake: { patch: { 'app/week': { v: 1, cur: { wk: '2026-W39', theme: 't01', by: 'auto', at: 1 } } } } });
  await screen(page, 'today');
  await expect(page.getByTestId('duty')).toHaveCount(3);
  expect(await page.getByTestId('duty').evaluateAll((els) => els.map((e) => e.getAttribute('data-duty')))).toEqual(['review', 'ch:u-focus', 'ch:u-check']);
  await page.close();
});

test('Kurz-Einheit (Tagesziel 15): 3 Schritte, Wörter mindestens 10 Min.', async ({ page }) => {
  await boot(page, { migrated: true, now: TUE_9, fake: { patch: { ...WEEK_W39, 'app/profile': { goalMin: 15 } } } });
  await screen(page, 'today');
  await expect(page.getByTestId('duty')).toHaveCount(3);
  expect(await page.getByTestId('duty').evaluateAll((els) => els.map((e) => e.getAttribute('data-duty')))).toEqual(TW_DUTY);
  // 15 Min. → Wörter 11 (70 %), Grammatik 3 (Untergrenzen; Emrah 12.11.2026: 70/20/10); Anwenden 3 = zwei Brücken-Sätze (Großpaket P, P4).
  expect(await page.getByTestId('duty').evaluateAll((els) => els.map((e) => e.getAttribute('data-min')))).toEqual(['11', '3', '3']);
});

test('Kein Wochenthema mehr auf Heute: keine Themenzeile, keine Bestätigungskarte, app/week bleibt unberührt', async ({ page }) => {
  const { errors } = await boot(page, { migrated: true, now: TUE_9, fake: { patch: { ...WEEK_W39 } } });
  await screen(page, 'today');
  await expect(page.getByTestId('today-theme')).toHaveCount(0);
  const before = JSON.stringify((await dump(page))['app/week']);
  // Der erste Block startet direkt, ohne Bestätigungskarte „Neue Woche“.
  await page.getByTestId('start').click();
  await expect(page.getByTestId('unit-confirm')).toHaveCount(0);
  await expect.poll(async () => (await page.getByTestId('trainer').count()) + (await page.getByTestId('unit-card').count())).toBeGreaterThan(0);
  expect(JSON.stringify((await dump(page))['app/week'])).toBe(before);
  expect(errors).toEqual([]);
});

test('Fehlergrenze (lx:crash-once) in Block 2 der Einheit (Grammatik): Hinweis statt weißer Seite, Überspringen, Runde läuft weiter', async ({ page }) => {
  const { errors } = await boot(page, {
    migrated: true,
    now: MON_9,
    localStorage: crashOnce('grammarSession'),
    fake: { patch: { ...WEEK_W39, ...profileWith(MON, vgPlan(), []), ...reviewedLog(MON) } },
  });
  await screen(page, 'today');
  await expect(page.getByTestId('start')).toHaveAttribute('data-duty', 'ch:u-focus');
  await page.getByTestId('start').click();
  // Die Schritt-Grenze der Übung fängt den Fehler (G4): Leiste der Einheit bleibt, Hinweis mit „Überspringen“.
  await screen(page, 'grammarSession');
  await expect(page.getByTestId('grammar-session')).toHaveAttribute('data-ctx', 'duty');
  await expect(page.getByTestId('boundary-step')).toBeVisible();
  await expect(page.getByTestId('boundary-exercise')).toHaveCount(0);
  await expect(page.getByTestId('round-progress')).toHaveText(/^1 von \d+$/);
  await page.getByTestId('boundary-skip').click();
  // Überspringen führt ohne Bewertung zur nächsten Aufgabe; die Runde läuft weiter.
  await expect(page.getByTestId('boundary-step')).toHaveCount(0);
  await expect(page.getByTestId('round-progress')).toHaveText(/^2 von \d+$/);
  expect(errors.filter((e) => !e.includes('crash-once'))).toEqual([]);
});

test('Block 3 Satzbau aus Heute: Runde als Pflicht, „Weiter“ in der Zusammenfassung meldet den Block erledigt', async ({ page }) => {
  const { errors, external } = await boot(page, {
    migrated: true,
    now: MON_9,
    fake: { capabilities: { sample: false }, patch: { ...WEEK_W39, ...profileWith(MON, vgPlan(), ['u-focus']), ...reviewedLog(MON) } },
  });
  await screen(page, 'today');
  await expect(page.getByTestId('start')).toHaveAttribute('data-duty', 'ch:u-task');
  await page.getByTestId('start').click();
  await screen(page, 'drill');
  await expect(page.getByTestId('drill')).toHaveAttribute('data-kind', 'order');
  await expect(page.getByTestId('drill')).toHaveAttribute('data-ctx', 'duty');
  for (let i = 0; i < 12; i++) {
    await expect(page.getByTestId('drill-item').or(page.getByTestId('session-end')).first()).toBeVisible();
    if (await page.getByTestId('session-end').isVisible()) break;
    const item = page.getByTestId('drill-item');
    const texts = await item.getByTestId('tile-pool').getByTestId('tile').evaluateAll((els) => els.map((e) => e.getAttribute('data-tile') ?? ''));
    const order = orderSolution(texts);
    expect(order, `Satz aus ${texts.join(' | ')}`).not.toBeNull();
    for (const [n, k] of (order ?? []).entries()) {
      const text = texts[k] ?? '';
      await item.getByTestId('tile-pool').locator(`[data-testid="tile"][data-tile="${text.replace(/"/g, '\\"')}"]`).first().click();
      await expect(item.getByTestId('tile-line').getByTestId('tile')).toHaveCount(n + 1);
    }
    await page.getByTestId('check').click();
    await expect(page.getByTestId('verdict')).toHaveAttribute('data-verdict', 'ok');
    await page.getByTestId('next').click();
    await expect(page.getByTestId('drill-item').getByTestId('verdict')).toHaveCount(0);
  }
  // Als Block der Einheit: kein „Zurück zu Grammatik“, sondern „Weiter“ – meldet Block 3 erledigt.
  await expect(page.getByTestId('session-end-secondary')).toHaveCount(0);
  await page.getByTestId('session-end-next').click();
  await expect.poll(async () => (((await dump(page))['app/profile']?.act as Record<string, Doc>)[MON] ?? {})['u-task']).toBe(1);
  // Weiter geht es mit Block 5 „Fehler korrigieren“ (Zwischenkarte oder direkt).
  await page.locator('[data-screen="unitCard"], [data-screen="unitAgain"]').first().waitFor();
  if (await page.locator('[data-screen="unitCard"]').isVisible()) await expect(page.getByTestId('unit-between')).toHaveAttribute('data-next', 'ch:u-again');
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test('Block 2 Grammatik aus Heute: Grammatikrunde als Pflicht mit 6 Aufgaben, „Weiter“ meldet den Block erledigt', async ({ page }) => {
  test.slow();
  const { errors, external } = await boot(page, {
    migrated: true,
    now: MON_9,
    fake: { capabilities: { sample: false }, patch: { ...WEEK_W39, ...profileWith(MON, vgPlan(), []), ...reviewedLog(MON) } },
  });
  await screen(page, 'today');
  await expect(page.getByTestId('start')).toHaveAttribute('data-duty', 'ch:u-focus');
  await page.getByTestId('start').click();
  await screen(page, 'grammarSession');
  const session = page.getByTestId('grammar-session');
  await expect(session).toHaveAttribute('data-ctx', 'duty');
  // Rundengröße aus dem Plan (Block 2, volle Einheit: 6 Aufgaben).
  await expect(page.getByTestId('round-progress')).toHaveText('1 von 6');
  const solve = grammarKey();
  for (let i = 0; i < 12; i++) {
    await expect(page.getByTestId('gr-item').or(page.getByTestId('summary')).first()).toBeVisible();
    if (await page.getByTestId('summary').isVisible()) break;
    await answerGrammar(page, solve);
    await nextItem(page);
    await expect(page.getByTestId('gr-item').getByTestId('result')).toHaveCount(0);
  }
  await expect(page.getByTestId('summary')).toBeVisible();
  await expect(page.getByTestId('summary-back')).toHaveCount(0);
  await page.getByTestId('session-end-next').click();
  await expect.poll(async () => (((await dump(page))['app/profile']?.act as Record<string, Doc>)[MON] ?? {})['u-focus']).toBe(1);
  // Weiter geht es mit Block 3 Satzbau (Zwischenkarte oder direkt).
  await page.locator('[data-screen="unitCard"], [data-screen="drill"]').first().waitFor();
  if (await page.locator('[data-screen="unitCard"]').isVisible()) await expect(page.getByTestId('unit-between')).toHaveAttribute('data-next', 'ch:u-task');
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test('Wiedereinstieg: nach 3–6 Tagen Pause ein ruhiges Band, nach 7+ ein längeres, nie ein Vorwurf; ohne Pause kein Band', async ({ page }) => {
  const { errors } = await boot(page, { migrated: true, now: '2026-09-21T09:00:00+02:00' });
  await screen(page, 'today');
  await expect(page.getByTestId('comeback-band')).toHaveCount(0);
  await page.close();
  for (const [now, band, text] of [
    ['2026-09-24T09:00:00+02:00', 'short', 'Willkommen zurück. Heute zuerst das Fällige.'],
    ['2026-10-02T09:00:00+02:00', 'long', 'Wir fangen ruhig an'],
  ] as const) {
    const p = await page.context().newPage();
    await boot(p, { migrated: true, now });
    await screen(p, 'today');
    await expect(p.getByTestId('comeback-band')).toHaveAttribute('data-band', band);
    await expect(p.getByTestId('comeback-band')).toContainText(text);
    await expect(p.getByTestId('comeback-band')).not.toContainText(/Serie|verpasst|Rückstand/);
    await p.close();
  }
  expect(errors).toEqual([]);
});

// Lernplattform 2.0 P7 (§2.2), seit UX-Neuanfang B (Vorschau `5Zwv5noCiNwzrzzfQsfzXy`): Kopf mit Datum und Serie, „Schritt 1 von 3“, der
// Tagesweg als Liste mit einem Punkt je Pflichtschritt und ein Balken in Minuten; darunter getrennt „Freiwillig“ (höchstens drei Zeilen, nie Pflicht).
test('P7/B Heute offen: Datum, „Schritt 1 von 3“, Tagesweg mit 3 Punkten und Balken, darunter höchstens drei freiwillige Zeilen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors } = await boot(page, { migrated: true, now: TUE_9, fake: { patch: { ...WEEK_W39 } } });
  await screen(page, 'today');
  await expect(page.getByTestId('hello-date')).toContainText('22. September');
  await expect(page.getByTestId('today-title')).toHaveText(/^Pflicht: 0 von 3/);
  await expect(page.getByTestId('duties').getByTestId('duty')).toHaveCount(3);
  await expect(page.locator('[data-testid="duty"][data-state="done"]')).toHaveCount(0);
  const bar = page.getByTestId('day-segs');
  await expect(bar).toHaveAttribute('data-fills', '0,0,0');
  // „Heute“ steht im Inhalt höchstens einmal (die Reiterleiste zählt nicht).
  const heute = await page.locator('main').evaluate((m) => ((m as HTMLElement).innerText.match(/\bHeute\b/g) ?? []).length);
  expect(heute).toBeLessThanOrEqual(1);
  for (const id of ['today-speak', 'check-missed', 'today-weekly', 'offer']) await expect(page.getByTestId(id)).toHaveCount(0);
  // Freiwilliges steht getrennt unter „Freiwillig“, höchstens drei Zeilen, und zählt nicht zur Pflicht (Balken bleibt bei 0).
  await expect(page.locator('[data-testid="more-rows"], [data-testid="ctx-more-rows"]')).toBeVisible();
  expect(await page.getByTestId('more-row').count()).toBeLessThanOrEqual(3);
  await expect(page.locator('[data-testid="duties"] [data-testid="more-row"]')).toHaveCount(0);
  await expect(bar).toHaveAttribute('data-fills', '0,0,0');
  expect(errors).toEqual([]);
});

test('P7 Heute fertig: eine Zeile „Extra ›“ mit Blatt, Sprechen ist erreichbar, kein Knopf in der Karte', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors } = await boot(page, {
    migrated: true,
    now: MON_9,
    fake: { patch: { ...profileWith(MON, vgPlan(), ['u-task', 'u-focus', 'u-again'], {}), ...reviewedLog(MON), ...NO_GRAMMAR_ERRORS } },
  });
  await screen(page, 'today');
  await expect(page.getByTestId('today-card')).toHaveAttribute('data-done', 'true');
  // UX-Neuanfang B: offen zeigt Heute Weg + Balken; im Zustand „fertig“ bleibt der volle Ring. „Weitere Extras“ öffnet das Blatt.
  await expect(page.getByTestId('today-ring')).toHaveAttribute('data-filled', /^[1-9]$/);
  await expect(page.getByTestId('offer')).toHaveCount(0);
  expect(await page.getByTestId('more-row').count()).toBeLessThanOrEqual(3);
  await expect(page.getByTestId('today-practice')).toBeVisible();
  // „Weitere Extras“ steht nur da, wenn das Blatt mehr zeigt als die Zeilen auf Heute (sonst stünde dasselbe zweimal da, Kap. 15).
  if (FOCUS2) {
    // Fokus 2.0: kein Sprechen mehr auf Heute (tests/e2e/ruht.ts); weder Zeile noch Blatt nennen es.
    await expect(page.locator('#more-speak, #extra-speak, #more-read')).toHaveCount(0);
    await page.getByTestId('today-practice').click();
    await screen(page, 'apply');
  } else {
    if ((await page.getByTestId('today-extra').count()) > 0) {
      await page.getByTestId('today-extra').click();
      await expect(page.getByTestId('today-extra-sheet')).toBeVisible();
      await page.locator('[data-testid="today-extra-sheet"] #extra-speak').click();
    } else await page.locator('#more-speak').click();
    await screen(page, 'speak');
  }
  expect(errors).toEqual([]);
});

test('P7 Montag: genau ein Wochenhinweis auf Heute', async ({ page }) => {
  const { errors } = await boot(page, { migrated: true, now: '2026-09-28T09:00:00+02:00', fake: { patch: { ...WEEK_W39 } } });
  await screen(page, 'today');
  await expect(page.getByTestId('today-weekly')).toHaveCount(0);
  expect(await page.getByTestId('weekly-band').count()).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
