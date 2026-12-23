import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import type { InstallOptions } from '../../src/platform/dev/install';
import { WHATS_NEW_KEY, WHATS_NEW_VERSION } from '../../src/features/system/whatsNew';
import { routeToString } from '../../src/app/router/deeplink';
import type { Route } from '../../src/app/router/types';
import { TABS, type TabId } from '../../src/app/shell/tabs';
import { serveDist } from './dist';

// Lädt den Produktions-Build dist/index.html unter einer https-Adresse und spielt den
// Entwicklungs-Adapter von außen ein (CLAUDE.md A7). Jede andere Anfrage wird
// abgefangen, protokolliert und abgebrochen – so beweist jeder Test nebenbei, dass
// die App nichts von fremden Hosts lädt (Kap. 12, Plattform-Test).

export const ORIGIN = 'https://lingo.artifact.test';
const RUNTIME = readFileSync(new URL('../.runtime/fake-claude.js', import.meta.url), 'utf8');

/** Stichtag der Testdaten: Sonntag, 20.09.2026, 21:00 Uhr in Berlin. */
export const SEED_EVENING = '2026-09-20T21:00:00+02:00';
export const MIGRATED = { 'app/schema': { version: 1, cutover: '2026-09-20', migratedAt: Date.parse('2026-09-20T20:30:00+02:00'), app: 'lingo-engine-x' } };

export type Theme = 'dark' | 'dim' | 'light';
export type Lang = 'de' | 'en';

export type BootOptions = {
  /** Optionen des Entwicklungs-Adapters; `false` = gar keine Laufzeit (wie eine gespeicherte Kopie). */
  fake?: InstallOptions | false;
  theme?: Theme;
  lang?: Lang;
  migrated?: boolean;
  now?: string;
  /** Einträge für localStorage vor dem Start (z. B. `sw2:`-Kopien der alten App). */
  localStorage?: Record<string, string>;
  /** `true` = der Hinweis „Was ist neu" (M20) erscheint wie nach einem Update. */
  whatsNew?: boolean;
  /** Adress-Anker beim Start (ohne `#`), z. B. `go=trainer%3Fround%3Dextra` (siehe `bootAt`). */
  hash?: string;
  /**
   * `true` = die Wörter-App schaltet sich beim Start von selbst ein wie bei Emrah (kein `vcfg` im Profil, Emrah 02.11.2026). Standard: das
   * Profil bekommt `vcfg.mod = 0` (Rückweg-Stand), damit Tests des alten Wörter-Bereichs ihn weiter sehen; ein eigenes `vcfg` im Test gewinnt.
   */
  vocabAuto?: boolean;
  /**
   * `true` = die neue Grammatik (Großpaket G, Schalter `gcfg.mod`) ist an wie bei Emrah (kein `gcfg` im Profil). Standard: `gcfg.mod = 0`
   * (Rückweg-Stand, wie bei der Wörter-App), damit die Tests des bisherigen Grammatik-Reiters ihn weiter sehen; ein eigenes `gcfg` im Test gewinnt.
   */
  grammarNew?: boolean;
};

/** Rückweg-Stand der Wörter-App für Tests ohne `vocabAuto` (siehe oben). */
export const VCFG_OFF = { min: 15, ret: 0.9, mod: 0 };
/** Rückweg-Stand der neuen Grammatik für Tests ohne `grammarNew` (siehe oben). */
export const GCFG_OFF = { mod: 0 };

export type Booted = { external: string[]; errors: string[] };

