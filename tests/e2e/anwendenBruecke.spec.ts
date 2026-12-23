import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { boot, layoutProblems, MIGRATED, openTab, screen } from './fixtures';
import { TUE_9, TW_DUTY, profileWith, reviewedLog } from './heuteHelpers';
import { dump } from './trainerHelpers';

// Großpaket P „Politur“, P4 „Anwenden als Brücke“ (Entscheidung E2 vom 13.11.2026): Schritt 3 = täglich zwei eigene Sätze mit einem Wort aus der
// Wörter-App und einem Grammatik-Muster. Vorgabe sichtbar („Benutze: …“), Urteil je Element, Rückfluss an Wörter-App und Muster-Zähler.
// Die Testlaufzeit antwortet fest (`src/platform/dev/canned/applyBridge.ts`: `zzpat` → Muster falsch, `zzword` → Wort falsch).

type Doc = Record<string, unknown>;
type Fake = { sampleCalls: Array<{ id: string | null; tier: string }> };
const TUE = '2026-09-22';
const NOW = Date.parse(TUE_9);
const D = 86_400_000;
const AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const calls = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { __LINGO_FAKE__: Fake }).__LINGO_FAKE__.sampleCalls.filter((c) => /^(apply-|c1-mail|combo-)/.test(c.id ?? '')).map((c) => `${c.id}:${c.tier}`));
const doc = async (page: Page, path: string): Promise<Doc> => (await dump(page))[path] ?? {};
const bridgeItems = async (page: Page): Promise<Doc[]> => (((await doc(page, 'out/2026-09')) as { items?: Doc[] }).items ?? []).filter((i) => i.k === 'bridge');
const axe = async (page: Page): Promise<string[]> => {
  await page.waitForTimeout(400);
  return (await new AxeBuilder({ page }).withTags(AXE).analyze()).violations.map((v) => v.id);
};

/** Lexem der Wörter-App auf Stufe `lv`; `day` = letzter Übungstag, `own` = eigene geprüfte Sätze; Termin weit in der Zukunft (keine Planwirkung). */
function lex(lv: number, o: { day?: string | null; own?: number } = {}): Doc {
  const t = NOW - 30 * D;
  const intro = new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const fs = { s: 400, d: 4, st: 2, reps: 6, lapses: 0, last: NOW - D, sd: 30, ls: 0 };
  return {
    v: 1, k: 'w', of: null, core: null, sense: null, lv,
    u: { due: NOW + 60 * D, ...fs }, b: { due: NOW + 60 * D, ...fs },
    day: o.day ?? null, dayU: null, step: null, ev: { f: ['2026-09-01', '2026-09-05', '2026-09-10'], o: o.own ?? 0, s: 0 }, sn: [['a', intro]], gr: null, reg: null, pri: 'edge', lc: 0, pair: null, mv: 0, sync: NOW - D, mig: null, intro,
    fq: { l: 'gap', c: 0, h: { gap: [3, 3] }, nb: 0, ak: null, ew: [] },
  };
}

/** Tagesweg-Plan vom Dienstag: Schritt 3 „Anwenden“ mit 3 Minuten; Grammatik-Thema des Tages = Bedingungssätze, Muster „third conditional“. */
function twPlan(over: Doc = {}): Doc {
  return {
    d: TUE, v: 1, ids: [], why: [], duty: TW_DUTY, goal: { review: 2, due: 2, new: 0, ahead: 0 }, lesson: null, at: 1,
    u: { v: 1, shape: 'full', goalMin: 25, theme: '', min: 26, rv: 2, tw: 1, ap: 'combo', gt: { intro: null, pats: ['cn.third'], topics: ['conditionals'] }, b: [[1, 'review', 18, { repairs: 0 }], [2, 'grammar', 5, { errs: 0 }], [3, 'task.apply', 3]], ...over },
  };
}

/**
 * Wie bei Emrah: Wörter-App an; ein Wort wird gerade gelernt (Stufe 3, heute geübt), eines sitzt (Stufe 6, ein eigener Satz); ein sicheres Muster.
 * Schritt 1 und 2 sind erledigt: Schritt 3 ist der letzte, danach geht es zu Heute (Politur P1: ein offener Schritt würde direkt starten).
 */
/** O4: „third conditional“ steht schon auf Stufe 4 (eigener Satz); die Stufen davor prüft ein eigener Test. */
const OWN: Doc = { ap: { 'cn.third': { s: 4, k: 0, w: 0, d: '2026-09-21' } } };
function emrah(profile: Doc = {}, plan: Doc = twPlan(), ap: Doc = OWN): Record<string, Doc> {
  const base = profileWith(TUE, plan, ['review', 'u-focus'], { vcfg: { min: 15, ret: 0.9, mod: 1 }, newPerDay: 0, ...profile });
  return {
    ...base,
    ...reviewedLog(TUE),
    'app/schema': { ...MIGRATED['app/schema'], vocabModule: { v: 1, t: NOW - 3_600_000, state: 'done' } },
    'vocab/achieve': { lex: lex(3, { day: TUE }) },
    'vocab/affect': { lex: lex(6, { own: 1 }) },
    'grammar/reported': { pats: { 'rs.backshift': { n: 4, c: 4, last: Date.parse('2026-09-12T10:00:00+02:00'), h: 0, r: 7, k: 3, dd: ['2026-09-10', '2026-09-12'], s: '2026-09-12', i: '2026-09-01' } } },
    // Das Muster des heutigen Grammatik-Schritts ist schon geübt (Live-Kommentar 07.12.2026: ein nie geübtes Muster kommt nicht als „heute“).
    'grammar/conditionals': { pats: { 'cn.third': { n: 2, c: 1, last: Date.parse('2026-09-21T10:00:00+02:00'), h: 0, r: 1, k: 2, dd: ['2026-09-21'], i: '2026-09-21' } }, ...ap },
  };
}

const S1_BAD = 'If we had called them earlier, we would have achieved our sales target zzpat.';
const S1_FIXED = 'If we had called them earlier, we would have achieved our sales target.';
// Eigener Satzanfang (nicht der vorgeschlagene „Their buyer told me that …“): nur dann zählt das Muster als „frei verwendet“ (Prüfbefund 13.11.2026).
const S2_OK = 'The client’s buyer told me that the delay would affect the budget.';

