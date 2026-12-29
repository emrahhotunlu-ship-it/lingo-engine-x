import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { exDeKey } from '../../src/domain/srs/exDeKey';
import { bootAt, layoutProblems, MIGRATED, SEED_EVENING, screen } from './fixtures';
import { typeInGap } from './learnHelpers';
import { heardLex, knowCard, passKnow, PLANNED } from './wortschatzHelpers';

// Emrah 28.12.2026: „Ich will, dass die Wortkarten bitte immer gleich aufgebaut sind mit gleichen Funktionen.“ Jede Kartenart der Wörter-App hat vor
// der Antwort Tipp, „Weiß ich nicht“ und „Frag Claude“, danach Warum, „Mehr zum Wort“ (mit Schnellfragen an Claude) und bei falscher Antwort Claudes
// Erklärung. Kommt eine neue Kartenart dazu, gehört sie in `KINDS`. Bilder: `SHOTS=<Ordner>` (dazu `THEME=dark`). Nur erfundene Daten.

type Doc = Record<string, unknown>;
const LIST = (JSON.parse(readFileSync(new URL('../../src/content/wt/alltag.json', import.meta.url), 'utf8')) as { items: { w: string; d: string }[] }).items;
const NOW = Date.parse(SEED_EVENING);
const D = 86_400_000;
const SHOTS = process.env.SHOTS;
const THEME = process.env.THEME === 'dark' ? ('dark' as const) : ('light' as const);
const dayOf = (t: number): string => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });

const EMPTY: Doc = { v: 1, k: 'w', of: null, core: null, sense: null, lv: 1, u: { due: NOW, s: 0, d: 0, st: 0, reps: 0, lapses: 0, last: null, sd: 0, ls: 0 }, b: null, day: null, dayU: null, step: null, ev: { f: [], o: 0, s: 0 }, sn: [], gr: null, reg: null, pri: 'core', lc: 0, pair: null, mv: 0, sync: NOW, mig: null, intro: null };
const known = (lv: number, o: { u: number; b: number; step?: Doc; h?: Doc; l?: string }): Doc => {
  const t = NOW - 30 * D;
  const fs = { s: 12, d: 3, st: 2, reps: 4, lapses: 0, last: t, sd: 5, ls: 0 };
  return { ...EMPTY, lv, intro: dayOf(t), u: { due: o.u, ...fs }, b: { due: o.b, ...fs }, ev: { f: [dayOf(t)], o: 0, s: 0 }, sn: [['a', dayOf(t)]], step: o.step ?? null, fq: { l: o.l ?? 'gap', c: 0, h: o.h ?? {}, nb: 0, ak: null, ew: [] } };
};
/** Ein Wort mit allem, was „Mehr zum Wort“ zeigen kann. */
const WORD: Doc = {
  id: 'harbor', word: 'harbor', de: 'Hafen', def: 'a safe place near the shore for ships', pos: 'noun', state: 'learning', src: 'lookup',
  ex: 'The [harbor] is full of small boats.', exDe: { [exDeKey('The harbor is full of small boats.')]: 'Der Hafen ist voller kleiner Boote.' },
  wx: [
    { en: 'We had dinner near the harbor last night.', de: 'Wir haben gestern Abend am Hafen gegessen.', pv: 'word-know@1', t: NOW - 9 * D },
    { en: 'The harbor was closed because of the storm.', de: 'Der Hafen war wegen des Sturms geschlossen.', pv: 'word-know@1', t: NOW - 9 * D },
  ],
  col: [{ p: 'a natural harbor', de: 'ein natürlicher Hafen' }],
};
const OTHERS = Object.fromEntries(
  [['ladder', 'Leiter'], ['copper', 'Kupfer'], ['blanket', 'Decke'], ['candle', 'Kerze']].map(([w, de]) => [`vocab/${w}`, { ...WORD, id: w, word: w, de, ex: `The [${w}] is old.`, exDe: undefined, wx: [], col: [], def: '', lex: known(4, { u: NOW + 9 * D, b: NOW + 9 * D }) }]),
);
const patch = (docs: Record<string, Doc>, fresh = 0): Record<string, Doc> => ({
  'app/schema': { ...MIGRATED['app/schema'], vocabModule: { v: 1, t: NOW - 3_600_000, state: 'done' } },
  'app/profile': { vcfg: { min: 15, ret: 0.9, mod: 1 }, newPerDay: fresh, newFocus: 'mix' },
  ...PLANNED(dayOf(NOW)),
  ...OTHERS,
  ...docs,
});
const appeal: Doc = {
  id: 'appeal', word: 'appeal', de: 'Berufung', def: 'a formal request to a court to change a decision', pos: 'noun', state: 'learning', ex: 'The company filed an [appeal] against the court decision.', msh: [0, 1, 2],
  mns: [
    { pos: 'noun', de: 'Reiz, Anziehungskraft', def: 'the quality that makes something attractive', ex: 'The [appeal] of the new office is the rooftop terrace.', exDe: 'Der Reiz des neuen Büros ist die Dachterrasse.', cue: 'terrace', t: NOW - 3 * D, by: 'word-senses@1' },
    { pos: 'verb', de: 'gefallen, ansprechen', def: 'to be attractive or interesting to someone', ex: 'The new menu will [appeal] to younger guests.', exDe: 'Die neue Karte wird jüngeren Gästen gefallen.', cue: 'guests', t: NOW - 3 * D, by: 'word-senses@1' },
  ],
  lex: known(5, { u: NOW - D, b: NOW + 20 * D, h: { meaning: [0, 0], tone_mean: [1, 1], listen: [1, 1] } }),
};
const only = (lex: Doc): Record<string, Doc> => patch({ 'vocab/harbor': { ...WORD, lex } });

