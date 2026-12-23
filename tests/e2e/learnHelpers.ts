import { openApplyFolds, openLearnPage, openTab } from './fixtures';
import { readFileSync } from 'node:fs';
import { expect, type Page, type Locator } from '@playwright/test';
import { splitWords } from '../../src/domain/answer/align';
import { errorSpan } from '../../src/domain/grammar/span';
import { legacyTaskKey } from '../../src/domain/grammar/key';
import { FOCUS2 } from './ruht';

// Hilfen für die Phase-2-Bildschirme (Kurs, Lektion, Grammatik, Übungen). Die richtigen
// Antworten stammen aus den Testdaten und den Voreinstellungen – nie aus der Oberfläche,
// denn dort darf die Lösung vor dem Prüfen nicht stehen (U-04).

type Doc = Record<string, unknown>;
const json = (rel: string): unknown => JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8'));
const SEED = json('../../seed/sample-data.json') as Record<string, Doc>;

/** Buchstaben und Ziffern, klein – Lücken, Satzzeichen und Leerraum fallen weg. */
export const squash = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9']/g, '');

type Known = { prompt: string; answer: string; type?: string; err?: [number, number] | null; fixed?: string };

/** Alle Aufgaben mit Lösung, die eine Runde stellen kann (Voreinstellungen, Seed, zusätzliche). */
function collectTasks(extra: readonly Doc[]): Known[] {
  const out: Known[] = [];
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      v.forEach(walk);
      return;
    }
    if (!v || typeof v !== 'object') return;
    const o = v as Doc;
    if (typeof o.prompt === 'string' && typeof o.answer === 'string') out.push({ prompt: o.prompt, answer: o.answer });
    // Fehler der alten Form: Frage `q`, Lösung `ans`.
    if (typeof o.q === 'string' && typeof o.ans === 'string') out.push({ prompt: o.q, answer: o.ans });
    // Fallen im Regelwerk werden zu Satzkorrekturen (`bad` → `good`).
    if (typeof o.bad === 'string' && typeof o.good === 'string') out.push({ prompt: o.bad, answer: o.good });
    Object.values(o).forEach(walk);
  };
  walk(json('../../src/content/legacy/grammar.json'));
  walk(json('../../src/content/grammar-extra.json'));
  walk(json('../../src/content/grammar-bank.json'));
  // Grammatik-Buch (08.11.2026): Übung A/B.
  walk(json('../../src/content/grammar/book.json'));
  // C1-Werkzeugkasten (Lernberatung 27.09.): Aufgaben und Beispielsätze fließen auch in den Satzbau.
  walk(json('../../src/content/c1/toolkit.json'));
  walk(json('../../src/content/legacy/rules.json'));
  // Neue Aufgabenarten (Lernplattform 2.0 §3.4): Der Schlüssel ist der Rahmensatz (kwt), der Satz (find) bzw. Satz a (meaning).
  for (const v of (json('../../src/content/grammar/tasks-v2.json') as { tasks: Doc[] }).tasks) {
    if (v.type === 'kwt') out.push({ prompt: String(v.frame), answer: String(v.answer), type: 'kwt' });
    else if (v.type === 'find')
      out.push({
        prompt: String(v.prompt),
        answer: typeof v.answer === 'string' ? v.answer : '',
        type: 'find',
        err: (v.err as [number, number] | null) ?? null,
        fixed: typeof v.fixed === 'string' ? v.fixed : '',
      });
    else if (v.type === 'meaning') out.push({ prompt: String(v.a), answer: String(v.answer), type: 'meaning' });
  }
  // C1-Werkzeugkasten (Lernberatung 27.09., Vorschlag 7): Aufgaben und Fallen der Regelblätter.
  walk(json('../../src/content/c1/toolkit.json'));
  walk(SEED);
  walk(extra);
  return out;
}

