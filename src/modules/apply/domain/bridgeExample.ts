import { exampleSpans, hash32, patternById, type Span } from '../shared';

// Musterbeispiel der Brücken-Sätze (Live-Kommentar Emrah 07.12.2026 zu `cp.pp`: „viel zu komplex und ohne Hilfe“). Rein.
// Die Karte zeigt ein Beispiel des Musters (auch mit Satzanfang), darunter klein die deutsche Übersetzung.
// Wahl: zuerst ein Beispiel aus dem Berufsalltag (Besprechung, Mail – die Aufgaben sind US-Business), dann eines mit Übersetzung. Bei den
// Partizip-Mustern (Thema `c1-participle`) kommen Beispiele mit festen Wendungen (based on, given, according to, considering) zuletzt: sie zeigen das Muster
// schlecht, das Subjekt dahinter tut nichts (Lehrer-Befund 07.12.2026). Unter gleich guten fest je Wort und Muster (nichts würfelt).
// Hervorhebung: nur die Musterstelle aus dem Inhalt (`ex.mark`, Polierrunde 2 Q2 Punkt 2); ohne gesetzte Stelle keine Markierung (früher ein
// Signalwort: „already“ statt „had … closed“).

type Ex = { en: string; de?: string | undefined; ctx: 'meeting' | 'mail' | 'talk'; mark?: string | undefined };
export type BridgeExample = { en: string; de: string | null; mark: Span[] | null };

const FIXED_PARTICIPLE = /^(based on|given|according to|considering)\b/i;
/** Partizip-Muster (Thema `c1-participle`; nicht jedes `cp.*`, die Präzisions-Muster heißen auch so). */
const isParticiple = (id: string): boolean => patternById(id)?.topic === 'c1-participle';

/** Hervorhebung eines Beispiels: die gesetzte Musterstelle (ein oder zwei Teile), sonst keine. */
export function exampleMark(e: Pick<Ex, 'en' | 'mark'>): Span[] | null {
  return exampleSpans(e.en, e.mark);
}

/** Das Beispiel für Wort `seed` (z. B. `<wort>|<muster>`) oder `null`, wenn das Muster keines hat. */
export function bridgeExample(pat: { id: string; ex: readonly Ex[] }, seed: string): BridgeExample | null {
  const all = pat.ex
    .filter((e) => e.en.trim())
    .map((e) => {
      const en = e.en.trim();
      const de = e.de?.trim() ? e.de.trim() : null;
      const fixed = isParticiple(pat.id) && FIXED_PARTICIPLE.test(en);
      const score = (fixed ? 0 : 8) + (e.ctx === 'talk' ? 0 : 4) + (de ? 2 : 0) + (exampleMark({ en, mark: e.mark }) ? 1 : 0);
      return { ex: { en, de, mark: exampleMark({ en, mark: e.mark }) }, score };
    });
  if (!all.length) return null;
  const top = Math.max(...all.map((x) => x.score));
  const best = all.filter((x) => x.score === top);
  return best[hash32(seed) % best.length]?.ex ?? null;
}

/** Text in Stücke: abwechselnd normal und hervorgehoben (ohne gültige Stellen alles normal). Überlappende oder ungültige Stellen zählen nicht. */
export function splitMarks(text: string, marks: readonly Span[] | null): Array<{ text: string; mark: boolean }> {
  const out: Array<{ text: string; mark: boolean }> = [];
  let pos = 0;
  for (const [a, b] of marks ?? []) {
    if (a < pos || b <= a || b > text.length) continue;
    if (a > pos) out.push({ text: text.slice(pos, a), mark: false });
    out.push({ text: text.slice(a, b), mark: true });
    pos = b;
  }
  if (pos < text.length || !out.length) out.push({ text: text.slice(pos), mark: false });
  return out;
}