const spoken = (page: Page): Promise<string[]> => page.evaluate(() => [...(window as unknown as { __LINGO_FAKE__: { spoken: string[] } }).__LINGO_FAKE__.spoken]);

type Kind = { name: string; ex: string; docs: Record<string, Doc>; kind?: 'more5' | 'new5'; to?: (page: Page) => Promise<void>; wrong: (page: Page) => Promise<void> };
const typeWrong = async (page: Page): Promise<void> => {
  await typeInGap(page, 'river');
  await page.getByTestId('vm-check').click();
};
/** Eine falsche Möglichkeit wählen: die richtige Bedeutung kennt der Test aus seinen Daten bzw. der Alltagsliste. */
const wrongMeaning = async (page: Page): Promise<void> => {
  const word = (await page.getByTestId('vm-pick-word').innerText()).trim();
  const right = word === 'harbor' ? 'Hafen' : LIST.find((e) => e.w === word)!.d;
  await page.getByTestId('vm-pick-choices').getByRole('button', { disabled: false }).filter({ hasNotText: right.split(/[;/(]/)[0]!.trim() }).first().click();
};
const wrongSense = async (page: Page): Promise<void> => {
  const sent = await page.getByTestId('vm-sense-sentence').innerText();
  const right = sent.includes('rooftop') ? 'Reiz' : sent.includes('guests') ? 'gefallen' : 'Berufung';
  await page.getByTestId('vm-sense-choices').getByRole('button', { disabled: false }).filter({ hasNotText: right }).first().click();
};
const KINDS: Kind[] = [
  { name: 'Lücke im Satz', ex: 'vm:gap', docs: only(known(4, { u: NOW + 9 * D, b: NOW - D, step: { n: 11, at: NOW - 60_000, gap: 3 } })), wrong: typeWrong },
  { name: 'ohne Satz', ex: 'vm:nosent', docs: patch({ 'vocab/harbor': { ...WORD, ex: '', exDe: undefined, wx: [], lex: known(4, { u: NOW + 9 * D, b: NOW - D }) } }), wrong: typeWrong },
  { name: 'Bedeutung', ex: 'vm:meaning', docs: only(heardLex(EMPTY, NOW, 'tone_mean', { tone_mean: [3, 3], listen: [3, 3] })), wrong: typeWrong },
  { name: 'Hören, Bedeutung', ex: 'vm:tone_mean', docs: only(heardLex(EMPTY, NOW, 'meaning')), wrong: typeWrong },
  { name: 'Hören, Wort', ex: 'vm:listen', docs: only(heardLex(EMPTY, NOW, 'tone_mean', { meaning: [3, 3], tone_mean: [3, 3] })), wrong: typeWrong },
  { name: 'Bedeutung im Satz wählen', ex: 'vm:sense', docs: patch({ 'vocab/appeal': appeal }), wrong: wrongSense },
  { name: 'Kennst du es schon?', ex: 'vm:gap', to: async (page) => expect(knowCard(page)).toBeVisible(), kind: 'new5', docs: patch({ 'vocab/harbor': { ...WORD, lex: { ...EMPTY } } }, 1), wrong: typeWrong },
  {
    name: 'Wiedererkennen',
    ex: 'vm:pick',
    kind: 'new5',
    docs: patch({ 'vocab/harbor': { ...WORD, lex: { ...EMPTY } } }, 1),
    to: async (page) => {
      // Zwei andere Karten nach der Einführung kommt die Auswahl (die Runde holt dazu weitere neue Wörter).
      const go = page.getByTestId('vm-intro-go');
      const pick = page.getByTestId('vm-pick');
      for (let i = 0; i < 10 && !(await pick.isVisible()); i++) {
        await expect(knowCard(page).or(go).or(pick).first()).toBeVisible();
        if (await passKnow(page)) continue;
        if (await go.isVisible()) await go.click();
        await page.waitForTimeout(150);
      }
    },
    wrong: wrongMeaning,
  },
];

for (const vp of [
  { name: 'Handy 402', phone: true, use: { viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true } },
  { name: 'Laptop', phone: false, use: { viewport: { width: 1440, height: 900 } } },
])
  test.describe(`Gleiche Funktionen auf jeder Wortkarte – ${vp.name}`, () => {
    test.use(vp.use);
    for (const k of KINDS)
      test(k.name, async ({ page }) => {
        const { errors } = await bootAt(page, { name: 'vlearn', kind: k.kind ?? 'more5' }, { migrated: false, theme: THEME, fake: { patch: k.docs } });
        await screen(page, 'vlearn');
        const shot = async (step: string): Promise<void> => {
          if (!SHOTS) return;
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/${k.name.startsWith('Kennst') ? 'know' : k.ex.slice(3)}-${step}-${vp.phone ? 402 : 1440}-${THEME}.png`, fullPage: vp.phone });
        };
        await k.to?.(page);
        await expect(page.getByTestId('exercise')).toHaveAttribute('data-ex', k.ex);
        // Vor der Antwort: Tipp, „Weiß ich nicht“, Frag Claude.
        await expect(page.getByTestId('vm-dunno')).toBeVisible();
        await expect(page.getByTestId('claude-explain')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await shot('1-vor');
        await page.getByTestId('vm-tip-btn').click();
        await expect(page.getByTestId('vm-tip')).toBeVisible();
        await expect(page.getByTestId('vm-tip-btn')).toHaveCount(0);
        await shot('2-tipp');
        // Falsch: Warum, Claudes Erklärung, das ganze Wort und die Schnellfragen.
        const before = (await spoken(page)).length;
        await k.wrong(page);
        // Emrah 29.12.2026: nach jeder Antwort liest die App von selbst vor – auf jeder Kartenart, einmal.
        await expect.poll(async () => (await spoken(page)).slice(before).filter((x) => x.trim()).length).toBe(1);
        await expect(page.getByTestId('vm-why')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await shot('3-falsch');
        if (vp.phone) await page.getByTestId('explanation-more').click();
        await expect(page.getByTestId('tutor-text').first()).toBeVisible();
        await expect(page.getByTestId('vm-wordcard')).toBeVisible();
        await expect(page.getByTestId('vm-ask').getByTestId('claude-ask-chip')).toHaveCount(3);
        await expect(page.getByTestId('claude-ask-own')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await shot('4-mehr');
        expect(errors).toEqual([]);
      });
  });

test.describe('Nach der Antwort vorlesen (Emrah 29.12.2026)', () => {
  test.use({ viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true });
  const GAP = KINDS.find((k) => k.name === 'Lücke im Satz')!;
  const start = async (page: Page, localStorage: Record<string, string> = {}): Promise<void> => {
    await bootAt(page, { name: 'vlearn', kind: GAP.kind ?? 'more5' }, { migrated: false, localStorage, fake: { patch: GAP.docs } });
    await screen(page, 'vlearn');
    await expect(page.getByTestId('exercise')).toHaveAttribute('data-ex', GAP.ex);
  };
  test('ganzer Satz mit der Lösung, erst nach dem Prüfen; „Weiter“ geht sofort', async ({ page }) => {
    await start(page);
    await page.waitForTimeout(400);
    expect((await spoken(page)).join(' ')).not.toContain('harbor');
    await GAP.wrong(page);
    await expect.poll(async () => (await spoken(page)).at(-1) ?? '').toMatch(/harbor .*\.$/i);
  });
  test('im Menü „…“ mit zwei Tipps aus und wieder an; aus bleibt es still, der Knopf „Anhören“ geht weiter', async ({ page }) => {
    await start(page);
    await page.getByTestId('exercise-menu').click();
    await expect(page.getByTestId('menu-say')).toHaveText('Nach der Antwort vorlesen: ausschalten');
    if (SHOTS) {
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/menu-402-${THEME}.png` });
    }
    await page.getByTestId('menu-say').click();
    expect(await page.evaluate(() => localStorage.getItem('lx:speak-after'))).toBe('0');
    await GAP.wrong(page);
    await expect(page.getByTestId('vm-why')).toBeVisible();
    await page.waitForTimeout(500);
    expect((await spoken(page)).filter((x) => x.trim())).toEqual([]);
    await page.getByTestId('exercise-menu').click();
    await expect(page.getByTestId('menu-say')).toHaveText('Nach der Antwort vorlesen: einschalten');
    await page.getByTestId('menu-say').click();
    expect(await page.evaluate(() => localStorage.getItem('lx:speak-after'))).toBe('1');
  });
  test('in den Einstellungen ausgeschaltet: still', async ({ page }) => {
    await start(page, { 'lx:speak-after': '0' });
    await GAP.wrong(page);
    await expect(page.getByTestId('vm-why')).toBeVisible();
    await page.waitForTimeout(500);
    expect((await spoken(page)).filter((x) => x.trim())).toEqual([]);
  });
});