test.describe('Handy 375 × 700 (Außendisplay)', () => {
  test.use({ viewport: { width: 375, height: 700 }, hasTouch: true });

  test('Schritt 3: zwei Brücken-Sätze aus dem Lernstand; Vorgabe mit „steht im Satz“, Urteil je Element, erst selbst nochmal, Rückfluss, Schritt erledigt', async ({ page }) => {
    const { errors, external } = await boot(page, { migrated: false, now: TUE_9, localStorage: { 'lx:input': 'touch' }, fake: { patch: emrah({ apc: { n: 4, d: '2026-09-21' } }) } });
    await screen(page, 'today');
    await openTab(page, 'apply');
    // Seite Anwenden: Pflicht = zwei eigene Sätze mit den Minuten aus dem Plan; Mails und Zusammenfassung freiwillig mit ehrlicher Zeit.
    await expect(page.getByTestId('apply-hub')).toHaveAttribute('data-v', '3');
    await expect(page.getByTestId('ax-today-start')).toHaveAttribute('data-kind', 'bridge');
    await expect(page.getByTestId('ax-today-start')).toContainText('Zwei eigene Sätze');
    await expect(page.getByTestId('ax-today-start')).toContainText('ca. 3 Min.');
    await expect(page.getByTestId('hub-combo-own')).toHaveCount(0);
    for (const id of ['ax-row-reply', 'ax-row-write', 'ax-row-summary']) {
      await expect(page.getByTestId(id)).toBeEnabled();
      await expect(page.getByTestId(id)).toContainText('6–9 Min.');
    }
    expect(await layoutProblems(page)).toEqual([]);
    expect(await axe(page)).toEqual([]);

    await page.getByTestId('ax-today-start').click();
    await screen(page, 'applyBridge');
    await expect(page.getByTestId('bridge')).toHaveAttribute('data-mode', 'duty');
    // Satz 1: das gerade gelernte Wort (heute geübt) + das Muster des heutigen Grammatik-Schritts, mit Bedeutung, Formel, Situation und Satzanfang.
    const task = page.getByTestId('bx-task');
    await expect(task).toHaveAttribute('data-word', 'achieve');
    await expect(task).toHaveAttribute('data-pat', 'cn.third');
    await expect(page.getByTestId('bx-meaning')).toHaveText(/erreichen, schaffen/);
    // O4 (Emrah 23.12.2026): erst Situation und Aussage, dann das Wort, dann „So geht es“; die Formel liegt hinter „Hilfe“ und erklärt ihre Fachwörter.
    await expect(page.getByTestId('bx-situation')).toContainText('verlorenen Auftrag');
    await expect(page.getByTestId('bx-say')).toHaveText(/^Sag, was früher anders gelaufen wäre/);
    await expect(page.getByTestId('bx-pat')).toContainText('Zu spät: Was früher anders gelaufen wäre');
    await expect(page.getByTestId('bx-example-en-mark')).toHaveText(['If we had flagged', 'we would have avoided']);
    await page.getByTestId('bx-hilfe').click();
    await expect(page.getByTestId('bx-form')).toContainText('if + Past Perfect (had done)');
    await page.getByTestId('bx-hilfe').click();
    // Polierrunde 2 Q4 (F2 = A): warum dieses Wort und Muster steht hinter „Wozu?“ (nicht mehr als zwei Zeilen über dem Feld).
    await page.getByTestId('purpose-info').click();
    await expect(page.getByTestId('purpose')).toContainText('Erst im eigenen Satz');
    await expect(page.getByTestId('why-line')).toHaveAttribute('data-code', 'today|today');
    await expect(page.getByTestId('why-line')).toContainText('heute geübt – jetzt selbst benutzen');
    await expect(page.getByTestId('why-line')).toContainText('dein Grammatik-Thema von heute');
    await page.getByTestId('purpose-info').click();
    await expect(page.getByTestId('bx-check')).toBeDisabled();
    expect(await layoutProblems(page)).toEqual([]);
    expect(await axe(page)).toEqual([]);

    // Satzanfang (hinter „Hilfe“) antippen übernimmt ihn; ohne das Wort kommt erst ein Hinweis – ohne Anfrage an Claude.
    await page.getByTestId('bx-hilfe').click();
    await page.getByTestId('bx-starter-use').click();
    const input = page.getByTestId('bx-input');
    await expect(input).toHaveValue('Looking back, if we ');
    await input.fill('Looking back, if we had called them earlier, we would have won the order.');
    await expect(page.getByTestId('bx-word')).toHaveAttribute('data-in', 'false');
    // Doppeltipp (O3b): der zweite Tipp trifft nicht „Trotzdem prüfen“ – keine Anfrage, der Hinweis bleibt stehen.
    await page.getByTestId('bx-check').dblclick();
    await expect(page.locator('[data-slot="hint"]')).toContainText('„achieve“ steht noch nicht in deinem Satz');
    await expect(page.getByTestId('bx-check')).toHaveText('Trotzdem prüfen');
    expect(await calls(page)).toEqual([]);

    await input.fill(S1_BAD);
    await expect(page.getByTestId('bx-word')).toHaveAttribute('data-in', 'true');
    await expect(page.getByTestId('bx-word-dot')).toHaveText('steht im Satz');
    await page.getByTestId('bx-check').click();

    // Rückmeldung in drei Zeilen: Wort ✓, Muster ✕, „Merk dir“ – je mit einem Satz Warum. Die bessere Fassung steht noch nicht da.
    await expect(page.getByTestId('bx-result')).toBeVisible();
    expect(await calls(page)).toEqual(['apply-bridge:default']);
    await expect(page.getByTestId('bx-row-word')).toHaveAttribute('data-mark', 'ok');
    await expect(page.getByTestId('bx-row-word')).toContainText('richtig benutzt');
    await expect(page.getByTestId('bx-row-word-why')).not.toBeEmpty();
    await expect(page.getByTestId('bx-row-pat')).toHaveAttribute('data-mark', 'bad');
    await expect(page.getByTestId('bx-row-pat')).toContainText('noch nicht richtig');
    await expect(page.getByTestId('bx-row-pat-why')).toContainText('andere Verbform');
    await expect(page.getByTestId('bx-keep')).toContainText('Merk dir:');
    await expect(page.locator('[data-slot="comparison"]')).toHaveCount(0);
    await expect(page.getByTestId('bx-better')).toHaveCount(0);
    await expect(page.getByTestId('bx-repair-note')).toBeVisible();
    // Erst selbst nochmal schreiben, dann der Vergleich „Du → besser“; die Profi-Fassung ist aufklappbar.
    await page.getByTestId('bx-redo').click();
    await page.getByTestId('bx-redo-input').fill(S1_FIXED);
    await page.getByTestId('bx-redo-done').click();
    await expect(page.getByTestId('bx-redo-text')).toContainText(S1_FIXED);
    await expect(page.locator('[data-slot="comparison"]')).toContainText('achieved our sales target');
    await expect(page.getByTestId('bx-better-text')).toHaveCount(0);
    await page.getByTestId('bx-better').click();
    await expect(page.getByTestId('bx-better-text')).toContainText('achieved');
    expect(await layoutProblems(page)).toEqual([]);
    expect(await axe(page)).toEqual([]);
    await page.getByTestId('bx-next').click();

    // Claude hat in dieser Ansicht schon geantwortet: für Satz 2 darf es eine passende Situation geben (hier: geprüfter Rahmen, beim Öffnen gewählt).
    // Satz 2: das Wort, das sitzt (Stufe 6, ein eigener Satz fehlt noch) + ein sicheres früheres Muster.
    await expect(task).toHaveAttribute('data-word', 'affect');
    await expect(task).toHaveAttribute('data-pat', 'rs.backshift');
    await page.getByTestId('purpose-info').click();
    await expect(page.getByTestId('why-line')).toContainText('sitzt schon – eigener Satz 2 von 2 bis zur höchsten Stufe');
    await expect(page.getByTestId('why-line')).toContainText('sitzt schon – so bleibt es frisch');
    await page.getByTestId('purpose-info').click();
    await input.fill(S2_OK);
    await page.getByTestId('bx-check').click();
    await expect(page.getByTestId('bx-row-word')).toHaveAttribute('data-mark', 'ok');
    await expect(page.getByTestId('bx-row-pat')).toHaveAttribute('data-mark', 'ok');
    await expect(page.locator('[data-slot="comparison"]')).toHaveCount(0);
    // Rückfluss sichtbar: eigener Satz gezählt (2 von 2), Muster als frei verwendet gezählt.
    await expect(page.getByTestId('bx-ev')).toHaveAttribute('data-own', '2');
    await expect(page.getByTestId('bx-ev')).toContainText('damit hast du beide');
    await expect(page.getByTestId('bx-pat-counted')).toBeVisible();
    await expect(page.getByTestId('bx-next')).toHaveText('Fertig');
    await page.getByTestId('bx-next').click();
    // Politur P1: ein Abschluss je Schritt – nach dem letzten Schritt des Tages direkt zu Heute, keine Zwischenkarte.
    await screen(page, 'today');

    // Gespeichert: zwei Ergebnisse (Art bridge) mit Wort-Kennung und Schreibzeit; Schritt 3 erledigt, Anwenden-Tag gezählt.
    expect(await calls(page)).toEqual(['apply-bridge:default', 'apply-bridge:default']);
    const items = await bridgeItems(page);
    expect(items.map((i) => [i.theme, i.ok, (i.fb as Doc).w, (i.fb as Doc).p, (i.fb as Doc).pat])).toEqual([
      ['vocab/achieve', false, 'ok', 'wrong', 'cn.third'],
      ['vocab/affect', true, 'ok', 'ok', 'rs.backshift'],
    ]);
    expect(items.every((i) => typeof i.ms === 'number' && i.d === TUE)).toBe(true);
    const profile = await doc(page, 'app/profile');
    await expect.poll(async () => ((await doc(page, 'app/profile')).act as Record<string, Doc>)[TUE]?.['u-task']).toBe(1);
    await expect.poll(async () => (await doc(page, 'app/profile')).apc).toEqual({ n: 5, d: TUE });
    // Sätze unter 10 Sekunden sind keine Messung: der Zeit-Mittelwert bleibt unberührt.
    expect(profile.abm).toBeUndefined();
    // Fehlersatz mit Muster, Situation und korrigierter Fassung.
    const repairs = (((await doc(page, 'app/repair')) as { items?: Doc[] }).items ?? []).filter((r) => r.wrong === S1_BAD);
    expect(repairs).toHaveLength(1);
    expect(repairs[0]).toMatchObject({ right: S1_FIXED, src: 'write', pat: 'cn.third' });
    expect(String(repairs[0]?.ctx)).toContain('verlorenen Auftrag');
    // Muster: eigener Zähler „frei verwendet“ nur beim richtigen Muster; kein BKT-Schritt (p, n, last unverändert).
    const reported = await doc(page, 'grammar/reported');
    expect(reported.fu).toEqual({ 'rs.backshift': { n: 1, d: TUE } });
    expect((await doc(page, 'grammar/conditionals')).fu).toBeUndefined();
    expect([reported.p, reported.n]).toEqual([0.435, 37]);
    // Wörter-App: „affect“ hat jetzt zwei eigene Sätze und den Satz in „Deine Sätze“; „achieve“ (Stufe 3) nur den Verlaufseintrag.
    const affect = (await doc(page, 'vocab/affect')).lex as { ev: { o: number }; os?: unknown[][]; b: { due: number } };
    expect(affect.ev.o).toBe(2);
    expect(affect.os?.[0]?.[1]).toBe(S2_OK);
    expect(affect.b.due).toBe(NOW + 60 * D);
    expect(((await doc(page, 'vocab/achieve')).lex as { ev: { o: number } }).ev.o).toBe(0);
    const vlog = Object.entries(await dump(page)).filter(([p]) => /^vlog\/\d/.test(p)).flatMap(([, d]) => Object.values(((d).e as Record<string, unknown[]> | undefined) ?? {}));
    expect(vlog.map((r) => [r[1], r[3], r[5]]).sort()).toEqual([['vocab/achieve', 'own', 'ok'], ['vocab/affect', 'own', 'ok']]);
    expect(errors).toEqual([]);
    expect(external).toEqual([]);
  });

  // Live-Kommentar Emrah 07.12.2026 („3. Form passiver Sinn..? ich verstehe die Aufgabenform gar nicht … ohne Hilfe“).
  test('Muster verständlich (O4): Situation, Aussage, Wort und Beispiel offen, Rest hinter „Hilfe“; „Beispiel mit meinem Wort“ zeigt einen Satz, übernimmt ihn nicht', async ({ page }) => {
    const { errors, external } = await boot(page, { migrated: false, now: TUE_9, localStorage: { 'lx:input': 'touch' }, fake: { patch: emrah({ apc: { n: 4, d: '2026-09-21' } }) } });
    await screen(page, 'today');
    await openTab(page, 'apply');
    await page.getByTestId('ax-today-start').click();
    await screen(page, 'applyBridge');
    const task = page.getByTestId('bx-task');
    await expect(task).toHaveAttribute('data-pat', 'cn.third');
    // Satzanfang und Claude-Hilfe liegen hinter „Hilfe“.
    await expect(page.getByTestId('bx-starter')).toHaveCount(0);
    await expect(page.getByTestId('bx-help-ask')).toHaveCount(0);
    // iPhone (390 × 844, Touch): das Schreibfeld liegt im ersten Bild.
    const box = await page.getByTestId('bx-input').boundingBox();
    expect((box?.y ?? 9999) + (box?.height ?? 0)).toBeLessThanOrEqual(844);
    // Beispiel aus dem Berufsalltag, Musterform hervorgehoben (beide Teile), darunter die Übersetzung.
    await expect(page.getByTestId('bx-example-en')).toHaveText('If we had flagged the risk in March, we would have avoided the delay.');
    await expect(page.getByTestId('bx-example-en-mark')).toHaveText(['If we had flagged', 'we would have avoided']);
    await expect(page.getByTestId('bx-example-de')).toHaveText('Hätten wir das Risiko im März gemeldet, hätten wir die Verzögerung vermieden.');
    await page.getByTestId('bx-hilfe').click();
    await expect(page.getByTestId('bx-starter')).toBeVisible();
    await expect(page.getByTestId('bx-help-ask')).toHaveText('Beispiel mit meinem Wort (Claude)');
    expect(await layoutProblems(page)).toEqual([]);
    expect(await axe(page)).toEqual([]);

    // Hilfe: ein Aufruf (quick), ein Satz mit „achieve“, Übersetzung, Erklärung und der Hinweis, selbst zu schreiben; das Feld bleibt leer.
    await page.getByTestId('bx-help-ask').click();
    await expect(page.getByTestId('bx-help-out')).toBeVisible();
    await expect(page.getByTestId('bx-help-en')).toContainText('achieve');
    await expect(page.getByTestId('bx-help-en-mark')).toHaveText('Reviewed by the whole team');
    await expect(page.getByTestId('bx-help-de')).toContainText('Vom ganzen Team');
    await expect(page.getByTestId('bx-help-why')).toContainText('Satzanfang');
    await expect(page.getByTestId('bx-help-own')).toContainText('Schreib jetzt deinen eigenen Satz');
    await expect(page.getByTestId('bx-help-ask')).toHaveCount(0);
    await expect(page.getByTestId('bx-input')).toHaveValue('');
    expect(await calls(page)).toEqual(['apply-bridge-help:quick']);
    expect(await layoutProblems(page)).toEqual([]);
    expect(await axe(page)).toEqual([]);

    // Erstes Tippen klappt den Hilfesatz ein; „Beispiel nochmal zeigen“ klappt ihn wieder auf (das Ergebnis vermerkt das als fb.h = 2).
    // O4: solange die Bildschirmtastatur offen ist, sind Beispiel und Hilfe eingeklappt; danach stehen sie wieder da.
    await page.getByTestId('bx-input').fill('If our team');
    await expect(page.getByTestId('bx-hilfe-area')).toHaveCount(0);
    await expect(page.getByTestId('bx-example')).toHaveCount(0);
    await page.getByTestId('bx-input').blur();
    await expect(page.getByTestId('bx-help-out')).toHaveCount(0);
    await page.getByTestId('bx-help-reopen').click();
    await expect(page.getByTestId('bx-help-out')).toBeVisible();
    expect(await calls(page)).toEqual(['apply-bridge-help:quick']);
    // Wertung wie bisher; nach der Hilfe zählt das Muster nicht als „frei verwendet“ – mit einem Satz, warum.
    await page.getByTestId('bx-input').fill('If our team had planned better, we would have achieved the target in May.');
    await expect(page.getByTestId('bx-help-out')).toHaveCount(0);
    await page.getByTestId('bx-check').click();
    await expect(page.getByTestId('bx-row-pat')).toHaveAttribute('data-mark', 'ok');
    await expect(page.getByTestId('bx-row-word')).toHaveAttribute('data-mark', 'ok');
    await expect(page.getByTestId('bx-help')).toHaveCount(0);
    await expect(page.getByTestId('bx-pat-helped')).toHaveText('Das Muster zählt heute nicht als frei verwendet – du hattest Hilfe. Ohne Hilfe zählt es beim nächsten Mal.');
    await expect(page.getByTestId('bx-pat-counted')).toHaveCount(0);
    await expect(page.getByTestId('bx-help-copied')).toHaveCount(0);
    await expect.poll(async () => (await bridgeItems(page)).length).toBe(1);
    expect(((await bridgeItems(page))[0]?.fb as Doc).h).toBe(2);
    expect((await doc(page, 'grammar/conditionals')).fu).toBeUndefined();
    expect(await layoutProblems(page)).toEqual([]);

    // Satz 2: die Hilfe ist wieder zu und wird frisch angeboten.
    await page.getByTestId('bx-next').click();
    await expect(task).toHaveAttribute('data-pat', 'rs.backshift');
    await expect(page.getByTestId('bx-hilfe-panel')).toHaveCount(0);
    await page.getByTestId('bx-hilfe').click();
    await expect(page.getByTestId('bx-help-out')).toHaveCount(0);
    // Hilfesatz fast abgeschrieben: zählt nicht als eigener Satz mit dem Wort (kein Beleg in der Wörter-App).
    await page.getByTestId('bx-help-ask').click();
    await expect(page.getByTestId('bx-help-en')).toContainText('affect');
    const copy = (await page.getByTestId('bx-help-en').textContent()) ?? '';
    await page.getByTestId('bx-input').fill(copy);
    await page.getByTestId('bx-check').click();
    await expect(page.getByTestId('bx-help-copied')).toContainText('„affect“');
    await expect(page.getByTestId('bx-ev')).toHaveCount(0);
    await expect.poll(async () => (await bridgeItems(page)).length).toBe(2);
    expect(((await doc(page, 'vocab/affect')).lex as { ev: { o: number } }).ev.o).toBe(1);
    expect(errors).toEqual([]);
    expect(external).toEqual([]);
  });

  test('O4 Stufen: neues Muster ansehen → ergänzen → „Verstehe ich nicht“ ohne Fehler; höchstens drei Karten, dann der sichere eigene Satz ohne Warten auf Claude', async ({ page }) => {
    const { errors } = await boot(page, { migrated: false, now: TUE_9, localStorage: { 'lx:input': 'touch' }, fake: { patch: { ...emrah({ apc: { n: 4, d: '2026-09-21' } }, twPlan(), {}), 'grammar/conditionals': { pats: { 'cn.third': { n: 0, c: 0, h: 0, r: 0, k: 0, dd: [], i: '2026-09-21' } } } } } });
    await screen(page, 'today');
    await openTab(page, 'apply');
    await page.getByTestId('ax-today-start').click();
    await screen(page, 'applyBridge');
    // Stufe 1: ansehen, in Alltagssprache; kein Fachwort ohne Erklärung.
    await expect(page.getByTestId('bx-look')).toHaveAttribute('data-pat', 'cn.third');
    await expect(page.getByTestId('bx-look-name')).toHaveText('Zu spät: Was früher anders gelaufen wäre');
    await expect(page.getByTestId('bx-look-form')).toContainText('Past Perfect (had done)');
    expect(await layoutProblems(page)).toEqual([]);
    expect(await axe(page)).toEqual([]);
    await page.getByTestId('bx-look-go').click();
    // Stufe 2: Lücke aus dem geprüften Vorrat, die Aussage steht darüber.
    const card = page.getByTestId('bx-step');
    await expect(card).toHaveAttribute('data-stage', '2');
    await expect(page.getByTestId('gr-lead')).toContainText('Sag, was früher anders gelaufen wäre');
    expect(await layoutProblems(page)).toEqual([]);
    const before = await doc(page, 'grammar/conditionals');
    // „Verstehe ich nicht“: Erklärung mit zwei Beispielen; danach falsch → kein Fehlersatz, Stufe leichter, Merker gesetzt.
    await page.getByTestId('gu-open').click();
    await expect(page.getByTestId('gu-sheet')).toHaveAttribute('data-pat', 'cn.third');
    await expect(page.getByTestId('gu-example')).toHaveCount(2);
    await expect(page.getByTestId('gu-note')).toContainText('nicht als Fehler');
    expect(await axe(page)).toEqual([]);
    await page.getByTestId('gu-back').click();
    await page.getByTestId('dont-know').click();
    await page.getByTestId('next').click();
    await expect(page.getByTestId('bx-look')).toBeVisible();
    await expect.poll(async () => ((await doc(page, 'grammar/conditionals')).nu as Doc | undefined)?.['cn.third']).toEqual({ n: 1, d: TUE });
    await expect.poll(async () => (((await doc(page, 'grammar/conditionals')).ap as Record<string, Doc> | undefined)?.['cn.third'])?.s).toBe(1);
    const after = await doc(page, 'grammar/conditionals');
    expect((after.errors as unknown[] | undefined)?.length ?? 0).toBe((before.errors as unknown[] | undefined)?.length ?? 0);
    await expect.poll(async () => (((await doc(page, `log/${TUE}`)).flags as Doc[] | undefined) ?? []).some((f) => f.r === 'unclear')).toBe(true);
    // Zwei weitere Karten, dann reicht es für heute.
    await page.getByTestId('bx-look-go').click();
    for (let i = 0; i < 2; i++) {
      await expect(card).toBeVisible();
      const had = await page.getByTestId('gr-item').innerText();
      await page.getByTestId('dont-know').click();
      await page.getByTestId('next').click();
      if (await page.getByTestId('bx-look-go').count()) await page.getByTestId('bx-look-go').click();
      await expect.poll(async () => (await page.getByTestId('gr-item').count()) === 0 || (await page.getByTestId('gr-item').innerText()) !== had).toBe(true);
    }
    await expect(page.getByTestId('bx-steps-done')).toBeVisible();
    await page.getByTestId('bx-steps-next').click();
    // Satz 2: sicheres Muster → eigener Satz. Abgebrochener Satz: erst der Hinweis, ohne Claude.
    await expect(page.getByTestId('bx-task')).toHaveAttribute('data-pat', 'rs.backshift');
    await page.getByTestId('bx-input').fill('The delay will affect us. We');
    await page.getByTestId('bx-check').click();
    await expect(page.locator('[data-slot="hint"]')).toContainText('bricht ab');
    expect(await calls(page)).toEqual([]);
    await page.getByTestId('bx-input').fill(S2_OK);
    await page.getByTestId('bx-check').click();
    // Weiter geht immer; das Ergebnis steht auf der Schlussseite und wird auch ohne Warten gebucht.
    const wait = page.getByTestId('bx-next-wait').or(page.getByTestId('bx-next'));
    await page.waitForTimeout(500); // Doppeltipp-Schutz (400 ms)
    await wait.click();
    if (await page.getByTestId('late-results').isVisible().catch(() => false)) {
      await expect(page.getByTestId('late-item')).toHaveAttribute('data-verdict', 'ok');
      await page.getByTestId('session-end-next').click();
      await screen(page, 'apply');
    } else await screen(page, 'today');
    await expect.poll(async () => (await bridgeItems(page)).length).toBe(1);
    await expect.poll(async () => (((await doc(page, 'grammar/reported')).ap as Record<string, Doc> | undefined)?.['rs.backshift'])?.k).toBe(1);
    expect(errors).toEqual([]);
  });

  test('O4: nach dem Abgeben verlassen → nie derselbe Satz noch einmal, das Ergebnis steht am Ende', async ({ page }) => {
    const { errors } = await boot(page, { migrated: false, now: TUE_9, localStorage: { 'lx:input': 'touch' }, fake: { patch: emrah({ apc: { n: 4, d: '2026-09-21' } }) } });
    await screen(page, 'today');
    await openTab(page, 'apply');
    await page.getByTestId('ax-today-start').click();
    await screen(page, 'applyBridge');
    await page.getByTestId('bx-input').fill(S1_BAD);
    await page.getByTestId('bx-check').click();
    await expect(page.getByTestId('bx-result')).toBeVisible();
    await page.getByTestId('round-close').click();
    await screen(page, 'apply');
    await expect(page.getByTestId('late-item')).toHaveAttribute('data-verdict', 'wrong');
    await page.getByTestId('ax-today-start').click();
    await screen(page, 'applyBridge');
    await expect(page.getByTestId('bx-task')).toHaveAttribute('data-word', 'affect');
    expect((await bridgeItems(page)).length).toBe(1);
    expect(errors).toEqual([]);
  });

  test('Nahtstelle: „Weiter, ohne zu warten“ beim letzten Satz zählt Schritt 3 sofort; nach ✕ bleibt das Ergebnis auf „Anwenden“, bis es gesehen ist', async ({ page }) => {
    const { errors } = await boot(page, { migrated: false, now: TUE_9, localStorage: { 'lx:input': 'touch' }, fake: { sampleDelayMs: 3000, patch: emrah({ apc: { n: 4, d: '2026-09-21' }, kt: { [TUE]: 1 } }) } });
    await screen(page, 'today');
    await openTab(page, 'apply');
    await page.getByTestId('ax-today-start').click();
    await screen(page, 'applyBridge');
    await page.getByTestId('bx-input').fill(S1_BAD);
    await page.getByTestId('bx-check').click();
    await expect(page.getByTestId('bx-next-wait')).toBeVisible();
    await page.waitForTimeout(500); // Doppeltipp-Schutz (400 ms)
    await page.getByTestId('bx-next-wait').click();
    // Schlussseite: der Satz wird noch geprüft, der Schritt ist schon gebucht – auch wenn Emrah jetzt schließt.
    await expect(page.getByTestId('late-item')).toHaveAttribute('data-state', 'open');
    await expect.poll(async () => ((await doc(page, 'app/profile')).act as Record<string, Doc>)[TUE]?.['u-task']).toBe(1);
    expect(await page.getByTestId('late-item').getAttribute('data-state')).toBe('open');
    await expect(page.getByTestId('late-item')).toHaveAttribute('data-verdict', 'wrong');
    await expect(page.getByTestId('late-item')).toContainText('Besser: If we had called them earlier');
    expect(await layoutProblems(page)).toEqual([]);
    expect(await axe(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/naht-schlussseite.png', fullPage: true });
    await page.getByTestId('round-close').click();
    await screen(page, 'apply');
    await expect(page.getByTestId('ax-today-done')).toContainText('Erledigt');
    await expect(page.getByTestId('late-item')).toHaveAttribute('data-verdict', 'wrong');
    await page.getByTestId('late-seen').click();
    await expect(page.getByTestId('late-results')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('Nahtstelle: freie Runde nach ✕ wieder geöffnet → die Schlussseite kennt beide Sätze, auch einen schon gesehenen', async ({ page }) => {
    const patch = emrah({ apc: { n: 4, d: '2026-09-21' } });
    const profile = patch['app/profile']!;
    const act = profile.act as Record<string, Doc>;
    const { errors } = await boot(page, { migrated: false, now: TUE_9, localStorage: { 'lx:input': 'touch' }, fake: { sampleDelayMs: 1500, patch: { ...patch, 'app/profile': { ...profile, act: { ...act, [TUE]: { ...act[TUE], 'u-task': 1 } } } } } });
    await screen(page, 'today');
    await openTab(page, 'apply');
    await page.getByTestId('hub-combo-own').click();
    await screen(page, 'applyBridge');
    const word = page.getByTestId('bx-task');
    const first = await word.getAttribute('data-word');
    for (const last of [false, true]) {
      const w = (await word.getAttribute('data-word')) ?? '';
      await page.getByTestId('bx-input').fill(`Looking at the plan again, our team would ${w} much more by the end of May${last ? ' zzpat' : ''}.`);
      await page.getByTestId('bx-check').click();
      await expect(page.getByTestId('bx-next-wait')).toBeVisible();
      await page.waitForTimeout(500); // Doppeltipp-Schutz (400 ms)
      await page.getByTestId('bx-next-wait').click();
      if (!last) await expect(word).not.toHaveAttribute('data-word', first ?? '');
    }
    const end = page.getByTestId('session-end');
    await expect(page.getByTestId('late-item')).toHaveCount(2);
    // Die Zahl steht erst da, wenn alles geprüft ist (nie „0 von 2 richtig“, das gleich darauf umspringt).
    await expect(async () => {
      const { open, text } = await end.evaluate((el) => ({ open: el.querySelectorAll('[data-testid="late-item"][data-state="open"]').length, text: el.textContent ?? '' }));
      expect(/\d von \d/.test(text)).toBe(open === 0);
    }).toPass({ timeout: 5_000 });
    await expect(page.locator('[data-testid="late-item"][data-state="done"]')).toHaveCount(2);
    await expect(end).toHaveAttribute('data-total', '2');
    await expect(end).toHaveAttribute('data-right', '1');
    await page.getByTestId('round-close').click();
    await screen(page, 'apply');
    await expect(page.getByTestId('late-item')).toHaveCount(2);
    await page.getByTestId('late-seen').first().click();
    await expect(page.getByTestId('late-item')).toHaveCount(1);
    await page.getByTestId('hub-combo-own').click();
    await expect(end).toHaveAttribute('data-total', '2');
    await expect(end).toHaveAttribute('data-right', '1');
    await expect(page.getByTestId('late-item')).toHaveCount(1);
    // Mit dem Knopf ist alles gesehen, danach beginnt eine neue Runde.
    await page.getByTestId('session-end-next').click();
    await screen(page, 'apply');
    await expect(page.getByTestId('late-results')).toHaveCount(0);
    await page.getByTestId('hub-combo-own').click();
    await screen(page, 'applyBridge');
    await expect(page.getByTestId('bridge')).toBeVisible();
    await expect(end).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('Nahtstelle: Claude hat schon geantwortet → auch der erste Satz bekommt die passende Situation; kommt sie nicht, gilt nach vier Sekunden der Rahmen', async ({ page }) => {
    const { errors } = await boot(page, { migrated: false, now: TUE_9, localStorage: { 'lx:input': 'touch' }, fake: { sampleGranted: true, capabilities: { permissions: true }, sampleDelayMs: 400, patch: emrah({ apc: { n: 4, d: '2026-09-21' } }) } });
    await screen(page, 'today');
    await openTab(page, 'apply');
    await page.getByTestId('ax-today-start').click();
    await screen(page, 'applyBridge');
    await expect(page.getByTestId('bx-goal-wait')).toBeVisible();
    await expect(page.getByTestId('bx-task')).toHaveAttribute('data-src', 'claude');
    await expect(page.getByTestId('bx-say')).toHaveText('Sag ihm, was ihr mit einem früheren Anruf geschafft hättet.');
    expect(await calls(page)).toEqual(['apply-bridge-goal:quick']);
    // Claude antwortet nicht: der geprüfte Rahmen steht nach höchstens vier Sekunden da (Emrah wartet nie auf Claude).
    await page.getByTestId('round-close').click();
    await screen(page, 'apply');
    await page.evaluate(() => {
      (window as unknown as { __LINGO_FAKE__: { setSampleDelay(n: number): void } }).__LINGO_FAKE__.setSampleDelay(60_000);
      for (const k of Object.keys(localStorage)) if (k.startsWith('lx:bridge:')) localStorage.removeItem(k);
    });
    await page.getByTestId('ax-today-start').click();
    await expect(page.getByTestId('bx-goal-wait')).toBeVisible();
    await expect(page.getByTestId('bx-task')).toHaveAttribute('data-src', 'frame');
    expect(errors).toEqual([]);
  });

  test('O4 Tastatur am kleinen Handy: Feld und „Prüfen“ bleiben über der Tastatur', async ({ page }) => {
    await page.addInitScript(() => {
      // Bildschirmtastatur nachgestellt: sichtbarer Bereich 375 × 380 von 700, sobald ein Feld den Fokus hat.
      const vv = window.visualViewport;
      if (!vv) return;
      const typing = (): boolean => ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName ?? '');
      Object.defineProperty(vv, 'height', { get: () => (typing() ? 380 : window.innerHeight) });
      for (const ev of ['focusin', 'focusout']) document.addEventListener(ev, () => setTimeout(() => vv.dispatchEvent(new Event('resize')), 50));
    });
    await boot(page, { migrated: false, now: TUE_9, localStorage: { 'lx:input': 'touch' }, fake: { patch: emrah({ apc: { n: 4, d: '2026-09-21' } }, twPlan(), { ap: { 'cn.third': { s: 2, k: 0, w: 0, d: '2026-09-21' } } }) } });
    await screen(page, 'today');
    await openTab(page, 'apply');
    await page.getByTestId('ax-today-start').click();
    await screen(page, 'applyBridge');
    await expect(page.getByTestId('bx-step')).toBeVisible();
    await page.getByTestId('gap-input').first().click();
    await page.keyboard.type('had');
    await expect(page.getByTestId('gr-lead')).toHaveCount(0);
    await expect(page.getByTestId('gu-open')).toHaveCount(0);
    for (const id of ['gap', 'check'])
      await expect
        .poll(async () => {
          const b = await page.getByTestId(id).first().boundingBox();
          return !!b && b.y >= 0 && b.y + b.height <= 380;
        }, { message: id })
        .toBe(true);
  });

  test('Hilfe ohne Erlaubnis für Claude (not_granted): der Knopf verschwindet, kein Satz wird gezeigt', async ({ page }) => {
    const { errors } = await boot(page, { migrated: false, now: TUE_9, localStorage: { 'lx:input': 'touch' }, fake: { patch: emrah({ apc: { n: 4, d: '2026-09-21' } }), sampleFail: { 'apply-bridge-help': 'not_granted' } } });
    await screen(page, 'today');
    await openTab(page, 'apply');
    await page.getByTestId('ax-today-start').click();
    await screen(page, 'applyBridge');
    await page.getByTestId('bx-hilfe').click();
    await page.getByTestId('bx-help-ask').click();
    await expect(page.getByTestId('bx-help-ask')).toHaveCount(0);
    await expect(page.getByTestId('bx-help-out')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('Kurzer Tag: ein eigener Satz; überspringen erledigt den Schritt, zählt aber nicht als Anwenden-Tag', async ({ page }) => {
    const { errors } = await boot(page, { migrated: false, now: TUE_9, localStorage: { 'lx:input': 'touch' }, fake: { patch: emrah({ apc: { n: 2, d: '2026-09-21' }, kt: { [TUE]: 1 } }) } });
    await screen(page, 'today');
    await openTab(page, 'apply');
    await expect(page.getByTestId('ax-today-start')).toContainText('Kurzer Tag');
    await page.getByTestId('ax-today-start').click();
    await screen(page, 'applyBridge');
    await expect(page.getByTestId('bx-task')).toHaveAttribute('data-word', 'achieve');
    await expect(page.getByTestId('exercise')).toContainText('Satz 1 von 1');
    await page.getByTestId('bx-skip').click();
    await screen(page, 'today');
    await expect.poll(async () => ((await doc(page, 'app/profile')).act as Record<string, Doc>)[TUE]?.['u-task']).toBe(1);
    expect((await doc(page, 'app/profile')).apc).toEqual({ n: 2, d: '2026-09-21' });
    expect(await bridgeItems(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('14-Tage-Sperre und Rückfluss aus: das gesperrte Wort kommt nicht; mit `acfg.rf = 0` bleibt die Wörter-App unberührt', async ({ page }) => {
    const patch = {
      ...emrah({ acfg: { rf: 0 } }),
      'vocab/handle': { lex: lex(4, { day: '2026-09-21' }) },
      'out/2026-09': { v: 1, items: [{ id: 'bridge-x1', k: 'bridge', d: '2026-09-15', t: 1, theme: 'vocab/achieve', ok: true }] },
    };
    const { errors } = await boot(page, { migrated: false, now: TUE_9, localStorage: { 'lx:input': 'touch' }, fake: { patch } });
    await screen(page, 'today');
    await openTab(page, 'apply');
    await page.getByTestId('ax-today-start').click();
    await screen(page, 'applyBridge');
    // „achieve“ war vor 7 Tagen dran: jetzt das andere gelernte Wort (gestern geübt).
    await expect(page.getByTestId('bx-task')).toHaveAttribute('data-word', 'handle');
    await expect(page.getByTestId('bx-task')).toHaveAttribute('data-why-word', 'yesterday');
    await page.getByTestId('bx-skip').click();
    await expect(page.getByTestId('bx-task')).toHaveAttribute('data-word', 'affect');
    await page.getByTestId('bx-input').fill(S2_OK);
    await page.getByTestId('bx-check').click();
    await expect(page.getByTestId('bx-row-pat')).toHaveAttribute('data-mark', 'ok');
    await expect.poll(async () => (await bridgeItems(page)).length).toBe(2);
    await expect(page.getByTestId('bx-ev')).toHaveCount(0);
    await expect(page.getByTestId('bx-pat-counted')).toHaveCount(0);
    expect(((await doc(page, 'vocab/affect')).lex as { ev: { o: number } }).ev.o).toBe(1);
    expect((await doc(page, 'grammar/reported')).fu).toBeUndefined();
    expect(errors).toEqual([]);
  });
});

test.describe('Laptop 1440 × 900', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('Ohne Wörter-App (alter Weg) über den Start-Knopf von Heute; nach der Pflicht eine freie Zusatzrunde mit anderen Wörtern', async ({ page }) => {
    const { errors } = await boot(page, { migrated: true, now: TUE_9, localStorage: { 'lx:input': 'keys' }, fake: { patch: { ...profileWith(TUE, twPlan(), ['u-focus']), ...reviewedLog(TUE), 'grammar/conditionals': { ...OWN } } } });
    await screen(page, 'today');
    await expect(page.getByTestId('start')).toHaveAttribute('data-duty', 'ch:u-task');
    await page.getByTestId('start').click();
    await screen(page, 'applyBridge');
    const task = page.getByTestId('bx-task');
    // Rückfall: Wörter aus dem alten Wortschatz (Grundform ohne „to“), Muster von heute aus dem Plan.
    await expect(page.getByTestId('bx-task')).toHaveAttribute('data-why-word', 'legacy');
    await expect(task).toHaveAttribute('data-pat', 'cn.third');
    const first = (await task.getAttribute('data-word')) ?? '';
    expect(first).not.toMatch(/^to /);
    expect(await layoutProblems(page)).toEqual([]);
    await page.getByTestId('bx-input').fill(`If we had called them earlier, we would have had to ${first} it zzword.`);
    await page.getByTestId('bx-check').click();
    await expect(page.getByTestId('bx-row-word')).toHaveAttribute('data-mark', 'bad');
    await expect(page.getByTestId('bx-row-word')).toContainText('falsch benutzt');
    // „Bessere Fassung zeigen“ ohne zweiten Versuch.
    await page.getByTestId('bx-reveal').click();
    await expect(page.locator('[data-slot="comparison"]')).toBeVisible();
    await page.getByTestId('bx-next').click();
    const second = (await task.getAttribute('data-word')) ?? '';
    expect(second).not.toBe(first);
    await page.getByTestId('bx-skip').click();
    // Politur P1: nach dem letzten Schritt direkt zu Heute (kein zweites Rundenende).
    await screen(page, 'today');
    await expect.poll(async () => ((await doc(page, 'app/profile')).act as Record<string, Doc>)[TUE]?.['u-task']).toBe(1);
    await expect.poll(async () => (await bridgeItems(page)).length).toBe(1);

    // Pflicht erledigt: die Seite zeigt den Zustand und bietet zwei weitere eigene Sätze an (freiwillig, andere Wörter).
    await openTab(page, 'apply');
    await expect(page.getByTestId('ax-today-done')).toContainText('Erledigt');
    await expect(page.getByTestId('hub-combo-own')).toContainText('Noch zwei eigene Sätze');
    await page.getByTestId('hub-combo-own').click();
    await screen(page, 'applyBridge');
    await expect(page.getByTestId('bridge')).toHaveAttribute('data-mode', 'free');
    const free = (await page.getByTestId('bx-task').getAttribute('data-word')) ?? '';
    expect(free).not.toBe(first);
    expect(errors).toEqual([]);
  });

  test('Ohne Claude: Seite sperrt mit Grund; Schritt 3 läuft als Satzbau', async ({ page }) => {
    const { errors } = await boot(page, { migrated: true, now: TUE_9, fake: { capabilities: { sample: false }, patch: { ...profileWith(TUE, twPlan(), ['u-focus']), ...reviewedLog(TUE) } } });
    await screen(page, 'today');
    await openTab(page, 'apply');
    await expect(page.getByTestId('ax-row-reply')).toBeDisabled();
    await expect(page.getByTestId('ax-row-reply')).toContainText('Braucht Claude');
    await page.getByTestId('ax-today-start').click();
    await screen(page, 'drill');
    expect(errors).toEqual([]);
  });
});
