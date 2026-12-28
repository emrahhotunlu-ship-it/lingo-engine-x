// E2E-Helfer des Bereichs „Wortschatz & Anki“ – Besitz: Paket P3 (docs/neubau/architektur.md §5.3).
// Gemeinsame Navigation (openTab, openEntry, openProfile, bootAt …) steht in `fixtures.ts` (WP0).

import { readFileSync } from 'node:fs';
import { expect, type Locator, type Page } from '@playwright/test';

type Doc = Record<string, unknown>;
const SEED = JSON.parse(readFileSync(new URL('../../seed/sample-data.json', import.meta.url), 'utf8')) as Record<string, Doc>;

/** Seed-Vokabeln mit Bedeutung und Ursprungssatz (Reihenfolge fest). */
export const SEED_WORDS: string[] = Object.entries(SEED)
  .filter(([k, d]) => k.startsWith('vocab/') && typeof d.de === 'string' && typeof d.ex === 'string' && d.hidden !== true)
  .map(([k]) => k.slice(6));

/**
 * Genau `n` fällige Wiederholungskarten (Stufe 1, lange überfällig), alle übrigen Vokabeln, Wendungen
 * und Reparatur-Sätze aus dem Seed entfernt – so ist die Runde vorhersagbar.
 */
export function ankiPatch(n: number, over: Doc = {}): { patch: Record<string, Doc | null>; ids: string[] } {
  const ids = SEED_WORDS.slice(0, n);
  const patch: Record<string, Doc | null> = { 'app/repair': null };
  for (const k of Object.keys(SEED)) if (k.startsWith('vocab/') || k.startsWith('chunk/')) patch[k] = null;
  ids.forEach((id, i) => {
    patch[`vocab/${id}`] = { ...SEED[`vocab/${id}`], state: 'review', stage: 1, S: 3, D: 5, due: 1_600_000_000_000 + i * 1000, last: 1_599_000_000_000, reps: 3, lapses: 0, hist: [], fsrs: undefined, ...over };
  });
  return { patch, ids };
}

/** Letzter Wert der Messmarke `lx:card` (ms) am Trainer; `null`, solange noch keiner gemessen ist. */
export async function lastCardMs(page: Page): Promise<number | null> {
  const v = await page.getByTestId('trainer').getAttribute('data-card-ms');
  return v === null ? null : Number(v);
}

/** Synthetische Wischgeste (touchstart → touchend) auf einem Element. */
export async function swipe(page: Page, selector: string, dx: number, dy: number, ms = 180): Promise<void> {
  await page.evaluate(
    async ({ selector, dx, dy, ms }) => {
      const el = document.querySelector(selector);
      if (!el) throw new Error(`kein Element ${selector}`);
      const r = el.getBoundingClientRect();
      const x = Math.min(window.innerWidth - 80, Math.max(80, r.left + r.width / 2));
      const y = r.top + Math.min(r.height / 2, 60);
      const touch = (cx: number, cy: number) => new Touch({ identifier: 1, target: el, clientX: cx, clientY: cy });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(x, y)], changedTouches: [touch(x, y)] }));
      await new Promise((r2) => setTimeout(r2, ms));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(x + dx, y + dy)] }));
    },
    { selector, dx, dy, ms },
  );
}

/** Großer Wortschatz (Browser-Test): `n` erfundene Vokabeln mit Satz. */
export function bigVocab(n: number): Record<string, Doc> {
  const out: Record<string, Doc> = {};
  for (let i = 0; i < n; i++) {
    const w = `term${String(i).padStart(4, '0')}`;
    out[`vocab/${w}`] = { word: w, de: `Begriff ${i}`, def: `made-up term ${i}`, ex: `We use the [${w}] daily.`, pos: 'noun', state: 'review', stage: 1 + (i % 5), S: 5, D: 5, due: 1_900_000_000_000, last: 1_599_000_000_000, reps: 2, lapses: 0, src: 'lookup', added: '2026-09-01' };
  }
  return out;
}

/**
 * Großpaket WT (10.11.2026): steht die Auswahl „Was bedeutet das Wort?“ da (zwei Karten nach einer Einführung), die erste Möglichkeit wählen und
 * weiter. Liefert, ob eine Auswahl da war.
 */
