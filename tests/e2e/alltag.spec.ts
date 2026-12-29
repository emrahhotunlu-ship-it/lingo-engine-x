import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { bootAt, layoutProblems, MIGRATED, openSettings, SEED_EVENING, screen } from './fixtures';
import { retypeIfAsked, typeInGap } from './learnHelpers';
import { dump } from './trainerHelpers';

// „Alltag zuerst“ (Emrah 28.12.2026): neues Alltagswort schon gekannt → zählt nicht, das nächste rückt nach · Pausieren / Wieder üben · Karte
// „Alltagswörter bis B2+“ · Einstellung. Die Wörter kommen aus der echten Liste; eigene Karten sind erfunden.
// Bilder: `SHOTS=<Ordner>` (dazu `THEME=dark`).

type Doc = Record<string, unknown>;
type Entry = { r: number; w: string; d: string; lvl: string; s: { x: string }[]; trap: { w: string; de: string }[] };
const LIST = (JSON.parse(readFileSync(new URL('../../src/content/wt/alltag.json', import.meta.url), 'utf8')) as { items: Entry[] }).items;
const NOW = Date.parse(SEED_EVENING);
const D = 86_400_000;
const SHOTS = process.env.SHOTS;
const THEME = process.env.THEME === 'dark' ? ('dark' as const) : ('light' as const);

