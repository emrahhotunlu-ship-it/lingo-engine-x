import { readFileSync } from 'node:fs';
import { exDeKey } from '../../src/domain/srs/exDeKey';
import { retypeIfAsked } from './learnHelpers';
import { heardLex, onward, passPick } from './wortschatzHelpers';
import { expect, test, type Page } from '@playwright/test';
import { boot, bootAt, layoutProblems, MIGRATED, SEED_EVENING, screen } from './fixtures';
import { TUE_9 } from './heuteHelpers';
import { dump } from './trainerHelpers';

// Wörter-Modul V3 Schritt 2b-2: neue Lernrunde (Route `vlearn`) hinter dem Schalter `vcfg.mod = 1` und der fertigen Umrechnung.
// Ohne Schalter: ruhiger Hinweis, nichts geschrieben. Mit Schalter: Karte → Aufdecken/„Weiß ich nicht“ → Band → Weiter, je Antwort ein Verlaufseintrag.

type Doc = Record<string, unknown>;
const NOW = Date.parse(SEED_EVENING);
const PATHS = ['vocab/access-rights', 'vocab/achieve', 'vocab/affect'];

/** Neues Lexem (Form wie `emptyLex` im Modul; hier als Literal, weil Tests außerhalb des Moduls nur die Türen nutzen). */
const newLex = (): Doc => ({
  v: 1,
  k: 'w',
  of: null,
  core: null,
  sense: null,
  lv: 1,
  u: { due: NOW, s: 0, d: 0, st: 0, reps: 0, lapses: 0, last: null, sd: 0, ls: 0 },
  b: null,
  day: null,
  dayU: null,
  step: null,
  ev: { f: [], o: 0, s: 0 },
  sn: [],
  gr: null,
  reg: null,
  pri: 'core',
  lc: 0,
  pair: null,
  mv: 0,
  // Wie nach der Umrechnung: die alten Antworten sind schon übernommen (sonst holte der Start sie nach).
  sync: NOW,
  mig: null,
  intro: null,
});

/** `mix`: alle Quellen gemischt – für Tests, die die eigenen Wörter der Beispieldaten brauchen (Standard ist „Alltag zuerst“). */
function patch(on: boolean, mix = false): Record<string, Doc> {
  const p: Record<string, Doc> = {
    'app/schema': { ...MIGRATED['app/schema'], ...(on ? { vocabModule: { v: 1, t: NOW - 3_600_000, state: 'done' } } : {}) },
    'app/profile': { vcfg: { min: 15, ret: 0.9, mod: on ? 1 : 0 }, ...(mix ? { newFocus: 'mix' } : {}) },
  };
  for (const path of PATHS) p[path] = { lex: newLex() };
  return p;
}

/** Die Pflicht-Runde durchklicken: Einführungen aufdecken, Abfragen mit „Weiß ich nicht“, bis der Abschluss steht. */
async function playRound(page: Page, base: number): Promise<void> {
  for (let i = 0; i < 60; i++) {
    const check = page.getByTestId('vm-check');
    const go = page.getByTestId('vm-intro-go');
    await expect(check.or(go).or(page.getByTestId('vm-done')).or(page.getByTestId('vm-pick')).or(page.getByTestId('vm-know')).first()).toBeVisible();
    if (await page.getByTestId('vm-done').isVisible()) return;
    if (await passPick(page)) continue;
    await page.clock.setFixedTime(new Date(base + (i + 1) * 60_000));
    // Kern (03.11.2026): neue Wörter zeigen erst die Einführungskarte – „Verstanden – weiter“ bucht sie und geht direkt weiter.
    if (await go.isVisible()) {
      await go.click();
      continue;
    }
    if ((await check.textContent()) === 'Aufdecken') await check.click();
    else await page.getByTestId('vm-dunno').click();
    await retypeIfAsked(page);
    await onward(page);
  }
}

const vlogEntries = (d: Record<string, Doc>): number =>
  Object.entries(d)
    .filter(([p]) => /^vlog\/\d/.test(p))
    .reduce((n, [, doc]) => n + Object.values((doc.e as Doc | undefined) ?? {}).filter(Boolean).length, 0);

