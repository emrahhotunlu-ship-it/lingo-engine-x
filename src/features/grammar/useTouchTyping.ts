import { useEffect, useState } from 'react';
import { inputProfile } from '../../platform/input';

/**
 * Steht am Touch-Gerät gerade die Bildschirmtastatur (ein Eingabefeld der Aufgabe hat den Fokus)? Dann blendet die Karte alles aus, was zum Schreiben
 * nicht nötig ist (Aussage, „Verstehe ich nicht“, Hilfe) – am kleinen Handy bleiben Lücke und „Prüfen“ über der Tastatur (Offensive O4 Punkt 8).
 */
export function useTouchTyping(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (inputProfile() !== 'touch') return;
    const read = (): void => {
      const a = document.activeElement;
      setOn(a instanceof HTMLElement && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a.getAttribute('type') !== 'checkbox')));
    };
    // Nach dem Wechsel lesen: zwischen zwei Feldern ist kurz nichts im Fokus.
    let timer = 0;
    const later = (): void => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, 60);
    };
    document.addEventListener('focusin', later);
    document.addEventListener('focusout', later);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('focusin', later);
      document.removeEventListener('focusout', later);
    };
  }, []);
  return on;
}