const dayOf = (t: number): string => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
function lex(lv: number, due: number): Doc {
  const t = NOW - 30 * D;
  const fs = { s: 12, d: 3, st: 2, reps: 4, lapses: 0, last: t, sd: 5, ls: 0 };
  return { v: 1, k: 'w', of: null, core: null, sense: null, lv, u: { due, ...fs }, b: { due, ...fs }, day: dayOf(t), dayU: null, step: null, ev: { f: [dayOf(t), dayOf(t)], o: 0, s: 0 }, sn: [['a', dayOf(t)]], gr: null, reg: null, pri: 'core', lc: 0, pair: null, mv: 0, sync: 0, mig: null, intro: dayOf(t) };
}
const STRAIT: Doc = { id: 'strait', word: 'strait', de: 'Meerenge', pos: 'noun', ex: 'The [strait] is only two miles wide.', state: 'learning', src: 'lookup', lex: lex(4, NOW - 2 * D) };
const patch = (extra: Record<string, Doc> = {}): Record<string, Doc> => ({
  'app/schema': { ...MIGRATED['app/schema'], vocabModule: { v: 1, t: NOW - 3_600_000, state: 'done' } },
  'app/profile': { vcfg: { min: 15, ret: 0.9, mod: 1 }, goalMin: 25, newPerDay: 10 },
  'vocab/strait': STRAIT,
  ...extra,
});
const planOf = async (page: Page): Promise<string[]> => (((await dump(page))['vmod/day']?.plan ?? []) as string[][]).filter((e) => e[1] === 'n').map((e) => e[0]!);
const shot = async (page: Page, name: string): Promise<void> => {
  if (!SHOTS) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize()!.width}-${THEME}.png` });
};
/** Alles bis zur nächsten Vorfrage „Kennst du es schon?“ durchklicken (fällige Wörter: „Weiß ich nicht“). */
async function toAsk(page: Page): Promise<void> {
  for (let i = 0; i < 20; i++) {
    if (await page.getByText('Wie sagst du das auf Englisch? Tippe es.').first().isVisible()) return;
    const go = page.locator('[data-testid="vm-start-go"]:visible, [data-testid="vm-intro-go"]:visible, [data-testid="vm-dunno"]:visible, [data-testid="vm-next"]:visible').first();
    await go.click();
    await page.waitForTimeout(150);
  }
}
const entryAt = async (page: Page, path: string): Promise<Entry> => {
  const tag = (await dump(page))[path]?.alltag as { r: number };
  return LIST.find((e) => e.r === tag.r)!;
};

for (const vp of [
  { name: 'Handy 402', use: { viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
  { name: 'Laptop', use: { viewport: { width: 1440, height: 900 } } },
])
  test.describe(vp.name, () => {
    test.use(vp.use);

    test('80 % Alltagswörter: der Start sagt es, der Plan hält es, ein neues Alltagswort kommt als zweite Karte', async ({ page }) => {
      const old = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`vocab/strait${i}`, { ...STRAIT, id: `strait${i}`, word: `strait${'abcdefghij'[i % 10]!}${'klmnop'[Math.floor(i / 10)]!}` }]));
      const { errors } = await bootAt(page, { name: 'vlearn', kind: 'pflicht' }, { migrated: false, theme: THEME, fake: { patch: patch(old) } });
      await expect(page.getByTestId('vm-start-everyday')).toHaveText('Rund 80 % der Zeit gehören Alltagswörtern bis B2+. Ältere Wörter kommen seltener dran.');
      await expect(page.getByTestId('vm-start-tempo')).toHaveCount(0);
      await expect(page.getByTestId('vm-start-why')).not.toContainText('heute weniger');
      await shot(page, '0-start');
      expect(await layoutProblems(page)).toEqual([]);
      const day = (await dump(page))['vmod/day'] as { plan: string[][]; due: number; fresh: number; sp?: unknown };
      expect(day.due).toBeLessThanOrEqual(12);
      expect(day.fresh).toBeGreaterThanOrEqual(5);
      expect(day.sp).toBeUndefined();
      await page.getByTestId('vm-start-go').click();
      await page.getByTestId('vm-dunno').first().click();
      await retypeIfAsked(page);
      await page.getByTestId('vm-next').first().click();
      await expect(page.getByText('Wie sagst du das auf Englisch? Tippe es.').first()).toBeVisible();
      expect(errors).toEqual([]);
    });

    test('neues Alltagswort: schon gekannt → rückt nach', async ({ page }) => {
      const { errors } = await bootAt(page, { name: 'vlearn', kind: 'pflicht' }, { migrated: false, theme: THEME, fake: { patch: patch({ 'vocab/strait': { ...STRAIT, hidden: true } }) } });
      await screen(page, 'vlearn');
      await toAsk(page);
      const before = await planOf(page);
      const asked = before.find((p) => p.startsWith('vocab/'))!;
      const e = await entryAt(page, asked);
      const answer = /\[([^\]]+)\]/.exec(e.s[0]!.x)![1]!;
      await expect(page.getByTestId('vm-cue')).toContainText(e.d);
      // Das Wort selbst steht noch nirgends.
      await expect(page.getByTestId('vlearn')).not.toContainText(new RegExp(`\\b${answer}\\b`));
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, '1-vorfrage');
      await page.clock.setFixedTime(new Date(NOW + 6000));
      await typeInGap(page, answer);
      await page.getByTestId('vm-check').click();
      await expect(page.getByText(/Das kannst du schon\. Am .+ kommt es noch einmal zur Kontrolle\./).first()).toBeVisible();
      await expect(page.getByTestId('vm-retype')).toHaveCount(0);
      await shot(page, '2-gekonnt');
      await page.getByTestId('vm-next').click();
      await expect.poll(async () => (await planOf(page)).includes(asked)).toBe(false);
      const after = await planOf(page);
      expect(after).toHaveLength(before.length);
      expect(((await dump(page))[asked]!.lex as Doc).lv).toBe(4);
      // Das nächste Wort: nicht gewusst → sofort die Einführung, mit Übersetzung.
      await toAsk(page);
      await page.getByTestId('vm-dunno').click();
      await expect(page.getByTestId('vm-intro')).toBeVisible();
      await expect(page.getByTestId('vm-intro-tr')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, '3-einfuehrung');
      expect(errors).toEqual([]);
    });

    test('neues Wort hat dieselben Hilfen wie die anderen Karten: Tipp, Claude-Erklärung, Mehr zum Wort, Frag Claude', async ({ page }) => {
      const { errors } = await bootAt(page, { name: 'vlearn', kind: 'pflicht' }, { migrated: false, theme: THEME, fake: { patch: patch({ 'vocab/strait': { ...STRAIT, hidden: true } }) } });
      await screen(page, 'vlearn');
      await toAsk(page);
      // Vorfrage: Tipp zeigt den Anfang.
      await page.getByTestId('vm-tip-btn').click();
      await expect(page.getByTestId('vm-tip')).toContainText('Anfang:');
      await expect(page.getByTestId('vm-tip-btn')).toHaveCount(0);
      await shot(page, 'h1-vorfrage-tipp');
      // Falsch: Claude erklärt es, wie bei den anderen Karten.
      await typeInGap(page, 'river');
      await page.getByTestId('vm-check').click();
      // Am Handy steckt sie hinter „Mehr zum Wort · Claude erklärt deine Antwort“.
      const fold = page.getByRole('button', { name: /Claude erklärt deine Antwort/ });
      if (await fold.isVisible()) await fold.click();
      await expect(page.getByTestId('tutor-text').first()).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'h2-vorfrage-falsch');
      await page.getByTestId('vm-next').click();
      // Lernkarte: weitere Beispiele auf Tipp, Claude sofort.
      await expect(page.getByTestId('vm-intro')).toBeVisible();
      const chips = page.getByTestId('vm-intro-ask').getByTestId('claude-ask-chip');
      await expect(chips).toHaveText(['Einfach erklären', 'Wann sage ich das?', 'Merkhilfe']);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'h3-lernkarte');
      await page.getByTestId('vm-intro-more').click();
      await expect(page.getByTestId('vm-intro-more-body').getByTestId('vm-more-examples')).toBeVisible();
      await page.getByTestId('vm-intro-more-body').scrollIntoViewIfNeeded();
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, 'h4-lernkarte-mehr');
      await chips.first().click();
      await expect(page.getByRole('log')).toContainText(/Zum Wort „.+“: Einfach erklären/);
      // Die neue Frage steht im Fenster oben und bleibt dort, auch wenn der Verlauf erst danach lädt; darunter ist Platz für die Antwort.
      await page.waitForTimeout(1500);
      const log = (await page.getByTestId('chat-log').boundingBox())!;
      const mine = (await page.getByTestId('chat-log').locator('[data-role="user"]').last().boundingBox())!;
      expect(mine.y).toBeGreaterThanOrEqual(log.y - 1);
      expect(mine.y).toBeLessThan(log.y + 40);
      expect(log.height).toBeGreaterThan(200);
      await shot(page, 'h5-claude');
      expect(errors).toEqual([]);
    });

    test('genau die Verwechslung getippt: kurzer Kontrast, dann die Einführung mit „Nicht verwechseln“', async ({ page }) => {
      const { errors } = await bootAt(page, { name: 'vlearn', kind: 'pflicht' }, { migrated: false, theme: THEME, fake: { patch: patch({ 'vocab/strait': { ...STRAIT, hidden: true } }) } });
      await screen(page, 'vlearn');
      for (let i = 0; i < 5; i++) {
        await toAsk(page);
        const cue = (await page.getByTestId('vm-cue').innerText()).replace(/\s*Vergangenheit$/, '').trim(); // „Vergangenheit“ steht als Zusatz dabei
        const e = LIST.find((x) => cue.endsWith(x.d) && x.trap.some((y) => /^[a-z]+$/.test(y.w)));
        if (!e) {
          await page.getByTestId('vm-dunno').click();
          continue;
        }
        const trap = e.trap.find((y) => /^[a-z]+$/.test(y.w))!;
        await page.clock.setFixedTime(new Date(NOW + 9000));
        await typeInGap(page, trap.w);
        await page.getByTestId('vm-check').click();
        await expect(page.getByTestId('vm-why')).toContainText(trap.de);
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, '7-verwechslung');
        await page.getByTestId('vm-next').click();
        await expect(page.getByTestId('vm-intro-trap').first()).toContainText(trap.de);
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, '8-einfuehrung-verwechslung');
        expect(errors).toEqual([]);
        return;
      }
      throw new Error('keine Alltagskarte mit Verwechslung in den ersten fünf');
    });

    test('Pausieren und Wieder üben; Karte „Alltagswörter bis B2+“', async ({ page }) => {
      const safe = LIST.find((e) => e.lvl === 'B1')!;
      const own = { id: 'own', word: safe.w, de: safe.d, pos: 'verb', ex: safe.s[0]!.x, state: 'learning', src: 'lookup', alltag: { r: safe.r, lvl: 'B1' }, lex: lex(6, NOW + 20 * D) };
      // Ein eigenes Wort weiter hinten in der Liste, ohne Kennzeichen: es zählt in den Balken trotzdem schon.
      const later = { id: 'later', word: 'creepy', de: 'unheimlich', pos: 'adjective', ex: 'That old house is [creepy].', state: 'learning', src: 'lookup', lex: lex(6, NOW + 20 * D) };
      const { errors } = await bootAt(page, { name: 'vword', path: 'vocab/strait' }, { migrated: false, theme: THEME, fake: { patch: patch({ 'vocab/own': own, 'vocab/later': later }) } });
      await screen(page, 'vword');
      await page.getByTestId('vw-pause').click();
      await expect(page.getByTestId('vw-paused')).toContainText('Dein Lernstand bleibt.');
      await expect(page.getByTestId('vw-pause')).toContainText('Wieder üben');
      await expect.poll(async () => (await dump(page))['vocab/strait']!.hidden).toBe(true);
      expect((await dump(page))['vocab/strait']!.lex).toEqual(lex(4, NOW - 2 * D));
      // Ein pausiertes Wort nennt keinen Termin und keinen nächsten Schritt.
      await expect(page.getByTestId('vw-stage')).not.toContainText('heute dran');
      await expect(page.getByTestId('vw-next')).toHaveCount(0);
      await page.getByTestId('vw-paused').scrollIntoViewIfNeeded();
      await shot(page, '4-pausiert');
      await page.getByTestId('tab-vocab').click();
      await screen(page, 'vocab');
      await expect(page.getByTestId('vw-alltag-B1')).toHaveAttribute('data-safe', '1');
      await expect(page.getByTestId('vw-alltag-B1')).toContainText('1 sicher · 0 fast');
      await expect(page.getByTestId('vw-alltag-B2')).toHaveAttribute('data-safe', '1');
      expect((await dump(page))['vocab/later']!.alltag).toBeUndefined();
      expect(Number(await page.getByTestId('vw-alltag-B1').getAttribute('data-total'))).toBeGreaterThan(1);
      await expect(page.getByTestId('vw-alltag')).toHaveCount(1);
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, '5-reiter');
      await page.getByTestId('vw-chip-paused').click();
      await page.locator('[data-testid="vw-word"][data-path="vocab/strait"]').click();
      await screen(page, 'vword');
      await page.getByTestId('vw-pause').click();
      await expect(page.getByTestId('vw-paused')).toHaveCount(0);
      await expect.poll(async () => (await dump(page))['vocab/strait']!.hidden).toBe(false);
      expect((await dump(page))['vocab/strait']!.rest).toMatchObject({ on: 0, by: 'user' });
      expect(errors).toEqual([]);
    });

    test('Alltags-Check: 20 Wörter am Stück; was fehlt, zeigt kurz die Rückmeldung; am Ende steht beides; Gewusstes ist „fast sicher“', async ({ page }) => {
      test.setTimeout(90_000);
      const { errors } = await bootAt(page, { name: 'vocab' }, { migrated: false, theme: THEME, fake: { patch: patch() } });
      await screen(page, 'vocab');
      await page.getByTestId('vw-alltag-check').click();
      await screen(page, 'vlearn');
      const known: Entry[] = [];
      const missed: Entry[] = [];
      let trapped = false;
      for (let i = 0; i < 20; i++) {
        await expect(page.getByTestId('vm-progress')).toHaveText(`${i + 1} von 20`);
        const cue = (await page.getByTestId('vm-cue').innerText()).replace(/\s*Vergangenheit$/, '').trim(); // „Vergangenheit“ steht als Zusatz dabei
        const text = await page.getByTestId('vlearn').innerText();
        // Eintrag über Bedeutung und Satz (dieselbe Bedeutung haben auch andere Wörter).
        const e = LIST.find((x) => cue.endsWith(`: ${x.d}`) && x.s.some((s) => text.replace(/\s+/g, ' ').includes(s.x.split('[')[0]!.trim())))!;
        if (i === 0) {
          expect(await layoutProblems(page)).toEqual([]);
          await shot(page, '9-check');
        }
        await page.clock.setFixedTime(new Date(NOW + (i + 1) * 4000));
        if (i < 3) {
          await typeInGap(page, /\[([^\]]+)\]/.exec(e.s[0]!.x)![1]!);
          await page.getByTestId('vm-check').click();
          known.push(e);
          // Sofort gewusst: gleich das nächste Wort, keine Rückmeldung.
          await expect(page.getByTestId('vm-next')).toHaveCount(0);
          continue;
        }
        missed.push(e);
        const trap = e.trap.find((y) => /^[a-z]+$/.test(y.w));
        if (trap && !trapped) {
          trapped = true;
          await typeInGap(page, trap.w);
          await page.getByTestId('vm-check').click();
          await expect(page.getByTestId('vm-why')).toContainText(trap.de);
          await shot(page, '9b-check-falsch');
        } else await page.getByTestId('vm-dunno').click();
        await expect(page.getByTestId('vlearn')).toContainText('Kommt in den nächsten Tagen dran.');
        await expect(page.getByTestId('vm-retype')).toHaveCount(0);
        if (i === 4) expect(await layoutProblems(page)).toEqual([]);
        await page.getByTestId('vm-next').click();
        await expect(page.getByTestId('vm-intro')).toHaveCount(0);
      }
      expect(trapped).toBe(true);
      await expect(page.getByTestId('vm-done')).toContainText('3 von 20 sofort gewusst');
      await expect(page.getByTestId('vm-done-known')).toContainText(known[0]!.w);
      await expect(page.getByTestId('vm-done-known')).toContainText('Kontrolle in etwa 2 Wochen');
      await expect(page.getByTestId('vm-done-missed')).toContainText('Das lernst du in den nächsten Tagen, etwa 5 am Tag');
      await expect(page.getByTestId('vm-ck-list').locator('li')).toHaveCount(17);
      await expect(page.getByTestId('vm-ck-list').locator('li').first()).toContainText(missed[0]!.w);
      await expect(page.getByTestId('vm-done-min')).toContainText('Extra');
      // Kein zweiter Satz mit anderer Zahl (Kap. 2 Nr. 2).
      await expect(page.getByTestId('vm-done')).not.toContainText('abgefragt');
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, '10-check-ende');
      await expect.poll(async () => ((await dump(page))['app/profile']!.alltag as { up?: number[] } | undefined)?.up).toEqual(missed.map((e) => e.r));
      await page.getByTestId('vm-back').click();
      await screen(page, 'vocab');
      const sum = (attr: string) => page.locator('[data-testid^="vw-alltag-"][data-safe]').evaluateAll((l, a) => l.reduce((n, x) => n + Number(x.getAttribute(a)), 0), attr);
      expect(await sum('data-safe')).toBe(0);
      expect(await sum('data-almost')).toBe(known.length);
      await shot(page, '11-balken-nach-check');
      expect(errors).toEqual([]);
    });

    test('Einstellung „Neue Wörter“: Alltag zuerst ist Standard, „Alles gemischt“ bleibt gespeichert', async ({ page }) => {
      const { errors } = await bootAt(page, { name: 'today' }, { migrated: false, theme: THEME, fake: { patch: patch() } });
      await openSettings(page);
      const focus = page.getByTestId('vs-focus');
      await expect(page.getByTestId('vs-focus-alltag')).toHaveAttribute('aria-checked', 'true');
      await focus.scrollIntoViewIfNeeded();
      await shot(page, '6-einstellung');
      await page.getByTestId('vs-focus-mix').click();
      await expect.poll(async () => (await dump(page))['app/profile']!.newFocus).toBe('mix');
      await expect(page.getByTestId('vs-focus-mix')).toHaveAttribute('aria-checked', 'true');
      expect(await layoutProblems(page)).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
