import { expect, test, type Page } from '@playwright/test';
import { bootAt, layoutProblems, MIGRATED, openSettings, SEED_EVENING, screen } from './fixtures';
import { dump } from './trainerHelpers';

// Offensive O8 Punkt 1: eigener Satz in der Wörter-App, ohne auf Claude zu warten. Ein Wort auf Stufe 6, dessen Benutzen-Abruf „ohne Satz“ ansteht.

type Doc = Record<string, unknown>;
const NOW = Date.parse(SEED_EVENING);
const D = 86_400_000;
const PATH = 'vocab/achieve';
const SENT = 'We cannot achieve the launch date without more people.';

function lex(): Doc {
  const t = NOW - 30 * D;
  const day = new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const fs = { s: 20, d: 2.1, st: 2, reps: 5, lapses: 0, last: NOW - 20 * D, sd: 20, ls: 0 };
  return {
    v: 1, k: 'w', of: null, core: null, sense: null, lv: 6,
    u: { due: NOW + 30 * D, ...fs }, b: { due: NOW - D, ...fs },
    day, dayU: null, step: null, ev: { f: [], o: 0, s: 0 }, sn: [['a', day]], gr: null, reg: null, pri: 'edge', lc: 0, pair: null, mv: 0, sync: NOW - 2 * D, mig: null, intro: day,
    fq: { l: 'gap', c: 0, h: { gap: [4, 4], nosent: [4, 4] }, nb: 2, ak: null, ew: [] },
  };
}
const patch = (): Record<string, Doc> => ({
  'app/schema': { ...MIGRATED['app/schema'], vocabModule: { v: 1, t: NOW - 3_600_000, state: 'done' } },
  'app/profile': { vcfg: { min: 15, ret: 0.9, mod: 1 }, newPerDay: 0 },
  [PATH]: { lex: lex() },
});
const evOf = async (page: Page): Promise<unknown> => ((((await dump(page))[PATH] as Doc).lex as Doc).ev as Doc).o;
const vlogN = async (page: Page): Promise<number> =>
  Object.entries(await dump(page)).filter(([p]) => /^vlog\/\d/.test(p)).reduce((n, [, d]) => n + Object.values((d.e as Doc | undefined) ?? {}).filter(Boolean).length, 0);
const setDelay = (page: Page, ms: number) => page.evaluate((x) => (window as unknown as { __LINGO_FAKE__: { setSampleDelay(n: number): void } }).__LINGO_FAKE__.setSampleDelay(x), ms);

async function toOwn(page: Page, fake: Record<string, unknown> = {}): Promise<string[]> {
  const { errors } = await bootAt(page, { name: 'vlearn', kind: 'pflicht' }, { migrated: false, fake: { patch: patch(), ...fake } });
  await screen(page, 'vlearn');
  const go = page.getByTestId('vm-start-go');
  await expect(go.or(page.getByTestId('vm-use-input')).first()).toBeVisible();
  if (await go.isVisible()) await go.click();
  await expect(page.getByTestId('vm-use-input')).toBeVisible();
  await page.getByTestId('vm-use-input').fill(SENT);
  return errors;
}