test.describe('Handy 390', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('Schalter aus: ruhiger Hinweis mit Zurück, nichts geschrieben', async ({ page }) => {
    const { errors } = await bootAt(page, { name: 'vlearn', kind: 'more5' }, { migrated: false, fake: { patch: patch(false) } });
    await screen(page, 'vlearn');
    await expect(page.getByTestId('vm-notice')).toContainText('Die neue Wörter-App ist noch nicht eingeschaltet');
    await expect(page.getByTestId('vm-back')).toBeVisible();
    expect(vlogEntries(await dump(page))).toBe(0);
    expect(errors).toEqual([]);
  });

  test('Schalter an: neues Wort einführen → Band → Weiter; je Antwort ein Verlaufseintrag; ohne Querüberstand', async ({ page }) => {
    const { errors, external } = await bootAt(page, { name: 'vlearn', kind: 'more5' }, { migrated: false, fake: { patch: patch(true) } });
    await screen(page, 'vlearn');
    // Politur P2 (Prüfbericht S5): vor der Einführung die Vorkarte „Kennst du es schon?“ – nur das Wort (mit Ton), nie die Bedeutung.
    await expect(page.getByTestId('vm-know')).toBeVisible();
    await expect(page.getByTestId('vm-know-word')).not.toBeEmpty();
    await expect(page.getByTestId('vm-know-yes')).toBeVisible();
    await expect(page.getByTestId('vm-intro-de')).toHaveCount(0);
    // Die eine Übungsleiste: ✕, Fortschritt, „Extra“ (UX-Prüfung V3 Nr. 1).
    await expect(page.getByTestId('vm-close')).toBeVisible();
    await expect(page.getByTestId('vm-progress').first()).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    // „Nein, neu“ → die Einführungskarte mit EINEM Knopf; der alte Knopf „Kenne ich schon“ ist weg (ein Weg).
    await page.getByTestId('vm-know-no').click();
    await expect(page.getByTestId('vm-intro-go')).toBeVisible();
    await expect(page.getByTestId('vm-knowit')).toHaveCount(0);
    expect(await layoutProblems(page)).toEqual([]);
    // Einführung gelesen: „Verstanden – weiter“ bucht sie und zeigt die nächste Karte.
    await page.getByTestId('vm-intro-go').click();
    await expect.poll(async () => vlogEntries(await dump(page))).toBe(1);
    // Genau ein Wort ist eingeführt (Lernschritt A steht im Lexem).
    await expect
      .poll(async () => {
        const d = await dump(page);
        return PATHS.filter((p) => ((d[p]?.lex as Doc | undefined)?.intro ?? null) !== null).length;
      })
      .toBe(1);
    // Nächste Karte steht (Vorkarte bzw. Einführung des nächsten Worts oder Lernschritt).
    await expect(page.getByTestId('vm-check').or(page.getByTestId('vm-intro-go')).or(page.getByTestId('vm-know')).first()).toBeVisible();
    // ✕ verlässt die Runde ohne Nachfrage; nichts zusätzlich gebucht.
    await page.getByTestId('vm-close').click();
    await expect(page.locator('[data-screen="vlearn"]')).toHaveCount(0);
    expect(vlogEntries(await dump(page))).toBe(1);
    expect(errors).toEqual([]);
    expect(external).toEqual([]);
  });
  test('Menü „…“: „Warum diese Aufgabe?“ nennt den Grund; „Aufgabe melden“ nach einer falschen Abfrage löscht den Fehler nicht und wird vermerkt', async ({ page }) => {
    const { errors } = await bootAt(page, { name: 'vlearn', kind: 'more5' }, { migrated: false, fake: { patch: patch(true, true) } });
    await screen(page, 'vlearn');
    // Einführung: der Grund steht im Menü („Neues Wort für heute.“); melden gibt es dort nicht (keine Abfrage).
    await page.getByTestId('vm-know-no').click();
    await page.getByTestId('exercise-menu').click();
    const list = page.getByTestId('exercise-menu-list');
    await expect(list.getByTestId('menu-report')).toHaveCount(0);
    await list.getByTestId('menu-whyTask').click();
    await expect(page.getByTestId('why-line').first()).toContainText('Neues Wort für heute.');
    // Bis zur ersten echten Abfrage (Lernschritt A): Einführungen aufdecken und weiter.
    // Polierrunde 2 Punkt 9: neue Wendungen ohne nutzbaren Satz (vom Nachfüllen heute angelegt) warten bis zu 2 Tage – die Runde besteht dann aus
    // Wörtern mit Einführung (je Vorkarte + Einführung), deshalb bis zu 16 Schritte bis zur ersten Abfrage.
    for (let i = 0; i < 16 && (await page.getByTestId('vm-intro-go').or(page.getByTestId('vm-pick')).or(page.getByTestId('vm-know')).first().isVisible()); i++) {
      if (!(await passPick(page))) await page.getByTestId('vm-intro-go').click();
      await expect(page.getByTestId('vm-check').or(page.getByTestId('vm-intro-go')).or(page.getByTestId('vm-pick')).or(page.getByTestId('vm-know')).first()).toBeVisible();
    }
    await expect(page.getByTestId('vm-check')).toHaveText('Prüfen');
    // Die Uhr steht in den E2E-Tests (setFixedTime); eine Minute weiter, damit der Verlaufseintrag einen eigenen Zeitschlüssel hat.
    await page.clock.setFixedTime(new Date(NOW + 60_000));
    await page.getByTestId('vm-check').click();
    await expect(page.getByTestId('vm-next')).toBeVisible();
    await page.getByTestId('exercise-menu').click();
    await page.getByTestId('exercise-menu-list').getByTestId('menu-report').click();
    // Falsch am Einführungstag (Lernschritt A): Melden löscht den Fehler nicht, die Antwort zählt; der Verlauf trägt das Kennzeichen „unfair“ (4).
    await expect(page.getByText('Danke, gemeldet. Die Antwort zählt trotzdem, die Aufgabe wird geprüft.')).toBeVisible();
    await expect
      .poll(async () =>
        Object.entries(await dump(page))
          .filter(([p]) => /^vlog\/\d/.test(p))
          .flatMap(([, d]) => Object.values((d as { e: Record<string, unknown[] | null> }).e))
          .some((e) => Array.isArray(e) && typeof e[11] === 'number' && (e[11] & 4) === 4),
      )
      .toBe(true);
    expect(errors).toEqual([]);
  });
  test('Rückmeldung (Live-Kommentar 24.11.2026): Satz ohne gespeicherte Übersetzung → „Auf Deutsch“ holt sie auf Tipp, nichts gespeichert', async ({ page }) => {
    const { errors, external } = await bootAt(page, { name: 'vlearn', kind: 'more5' }, { migrated: false, fake: { patch: patch(true) } });
    await screen(page, 'vlearn');
    await page.getByTestId('vm-know-no').click();
    // Polierrunde 2 Punkt 9: neue Wendungen ohne nutzbaren Satz (vom Nachfüllen heute angelegt) warten bis zu 2 Tage – die Runde besteht dann aus
    // Wörtern mit Einführung (je Vorkarte + Einführung), deshalb bis zu 16 Schritte bis zur ersten Abfrage.
    for (let i = 0; i < 16 && (await page.getByTestId('vm-intro-go').or(page.getByTestId('vm-pick')).or(page.getByTestId('vm-know')).first().isVisible()); i++) {
      if (!(await passPick(page))) await page.getByTestId('vm-intro-go').click();
      await expect(page.getByTestId('vm-check').or(page.getByTestId('vm-intro-go')).or(page.getByTestId('vm-pick')).or(page.getByTestId('vm-know')).first()).toBeVisible();
    }
    // Vor dem Prüfen: keine Übersetzung, kein Knopf (sie verriete die Lösung).
    await expect(page.getByTestId('vm-sent-de-btn')).toHaveCount(0);
    await page.clock.setFixedTime(new Date(NOW + 60_000));
    await page.getByTestId('vm-dunno').click();
    await expect(page.getByTestId('vm-why')).toBeVisible();
    // Seed-Sätze haben keine gespeicherte Übersetzung: nichts von selbst gefragt, ein Knopf (≥ 44 px) unter dem Warum.
    const btn = page.getByTestId('vm-sent-de-btn');
    await expect(btn).toBeVisible();
    await expect(btn).toHaveText('Auf Deutsch');
    expect((await btn.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const before = JSON.stringify(Object.entries(await dump(page)).filter(([p]) => /^vocab\//.test(p)));
    const asked = (): Promise<Array<{ tier: string; input: string }>> =>
      page.evaluate(() => (window as unknown as { __LINGO_FAKE__: { sampleCalls: Array<{ id: string | null; tier: string; input: string }> } }).__LINGO_FAKE__.sampleCalls.filter((c) => c.id === 'sentence-de' || c.id === 'translate'));
    expect(await asked()).toEqual([]);
    await btn.click();
    await expect(page.getByTestId('vm-sent-de-text')).toHaveText('Das ist die Übersetzung deines Textes auf Deutsch.');
    await expect(page.getByTestId('vm-sent-de-btn')).toHaveCount(0);
    // Genau ein Aufruf, quick, mit dem ganzen gezeigten Satz (ohne Lücke) – seit Offensive O2 die kurze Vorlage `sentence-de`, nie die lange.
    const calls = await asked();
    expect(calls.map((c) => c.tier)).toEqual(['quick']);
    expect(calls[0]!.input).toContain('[sentence-de@');
    expect(calls[0]!.input).toMatch(/\nSentence: [A-Z][^\n_]+[.!?]\n/);
    expect(await layoutProblems(page)).toEqual([]);
    // Nur angezeigt, nicht am Wort gespeichert.
    expect(JSON.stringify(Object.entries(await dump(page)).filter(([p]) => /^vocab\//.test(p)))).toBe(before);
    expect(errors).toEqual([]);
    expect(external).toEqual([]);
  });
  test('Vorab geholte Übersetzung (Offensive O8): vor dem Prüfen kein Deutsch zum Satz, danach steht sie ohne Tipp da', async ({ page }) => {
    // Browser-Ablage aus ai/sentenceDeStore.ts mit allen Sätzen der Testdaten gefüllt.
    const all = JSON.parse(readFileSync(new URL('../../seed/sample-data.json', import.meta.url), 'utf8')) as Record<string, { ex?: string }>;
    const pairs = Object.entries(all).filter(([p, d]) => p.startsWith('vocab/') && d.ex).map(([, d]) => [exDeKey(d.ex!), 'Vorab übersetzt.']);
    await page.addInitScript((v) => localStorage.setItem('lx:satz-de', v), JSON.stringify(pairs));
    await bootAt(page, { name: 'vlearn', kind: 'more5' }, { migrated: false, fake: { patch: patch(true) } });
    await screen(page, 'vlearn');
    await page.getByTestId('vm-know-no').click();
    const ask = page.getByTestId('vm-check');
    for (let i = 0; i < 16 && !(await ask.isVisible()); i++) {
      if (!(await passPick(page))) await page.getByTestId('vm-intro-go').click();
      await expect(ask.or(page.getByTestId('vm-intro-go')).or(page.getByTestId('vm-pick')).or(page.getByTestId('vm-know')).first()).toBeVisible();
    }
    await expect(page.getByTestId('vm-sent-de')).toHaveCount(0);
    await expect(page.getByText('Vorab übersetzt.')).toHaveCount(0);
    await page.clock.setFixedTime(new Date(NOW + 60_000));
    await page.getByTestId('vm-dunno').click();
    await expect(page.getByTestId('vm-sent-de-text')).toHaveText('Vorab übersetzt.');
    await expect(page.getByTestId('vm-sent-de-btn')).toHaveCount(0);
  });
  test('Pflicht: Start „Wörter · ca. X Min.“ → Runde → Abschluss „Wörter erledigt“ mit morgen; „Fertig“ führt zu Heute', async ({ page }) => {
    test.setTimeout(90_000);
    const { errors } = await bootAt(page, { name: 'vlearn', kind: 'pflicht' }, { migrated: false, fake: { patch: patch(true) } });
    await screen(page, 'vlearn');
    await expect(page.getByTestId('vm-start')).toBeVisible();
    await expect(page.getByTestId('vm-start-title')).toContainText(/Wörter\s·\sca\.\s\d+\sMin\./);
    await expect(page.getByTestId('vm-start-why')).toContainText(/neue(, eingestreut| Wörter)/);
    await expect(page.getByTestId('vm-start-lock')).toContainText('Der Plan steht für heute fest');
    expect(await layoutProblems(page)).toEqual([]);
    await page.getByTestId('vm-start-go').click();
    // Durch die Runde: Einführungen aufdecken, Abfragen mit „Weiß ich nicht“ (Lernschritte kommen wieder, die Runde endet trotzdem).
    for (let i = 0; i < 60; i++) {
      if (await page.getByTestId('vm-done').isVisible()) break;
      const check = page.getByTestId('vm-check');
      const go = page.getByTestId('vm-intro-go');
      await expect(check.or(go).or(page.getByTestId('vm-done')).or(page.getByTestId('vm-pick')).or(page.getByTestId('vm-know')).first()).toBeVisible();
      if (await page.getByTestId('vm-done').isVisible()) break;
      if (await passPick(page)) continue;
      await page.clock.setFixedTime(new Date(NOW + (i + 1) * 60_000));
      if (await go.isVisible()) {
        await go.click();
        continue;
      }
      if ((await check.textContent()) === 'Aufdecken') await check.click();
      else await page.getByTestId('vm-dunno').click();
      await retypeIfAsked(page);
      await onward(page);
    }
    await expect(page.getByTestId('vm-done')).toBeVisible();
    await expect(page.getByTestId('vm-done')).toContainText('Wörter erledigt');
    await expect(page.getByTestId('vm-done-min')).toContainText('zählt zu deiner Pflicht');
    await expect(page.getByTestId('vm-done-learned')).toBeVisible();
    await expect(page.getByTestId('vm-done-tomorrow')).toContainText(/ca\. \d+ Min\./);
    expect(await layoutProblems(page)).toEqual([]);
    await page.getByTestId('vm-back').click();
    await expect(page.locator('[data-screen="vlearn"]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('Rausgehen und wieder rein (Emrah 04.11.2026): die Wörter-Runde zählt weiter, beantwortete Wörter kommen nicht noch einmal', async ({ page }) => {
    test.setTimeout(90_000);
    const base = Date.parse(TUE_9);
    const { errors } = await boot(page, { migrated: false, now: TUE_9, fake: { capabilities: { sample: false }, patch: patch(true) } });
    await screen(page, 'today');
    await expect.poll(async () => !!(await dump(page))['vmod/day']).toBe(true);
    await page.getByTestId('start').click();
    await screen(page, 'vlearn');
    await page.getByTestId('vm-start-go').click();
    const progress = page.getByTestId('vm-progress');
    await expect(progress).toHaveText(/^1 von \d+$/);
    const total = Number(/von (\d+)/.exec((await progress.textContent()) ?? '')![1]);
    expect(total).toBeGreaterThan(3);
    // Zwei Karten beantworten (Einführung „Verstanden“ oder Abfrage mit „Weiß ich nicht“).
    for (let i = 0; i < 2; i++) {
      await page.clock.setFixedTime(new Date(base + (i + 1) * 60_000));
      const go = page.getByTestId('vm-intro-go');
      const check = page.getByTestId('vm-check');
      await expect(check.or(go).or(page.getByTestId('vm-know')).first()).toBeVisible();
      await passPick(page);
      if (await go.isVisible()) {
        await go.click();
        continue;
      }
      if ((await check.textContent()) === 'Aufdecken') await check.click();
      else await page.getByTestId('vm-dunno').click();
      await retypeIfAsked(page);
      await onward(page);
    }
    await expect(progress).toHaveText(`3 von ${total}`);
    await page.getByTestId('vm-close').click();
    await screen(page, 'today');
    // Wieder rein: der Zähler macht bei 3 weiter, die Gesamtzahl bleibt gleich.
    await page.getByTestId('start').click();
    await screen(page, 'vlearn');
    const go = page.getByTestId('vm-start-go');
    if (await go.isVisible().catch(() => false)) await go.click();
    await expect(progress).toHaveText(`3 von ${total}`);
    expect(errors).toEqual([]);
  });

  test('Heute (V3 Schritt 4b): Block „Wörter“ startet die neue Runde; Abschluss zählt für Heute und die Serie; „Fertig“ führt in die Einheit weiter', async ({ page }) => {
    test.setTimeout(90_000);
    const DAY = '2026-09-22';
    const { errors, external } = await boot(page, { migrated: false, now: TUE_9, fake: { capabilities: { sample: false }, patch: patch(true) } });
    await screen(page, 'today');
    await expect(page.getByTestId('start')).toHaveAttribute('data-duty', 'review');
    await expect(page.locator('[data-testid="duty"][data-duty="review"]')).toContainText('Deine Wörter für heute, passend zu deiner Zeit');
    // Block 1 hat die Minuten des eingefrorenen Wörter-Tagesplans (höchstens die Einstellung 15 Min.), dieselbe Zahl wie der Start der Runde.
    const blockMin = async () => ((await dump(page))['app/profile']?.plan as { u?: { b: [number, string, number][] } } | undefined)?.u?.b[0];
    await expect.poll(async () => (await blockMin())?.[1]).toBe('review');
    const min = (await blockMin())![2];
    expect(min).toBeGreaterThanOrEqual(1);
    expect(min).toBeLessThanOrEqual(15);
    expect((await dump(page))['vmod/day']).toBeTruthy();
    // Block-Name „Wörter“ wie in der Runde (Befund ux 4b Nr. 2).
    await expect(page.locator('[data-testid="duty"][data-duty="review"]')).toContainText('Wörter');
    await page.getByTestId('start').click();
    await screen(page, 'vlearn');
    await expect(page.getByTestId('vm-start')).toBeVisible();
    await expect(page.getByTestId('vm-start-title')).toContainText(new RegExp(`ca\\.\\s${min}\\sMin\\.`));
    await page.getByTestId('vm-start-go').click();
    await playRound(page, Date.parse(TUE_9));
    await expect(page.getByTestId('vm-done')).toContainText('Wörter erledigt');
    // Rundenende gespeichert: act.review (Heute „erledigt“, geräteübergreifend) und Antworten in days (Serie).
    await expect.poll(async () => (((await dump(page))['app/profile']?.act as Record<string, Doc> | undefined)?.[DAY] ?? {}).review).toBe(1);
    expect((((await dump(page))['app/profile']?.days as Record<string, number> | undefined)?.[DAY] ?? 0) > 0).toBe(true);
    // Politur P1 (13.11.2026): EIN Abschluss je Schritt – der Hauptknopf nennt den nächsten Schritt und startet ihn direkt (keine Zwischenkarte).
    await expect(page.getByTestId('vm-back')).toContainText(/Weiter: .+/);
    await page.getByTestId('vm-back').click();
    await expect(page.locator('[data-screen="vlearn"]')).toHaveCount(0);
    await expect(page.getByTestId('unit-between')).toHaveCount(0);
    await expect(page.locator('[data-screen="today"]')).toHaveCount(0);
    await expect(page.locator('[data-screen]').first()).toBeVisible();
    expect(errors).toEqual([]);
    expect(external).toEqual([]);
  });
});

// Politur P2 (Emrah 13.11.2026, E3 „Hören“; Prüfbericht S4/S5): Hör-Karten der Verstehen-Spur und die Vorkarte „Kennst du es schon?“.
const hearPatch = (lex: Doc): Record<string, Doc> => ({ ...patch(true), 'vocab/achieve': { lex } });
const heard = (last: string, h: Record<string, [number, number]> = {}): Doc => heardLex(newLex(), NOW, last, h);
const spokenIn = (page: Page): Promise<string[]> => page.evaluate(() => [...(window as unknown as { __LINGO_FAKE__: { spoken: string[] } }).__LINGO_FAKE__.spoken]);

test.describe('Hören und „Kennst du es schon?“ (Politur P2)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('Hören → Bedeutung: Ton statt Text, liest von selbst vor; das Wort erst nach dem Prüfen', async ({ page }) => {
    const { errors } = await bootAt(page, { name: 'vlearn', kind: 'more5' }, { migrated: false, fake: { patch: hearPatch(heard('meaning')) } });
    await screen(page, 'vlearn');
    await expect(page.getByTestId('vm-hear')).toBeVisible();
    await expect(page.getByTestId('exercise')).toHaveAttribute('data-ex', 'vm:tone_mean');
    // Das Wort steht nirgends auf der Karte (auch nicht im Feld-Namen), es kommt nur als Ton.
    await expect(page.getByTestId('exercise')).not.toContainText(/achieve/i);
    await expect.poll(() => spokenIn(page)).toContain('achieve');
    await expect(page.getByTestId('vm-no-sound')).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    await page.getByTestId('vm-dunno').click();
    await expect(page.getByTestId('vm-heard')).toContainText(/achieve/i);
    await expect(page.getByTestId('vm-why')).toBeVisible();
    // Bedeutung als Antwort: kein Nachtippen des englischen Worts.
    await expect(page.getByTestId('vm-retype')).toHaveCount(0);
    await expect(page.getByTestId('vm-next')).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('„Kann gerade nicht hören“: dieselbe Abfrage als Text, ohne Eintrag im Verlauf', async ({ page }) => {
    const { errors } = await bootAt(page, { name: 'vlearn', kind: 'more5' }, { migrated: false, fake: { patch: hearPatch(heard('meaning')) } });
    await screen(page, 'vlearn');
    await expect(page.getByTestId('vm-hear')).toBeVisible();
    await page.getByTestId('vm-no-sound').click();
    await expect(page.getByTestId('exercise')).toHaveAttribute('data-ex', 'vm:meaning');
    await expect(page.getByTestId('vm-meaning-word')).toContainText(/achieve/i);
    await expect(page.getByTestId('vm-hear')).toHaveCount(0);
    expect(vlogEntries(await dump(page))).toBe(0);
    expect(errors).toEqual([]);
  });

  test('Satz hören → Wort tippen: Ton ist der ganze Satz, im Text die Lücke; Lösung erst nach dem Prüfen', async ({ page }) => {
    const { errors } = await bootAt(page, { name: 'vlearn', kind: 'more5' }, { migrated: false, fake: { patch: hearPatch(heard('tone_mean', { meaning: [3, 3], tone_mean: [3, 3] })) } });
    await screen(page, 'vlearn');
    await expect(page.getByTestId('exercise')).toHaveAttribute('data-ex', 'vm:listen');
    await expect(page.getByTestId('vm-hear')).toBeVisible();
    await expect(page.getByTestId('vm-sentence')).toBeVisible();
    await expect.poll(async () => (await spokenIn(page)).some((t) => /achiev/i.test(t) && t.split(' ').length > 3)).toBe(true);
    expect(await layoutProblems(page)).toEqual([]);
    await page.getByTestId('vm-dunno').click();
    await expect(page.getByTestId('vm-next').or(page.getByTestId('vm-retype')).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('„Kennst du es schon?“ → „Ja, prüf mich“: Bedeutung ohne Hilfe; falsch → normale Einführung', async ({ page }) => {
    const { errors } = await bootAt(page, { name: 'vlearn', kind: 'more5' }, { migrated: false, fake: { patch: patch(true, true) } });
    await screen(page, 'vlearn');
    await expect(page.getByTestId('vm-know')).toBeVisible();
    const word = (await page.getByTestId('vm-know-word').textContent()) ?? '';
    await page.getByTestId('vm-know-yes').click();
    await expect(page.getByTestId('vm-probe-word')).toHaveText(word);
    await expect(page.getByTestId('vm-meaning-field')).toBeVisible();
    await page.clock.setFixedTime(new Date(NOW + 60_000));
    await page.getByTestId('vm-dunno').click();
    await expect(page.getByTestId('vm-next')).toBeVisible();
    await page.getByTestId('vm-next').click();
    // Nicht gewusst: die Einführung desselben Worts, ohne zweite Vorkarte.
    await expect(page.getByTestId('vm-intro-go')).toBeVisible();
    await expect(page.getByTestId('vm-intro-word')).toHaveText(word);
    await expect(page.getByTestId('vm-know')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
