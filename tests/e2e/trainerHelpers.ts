import { openTab, settled } from './fixtures';
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';

// Hilfen für Heute und Trainer: Datenbank-Abzug und die erwartete Lösung je Übung,
// berechnet aus den Testdaten (nicht aus der Oberfläche).

type Doc = Record<string, unknown>;
export type Dump = Record<string, Doc>;

export const dump = (page: Page): Promise<Dump> =>
  page.evaluate(() => (window as unknown as { __LINGO_FAKE__: { db: { dump(): Dump } } }).__LINGO_FAKE__.db.dump());

export const writes = (page: Page): Promise<Array<{ op: string; path: string }>> =>
  page.evaluate(() => [...(window as unknown as { __LINGO_FAKE__: { db: { writes(): Array<{ op: string; path: string }> } } }).__LINGO_FAKE__.db.writes()]);

const SEED = JSON.parse(readFileSync(new URL('../../seed/sample-data.json', import.meta.url), 'utf8')) as Record<string, Doc>;

// Wortpartner-Charge `col` (Engine-Verdrahtung 19.10.2026): Karten ohne eigene Wortpartner zeigen die der Charge (gleiche Reihenfolge, alle bestehen die Prüfung, tests/tutor/colCharge1.test.ts).
const CHARGE = JSON.parse(readFileSync(new URL('../../src/content/col/charge1.json', import.meta.url), 'utf8')) as { items: Array<{ word: string; col: Doc[] }> };
const chargeKey = (w: string): string => w.trim().replace(/^to\s+/i, '').toLowerCase().replace(/\s+/g, ' ');
/** Wortpartner einer Karte: eigene (`col`), sonst die der Charge. */
export const colOf = (d: Doc): Doc[] => (Array.isArray(d.col) && d.col.length ? (d.col as Doc[]) : (CHARGE.items.find((i) => chargeKey(i.word) === chargeKey(typeof d.word === 'string' ? d.word : ''))?.col ?? []));

export const DAY = '2026-09-20';

/** Plan dieser App für den Stichtag mit fester Zielmenge (sonst berechnet die App ihn selbst). */
export const planPatch = (review: number) => ({
  newPerDay: 0,
  plan: { d: DAY, v: 1, ids: [], why: [], duty: review > 0 ? ['review'] : [], goal: { review }, lesson: null, at: 1 },
});

/** Karten, die an erster Stelle fällig sind und deren schwächste Übung feststeht. */
// `struggle` hat keinen Beispielsatz mit dem Wort: `type` („Wort schreiben“) gibt es nur ohne Satz (Lernplattform 2.0 §4.8).
export const FORCED: Record<string, { stage: number; xs: Record<string, { c: number; w: number }>; ex?: string }> = {
  deserve: { stage: 1, xs: { mc_en: { c: 0, w: 6 }, mc_de: { c: 6, w: 0 } } },
  convince: { stage: 2, xs: { mc_de: { c: 0, w: 6 }, cloze_hint: { c: 6, w: 0 }, mc_en: { c: 6, w: 0 } } },
  avoid: { stage: 3, xs: { cloze_hint: { c: 0, w: 6 }, type: { c: 6, w: 0 } } },
  overcome: { stage: 4, xs: { cloze: { c: 0, w: 6 }, type: { c: 6, w: 0 }, colloc: { c: 6, w: 0 } } },
  struggle: { stage: 4, xs: { type: { c: 0, w: 6 }, cloze: { c: 6, w: 0 }, colloc: { c: 6, w: 0 } }, ex: 'No sentence at all.' },
  handle: { stage: 4, xs: { colloc: { c: 0, w: 6 }, type: { c: 6, w: 0 }, cloze: { c: 6, w: 0 } } },
};

/**
 * Standard-Modus „Tippen“ (Anki-Regeln §1: `auto` deckt junge Karten auf). Die Tipp-Leiter mit ihren
 * Abfragearten wird so weiter geprüft; das Aufdecken prüft `anki.spec.ts`.
 */