export async function boot(page: Page, opts: BootOptions = {}): Promise<Booted> {
  const external: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (await serveDist(route, ORIGIN)) return;
    external.push(url);
    await route.abort();
  });
  await page.clock.setFixedTime(new Date(opts.now ?? SEED_EVENING));
  // „Was ist neu" (M20) gilt in Tests als gesehen – außer ein Test prüft ihn ausdrücklich.
  if (!opts.whatsNew) {
    await page.addInitScript(([k, v]: [string, string]) => window.localStorage.setItem(k, v), [WHATS_NEW_KEY, WHATS_NEW_VERSION] as [string, string]);
  }
  // Effekte stehen in allen Tests auf „Aus“ (Lernplattform 3.0 P30, Erlebnis-Engine §9.5): Bewegung erzeugt sonst Wackler. Das ist dieselbe Stufe, die Emrah wählen kann,
  // also kein Test-Sondercode im Build. Ein Test, der Bewegung prüft, setzt `lx:fx` in `localStorage` selbst.
  if (!opts.localStorage || !('lx:fx' in opts.localStorage)) {
    await page.addInitScript(() => window.localStorage.setItem('lx:fx', 'off'));
  }
  if (opts.localStorage) {
    await page.addInitScript((entries: Record<string, string>) => {
      for (const [k, v] of Object.entries(entries)) window.localStorage.setItem(k, v);
    }, opts.localStorage);
  }
  if (opts.fake !== false) {
    const fake: InstallOptions = { ...(opts.fake ?? {}) };
    const patch = { ...(fake.patch ?? {}) };
    if (opts.migrated) Object.assign(patch, MIGRATED);
    // Nur Startdaten mit Profil bekommen den Rückweg-Stand (sonst entstünde ein Profil, wo der Test keins will).
    const seed = fake.seed;
    const hasProfile = seed === undefined || seed === 'sample' || seed === 'large' || (typeof seed === 'object' && !!seed['app/profile']);
    if (!opts.vocabAuto && hasProfile && patch['app/profile'] !== null) patch['app/profile'] = { vcfg: VCFG_OFF, ...(patch['app/profile'] ?? {}) };
    if (!opts.grammarNew && hasProfile && patch['app/profile'] !== null) patch['app/profile'] = { gcfg: GCFG_OFF, ...(patch['app/profile'] ?? {}) };
    if (opts.theme || opts.lang) {
      patch['app/profile'] = { ...(patch['app/profile'] ?? {}), ...(opts.lang ? { lang: opts.lang } : {}), ...(opts.theme ? { theme: { m: opts.theme, p: 'ocean' } } : {}) };
    }
    fake.patch = patch;
    await page.addInitScript((o: InstallOptions) => {
      window.__LINGO_FAKE_OPTIONS__ = o;
    }, fake);
    await page.addInitScript({ content: RUNTIME });
  }
  await page.goto(`${ORIGIN}/${opts.hash ? `#${opts.hash}` : ''}`);
  return { external, errors };
}

/**
 * Start direkt an einer Route (Neubau §2.3): `#go=<route>` wird einmal beim Start gelesen, nie
 * geschrieben. Übungen mit im Klick gebauter Sitzung kehren ohne Sitzung zur Herkunft zurück.
 */
export async function bootAt(page: Page, route: Route, opts: BootOptions = {}): Promise<Booted> {
  return boot(page, { migrated: true, ...opts, hash: `go=${encodeURIComponent(routeToString(route))}` });
}

/** Wartet, bis ein Bildschirm fertig eingeblendet ist (Routenname oder Systemzustand). */
export async function screen(page: Page, name: 'loading' | 'nodb' | 'offline' | 'migration' | Route['name']): Promise<void> {
  await page.locator(`[data-screen="${name}"]`).waitFor({ state: 'visible' });
  await page.waitForFunction((n) => {
    const el = document.querySelector(`[data-screen="${n}"]`);
    return !!el && getComputedStyle(el).opacity === '1';
  }, name);
}

/**
 * „Weiter“ (Knopf und Enter) reagiert erst rund 400 ms nach dem Ergebnis (`src/ui/exercise/useSettled.ts`, Schutz vor doppeltem Enter). Vor einem
 * Enter, das weitergehen soll, wartet der Test wie ein Mensch, bis der Knopf bereit ist. Ohne Ergebnis kehrt die Funktion sofort zurück.
 */
export async function settled(page: Page): Promise<void> {
  await expect(page.locator('[data-held]')).toHaveCount(0);
}

/** Wurzel-Bildschirm eines Reiters (aus `src/app/shell/tabs.ts`). */
export const tabRoot = (id: TabId): Route['name'] => (TABS.find((t) => t.id === id) ?? TABS[0]).root.name;

/**
 * Reiter öffnen und auf seiner Wurzel stehen (Neubau §2.4). Ein fremder Reiter zeigt seinen
 * Stapel; ein zweiter Tipp auf den nun aktiven Reiter führt zur Wurzel.
 */
/**
 * Reiter öffnen. `apply` ist seit UX-Neuanfang B (Emrah 02.11.2026: vier Reiter) kein Reiter mehr, sondern die Seite „Praxis“
 * unter Heute › Freiwillig (`today-practice`, am Laptop ab 1280 px in der Kontextspalte `ctx-today-practice`).
 */
