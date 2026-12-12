// Musterstelle eines Muster-Beispiels (Polierrunde 2 Q2 Punkt 2, docs/umbau/politur-2/plan.md): Unter „So sieht das Muster aus“ (Eigener Satz) und in
// der Mini-Lektion wird die MUSTERFORM hervorgehoben („had already closed“), nie ein Signalwort („already“). Quelle ist allein die vom Lehrer
// gesetzte Stelle `ex.mark` (wörtlich im Satz). Zweiteilige Muster („If we had flagged … would have avoided“, „Not only did … but it also“) trennen
// die Teile mit „ … “; jeder Teil muss der Reihe nach im Satz stehen. Fehlt die Stelle oder passt ein Teil nicht: keine Markierung – lieber keine
// als die falsche. Rein.

export type Span = readonly [number, number];

const norm = (s: string): string => s.replace(/[’‘]/g, "'").toLowerCase();

/** Teile einer Musterstelle (getrennt durch „…“). */
export const markParts = (mark: string): string[] =>
  mark
    .split('…')
    .map((p) => p.trim())
    .filter(Boolean);

/** Stellen von `mark` im Satz als `[von, bis)` je Teil (Groß-/Kleinschreibung und Apostroph-Formen egal), sonst `null`. */
export function exampleSpans(en: string, mark: string | undefined | null): Span[] | null {
  const parts = mark ? markParts(mark) : [];
  if (!parts.length) return null;
  const low = norm(en);
  const out: Span[] = [];
  let from = 0;
  for (const p of parts) {
    const i = low.indexOf(norm(p), from);
    if (i < 0) return null;
    out.push([i, i + p.length]);
    from = i + p.length;
  }
  return out;
}