export const TYPE_MODE: Record<string, Doc> = { 'app/decks': { v: 1, prefs: { mode: 'type', dir: 'de-en', grades: 4 } } };

export function forcedPatch(): Record<string, Doc> {
  const out: Record<string, Doc> = { ...TYPE_MODE };
  Object.entries(FORCED).forEach(([id, f], i) => {
    // `na: 9`: der Fahrplan der Aktivierung (Stufe 2) ist für diese Wörter durch – sonst ersetzte „Eigener Satz“ (A1) die erzwungene Abfrageart (die Aktivierung hat ihre eigenen Specs, `aktivierung2.spec.ts`).
    out[`vocab/${id}`] = { state: 'learning', stage: f.stage, S: 1, D: 5, due: 1_700_000_000_000 + i * 1000, last: 1_699_900_000_000, reps: 3, lapses: 0, xs: f.xs, na: 9, ...(f.ex ? { ex: f.ex } : {}) };
  });
  return out;
}

const bracket = (ex: unknown) => /\[([^\]]+)\]/.exec(typeof ex === 'string' ? ex : '')?.[1]?.trim() ?? '';

/** Wendung ohne „…“ und Satzzeichen am Rand – so wird sie getippt (wie domain/chunks/situation.ts). */
export const typedForm = (en: string): string =>
  en
    .replace(/…|\.\.\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[,;:.!?]+|[,;:.!?]+$/g, '')
    .trim();

/** Stelle der Wendung in der aufgewerteten Fassung (Testdaten: wörtlich enthalten). */
function chunkGap(d: Doc): string {
  const raw = (d.src as Doc | undefined)?.upgraded;
  const up = typeof raw === 'string' ? raw : '';
  const want = typedForm(String(d.en));
  const i = up.toLowerCase().indexOf(want.toLowerCase());
  return i >= 0 ? up.slice(i, i + want.length) : want;
}

/** Richtige Antwort je Übung – aus den Testdaten. `kind` = data-kind der Übung (vocab | chunk). */
export function expected(ex: string, id: string, col: number | null, kind: string = 'vocab', lang: string = 'de'): string {
  // Bedeutung als Option: Deutsch die erste Übersetzung, Englisch die Erklärung bis zum Semikolon.
  const meaning = (d: Doc) => (lang === 'en' ? (String(d.def).split(';')[0] ?? '') : (String(d.de).split(/[;,]/)[0] ?? '')).trim();
  if (kind === 'chunk') {
    const d = SEED[`chunk/${id}`] ?? {};
    switch (ex) {
      case 'mc_en':
      case 'ctx_mc':
      case 'listen_mc':
        return meaning(d);
      case 'mc_de':
      case 'type':
      case 'situation':
        return typedForm(String(d.en));
      case 'speed':
      case 'cloze':
      case 'cloze_hint':
      case 'match':
      case 'tiles':
      case 'dictation':
        return chunkGap(d);
      case 'produce':
      case 'complete':
        return typedForm(String(d.en));
      default:
        throw new Error(`unbekannte Übung ${ex} (Wendung)`);
    }
  }
  const d = SEED[`vocab/${id}`] ?? {};
  switch (ex) {
    case 'mc_en':
    case 'ctx_mc':
    case 'listen_mc':
      return meaning(d);
    case 'mc_de':
    case 'type':
      return String(d.word);
    case 'cloze':
    case 'cloze_hint':
    case 'match':
    case 'dictation':
    case 'spot':
      return bracket(d.ex);
    case 'speed':
      return bracket(d.ex) || String(d.word);
    case 'tiles':
      return bracket(d.ex) || String(d.word).replace(/^to\s+/i, '');
    case 'produce':
    case 'complete':
      return String(d.word).replace(/^to\s+/i, '');
    case 'colloc':
    case 'colloc_gap':
      {
        const gap = (colOf(d)[col ?? 0] ?? {}).gap;
        return typeof gap === 'string' ? gap : '';
      }
    default:
      throw new Error(`unbekannte Übung ${ex}`);
  }
}