/** Lösung einer Aufgabe über ihren sichtbaren Wortlaut. */
export function grammarKey(extra: readonly Doc[] = []): ((shown: string) => string | null) & { full: (shown: string) => Known | null } {
  const tasks = collectTasks(extra).map((t) => ({ ...t, key: squash(t.prompt.replace('→', ' ')) }));
  const full = (shown: string): Known | null => {
    const k = squash(shown);
    return tasks.find((t) => t.key === k) ?? null;
  };
  return Object.assign((shown: string) => full(shown)?.answer ?? null, { full });
}

/** Sichtbarer Aufgabentext eines `gr-item` (Ausgangssatz + Satz mit Lücke bzw. zu korrigierender Satz). */
export async function shownPrompt(page: Page): Promise<string> {
  const item = page.getByTestId('gr-item');
  const type = (await item.getAttribute('data-type')) ?? '';
  if (type === 'correct') return item.getByTestId('correct-input').inputValue();
  // Neue Aufgabenarten: Rahmensatz (kwt), Satz mit anklickbaren Wörtern (find), Satz a (meaning).
  if (type === 'find') return item.getByTestId('spot-sentence').innerText();
  if (type === 'meaning') return (await item.getByTestId('choice').first().innerText()).replace(/^[A-F]\s+/, '');
  // Umformung ohne Lücke: Auftrag steht über dem leeren Ganzsatz-Feld.
  if (type === 'transform' && (await item.getByTestId('correct-input').count())) return item.getByTestId('transform-from').innerText();
  const from = item.getByTestId('transform-from');
  const pre = type === 'kwt' || !(await from.count()) ? '' : await from.innerText();
  return `${pre} ${await item.getByTestId('sentence').innerText()}`;
}

/**
 * Eine Grammatikaufgabe beantworten: richtig (Lösung aus den Testdaten), falsch oder frei
 * (`given`). Wartet auf das Ergebnis; weiter geht es mit `next`. Rückgabe: Typ und Lösung.
 */
export async function answerGrammar(
  page: Page,
  solve: ((shown: string) => string | null) & { full?: (shown: string) => Known | null },
  opts: { wrong?: boolean; given?: string } = {},
): Promise<{ type: string; answer: string | null }> {
  const item = page.getByTestId('gr-item');
  await expect(item).toHaveCount(1);
  const type = (await item.getAttribute('data-type')) ?? '';
  const shown = await shownPrompt(page);
  const known = solve.full?.(shown) ?? null;
  const answer = known?.answer ?? solve(shown);
  const text = opts.given ?? (opts.wrong || !answer ? 'zzzz wrong' : answer);
  const check = page.getByTestId('check');
  if (type === 'mc' || type === 'meaning') {
    const labels = (await item.getByTestId('choice').allInnerTexts()).map((l) => l.replace(/^(?:\d+\s*|[A-F]\s+)/, '').trim());
    let idx = type === 'meaning' ? ['a', 'b', 'both'].indexOf(answer ?? 'a') : labels.findIndex((l) => l === answer);
    if (idx < 0) idx = 0;
    if (opts.wrong) idx = (idx + 1) % labels.length;
    await item.getByTestId('choice').nth(idx).click();
    await check.click();
  } else if (type === 'find') {
    const words = item.getByTestId('spot-word');
    // Neue Aufgabe (`tasks-v2`): Bereich und Ersatz stehen in den Daten. Eine Satzkorrektur am Handy (`correct` → `find`): Stelle und Ersatz aus dem Vergleich.
    let err = known?.err ?? null;
    let replacement = known?.answer ?? '';
    if (known && known.type === undefined) {
      err = errorSpan(known.prompt, known.answer);
      const w = splitWords(known.prompt);
      const r = splitWords(known.answer);
      if (err) replacement = r.slice(err[0], Math.max(err[0], r.length - (w.length - 1 - err[1]))).join(' ');
    }
    if (err === null && !opts.wrong) await page.getByTestId('no-error').click();
    else {
      const n = await words.count();
      const right = err ? err[0] : 0;
      const miss = right === 0 ? n - 1 : 0;
      await words.nth(opts.wrong ? miss : right).click();
      await check.click();
      // Falsche Stelle: erst die Leitfrage, dann ein zweiter Versuch.
      if (opts.wrong) {
        await expect(item.getByTestId('verdict').or(item.getByTestId('hint-line'))).toBeVisible();
        if (await item.getByTestId('hint-line').isVisible()) {
          await words.nth(miss).click();
          await check.click();
        }
      } else {
        await typeInGap(page, opts.given ?? replacement ?? 'zzzz');
        await check.click();
      }
    }
  } else if (type === 'correct' || (await item.getByTestId('correct-input').count())) {
    await item.getByTestId('correct-input').fill(text);
    await check.click();
  } else {
    await typeInGap(page, text);
    await settled(check);
    await check.click();
  }
  // Falsch getippt: erst ein Hinweis, dann der zweite Versuch (hier unverändert → Ergebnis).
  if (type !== 'mc' && type !== 'meaning') {
    await expect(item.getByTestId('verdict').or(item.locator('[data-testid="hint-line"][data-tone="near"]'))).toBeVisible();
    if (await item.locator('[data-testid="hint-line"][data-tone="near"]').isVisible()) await check.click();
  }
  await expect(item.getByTestId('verdict')).toBeVisible();
  return { type, answer };
}

