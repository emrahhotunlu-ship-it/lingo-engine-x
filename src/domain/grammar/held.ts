// Polierrunde 2 Q3 (Emrah F3 = A, 12.12.2026): Ruhe-Merker an Grammatik-Fehlereinträgen (`grammar/<thema>.errors[i].held` = `{r, d?, t}`).
// Eigene, abhängigkeitsfreie Datei, damit Lernermodell, Einschätzung und Fehler-Muster ihn lesen können, ohne den Fehler-Speicher zu laden.

/** Ruht der Eintrag (Lehrkraft: kein echter, eindeutiger Fehler)? Gleiche Regel wie `app/repair` (`!!e.held`, repair/gate.ts). */
export const isHeldError = (e: Readonly<Record<string, unknown>>): boolean => !!e.held;
