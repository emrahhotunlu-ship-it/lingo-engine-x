import type { ReactNode } from 'react';

const HYPHENED = /([A-Za-zÀ-ÿ]+(?:-[A-Za-zÀ-ÿ]+)+)/;

/**
 * Wörter mit Bindestrich („trade-off“) bleiben auf einer Zeile (Design-Prüfung 23.12.2026: „trade-/off“ im Warum). Der Text selbst bleibt gleich
 * (kein geschützter Bindestrich, der beim Kopieren und Vorlesen stört); sehr lange Zusammensetzungen dürfen weiter umbrechen.
 */
export function keepHyphens(text: string): ReactNode {
  if (!HYPHENED.test(text)) return text;
  return text.split(HYPHENED).map((part, i) =>
    i % 2 === 1 && part.length <= 24 ? (
      <span key={i} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );
}
