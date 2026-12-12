import { hash32 } from './rand';

// Satzschlüssel der Wort-Karten (gleich wie src/domain/srs/exDeKey, Test vergleicht beide). Eigene Datei, damit `card.ts` und `care.ts`
// (die Pflege setzt mit einem neuen Hauptsatz auch seine Übersetzung) sie ohne Kreis-Import teilen.

/** Normalisierter Satz: klein, typografische Apostrophe vereinheitlicht, nur Buchstaben, Ziffern, Apostroph und einfache Leerzeichen. */
export const exampleKey = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Schlüssel der gespeicherten Übersetzung (`exDe`) eines Beispielsatzes. */
export const exDeKey = (en: string): string => `s${hash32(exampleKey(en)).toString(36)}`;