export async function openTab(page: Page, id: TabId | 'apply'): Promise<void> {
  if (id === 'apply') return openPractice(page);
  const root = tabRoot(id);
  const btn = page.getByTestId(`tab-${id}`);
  await btn.click();
  if ((await btn.getAttribute('aria-current')) === 'page' && !(await page.locator(`[data-screen="${root}"]`).isVisible())) await btn.click();
  await screen(page, root);
}

/** Seite „Praxis“ öffnen: Reiter Heute, dann „Praxis: alles zum Üben“ (die sichtbare der beiden Stellen). */
export async function openPractice(page: Page): Promise<void> {
  if (await page.locator('[data-screen="apply"]').isVisible()) return;
  await openTab(page, 'today');
  const link = page.locator('[data-testid="today-practice"]:visible, [data-testid="ctx-today-practice"]:visible').first();
  await link.click();
  await screen(page, 'apply');
}

/** Klappt auf „Anwenden“ die Zeilen „… Übungen für den Laptop ›“ und „Mehr Übungen ›“ auf (Lernplattform 2.0 §2.6), sofern vorhanden. */
export async function openApplyFolds(page: Page): Promise<void> {
  await page.getByTestId('apply-hub').waitFor();
  for (const id of ['apply-laptop-fold', 'apply-more']) {
    const b = page.getByTestId(id);
    if ((await b.count()) > 0 && (await b.getAttribute('aria-expanded')) === 'false') await b.click();
  }
}

/**
 * Einstieg per Test-ID öffnen (`hub-course`, `hub-grammar`, `hub-drill-*` …): probiert die Reiter
 * aus der Reiterleiste der Reihe nach, bis der Einstieg sichtbar ist – unabhängig von der Zahl der
 * Reiter –, danach die Seite Sprechen (über Heute). Einstiege, die erst nach dem Laden erscheinen, wartet der letzte Reiter ab.
 */
export async function openEntry(page: Page, testId: string): Promise<void> {
  await page.getByTestId('tabbar').waitFor();
  // UX-Neuanfang B: die Praxis-Seite (`apply`) ist kein Reiter mehr; sie kommt nach den Reitern dran (über Heute › Praxis).
  for (const id of [...TABS.map((t) => t.id), 'apply' as const]) {
    await openTab(page, id);
    if (id === 'apply') await openApplyFolds(page);
    const el = page.getByTestId(testId).first();
    if (await el.isVisible()) {
      await el.click();
      return;
    }
  }
  // Sprechen ist seit 04.10.2026 kein Reiter mehr (Seite über Heute); dort liegen die Einstiege am Platz `speak`.
  await openSpeak(page);
  {
    const el = page.getByTestId(testId).first();
    if (await el.isVisible()) {
      await el.click();
      return;
    }
  }
  // Nichts gefunden: Einstiege, die auf Daten warten (z. B. Kurzübungen), erscheinen auf „Üben“.
  await openTab(page, 'learn');
  await page.getByTestId(testId).first().click();
}

/** Reiter „Üben“ (Kurs, Grammatik, Kurzübungen, freie Runde …; Test-ID `learn-hub`). */
export async function openLearnPage(page: Page): Promise<void> {
  await openTab(page, 'learn');
}

/** Profil-Blatt öffnen: Profil-Knopf oben links auf „Fortschritt“ (Relaunch P2 S1-SHELL, vorher auf jeder Reiter-Wurzel). */
export async function openProfile(page: Page): Promise<void> {
  const btn = page.getByTestId('open-profile');
  await page.getByTestId('tabbar').waitFor();
  for (let i = 0; i < 2 && !(await btn.isVisible()); i++) await page.getByTestId('tab-progress').click();
  await btn.click();
  await page.getByTestId('profile-sheet').waitFor();
}

/** Serie im Profil-Blatt prüfen (die Zahl stand früher auf „Dein Stand“), danach Blatt schließen. */
export async function expectStreak(page: Page, n: string): Promise<void> {
  await openProfile(page);
  await expect(page.getByTestId('profile-sheet-streak')).toContainText(n);
  await page.keyboard.press('Escape');
  await page.getByTestId('profile-sheet').waitFor({ state: 'detached' });
}

/** „Dein Stand“: Profil-Blatt → „Dein Stand ›“ (war ein Reiter). */
export async function openOverview(page: Page): Promise<void> {
  await openProfile(page);
  await page.getByTestId('profile-overview').click();
  // Das Profil-Blatt blendet aus; erst danach zählt der Bildschirm (axe, Dialog-Zählung).
  await page.getByTestId('profile-sheet').waitFor({ state: 'detached' });
  await screen(page, 'overview');
}

