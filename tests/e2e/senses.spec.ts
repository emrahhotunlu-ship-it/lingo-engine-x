import { expect, test, type Page } from '@playwright/test';
import { boot, bootAt, layoutProblems, MIGRATED, openTab, SEED_EVENING, screen } from './fixtures';
import { dump } from './trainerHelpers';
import { openBandMore, typeInGap } from './learnHelpers';

// Mehrere Bedeutungen je Wort (Emrah 30.11.2026, docs/umbau/vokabeln/bedeutungen.md): beim Hinzufügen legt die App im Hintergrund die zweite
// Bedeutung an DERSELBEN Karte an (`mns`; die Wortseite zeigt beide), und die Wiederholung fragt gelegentlich „Welche Bedeutung ist hier gemeint?“
// (Auswahl, Warum auch bei richtig, gebucht als Bedeutung). Emrah 10.12.2026 („stroke“): die Einführung zeigt alle Bedeutungen gleich groß; nach
// dem Prüfen zeigt alles die GEFRAGTE Bedeutung, die übrigen nur klein. Nur erfundene Daten.

type Doc = Record<string, unknown>;
const NOW = Date.parse(SEED_EVENING);
const D = 86_400_000;

const base = (): Record<string, Doc> => ({
  'app/schema': { ...MIGRATED['app/schema'], vocabModule: { v: 1, t: NOW - 3_600_000, state: 'done' } },
  'app/profile': { vcfg: { min: 15, ret: 0.9, mod: 1 } },
});

/** Eingeführtes Lexem: Stufe `lv`, Verstehen fällig (`uDue`), Benutzen in 20 Tagen; `uN` bisherige Verstehen-Abfragen. */
/** FNV-1a wie `hash32` im Modul (von außen nicht erreichbar, Isolation). */
function hash32(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}
/** Satzschlüssel in `lex.sn` (wie `sentenceKey` im Modul). */
const snKey = (en: string): string => `h${hash32(en.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim()).toString(36)}`;

function lexAt(lv: number, o: { uDue: number; uN: number; sense?: string | null; h?: Record<string, [number, number]> }): Doc {
  const t = NOW - 30 * D;
  const day = new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const fs = { s: 12, d: 3, st: 2, reps: 4, lapses: 0, last: t, sd: 5, ls: 0 };
  return {
    v: 1,
    k: 'w',
    of: null,
    core: null,
    sense: o.sense ?? null,
    lv,
    u: { due: o.uDue, ...fs },
    b: { due: NOW + 20 * D, ...fs },
    day: null,
    dayU: null,
    step: null,
    ev: { f: [day, day, day], o: 0, s: 0 },
    sn: [['a', day]],
    gr: null,
    reg: null,
    pri: 'core',
    lc: 0,
    pair: null,
    mv: 0,
    sync: NOW,
    mig: null,
    intro: day,
    fq: { l: 'gap', c: 0, h: o.h ?? { meaning: [o.uN, o.uN] }, nb: 0, ak: null, ew: [] },
  };
}

const startRound = async (page: Page) => {
  const go = page.getByTestId('vm-start-go');
  await expect(go.or(page.getByTestId('vm-sense')).first()).toBeVisible();
  if (await go.isVisible()) await go.click();
};