export async function passPick(page: Page): Promise<boolean> {
  // „Kennst du es schon?“ vor der Einführung → „Weiß ich nicht“.
  if (await passKnow(page)) return true;
  const pick = page.getByTestId('vm-pick');
  if (!(await pick.isVisible())) return false;
  await pick.getByTestId('vm-pick-choices').getByRole('button').first().click();
  await page.getByTestId('vm-pick-next').click();
  return true;
}

/**
 * Nach der Antwort weiter: „Weiter“ – oder, wenn ein Alltagswort bei „Kennst du es schon?“ nicht gewusst war (28.12.2026), gleich seine Einführung
 * („Verstanden – weiter“).
 */
export async function onward(page: Page): Promise<void> {
  const next = page.getByTestId('vm-next');
  const go = page.getByTestId('vm-intro-go');
  await next.or(go).first().waitFor();
  await (await go.isVisible() ? go : next).click();
}

/** Karte „Kennst du es schon?“ (Satz mit Lücke, vor der Einführung; seit 28.12.2026 für jedes neue Wort dieselbe). */
export const knowCard = (page: Page): Locator => page.getByTestId('exercise').filter({ hasText: /Kennst du es schon\?|Do you know it already\?/ });

/** Steht „Kennst du es schon?“ da, „Weiß ich nicht“ tippen (dann kommt gleich die Einführung). Liefert, ob sie da war. */
export async function passKnow(page: Page): Promise<boolean> {
  if (!(await knowCard(page).isVisible())) return false;
  await page.getByTestId('vm-dunno').click();
  await page.getByTestId('vm-intro-go').waitFor();
  return true;
}

/** Durch „Kennst du es schon?“, Einführungen und Auswahlen bis zur ersten echten Abfrage (oder dem Ende der Runde). */
export async function pastNew(page: Page, tap = false): Promise<void> {
  const go = page.getByTestId('vm-intro-go');
  const check = page.getByTestId('vm-check');
  for (let i = 0; i < 24; i++) {
    await expect(go.or(page.getByTestId('vm-pick')).or(check).or(page.getByTestId('vm-done')).first()).toBeVisible();
    if (await passPick(page)) continue;
    if (await go.isVisible()) {
      await (tap ? go.tap() : go.click());
      await page.waitForTimeout(150);
      continue;
    }
    return;
  }
}

/**
 * Politur P2: gelerntes Wort der Wörter-App (Lexem `base` wie `newLex` der Specs, Uhr `now`), bei dem nur Verstehen heute fällig ist (Benutzen
 * erst in 20 Tagen); zuletzt mit Form `last` abgefragt, Treffer je Form `h` – das steuert, welche Hör-Karte kommt.
 */
export function heardLex(base: Doc, now: number, last: string, h: Record<string, [number, number]> = {}): Doc {
  const D = 86_400_000;
  const dayOf = (ms: number): string => new Date(ms + 2 * 3_600_000).toISOString().slice(0, 10);
  return {
    ...base,
    lv: 3,
    intro: dayOf(now - 10 * D),
    day: dayOf(now - 4 * D),
    u: { due: now - D, s: 3, d: 5, st: 2, reps: 2, lapses: 0, last: now - 4 * D, sd: 3, ls: 0 },
    b: { due: now + 20 * D, s: 20, d: 5, st: 2, reps: 2, lapses: 0, last: now - 4 * D, sd: 24, ls: 0 },
    sync: now - 4 * D,
    fq: { l: last, c: 0, h, nb: 0, ak: null, ew: [] },
  };
}

/**
 * Der Wörter-Plan von heute steht schon. Sonst legt ihn der App-Start im Hintergrund an und holt dazu Alltagswörter: Eine Extra-Runde, die im selben
 * Moment beginnt, bekam je nach Tempo des Rechners sie oder die Wörter der Beispieldaten (28.12.2026).
 */
export const PLANNED = (d: string): Record<string, Doc> => ({ 'vmod/day': { v: 1, d, plan: [], min: 0, due: 0, fresh: 0, ahead: 0, moved: 0, why: '' } });