/**
 * Warten, bis der Knopf nicht mehr wandert: Nach dem Tippen bricht der Satz mit der gefüllten Lücke unter Last erst etwas später um. Rutscht „Prüfen“
 * dabei zwischen Drücken und Loslassen weg, geht der Klick ins Leere (Playwrights eigene Stabilitätsprüfung sieht den späten Sprung nicht).
 */
async function settled(el: Locator): Promise<void> {
  let prev = '';
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await el.boundingBox());
        const same = now === prev;
        prev = now;
        return same;
      },
      { intervals: [250] },
    )
    .toBe(true);
}

/** In die Lücke tippen: das verborgene Eingabefeld liegt über der Lücke, sobald sie gebunden ist. */
export async function typeInGap(page: Page, text: string): Promise<void> {
  const input = page.getByTestId('gap-input');
  await expect(input).not.toHaveAttribute('aria-hidden', 'true');
  await input.focus();
  await page.keyboard.type(text, { delay: 10 });
}

/** Weiter zur nächsten Aufgabe (ohne auf den automatischen Wechsel zu warten). */
export async function nextItem(page: Page): Promise<void> {
  // Offenes Mehr-Blatt (Band, Relaunch P3): „Weiter“ steht am Fuß des Blatts.
  const sheetNext = page.getByTestId('band-more-next');
  if (await sheetNext.isVisible().catch(() => false)) {
    await sheetNext.click();
    return;
  }
  const btn = page.getByTestId('next');
  // Unter Last erscheint „Weiter“ nach dem Einblenden der Rückmeldung etwas später: kurz darauf warten statt still nichts zu tun.
  await btn.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined);
  if (await btn.isVisible().catch(() => false)) await btn.click().catch(() => undefined);
}

/** Handy: Merke, Tutor und Wortkopf stehen seit dem UX-Neuanfang B offen in der Rückmeldung; Beispiele und Weiteres unter „Mehr“ – klappt es auf. Laptop: nichts zu tun. */
export async function openBandMore(page: Page): Promise<void> {
  // Großpaket T: ohne Seitenspalte steht Claudes Erklärung unter „Mehr“ (ExerciseShell `tutorInMore`).
  const more = page.locator('[data-testid="result"] [data-testid="explanation-more"]');
  if (!(await more.isVisible().catch(() => false))) return;
  if ((await more.getAttribute('aria-expanded')) === 'true') return;
  await more.click();
  await expect(page.getByTestId('more-body')).toBeVisible();
}

