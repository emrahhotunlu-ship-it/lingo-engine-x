import { expect, test } from '@playwright/test';
import { boot, screen } from './fixtures';
import { forcedPatch, planPatch, TYPE_MODE } from './trainerHelpers';

// Tippen ohne Fokus (Laptop, iPad mit Tastatur): Der erste Buchstabe wartet kurz, bis die Tastenkürzel an der Reihe waren. Unter Last kam
// die nächste Taste schon direkt im Feld an, bevor die wartenden eingesetzt waren: „ahicevement“ statt „achievement“.

test('Buchstaben bleiben in der Tipp-Reihenfolge, auch wenn das Feld mitten im Wort den Fokus bekommt', async ({ page }) => {
  const { errors } = await boot(page, { migrated: true, fake: { patch: { ...TYPE_MODE, 'app/profile': planPatch(1), 'vocab/struggle': forcedPatch()['vocab/struggle'] ?? {} } } });
  await screen(page, 'today');
  await page.getByTestId('start').click();
  await expect(page.getByTestId('exercise')).toHaveAttribute('data-ex', 'type');
  const field = page.getByTestId('gap-input');
  await expect(field).toBeFocused();

  // Der Ablauf in einem Zug, damit kein Zeitgeber dazwischenkommt: zwei Tasten ohne Fokus, dann eine direkt im Feld
  // (wie der Browser: erst `keydown`, dann setzt er das Zeichen an der Cursorstelle ein).
  await field.evaluate((el: HTMLInputElement) => {
    el.blur();
    const key = (on: HTMLElement, k: string) => on.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    key(document.body, 'a');
    key(document.body, 'c');
    el.focus();
    if (key(el, 'h')) {
      el.setRangeText('h', el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length, 'end');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await expect(field).toHaveValue('ach');
  await expect(page.locator('[data-testid="gap"] [data-letter]')).toHaveText(['a', 'c', 'h']);
  expect(errors).toEqual([]);
});
