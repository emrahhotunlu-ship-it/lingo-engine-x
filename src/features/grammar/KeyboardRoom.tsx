/**
 * Platz unter der Karte, solange die Bildschirmtastatur offen ist: ohne ihn ist die Seite am kleinen Handy zu kurz zum Rollen, und die Tastatur
 * verdeckt „Prüfen“ (gemessen 23.12.2026, 375 × 700: Knopf bei 458–510 px, sichtbar bis 380 px).
 */
export const KeyboardRoom = () => <div aria-hidden="true" style={{ height: '50vh' }} data-testid="keyboard-room" />;