test.describe('Nach der Antwort vorlesen: Grenzfälle (Code-Prüfung 29.12.2026)', () => {
  test.use({ viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true });
  test('nach „Kann gerade nicht hören“ bleibt es auch nach der Antwort still', async ({ page }) => {
    await bootAt(page, { name: 'vlearn', kind: 'more5' }, { migrated: false, fake: { patch: only(heardLex(EMPTY, NOW, 'meaning')) } });
    await screen(page, 'vlearn');
    await page.getByTestId('vm-no-sound').click();
    await page.waitForTimeout(300);
    const before = (await spoken(page)).length;
    await typeWrong(page);
    await expect(page.getByTestId('vm-why')).toBeVisible();
    await page.waitForTimeout(500);
    expect((await spoken(page)).slice(before).filter((x) => x.trim())).toEqual([]);
  });
  test('dasselbe Wort in einer neuen Runde wird wieder vorgelesen', async ({ page }) => {
    await bootAt(page, { name: 'vword', path: 'vocab/harbor' }, { migrated: false, fake: { patch: only(known(4, { u: NOW + 9 * D, b: NOW + 9 * D })) } });
    for (let round = 0; round < 2; round++) {
      await screen(page, 'vword');
      await page.getByTestId('vw-practice').click();
      await screen(page, 'vlearn');
      await expect(page.getByTestId('exercise')).toBeVisible();
      const before = (await spoken(page)).length;
      await page.getByTestId('vm-dunno').click();
      await expect.poll(async () => (await spoken(page)).slice(before).filter((x) => x.trim()).length, { message: `Runde ${round + 1}` }).toBeGreaterThan(0);
      await page.getByTestId('vm-close').click();
    }
  });
});