/** Setzt die Lösung aus den Bausteinen (Buchstaben bzw. Wörter) per Tippen zusammen. */
export async function placeTiles(page: Page, answer: string, opts: { wrong?: boolean } = {}): Promise<void> {
  const words = /\s/.test(answer);
  const parts = words ? answer.split(/\s+/) : Array.from(answer);
  if (opts.wrong) {
    await page.locator('[data-testid="tile"][data-where="pool"]').first().click();
    return;
  }
  // Lange Wörter kommen als Zweiergruppen.
  const pool = await page.locator('[data-testid="tile"][data-where="pool"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-tile') ?? ''));
  const pairs = !words && pool.every((x) => x.length <= 2) && pool.some((x) => x.length === 2);
  const seq = pairs ? answer.match(/.{1,2}/g) ?? [] : parts;
  for (const p of seq) await page.locator(`[data-testid="tile"][data-where="pool"][data-tile="${p.replace(/"/g, '\\"')}"]`).first().click();
}

/** Satz für „Eigener Satz“, den die feste Testantwort als richtig wertet (Großbuchstabe, Punkt, Zielwort). Ohne Vorgabe der Aufgabe (Aussage). */
export const produceSentence = (target: string): string => `In our team we ${target} every single week.`;

/** Zwei richtige Abrufe an verschiedenen Tagen: erst dann bietet die App den eigenen Satz an (Barcroft-Leitplanke, tagesaufbau.md T2). */
export const RECALLED = [
  { t: 1_689_600_000_000, m: 'type', g: 3, x: 'type' },
  { t: 1_689_800_000_000, m: 'type', g: 3, x: 'type' },
];

/**
 * Satz, der die Vorgabe der Aufgabe einhält (Satzform steht im Code der Marken: `data-code` = Lage.Form.Ton.Zeit) und das Zielwort enthält.
 * `extra` kommt als Wort in den Satz (z. B. `zzjson`, damit die feste Testantwort ungültig ausfällt); `tidy: false` = ohne Großbuchstabe und Punkt.
 */
export async function produceFor(page: Page, target: string, opts: { extra?: string; tidy?: boolean } = {}): Promise<string> {
  const code = (await page.getByTestId('produce-brief').getAttribute('data-code')) ?? '';
  const form = code.split('.')[1] ?? 's';
  const x = opts.extra ? ` ${opts.extra}` : '';
  const base =
    form === 'q' ? `Do we ${target}${x} long meetings on Friday afternoons?`
    : form === 'n' ? `In our team we never ${target}${x} long meetings on Friday afternoons.`
    : form === 'i' ? `If we ${target}${x} long meetings on Friday afternoons, we save time.`
    : `In our team we ${target}${x} long meetings on Friday afternoons.`;
  return opts.tidy === false ? base.charAt(0).toLowerCase() + base.slice(1).replace(/[.?]$/, '') : base;
}

// Eingabeprofil der App (Testschalter `__LINGO_INPUT__` oder Touch-Gerät), nicht nur der Zeiger.
const isTouch = (page: Page): Promise<boolean> =>
  page.evaluate(() => window.__LINGO_INPUT__ === 'touch' || window.matchMedia('(pointer: coarse)').matches);

/** Beantwortet die aktuelle Übung (Tastatur); die App stuft selbst ein, Enter geht weiter. Rückgabe: Übungsart. */
export async function answerCurrent(page: Page, opts: { wrong?: boolean } = {}): Promise<string> {
  const { ex, step } = await answerOnly(page, opts);
  if (await isTouch(page)) await page.getByTestId('next').click();
  else {
    await settled(page);
    await page.keyboard.press('Enter');
  }
  await expect(page.locator(`[data-step="${step}"]`)).toHaveCount(0);
  return ex;
}

