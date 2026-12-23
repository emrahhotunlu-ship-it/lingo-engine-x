import { expect, test, type Page } from '@playwright/test';
import { boot, screen } from './fixtures';

// Schutz des Ergebnisses (Design-Befund 23.12.2026): ein zweites Enter oder ein Doppeltipp direkt nach „Prüfen“ darf die Rückmeldung nie
// überspringen. „Weiter“ reagiert erst rund 400 ms nach dem Ergebnis (`useSettled`), danach auf jeden neuen Druck.

async function firstCard(page: Page, touch: boolean): Promise<void> {
  await boot(page, { migrated: true, vocabAuto: true, localStorage: { 'lx:input': touch ? 'touch' : 'keys' } });
  await screen(page, 'today');
  const press = (id: string) => (touch ? page.getByTestId(id).first().tap() : page.getByTestId(id).first().click());
  await press('tab-vocab');
  await expect(page.getByTestId('vocab-home')).toBeVisible();
  // Die neue Wörter-App schaltet sich kurz nach dem Start von selbst ein; auf langsamen Rechnern steht hier zuerst noch die alte Übersicht.
  await expect(page.getByTestId('vh-go').or(page.getByTestId('vh-more')).first()).toBeVisible();
  await press((await page.getByTestId('vh-go').isVisible()) ? 'vh-go' : 'vh-more');
  await expect(page.getByTestId('vm-check')).toBeVisible();
}

test('Tastatur: doppeltes und gehaltenes Enter überspringt das Ergebnis nicht, danach geht Enter weiter', async ({ page }) => {
  await firstCard(page, false);
  const card = page.getByTestId('exercise');
  const id = await card.getAttribute('data-card');
  // Richtige Antwort: ohne Nachtippen wäre „Weiter“ sofort frei – der heikelste Fall.
  await page.keyboard.type('look into');
  // Zwei Drucke im selben Augenblick, dann die gehaltene Taste (Wiederholungen) über die 400 ms hinaus.
  await page.evaluate(() => {
    const fire = (repeat: boolean) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, repeat }));
    fire(false);
    requestAnimationFrame(() => fire(false));
    let n = 0;
    const t = window.setInterval(() => {
      fire(true);
      if (++n > 14) window.clearInterval(t);
    }, 50);
  });
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-verdict', 'ok');
  await page.waitForTimeout(900);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(card).toHaveAttribute('data-card', id ?? '');
  await expect(page.getByTestId('vm-next')).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(card).not.toHaveAttribute('data-card', id ?? '');
});

test.describe('Finger', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('Doppeltipp auf „Prüfen“ trifft nicht „Weiter“; gesperrtes „Weiter“ führt ins Nachtipp-Feld', async ({ page }) => {
    await firstCard(page, true);
    const card = page.getByTestId('exercise');
    const id = await card.getAttribute('data-card');
    await page.getByTestId('gap-input').tap();
    await page.keyboard.type('look into');
    await page.getByTestId('vm-check').tap();
    // Zweiter Tipp sofort auf „Weiter“ (ohne auf „bereit“ zu warten).
    await page.getByTestId('vm-next').dispatchEvent('click');
    await expect(page.getByTestId('result')).toBeVisible();
    await expect(card).toHaveAttribute('data-card', id ?? '');
    // Nach der Schutzzeit geht es normal weiter; auf der nächsten Karte ist „Weiter“ erst nach dem Nachtippen frei.
    await page.getByTestId('vm-next').tap();
    await expect(card).not.toHaveAttribute('data-card', id ?? '');
    await page.getByTestId('gap-input').tap();
    await page.keyboard.type('zzz');
    await page.getByTestId('vm-check').tap();
    const next = page.getByTestId('vm-next');
    await expect(next).toBeDisabled();
    await expect(page.getByTestId('vm-retype-input')).not.toBeFocused();
    await next.dispatchEvent('click');
    await expect(page.getByTestId('vm-retype-input')).toBeFocused();
    await expect(page.getByTestId('result')).toBeVisible();
  });
});
