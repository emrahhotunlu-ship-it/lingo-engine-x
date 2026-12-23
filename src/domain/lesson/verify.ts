import { cardUnitVerdict } from '../lexicon/unitHeld';
import { locate } from '../srs/context';
import type { LessonCorrection, LessonGap, LessonWord } from './types';

// Was Claude aus dem Text zieht, prüft die App gegen den Text selbst (O5): Eine Lücke, die die Lehrkraft nie geschrieben hat, und ein Zitat, das
// Emrah nie gesagt hat, werden nicht gezeigt. Rein, ohne KI.

/** Vergleichsform: Kleinbuchstaben, nur Wörter; Striche, Anführungszeichen, Lücken und Zeilenumbrüche fallen weg. */
export const plain = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .replace(/(^|\s)'+|'+(?=\s|$)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

/** Kommt `part` als ganze Wortfolge in `text` vor (beide schon in Vergleichsform)? */
export const within = (text: string, part: string): boolean => !!part && ` ${text} `.includes(` ${part} `);

export const GAP = '___';
const BLANK = /_{2,}|\.{4,}|…{2,}/g;

/** Lücken der Lehrkraft: genau eine Lücke, der Satz steht im Text, die Lösung passt. Ungültige fallen weg. */
export function checkGaps(raw: string, gaps: readonly LessonGap[]): LessonGap[] {
  const text = plain(raw);
  const out: LessonGap[] = [];
  const seen = new Set<string>();
  for (const g of gaps) {
    const s = g.s.replace(BLANK, GAP).trim();
    if (s.split(GAP).length !== 2) continue;
    const key = plain(s);
    const a = g.a.trim();
    if (!a || key.split(' ').length < 3 || !within(text, key) || seen.has(key)) continue;
    seen.add(key);
    const { ai: _old, ...rest } = g;
    void _old;
    out.push({ ...rest, s, a, ...(within(text, plain(a)) ? {} : { ai: true }) });
  }
  return out;
}

/** Korrekturen aus Notizen: steht der falsche Satz im Text, ist er Emrahs Satz (`said`), sonst ein Beispiel zur Notiz. */
export function checkCorrections(raw: string, list: readonly LessonCorrection[]): LessonCorrection[] {
  const text = plain(raw);
  return list.map((c) => ({ ...c, said: within(text, plain(c.wrong)) }));
}

/** Nur wörtlich belegte Zitate (Mitschrift). */
export const quoted = <T extends { quote: string }>(own: string, list: readonly T[]): T[] => {
  const text = plain(own);
  return list.filter((x) => plain(x.quote).split(' ').length >= 2 && within(text, plain(x.quote)));
};

export type WordGate = 'ok' | 'loose' | 'no_example';

/** Tor vor der Karte: Beispielsatz mit dem Wort (Kap. 15) und feste Einheit statt zufälliger Wortgruppe (docs/umbau/card-quality.md). */
export function wordGate(w: Pick<LessonWord, 'en' | 'ex'>): WordGate {
  const hit = w.ex.trim() ? locate(w.ex, w.en) : null;
  if (!hit || plain(w.ex).split(' ').length < 4 || w.ex.includes(GAP)) return 'no_example';
  if (!/\s/.test(w.en.trim())) return 'ok';
  return cardUnitVerdict(w.en).verdict === 'check' ? 'loose' : 'ok';
}

/** Wendung in Kartenform: Auslassungspunkte und Anführungszeichen weg, Satzanfang klein („Having said that…“ → „having said that“). */
export function tidyPhrase(en: string): string {
  const s = en
    .replace(/[“”"„]/g, '')
    .replace(/^\s*(?:…|\.{2,})\s*|\s*(?:…|\.{2,})\s*$/g, '')
    .replace(/[\s,;:.]+$/, '')
    .trim();
  // Klein nur, wenn der Rest klein ist und kein „I“ am Anfang steht: „CRM system“ und „I'd say“ bleiben.
  return /^(?!I\b)[A-Z][a-z]/.test(s) && /\s/.test(s) && !/\s[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}