/** Steht in der Lücke nur ein Wort der Wendung (weniger Buchstabenfelder als die ganze Wendung), ist es das Wort mit dieser Buchstabenzahl. */
async function narrowedChunkAnswer(page: Page, full: string): Promise<string> {
  const n = await page.getByTestId('gap').locator('[data-slot="letter"]').count();
  const count = (w: string): number => w.replace(/[^\p{L}\p{N}]/gu, '').length;
  if (!n || n >= count(full)) return full;
  return full.split(/\s+/).find((w) => count(w) === n) ?? full;
}

/** Beantwortet die aktuelle Übung bis zum Ergebnis (ohne „Weiter"). */
export async function answerOnly(page: Page, opts: { wrong?: boolean } = {}): Promise<{ ex: string; step: string }> {
  // Erst antworten, wenn genau eine Übung steht (kein Übergang mehr läuft).
  await expect(page.locator('[data-step]')).toHaveCount(1);
  const step = await page.locator('[data-step]').getAttribute('data-step');
  const exEl = page.getByTestId('exercise');
  await expect(exEl).toBeVisible();
  const ex = (await exEl.getAttribute('data-ex')) ?? '';
  const id = (await exEl.getAttribute('data-card')) ?? '';
  const kind = (await exEl.getAttribute('data-kind')) ?? 'vocab';
  const colAttr = await page.locator('[data-col]').first().getAttribute('data-col').catch(() => null);
  const lang = await page.evaluate(() => document.documentElement.lang);
  let answer = expected(ex, id, colAttr === null ? null : Number(colAttr), kind, lang);
  // WL: Bei Wendungen unter Stufe 3 (Stütze) bzw. 4 (frei) ist nur EIN Wort der Wendung die Lücke: das Wort mit der passenden Buchstabenzahl tippen.
  if (kind === 'chunk' && (ex === 'cloze' || ex === 'cloze_hint')) answer = await narrowedChunkAnswer(page, answer);
  if (['mc_en', 'ctx_mc', 'mc_de', 'colloc_gap', 'listen_mc', 'match'].includes(ex)) {
    const labels = (await page.getByTestId('choice').locator('[lang]').allInnerTexts()).map((l) => l.trim());
    const idx = labels.findIndex((l) => l === answer);
    expect(idx, `${ex} ${id}: „${answer}" in ${labels.join(' | ')}`).toBeGreaterThanOrEqual(0);
    const pick = opts.wrong ? (idx + 1) % labels.length : idx;
    await page.getByTestId('choice').nth(pick).click();
    await page.getByTestId('check').click();
  } else if (ex === 'find_trap') {
    const words = page.getByTestId('spot-word');
    const w = SEED[`vocab/${id}`]?.word;
    const target = typeof w === 'string' ? w.replace(/^to\s+/i, '') : '';
    if (opts.wrong) await words.filter({ hasNotText: new RegExp(`^${target}`, 'i') }).first().click();
    else await words.filter({ hasText: new RegExp(`^${target}`, 'i') }).first().click();
    await page.getByTestId('check').click();
  } else if (ex === 'produce' || ex === 'complete') {
    const input = page.getByTestId(ex === 'complete' ? 'complete-input' : 'produce-input');
    if (ex === 'produce' && opts.wrong) {
      // Falsch = das Zielwort fehlt: die Vorprüfung meldet es einmal (ohne Claude), beim zweiten Mal endet der Satz als „Noch nicht“.
      await input.fill('The meeting starts at nine.');
      await page.getByTestId('check').click();
      await expect(page.getByTestId('hint-line')).toBeVisible();
      await page.getByTestId('check').click();
    } else {
      await input.fill(ex === 'produce' ? await produceFor(page, answer) : opts.wrong ? 'The meeting starts at nine.' : produceSentence(answer));
      await page.getByTestId('check').click();
    }
  } else {
    await page.getByTestId('gap-input').click();
    await page.keyboard.type(opts.wrong ? 'zzzz' : answer, { delay: 30 });
    await page.keyboard.press('Enter');
    // Falsch getippt: erst ein Hinweis, dann der zweite Versuch (hier unverändert → Ergebnis).
    await expect(page.getByTestId('verdict').or(page.getByTestId('hint-line'))).toBeVisible();
    await settled(page);
    if (await page.getByTestId('hint-line').isVisible()) await page.keyboard.press('Enter');
  }
  await expect(page.getByTestId('verdict')).toBeVisible();
  await expect(page.getByTestId('next')).toBeVisible();
  // Keine Bewertungsknöpfe mehr (CLAUDE.md A7): die Note steht schon fest.
  await expect(page.locator('button[data-grade]')).toHaveCount(0);
  return { ex, step: step ?? '' };
}

