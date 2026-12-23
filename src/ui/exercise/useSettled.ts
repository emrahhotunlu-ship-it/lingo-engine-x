import { useLayoutEffect, useState } from 'react';

/** So lange nach dem Erscheinen eines Ergebnisses reagiert „Weiter“ noch nicht. */
export const SETTLE_MS = 400;

/**
 * Schutz vor dem versehentlichen Überspringen des Ergebnisses (Emrah 23.12.2026, Design-Befund: ein zweites Enter oder ein Doppeltipp auf „Prüfen“
 * traf sofort „Weiter“ – die Rückmeldung war nie zu sehen). `key` = Kennung der Karte, solange ihr Ergebnis steht, sonst `null`.
 * Liefert `false` in den ersten 400 ms. Enter wird in dieser Zeit für alle Übungen an EINER Stelle abgefangen (Fenster, vor den Kürzeln der
 * Übung); danach wirkt nur ein neuer Druck, nie die gehaltene Taste.
 */
export function useSettled(key: string | null): boolean {
  const [done, setDone] = useState<string | null>(null);
  // Layout-Effekt: der Schutz steht, bevor das Ergebnis gemalt ist – sonst schlüpft ein sehr schnelles zweites Enter durch.
  useLayoutEffect(() => {
    if (key === null) return;
    let ready = false;
    const guard = (e: KeyboardEvent): void => {
      if (e.key !== 'Enter' || (ready && !e.repeat)) return;
      if (ready && (e.target as HTMLElement | null)?.tagName === 'TEXTAREA') return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', guard, true);
    const id = window.setTimeout(() => {
      ready = true;
      setDone(key);
    }, SETTLE_MS);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('keydown', guard, true);
      setDone(null);
    };
  }, [key]);
  return key === null || done === key;
}