/**
 * Einstellungen öffnen: das Zahnrad (Kopf von „Fortschritt“, Übungsleiste, System-Bildschirme), ab 600 px
 * „Einstellungen“ in der Navigation, sonst über „Fortschritt“ › Profil-Blatt („Einstellungen ›“).
 */
export async function openSettings(page: Page): Promise<void> {
  // Das Zahnrad des Lade-Bilds verschwindet mit dem Laden; erst danach entscheiden, welcher Weg gilt.
  await page.locator('[data-screen="loading"]').waitFor({ state: 'detached' });
  const gear = page.locator('[data-testid="open-settings"]:visible').first();
  if (await gear.isVisible().catch(() => false)) {
    await gear.click();
    return;
  }
  const side = page.getByTestId('side-settings');
  if (await side.isVisible().catch(() => false)) {
    await side.click();
    return;
  }
  // In Übungen steht das Zahnrad nicht in der Leiste (Relaunch P3): „Einstellungen“ ist ein Punkt im Menü „…“.
  const menu = page.getByTestId('exercise-menu').first();
  if (await menu.isVisible().catch(() => false)) {
    await menu.click();
    await page.getByTestId('exercise-menu-list').getByTestId('open-settings').click();
    return;
  }
  await openProfile(page);
  await page.getByTestId('profile-settings').click();
  await page.getByTestId('profile-sheet').waitFor({ state: 'detached' });
}

/** Lesen öffnen (Relaunch P2 S1-SHELL: kein eigener Reiter mehr, sondern eine Seite unter „Praxis“). */
export async function openRead(page: Page): Promise<void> {
  if (await page.locator('[data-screen="read"]').isVisible()) return;
  await openPractice(page);
  await page.getByTestId('hub-read').click();
  await screen(page, 'read');
}

/** Fehlergrenze testen (G4): der Bildschirm `route` wirft beim nächsten Zeichnen genau einmal. */
export const crashOnce = (route: string): Record<string, string> => ({ 'lx:crash-once': route });

/**
 * Freiwilliges Extra „Sprechen“ öffnen (seit 04.10.2026 kein Reiter; seit Lernplattform 2.0 steht auf Heute nur die Zeile „Extra ›“ nach der
 * Pflicht, immer erreichbar ist der Weg Grammatik › Extra › Sprechen üben).
 * Es zeigt nur noch das Rollenspiel und das Einwand-Training.
 */
export async function openSpeak(page: Page): Promise<void> {
  if (!(await page.getByTestId('speak-hub').isVisible())) {
    await openTab(page, 'learn');
    await page.getByTestId('hub-extra').click();
    await page.locator('[data-testid="extra-group-speak"] [data-testid="extra-opt"]').click();
    await screen(page, 'speak');
  }
  await page.getByTestId('speak-hub').waitFor();
}

/** Prüfungen, die auf jedem Bildschirm gelten (Kap. 12). */
export async function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const text = document.body.innerText;
    for (const bad of ['undefined', 'NaN']) if (new RegExp(`\\b${bad}\\b`).test(text)) out.push(`Text enthält „${bad}"`);
    if (text.includes('[object Object]')) out.push('Text enthält „[object Object]"');
    const ph = /\{\w+\}/.exec(text);
    if (ph) out.push(`Unersetzter Platzhalter ${ph[0]}`);
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`Querscrollen: ${document.documentElement.scrollWidth} > ${vw}`);
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('[aria-hidden="true"], .sr-only')) continue;
      // Waagrecht wischbare Leisten (z. B. Wendungs-Chips, Phase 3) dürfen über den Rand laufen.
      if (el.closest('[data-hscroll]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > vw + 1 || r.left < -1) out.push(`Ragt aus dem Bild: <${el.tagName.toLowerCase()} class="${el.className}"> (${Math.round(r.left)}–${Math.round(r.right)})`);
      const clips = ['hidden', 'clip'].includes(cs.overflowX) || ['hidden', 'clip'].includes(cs.overflowY);
      const hasText = Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
      if (clips && hasText && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2)) out.push(`Abgeschnittener Text: „${el.textContent?.trim().slice(0, 40)}"`);
    }
    return [...new Set(out)].slice(0, 10);
  });
}