/**
 * Rundgang durch die neuen Abfragearten (screens.spec, a11y.spec): je Art eine Karte, die als
 * erste fällig ist und deren schwächste Art feststeht – in dieser Reihenfolge. Dazu die Wendung
 * „aus der Situation“ und das Blatt einer Wendung in der Wortschatzliste.
 */
type TourStop = { path: string; ex: string; stage: number; others: string[] };
/** Tastatur-Profil: mit Hören, Diktat und eigenem Satz (Geräte-Matrix, Lernplattform 2.0 §6). Alle Karten haben schon zwei Abruf-Tage. */
export const TOUR: ReadonlyArray<TourStop> = [
  // „Im Satz finden“, Tempo und Bausteine sind aus der Wörter-Leiter entfernt (Umbau Fokus).
  { path: 'vocab/deserve', ex: 'listen_mc', stage: 1, others: ['mc_en', 'ctx_mc'] },
  { path: 'vocab/convince', ex: 'match', stage: 2, others: ['mc_de'] },
  { path: 'vocab/achieve', ex: 'dictation', stage: 5, others: ['produce', 'cloze'] },
  { path: 'vocab/affect', ex: 'produce', stage: 5, others: ['dictation', 'cloze'] },
  { path: 'chunk/c-non-negotiable', ex: 'situation', stage: 4, others: ['type', 'cloze'] },
];
/** Touch-Profil (Handy): ohne Hören und Diktat; dafür „Was heißt das hier?“ und der eigene Satz (Wörter aktivieren, Stufe 1). */
export const TOUR_TOUCH: ReadonlyArray<TourStop> = [
  { path: 'vocab/deserve', ex: 'ctx_mc', stage: 1, others: ['mc_en'] },
  { path: 'vocab/convince', ex: 'match', stage: 2, others: ['mc_de'] },
  { path: 'vocab/achieve', ex: 'produce', stage: 5, others: ['cloze'] },
  { path: 'vocab/affect', ex: 'cloze', stage: 5, others: ['produce'] },
  { path: 'chunk/c-non-negotiable', ex: 'situation', stage: 4, others: ['type', 'cloze'] },
];
export const tourOf = (touch: boolean): ReadonlyArray<TourStop> => (touch ? TOUR_TOUCH : TOUR);

export function tourPatch(touch = false): Record<string, Doc> {
  const tour = tourOf(touch);
  // Ohne „Automatisch weiter“ (M6): die Prüfung des Ergebnisses dauert länger als 1,2 s.
  const out: Record<string, Doc> = { ...TYPE_MODE, 'app/profile': { ...planPatch(tour.length), autoNext: false } };
  tour.forEach((t, i) => {
    const xs: Record<string, { c: number; w: number }> = { [t.ex]: { c: 0, w: 6 } };
    for (const o of t.others) xs[o] = { c: 6, w: 0 };
    // Außer dem eigenen Satz: `na: 9` = Fahrplan der Aktivierung (Stufe 2) durch, sonst ersetzte „Eigener Satz“ (A1) die erzwungene Art.
    out[t.path] = { state: 'learning', stage: t.stage, S: 1, D: 5, due: 1_680_000_000_000 + i * 1000, last: 1_679_900_000_000, reps: 3, lapses: 0, xs, hist: RECALLED, ...(t.ex === 'produce' ? {} : { na: 9 }) };
  });
  // Englische Oberfläche: die Absicht der Situationsübung braucht die englische Erklärung.
  out['chunk/c-non-negotiable'] = { ...out['chunk/c-non-negotiable'], def: 'not open to discussion or change' };
  return out;
}