/** Übungsleiste: am Handy stehen Übersetzer, Claude und Zahnrad im Menü „…“ (Relaunch P3). Öffnet es bei Bedarf, dann den Eintrag. */
export async function barAction(page: Page, testId: 'open-companion' | 'open-translate' | 'open-settings', how: 'click' | 'tap' = 'click'): Promise<void> {
  // Ab 1024 px steht Claude nur in der Seitenleiste (Korrekturrunde P3, Punkt 13).
  const side = page.getByTestId('side-claude');
  const direct = testId === 'open-companion' && (await side.isVisible().catch(() => false)) ? side : page.locator(`[data-testid="${testId}"]:visible`).first();
  const menu = page.getByTestId('exercise-menu').first();
  let target = direct;
  if (!(await direct.isVisible().catch(() => false)) && (await menu.isVisible().catch(() => false))) {
    if (how === 'tap') await menu.tap();
    else await menu.click();
    target = page.getByTestId('exercise-menu-list').getByTestId(testId);
  }
  if (how === 'tap') await target.tap();
  else await target.click();
}

// ------------------------------------------------------------------ Übungen

/** Alle Sätze, aus denen Übungen gebaut werden können (Seed, Voreinstellungen, gelöste Aufgaben). */
function corpus(extra: readonly Doc[] = []): string[] {
  const out = new Set<string>();
  const plain = (s: string) => s.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim();
  const walk = (v: unknown): void => {
    if (typeof v === 'string') {
      if (v.includes(' ')) out.add(plain(v));
      return;
    }
    if (Array.isArray(v)) {
      v.forEach(walk);
      return;
    }
    if (!v || typeof v !== 'object') return;
    const o = v as Doc;
    if (typeof o.prompt === 'string' && typeof o.answer === 'string') {
      const target = o.type === 'transform' ? (o.prompt.split('→')[1] ?? '') : o.prompt;
      if (/_{3,}/.test(target)) out.add(plain(target.replace(/_{3,}/, o.answer.trim()).replace(/\s*\([^)]*\)/g, '')));
    }
    // Der Fehlersatz einer Satzkorrektur („Rarely we have seen …“) ist nie eine Lösung für Satzbau.
    const skip = o.type === 'correct' ? 'prompt' : null;
    Object.entries(o).forEach(([k, x]) => {
      if (k !== skip) walk(x);
    });
  };
  for (const f of ['grammar', 'rules', 'vocab', 'context', 'course', 'passages', 'scenes', 'feed-seed']) walk(json(`../../src/content/legacy/${f}.json`));
  walk(json('../../src/content/grammar-extra.json'));
  walk(json('../../src/content/grammar-bank.json'));
  // C1-Werkzeugkasten (Lernberatung 27.09.): Aufgaben und Beispielsätze fließen auch in den Satzbau.
  walk(json('../../src/content/c1/toolkit.json'));
  walk(SEED);
  walk(extra);
  return [...out];
}

let corpusCache: string[] | null = null;
const allSentences = (): string[] => (corpusCache ??= corpus());

/** Lösung der Lückenjagd: der Satz mit genau diesem Anfang und Ende; die Lücke ist der Rest. */
export async function clozeSolution(page: Page): Promise<string | null> {
  const [pre, post] = await page.getByTestId('sentence').evaluate((el) => {
    const c = el.cloneNode(true) as HTMLElement;
    const gap = c.querySelector('[data-testid="gap"]');
    gap?.replaceWith(document.createTextNode('\u0000'));
    const [a, b] = (c.textContent ?? '').replace(/\s+/g, ' ').split('\u0000');
    return [a ?? '', b ?? ''];
  });
  const a = pre.trimStart();
  const b = post.trimEnd();
  for (const s of allSentences()) {
    if (s.length > a.length + b.length && s.startsWith(a.trimEnd()) && s.endsWith(b.trimStart())) {
      const mid = s.slice(a.trimEnd().length, s.length - b.trimStart().length).trim();
      if (mid && !mid.includes('  ')) return mid;
    }
  }
  return null;
}

type PoolJson = { items?: Array<{ chunks: string[]; en: string; alt?: string[] }> };

