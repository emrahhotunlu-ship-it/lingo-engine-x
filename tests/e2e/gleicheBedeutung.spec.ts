import { expect, test } from '@playwright/test';
import { bootAt, layoutProblems, MIGRATED, SEED_EVENING, screen } from './fixtures';
import { typeInGap } from './learnHelpers';
import { dump } from './trainerHelpers';

// Emrah 26.12.2026: Auf „Alles in allem“ passen zwei seiner Karten. Tippt er die andere, steht da „Auch richtig“ mit dem gesuchten Wort – kein
// Fehler am Wort. Eine Wendung mit anderem Sinn bleibt falsch. Nur erfundene Daten.

type Doc = Record<string, unknown>;
const NOW = Date.parse(SEED_EVENING);
const D = 86_400_000;

function lex(due: number): Doc {
  const t = NOW - 30 * D;
  const day = new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const fs = { s: 12, d: 3, st: 2, reps: 4, lapses: 0, last: t, sd: 5, ls: 0 };
  return {
    v: 1, k: 'ch', of: null, core: null, sense: null, lv: 4,
    u: { due: NOW + 20 * D, ...fs }, b: { due, ...fs },
    day: null, dayU: null, step: null, ev: { f: [day, day], o: 0, s: 0 }, sn: [['a', day]], gr: null, reg: null, pri: 'core', lc: 0, pair: null, mv: 0,
    sync: NOW, mig: null, intro: day, fq: { l: 'meaning', c: 0, h: {}, nb: 0, ak: null, ew: [] },
  };
}

const patch: Record<string, Doc> = {
  'app/schema': { ...MIGRATED['app/schema'], vocabModule: { v: 1, t: NOW - 3_600_000, state: 'done' } },
  'app/profile': { vcfg: { min: 15, ret: 0.9, mod: 1 }, newPerDay: 0 },
  'vocab/all-things-considered': { id: 'all-things-considered', word: 'all things considered', de: 'Alles in allem', pos: 'phrase', ex: '[All things considered], the second offer is the better fit.', state: 'learning', lex: lex(NOW - D) },
  'vocab/on-balance': { id: 'on-balance', word: 'on balance', de: 'alles in allem / unterm Strich', pos: 'phrase', ex: '[On balance], we made the right choice.', state: 'learning', lex: lex(NOW + 20 * D) },
};

for (const vp of [{ name: 'Handy 390', o: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } }, { name: 'Laptop', o: { viewport: { width: 1280, height: 800 } } }])
  test.describe(vp.name, () => {
    test.use(vp.o);

    test('die andere Wendung derselben Bedeutung: „Auch richtig“, das gesuchte Wort steht dabei, kein Fehler gebucht', async ({ page }) => {
      const { errors } = await bootAt(page, { name: 'vlearn', kind: 'pflicht' }, { migrated: false, fake: { patch } });
      await screen(page, 'vlearn');
      await page.getByTestId('vm-start-go').click();
      await expect(page.getByTestId('vlearn')).toContainText('Alles in allem');
      await page.clock.setFixedTime(new Date(NOW + 60_000));
      await typeInGap(page, 'on balance');
      await page.getByTestId('vm-check').click();
      await expect(page.getByTestId('vm-line')).toContainText('on balance ✓');
      await expect(page.getByTestId('vm-line')).toContainText(/all things considered/i);
      await expect(page.getByTestId('vm-why')).toContainText('on balance passt hier auch.');
      expect(await layoutProblems(page)).toEqual([]);
      await page.getByTestId('vm-next').click();
      await expect.poll(async () => ((await dump(page))['vocab/all-things-considered']?.lex as Doc).sync).not.toBe(NOW);
      const l = (await dump(page))['vocab/all-things-considered']!.lex as Doc;
      expect(l.lc).toBe(0);
      expect(l.lv).toBe(4);
      expect(errors).toEqual([]);
    });
  });