/** Besucht jede neue Abfrageart (Frage und Ergebnis) und das Wendungsblatt; `scan` prüft den Zustand. */
export async function trainerTour(page: Page, scan: (name: string) => Promise<void>): Promise<void> {
  const TOUR = tourOf(await isTouch(page));
  await page.getByTestId('start').click();
  await page.getByTestId('trainer').waitFor();
  const visited = new Set<string>();
  for (let i = 0; i < 30 && visited.size < TOUR.length; i++) {
    await expect(page.locator('[data-step]')).toHaveCount(1);
    const exEl = page.getByTestId('exercise');
    await expect(exEl).toBeVisible();
    const card = (await exEl.getAttribute('data-card')) ?? '';
    const t = TOUR.find((x) => x.path.endsWith(`/${card}`));
    // Wiedervorlage einer schon besuchten Karte (Lernschritte, F10): einfach lösen.
    if (!t || visited.has(t.path)) {
      await answerCurrent(page);
      continue;
    }
    visited.add(t.path);
    const progress = await page.getByTestId('trainer-progress').innerText();
    await expect(exEl, `${card} · Stufe ${await exEl.getAttribute('data-stage')} · ${progress} · Folge ${[...visited].join(',')}`).toHaveAttribute('data-ex', t.ex);
    // Kartenwechsel fertig eingeblendet (seitliche Überblendung), dann erst prüfen.
    await page.waitForFunction(() => {
      const el = document.querySelector<HTMLElement>('[data-step]');
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.opacity === '1' && (cs.transform === 'none' || cs.transform === 'matrix(1, 0, 0, 1, 0, 0)');
    });
    // Wie learnTour: kurz warten, bis alle Übergänge (auch im Inhalt) stehen.
    await page.waitForTimeout(450);
    await scan(`trainer-${t.ex}`);
    // Tempo: dauert die Prüfung des Frage-Zustands länger als die Zeitgrenze, steht das Ergebnis schon.
    let timedOut = t.ex === 'speed' && (await page.getByTestId('verdict').isVisible());
    if (t.ex === 'speed' && !timedOut && Number((await page.getByTestId('speed-bar').getAttribute('data-left-ms').catch(() => '0')) ?? '0') < 3000) {
      // Zu knapp zum Tippen: den Ablauf abwarten (kein Wettlauf mit dem Balken).
      await expect(page.getByTestId('verdict')).toBeVisible();
      timedOut = true;
    }
    const step = timedOut ? ((await page.locator('[data-step]').getAttribute('data-step')) ?? '') : (await answerOnly(page)).step;
    await page.waitForTimeout(450);
    await scan(`trainer-${t.ex}-ergebnis`);
    if (await isTouch(page)) await page.getByTestId('next').click();
    else {
      await settled(page);
      await page.keyboard.press('Enter');
    }
    await expect(page.locator(`[data-step="${step}"]`)).toHaveCount(0);
  }
  expect(visited.size).toBe(TOUR.length);
  await page.getByTestId('trainer-close').click();
  await openTab(page, 'vocab');
  await expect(page.getByTestId('vocab')).toBeVisible();
  await page.getByTestId('ws-all').click();
  await page.locator('[data-testid="vocab-filter"][data-filter="phrases"]').click();
  await page.locator('[data-testid="vocab-row"][data-word="c-i-take-your-point-but"]').click();
  await expect(page.getByTestId('chunk-origin')).toBeVisible();
  await page.waitForTimeout(450);
  await scan('wortschatz-wendung');
  await page.keyboard.press('Escape');
}