test.describe('Handy 390', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('weiter ohne zu warten: Ergebnis am Ende der Runde, einmal gebucht', async ({ page }) => {
    const errors = await toOwn(page, { sampleDelayMs: 2500 });
    await page.getByTestId('vm-use-check').click();
    const on = page.getByTestId('vm-use-next-wait');
    await expect(on).toBeVisible();
    await expect(page.getByTestId('vm-use-wait')).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/o8-warten.png' });
    await page.waitForTimeout(600); // Doppeltipp-Schutz
    await on.click();
    await expect(page.getByTestId('vm-done')).toBeVisible();
    await expect(page.getByTestId('vm-late-item')).toHaveAttribute('data-state', 'open');
    await expect(page.getByTestId('vm-late-item')).toHaveAttribute('data-v', 'ok');
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/o8-ende.png', fullPage: true });
    await expect.poll(() => evOf(page)).toBe(1);
    expect(await vlogN(page)).toBe(1);
    expect(errors).toEqual([]);
  });

  test('warten: Urteil auf der Karte, gebucht beim Weiter; am Ende keine zweite Karte', async ({ page }) => {
    const errors = await toOwn(page);
    await page.getByTestId('vm-use-check').click();
    await expect(page.getByTestId('vm-use-judged')).toBeVisible();
    expect(await vlogN(page)).toBe(0);
    await page.getByTestId('vm-use-next').click();
    await expect(page.getByTestId('vm-done')).toBeVisible();
    await expect.poll(() => vlogN(page)).toBe(1);
    await expect(page.getByTestId('vm-late')).toHaveCount(0);
    // Der eine Satz am Rundenende (Punkt 3).
    await expect(page.getByTestId('moment-line')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Nahtstelle: das Urteil trifft genau beim Tipp auf „Weiter, ohne zu warten“ ein → das Ergebnis bleibt stehen', async ({ page }) => {
    await toOwn(page, { sampleDelayMs: 900 });
    // Der Finger landet im selben Augenblick, in dem am Platz des Knopfs „Weiter“ erscheint.
    await page.evaluate(() => {
      const w = window as unknown as { hit?: number };
      new MutationObserver((_m, o) => {
        const b = document.querySelector<HTMLElement>('[data-testid="vm-use-next"]');
        if (!b) return;
        o.disconnect();
        b.click();
        w.hit = 1;
      }).observe(document.body, { childList: true, subtree: true });
    });
    await page.getByTestId('vm-use-check').click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { hit?: number }).hit)).toBe(1);
    await expect(page.getByTestId('vm-use-judged')).toBeVisible();
    await page.waitForTimeout(600);
    await expect(page.getByTestId('vm-use-judged')).toBeVisible();
    expect(await vlogN(page)).toBe(0);
    await page.getByTestId('vm-use-next').click();
    await expect(page.getByTestId('vm-done')).toBeVisible();
  });

  test('Runde verlassen, Seite neu geladen: das Ergebnis geht nicht verloren', async ({ page }) => {
    await toOwn(page, { sampleDelayMs: 60_000, persist: true, sampleGranted: true, capabilities: { permissions: true } });
    await page.getByTestId('vm-use-check').click();
    await expect(page.getByTestId('vm-use-next-wait')).toBeVisible();
    expect(await vlogN(page)).toBe(0);
    await page.addInitScript(() => {
      const w = window as unknown as { __LINGO_FAKE_OPTIONS__?: { sampleDelayMs?: number } };
      if (w.__LINGO_FAKE_OPTIONS__) w.__LINGO_FAKE_OPTIONS__.sampleDelayMs = 0;
    });
    await page.goto(page.url().replace(/#.*$/, ''));
    await setDelay(page, 0);
    await expect.poll(() => vlogN(page), { timeout: 15_000 }).toBe(1);
    expect(await evOf(page)).toBe(1);
  });
});

test('Einstellungen › Stimme: Schalter „Claude-Stimme“ nur, wo es sie gibt; ausgeschaltet im Seitenmenü steht es dabei; Escape schließt nur das Blatt', async ({ page }) => {
  // Fähigkeit `tts` nachbilden: jede Ausgabe lehnt die Plattform ab (im Berechtigungsmenü ausgeschaltet).
  await page.addInitScript(() => {
    type Host = { use(n: string): Promise<unknown> };
    const deny = () => Promise.reject(Object.assign(new Error('not granted'), { code: 'not_granted' }));
    const tts = new Proxy(deny, { get: (_t, k) => (k === 'soundButton' ? () => Promise.resolve(null) : k === 'then' ? undefined : k === 'stop' ? () => Promise.resolve() : deny), apply: () => deny() });
const orig = Object.defineProperty.bind(Object);
    Object.defineProperty = ((o: object, k: PropertyKey, d: PropertyDescriptor) => {
      if (o !== window || k !== 'claude') return orig(o, k, d);
      const v = d.value as Host;
      return orig(o, k, { ...d, value: { ...v, use: (n: string) => (n === 'tts' ? Promise.resolve(tts) : v.use(n)) } });
    }) as typeof Object.defineProperty;
    (window as unknown as { esc: boolean[] }).esc = [];
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') (window as unknown as { esc: boolean[] }).esc.push(e.defaultPrevented);
    });
  });
  await bootAt(page, { name: 'vword', path: PATH }, { migrated: false, fake: { patch: patch() } });
  await screen(page, 'vword');
  await openSettings(page);
  const sw = page.getByTestId('voice-claude');
  await sw.scrollIntoViewIfNeeded();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('voice-section')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { esc: boolean[] }).esc)).toEqual([true]);
  // Vorlesen: die Plattform lehnt ab → der Schalter ruht und sagt, warum.
  await page.locator('[data-screen="vword"]').getByRole('button', { name: /Vorlesen|Anhören|vorlesen|anhören/ }).first().click();
  await openSettings(page);
  await expect(page.getByTestId('voice-claude-denied')).toBeVisible();
  await expect(page.getByTestId('voice-claude')).toBeDisabled();
});