const normTile = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Indizes der Bausteine in der Reihenfolge eines Satzes (jeder Baustein genau einmal); `null`, wenn es nicht aufgeht. */
function sequenceOf(tiles: readonly string[], sentence: string, skip: number | null = null): number[] | null {
  const used = new Array<boolean>(tiles.length).fill(false);
  if (skip !== null) used[skip] = true;
  const seq: number[] = [];
  const dfs = (rest: string): boolean => {
    if (!rest) return used.every(Boolean);
    for (let i = 0; i < tiles.length; i++) {
      if (used[i]) continue;
      const t = normTile(tiles[i] ?? '');
      if (rest === t || rest.startsWith(`${t} `)) {
        used[i] = true;
        seq.push(i);
        if (dfs(rest.slice(t.length).trimStart())) return true;
        used[i] = false;
        seq.pop();
      }
    }
    return false;
  };
  return dfs(normTile(sentence)) ? [...seq] : null;
}

/**
 * Alle gültigen Reihenfolgen der Bausteine für den Satzbau (Indizes in `tiles`), die Hauptfassung zuerst.
 * Gelesen wird der feste Pool `src/content/c1/order.json`; leer, wenn die Bausteine zu keinem Eintrag passen.
 */
export function orderSolutions(tiles: readonly string[]): number[][] {
  const pool = json('../../src/content/c1/order.json') as PoolJson;
  const key = (xs: readonly string[]) => xs.map(normTile).sort().join('|');
  const want = key(tiles);
  for (const it of pool.items ?? []) {
    // Ab p ≥ 0,4 liegt ein Fallen-Baustein (Ablenker) im Vorrat (Lernplattform 2.0 §5.8): er gehört zu keiner gültigen Reihenfolge.
    let skip: number | null = null;
    if (key(it.chunks) !== want) {
      if (tiles.length !== it.chunks.length + 1) continue;
      const extra = tiles.findIndex((_, i) => key(tiles.filter((__, k) => k !== i)) === key(it.chunks));
      if (extra < 0) continue;
      skip = extra;
    }
    return [it.en, ...(it.alt ?? [])].map((s) => sequenceOf(tiles, s, skip)).filter((s): s is number[] => s !== null);
  }
  return [];
}

/** Hauptfassung der Reihenfolge (Indizes in die Bausteine); `null`, wenn unbekannt. */
export function orderSolution(tiles: readonly string[]): number[] | null {
  return orderSolutions(tiles)[0] ?? null;
}

/**
 * `performance.now()` vorstellen (der Sprint misst damit). Nach dem Start eingespielt, damit die
 * Testuhr von Playwright (setFixedTime) darunter liegt und weiterläuft.
 */
export const shiftPerf = (page: Page, ms: number): Promise<void> =>
  page.evaluate((d) => {
    const w = window as unknown as { __perfShift?: number };
    if (w.__perfShift === undefined) {
      const orig = performance.now.bind(performance);
      w.__perfShift = 0;
      performance.now = () => orig() + (w.__perfShift ?? 0);
    }
    w.__perfShift += d;
  }, ms);

// ------------------------------------------------------------------ Rundgang (Bildschirm-Matrix, axe)

export type LearnScreen = 'lernen' | 'regelblatt' | 'minilektion' | 'grammatik-aufgabe' | 'wissen' | 'wortschatz' | 'lueckenjagd' | 'satzbau';

/**
 * Nach dem Start einer Themenrunde: ist das Thema neu, steht vor der ersten Aufgabe die Mini-Lektion
 * („Los“). Diese Funktion klickt sie weg (sonst nichts) und wartet auf die Aufgabe.
 */
export async function skipMiniLesson(page: Page): Promise<void> {
  const mini = page.getByTestId('mini-go');
  const item = page.getByTestId('gr-item').or(page.getByTestId('summary'));
  await expect(mini.or(page.getByTestId('intro-next')).or(item).first()).toBeVisible();
  // Mehrere Karten: „Weiter“, bis „Los“ erscheint.
  for (let i = 0; i < 8 && !(await mini.isVisible()) && (await page.getByTestId('intro-next').isVisible()); i++) await page.getByTestId('intro-next').click();
  if (await mini.isVisible()) await mini.click();
  await expect(item.first()).toBeVisible();
}

