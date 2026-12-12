import type { Bi, TaskWhy } from '../explain/types';

// Bedeutungspaar (Polierrunde 2 Q2 Punkt 4, Rest N3 vom 13.11.2026): Die geprüften Begründungen sprechen von „Satz a“/„In b …“, die Karte zeigt die
// beiden Sätze aber mit A und B (und „Beide“ als C).
// Regel (rein, deterministisch, an EINER Stelle beim Einlesen der Aufgabe): Verweise auf die Sätze heißen wie auf dem Bildschirm (A/B).
// Nur eindeutige Verweise werden ersetzt („Satz a“, „In b“, „a nennt …“): ein englischer Artikel „a“ in einem Zitat bleibt unangetastet.

const VERBS = 'stimmt|schon|does|nennt|meint|fragt|sagt|zeigt|ist|heißt|klingt|betont|beschreibt|stellt|gilt|schließt|hebt|hat|names|means|asks|says|shows|is|sounds|stresses|describes|makes|rules|has|still';
const up = (l: string): string => l.toUpperCase();

/** Ein Text mit Verweisen wie auf dem Bildschirm (A/B). */
export function meaningRefs(text: string): string {
  return (
    text
      // „Richtig: Satz a.“ / „Richtig: a.“ → „Richtig: Satz A.“ / „Richtig: A.“
      .replace(/^(\s*(?:richtig|right)\s*:\s*(?:(?:satz|sentence|text)\s+)?)([ab])(?=\s*[.:])/i, (_m, p: string, l: string) => `${p}${up(l)}`)
      .replace(/\b(Satz|Sätze|Text|[Ss]entence|[Ss]entences|text)\s+([ab])\b/g, (_m, w: string, l: string) => `${w} ${up(l)}`)
      // „In b meint …“ am Satzanfang („in a meeting“ mitten im Satz bleibt).
      .replace(/(^|[.:;!?]\s+|\()In\s+([ab])(?=[\s,:])/g, (_m, p: string, l: string) => `${p}In ${up(l)}`)
      // „Nicht gleich: a schließt aus, b …“ / „Not the same: only a has …“
      .replace(/((?:Nicht gleich|Not the same)(?: im Ton| in tone)?:\s+(?:[Nn]ur\s+|[Oo]nly\s+)?)([ab])(?=\s)/g, (_m, p: string, l: string) => `${p}${up(l)}`)
      .replace(new RegExp(`(^|[.:;!?]\\s+|,\\s+|\\bund\\s+|\\band\\s+|\\bAuch\\s+|\\bAlso\\s+)([ab])(?=\\s+(?:${VERBS})\\b)`, 'g'), (_m, p: string, l: string) => `${p}${up(l)}`)
      // Ein einzelnes kleines „b“ ist nie ein Wort (anders als der Artikel „a“): immer ein Verweis.
      .replace(/(^|[\s(„“"])b(?=[\s,.:;)“”"]|$)/g, (_m, p: string) => `${p}B`)
  );
}

const bi = (b: Bi): Bi => ({ de: meaningRefs(b.de), en: meaningRefs(b.en) });

/** Begründungen eines Bedeutungspaars mit Verweisen wie auf dem Bildschirm. */
export function meaningWhy(why: TaskWhy): TaskWhy {
  return { ok: bi(why.ok), wrong: why.wrong.map((r) => ({ ...r, de: meaningRefs(r.de), en: meaningRefs(r.en) })) };
}