// Emrah 30.12.2026 („Warum wird in Claude oder Chrome nicht mehr die Claude Stimme verwendet??“): Claude begrenzt das Vorlesen. Die App wartet genau so
// lange, wie Claude sagt, und nimmt danach wieder die Claude-Stimme; bis dahin steht in den Einstellungen, warum die eigene Stimme spricht.
test('Claude begrenzt das Vorlesen: kurz die eigene Stimme mit Hinweis, danach wieder die Claude-Stimme', async ({ page }) => {
  await page.addInitScript(() => {
    type Host = { use(n: string): Promise<unknown> };
    type Said = { asked: number; spoken: string[]; limit: number };
    const said: Said = { asked: 0, spoken: [], limit: 0 };
    (window as unknown as { claudeSaid: Said }).claudeSaid = said;
    let line: ((e: { line: number; id?: string }) => void) | null = null;
    const tts = {
      soundButton: () => Promise.resolve(false),
      stop: () => Promise.resolve(),
      active: () => false,
      onLine: (fn: typeof line) => ((line = fn), () => (line = null)),
      speak: (lines: { text: string; id?: string }[]) => {
        said.asked += 1;
        if (said.limit) return Promise.reject(Object.assign(new Error('limit'), { code: 'rate_limited', retryAfterMs: said.limit }));
        said.spoken.push(lines.map((l) => l.text).join(' '));
        line?.({ line: 0, id: lines[0]!.id });
        return Promise.resolve({ playedMs: 1 });
      },
    };
    const orig = Object.defineProperty.bind(Object);
    Object.defineProperty = ((o: object, k: PropertyKey, d: PropertyDescriptor) => {
      if (o !== window || k !== 'claude') return orig(o, k, d);
      const v = d.value as Host;
      return orig(o, k, { ...d, value: { ...v, use: (n: string) => (n === 'tts' ? Promise.resolve(tts) : v.use(n)) } });
    }) as typeof Object.defineProperty;
  });
  type Said = { asked: number; spoken: string[]; limit: number };
  const said = (): Promise<Said> => page.evaluate(() => ({ ...(window as unknown as { claudeSaid: Said }).claudeSaid }));
  const limit = (ms: number): Promise<void> => page.evaluate((v) => void ((window as unknown as { claudeSaid: Said }).claudeSaid.limit = v), ms);
  const listen = () => page.locator('[data-screen="vword"]').getByRole('button', { name: /Vorlesen|Anhören|vorlesen|anhören/ }).first().click();
  await bootAt(page, { name: 'vword', path: PATH }, { migrated: false, fake: { patch: patch() } });
  await screen(page, 'vword');
  await listen();
  await expect.poll(async () => (await said()).spoken.length).toBe(1);
  await limit(12_000);
  await listen();
  await expect.poll(async () => (await said()).asked).toBe(2);
  await openSettings(page);
  await page.getByTestId('voice-claude-state').scrollIntoViewIfNeeded();
  await expect(page.getByTestId('voice-claude-state')).toContainText('Claude begrenzt gerade das Vorlesen. Bis etwa');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/claude-stimme.png` });
  await expect(page.getByTestId('voice-claude-state')).toHaveText('Bereit: Vorgelesen wird mit der Claude-Stimme.', { timeout: 15_000 });
  await page.keyboard.press('Escape');
  await limit(0);
  // Spricht die eigene Stimme noch, hält der erste Tipp sie an; der nächste liest wieder vor.
  await expect(async () => {
    await listen();
    expect((await said()).spoken.length).toBe(2);
  }).toPass({ timeout: 8_000 });
});

test('ohne Claude-Stimme kein Schalter', async ({ page }) => {
  await bootAt(page, { name: 'overview' }, { fake: { patch: patch(), capabilities: { tts: false } } });
  await screen(page, 'overview');
  await openSettings(page);
  await expect(page.getByTestId('voice-section')).toBeVisible();
  await expect(page.getByTestId('voice-claude')).toHaveCount(0);
});