/** Klappt nur die Themenliste „Alle … Themen“ auf (seit dem Schalter `program` Standard eingeklappt; ohne Schalter nichts zu tun). */
export async function openTopicList(page: Page): Promise<void> {
  const all = page.locator('[data-testid="hub-all-topics"][aria-expanded="false"]');
  if ((await all.count()) > 0) await all.first().click();
}

/** Klappt alle Kapitel des Grammatik-Lernwegs auf (am Handy ist nur das aktuelle offen, Lernplattform 2.0 §2.4). */
export async function openAllChapters(page: Page): Promise<void> {
  // Mit Schalter `program` steht die Themenliste eingeklappt unter „Alle … Themen“.
  const all = page.locator('[data-testid="hub-all-topics"][aria-expanded="false"]');
  if ((await all.count()) > 0) await all.first().click();
  const closed = page.locator('[data-testid="chapter"][data-open="false"] [data-testid="chapter-head"]');
  while ((await closed.count()) > 0) await closed.first().click();
}

/** Alle Phase-2-Bildschirme nacheinander öffnen; `visit` prüft jeden (Seite ist ruhig). */
export async function learnTour(page: Page, visit: (name: LearnScreen) => Promise<void>): Promise<void> {
  const settle = () => page.waitForTimeout(450);
  const hub = async () => {
    await openLearnPage(page);
    await expect(page.getByTestId('learn-hub')).toBeVisible();
    await settle();
  };
  await hub();
  await visit('lernen');
  await openAllChapters(page);
  await page.locator('[data-testid="topic"][data-topic="passive"]').click();
  await expect(page.getByTestId('rule-sheet')).toBeVisible();
  await settle();
  await visit('regelblatt');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('rule-sheet')).toHaveCount(0);
  // Ein neues Thema beginnt mit der Mini-Lektion (nur wenn es noch keine Antworten gibt).
  await page.getByTestId('hub-next-start').click();
  const mini = page.getByTestId('mini-go');
  await expect(mini.or(page.getByTestId('intro-next')).or(page.getByTestId('gr-item')).first()).toBeVisible();
  if (await mini.or(page.getByTestId('intro-next')).first().isVisible()) {
    await settle();
    await visit('minilektion');
    for (let i = 0; i < 8 && !(await mini.isVisible()); i++) await page.getByTestId('intro-next').click();
    await mini.click();
  }
  await expect(page.getByTestId('gr-item')).toBeVisible();
  await settle();
  await visit('grammatik-aufgabe');
  await page.getByTestId('round-close').click();
  await expect(page.getByTestId('learn-hub')).toBeVisible();
  await hub();
  await page.getByTestId('tab-vocab').click();
  await expect(page.getByTestId('vocab')).toBeVisible();
  await settle();
  await visit('wortschatz');
  // Fokus 2.0: Lückenjagd und Satzbau sind aus der Oberfläche genommen (tests/e2e/ruht.ts) – die Runde entfällt.
  for (const [kind, name] of FOCUS2 ? [] : ([
    ['cloze', 'lueckenjagd'],
    ['order', 'satzbau'],
  ] as const)) {
    await openTab(page, 'apply');
    await openApplyFolds(page);
    await settle();
    await page.getByTestId(`hub-drill-${kind}`).click();
    await expect(page.getByTestId('drill-item')).toBeVisible();
    await settle();
    await visit(name);
    await page.getByTestId('round-close').click();
    await expect(page.getByTestId('drill')).toHaveCount(0);
  }
}

/**
 * D5 V-GRAMMATIK: Kapitel-Detail eines Kapitels öffnen (Zeile der Kapitelliste „Dein Weg zu C1“). Am Handy und bis 1.279 px öffnet die Zeile die
 * Seite `chapter`, ab 1.280 px wählt sie das Kapitel in der Kontextspalte. Gibt das Detail zurück (`chapter-sheet`, Kennungen wie das alte Blatt).
 */