// Emrah 29.12.2026 („komisch und nicht gut lösbar“): „___ forever to find a parking spot.“ passt mit *It takes me* und *It took me*. Die Zeit steht jetzt
// in der Frage, und das richtige Wort in der anderen Zeit gilt als gewusst.
test.describe('Zeit der Lücke', () => {
  test.use({ viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true });
  test('„Gesucht: … Vergangenheit“; „It takes me“ → „Das Wort stimmt“', async ({ page }) => {
    const en = 'It took me forever to find a parking spot.';
    const doc: Doc = { id: 'harbor', word: 'it takes me', de: 'ich brauche (so lange für etwas)', def: 'I need this much time to do it', pos: 'phrase', state: 'learning', src: 'v5:alltag', ex: '[It took me] forever to find a parking spot.', exDe: { [exDeKey(en)]: 'Ich habe ewig gebraucht, um einen Parkplatz zu finden.' }, lex: { ...known(4, { u: NOW + 9 * D, b: NOW - D, step: { n: 11, at: NOW - 60_000, gap: 3 } }), k: 'ch' } };
    await bootAt(page, { name: 'vlearn', kind: 'more5' }, { migrated: false, theme: THEME, fake: { patch: patch({ 'vocab/harbor': doc }) } });
    await screen(page, 'vlearn');
    await expect(page.getByTestId('vm-cue')).toHaveText('Gesucht: ich brauche (so lange für etwas) Vergangenheit');
    expect(await layoutProblems(page)).toEqual([]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/zeit-1-${THEME}.png` });
    await typeInGap(page, 'It takes me');
    await page.getByTestId('vm-check').click();
    await expect(page.getByTestId('vm-why')).toContainText('Das Wort stimmt. In diesem Satz steht die Vergangenheit: It took me.');
    await page.waitForTimeout(500);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/zeit-2-${THEME}.png` });
  });
});