test.describe('Handy 390', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('Hinzufügen (Übersetzer): zweite Bedeutung an DERSELBEN Karte; Liste ein Eintrag, Wortseite zeigt beide', async ({ page }) => {
    const { errors, external } = await boot(page, { fake: { patch: base() } });
    await screen(page, 'today');
    await page.getByTestId('open-companion').tap();
    await page.getByTestId('companion-tab-translate').tap();
    await page.getByTestId('tr-input').fill('Wir müssen das Budget freigeben');
    await page.getByTestId('tr-go').tap();
    const main = page.getByTestId('tr-main');
    await expect(main).toContainText('We need to approve the budget.');
    await main.locator('button.lx-word', { hasText: 'approve' }).tap();
    await page.getByTestId('lk-save').tap();
    await expect.poll(async () => ((await dump(page))['vocab/approve']?.mns as Doc[] | undefined)?.length, { timeout: 15_000 }).toBe(1);
    const d = await dump(page);
    expect(Object.keys(d).filter((p) => p.startsWith('vocab/approve'))).toEqual(['vocab/approve']);
    expect(d['vocab/approve']).toMatchObject({ src: 'translate', sns: { pv: 'word-senses@2', n: 2 }, mrk: [0, 1] });
    expect((d['vocab/approve']!.mns as Doc[])[0]).toMatchObject({ de: 'Anziehungskraft, Reiz', by: 'word-senses@2' });
    const calls = await page.evaluate(() => (window as unknown as { __LINGO_FAKE__: { sampleCalls: { id: string | null; tier: string; cache?: unknown }[] } }).__LINGO_FAKE__.sampleCalls.filter((c) => c.id === 'word-senses'));
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ tier: 'default' });
    expect(calls[0]!.cache ?? false).toBeFalsy();

    // Liste: EIN Eintrag mit allen Bedeutungen; die Suche findet auch die zweite.
    await page.keyboard.press('Escape');
    await openTab(page, 'vocab');
    await page.getByTestId('vocab-search').fill('Anziehungskraft');
    const row = page.getByTestId('vw-word').filter({ hasText: 'approve' });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Anziehungskraft, Reiz');
    await row.tap();
    await screen(page, 'vword');
    const items = page.getByTestId('vw-sense-item');
    await expect(items).toHaveCount(2);
    await expect(items.nth(1)).toContainText('Anziehungskraft, Reiz');
    await expect(items.nth(1).getByTestId('vw-sense-def')).toHaveAttribute('lang', 'en');
    expect(await layoutProblems(page)).toEqual([]);
    expect(errors).toEqual([]);
    expect(external).toEqual([]);
  });

  test('Wörter-Reiter: ruhige Zeile „Neu ergänzt diese Woche“ für Bedeutungen aus der Pflege; Tippen öffnet das Wort', async ({ page }) => {
    const patch = {
      ...base(),
      'vocab/draft': { id: 'draft', word: 'draft', de: 'Entwurf', pos: 'noun', ex: 'I sent the first [draft] to the client.', state: 'learning', lex: lexAt(4, { uDue: NOW + 9 * D, uN: 0 }), mns: [{ pos: 'verb', de: 'entwerfen', ex: 'Can you [draft] a reply to the vendor today?', exDe: 'Kannst du heute eine Antwort an den Anbieter entwerfen?', t: NOW - D, by: 'care:sense-draft' }] },
    };
    const { errors } = await boot(page, { fake: { patch } });
    await screen(page, 'today');
    await openTab(page, 'vocab');
    const line = page.getByTestId('vw-fresh');
    await expect(line).toContainText('Neu ergänzt diese Woche:');
    await expect(line).toContainText('(entwerfen)');
    // Liste auf das Wort gefiltert (die übrigen Startdaten haben eigene, lange Zeilen): ein Eintrag mit beiden Bedeutungen.
    await page.getByTestId('vocab-search').fill('entwerfen');
    await expect(page.getByTestId('vw-word')).toHaveCount(1);
    await expect(page.getByTestId('vw-word')).toContainText('Entwurf · entwerfen');
    expect(await layoutProblems(page)).toEqual([]);
    await page.getByTestId('vw-fresh-word').tap();
    await expect(page.getByTestId('vword')).toHaveAttribute('data-path', 'vocab/draft');
    expect(errors).toEqual([]);
  });

  test('Wiederholung: „Welche Bedeutung ist hier gemeint?“ an EINER Karte – Satz der gewählten Bedeutung, Auswahl, Warum, gebucht als Bedeutung', async ({ page }) => {
    // Keine neuen Wörter heute (sonst stünden Einführungen vor der Wiederholung): nur die fällige Abfrage von „appeal“.
    const patch = {
      ...base(),
      'app/profile': { vcfg: { min: 15, ret: 0.9, mod: 1 }, newPerDay: 0 },
      'vocab/appeal': {
        id: 'appeal',
        word: 'appeal',
        de: 'Berufung',
        def: 'a formal request to a court to change a decision',
        pos: 'noun',
        ex: 'The company filed an [appeal] against the court decision.',
        state: 'learning',
        mns: [
          {
            pos: 'noun',
            de: 'Reiz, Anziehungskraft',
            def: 'the quality that makes something attractive',
            ex: 'The [appeal] of the new office is the rooftop terrace.',
            exDe: 'Der Reiz des neuen Büros ist die Dachterrasse.',
            cue: 'terrace',
            t: NOW - 3 * D,
            by: 'word-senses@1',
          },
        ],
        // Beide Bedeutungen schon gezeigt (sonst käme vorher die Lesekarte „Weitere Bedeutung“).
        msh: [0, 1],
        // Zwei Verstehen-Abfragen bisher (je eine gehört); „Bedeutung lesen“ ist die schwächste Form → die dritte ist der Platz der Auswahl.
        lex: lexAt(5, { uDue: NOW - D, uN: 2, h: { meaning: [0, 0], tone_mean: [1, 1], listen: [1, 1] } }),
      },
    };
    const { errors } = await bootAt(page, { name: 'vlearn', kind: 'pflicht' }, { migrated: false, fake: { patch } });
    await screen(page, 'vlearn');
    await startRound(page);
    const card = page.getByTestId('vm-sense');
    await expect(card).toBeVisible();
    await expect(page.getByText('Welche Bedeutung ist hier gemeint?')).toBeVisible();
    await expect(page.getByTestId('vm-sense-sentence')).toContainText('appeal');
    const opts = page.getByTestId('vm-sense-choices').getByRole('button');
    await expect(opts).toHaveCount(2);
    expect(await layoutProblems(page)).toEqual([]);
    // Antwort eine Minute nach dem Start (der Stand im Lexem gilt sonst als schon gebucht: gleiche Zeit wie `sync`).
    await page.clock.setFixedTime(new Date(NOW + 60_000));
    // Richtig ist die Bedeutung, deren Satz gezeigt wird (gewählt nach Rang); das Warum nennt die andere.
    const shown = (await page.getByTestId('vm-sense-sentence').textContent()) ?? '';
    const reiz = shown.includes('rooftop');
    await opts.filter({ hasText: reiz ? 'Reiz' : 'Berufung' }).tap();
    await expect(card).toHaveAttribute('data-state', 'ok');
    await expect(page.getByTestId('vm-why')).toContainText(reiz ? 'Hier heißt „appeal“ „Reiz, Anziehungskraft“' : 'Hier heißt „appeal“ „Berufung“');
    await expect(page.getByTestId('vm-why')).toContainText(reiz ? 'Die andere Bedeutung („Berufung“)' : 'Die andere Bedeutung („Reiz, Anziehungskraft“)');
    await expect(page.getByTestId('vm-sense-def').locator('[lang="en"]')).toHaveText(reiz ? 'the quality that makes something attractive' : 'a formal request to a court to change a decision');
    expect(await layoutProblems(page)).toEqual([]);
    await page.getByTestId('vm-next').tap();
    // Die Auswahl zählt nicht in h.meaning; sie steht als letzte Form „choice“ (nie zweimal in Folge).
    await expect.poll(async () => (((await dump(page))['vocab/appeal']?.lex as Doc | undefined)?.fq as Doc | undefined)?.l).toBe('choice');
    const d = await dump(page);
    const tuples = Object.entries(d)
      .filter(([p]) => p.startsWith('vlog/'))
      .flatMap(([, v]) => Object.values((v.e as Doc) ?? {})) as unknown[][];
    const t = tuples.find((x) => x[1] === 'vocab/appeal')!;
    expect(t[3]).toBe('meaning');
    expect((t[11] as number) & 256).toBe(256);
    expect(errors).toEqual([]);
  });
  test('Einführung (Emrah 10.12.2026, „alle gleich lernen“): alle drei Bedeutungen gleich groß, je Wortart, Definition, Satz mit Übersetzung', async ({ page }) => {
    const fresh = { ...lexAt(1, { uDue: NOW, uN: 0 }), intro: null, b: null, ev: { f: [], o: 0, s: 0 }, sn: [], fq: undefined };
    const patch = {
      ...base(),
      // „Alles gemischt“: Unterrichtswörter zuerst (bei „Alltag zuerst“ stehen seit 28.12.2026 zwei Alltagswörter davor).
      'app/profile': { vcfg: { min: 15, ret: 0.9, mod: 1 }, newFocus: 'mix' },
      'vocab/stroke': {
        id: 'stroke',
        word: 'stroke',
        de: 'Schlaganfall',
        pos: 'noun',
        def: 'a sudden loss of blood flow to the brain',
        ex: 'My grandfather recovered well after his [stroke] last year.',
        state: 'new',
        mns: [
          { pos: 'verb', de: 'streicheln', def: 'to move your hand gently over something', ex: 'She gently [stroked] the old dog on the porch.', exDe: 'Sie streichelte sanft den alten Hund auf der Veranda.', t: NOW - D, by: 'word-senses@1' },
          { pos: 'noun', de: 'Strich, Pinselstrich', def: 'a single movement of a pen or brush', pat: 'a stroke of the brush', ex: 'With one bold [stroke] the artist finished the sign.', exDe: 'Mit einem kühnen Strich beendete der Künstler das Schild.', t: NOW - D, by: 'word-senses@1' },
        ],
        mrk: [0, 2, 1],
        // Unterrichtswort: kommt als erstes neues dran (die übrigen Quellen werden wie im Tagesplan gemischt).
        src: 'teacher',
        lex: fresh,
      },
    };
    const { errors } = await bootAt(page, { name: 'vlearn', kind: 'pflicht' }, { migrated: false, fake: { patch } });
    await screen(page, 'vlearn');
    await page.getByTestId('vm-start-go').tap();
    await expect(page.getByTestId('vm-know')).toBeVisible();
    await page.getByTestId('vm-know-no').tap();
    const items = page.getByTestId('vm-intro-sense');
    await expect(items).toHaveCount(3);
    await expect(page.getByTestId('vm-intro-sense-de')).toHaveText(['Schlaganfall', 'Strich, Pinselstrich', 'streicheln']);
    await expect(page.getByTestId('vm-intro-sense-def')).toHaveCount(3);
    await expect(page.getByTestId('vm-intro-sense-def').first()).toHaveAttribute('lang', 'en');
    await expect(items.nth(2).getByTestId('vm-intro-sense-tr')).toHaveText('Sie streichelte sanft den alten Hund auf der Veranda.');
    await expect(items.nth(1).getByTestId('vm-intro-sense-pat')).toContainText('a stroke of the brush');
    // Gleich groß: keine Bedeutung steht kleiner darunter.
    const sizes = await page.getByTestId('vm-intro-sense-de').evaluateAll((els) => els.map((e) => getComputedStyle(e).fontSize));
    expect(new Set(sizes).size).toBe(1);
    expect(await layoutProblems(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('Abfrage einer Nebenbedeutung: „Gesucht“ nennt sie; Wortkarte zeigt sie groß, „Weitere Bedeutungen“ klein, weitere Beispiele nur aus ihr', async ({ page }) => {
    const reizEn = 'The appeal of the new office is the rooftop terrace.';
    const lex = { ...lexAt(3, { uDue: NOW + 9 * D, uN: 0 }), step: { n: 11, at: NOW - 60_000, gap: 3 }, sn: [[snKey(reizEn), new Date(NOW).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })]] };
    const patch = {
      ...base(),
      'app/profile': { vcfg: { min: 15, ret: 0.9, mod: 1 }, newPerDay: 0 },
      'vocab/appeal': {
        id: 'appeal',
        word: 'appeal',
        de: 'Berufung',
        def: 'a formal request to a court to change a decision',
        pos: 'noun',
        ex: 'The company filed an [appeal] against the court decision.',
        wx: [{ en: 'Our lawyer filed an appeal with the federal court.', de: 'Unser Anwalt legte beim Bundesgericht Berufung ein.', pv: 'word-know@1', t: NOW - 9 * D }],
        state: 'learning',
        mns: [
          {
            pos: 'noun',
            de: 'Reiz, Anziehungskraft',
            def: 'the quality that makes something attractive',
            ex: 'The [appeal] of the new office is the rooftop terrace.',
            exDe: 'Der Reiz des neuen Büros ist die Dachterrasse.',
            wx: [{ en: 'Remote work lost some of its appeal for the young team.', de: 'Homeoffice verlor für das junge Team etwas von seinem Reiz.', pv: 'word-senses@1', t: NOW - 3 * D }],
            col: [{ p: 'broad appeal', de: 'breite Anziehungskraft' }],
            t: NOW - 3 * D,
            by: 'word-senses@1',
          },
        ],
        lex,
      },
    };
    const { errors } = await bootAt(page, { name: 'vlearn', kind: 'pflicht' }, { migrated: false, fake: { patch } });
    await screen(page, 'vlearn');
    // Der offene Lernschritt von heute kommt ohne Start-Bildschirm (nichts geplant) oder nach „Los geht's“.
    const go = page.getByTestId('vm-start-go');
    await expect(go.or(page.getByTestId('vm-intro-go')).first()).toBeVisible();
    if (await go.isVisible()) await go.click();
    // „Reiz“ wurde hier noch nie gezeigt (kein `msh`, learning-scientist S1): erst einmal die Lesekarte „Weitere Bedeutung“, dann die Abfrage.
    await expect(page.getByTestId('vm-intro-newsense')).toBeVisible();
    await expect(page.getByTestId('vm-intro-sense-de')).toHaveText(['Reiz, Anziehungskraft']);
    expect(await layoutProblems(page)).toEqual([]);
    await page.getByTestId('vm-intro-go').tap();
    await expect.poll(async () => (await dump(page))['vocab/appeal']?.msh).toEqual([0, 1]);
    await expect(page.getByTestId('vm-cue')).toContainText('Reiz, Anziehungskraft');
    await page.clock.setFixedTime(new Date(NOW + 60_000));
    await typeInGap(page, 'appeal');
    await page.getByTestId('vm-check').tap();
    await expect(page.getByTestId('vm-next')).toBeVisible();
    await openBandMore(page);
    const word = page.getByTestId('vm-wordcard');
    await expect(word).toContainText('Reiz, Anziehungskraft');
    await expect(word).toContainText('the quality that makes something attractive');
    await expect(word.getByTestId('vm-other-senses')).toHaveText('Weitere Bedeutungen: Berufung');
    await expect(word.getByTestId('vm-partners')).toContainText('broad appeal');
    const more = word.getByTestId('vm-more-examples');
    await expect(more).toContainText('appeal');
    await expect(more).not.toContainText('lawyer');
    await expect(more).not.toContainText('company');
    expect(await layoutProblems(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
});