export async function openChapter(page: Page, id: string) {
  await page.locator(`[data-testid="path-chapter"][data-chapter="${id}"]`).click();
  const detail = page.locator(`[data-testid="chapter-sheet"][data-chapter="${id}"]`);
  await expect(detail).toBeVisible();
  return detail;
}

/** D5: Die C1-Reise (Programmkarte P32/P58) ist eine eigene Seite, erreichbar über das Kapitel-Detail („C1-Reise ansehen“). */
export async function openJourney(page: Page): Promise<void> {
  const inColumn = page.locator('[data-testid="learn-context"] [data-testid="chapter-journey"]');
  if (await inColumn.isVisible()) await inColumn.click();
  else {
    await page.locator('[data-testid="path-chapter"][data-status="current"]').click();
    await page.getByTestId('chapter-journey').click();
  }
  await expect(page.getByTestId('journey-page')).toBeVisible();
  await expect(page.getByTestId('program-map')).toBeVisible();
}

/**
 * Kern (Emrah 03.11.2026 „einmal nachtippen“): nach einer falschen oder ausgelassenen Antwort in der Wörter-App ist „Weiter“ erst frei, wenn das
 * Wort einmal richtig abgetippt ist. Steht das Feld da, wird das Wort aus seiner Beschriftung („Schreib „…“ einmal richtig ab“) eingetippt.
 */
export async function retypeIfAsked(page: Page): Promise<void> {
  const input = page.getByTestId('vm-retype-input');
  if (!(await input.isVisible().catch(() => false))) return;
  const label = (await input.getAttribute('aria-label')) ?? '';
  const word = /[„“"]([^“”"]+)[“”"]/.exec(label)?.[1] ?? '';
  await input.fill(word);
}

/**
 * Schlüssel der Buch-Aufgaben eines Themas (content/grammar/book.json) für `grammar/<topic>.seen`: seit GB4 laufen die Buch-Aufgaben in den
 * Themenrunden mit. Tests, die eine bestimmte ältere Aufgabe in der Runde suchen, schließen sie so aus (gesehene Aufgaben wählt die Runde nicht).
 */
export function bookSeen(topic: string): string[] {
  const book = json('../../src/content/grammar/book.json') as { tasks: Array<{ topic: string; prompt: string }> };
  return book.tasks.filter((t) => t.topic === topic).map((t) => legacyTaskKey(t.prompt));
}

/**
 * Wie `bookSeen`, dazu alle Lücken der Aufgabenbank des Themas außer der mit `needle`: seit GB4 (Lücke und Auswahl vor Umformungen,
 * Buch-Aufgaben in den Runden) kommt eine bestimmte Bank-Lücke nicht mehr sicher in die ersten Runden. So ist sie die einzige ungesehene Lücke.
 */
export function gapsSeenExcept(topic: string, needle: string): string[] {
  const read = (rel: string) => (json(rel) as { tasks: Array<{ topic: string; type?: string; prompt: string }> }).tasks;
  const gaps = [...read('../../src/content/grammar-bank.json'), ...read('../../src/content/grammar-extra.json')].filter((t) => t.topic === topic && t.type === 'gap' && !t.prompt.includes(needle));
  return [...bookSeen(topic), ...gaps.map((t) => legacyTaskKey(t.prompt))];
}

/**
 * Grammatik-Reiter (Politur P3, ein Weg): Buch, Themen-Test, Themen-Weg und Einstufung stehen eingeklappt unter „Buch, Kapitel und Tests“.
 * Klappt das Detail auf, falls es da und noch zu ist (ohne neue Grammatik gibt es kein Detail: dann nichts).
 */
export async function openHubDetails(page: Page): Promise<void> {
  const toggle = page.getByTestId('hub-details-toggle');
  await expect(page.getByTestId('learn-hub')).toBeVisible();
  if (!(await toggle.count())) return;
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}
